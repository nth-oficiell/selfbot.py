'use strict';

const { ChannelType, PermissionFlagsBits } = require('discord.js');
const db = require('../core/database');
const comp = require('../core/components');
const logs = require('../core/logs');
const ratings = require('../core/ratings');
const { COLORS } = require('../core/constants');
const { buildTranscript } = require('../utils/transcript');

function sanitize(value) {
  return String(value || 'membre')
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '')
    .slice(0, 20) || 'membre';
}

function buildPanel(title = 'Support') {
  return comp.panel({
    title,
    body: 'Un besoin d’aide, une question ou un signalement ?\nOuvre un ticket et l’équipe te répondra dans un salon privé.',
    fields: [
      { name: 'Comment ça marche', value: 'Clique sur le bouton ci-dessous. Un salon privé est créé, visible uniquement par toi et le support.' },
      { name: 'Règles', value: 'Un seul ticket par membre. Explique clairement ta demande dès le premier message.' },
    ],
    rows: [comp.row(comp.button('ticket:open', 'Ouvrir un ticket', 1))],
    footer: 'VORTEX AGENT - Système de tickets',
    color: COLORS.base,
  });
}

function buildTicketWelcome(ticket) {
  return comp.panel({
    title: `Ticket ${ticket.id}`,
    body: `Merci <@${ticket.userId}>. Décris ta demande et joins les éléments utiles.\n\nUn membre du support peut prendre en charge ce ticket avec le bouton ci-dessous.`,
    fields: [{ name: 'Ouvert', value: `<t:${Math.floor(ticket.createdAt / 1000)}:f>` }],
    rows: [
      comp.row(
        comp.button('ticket:claim', 'Prendre en charge', 3),
        comp.button('ticket:transcript', 'Transcription', 2),
        comp.button('ticket:close', 'Fermer', 4),
      ),
    ],
    footer: 'VORTEX AGENT - Ticket',
    color: COLORS.base,
  });
}

function getTicket(guildId, channelId) {
  const config = db.getGuild(guildId);
  return config.tickets.open[channelId] ?? null;
}

async function createTicket(guild, user, config) {
  if (Array.isArray(config.tickets.blacklist) && config.tickets.blacklist.includes(user.id)) {
    const error = new Error('Ce membre est bloqué pour les tickets.');
    error.code = 'TICKET_BLACKLIST';
    throw error;
  }

  const everyone = guild.roles.everyone.id;
  const me = guild.members.me;

  const overwrites = [
    {
      id: everyone,
      deny: [PermissionFlagsBits.ViewChannel],
    },
    {
      id: user.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.AttachFiles,
      ],
    },
    {
      id: me.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.AttachFiles,
        PermissionFlagsBits.ManageChannels,
      ],
    },
  ];

  if (config.tickets.supportRoleId) {
    overwrites.push({
      id: config.tickets.supportRoleId,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.AttachFiles,
      ],
    });
  }

  config.tickets.counter += 1;
  const number = config.tickets.counter;

  const channel = await guild.channels.create({
    name: `ticket-${sanitize(user.username)}-${number}`,
    type: ChannelType.GuildText,
    parent: config.tickets.categoryId ?? undefined,
    topic: `Ticket ${number} - ${user.tag}`,
    permissionOverwrites: overwrites,
    reason: `Ticket ouvert par ${user.tag}`,
  });

  const ticket = {
    id: number,
    userId: user.id,
    userTag: user.tag,
    claimedBy: null,
    createdAt: Date.now(),
  };

  config.tickets.open[channel.id] = ticket;
  config.tickets.lastActivity = config.tickets.lastActivity ?? {};
  config.tickets.lastActivity[channel.id] = Date.now();
  db.save();

  await channel.send(comp.payload(buildTicketWelcome(ticket), { mentions: { users: [user.id] } })).catch(() => null);

  await logs
    .emit(guild, config, 'tickets', {
      title: 'Ticket ouvert',
      body: `<@${user.id}> a ouvert un ticket.`,
      fields: [
        { name: 'Ticket', value: `#${ticket.id}` },
        { name: 'Salon', value: `<#${channel.id}>` },
        { name: 'Membre', value: user.tag },
      ],
      color: COLORS.ticket,
    })
    .catch(() => null);

  return { channel, ticket };
}

async function claimTicket(channel, ticket) {
  ticket.claimedBy = channel.client.user.id;
  db.save();
  await channel.setTopic(`Ticket ${ticket.id} - ${ticket.userTag} - pris en charge`).catch(() => null);
}

async function sendTranscript(channel, config, { title = 'Transcription du ticket' } = {}) {
  const transcript = await buildTranscript(channel);
  const targetId = config.tickets.logChannelId;

  if (targetId) {
    const logChannel =
      channel.guild.channels.cache.get(targetId) ??
      (await channel.guild.channels.fetch(targetId).catch(() => null));

    if (logChannel?.isSendable?.()) {
      await logChannel
        .send({
          ...comp.payload(
            comp.panel({
              title,
              body: `Salon : #${transcript.channelName}\nMessages : ${transcript.count}`,
              files: [comp.file(`attachment://${transcript.fileName}`)],
              footer: 'VORTEX AGENT - Transcriptions',
              color: COLORS.base,
            }),
          ),
          files: [{ attachment: Buffer.from(transcript.html), name: transcript.fileName }],
        })
        .catch(() => null);
    }
  }

  return transcript;
}

async function closeTicket({ channel, ticket, config, closedBy, reason }) {
  const transcript = await sendTranscript(channel, config, { title: 'Ticket fermé' }).catch(() => null);

  if (!Array.isArray(config.tickets.history)) config.tickets.history = [];
  config.tickets.history.unshift({
    id: ticket.id,
    userId: ticket.userId,
    userTag: ticket.userTag,
    claimedBy: ticket.claimedBy ?? null,
    priority: ticket.priority ?? null,
    notes: Array.isArray(ticket.notes) ? ticket.notes.length : 0,
    closedBy: closedBy?.id ?? null,
    closedByTag: closedBy?.tag ?? null,
    closedAt: Date.now(),
    reason: reason || 'Aucune raison fournie',
  });
  if (config.tickets.history.length > 200) config.tickets.history.length = 200;

  delete config.tickets.open[channel.id];
  db.save();

  if (transcript && config.tickets.logChannelId) {
    const logChannel =
      channel.guild.channels.cache.get(config.tickets.logChannelId) ??
      (await channel.guild.channels.fetch(config.tickets.logChannelId).catch(() => null));

    if (logChannel?.isSendable?.()) {
      await logChannel
        .send(
          comp.payload(
            comp.panel({
              title: 'Ticket clôturé',
              fields: [
                { name: 'Ticket', value: `#${ticket.id}` },
                { name: 'Membre', value: `<@${ticket.userId}>` },
                { name: 'Fermé par', value: closedBy ? `<@${closedBy.id}>` : 'Automatique' },
                { name: 'Raison', value: reason || 'Aucune raison fournie' },
              ],
              color: COLORS.base,
            }),
          ),
        )
        .catch(() => null);
    }
  }

  await logs
    .emit(channel.guild, config, 'tickets', {
      title: 'Ticket fermé',
      fields: [
        { name: 'Ticket', value: `#${ticket.id}` },
        { name: 'Membre', value: `<@${ticket.userId}>` },
        { name: 'Fermé par', value: closedBy ? `<@${closedBy.id}>` : 'Automatique' },
        { name: 'Raison', value: reason || 'Aucune raison fournie' },
      ],
      color: COLORS.muted,
    })
    .catch(() => null);

  const guildId = channel.guild.id;
  const client = channel.client;
  await channel.delete(`Ticket fermé par ${closedBy?.tag ?? 'système'} - ${reason || 'aucune raison'}`).catch(() => null);

  // Le membre reçoit la demande de note en message privé.
  await ratings.request(client, guildId, ticket).catch(() => null);

  return transcript;
}

module.exports = {
  buildPanel,
  buildTicketWelcome,
  getTicket,
  createTicket,
  claimTicket,
  sendTranscript,
  closeTicket,
  sanitize,
};