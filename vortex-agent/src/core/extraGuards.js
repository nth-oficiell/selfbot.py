'use strict';

// Protections supplémentaires : âge du compte, mentions massives, majuscules,
// émojis, liens suspects et bots ajoutés au serveur.
const filters = require('../security/filters');
const { isStaff } = require('./helpers');
const { cut } = require('./helpers');

const PHISH_PATTERNS = [
  /(?:free\s+nitro|nitro\s+gratuit|airdrop).{0,60}https?:\/\//i,
  /discord(?:app)?\.com\/gifts?\/[a-z0-9]/i,
  /(?:steamcommunity\.com\/(?:gift|tradeoffer)|discord-gift|nitro-gift|gift-nitro)/i,
];

function guardsOf(config) {
  return config?.security?.guards ?? {};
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
}

async function removeAndLog(message, config, title, body, fields = []) {
  await message.delete?.().catch(() => null);
  await logAction(message.guild, config, title, body, [
    { name: 'Membre', value: `<@${message.author?.id}>` },
    { name: 'Salon', value: `<#${message.channelId}>` },
    ...fields,
  ]);
}

async function timeoutMember(member, ms, reason) {
  if (!member || typeof member.timeout !== 'function') return;
  await member.timeout(ms, reason).catch(() => null);
}

async function handleMessage(message, member, config) {
  const guards = guardsOf(config);
  if (!guards || isTrustedMember(member, config, message.channelId)) return false;

  const content = String(message.content ?? '');

  if (guards.antiPhish?.enabled && PHISH_PATTERNS.some((pattern) => pattern.test(content))) {
    await removeAndLog(message, config, 'Lien suspect bloqué', `Un lien potentiellement frauduleux de <@${message.author.id}> a été supprimé.`, [
      { name: 'Message', value: cut(content, 300) },
    ]);
    if (guards.antiPhish.action === 'timeout') await timeoutMember(member, 10 * 60 * 1000, 'Lien suspect (VORTEX)');
    return true;
  }

  const mentionRule = guards.antiMention;
  if (mentionRule?.enabled) {
    const mentions = (message.mentions?.users?.size ?? 0) + (message.mentions?.roles?.size ?? 0);
    if (mentions >= Math.max(2, mentionRule.max ?? 5)) {
      await removeAndLog(message, config, 'Mentions massives bloquées', `<@${message.author.id}> a mentionné ${mentions} cibles dans un seul message.`);
      if (mentionRule.action === 'timeout') await timeoutMember(member, 10 * 60 * 1000, 'Mentions massives (VORTEX)');
      return true;
    }
  }

  const capsRule = guards.antiCaps;
  if (capsRule?.enabled) {
    const letters = content.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ]/g, '');
    if (letters.length >= Math.max(4, capsRule.minLength ?? 8)) {
      const caps = (letters.match(/[A-ZÀ-ÖØ-Þ]/g) ?? []).length;
      const percent = Math.round((caps / letters.length) * 100);
      if (percent >= Math.min(100, capsRule.percent ?? 70)) {
        await removeAndLog(message, config, 'Majuscules excessives', `<@${message.author.id}> a écrit un message avec ${percent}% de majuscules.`);
        if (capsRule.action === 'timeout') await timeoutMember(member, 5 * 60 * 1000, 'Majuscules excessives (VORTEX)');
        return true;
      }
    }
  }

  const emojiRule = guards.antiEmoji;
  if (emojiRule?.enabled) {
    const unicode = content.match(/\p{Extended_Pictographic}/gu)?.length ?? 0;
    const custom = content.match(/<a?:\w+:\d+>/g)?.length ?? 0;
    if (unicode + custom >= Math.max(3, emojiRule.max ?? 8)) {
      await removeAndLog(message, config, 'Émojis excessifs', `<@${message.author.id}> a envoyé ${unicode + custom} émojis dans un seul message.`);
      if (emojiRule.action === 'timeout') await timeoutMember(member, 5 * 60 * 1000, 'Émojis excessifs (VORTEX)');
      return true;
    }
  }

  return false;
}

async function handleJoin(member, config) {
  const rule = guardsOf(config).minAccountAge;
  if (!rule?.enabled) return false;

  const days = Math.max(1, Number(rule.days) || 7);
  const age = Date.now() - (member.user?.createdTimestamp ?? Date.now());
  if (age >= days * 24 * 60 * 60 * 1000) return false;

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
  handleMessage,
  handleJoin,
  handleBotJoin,
  updateMemberCount,
  isTrustedMember,
};
