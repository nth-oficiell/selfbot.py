'use strict';

// Automatisations : commandes personnalisées, réactions auto, publication,
// fils automatiques, message privé de bienvenue et annonce de boost.
const { ChannelType, PermissionFlagsBits } = require('discord.js');
const comp = require('./components');
const db = require('./database');
const { COLORS } = require('./constants');
const { replacePlaceholders, cut } = require('./helpers');

const customCooldowns = new Map();
const regexCooldowns = new Map();
const autoSlowTracker = new Map();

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

  const cooldownSeconds = Math.max(0, Number(config.customCommandCooldownSeconds) || 0);
  if (cooldownSeconds > 0) {
    const key = `${member.guild?.id ?? message.guildId}:${member.id}:${entry.name}`;
    const now = Date.now();
    const until = customCooldowns.get(key) ?? 0;
    if (now < until) {
      const remaining = Math.ceil((until - now) / 1000);
      await message
        .reply(comp.payload(comp.warning('Doucement', `Cette commande est en pause encore **${remaining} seconde(s)**.`, [], 'Réessaie un peu plus tard.')))
        .catch(() => null);
      return true;
    }
    customCooldowns.set(key, now + cooldownSeconds * 1000);
  }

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
  const matching = list.filter((entry) => entry.emoji && (!entry.channelId || entry.channelId === message.channelId));
  const content = String(message.content ?? '').toLowerCase();
  const triggers = Array.isArray(config.autoReactionTriggers) ? config.autoReactionTriggers : [];
  for (const entry of triggers) {
    if (!entry?.emoji || !entry.trigger) continue;
    if (entry.channelId && entry.channelId !== message.channelId) continue;
    if (content.includes(String(entry.trigger).toLowerCase())) matching.push(entry);
  }
  const unique = [];
  for (const entry of matching) {
    if (!unique.some((item) => item.emoji === entry.emoji)) unique.push(entry);
  }
  for (const entry of unique.slice(0, 5)) {
    await message.react(entry.emoji).catch(() => null);
  }
  return Math.min(unique.length, 5);
}

async function maybeAutoPublish(message, config) {
  if (!config.autoPublish) return false;
  if (message.channel?.type !== ChannelType.GuildAnnouncement) return false;
  const allowed = Array.isArray(config.autoPublishChannels) ? config.autoPublishChannels : [];
  if (allowed.length && !allowed.includes(message.channelId)) return false;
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

function scheduleAutoDelete(message, config) {
  const settings = config?.autoDelete;
  if (!settings?.enabled || message.author?.bot) return false;
  const prefix = config.prefix || '+';
  if (!String(message.content ?? '').startsWith(prefix)) return false;
  const seconds = Math.max(1, Number(settings.delaySeconds) || 5);
  const timer = setTimeout(() => {
    message.delete?.().catch(() => null);
  }, seconds * 1000);
  timer.unref?.();
  return true;
}

async function maybeAutoPin(message, config) {
  const settings = config?.autoPin;
  if (!settings?.enabled || !Array.isArray(settings.channels)) return false;
  if (!settings.channels.includes(message.channelId)) return false;
  if (message.author?.bot || message.pinned) return false;
  if (typeof message.pin !== 'function') return false;
  return message.pin('Épinglage automatique VORTEX').then(() => true).catch(() => false);
}

async function handleAutoSlow(message, config) {
  const settings = config?.autoSlow;
  if (!settings?.enabled) return false;
  const channel = message.channel;
  if (!channel || typeof channel.setRateLimitPerUser !== 'function') return false;
  const key = message.channelId;
  const windowMs = Math.max(2, Number(settings.seconds) || 10) * 1000;
  const threshold = Math.max(3, Number(settings.messages) || 8);
  const slowmode = Math.max(5, Math.min(21600, Number(settings.slowmodeSeconds) || 15));
  const now = Date.now();
  const timestamps = (autoSlowTracker.get(key) ?? []).filter((stamp) => now - stamp < windowMs);
  timestamps.push(now);
  autoSlowTracker.set(key, timestamps);
  if (timestamps.length < threshold) return false;
  autoSlowTracker.delete(key);
  if (Number(channel.rateLimitPerUser) >= slowmode) return false;
  return channel.setRateLimitPerUser(slowmode, 'Mode lent automatique VORTEX').then(() => true).catch(() => false);
}

async function runRegexResponders(message, config) {
  const list = Array.isArray(config.regexResponders) ? config.regexResponders : [];
  if (!list.length) return false;
  const member = message.member;
  if (!member) return false;
  const cooldownSeconds = Math.max(0, Number(config.responderSettings?.cooldownSeconds) || 0);
  const key = `${message.guild?.id ?? message.guildId}:${message.author?.id}`;
  const now = Date.now();
  if (cooldownSeconds > 0 && now < (regexCooldowns.get(key) ?? 0)) return false;

  const content = String(message.content ?? '');
  for (const entry of list) {
    if (!entry?.pattern || !entry.response) continue;
    if (entry.channelId && entry.channelId !== message.channelId) continue;
    let match;
    try {
      const flags = entry.flags && /^[gimsuy]*$/.test(entry.flags) ? entry.flags : 'i';
      match = new RegExp(entry.pattern, flags.includes('i') ? flags : `${flags}i`).exec(content);
    } catch {
      continue;
    }
    if (!match) continue;
    if (cooldownSeconds > 0) regexCooldowns.set(key, now + cooldownSeconds * 1000);
    const text = render(entry.response, member, { match: match[0], args: match.slice(1).join(' ') }).slice(0, 2000);
    await message
      .reply(
        comp.payload(
          comp.panel({ body: text, footer: 'Réponse automatique', color: COLORS.base, humor: false }),
        ),
      )
      .catch(() => null);
    return true;
  }
  return false;
}

async function handleVoiceState(oldState, newState, config) {
  const settings = config?.voiceMaster;
  if (!settings?.enabled || !settings.hubChannelId) return null;
  const guild = newState.guild ?? oldState.guild;
  const member = newState.member ?? oldState.member;
  if (!guild || !member || member.user?.bot) return null;
  if (!settings.active || typeof settings.active !== 'object') settings.active = {};
  const active = settings.active;

  if (newState.channelId === settings.hubChannelId && oldState.channelId !== settings.hubChannelId) {
    const hub = guild.channels.cache.get(settings.hubChannelId);
    const parent = settings.categoryId || hub?.parentId || undefined;
    const name = render(settings.nameTemplate || 'Salon de {username}', member, {
      count: String(Object.keys(active).length + 1),
      tag: member.user.tag ?? member.user.username,
    }).slice(0, 90);
    let created = null;
    try {
      created = await guild.channels.create({
        name,
        type: ChannelType.GuildVoice,
        parent,
        userLimit: Number(settings.userLimit) > 0 ? Number(settings.userLimit) : undefined,
        permissionOverwrites: [
          {
            id: member.id,
            allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect, PermissionFlagsBits.Speak],
          },
        ],
        reason: 'Salon vocal temporaire VORTEX',
      });
    } catch {
      return null;
    }
    active[created.id] = { ownerId: member.id, createdAt: Date.now() };
    db.save();
    await member.voice?.setChannel?.(created, 'Salon vocal temporaire VORTEX').catch(() => null);
    return created;
  }

  if (oldState.channelId && oldState.channelId !== newState.channelId && active[oldState.channelId]) {
    const oldChannel =
      guild.channels.cache.get(oldState.channelId) ??
      (await guild.channels.fetch?.(oldState.channelId).catch(() => null));
    const remaining = oldChannel?.members?.size ?? 0;
    if (remaining <= 0) {
      await oldChannel?.delete?.('Salon vocal temporaire vide').catch(() => null);
      delete active[oldState.channelId];
      db.save();
      return oldChannel;
    }
  }
  return null;
}

async function applyAutoNick(member, config) {
  const template = config?.autoNick?.template;
  if (!template || typeof member.setNickname !== 'function') return false;
  const rendered = String(template)
    .replace(/{user}/g, member.user.username)
    .replace(/{username}/g, member.user.username)
    .replace(/{tag}/g, member.user.tag ?? member.user.username)
    .replace(/{server}/g, member.guild.name)
    .replace(/{membercount}/g, String(member.guild.memberCount ?? ''))
    .slice(0, 32);
  if (!rendered.trim()) return false;
  return member.setNickname(rendered, 'Pseudonyme automatique VORTEX').then(() => true).catch(() => false);
}

async function saveStickyRoles(member, config) {
  const settings = config?.stickyRoles;
  if (!settings?.enabled) return 0;
  if (!settings.saved || typeof settings.saved !== 'object') settings.saved = {};
  const exempt = new Set(settings.exemptRoles ?? []);
  const me = member.guild?.members?.me;
  const top = me?.roles?.highest?.position ?? 0;
  const roles = [...(member.roles?.cache?.values?.() ?? [])]
    .filter((role) => role.id !== member.guild.id && !role.managed && role.id !== config.botRoleId)
    .filter((role) => !top || role.position < top)
    .filter((role) => !exempt.has(role.id))
    .map((role) => role.id);
  if (roles.length) settings.saved[member.id] = roles;
  else delete settings.saved[member.id];
  return roles.length;
}

async function restoreStickyRoles(member, config) {
  const settings = config?.stickyRoles;
  if (!settings?.enabled) return [];
  const saved = settings.saved?.[member.id];
  if (!Array.isArray(saved) || !saved.length) {
    if (settings.saved) delete settings.saved[member.id];
    return [];
  }
  const exempt = new Set(settings.exemptRoles ?? []);
  const me = member.guild?.members?.me;
  const top = me?.roles?.highest?.position ?? 0;
  const valid = saved.filter((roleId) => {
    const role = member.guild.roles.cache.get(roleId);
    if (!role || role.managed || exempt.has(roleId)) return false;
    if (top && role.position >= top) return false;
    return !member.roles.cache.has(roleId);
  });
  delete settings.saved[member.id];
  if (valid.length && typeof member.roles.add === 'function') {
    await member.roles.add(valid, 'Rôles restaurés (sticky roles VORTEX)').catch(() => null);
  }
  db.save();
  return valid;
}

async function applyInviteRole(member, usedInvite, config) {
  const list = Array.isArray(config?.inviteRoles) ? config.inviteRoles : [];
  if (!usedInvite?.code || !list.length) return null;
  const code = String(usedInvite.code).toLowerCase();
  const matches = list.filter((entry) => String(entry.code).toLowerCase() === code);
  if (!matches.length) return null;
  const me = member.guild?.members?.me;
  const top = me?.roles?.highest?.position ?? 0;
  const added = [];
  for (const entry of matches) {
    const role = member.guild.roles.cache.get(entry.roleId);
    if (!role || role.managed) continue;
    if (top && role.position >= top) continue;
    if (member.roles.cache.has(role.id)) continue;
    const ok = await member.roles.add(role, `Rôle d’invitation discord.gg/${usedInvite.code}`).then(() => true).catch(() => false);
    if (ok) added.push(role.id);
  }
  return added.length ? added : null;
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
  scheduleAutoDelete,
  maybeAutoPin,
  handleAutoSlow,
  runRegexResponders,
  handleVoiceState,
  applyAutoNick,
  saveStickyRoles,
  restoreStickyRoles,
  applyInviteRole,
  sendJoinDm,
  sendBoostMessage,
};
