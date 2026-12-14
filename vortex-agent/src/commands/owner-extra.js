'use strict';

const comp = require('../core/components');
const db = require('../core/database');
const { isOwner } = require('../core/owners');
const { COLORS, PREFIX } = require('../core/constants');
const { cut, stripId } = require('../core/helpers');

const MAX_LIST = 20;

function ownerOnly(ctx) {
  if (isOwner(ctx.author)) return true;
  ctx.fail('Réservé au propriétaire', 'Cette commande est réservée au propriétaire du bot.');
  return false;
}

function blacklist() {
  const settings = db.getSettings();
  if (!Array.isArray(settings.blacklist)) settings.blacklist = [];
  return settings.blacklist;
}

function targetId(ctx) {
  const mention = ctx.message.mentions.users?.first?.() ?? null;
  if (mention?.id) return mention.id;

  for (const token of ctx.args) {
    const raw = stripId(token);
    if (/^\d{17,20}$/.test(raw)) return raw;
  }

  return null;
}

function listPanel(ctx, title) {
  const ids = blacklist();
  const footer = ids.length > MAX_LIST ? `Et ${ids.length - MAX_LIST} autre(s).` : null;

  return ctx.reply(
    comp.panel({
      eyebrow: 'Propriétaire',
      title,
      subtitle: `${ids.length} identifiant(s) bloqué(s)`,
      body: ids.length
        ? ids.slice(0, MAX_LIST).map((id) => `- \`${id}\``).join('\n')
        : 'Aucun identifiant bloqué. Les commandes restent ouvertes à tous.',
      fields: [
        { name: 'Bloquer', value: `\`${PREFIX}bl <membre|id>\`` },
        { name: 'Débloquer', value: `\`${PREFIX}unbl <membre|id>\`` },
      ],
      footer,
      color: ids.length ? COLORS.warning : COLORS.base,
      humor: false,
    }),
  );
}

const ownerExtra = [
  {
    name: 'bl',
    category: 'administration',
    description: 'Bloquer un membre sur tout le bot',
    usage: '+bl <membre|id|liste>',
    async execute(ctx) {
      if (!ownerOnly(ctx)) return;

      if (!ctx.args.length || ['liste', 'list'].includes(ctx.args[0].toLowerCase())) {
        return listPanel(ctx, 'Liste noire');
      }

      const id = targetId(ctx);
      if (!id) {
        return ctx.fail('Membre introuvable', `Mentionne un membre ou donne son identifiant.\n\`${ctx.command.usage}\``);
      }

      if (isOwner({ id })) {
        return ctx.fail('Action refusée', 'Le propriétaire du bot ne peut pas être bloqué.');
      }

      const ids = blacklist();
      if (ids.includes(id)) {
        return ctx.warn('Déjà bloqué', `L’identifiant \`${id}\` est déjà dans la liste noire.`, [
          { name: 'Identifiant', value: `\`${id}\`` },
          { name: 'Total', value: String(ids.length) },
        ]);
      }

      ids.push(id);
      db.save();

      return ctx.ok('Membre bloqué', `L’identifiant \`${id}\` ne peut plus utiliser les commandes du bot.`, [
        { name: 'Identifiant', value: `\`${id}\`` },
        { name: 'Membre', value: `<@${id}>` },
        { name: 'Total', value: String(ids.length) },
        { name: 'Retirer', value: `\`${PREFIX}unbl ${id}\`` },
      ]);
    },
  },
  {
    name: 'unbl',
    category: 'administration',
    description: 'Retirer un membre de la liste noire',
    usage: '+unbl <membre|id|liste>',
    async execute(ctx) {
      if (!ownerOnly(ctx)) return;

      if (!ctx.args.length || ['liste', 'list'].includes(ctx.args[0].toLowerCase())) {
        return listPanel(ctx, 'Liste noire');
      }

      const id = targetId(ctx);
      if (!id) {
        return ctx.fail('Membre introuvable', `Mentionne un membre ou donne son identifiant.\n\`${ctx.command.usage}\``);
      }

      const ids = blacklist();
      const index = ids.indexOf(id);
      if (index === -1) {
        return ctx.warn('Pas dans la liste', `L’identifiant \`${id}\` n’est pas bloqué.`, [
          { name: 'Identifiant', value: `\`${id}\`` },
          { name: 'Total', value: String(ids.length) },
        ]);
      }

      ids.splice(index, 1);
      db.save();

      return ctx.ok('Membre débloqué', `L’identifiant \`${id}\` peut de nouveau utiliser les commandes.`, [
        { name: 'Identifiant', value: `\`${id}\`` },
        { name: 'Membre', value: `<@${id}>` },
        { name: 'Total', value: String(ids.length) },
      ]);
    },
  },
  {
    name: 'leave',
    category: 'administration',
    description: 'Faire quitter un serveur au bot',
    usage: '+leave <id-serveur> confirmer',
    async execute(ctx) {
      if (!ownerOnly(ctx)) return;

      if (!ctx.args.length) {
        return ctx.reply(
          comp.panel({
            eyebrow: 'Propriétaire',
            title: 'Quitter un serveur',
            body: 'Indique l’identifiant du serveur. Le bot quitte ce serveur définitivement.',
            fields: [
              { name: 'Exemple', value: `\`${PREFIX}leave 123456789012345678 confirmer\`` },
              { name: 'Liste', value: `\`${PREFIX}serveurs\`` },
            ],
            footer: 'Action irréversible sans nouvelle invitation',
            color: COLORS.warning,
            humor: false,
          }),
        );
      }

      const id = stripId(ctx.args[0]);
      const guild = /^\d{17,20}$/.test(id) ? ctx.client.guilds.cache.get(id) ?? null : null;

      if (!guild) {
        return ctx.fail('Serveur introuvable', `Aucun serveur avec l’identifiant \`${cut(id || ctx.args[0], 30)}\`.\nConsulte la liste avec \`${PREFIX}serveurs\`.`);
      }

      if (guild.id === ctx.guild.id) {
        return ctx.fail('Action refusée', 'Utilise cette commande depuis un autre serveur : le bot ne peut pas quitter le serveur où tu l’envoies.');
      }

      const confirmed = (ctx.args[1] ?? '').toLowerCase() === 'confirmer';
      if (!confirmed) {
        return ctx.warn('Confirmation requise', `Le bot va quitter **${cut(guild.name, 80)}** (${guild.memberCount} membres).`, [
          { name: 'Serveur', value: `\`${guild.id}\`` },
          { name: 'Confirmer', value: `\`${PREFIX}leave ${guild.id} confirmer\`` },
        ]);
      }

      try {
        await guild.leave();
      } catch (error) {
        return ctx.fail('Départ impossible', `Discord a refusé l’action.\n\`\`\`${String(error.message ?? error).slice(0, 300)}\`\`\``);
      }

      return ctx.ok('Serveur quitté', `Le bot a quitté **${cut(guild.name, 80)}**.`, [
        { name: 'Serveur', value: `\`${guild.id}\`` },
        { name: 'Membres', value: String(guild.memberCount) },
      ]);
    },
  },
];

module.exports = ownerExtra;
