'use strict';

const comp = require('../core/components');
const db = require('../core/database');
const giveaways = require('../core/giveaways');
const { COLORS } = require('../core/constants');
const { resolveChannel, cleanText, truncateText, cut } = require('../core/helpers');

const MAX_TEMPLATES = 25;
const NAME_PATTERN = /^[a-z0-9][a-z0-9_-]{0,23}$/;

function templates(ctx) {
  if (!Array.isArray(ctx.cfg.embeds)) ctx.cfg.embeds = [];
  return ctx.cfg.embeds;
}

function findTemplate(ctx, name) {
  const key = String(name ?? '').toLowerCase();
  return templates(ctx).find((entry) => entry.name === key) ?? null;
}

function templateList(ctx) {
  const list = templates(ctx);
  if (!list.length) {
    return comp.panel({
      eyebrow: 'Modèles',
      title: 'Aucun modèle enregistré',
      body: 'Enregistre un modèle avec `+saveembed <nom> | <titre> | <texte>`.',
      footer: '+saveembed',
      color: COLORS.base,
    });
  }

  return comp.panel({
    eyebrow: 'Modèles',
    title: 'Messages enregistrés',
    body: list
      .map((entry) => `- **${entry.name}** ${comp.note(`· ${cut(entry.title, 60)}`)}`)
      .join('\n'),
    fields: [
      { name: 'Total', value: `${list.length} sur ${MAX_TEMPLATES}` },
      { name: 'Publier', value: '`+loadembed <nom> [#salon]`' },
      { name: 'Supprimer', value: '`+loadembed <nom> supprimer`' },
    ],
    footer: '+saveembed <nom> | <titre> | <texte>',
    color: COLORS.base,
  });
}

function splitTitleBody(source) {
  const blocks = String(source ?? '').split('|');
  if (blocks.length >= 2) {
    return {
      title: cleanText(blocks[0]).replace(/\s+/g, ' ').trim().slice(0, 200),
      body: truncateText(cleanText(blocks.slice(1).join('|')), 3000),
    };
  }

  const lines = cleanText(source).split('\n');
  return {
    title: cleanText(lines[0]).replace(/\s+/g, ' ').trim().slice(0, 200),
    body: truncateText(cleanText(lines.slice(1).join('\n')), 3000),
  };
}

async function publish(ctx, channel, { title, body, footer }) {
  if (!channel?.isSendable?.()) {
    return ctx.fail('Salon introuvable', 'Mentionne un salon textuel ou écris `ici`.');
  }

  try {
    const message = await channel.send(
      comp.payload(
        comp.panel({
          eyebrow: 'Message',
          title,
          body,
          footer: footer || `Publié par ${ctx.author.username}`,
          color: COLORS.primary,
        }),
      ),
    );

    return ctx.ok('Message publié', null, [
      { name: 'Salon', value: `<#${channel.id}>` },
      { name: 'Titre', value: title },
      {
        name: 'Message',
        value: `[Accéder au message](https://discord.com/channels/${ctx.guild.id}/${channel.id}/${message.id})`,
      },
    ]);
  } catch (error) {
    return ctx.fail(
      'Publication impossible',
      `Discord a refusé l’envoi.\n\`\`\`${String(error.message ?? error).slice(0, 300)}\`\`\``,
    );
  }
}

const commands = [
  {
    name: 'saveembed',
    category: 'administration',
    description: 'Enregistrer un modèle de message réutilisable',
    usage: '+saveembed <nom> | <titre> | <texte> | +saveembed',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const source = String(ctx.rawArgs ?? ctx.args.join(' ')).trim();
      if (!source) return ctx.reply(templateList(ctx));

      const blocks = source.split('|');
      const name = (blocks[0] ?? '').trim().toLowerCase();
      const title = cleanText(blocks[1] ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
      const body = truncateText(cleanText(blocks.slice(2).join('|')), 3000);

      if (!NAME_PATTERN.test(name)) {
        return ctx.fail(
          'Nom invalide',
          'Utilise 1 à 24 lettres minuscules, chiffres, tirets ou tirets bas.\n`+saveembed regles | Règles | Texte du message`',
        );
      }

      if (!title || !body) {
        return ctx.fail(
          'Contenu incomplet',
          'Format attendu :\n`+saveembed <nom> | <titre> | <texte>`\nLe titre et le texte sont obligatoires.',
        );
      }

      const list = templates(ctx);
      const existing = list.find((entry) => entry.name === name);

      if (!existing && list.length >= MAX_TEMPLATES) {
        return ctx.fail('Limite atteinte', `Maximum ${MAX_TEMPLATES} modèles. Supprime-en un avec \`+loadembed <nom> supprimer\`.`);
      }

      const entry = {
        name,
        title,
        body,
        authorId: ctx.author.id,
        updatedAt: Date.now(),
      };

      if (existing) Object.assign(existing, entry);
      else list.push(entry);

      db.save();

      return ctx.ok(existing ? 'Modèle mis à jour' : 'Modèle enregistré', `Le modèle **${name}** est prêt.`, [
        { name: 'Nom', value: `\`${name}\`` },
        { name: 'Titre', value: title },
        { name: 'Publier', value: `\`+loadembed ${name}\`` },
        { name: 'Total', value: `${list.length} sur ${MAX_TEMPLATES}` },
      ]);
    },
  },
  {
    name: 'loadembed',
    category: 'administration',
    description: 'Publier ou supprimer un modèle de message',
    usage: '+loadembed <nom> [#salon|supprimer] | +loadembed',
    userPerms: ['ManageGuild'],
    botPerms: ['SendMessages'],
    async execute(ctx) {
      const name = (ctx.args[0] ?? '').trim().toLowerCase();
      if (!name) return ctx.reply(templateList(ctx));

      const entry = findTemplate(ctx, name);
      if (!entry) {
        return ctx.fail('Modèle introuvable', `Aucun modèle nommé \`${cut(name, 40)}\`.\nConsulte la liste avec \`+loadembed\`.`);
      }

      const action = (ctx.args[1] ?? '').toLowerCase();

      if (['supprimer', 'delete', 'remove'].includes(action)) {
        ctx.cfg.embeds = templates(ctx).filter((item) => item.name !== name);
        db.save();
        return ctx.ok('Modèle supprimé', `Le modèle **${name}** a été retiré.`, [
          { name: 'Restants', value: `${ctx.cfg.embeds.length}` },
        ]);
      }

      const channel = ctx.args[1] ? resolveChannel(ctx.message, ctx.args[1]) : ctx.channel;
      if (!channel) return ctx.fail('Salon introuvable', 'Mentionne un salon textuel ou écris `ici`.');

      return publish(ctx, channel, { title: entry.title, body: entry.body });
    },
  },
  {
    name: 'easyembed',
    category: 'administration',
    description: 'Publier un message simple sans l’enregistrer',
    usage: '+easyembed [#salon] <titre> | <texte>',
    userPerms: ['ManageGuild'],
    botPerms: ['SendMessages'],
    async execute(ctx) {
      const source = String(ctx.rawArgs ?? ctx.args.join(' ')).trim();
      if (!source) {
        return ctx.info('Message simple', 'Écris un titre puis un texte, séparés par `|`.', [
          { name: 'Format', value: '`+easyembed Titre | Texte du message`' },
          { name: 'Salon', value: '`+easyembed #annonces Titre | Texte`' },
          { name: 'Retours à la ligne', value: 'Ils sont conservés.' },
          { name: 'Enregistrer', value: '`+saveembed <nom> | <titre> | <texte>`' },
        ]);
      }

      let rest = source;
      let channel = ctx.channel;
      const first = rest.split(/\s+/)[0];
      if (first && (first.startsWith('#') || first.startsWith('<#') || first.toLowerCase() === 'ici')) {
        const resolved = resolveChannel(ctx.message, first);
        if (!resolved) return ctx.fail('Salon introuvable', 'Mentionne un salon textuel ou écris `ici`.');
        channel = resolved;
        rest = rest.slice(first.length).trim();
      }

      const { title, body } = splitTitleBody(rest);
      if (!title || !body) {
        return ctx.fail('Contenu incomplet', 'Format attendu :\n`+easyembed <titre> | <texte>`\nLe titre et le texte sont obligatoires.');
      }

      return publish(ctx, channel, { title, body });
    },
  },
  {
    name: 'gwend',
    category: 'administration',
    description: 'Terminer un concours avant sa date de fin',
    usage: '+gwend <id>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const id = (ctx.args[0] ?? '').trim();
      if (!id) return ctx.fail('Identifiant manquant', 'Utilise `+gwend <id>`, par exemple `+gwend gw3`.');

      const result = await giveaways.endGiveaway(ctx.client, ctx.guild.id, id);

      if (!result.ok) return ctx.fail('Action impossible', result.message);

      return ctx.ok('Concours terminé', null, [
        { name: 'Identifiant', value: id },
        {
          name: 'Gagnant(s)',
          value: result.winners?.length ? result.winners.map((winner) => `<@${winner}>`).join(', ') : 'Aucun participant',
        },
      ]);
    },
  },
  {
    name: 'gwreroll',
    category: 'administration',
    description: 'Relancer le tirage d’un concours terminé',
    usage: '+gwreroll <id>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const id = (ctx.args[0] ?? '').trim();
      if (!id) return ctx.fail('Identifiant manquant', 'Utilise `+gwreroll <id>`, par exemple `+gwreroll gw3`.');

      const result = await giveaways.endGiveaway(ctx.client, ctx.guild.id, id, { reroll: true });

      if (!result.ok) return ctx.fail('Action impossible', result.message);

      return ctx.ok('Tirage relancé', null, [
        { name: 'Identifiant', value: id },
        {
          name: 'Nouveau gagnant',
          value: result.winners?.length ? result.winners.map((winner) => `<@${winner}>`).join(', ') : 'Aucun participant',
        },
      ]);
    },
  },
  {
    name: 'sethelp',
    category: 'administration',
    description: 'Définir un texte d’introduction pour l’aide',
    usage: '+sethelp <texte> | +sethelp reset',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const current = typeof ctx.cfg.helpText === 'string' ? ctx.cfg.helpText : '';
      const source = String(ctx.rawArgs ?? ctx.args.join(' ')).trim();

      if (!source) {
        return ctx.reply(
          comp.panel({
            eyebrow: 'Aide',
            title: 'Texte d’introduction',
            body: current || 'Aucun texte personnalisé. Le panneau d’aide reste standard.',
            fields: [
              { name: 'Définir', value: '`+sethelp Bienvenue sur mon serveur, lis les règles.`' },
              { name: 'Retirer', value: '`+sethelp reset`' },
              { name: 'Limite', value: '1500 caractères' },
            ],
            footer: '+sethelp',
            color: COLORS.base,
          }),
        );
      }

      if (['reset', 'retirer', 'off'].includes(source.toLowerCase())) {
        delete ctx.cfg.helpText;
        db.save();
        return ctx.ok('Texte retiré', 'Le panneau d’aide utilise de nouveau le texte standard.');
      }

      const text = truncateText(cleanText(source), 1500);
      if (!text) return ctx.fail('Texte vide', 'Écris un texte après la commande, ou `+sethelp reset`.');

      ctx.cfg.helpText = text;
      db.save();

      return ctx.ok('Texte enregistré', null, [
        { name: 'Aperçu', value: cut(text, 500) },
        { name: 'Retirer', value: '`+sethelp reset`' },
      ]);
    },
  },
];

module.exports = commands;
