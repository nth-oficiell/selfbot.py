'use strict';

// Protections supplémentaires : âge du compte, mentions massives, majuscules,
// émojis, liens suspects, flood, homoglyphes, fichiers dangereux et bots ajoutés.
const filters = require('../security/filters');
const comp = require('./components');
const { COLORS } = require('./constants');
const { isStaff, cut } = require('./helpers');

const PHISH_PATTERNS = [
  /(?:free\s+nitro|nitro\s+gratuit|airdrop).{0,60}https?:\/\//i,
  /discord(?:app)?\.com\/gifts?\/[a-z0-9]/i,
  /(?:steamcommunity\.com\/(?:gift|tradeoffer)|discord-gift|nitro-gift|gift-nitro)/i,
];

const SHORT_LINK_HOSTS = [
  'bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 'is.gd', 'cutt.ly', 'shorturl.at', 'rebrand.ly',
  'ow.ly', 'buff.ly', 'rb.gy', 'tiny.cc', 's.id', 'lnkd.in', 't.ly', 'v.gd', 'clck.ru',
];

const COMBINING_RE = /[\u0300-\u036F\u1AB0-\u1AFF\u1DC0-\u1DFF\u20D0-\u20FF\uFE20-\uFE2F]/g;
const INVISIBLE_RE = /[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/;
const CYRILLIC_RE = /[\u0400-\u04FF]/;
const GREEK_RE = /[\u0370-\u03FF]/;
const LATIN_RE = /[A-Za-zÀ-ÖØ-öø-ÿ]/;

const floodTracker = new Map();
const duplicateTracker = new Map();
const stats = { total: 0, byRule: {} };

function guardsOf(config) {
  return config?.security?.guards ?? {};
}

function recordRule(rule) {
  stats.total += 1;
  stats.byRule[rule] = (stats.byRule[rule] ?? 0) + 1;
}

function getStats() {
  return { total: stats.total, byRule: { ...stats.byRule } };
}

function resetStats() {
  stats.total = 0;
  stats.byRule = {};
  floodTracker.clear();
  duplicateTracker.clear();
}

function isTrustedMember(member, config, channelId) {
  if (!member) return false;
  if (isStaff(member)) return true;
  const guards = guardsOf(config);
  if (channelId && (guards.ignoredChannels ?? []).includes(channelId)) return true;
  const roles = guards.trustedRoles ?? [];
  if (!roles.length) return false;
  return roles.some((roleId) => member.roles?.cache?.has?.(roleId));
}

async function logAction(guild, config, title, body, fields = []) {
  await filters.logSecurity(guild, config, title, body, fields).catch(() => null);

  const alertId = config?.security?.guards?.alertChannelId;
  if (!alertId || !guild?.channels) return;
  if (alertId === config.logs?.securityChannelId) return;
  const channel =
    guild.channels.cache?.get?.(alertId) ??
    (await guild.channels.fetch?.(alertId).catch(() => null));
  if (!channel?.isSendable?.()) return;
  await channel
    .send(
      comp.payload(
        comp.panel({
          eyebrow: 'Sécurité',
          title,
          body,
          fields,
          footer: 'Alerte des gardes VORTEX',
          color: COLORS.base,
          humor: false,
        }),
      ),
    )
    .catch(() => null);
}

async function timeoutMember(member, ms, reason) {
  if (!member || typeof member.timeout !== 'function') return;
  await member.timeout(ms, reason).catch(() => null);
}

async function enforce(message, member, config, { rule, title, body, fields = [], action = 'delete', timeoutMs = 10 * 60 * 1000 }) {
  recordRule(rule);
  const logFields = [
    { name: 'Membre', value: `<@${message.author?.id}>` },
    { name: 'Salon', value: `<#${message.channelId}>` },
    ...fields,
  ];

  if (action === 'alert') {
    await logAction(message.guild, config, title, body, logFields);
    return false;
  }

  await message.delete?.().catch(() => null);
  await logAction(message.guild, config, title, body, logFields);
  if (action === 'timeout') await timeoutMember(member, timeoutMs, `${title} (VORTEX)`);
  if (action === 'kick') await member.kick?.(`${title} (VORTEX)`).catch(() => null);
  return true;
}

function linksIn(content) {
  return String(content ?? '').match(/https?:\/\/[^\s<>]+/gi) ?? [];
}

function isShortLink(link) {
  try {
    const host = new URL(link).hostname.toLowerCase().replace(/^www\./, '');
    return SHORT_LINK_HOSTS.some((entry) => host === entry || host.endsWith(`.${entry}`));
  } catch {
    return false;
  }
}

function isPhishText(content) {
  return PHISH_PATTERNS.some((pattern) => pattern.test(String(content ?? '')));
}

function emojiCount(content) {
  const unicode = String(content ?? '').match(/\p{Extended_Pictographic}/gu)?.length ?? 0;
  const custom = String(content ?? '').match(/<a?:\w+:\d+>/g)?.length ?? 0;
  return unicode + custom;
}

function capsPercent(content) {
  const letters = String(content ?? '').replace(/[^A-Za-zÀ-ÖØ-öø-ÿ]/g, '');
  if (!letters.length) return { letters: 0, percent: 0 };
  const caps = (letters.match(/[A-ZÀ-ÖØ-Þ]/g) ?? []).length;
  return { letters: letters.length, percent: Math.round((caps / letters.length) * 100) };
}

// Analyse un texte sans rien supprimer : sert à +guardtest et à +phishscan.
function analyzeText(content, config) {
  const guards = guardsOf(config);
  const text = String(content ?? '');
  const found = [];

  if (guards.antiInvisible?.enabled && INVISIBLE_RE.test(text)) {
    found.push({ rule: 'antiInvisible', label: 'Caractères invisibles', action: guards.antiInvisible.action ?? 'delete' });
  }
  if (guards.antiZalgo?.enabled && (text.match(COMBINING_RE) ?? []).length >= 3) {
    found.push({ rule: 'antiZalgo', label: 'Texte zalgo', action: guards.antiZalgo.action ?? 'delete' });
  }
  if (guards.antiHomoglyph?.enabled && LATIN_RE.test(text) && (CYRILLIC_RE.test(text) || GREEK_RE.test(text))) {
    found.push({ rule: 'antiHomoglyph', label: 'Mélange d’alphabets (homoglyphes)', action: guards.antiHomoglyph.action ?? 'delete' });
  }
  if (guards.antiEveryone?.enabled && /@(everyone|here)\b/i.test(text)) {
    found.push({ rule: 'antiEveryone', label: 'Mention @everyone ou @here', action: guards.antiEveryone.action ?? 'delete' });
  }
  if (guards.antiPhish?.enabled && isPhishText(text)) {
    found.push({ rule: 'antiPhish', label: 'Lien suspect (phishing)', action: guards.antiPhish.action ?? 'delete' });
  }
  if (guards.antiShortLink?.enabled && linksIn(text).some(isShortLink)) {
    found.push({ rule: 'antiShortLink', label: 'Lien raccourci', action: guards.antiShortLink.action ?? 'delete' });
  }
  if (guards.antiCaps?.enabled) {
    const caps = capsPercent(text);
    if (caps.letters >= Math.max(4, guards.antiCaps.minLength ?? 8) && caps.percent >= Math.min(100, guards.antiCaps.percent ?? 70)) {
      found.push({ rule: 'antiCaps', label: `Majuscules excessives (${caps.percent}%)`, action: guards.antiCaps.action ?? 'delete' });
    }
  }
  if (guards.antiEmoji?.enabled && emojiCount(text) >= Math.max(3, guards.antiEmoji.max ?? 8)) {
    found.push({ rule: 'antiEmoji', label: 'Émojis excessifs', action: guards.antiEmoji.action ?? 'delete' });
  }

  return found;
}

async function handleMessage(message, member, config) {
  const guards = guardsOf(config);
  if (!guards || isTrustedMember(member, config, message.channelId)) return false;

  const content = String(message.content ?? '');

  // Règles automatiques personnalisées créées par +automodcreate.
  const customRules = Array.isArray(config.customAutomodRules) ? config.customAutomodRules : [];
  for (const rule of customRules) {
    if (!rule?.enabled || !rule.pattern) continue;
    let matched = false;
    try {
      if (String(rule.pattern).startsWith('regex:')) {
        matched = new RegExp(String(rule.pattern).slice(6), 'i').test(content);
      } else {
        matched = content.toLowerCase().includes(String(rule.pattern).toLowerCase());
      }
    } catch {
      matched = false;
    }
    if (!matched) continue;
    return enforce(message, member, config, {
      rule: 'automod',
      title: 'Règle automatique déclenchée',
      body: `<@${message.author.id}> a déclenché la règle automatique #${rule.id} (\`${cut(rule.pattern, 80)}\`).`,
      fields: [{ name: 'Message', value: cut(content, 250) }],
      action: rule.action || 'delete',
      timeoutMs: 10 * 60 * 1000,
    });
  }

  // 1. Caractères invisibles et zalgo (obfuscation de liens ou d'insultes).
  if (guards.antiInvisible?.enabled && INVISIBLE_RE.test(content)) {
    return enforce(message, member, config, {
      rule: 'antiInvisible',
      title: 'Caractères invisibles bloqués',
      body: `<@${message.author.id}> a envoyé un message contenant des caractères invisibles.`,
      fields: [{ name: 'Message', value: cut(content, 250) }],
      action: guards.antiInvisible.action,
    });
  }

  if (guards.antiZalgo?.enabled && (content.match(COMBINING_RE) ?? []).length >= 3) {
    return enforce(message, member, config, {
      rule: 'antiZalgo',
      title: 'Texte zalgo bloqué',
      body: `<@${message.author.id}> a envoyé un texte surchargé de diacritiques.`,
      fields: [{ name: 'Message', value: cut(content, 250) }],
      action: guards.antiZalgo.action,
    });
  }

  if (guards.antiHomoglyph?.enabled && LATIN_RE.test(content) && (CYRILLIC_RE.test(content) || GREEK_RE.test(content))) {
    return enforce(message, member, config, {
      rule: 'antiHomoglyph',
      title: 'Homoglyphes bloqués',
      body: `<@${message.author.id}> mélange plusieurs alphabets dans un même message.`,
      fields: [{ name: 'Message', value: cut(content, 250) }],
      action: guards.antiHomoglyph.action,
    });
  }

  if (guards.antiEveryone?.enabled && (message.mentions?.everyone || /@(everyone|here)\b/i.test(content))) {
    return enforce(message, member, config, {
      rule: 'antiEveryone',
      title: 'Mention générale bloquée',
      body: `<@${message.author.id}> a tenté de mentionner @everyone ou @here.`,
      fields: [{ name: 'Message', value: cut(content, 250) }],
      action: guards.antiEveryone.action,
    });
  }

  if (guards.antiPhish?.enabled && isPhishText(content)) {
    return enforce(message, member, config, {
      rule: 'antiPhish',
      title: 'Lien suspect bloqué',
      body: `Un lien potentiellement frauduleux de <@${message.author.id}> a été supprimé.`,
      fields: [{ name: 'Message', value: cut(content, 300) }],
      action: guards.antiPhish.action,
      timeoutMs: 10 * 60 * 1000,
    });
  }

  if (guards.antiShortLink?.enabled) {
    const blocked = linksIn(content).find(isShortLink);
    if (blocked) {
      return enforce(message, member, config, {
        rule: 'antiShortLink',
        title: 'Lien raccourci bloqué',
        body: `<@${message.author.id}> a envoyé un lien raccourci.`,
        fields: [{ name: 'Lien', value: cut(blocked, 250) }],
        action: guards.antiShortLink.action,
      });
    }
  }

  if (guards.antiFileExt?.enabled) {
    const extensions = new Set((guards.antiFileExt.extensions ?? []).map((entry) => String(entry).toLowerCase().replace(/^\./, '')));
    const files = [...(message.attachments?.values?.() ?? [])];
    const dangerous = files.find((file) => {
      const name = String(file?.name ?? file?.url ?? '').split('?')[0];
      const ext = name.includes('.') ? name.split('.').pop().toLowerCase() : '';
      return extensions.has(ext);
    });
    if (dangerous) {
      return enforce(message, member, config, {
        rule: 'antiFileExt',
        title: 'Fichier dangereux bloqué',
        body: `<@${message.author.id}> a envoyé un fichier au format interdit.`,
        fields: [{ name: 'Fichier', value: cut(dangerous.name ?? dangerous.url ?? 'inconnu', 150) }],
        action: guards.antiFileExt.action,
      });
    }
  }

  const mentionRule = guards.antiMention;
  if (mentionRule?.enabled) {
    const mentions = (message.mentions?.users?.size ?? 0) + (message.mentions?.roles?.size ?? 0);
    if (mentions >= Math.max(2, mentionRule.max ?? 5)) {
      return enforce(message, member, config, {
        rule: 'antiMention',
        title: 'Mentions massives bloquées',
        body: `<@${message.author.id}> a mentionné ${mentions} cibles dans un seul message.`,
        action: mentionRule.action,
        timeoutMs: 10 * 60 * 1000,
      });
    }
  }

  const capsRule = guards.antiCaps;
  if (capsRule?.enabled) {
    const caps = capsPercent(content);
    if (caps.letters >= Math.max(4, capsRule.minLength ?? 8) && caps.percent >= Math.min(100, capsRule.percent ?? 70)) {
      return enforce(message, member, config, {
        rule: 'antiCaps',
        title: 'Majuscules excessives',
        body: `<@${message.author.id}> a écrit un message avec ${caps.percent}% de majuscules.`,
        action: capsRule.action,
        timeoutMs: 5 * 60 * 1000,
      });
    }
  }

  const emojiRule = guards.antiEmoji;
  if (emojiRule?.enabled) {
    const total = emojiCount(content);
    if (total >= Math.max(3, emojiRule.max ?? 8)) {
      return enforce(message, member, config, {
        rule: 'antiEmoji',
        title: 'Émojis excessifs',
        body: `<@${message.author.id}> a envoyé ${total} émojis dans un seul message.`,
        action: emojiRule.action,
        timeoutMs: 5 * 60 * 1000,
      });
    }
  }

  const duplicateRule = guards.antiDuplicate;
  if (duplicateRule?.enabled && content.trim()) {
    const key = `${message.guild?.id ?? message.guildId}:${message.author?.id}`;
    const normalized = content.trim().toLowerCase().slice(0, 300);
    const now = Date.now();
    const previous = duplicateTracker.get(key);
    const entry = previous && previous.content === normalized && now - previous.at < 120_000
      ? { content: normalized, count: previous.count + 1, at: now }
      : { content: normalized, count: 1, at: now };
    duplicateTracker.set(key, entry);
    if (entry.count >= Math.max(2, duplicateRule.maxRepeats ?? 3)) {
      duplicateTracker.delete(key);
      return enforce(message, member, config, {
        rule: 'antiDuplicate',
        title: 'Message répété bloqué',
        body: `<@${message.author.id}> a répété ${entry.count} fois le même message.`,
        fields: [{ name: 'Message', value: cut(content, 200) }],
        action: duplicateRule.action,
      });
    }
  }

  const floodRule = guards.antiFlood;
  if (floodRule?.enabled) {
    const key = `${message.guild?.id ?? message.guildId}:${message.author?.id}`;
    const windowMs = Math.max(1, Number(floodRule.seconds) || 10) * 1000;
    const now = Date.now();
    const timestamps = (floodTracker.get(key) ?? []).filter((stamp) => now - stamp < windowMs);
    timestamps.push(now);
    floodTracker.set(key, timestamps);
    if (timestamps.length >= Math.max(2, Number(floodRule.maxMessages) || 8)) {
      floodTracker.delete(key);
      return enforce(message, member, config, {
        rule: 'antiFlood',
        title: 'Flood bloqué',
        body: `<@${message.author.id}> a envoyé ${timestamps.length} messages en moins de ${Math.round(windowMs / 1000)} secondes.`,
        action: floodRule.action ?? 'timeout',
        timeoutMs: 5 * 60 * 1000,
      });
    }
  }

  return false;
}

async function handleNickname(member, config) {
  const guard = guardsOf(config).antiNickname;
  if (!guard?.enabled || !member?.nickname) return false;
  if (isTrustedMember(member, config, null)) return false;
  if (!/(https?:\/\/|discord\.gg\/|discord(?:app)?\.com\/invite|@everyone|@here)/i.test(member.nickname)) return false;

  recordRule('antiNickname');
  await member.setNickname?.(null, 'Pseudo publicitaire interdit (VORTEX)').catch(() => null);
  await logAction(member.guild, config, 'Pseudonyme publicitaire retiré', `<@${member.id}> avait mis un lien ou une mention interdite dans son pseudo.`, [
    { name: 'Membre', value: `<@${member.id}>` },
    { name: 'Pseudo retiré', value: cut(member.nickname, 150) },
  ]);
  return true;
}

async function handleJoin(member, config) {
  const rule = guardsOf(config).minAccountAge;
  if (!rule?.enabled) return false;

  const days = Math.max(1, Number(rule.days) || 7);
  const age = Date.now() - (member.user?.createdTimestamp ?? Date.now());
  if (age >= days * 24 * 60 * 60 * 1000) return false;

  recordRule('minAccountAge');
  const fields = [
    { name: 'Membre', value: `<@${member.id}> (${member.user?.tag ?? member.id})` },
    { name: 'Âge du compte', value: `${Math.max(0, Math.floor(age / 3600000))} heure(s)` },
    { name: 'Minimum requis', value: `${days} jour(s)` },
  ];

  if (rule.action === 'kick') {
    await member.kick?.(`Compte trop récent (moins de ${days} jour(s))`).catch(() => null);
    await logAction(member.guild, config, 'Compte trop récent expulsé', 'Un compte créé récemment a été expulsé automatiquement.', fields);
    return true;
  }

  await logAction(member.guild, config, 'Compte récent détecté', 'Un compte créé récemment a rejoint le serveur.', fields);
  return false;
}

async function handleBotJoin(member, config) {
  const guard = config?.security?.botGuard;
  if (!guard?.enabled || !member.user?.bot) return false;
  if ((guard.whitelist ?? []).includes(member.id)) return false;
  recordRule('botGuard');
  await member.kick?.('Bot non autorisé (VORTEX)').catch(() => null);
  await logAction(member.guild, config, 'Bot non autorisé expulsé', `<@${member.id}> a été expulsé car la protection des bots est active.`, [
    { name: 'Bot', value: `${member.user.tag ?? member.id}` },
  ]);
  return true;
}

async function updateMemberCount(guild, config) {
  const settings = config?.memberCount;
  if (!settings?.enabled || !settings.channelId) return;
  const channel =
    guild.channels.cache.get(settings.channelId) ??
    (await guild.channels.fetch?.(settings.channelId).catch(() => null));
  if (!channel || typeof channel.setName !== 'function') return;
  const name = `Membres : ${guild.memberCount ?? guild.members?.cache?.size ?? 0}`;
  if (channel.name === name) return;
  await channel.setName(name, 'Compteur de membres VORTEX').catch(() => null);
}

module.exports = {
  PHISH_PATTERNS,
  SHORT_LINK_HOSTS,
  handleMessage,
  handleJoin,
  handleBotJoin,
  handleNickname,
  updateMemberCount,
  isTrustedMember,
  analyzeText,
  isPhishText,
  isShortLink,
  getStats,
  resetStats,
};
