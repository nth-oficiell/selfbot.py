'use strict';

const { ChannelType } = require('discord.js');
const comp = require('../core/components');
const tickets = require('../core/tickets');
const ratings = require('../core/ratings');
const db = require('../core/database');
const { resolveChannel, cut } = require('../core/helpers');
const { isOwner } = require('../core/owners');
const { COLORS } = require('../core/constants');

const TICKET_HELP = [
  '`+ticket` · ouvre un ticket',
  '`+ticket categorie [#catégorie]` · catégorie des salons de ticket (staff)',
  '`+ticket salon [#salon]` · publie le panneau de tickets (staff)',
  '`+ticket logs [#salon]` · journal des tickets (staff)',
  '`+ticket list` · tickets ouverts (staff)',
  '`+ticket stats` · activité et notes du support',
  '`+ticket info` · détail du ticket courant',
  '`+ticket rename <nom>` · renomme le salon (staff)',
].join('\n');

function isManager(member) {
  if (isOwner(member)) return true;
  return Boolean(member?.permissions?.has('ManageChannels') || member?.permissions?.has('Administrator'));
}

function isOwnerOrManager(ctx, ticket) {
  return ticket.userId === ctx.author.id || isManager(ctx.member);
}

function requireTicket(ctx) {
  const ticket = tickets.getTicket(ctx.guild.id, ctx.channel.id);
  if (!ticket) {
    ctx.fail('Salon invalide', 'Cette commande s’utilise uniquement dans un salon de ticket.');
    return null;
  }
  return ticket;
}

function timestamp(milliseconds, style = 'R') {
  return `<t:${Math.floor(Number(milliseconds) / 1000)}:${style}>`;
}

function openEntries(config) {
  return Object.entries(config.tickets.open).map(([channelId, ticket]) => ({ channelId, ticket }));
}

function listChannelIds(config, limit = 20) {
  const entries = openEntries(config).slice(0, limit);
  return entries
    .map(({ channelId, ticket }) => {
      const claimed = ticket.claimedBy ? `<@${ticket.claimedBy}>` : 'Libre';
      return `**#${ticket.id}** · <#${channelId}>\n<@${ticket.userId}> · ${claimed} · ${timestamp(ticket.createdAt)}`;
    })
    .join('\n');
}

function ticketFields(ticket) {
  return [
    { name: 'Ticket', value: `#${ticket.id}` },
    { name: 'Membre', value: `<@${ticket.userId}> (${cut(ticket.userTag, 60)})` },
    { name: 'Prise en charge', value: ticket.claimedBy ? `<@${ticket.claimedBy}>` : 'Personne' },
    { name: 'Ouvert', value: `${timestamp(ticket.createdAt, 'f')} (${timestamp(ticket.createdAt)})` },
  ];
}

function collectMembers(ctx) {
  const members = new Map();
  for (const member of ctx.message.mentions.members?.values?.() ?? []) {
    members.set(member.id, member);
  }

  for (const token of ctx.args) {
    const id = String(token).replace(/[<@!>]/g, '');
    if (!/^\d{17,20}$/.test(id)) continue;
    const member = ctx.guild.members.cache.get(id) ?? null;
    if (member) members.set(member.id, member);
  }

  return [...members.values()];
}

function findCategory(ctx, token) {
  const raw = String(token ?? '').trim();
  const id = raw.replace(/[<#>]/g, '');
  const name = raw.replace(/^#/, '').toLowerCase();

  return (
    [...ctx.guild.channels.cache.values()].find(
      (channel) =>
        channel.type === ChannelType.GuildCategory &&
        (channel.id === id || channel.name.toLowerCase() === name),
    ) ?? null
  );
}

// +ticket categorie : sans argument, crée la catégorie si elle manque.
async function configureCategory(ctx) {
  const config = ctx.cfg;
  const token = ctx.args[1];

  if (token) {
    const category = findCategory(ctx, token);
    if (!category) {
      return ctx.fail('Catégorie introuvable', 'Mentionne une catégorie existante.\n`+ticket categorie #TICKETS`');
    }

    config.tickets.categoryId = category.id;
    db.save();
    return ctx.ok('Catégorie des tickets définie', `Les nouveaux tickets iront dans **${category.name}**.`, [
      { name: 'Catégorie', value: `<#${category.id}>` },
    ]);
  }

  const current = config.tickets.categoryId ? ctx.guild.channels.cache.get(config.tickets.categoryId) : null;
  if (current) {
    return ctx.info('Catégorie déjà définie', `Les tickets sont créés dans **${current.name}**.`, [
      { name: 'Catégorie', value: `<#${current.id}>` },
      { name: 'Pour changer', value: '`+ticket categorie #autre-categorie`' },
    ]);
  }

  let category;
  try {
    category = await ctx.guild.channels.create({
      name: 'TICKETS',
      type: ChannelType.GuildCategory,
      reason: `Configuration des tickets par ${ctx.author.tag}`,
    });
  } catch (error) {
    return ctx.fail('Création impossible', `Discord a refusé la catégorie.\n\`\`\`${String(error.message).slice(0, 300)}\`\`\``);
  }

  config.tickets.categoryId = category.id;
  db.save();
  return ctx.ok('Catégorie des tickets créée', `Les nouveaux tickets iront dans **${category.name}**.`, [
    { name: 'Catégorie', value: `<#${category.id}>` },
    { name: 'Étape suivante', value: '`+ticket salon #salon` pour publier le panneau' },
  ]);
}

// +ticket salon : publie le panneau dans le salon indiqué, sinon le salon courant.
async function configurePanelChannel(ctx) {
  const config = ctx.cfg;
  let target = ctx.channel;

  if (ctx.args[1]) {
    target = resolveChannel(ctx.message, ctx.args[1]);
    if (!target?.isSendable?.()) {
      return ctx.fail('Salon introuvable', 'Mentionne un salon textuel où je peux écrire.\n`+ticket salon #support`');
    }
  }

  if (config.tickets.panelChannelId === target.id && config.tickets.panelMessageId) {
    return ctx.info('Panneau déjà en place', `Le panneau est dans <#${target.id}>.`, [
      { name: 'Pour le refaire', value: '`+ticketpanel update`' },
    ]);
  }

  let message;
  try {
    message = await target.send(
      comp.payload(buildPanelContainer({ title: config.tickets.panelTitle || 'Support', description: config.tickets.panelDescription })),
    );
  } catch (error) {
    return ctx.fail('Envoi impossible', `Discord a refusé l’envoi du panneau.\n\`\`\`${String(error.message).slice(0, 300)}\`\`\``);
  }

  config.tickets.panelChannelId = target.id;
  config.tickets.panelMessageId = message.id;
  db.save();

  return ctx.ok('Panneau de tickets publié', null, [
    { name: 'Salon', value: `<#${target.id}>` },
    { name: 'Ouvrir', value: 'Le bouton **Ouvrir un ticket** est actif.' },
  ]);
}

// +ticket logs : sans argument, crée le salon de journal.
async function configureLogChannel(ctx) {
  const config = ctx.cfg;
  let channel = null;

  if (ctx.args[1]) {
    channel = resolveChannel(ctx.message, ctx.args[1]);
    if (!channel?.isSendable?.()) {
      return ctx.fail('Salon introuvable', 'Mentionne un salon textuel où je peux écrire.\n`+ticket logs #vortex-tickets`');
    }
  } else if (config.tickets.logChannelId) {
    const current = ctx.guild.channels.cache.get(config.tickets.logChannelId);
    if (current) {
      return ctx.info('Journal déjà défini', `Les transcriptions vont dans <#${current.id}>.`, [
        { name: 'Pour changer', value: '`+ticket logs #autre-salon`' },
      ]);
    }
  }

  if (!channel) {
    try {
      channel = await ctx.guild.channels.create({
        name: 'vortex-tickets',
        type: ChannelType.GuildText,
        topic: 'Transcriptions et fermetures de tickets',
        reason: `Configuration des tickets par ${ctx.author.tag}`,
      });
    } catch (error) {
      return ctx.fail('Création impossible', `Discord a refusé le salon.\n\`\`\`${String(error.message).slice(0, 300)}\`\`\``);
    }
  }

  config.tickets.logChannelId = channel.id;
  db.save();

  return ctx.ok('Journal des tickets configuré', `Transcriptions et fermetures iront dans <#${channel.id}>.`);
}

function sanitizeChannelName(input) {
  return String(input || '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function buildPanelContainer({ title, description }) {
  return comp.panel({
    eyebrow: 'Support',
    title: title || 'Support',
    body:
      description ||
      'Une question, un souci ou un signalement ? Ouvre un ticket privé. L’équipe te répond dans un salon dédié.',
    fields: [
      { name: 'Comment ça marche', value: 'Clique sur **Ouvrir un ticket**. Un salon privé est créé pour toi et le support.' },
      { name: 'À savoir', value: 'Un seul ticket par membre. Explique ta demande dès le premier message.' },
    ],
    rows: [comp.row(comp.button('ticket:open', 'Ouvrir un ticket', 1))],
    footer: 'Système de tickets',
    color: COLORS.ticket,
  });
}

async function openTicket(ctx) {
  const config = ctx.cfg;
  const existing = Object.entries(config.tickets.open).find(([, ticket]) => ticket.userId === ctx.author.id);
  if (existing) {
    return ctx.warn('Ticket déjà ouvert', `Tu as déjà un ticket actif : <#${existing[0]}>.`);
  }

  if (!config.tickets.categoryId) {
    return ctx.fail('Configuration manquante', 'Aucune catégorie de tickets définie. Lance `+ticket categorie`.');
  }

  try {
    const { channel, ticket } = await tickets.createTicket(ctx.guild, ctx.author, config);

    return ctx.ok('Ticket ouvert', `Ton salon privé : <#${channel.id}>.`, [
      { name: 'Ticket', value: `#${ticket.id}` },
      { name: 'Support', value: config.tickets.supportRoleId ? `<@&${config.tickets.supportRoleId}>` : 'Rôles avec Gérer les salons' },
      { name: 'Suite', value: 'Décris ta demande dans le salon du ticket.' },
    ]);
  } catch (error) {
    if (error.code === 'TICKET_BLACKLIST' || error.code === 'TICKET_MAX_OPEN' || error.code === 'TICKET_COOLDOWN') {
      return ctx.warn('Ouverture refusée', error.message);
    }
    return ctx.fail('Ouverture impossible', `Discord a refusé la création du salon.\n\`\`\`${String(error.message).slice(0, 300)}\`\`\``);
  }
}

const commands = [
  {
    name: 'ticket',
    category: 'tickets',
    description: 'Ouvrir un ticket de support et suivre les tickets ouverts',
    usage: '+ticket [categorie [#catégorie]|salon [#salon]|logs [#salon]|list|stats|info|rename <nom>]',
    async execute(ctx) {
      const sub = (ctx.args[0] || '').toLowerCase();
      const config = ctx.cfg;

      if (['categorie', 'catégorie', 'category', 'cat'].includes(sub)) {
        if (!isManager(ctx.member)) {
          return ctx.fail('Permission refusée', 'Seul le staff peut configurer la catégorie des tickets.');
        }
        return configureCategory(ctx);
      }

      if (['salon', 'panneau', 'panel', 'channel'].includes(sub)) {
        if (!isManager(ctx.member)) {
          return ctx.fail('Permission refusée', 'Seul le staff peut publier le panneau de tickets.');
        }
        return configurePanelChannel(ctx);
      }

      if (['logs', 'journal', 'transcriptions'].includes(sub)) {
        if (!isManager(ctx.member)) {
          return ctx.fail('Permission refusée', 'Seul le staff peut configurer le journal des tickets.');
        }
        return configureLogChannel(ctx);
      }

      if (!sub || sub === 'open' || sub === 'ouvrir') {
        return openTicket(ctx);
      }

      if (sub === 'list' || sub === 'liste') {
        if (!isManager(ctx.member)) {
          return ctx.fail('Permission refusée', 'La liste des tickets est réservée au staff.');
        }

        const entries = openEntries(config);
        if (!entries.length) return ctx.info('Aucun ticket ouvert', 'Aucun ticket n’est actuellement ouvert.');

        const shown = entries.slice(0, 20);
        const extra = entries.length - shown.length;
        const body = listChannelIds(config, 20);
        const claimed = entries.filter(({ ticket }) => ticket.claimedBy).length;

        return ctx.reply(
          comp.panel({
            eyebrow: 'Support',
            title: 'Tickets ouverts',
            body: extra > 0 ? `${body}\n\nEt ${extra} autre(s) ticket(s).` : body,
            fields: [
              { name: 'Ouverts', value: `${entries.length}` },
              { name: 'Pris en charge', value: `${claimed}` },
              { name: 'Libres', value: `${entries.length - claimed}` },
            ],
            footer: 'Ouvre un ticket avec +ticket',
            color: COLORS.ticket,
          }),
        );
      }

      if (sub === 'stats' || sub === 'statistiques') {
        if (!isManager(ctx.member)) {
          return ctx.fail('Permission refusée', 'Les statistiques sont réservées au staff.');
        }

        const entries = openEntries(config);
        const claimed = entries.filter(({ ticket }) => ticket.claimedBy).length;
        const oldest = entries.sort((a, b) => a.ticket.createdAt - b.ticket.createdAt)[0] ?? null;
        const openedToday = entries.filter(({ ticket }) => Date.now() - ticket.createdAt < 86400000).length;
        const noteStats = ratings.stats(config);
        const reminder = config.tickets.reminders ?? { enabled: false, hours: 12 };

        return ctx.reply(
          comp.panel({
            eyebrow: 'Support',
            title: 'Statistiques des tickets',
            body: noteStats.total
              ? `Moyenne du support : **${noteStats.average.toFixed(2)}/5** ${comp.stars(noteStats.average)}`
              : 'Aucune note du support enregistrée pour le moment.',
            fields: [
              { name: 'Ouverts', value: `${entries.length}` },
              { name: 'Pris en charge', value: `${claimed}` },
              { name: 'Libres', value: `${entries.length - claimed}` },
              { name: 'Ouverts ces 24 h', value: `${openedToday}` },
              { name: 'Plus ancien', value: oldest ? `#${oldest.ticket.id} ouvert ${timestamp(oldest.ticket.createdAt)}` : 'Aucun' },
              { name: 'Notes', value: noteStats.total ? `${comp.stars(noteStats.average)} · ${noteStats.total} avis` : 'Aucune' },
              { name: 'Rappels', value: reminder.enabled ? `Toutes les ${reminder.hours} h sans réponse` : 'Désactivés' },
            ],
            footer: '+ratings · +ticketreminder',
            color: COLORS.ticket,
          }),
        );
      }

      if (sub === 'info') {
        const ticket = requireTicket(ctx);
        if (!ticket) return null;
        return ctx.reply(
          comp.panel({
            eyebrow: 'Support',
            title: `Ticket #${ticket.id}`,
            body: `Salon privé ouvert avec le support.`,
            fields: ticketFields(ticket),
            footer: ticket.claimedBy ? 'Ticket pris en charge' : 'Ticket libre - +claim pour le suivre',
            color: COLORS.ticket,
          }),
        );
      }

      if (sub === 'rename' || sub === 'renommer') {
        if (!isManager(ctx.member)) {
          return ctx.fail('Permission refusée', 'Seul le staff peut renommer un ticket.');
        }

        const ticket = requireTicket(ctx);
        if (!ticket) return null;

        const wanted = sanitizeChannelName(ctx.args.slice(1).join(' '));
        if (!wanted) {
          return ctx.fail('Nom invalide', 'Fournis un nom de salon valide.\n`+ticket rename paiement`');
        }

        const name = `ticket-${ticket.id}-${wanted}`.slice(0, 100);
        try {
          await ctx.channel.setName(name, `Ticket renommé par ${ctx.author.tag}`);
        } catch (error) {
          return ctx.fail('Renommage impossible', `Discord a refusé le changement.\n\`\`\`${String(error.message).slice(0, 300)}\`\`\``);
        }

        return ctx.ok('Ticket renommé', null, [
          { name: 'Avant', value: `\`${cut(ctx.channel.name, 90)}\`` },
          { name: 'Après', value: `\`${name}\`` },
        ]);
      }

      return ctx.reply(
        comp.panel({
          eyebrow: 'Support',
          title: 'Commande ticket',
          body: TICKET_HELP,
          footer: 'Un ticket par membre',
          color: COLORS.ticket,
        }),
      );
    },
  },
  {
    name: 'ticketpanel',
    category: 'tickets',
    description: 'Créer ou mettre à jour le panneau de tickets',
    usage: '+ticketpanel [#salon] [update] [titre | description]',
    userPerms: ['ManageChannels'],
    botPerms: ['ManageChannels'],
    async execute(ctx) {
      const config = ctx.cfg;
      let rest = [...ctx.args];

      const update = ['update', 'maj', 'éditer', 'editer'].includes((rest[0] || '').toLowerCase());
      if (update) rest.shift();

      const channel = resolveChannel(ctx.message, rest[0]) ?? null;
      if (channel) rest.shift();

      if (update) {
        const targetChannel =
          channel ??
          (config.tickets.panelChannelId ? ctx.guild.channels.cache.get(config.tickets.panelChannelId) ?? null : null);

        if (!targetChannel?.isSendable?.()) {
          return ctx.fail('Panneau introuvable', 'Aucun panneau enregistré. Crée-le avec `+ticketpanel #salon Titre`.');
        }

        if (!config.tickets.panelMessageId) {
          return ctx.fail('Message introuvable', 'Le panneau enregistré n’a plus d’identifiant de message.');
        }

        const message = await targetChannel.messages.fetch(config.tickets.panelMessageId).catch(() => null);
        if (!message) return ctx.fail('Message introuvable', 'Le panneau a été supprimé. Recrée-le sans `update`.');

        const text = rest.join(' ').trim();
        const [rawTitle, rawDescription] = text.split('|').map((part) => (part ?? '').trim());
        const title = rawTitle || config.tickets.panelTitle || 'Support';
        const description = rawDescription || config.tickets.panelDescription || null;

        try {
          await message.edit({ components: [buildPanelContainer({ title, description })] });
        } catch (error) {
          return ctx.fail('Mise à jour impossible', `Discord a refusé l’édition.\n\`\`\`${String(error.message).slice(0, 300)}\`\`\``);
        }

        config.tickets.panelChannelId = targetChannel.id;
        config.tickets.panelMessageId = message.id;
        config.tickets.panelTitle = title;
        config.tickets.panelDescription = description ?? undefined;
        db.save();

        return ctx.ok('Panneau mis à jour', null, [
          { name: 'Salon', value: `<#${targetChannel.id}>` },
          { name: 'Titre', value: title },
          { name: 'Description', value: description ? cut(description, 200) : 'Par défaut' },
        ]);
      }

      const target = channel ?? ctx.channel;
      if (!target?.isSendable?.()) {
        return ctx.fail('Salon introuvable', 'Mentionne un salon textuel où j’ai la permission d’écrire.\n`+ticketpanel #support Support`');
      }

      const text = rest.join(' ').trim();
      const [rawTitle, rawDescription] = text.split('|').map((part) => (part ?? '').trim());
      const title = rawTitle || 'Support';
      const description = rawDescription || null;

      let message;
      try {
        message = await target.send(comp.payload(buildPanelContainer({ title, description })));
      } catch (error) {
        return ctx.fail('Envoi impossible', `Discord a refusé l’envoi du panneau.\n\`\`\`${String(error.message).slice(0, 300)}\`\`\``);
      }

      config.tickets.panelChannelId = target.id;
      config.tickets.panelMessageId = message.id;
      config.tickets.panelTitle = title;
      config.tickets.panelDescription = description ?? undefined;
      db.save();

      return ctx.ok('Panneau de tickets créé', null, [
        { name: 'Salon', value: `<#${target.id}>` },
        { name: 'Titre', value: title },
        { name: 'Description', value: description ? cut(description, 200) : 'Par défaut' },
        { name: 'Message', value: `[Ouvrir le panneau](https://discord.com/channels/${ctx.guild.id}/${target.id}/${message.id})` },
        { name: 'Pour modifier', value: '`+ticketpanel update Titre | Description`' },
      ]);
    },
  },
  {
    name: 'add',
    category: 'tickets',
    description: 'Ajouter un ou plusieurs membres au ticket',
    usage: '+add <membre> [membre...]',
    userPerms: ['ManageChannels'],
    async execute(ctx) {
      const ticket = requireTicket(ctx);
      if (!ticket) return null;

      const members = collectMembers(ctx);
      if (!members.length) {
        return ctx.fail('Membre introuvable', 'Mentionne au moins un membre du serveur.\n`+add @membre`');
      }

      const added = [];
      const already = [];
      const failed = [];

      for (const member of members) {
        if (member.id === ticket.userId) {
          already.push(member.id);
          continue;
        }

        const overwrite = ctx.channel.permissionOverwrites.cache.get(member.id) ?? null;
        if (overwrite?.allow?.has('ViewChannel')) {
          already.push(member.id);
          continue;
        }

        try {
          await ctx.channel.permissionOverwrites.edit(
            member.id,
            {
              ViewChannel: true,
              SendMessages: true,
              ReadMessageHistory: true,
              AttachFiles: true,
            },
            { reason: `Ajouté au ticket #${ticket.id} par ${ctx.author.tag}` },
          );
          added.push(member.id);
        } catch {
          failed.push(member.id);
        }
      }

      if (!added.length && !already.length && failed.length) {
        return ctx.fail('Ajout impossible', 'Discord a refusé toutes les permissions. Vérifie mes droits sur ce salon.');
      }

      return ctx.ok('Membres ajoutés', `Ticket **#${ticket.id}**.`, [
        { name: 'Ajoutés', value: added.length ? added.slice(0, 10).map((id) => `<@${id}>`).join(', ') : 'Aucun' },
        { name: 'Déjà présents', value: already.length ? already.slice(0, 10).map((id) => `<@${id}>`).join(', ') : 'Aucun' },
        { name: 'Échecs', value: failed.length ? failed.slice(0, 10).map((id) => `<@${id}>`).join(', ') : 'Aucun' },
      ]);
    },
  },
  {
    name: 'remove',
    category: 'tickets',
    description: 'Retirer un ou plusieurs membres du ticket',
    usage: '+remove <membre> [membre...]',
    userPerms: ['ManageChannels'],
    async execute(ctx) {
      const ticket = requireTicket(ctx);
      if (!ticket) return null;

      const members = collectMembers(ctx);
      if (!members.length) {
        return ctx.fail('Membre introuvable', 'Mentionne au moins un membre du serveur.\n`+remove @membre`');
      }

      const removed = [];
      const absent = [];
      const failed = [];
      const blocked = [];

      for (const member of members) {
        if (member.id === ticket.userId) {
          blocked.push(member.id);
          continue;
        }

        const overwrite = ctx.channel.permissionOverwrites.cache.get(member.id) ?? null;
        if (!overwrite) {
          absent.push(member.id);
          continue;
        }

        try {
          await ctx.channel.permissionOverwrites.delete(
            member.id,
            `Retiré du ticket #${ticket.id} par ${ctx.author.tag}`,
          );
          removed.push(member.id);
        } catch {
          failed.push(member.id);
        }
      }

      return ctx.ok('Membres retirés', `Ticket **#${ticket.id}**.`, [
        { name: 'Retirés', value: removed.length ? removed.slice(0, 10).map((id) => `<@${id}>`).join(', ') : 'Aucun' },
        { name: 'Absents du ticket', value: absent.length ? absent.slice(0, 10).map((id) => `<@${id}>`).join(', ') : 'Aucun' },
        { name: 'Propriétaire protégé', value: blocked.length ? blocked.map((id) => `<@${id}>`).join(', ') : 'Aucun' },
        { name: 'Échecs', value: failed.length ? failed.slice(0, 10).map((id) => `<@${id}>`).join(', ') : 'Aucun' },
      ]);
    },
  },
  {
    name: 'close',
    category: 'tickets',
    description: 'Fermer le ticket courant',
    usage: '+close [raison]',
    async execute(ctx) {
      const ticket = requireTicket(ctx);
      if (!ticket) return null;

      if (!isOwnerOrManager(ctx, ticket)) {
        return ctx.fail('Permission refusée', 'Seul le membre concerné ou le support peut fermer ce ticket.');
      }

      const reason = cut(ctx.args.join(' ').trim() || 'Aucune raison fournie', 300);

      return ctx.reply(
        comp.panel({
          eyebrow: 'Ticket',
          title: `Fermer le ticket #${ticket.id}`,
          body: `Le salon sera supprimé et une transcription archivée dans ${
            ctx.cfg.tickets.logChannelId ? `<#${ctx.cfg.tickets.logChannelId}>` : 'le journal'
          }.`,
          fields: [
            { name: 'Membre', value: `<@${ticket.userId}>` },
            { name: 'Support', value: ticket.claimedBy ? `<@${ticket.claimedBy}>` : 'Personne' },
            { name: 'Ouvert depuis', value: timestamp(ticket.createdAt) },
            { name: 'Raison', value: reason },
          ],
          rows: [
            comp.row(
              comp.button(`ticket:close-confirm:${ctx.channel.id}`, 'Confirmer', 4),
              comp.button('ticket:close-cancel', 'Annuler', 2),
            ),
          ],
          footer: 'Le membre recevra une demande de note',
          color: COLORS.error,
        }),
      );
    },
  },
  {
    name: 'transcript',
    category: 'tickets',
    description: 'Exporter la conversation du ticket',
    usage: '+transcript',
    botPerms: ['ReadMessageHistory', 'AttachFiles'],
    async execute(ctx) {
      const ticket = requireTicket(ctx);
      if (!ticket) return null;

      if (!isOwnerOrManager(ctx, ticket)) {
        return ctx.fail('Permission refusée', 'Seul le membre concerné ou le support peut exporter la conversation.');
      }

      let transcript;
      try {
        transcript = await tickets.sendTranscript(ctx.channel, ctx.cfg, {
          title: `Transcription du ticket #${ticket.id}`,
        });
      } catch (error) {
        return ctx.fail('Transcription impossible', `Discord a refusé la lecture des messages.\n\`\`\`${String(error.message).slice(0, 300)}\`\`\``);
      }

      const container = comp.panel({
        eyebrow: 'Transcription',
        title: `Ticket #${ticket.id}`,
        body: `Conversation exportée · **${transcript.count}** message(s).`,
        fields: [
          { name: 'Salon', value: `#${cut(transcript.channelName, 80)}` },
          { name: 'Membre', value: `<@${ticket.userId}>` },
          { name: 'Support', value: ticket.claimedBy ? `<@${ticket.claimedBy}>` : 'Personne' },
          { name: 'Ouvert', value: timestamp(ticket.createdAt, 'f') },
          { name: 'Fichier', value: `\`${cut(transcript.fileName, 90)}\`` },
          { name: 'Journal', value: ctx.cfg.tickets.logChannelId ? `Copie envoyée dans <#${ctx.cfg.tickets.logChannelId}>` : 'Aucun journal configuré' },
        ],
        files: [comp.file(`attachment://${transcript.fileName}`)],
        footer: 'Transcriptions',
        color: COLORS.ticket,
      });

      try {
        await ctx.channel.send({
          ...comp.payload(container),
          files: [{ attachment: Buffer.from(transcript.html), name: transcript.fileName }],
        });
      } catch (error) {
        return ctx.fail('Envoi impossible', `Le fichier n’a pas pu être envoyé.\n\`\`\`${String(error.message).slice(0, 300)}\`\`\``);
      }

      return null;
    },
  },
  {
    name: 'claim',
    category: 'tickets',
    description: 'Prendre en charge, libérer ou consulter un ticket',
    usage: '+claim [release|info]',
    async execute(ctx) {
      const ticket = requireTicket(ctx);
      if (!ticket) return null;

      const sub = (ctx.args[0] || '').toLowerCase();

      if (sub === 'info') {
        return ctx.reply(
          comp.panel({
            eyebrow: 'Support',
            title: `Ticket #${ticket.id}`,
            body: 'État de la prise en charge du ticket courant.',
            fields: [
              ...ticketFields(ticket),
              { name: 'Salon', value: `<#${ctx.channel.id}>` },
              { name: 'Commandes', value: '`+claim` · `+claim release` · `+claim info`' },
            ],
            footer: 'Prise en charge du support',
            color: COLORS.ticket,
          }),
        );
      }

      if (sub === 'release' || sub === 'liberer' || sub === 'libérer') {
        if (!ticket.claimedBy) {
          return ctx.info('Ticket libre', 'Aucune prise en charge n’est enregistrée sur ce ticket.');
        }

        if (ticket.claimedBy !== ctx.author.id && !isManager(ctx.member)) {
          return ctx.fail('Permission refusée', 'Seul le membre qui suit ce ticket ou le staff peut le libérer.');
        }

        const previous = ticket.claimedBy;
        ticket.claimedBy = null;
        db.save();

        await ctx.channel
          .setTopic(`Ticket ${ticket.id} - ${ticket.userTag}`)
          .catch(() => null);

        return ctx.ok('Ticket libéré', `Le ticket **#${ticket.id}** est de nouveau libre.`, [
          { name: 'Ancien responsable', value: `<@${previous}>` },
          { name: 'Reprendre', value: '`+claim`' },
        ]);
      }

      if (!isManager(ctx.member)) {
        return ctx.fail('Permission refusée', 'Seul le staff peut prendre en charge un ticket.');
      }

      if (ticket.claimedBy === ctx.author.id) {
        return ctx.info('Déjà pris en charge', 'Tu es déjà responsable de ce ticket.');
      }

      if (ticket.claimedBy) {
        return ctx.warn('Ticket déjà pris en charge', `Ce ticket est suivi par <@${ticket.claimedBy}>.`);
      }

      if (tickets.claimLimitReached(ctx.cfg, ctx.author.id)) {
        return ctx.warn('Limite atteinte', 'Tu as atteint la limite de tickets pris en charge simultanément.');
      }

      ticket.claimedBy = ctx.author.id;
      db.save();

      await ctx.channel
        .setTopic(`Ticket ${ticket.id} - ${ticket.userTag} - pris en charge par ${ctx.author.tag}`)
        .catch(() => null);

      return ctx.ok('Ticket pris en charge', `Tu suis maintenant le ticket **#${ticket.id}**.`, [
        { name: 'Support', value: `<@${ctx.author.id}>` },
        { name: 'Ouvert depuis', value: timestamp(ticket.createdAt) },
        { name: 'Pour libérer', value: '`+claim release`' },
      ]);
    },
  },
];

module.exports = commands;
