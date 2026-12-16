'use strict';

const { ChannelType } = require('discord.js');
const comp = require('./components');
const { LOG_TYPES, LOG_TYPE_LIST } = require('./constants');

function isEnabled() {
  return true;
}

function channelIdFor(config, type) {
  const specific = config.logs?.channels?.[type];
  if (specific) return specific;
  if (config.logs?.channelId) return config.logs.channelId;
  // Anciennes configurations : on garde les salons déjà choisis.
  if (type === 'server') return config.logs?.channels?.channels ?? config.logs?.channels?.roles ?? null;
  if (type === 'security') return config.logs?.channels?.automod ?? null;
  return null;
}

async function fetchChannel(guild, channelId) {
  if (!channelId) return null;
  const channel =
    guild.channels.cache.get(channelId) ??
    (await guild.channels.fetch(channelId).catch(() => null));
  return channel?.isSendable?.() ? channel : null;
}

async function resolveChannel(guild, config, type) {
  return fetchChannel(guild, channelIdFor(config, type));
}

// Envoie un panneau dans le salon du journal demandé. Un journal sans salon
// dédié retombe sur le salon général.
async function emit(guild, config, type, { title, description, body, fields = [], footer, rows = [] } = {}, override = null) {
  if (!guild) return false;
  const channel = override?.channelId
    ? await fetchChannel(guild, override.channelId)
    : await resolveChannel(guild, config, type);
  if (!channel) return false;

  const meta = LOG_TYPES[type] ?? { label: 'Journal' };
  const container = comp.panel({
    eyebrow: `Journal ${meta.label}`,
    title: title ?? 'Événement',
    description: description ?? body,
    fields,
    rows,
    footer: footer ?? `Journal ${meta.label}`,
  });

  return channel.send(comp.payload(container)).then(() => true).catch(() => false);
}

function statusOf(guild, config, typeId) {
  const id = channelIdFor(config, typeId);
  if (!id) return 'Non configuré';
  const channel = guild.channels.cache.get(id);
  if (!channel) return 'Salon introuvable';
  if (config.logs.channels?.[typeId]) return `<#${id}>`;
  return `<#${id}> ${comp.note('· salon général')}`;
}

function buildOverview(guild, config) {
  const lines = LOG_TYPE_LIST.map((type) => {
    const own = config.logs.channels?.[type.id];
    return `**${type.label}** ${comp.note(`· ${own && guild.channels.cache.has(own) ? `<#${own}>` : channelIdFor(config, type.id) && guild.channels.cache.has(channelIdFor(config, type.id)) ? 'salon général' : 'non configuré'}`)}`;
  }).join('\n');

  const general = config.logs.channelId && guild.channels.cache.has(config.logs.channelId)
    ? `<#${config.logs.channelId}>`
    : 'Non configuré';

  return comp.panel({
    eyebrow: 'Configuration',
    title: 'Journaux',
    description: 'Choisis un salon général pour tous les journaux, ou donne un salon dédié à chaque type d’événement.',
    fields: [
      { name: 'Salon général', value: general },
      { name: 'Par type', value: lines },
    ],
    rows: [
      comp.channelSelect('logs:general', 'Choisir le salon général des journaux', [ChannelType.GuildText]),
      comp.select(
        'logs:pick',
        'Configurer un type de journal',
        LOG_TYPE_LIST.map((type) => ({
          label: type.label,
          value: type.id,
          description: type.description,
        })),
      ),
    ],
    hint: 'Sélectionne un type dans le menu pour lui donner son propre salon.',
    footer: 'Journaux',
  });
}

function buildTypePanel(guild, config, typeId) {
  const type = LOG_TYPES[typeId];
  if (!type) return buildOverview(guild, config);

  const own = config.logs.channels?.[typeId] ?? null;
  const current = channelIdFor(config, typeId);
  const channel = current ? guild.channels.cache.get(current) : null;

  return comp.panel({
    eyebrow: 'Journaux',
    title: type.label,
    description: type.description,
    fields: [
      { name: 'Salon actuel', value: channel ? `<#${channel.id}>${own ? '' : ` ${comp.note('· salon général')}`}` : 'Non configuré' },
      { name: 'Salon dédié', value: own && guild.channels.cache.has(own) ? `<#${own}>` : 'Aucun' },
    ],
    rows: [
      comp.channelSelect(`logs:set:${typeId}`, `Choisir le salon du journal ${type.label.toLowerCase()}`, [ChannelType.GuildText]),
      comp.row(
        comp.button(`logs:off:${typeId}`, 'Retirer le salon dédié', 2, { disabled: !own }),
        comp.button('logs:back', 'Retour', 2),
      ),
    ],
    hint: 'Le salon choisi reçoit uniquement ce type d’événement.',
    footer: 'Journaux',
  });
}

module.exports = {
  LOG_TYPES,
  LOG_TYPE_LIST,
  isEnabled,
  channelIdFor,
  resolveChannel,
  emit,
  statusOf,
  buildOverview,
  buildTypePanel,
};
