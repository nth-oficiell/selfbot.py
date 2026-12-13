'use strict';

const { ChannelType, PermissionFlagsBits } = require('discord.js');
const comp = require('./components');
const db = require('./database');
const { COLORS, LOG_TYPES, LOG_TYPE_LIST } = require('./constants');

function isEnabled(config, type) {
  return !(config.logs.disabled ?? []).includes(type);
}

function channelIdFor(config, type) {
  return config.logs.channels?.[type] ?? (type === 'moderation' ? config.logs.securityChannelId : null) ?? config.logs.channelId ?? null;
}

async function resolveChannel(guild, config, type) {
  const channelId = channelIdFor(config, type);
  if (!channelId) return null;

  const channel =
    guild.channels.cache.get(channelId) ??
    (await guild.channels.fetch(channelId).catch(() => null));

  return channel?.isSendable?.() ? channel : null;
}

// Envoie un panneau dans le salon du type demandé. Renvoie true si le
// message est parti. Un type sans salon dédié retombe sur le salon général.
async function emit(guild, config, type, { title, body, fields = [], footer, color, rows = [] } = {}) {
  if (!guild || !isEnabled(config, type)) return false;
  const channel = await resolveChannel(guild, config, type);
  if (!channel) return false;

  const meta = LOG_TYPES[type] ?? { label: 'Journal' };
  const container = comp.panel({
    eyebrow: `Journal ${meta.label}`,
    title: title ?? 'Événement',
    body,
    fields,
    rows,
    footer: footer ?? `Journal ${meta.label}`,
    color: color ?? COLORS.base,
    humor: false,
  });

  return channel.send(comp.payload(container)).then(() => true).catch(() => false);
}

async function emitContainer(guild, config, type, container) {
  if (!guild || !isEnabled(config, type)) return false;
  const channel = await resolveChannel(guild, config, type);
  if (!channel) return false;
  return channel.send(comp.payload(container)).then(() => true).catch(() => false);
}

// Crée la catégorie et les salons manquants. Les salons existants sont gardés.
async function ensureChannels(guild, config, { only = null } = {}) {
  const created = [];
  const me = guild.members.me;

  if (!config.logs.categoryId || !guild.channels.cache.has(config.logs.categoryId)) {
    const category = await guild.channels
      .create({ name: 'VORTEX · Journaux', type: ChannelType.GuildCategory, reason: 'Journaux VORTEX' })
      .catch(() => null);
    if (category) {
      config.logs.categoryId = category.id;
      db.save();
    }
  }

  for (const type of LOG_TYPE_LIST) {
    if (only && !only.includes(type.id)) continue;

    const existingId = config.logs.channels?.[type.id];
    const existing = existingId ? guild.channels.cache.get(existingId) : null;
    if (existing) continue;

    const channel = await guild.channels
      .create({
        name: `logs-${type.id}`,
        type: ChannelType.GuildText,
        parent: config.logs.categoryId ?? undefined,
        topic: `VORTEX · ${type.label} - ${type.description}`,
        permissionOverwrites: [
          { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
          ...(me ? [{ id: me.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages] }] : []),
        ],
        reason: 'Journaux VORTEX',
      })
      .catch(() => null);

    if (!channel) continue;
    config.logs.channels = config.logs.channels ?? {};
    config.logs.channels[type.id] = channel.id;
    created.push(channel);
  }

  if (created.length) db.save();
  return created;
}

function buildOverview(guild, config) {
  const lines = LOG_TYPE_LIST.map((type) => {
    const id = channelIdFor(config, type.id);
    const channel = id ? guild.channels.cache.get(id) : null;
    const disabled = (config.logs.disabled ?? []).includes(type.id);
    const state = disabled ? 'désactivé' : channel ? `<#${channel.id}>` : 'non configuré';
    return `**${type.label}** ${comp.note(state)}`;
  });

  return comp.panel({
    eyebrow: 'Journaux',
    title: 'Un salon par type d’événement',
    body: 'Choisis un type dans le menu pour lui donner son salon. Les événements sans salon dédié vont dans le journal général.',
    fields: [{ name: 'État des journaux', value: lines.join('\n') }],
    rows: [
      comp.select(
        'logs:menu',
        'Configurer un type de journal',
        LOG_TYPE_LIST.map((type) => ({
          label: type.label,
          value: type.id,
          description: channelIdFor(config, type.id) ? 'Salon configuré' : type.description,
        })),
      ),
    ],
    footer: '+logs setup pour créer tous les salons',
    color: COLORS.base,
    humor: false,
  });
}

function buildTypePanel(guild, config, typeId) {
  const type = LOG_TYPES[typeId];
  if (!type) return buildOverview(guild, config);

  const id = channelIdFor(config, typeId);
  const channel = id ? guild.channels.cache.get(id) : null;

  return comp.panel({
    eyebrow: 'Journaux',
    title: type.label,
    body: type.description,
    fields: [
      { name: 'Salon actuel', value: channel ? `<#${channel.id}>` : 'Non configuré' },
      { name: 'État', value: (config.logs.disabled ?? []).includes(typeId) ? 'Désactivé' : 'Activé' },
    ],
    rows: [comp.channelSelect(`logs:set:${typeId}`, 'Choisir le salon de ce journal')],
    footer: 'Sélectionne un salon dans le menu',
    color: COLORS.base,
    humor: false,
  });
}

module.exports = {
  LOG_TYPES,
  LOG_TYPE_LIST,
  buildOverview,
  buildTypePanel,
  isEnabled,
  channelIdFor,
  resolveChannel,
  emit,
  emitContainer,
  ensureChannels,
};
