'use strict';

const { ChannelType } = require('discord.js');
const comp = require('./components');
const { LOG_TYPES, LOG_TYPE_LIST } = require('./constants');

function legacyChannelId(config, type) {
  if (type === 'server') return config.logs?.channels?.channels ?? config.logs?.channels?.roles ?? null;
  if (type === 'security') return config.logs?.channels?.automod ?? null;
  return null;
}

// Salon dédié enregistré pour un type, y compris les anciennes clés.
function storedDedicatedId(config, type) {
  return config.logs?.channels?.[type] ?? legacyChannelId(config, type) ?? null;
}

// Salon réellement utilisé : le salon dédié s'il existe encore, sinon le général.
function currentChannelId(guild, config, type) {
  const dedicatedId = storedDedicatedId(config, type);
  if (dedicatedId && guild.channels.cache.has(dedicatedId)) return dedicatedId;
  const general = config.logs?.channelId;
  if (general && guild.channels.cache.has(general)) return general;
  return null;
}

// Retire le salon dédié d'un type, y compris les anciennes clés.
function clearDedicated(config, type) {
  if (!config.logs?.channels) return;
  delete config.logs.channels[type];
  if (type === 'server') {
    delete config.logs.channels.channels;
    delete config.logs.channels.roles;
  }
  if (type === 'security') delete config.logs.channels.automod;
}

async function fetchChannel(guild, channelId) {
  if (!channelId) return null;
  const channel =
    guild.channels.cache.get(channelId) ??
    (await guild.channels.fetch(channelId).catch(() => null));
  return channel?.isSendable?.() ? channel : null;
}

// Envoie vers le salon dédié s'il est encore accessible, sinon vers le général.
async function resolveChannel(guild, config, type) {
  const dedicatedId = storedDedicatedId(config, type);
  if (dedicatedId) {
    const dedicated = await fetchChannel(guild, dedicatedId);
    if (dedicated) return dedicated;
  }
  const general = config.logs?.channelId;
  if (general && general !== dedicatedId) return fetchChannel(guild, general);
  return null;
}

// Envoie un panneau dans le salon du journal demandé. Un journal sans salon
// dédié, ou dont le salon dédié a été supprimé, retombe sur le salon général.
async function emit(guild, config, type, { title, description, body, fields = [], footer, rows = [] } = {}, override = null) {
  if (!guild) return false;
  const channel = override?.channelId
    ? await fetchChannel(guild, override.channelId)
    : await resolveChannel(guild, config, type);
  if (!channel) return false;

  const meta = LOG_TYPES[type] ?? { label: 'Journal' };
  const container = comp.panel({
    eyebrow: `Journal · ${meta.label}`,
    title: title ?? 'Événement',
    description: description ?? body,
    fields,
    rows,
    footer: footer ?? meta.label,
  });

  return channel.send(comp.payload(container)).then(() => true).catch(() => false);
}

function statusOf(guild, config, typeId) {
  const dedicatedId = storedDedicatedId(config, typeId);
  if (dedicatedId && guild.channels.cache.has(dedicatedId)) return `<#${dedicatedId}>`;
  const general = config.logs?.channelId;
  if (general && guild.channels.cache.has(general)) return `<#${general}>`;
  return 'Aucun';
}

function buildOverview(guild, config, flash) {
  const generalId =
    config.logs.channelId && guild.channels.cache.has(config.logs.channelId) ? config.logs.channelId : null;
  const active = LOG_TYPE_LIST.filter((type) => Boolean(currentChannelId(guild, config, type.id))).length;
  const lines = LOG_TYPE_LIST.map((type) => `**${type.label}** · ${statusOf(guild, config, type.id)}`).join('\n');

  return comp.panel({
    eyebrow: 'Configuration',
    title: 'Journaux',
    fields: [
      { name: 'Général', value: generalId ? `<#${generalId}>` : 'Aucun' },
      { name: 'Actifs', value: comp.code(`${active} / ${LOG_TYPE_LIST.length}`) },
      { name: 'Par type', value: lines },
    ],
    rows: [
      comp.channelSelect('logs:general', 'Salon général des journaux', [ChannelType.GuildText], {
        defaults: generalId ? [generalId] : [],
      }),
      comp.select(
        'logs:pick',
        'Type de journal',
        LOG_TYPE_LIST.map((type) => ({
          label: type.label,
          value: type.id,
          description: type.description,
        })),
      ),
      comp.row(
        comp.button('logs:general-off', 'Retirer le général', 2, { disabled: !config.logs.channelId }),
        comp.button('cfg:root', 'Retour', 2),
      ),
    ],
    hint: flash || 'Général pour tout, ou un salon dédié par type.',
    footer: 'Journaux',
  });
}

function buildTypePanel(guild, config, typeId, flash) {
  const type = LOG_TYPES[typeId];
  if (!type) return buildOverview(guild, config);

  const dedicatedId = storedDedicatedId(config, typeId);
  const dedicatedAlive = dedicatedId && guild.channels.cache.has(dedicatedId) ? dedicatedId : null;
  const currentId = currentChannelId(guild, config, typeId);
  const usesGeneral = Boolean(currentId && currentId !== dedicatedAlive);

  const dedicatedValue = dedicatedAlive
    ? `<#${dedicatedAlive}>`
    : dedicatedId
      ? 'Introuvable'
      : 'Aucun';

  const hint =
    flash ||
    (dedicatedId && !dedicatedAlive
      ? 'Salon introuvable : retour au salon général.'
      : 'Ce salon reçoit uniquement ce type.');

  return comp.panel({
    eyebrow: 'Journal',
    title: type.label,
    description: type.description,
    fields: [
      {
        name: 'Salon actuel',
        value: currentId ? `<#${currentId}>${usesGeneral ? ' · général' : ''}` : 'Aucun',
      },
      { name: 'Salon dédié', value: dedicatedValue },
    ],
    rows: [
      comp.channelSelect(
        `logs:set:${typeId}`,
        `Salon du journal ${type.label.toLowerCase()}`,
        [ChannelType.GuildText],
        { defaults: dedicatedAlive ? [dedicatedAlive] : [] },
      ),
      comp.row(
        comp.button(`logs:off:${typeId}`, 'Retirer le salon', 2, { disabled: !dedicatedId }),
        comp.button('logs:back', 'Retour', 2),
      ),
    ],
    hint,
    footer: 'Journaux',
  });
}

module.exports = {
  LOG_TYPES,
  LOG_TYPE_LIST,
  storedDedicatedId,
  currentChannelId,
  clearDedicated,
  resolveChannel,
  emit,
  statusOf,
  buildOverview,
  buildTypePanel,
};
