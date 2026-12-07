'use strict';

const comp = require('../core/components');
const tickets = require('../core/tickets');
const db = require('../core/database');
const { resolveTarget, resolveChannel } = require('../core/helpers');

const commands = [
  {
    name: 'ticket',
    category: 'tickets',
    description: 'Ouvrir un ticket de support',
    usage: '+ticket',
    async execute(ctx) {
      const config = ctx.cfg;
      const existing = Object.entries(config.tickets.open).find(([, ticket]) => ticket.userId === ctx.author.id);
      if (existing) {
        return ctx.warn('Ticket déjà ouvert', `Tu as déjà un ticket ouvert : <#${existing[0]}>.`);
      }

      if (!config.tickets.categoryId) {
        return ctx.fail('Configuration manquante', 'Aucune catégorie de tickets définie. Lance `+setup` ou `+ticketpanel`.');
      }

      const { channel, ticket } = await tickets.createTicket(ctx.guild, ctx.author, config);

      return ctx.ok('Ticket ouvert', `Ton ticket est disponible dans <#${channel.id}>.`, [
        { name: 'Numéro', value: `#${ticket.id}` },
        { name: 'Membre', value: `<@${ctx.author.id}>` },
      ]);
    },
  },
  {
    name: 'ticketpanel',
    category: 'tickets',
    description: 'Créer un panneau de tickets',
    usage: '+ticketpanel [#salon] [titre]',
    userPerms: ['ManageChannels'],
    botPerms: ['ManageChannels'],
    async execute(ctx) {
      const channel = resolveChannel(ctx.message, ctx.args[0]) ?? ctx.channel;
      const title = ctx.args.slice(resolveChannel(ctx.message, ctx.args[0]) ? 1 : 0).join(' ').trim() || 'Support';

      const message = await channel.send(comp.payload(tickets.buildPanel(title)));
      ctx.cfg.tickets.panelChannelId = channel.id;
      ctx.cfg.tickets.panelMessageId = message.id;
      db.save();

      return ctx.ok('Panneau de tickets créé', null, [
        { name: 'Salon', value: `<#${channel.id}>` },
        { name: 'Message', value: `[Accéder au panneau](https://discord.com/channels/${ctx.guild.id}/${channel.id}/${message.id})` },
        { name: 'Titre', value: title },
      ]);
    },
  },
  {
    name: 'add',
    category: 'tickets',
    description: 'Ajouter un membre au ticket',
    usage: '+add <membre>',
    userPerms: ['ManageChannels'],
    async execute(ctx) {
      const ticket = tickets.getTicket(ctx.guild.id, ctx.channel.id);
      if (!ticket) return ctx.fail('Salon invalide', 'Cette commande s’utilise uniquement dans un salon de ticket.');

      const target = resolveTarget(ctx.message, ctx.args);
      if (!target.member) return ctx.fail('Membre introuvable', 'Mentionne un membre présent sur le serveur.');

      await ctx.channel.permissionOverwrites
        .edit(target.id, {
          ViewChannel: true,
          SendMessages: true,
          ReadMessageHistory: true,
          AttachFiles: true,
        })
        .catch(() => null);

      return ctx.ok('Membre ajouté au ticket', null, [
        { name: 'Membre', value: `<@${target.id}>` },
        { name: 'Ticket', value: `#${ticket.id}` },
      ]);
    },
  },
  {
    name: 'remove',
    category: 'tickets',
    description: 'Retirer un membre du ticket',
    usage: '+remove <membre>',
    userPerms: ['ManageChannels'],
    async execute(ctx) {
      const ticket = tickets.getTicket(ctx.guild.id, ctx.channel.id);
      if (!ticket) return ctx.fail('Salon invalide', 'Cette commande s’utilise uniquement dans un salon de ticket.');

      const target = resolveTarget(ctx.message, ctx.args);
      if (!target.id) return ctx.fail('Membre introuvable', 'Mentionne un membre ou fournis son identifiant.');
      if (target.id === ticket.userId) return ctx.fail('Action impossible', 'Le propriétaire du ticket ne peut pas être retiré.');

      await ctx.channel.permissionOverwrites.delete(target.id, `Retiré du ticket par ${ctx.author.tag}`).catch(() => null);

      return ctx.ok('Membre retiré du ticket', null, [
        { name: 'Membre', value: `<@${target.id}>` },
        { name: 'Ticket', value: `#${ticket.id}` },
      ]);
    },
  },
  {
    name: 'close',
    category: 'tickets',
    description: 'Fermer le ticket courant',
    usage: '+close [raison]',
    async execute(ctx) {
      const ticket = tickets.getTicket(ctx.guild.id, ctx.channel.id);
      if (!ticket) return ctx.fail('Salon invalide', 'Cette commande s’utilise uniquement dans un salon de ticket.');

      const isOwner = ticket.userId === ctx.author.id;
      const isSupport = ctx.member.permissions.has('ManageChannels');
      if (!isOwner && !isSupport) return ctx.fail('Permission refusée', 'Seul le membre concerné ou le support peut fermer ce ticket.');

      const reason = ctx.args.join(' ').trim() || 'Aucune raison fournie';

      return ctx.reply(
        comp.panel({
          title: 'Confirmer la fermeture',
          body: `Le ticket **#${ticket.id}** va être fermé et le salon supprimé. Une transcription sera envoyée au journal.`,
          fields: [{ name: 'Raison', value: reason }],
          rows: [
            comp.row(
              comp.button(`ticket:close-confirm:${ctx.channel.id}`, 'Confirmer', 4),
              comp.button('ticket:close-cancel', 'Annuler', 2),
            ),
          ],
          footer: 'VORTEX AGENT - Ticket',
          color: 0xed4245,
        }),
      );
    },
  },
  {
    name: 'transcript',
    category: 'tickets',
    description: 'Exporter la conversation du ticket',
    usage: '+transcript',
    userPerms: ['ManageChannels'],
    async execute(ctx) {
      const ticket = tickets.getTicket(ctx.guild.id, ctx.channel.id);
      if (!ticket) return ctx.fail('Salon invalide', 'Cette commande s’utilise uniquement dans un salon de ticket.');

      const transcript = await tickets.sendTranscript(ctx.channel, ctx.cfg);

      await ctx.channel.send({
        ...comp.payload(
          comp.panel({
            title: 'Transcription',
            body: `La conversation a été exportée.\nMessages : ${transcript.count}`,
            files: [comp.file(`attachment://${transcript.fileName}`)],
            footer: 'VORTEX AGENT - Transcriptions',
            color: 0x2ecc71,
          }),
        ),
        files: [{ attachment: Buffer.from(transcript.html), name: transcript.fileName }],
      });

      return null;
    },
  },
  {
    name: 'claim',
    category: 'tickets',
    description: 'Prendre en charge un ticket',
    usage: '+claim',
    userPerms: ['ManageChannels'],
    async execute(ctx) {
      const ticket = tickets.getTicket(ctx.guild.id, ctx.channel.id);
      if (!ticket) return ctx.fail('Salon invalide', 'Cette commande s’utilise uniquement dans un salon de ticket.');

      if (ticket.claimedBy === ctx.author.id) {
        return ctx.info('Déjà pris en charge', 'Tu es déjà responsable de ce ticket.');
      }

      if (ticket.claimedBy) {
        return ctx.warn('Ticket déjà pris en charge', `Ce ticket est suivi par <@${ticket.claimedBy}>.`);
      }

      ticket.claimedBy = ctx.author.id;
      db.save();

      return ctx.ok('Ticket pris en charge', null, [
        { name: 'Ticket', value: `#${ticket.id}` },
        { name: 'Support', value: `<@${ctx.author.id}>` },
      ]);
    },
  },
];

module.exports = commands;