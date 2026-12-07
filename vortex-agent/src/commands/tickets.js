'use strict';

const comp = require('../core/components');
const tickets = require('../core/tickets');
const db = require('../core/database');
const { resolveChannel, cut } = require('../core/helpers');
const { COLORS } = require('../core/constants');

const TICKET_HELP =
  '`+ticket` ouvre un ticket.\n' +
  '`+ticket list` affiche les tickets ouverts (staff).\n' +
  '`+ticket stats` résume l’activité du support.\n' +
  '`+ticket info` détaille le ticket courant.\n' +
  '`+ticket rename <nom>` renomme le salon du ticket (staff).';

function isManager(member) {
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
      const claimed = ticket.claimedBy ? `<@${ticket.claimedBy}>` : 'Personne';
      const channel = `<#${channelId}>`;
      return `**#${ticket.id}** ${channel}\nMembre : <@${ticket.userId}> - Prise en charge : ${claimed}\nOuvert ${timestamp(ticket.createdAt)}`;
    })
    .join('\n\n');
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

function sanitizeChannelName(input) {
  return String(input || '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function buildPanelContainer({ title, description }) {
  return comp.panel({
    title: title || 'Support',
    body:
      description ||
      'Un besoin d’aide, une question ou un signalement ?\nOuvre un ticket et l’équipe te répondra dans un salon privé.',
    fields: [
      { name: 'Comment ça marche', value: 'Clique sur le bouton ci-dessous. Un salon privé est créé, visible uniquement par toi et le support.' },
      { name: 'Règles', value: 'Un seul ticket par membre. Explique clairement ta demande dès le premier message.' },
    ],
    rows: [comp.row(comp.button('ticket:open', 'Ouvrir un ticket', 1))],
    footer: 'VORTEX AGENT - Système de tickets',
    color: COLORS.ticket,
  });
}

async function openTicket(ctx) {
  const config = ctx.cfg;
  const existing = Object.entries(config.tickets.open).find(([, ticket]) => ticket.userId === ctx.author.id);
  if (existing) {
    return ctx.warn('Ticket déjà ouvert', `Tu as déjà un ticket ouvert : <#${existing[0]}>.`);
  }

  if (!config.tickets.categoryId) {
    return ctx.fail('Configuration manquante', 'Aucune catégorie de tickets définie. Lance `+setup` ou `+ticketpanel`.');
  }

  try {
    const { channel, ticket } = await tickets.createTicket(ctx.guild, ctx.author, config);

    return ctx.ok('Ticket ouvert', `Ton ticket est disponible dans <#${channel.id}>.`, [
      { name: 'Numéro', value: `#${ticket.id}` },
      { name: 'Membre', value: `<@${ctx.author.id}>` },
      { name: 'Catégorie', value: `<#${config.tickets.categoryId}>` },
      { name: 'Support', value: config.tickets.supportRoleId ? `<@&${config.tickets.supportRoleId}>` : 'Rôles avec Gérer les salons' },
    ]);
  } catch (error) {
    return ctx.fail('Ouverture impossible', `Discord a refusé la création du salon.\n\`\`\`${String(error.message).slice(0, 300)}\`\`\``);
  }
}

const commands = [
  {
    name: 'ticket',
    category: 'tickets',
    description: 'Ouvrir un ticket de support et suivre les tickets ouverts',
    usage: '+ticket [open|list|stats|info|rename <nom>]',
    async execute(ctx) {
      const sub = (ctx.args[0] || '').toLowerCase();
      const config = ctx.cfg;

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

        return ctx.info('Tickets ouverts', extra > 0 ? `${body}\n\nEt ${extra} autre(s) ticket(s).` : body, [
          { name: 'Ouverts', value: `${entries.length}` },
          { name: 'Pris en charge', value: `${claimed}` },
          { name: 'Sans prise en charge', value: `${entries.length - claimed}` },
        ]);
      }

      if (sub === 'stats' || sub === 'statistiques') {
        if (!isManager(ctx.member)) {
          return ctx.fail('Permission refusée', 'Les statistiques sont réservées au staff.');
        }

        const entries = openEntries(config);
        const claimed = entries.filter(({ ticket }) => ticket.claimedBy).length;
        const oldest = entries.sort((a, b) => a.ticket.createdAt - b.ticket.createdAt)[0] ?? null;
        const openedToday = entries.filter(({ ticket }) => Date.now() - ticket.createdAt < 86400000).length;

        return ctx.info('Statistiques des tickets', null, [
          { name: 'Ouverts', value: `${entries.length}` },
          { name: 'Pris en charge', value: `${claimed}` },
          { name: 'Sans prise en charge', value: `${entries.length - claimed}` },
          { name: 'Ouverts ces 24 h', value: `${openedToday}` },
          { name: 'Plus ancien', value: oldest ? `#${oldest.ticket.id} ouvert ${timestamp(oldest.ticket.createdAt)}` : 'Aucun' },
          { name: 'Total historique', value: `#${config.tickets.counter}` },
          { name: 'Journal', value: config.tickets.logChannelId ? `<#${config.tickets.logChannelId}>` : 'Non configuré' },
        ]);
      }

      if (sub === 'info') {
        const ticket = requireTicket(ctx);
        if (!ticket) return null;
        return ctx.info(`Ticket #${ticket.id}`, null, ticketFields(ticket));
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
          { name: 'Ancien nom', value: cut(ctx.channel.name, 90) },
          { name: 'Nouveau nom', value: name },
        ]);
      }

      return ctx.info('Commande ticket', TICKET_HELP);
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
        { name: 'Message', value: `[Accéder au panneau](https://discord.com/channels/${ctx.guild.id}/${target.id}/${message.id})` },
        { name: 'Mise à jour', value: '`+ticketpanel update Titre | Description`' },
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

      return ctx.ok('Membres ajoutés au ticket', null, [
        { name: 'Ticket', value: `#${ticket.id}` },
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

      return ctx.ok('Membres retirés du ticket', null, [
        { name: 'Ticket', value: `#${ticket.id}` },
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
          title: 'Confirmer la fermeture',
          body: `Le ticket **#${ticket.id}** va être fermé et ce salon supprimé. Une transcription sera archivée dans ${
            ctx.cfg.tickets.logChannelId ? `<#${ctx.cfg.tickets.logChannelId}>` : 'le journal'
          }.`,
          fields: [
            { name: 'Membre', value: `<@${ticket.userId}>` },
            { name: 'Prise en charge', value: ticket.claimedBy ? `<@${ticket.claimedBy}>` : 'Personne' },
            { name: 'Ouvert depuis', value: timestamp(ticket.createdAt) },
            { name: 'Raison', value: reason },
          ],
          rows: [
            comp.row(
              comp.button(`ticket:close-confirm:${ctx.channel.id}`, 'Confirmer', 4),
              comp.button('ticket:close-cancel', 'Annuler', 2),
            ),
          ],
          footer: 'VORTEX AGENT - Ticket',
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
        title: `Transcription du ticket #${ticket.id}`,
        body: `La conversation a été exportée.\nMessages : ${transcript.count}`,
        fields: [
          { name: 'Salon', value: `#${cut(transcript.channelName, 80)}` },
          { name: 'Membre', value: `<@${ticket.userId}>` },
          { name: 'Prise en charge', value: ticket.claimedBy ? `<@${ticket.claimedBy}>` : 'Personne' },
          { name: 'Ouvert', value: timestamp(ticket.createdAt, 'f') },
          { name: 'Fichier', value: cut(transcript.fileName, 90) },
          { name: 'Journal', value: ctx.cfg.tickets.logChannelId ? `Copie envoyée dans <#${ctx.cfg.tickets.logChannelId}>` : 'Aucun journal configuré' },
        ],
        files: [comp.file(`attachment://${transcript.fileName}`)],
        footer: 'VORTEX AGENT - Transcriptions',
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
        return ctx.info(`Ticket #${ticket.id}`, null, [
          ...ticketFields(ticket),
          { name: 'Salon', value: `<#${ctx.channel.id}>` },
          { name: 'Commandes', value: '`+claim`, `+claim release`, `+claim info`' },
        ]);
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

        return ctx.ok('Ticket libéré', null, [
          { name: 'Ticket', value: `#${ticket.id}` },
          { name: 'Ancien responsable', value: `<@${previous}>` },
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

      ticket.claimedBy = ctx.author.id;
      db.save();

      await ctx.channel
        .setTopic(`Ticket ${ticket.id} - ${ticket.userTag} - pris en charge par ${ctx.author.tag}`)
        .catch(() => null);

      return ctx.ok('Ticket pris en charge', null, [
        { name: 'Ticket', value: `#${ticket.id}` },
        { name: 'Support', value: `<@${ctx.author.id}>` },
        { name: 'Ouvert depuis', value: timestamp(ticket.createdAt) },
        { name: 'Libération', value: '`+claim release`' },
      ]);
    },
  },
];

module.exports = commands;
