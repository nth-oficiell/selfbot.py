'use strict';

const { ButtonStyle } = require('discord.js');
const comp = require('./components');
const db = require('./database');
const logs = require('./logs');
const { COLORS } = require('./constants');

function pendingFor(config, ticketId) {
  return config.tickets.ratings.pending?.[String(ticketId)] ?? null;
}

function average(entries) {
  if (!entries.length) return 0;
  return entries.reduce((total, entry) => total + (Number(entry.stars) || 0), 0) / entries.length;
}

// Envoie la demande de note en message privé après la fermeture du ticket.
async function request(client, guildId, ticket) {
  const config = db.getGuild(guildId);
  if (!config.tickets.ratings.enabled) return false;

  const user = await client.users.fetch(ticket.userId).catch(() => null);
  if (!user) return false;

  config.tickets.ratings.pending[String(ticket.id)] = {
    userId: ticket.userId,
    guildId,
    createdAt: Date.now(),
    supportId: ticket.claimedBy ?? null,
  };
  db.save();

  const container = comp.panel({
    eyebrow: 'Support',
    title: `Ticket #${ticket.id} fermé`,
    body: `Merci d’avoir contacté le support de **${client.guilds.cache.get(guildId)?.name ?? 'ce serveur'}**.\nComment évalues-tu cette prise en charge ?`,
    fields: [{ name: 'Note', value: 'Choisis une note de 1 à 5 étoiles ci-dessous.' }],
    rows: [
      comp.row(
        ...[1, 2, 3, 4, 5].map((value) =>
          comp.button(`rate:${ticket.id}:${value}`, `${value} ★`, ButtonStyle.Secondary),
        ),
      ),
    ],
    footer: 'Ton avis aide à améliorer le support',
    color: COLORS.ticket,
  });

  const sent = await user.send(comp.payload(container)).then(() => true).catch(() => false);
  if (!sent) {
    delete config.tickets.ratings.pending[String(ticket.id)];
    db.save();
  }
  return sent;
}

function record(guild, config, ticketId, stars, userId) {
  const key = String(ticketId);
  const pending = config.tickets.ratings.pending?.[key] ?? null;
  if (!pending || pending.userId !== userId) return null;

  delete config.tickets.ratings.pending[key];
  config.tickets.ratings.counter = (config.tickets.ratings.counter ?? 0) + 1;

  const entry = {
    id: config.tickets.ratings.counter,
    ticketId: Number(ticketId),
    userId,
    supportId: pending.supportId ?? null,
    stars,
    createdAt: Date.now(),
  };

  config.tickets.ratings.entries.push(entry);
  if (config.tickets.ratings.entries.length > 2000) {
    config.tickets.ratings.entries.splice(0, config.tickets.ratings.entries.length - 2000);
  }

  db.save();

  logs
    .emit(guild, config, 'tickets', {
      title: 'Note du support',
      body: `${comp.stars(stars)}  ${comp.bar(stars, 5, 5)}`,
      fields: [
        { name: 'Membre', value: `<@${userId}>` },
        { name: 'Ticket', value: `#${ticketId}` },
        { name: 'Support', value: entry.supportId ? `<@${entry.supportId}>` : 'Non attribué' },
        { name: 'Note', value: `${stars}/5` },
      ],
      color: COLORS.ticket,
    })
    .catch(() => null);

  return entry;
}

function stats(config) {
  const entries = config.tickets.ratings.entries ?? [];
  const value = average(entries);
  const counts = [5, 4, 3, 2, 1].map((stars) => ({
    stars,
    count: entries.filter((entry) => entry.stars === stars).length,
  }));

  return { entries, average: value, counts, total: entries.length };
}

module.exports = {
  pendingFor,
  average,
  request,
  record,
  stats,
};
