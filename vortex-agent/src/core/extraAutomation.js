'use strict';

// Automatisations : commandes personnalisées, réactions auto, publication,
// fils automatiques, message privé de bienvenue et annonce de boost.
const { ChannelType } = require('discord.js');
const comp = require('./components');
const db = require('./database');
const { COLORS } = require('./constants');
const { replacePlaceholders, cut } = require('./helpers');

function render(template, member, extra = {}) {
  let text = replacePlaceholders(template, member);
  for (const [key, value] of Object.entries(extra)) {
    text = text.split(`{${key}}`).join(String(value ?? ''));
  }
  return text;
}

async function runCustomCommand(message, member, config, prefix, name, rawArgs) {
  const list = Array.isArray(config.customCommands) ? config.customCommands : [];
  const entry = list.find((item) => item.name === String(name).toLowerCase());
  if (!entry) return false;

  const text = render(entry.response, member, { args: rawArgs || '' }).slice(0, 3000);
  await message
    .reply(
      comp.payload(
        comp.panel({
          body: text,
          footer: `Commande personnalisée · ${prefix}${entry.name}`,
          color: COLORS.base,
          humor: false,
        }),
        { mentions: { parse: ['users'] } },
      ),
    )
    .catch(() => null);
  return true;
}

async function applyAutoReactions(message, config) {
  const list = Array.isArray(config.autoReactions) ? config.autoReactions : [];
  const matching = list.filter((entry) => entry.emoji && (!entry.channelId || entry.channelId === message.channelId)).slice(0, 5);
  for (const entry of matching) {
    await message.react(entry.emoji).catch(() => null);
  }
  return matching.length;
}

async function maybeAutoPublish(message, config) {
  if (!config.autoPublish) return false;
  if (message.channel?.type !== ChannelType.GuildAnnouncement) return false;
  if (typeof message.crosspost !== 'function') return false;
  return message.crosspost().then(() => true).catch(() => false);
}

async function maybeAutoThread(message, config) {
  const settings = config.autoThread;
  if (!settings?.enabled) return false;
  if (!Array.isArray(settings.channels) || !settings.channels.includes(message.channelId)) return false;
  if (message.channel?.isThread?.() || message.hasThread) return false;
  if (typeof message.startThread !== 'function') return false;
  const base = cut(message.content || 'Discussion', 80).replace(/^Aucun$/, 'Discussion');
  return message
    .startThread({ name: base, autoArchiveDuration: 1440, reason: 'Fil automatique VORTEX' })
    .then(() => true)
    .catch(() => false);
}

async function sendJoinDm(member, config) {
  const settings = config.joinDm;
  if (!settings?.enabled || !settings.message) return false;
  if (typeof member.send !== 'function') return false;
  const text = render(settings.message, member).slice(0, 2000);
  return member
    .send(
      comp.payload(
        comp.panel({
          title: member.guild.name,
          body: text,
          footer: 'VORTEX AGENT - Bienvenue',
          color: COLORS.base,
          humor: false,
        }),
      ),
    )
    .then(() => true)
    .catch(() => false);
}

async function sendBoostMessage(guild, member, config) {
  const settings = config.boostMessage;
  if (!settings?.enabled || !settings.message) return false;
  const targetId = settings.channelId ?? guild.systemChannelId;
  if (!targetId) return false;
  const channel = guild.channels.cache.get(targetId) ?? (await guild.channels.fetch?.(targetId).catch(() => null));
  if (!channel?.isSendable?.()) return false;
  const text = render(settings.message, member).slice(0, 2000);
  await channel
    .send(
      comp.payload(
        comp.panel({
          title: 'Nouveau boost',
          body: text,
          footer: 'VORTEX AGENT - Boosts',
          color: COLORS.base,
          humor: false,
        }),
        { mentions: { users: [member.id] } },
      ),
    )
    .catch(() => null);
  return true;
}

async function refreshSticky(message, config) {
  const list = Array.isArray(config.stickies) ? config.stickies : [];
  const sticky = list.find((entry) => entry.channelId === message.channelId);
  if (!sticky || !sticky.content) return false;
  if (sticky.lastPostAt && Date.now() - sticky.lastPostAt < 1500) return false;
  const channel = message.channel;
  if (!channel?.isSendable?.()) return false;

  if (sticky.messageId) {
    const previous = await channel.messages?.fetch?.(sticky.messageId).catch(() => null);
    if (previous) await previous.delete?.().catch(() => null);
  }

  const sent = await channel
    .send(
      comp.payload(
        comp.panel({
          body: sticky.content,
          footer: 'Message épinglé automatiquement',
          color: COLORS.base,
          humor: false,
        }),
      ),
    )
    .catch(() => null);
  if (!sent) return false;
  sticky.messageId = sent.id;
  sticky.lastPostAt = Date.now();
  db.save();
  return true;
}

module.exports = {
  render,
  refreshSticky,
  runCustomCommand,
  applyAutoReactions,
  maybeAutoPublish,
  maybeAutoThread,
  sendJoinDm,
  sendBoostMessage,
};
