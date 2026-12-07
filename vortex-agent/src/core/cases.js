'use strict';

const db = require('./database');
const comp = require('./components');
const { SANCTION_LABELS } = require('./constants');
const { formatTimestamp } = require('./duration');
const { cut } = require('./helpers');

const MAX_CASES = 5000;

function labelFor(type) {
  return SANCTION_LABELS[type] ?? type;
}

function createCase(guild, data) {
  const config = db.getGuild(guild.id);
  config.cases.counter += 1;

  const entry = {
    id: config.cases.counter,
    type: data.type,
    userId: data.userId ?? null,
    userTag: data.userTag ?? null,
    moderatorId: data.moderatorId ?? null,
    moderatorTag: data.moderatorTag ?? null,
    reason: data.reason || 'Aucune raison fournie',
    duration: data.duration ?? null,
    createdAt: Date.now(),
    active: true,
  };

  config.cases.entries.push(entry);
  if (config.cases.entries.length > MAX_CASES) {
    config.cases.entries.splice(0, config.cases.entries.length - MAX_CASES);
  }

  db.save();
  logCase(guild, entry).catch(() => null);

  return entry;
}

async function logCase(guild, entry) {
  const config = db.getGuild(guild.id);
  if (!config.logs.channelId) return;

  const channel =
    guild.channels.cache.get(config.logs.channelId) ??
    (await guild.channels.fetch(config.logs.channelId).catch(() => null));

  if (!channel?.isSendable?.()) return;

  const fields = [
    { name: 'Membre', value: entry.userId ? `<@${entry.userId}> (${entry.userTag ?? entry.userId})` : 'Inconnu' },
    { name: 'Modérateur', value: entry.moderatorId ? `<@${entry.moderatorId}>` : 'Automatique' },
    { name: 'Raison', value: cut(entry.reason, 300) },
  ];

  if (entry.duration) {
    fields.push({ name: 'Durée', value: `${Math.round(entry.duration / 1000)} secondes` });
  }

  const container = comp.panel({
    title: `Sanction #${entry.id}`,
    body: `${labelFor(entry.type)} - ${formatTimestamp(entry.createdAt)}`,
    fields,
    footer: 'VORTEX AGENT - Journal des sanctions',
    color: 0x5b21b6,
  });

  await channel.send(comp.payload(container)).catch(() => null);
}

function findCase(guildId, caseId) {
  const config = db.getGuild(guildId);
  return config.cases.entries.find((entry) => entry.id === Number(caseId)) ?? null;
}

function listCases(guildId, { userId = null, type = null, limit = 15 } = {}) {
  const config = db.getGuild(guildId);
  return config.cases.entries
    .filter((entry) => (userId ? entry.userId === userId : true))
    .filter((entry) => (type ? entry.type === type : true))
    .sort((a, b) => b.id - a.id)
    .slice(0, limit);
}

function describeCase(entry) {
  return [
    `**Cas #${entry.id}** - ${labelFor(entry.type)}`,
    `Membre : ${entry.userId ? `<@${entry.userId}>` : 'Inconnu'}`,
    `Modérateur : ${entry.moderatorId ? `<@${entry.moderatorId}>` : 'Automatique'}`,
    `Date : ${formatTimestamp(entry.createdAt)}`,
    `Raison : ${cut(entry.reason, 200)}`,
  ].join('\n');
}

module.exports = {
  createCase,
  findCase,
  listCases,
  describeCase,
  labelFor,
};