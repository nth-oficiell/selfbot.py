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
  const dedicatedId = storedDedicatedId(config, typeId);
  if (dedicatedId && guild.channels.cache.has(dedicatedId)) return `<#${dedicatedId}>`;
  const general = config.logs?.channelId;
  if (general && guild.channels.cache.has(general)) return `<#${general}> · général`;
  return 'Non configuré';
}

function buildOverview(guild, config, flash) {
  const generalId =
    config.logs.channelId && guild.channels.cache.has(config.logs.channelId) ? config.logs.channelId : null;
  const active = LOG_TYPE_LIST.filter((type) => Boolean(currentChannelId(guild, config, type.id))).length;
  const lines = LOG_TYPE_LIST.map((type) => `**${type.label}** · ${statusOf(guild, config, type.id)}`).join('\n');

  return comp.panel({
    eyebrow: 'Configuration',
    title: 'Journaux',
    description: 'Un salon général reçoit tous les événements. Tu peux aussi donner un salon dédié à chaque type.',
    fields: [
      { name: 'Salon général', value: generalId ? `<#${generalId}>` : 'Non configuré' },
      { name: 'Types actifs', value: `${active} / ${LOG_TYPE_LIST.length}` },
      { name: 'Par type', value: lines },
    ],
    rows: [
      comp.channelSelect('logs:general', 'Choisir le salon général des journaux', [ChannelType.GuildText], {
        defaults: generalId ? [generalId] : [],
      }),
      comp.select(
        'logs:pick',
        'Configurer un type de journal',
        LOG_TYPE_LIST.map((type) => ({
          label: type.label,
          value: type.id,
          description: type.description,
        })),
      ),
      comp.row(
        comp.button('logs:general-off', 'Retirer le salon général', 2, { disabled: !config.logs.channelId }),
        comp.button('cfg:root', 'Retour à la configuration', 2),
      ),
    ],
    hint: flash || 'Choisis un salon général, ou un type dans le menu pour lui donner son propre salon.',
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
      ? 'Introuvable (salon supprimé ou sans accès)'
      : 'Aucun';

  const hint =
    flash ||
    (dedicatedId && !dedicatedAlive
      ? 'Le salon dédié est introuvable : les journaux retombent sur le salon général. Tu peux retirer le salon dédié.'
      : 'Le salon choisi reçoit uniquement ce type d’événement.');

  return comp.panel({
    eyebrow: 'Journaux',
    title: type.label,
    description: type.description,
    fields: [
      {
        name: 'Salon actuel',
        value: currentId ? `<#${currentId}>${usesGeneral ? ' · salon général' : ''}` : 'Non configuré',
      },
      { name: 'Salon dédié', value: dedicatedValue },
    ],
    rows: [
      comp.channelSelect(
        `logs:set:${typeId}`,
        `Choisir le salon du journal ${type.label.toLowerCase()}`,
        [ChannelType.GuildText],
        { defaults: dedicatedAlive ? [dedicatedAlive] : [] },
      ),
      comp.row(
        comp.button(`logs:off:${typeId}`, 'Retirer le salon dédié', 2, { disabled: !dedicatedId }),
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
