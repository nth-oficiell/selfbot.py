'use strict';

const {
  AutoModerationActionType,
  AutoModerationRuleEventType,
  AutoModerationRuleTriggerType,
  PermissionFlagsBits,
} = require('discord.js');

const db = require('../core/database');
const comp = require('../core/components');
const { isOwner } = require('../core/owners');
const cases = require('../core/cases');
const { COLORS, INVITE_PATTERN, LINK_PATTERN, PREFIX } = require('../core/constants');
const { cut } = require('../core/helpers');

const spamTracker = new Map();
const joinTracker = new Map();

function isStaff(member) {
  if (!member) return false;
  if (isOwner(member)) return true;
  return (
    member.permissions.has(PermissionFlagsBits.ManageMessages) ||
    member.permissions.has(PermissionFlagsBits.Administrator)
  );
}

async function resolveLogChannel(guild, config, channelId = config.logs.channelId) {
  if (!channelId) return null;
  const channel =
    guild.channels.cache.get(channelId) ??
    (await guild.channels.fetch(channelId).catch(() => null));
  return channel?.isSendable?.() ? channel : null;
}

async function logSecurity(guild, config, title, body, fields = []) {
  const channel = await resolveLogChannel(guild, config, config.logs.securityChannelId ?? config.logs.channelId);
  if (!channel) return;
  // Un journal reste sobre : pas de phrase d’humour.
  const container = comp.panel({
    eyebrow: 'Sécurité',
    title,
    body,
    fields,
    footer: 'Protection automatique',
    color: COLORS.security,
    humor: false,
  });
  await channel.send(comp.payload(container)).catch(() => null);
}

// La ponctuation collée après un lien ne doit pas bloquer un site autorisé.
function trimLink(link) {
  return String(link).replace(/[.,;:!?»«"'’”)\]}]+$/u, '');
}

function hostOf(link) {
  try {
    return new URL(link).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
}

function isLinkWhitelisted(link, whitelist = []) {
  const host = hostOf(link);
  if (!host) return false;
  return whitelist
    .map((entry) => String(entry).toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0])
    .some((allowed) => allowed && (host === allowed || host.endsWith(`.${allowed}`)));
}

async function punish({ message, member, config, module, action, label, reason }) {
  await message.delete().catch(() => null);

  let timedOut = false;
  if (action === 'timeout') {
    const duration = Math.max(1000, Number(config.security.antispam.timeoutSeconds) * 1000 || 300_000);
    timedOut = await member.timeout(duration, `${label} (VORTEX)`).then(() => true).catch(() => false);
  }

  cases.createCase(message.guild, {
    type: 'automod',
    userId: member.id,
    userTag: member.user.tag,
    moderatorId: message.client.user.id,
    moderatorTag: message.client.user.tag,
    reason: `${label} - ${cut(reason, 150)}`,
  });

  await logSecurity(message.guild, config, label, `Message supprimé dans <#${message.channel.id}>`, [
    { name: 'Membre', value: `<@${member.id}>` },
    { name: 'Contenu', value: cut(message.content, 300) },
    { name: 'Action', value: timedOut ? 'Suppression et exclusion temporaire' : 'Suppression' },
    { name: 'Protection', value: module },
  ]);

  return true;
}

async function punishHoneypot({ message, member, config }) {
  const honeypot = config.security.honeypot;
  await message.delete().catch(() => null);

  let action = 'Aucune';
  if (honeypot.action === 'ban') {
    action = await message.guild.members
      .ban(member.id, { reason: 'Honeypot (VORTEX)', deleteMessageSeconds: 3600 })
      .then(() => 'Bannissement')
      .catch(() => 'Échec');
  } else if (honeypot.action === 'kick') {
    action = await member.kick('Honeypot (VORTEX)').then(() => 'Expulsion').catch(() => 'Échec');
  } else {
    const duration = Math.max(60_000, Number(honeypot.durationSeconds) * 1000 || 3_600_000);
    action = await member.timeout(duration, 'Honeypot (VORTEX)').then(() => 'Exclusion temporaire').catch(() => 'Échec');
  }

  cases.createCase(message.guild, {
    type: 'automod',
    userId: member.id,
    userTag: member.user.tag,
    moderatorId: message.client.user.id,
    moderatorTag: message.client.user.tag,
    reason: 'Honeypot - message dans le salon leurre',
  });

  await logSecurity(message.guild, config, 'Honeypot', `Message supprimé dans <#${message.channel.id}>`, [
    { name: 'Membre', value: `<@${member.id}>` },
    { name: 'Contenu', value: cut(message.content, 300) },
    { name: 'Action', value: action },
  ]);

  return true;
}

async function handleMessage({ message, member, config }) {
  if (!message.guild || message.author.bot) return false;

  const security = config.security;

  if (security.honeypot?.enabled && security.honeypot.channelId === message.channel.id) {
    if (isOwner(member) || member.permissions.has(PermissionFlagsBits.Administrator)) return false;
    return punishHoneypot({ message, member, config });
  }

  if (isStaff(member)) return false;
  // Une commande est lue par le bot, pas par les filtres de chat.
  if (message.content.startsWith(config.prefix || PREFIX)) return false;

  if (security.antispam.enabled) {
    const key = `${message.guild.id}:${message.author.id}`;
    const windowMs = Math.max(1, Number(security.antispam.seconds) || 5) * 1000;
    const now = Date.now();
    const timestamps = (spamTracker.get(key) ?? []).filter((timestamp) => now - timestamp < windowMs);
    timestamps.push(now);
    spamTracker.set(key, timestamps);

    if (timestamps.length >= Math.max(2, Number(security.antispam.maxMessages) || 6)) {
      spamTracker.delete(key);
      await member
        .timeout(Math.max(1000, Number(security.antispam.timeoutSeconds) * 1000 || 300_000), 'Anti-spam (VORTEX)')
        .catch(() => null);
      await message.delete().catch(() => null);
      cases.createCase(message.guild, {
        type: 'automod',
        userId: member.id,
        userTag: member.user.tag,
        moderatorId: message.client.user.id,
        moderatorTag: message.client.user.tag,
        reason: 'Anti-spam - envoi massif de messages',
      });
      await logSecurity(message.guild, config, 'Anti-spam', `Membre <@${member.id}> exclu temporairement`, [
        { name: 'Salon', value: `<#${message.channel.id}>` },
        { name: 'Messages', value: `${timestamps.length} en ${security.antispam.seconds}s` },
      ]);
      return true;
    }
  }

  if (security.antilink.enabled) {
    const links = (message.content.match(LINK_PATTERN) ?? []).map(trimLink).filter(Boolean);
    const blocked = links.filter((link) => !isLinkWhitelisted(link, security.antilink.whitelist));

    if (blocked.length) {
      return punish({
        message,
        member,
        config,
        module: 'Anti-liens',
        action: security.antilink.action,
        label: 'Lien interdit',
        reason: blocked[0],
      });
    }
  }

  if (security.antiinvite.enabled) {
    const codes = [...message.content.matchAll(INVITE_PATTERN)].map((match) => match[1].toLowerCase());
    const allowed = new Set(
      [config.vanity?.code, message.guild.vanityURLCode, ...(security.antiinvite.whitelist ?? [])]
        .filter(Boolean)
        .map((code) => String(code).toLowerCase()),
    );
    const blocked = codes.filter((code) => !allowed.has(code));

    if (blocked.length) {
      return punish({
        message,
        member,
        config,
        module: 'Anti-invitation',
        action: security.antiinvite.action,
        label: 'Invitation interdite',
        reason: `discord.gg/${blocked[0]}`,
      });
    }
  }

  return false;
}

function trackJoin(guildId, windowSeconds) {
  const now = Date.now();
  const windowMs = Math.max(1, Number(windowSeconds) || 20) * 1000;
  const list = (joinTracker.get(guildId) ?? []).filter((timestamp) => now - timestamp < windowMs);
  list.push(now);
  joinTracker.set(guildId, list);
  return list.length;
}

async function enableAutomod(guild, config) {
  const rules = [
    {
      name: 'VORTEX - Invitations Discord',
      patterns: ['(?:discord\\.gg|discord(?:app)?\\.com/invite|discord\\.me)/[A-Za-z0-9-]{2,}'],
      message: 'Les invitations Discord sont interdites sur ce serveur.',
    },
    {
      name: 'VORTEX - Liens externes',
      patterns: ['https?://[^\\s]+'],
      message: 'Les liens externes sont interdits sur ce serveur.',
    },
  ];

  const existing = (await guild.autoModerationRules.fetch().catch(() => null)) ?? new Map();
  const created = [];

  for (const rule of rules) {
    const alreadyThere = [...existing.values()].some((entry) => entry.name === rule.name);
    if (alreadyThere) continue;

    const result = await guild.autoModerationRules
      .create({
        name: rule.name,
        eventType: AutoModerationRuleEventType.MessageSend,
        triggerType: AutoModerationRuleTriggerType.Keyword,
        triggerMetadata: { regexPatterns: rule.patterns },
        actions: [
          {
            type: AutoModerationActionType.BlockMessage,
            metadata: { customMessage: rule.message },
          },
        ],
        enabled: true,
        reason: 'Protection automatique VORTEX',
      })
      .catch(() => null);

    if (result) created.push(result.id);
  }

  config.security.automod.enabled = true;
  config.security.automod.rules = [...new Set([...(config.security.automod.rules ?? []), ...created])];
  db.save();

  return { created: created.length, total: config.security.automod.rules.length };
}

async function disableAutomod(guild, config) {
  const ids = [...(config.security.automod.rules ?? [])];
  let removed = 0;

  for (const id of ids) {
    const deleted = await guild.autoModerationRules.delete(id).then(() => true).catch(() => false);
    if (deleted) removed += 1;
  }

  config.security.automod.enabled = false;
  config.security.automod.rules = [];
  db.save();

  return removed;
}

async function countAutomodRules(guild) {
  const rules = await guild.autoModerationRules.fetch().catch(() => null);
  return rules ? rules.size : null;
}

module.exports = {
  isStaff,
  handleMessage,
  logSecurity,
  trackJoin,
  enableAutomod,
  disableAutomod,
  countAutomodRules,
  isLinkWhitelisted,
};