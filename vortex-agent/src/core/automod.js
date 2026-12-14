'use strict';

const { PermissionFlagsBits } = require('discord.js');
const comp = require('./components');
const db = require('./database');
const cases = require('./cases');
const logs = require('./logs');
const { isOwner } = require('./owners');
const { COLORS, PREFIX } = require('./constants');
const { cut } = require('./helpers');

const LEET = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', '$': 's', '€': 'e' };
const LINK_PATTERN = /https?:\/\/[^\s<>]+|www\.[^\s<>]+/gi;
const MENTION_PATTERN = /<[@#!&:][^>]*>/g;

function normalize(value) {
  return String(value ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[013457@$€]/g, (char) => LEET[char] ?? char)
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function isExempt(member, config, message) {
  if (isOwner(member)) return true;
  if (member.permissions.has(PermissionFlagsBits.Administrator)) return true;
  if (member.permissions.has(PermissionFlagsBits.ManageMessages)) return true;

  const words = config.security.words;
  if ((words.exemptChannels ?? []).includes(message.channel.id)) return true;

  const roles = words.exemptRoles ?? [];
  return roles.length > 0 && member.roles.cache.some((role) => roles.includes(role.id));
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Les liens et les mentions ne comptent pas : un site ou un pseudo ne doit
// pas déclencher le filtre.
function readable(content) {
  return normalize(String(content ?? '')
    .replace(LINK_PATTERN, ' ')
    .replace(MENTION_PATTERN, ' '));
}

function findMatch(content, entries = []) {
  const text = readable(content);
  if (!text) return null;

  for (const entry of entries) {
    const word = normalize(entry.word ?? entry);
    if (!word) continue;

    // Mot entier seulement : « con » ne doit pas sortir de « connexion ».
    const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(word)}(?![\\p{L}\\p{N}])`, 'u');
    if (pattern.test(text)) return entry;
  }

  return null;
}

async function applyAction(message, member, words) {
  if (words.action === 'kick') {
    const done = await member.kick('Mot interdit (VORTEX)').then(() => true).catch(() => false);
    return done ? 'Expulsion' : 'Échec de l’expulsion';
  }

  if (words.action === 'ban') {
    const done = await message.guild.members
      .ban(member.id, { reason: 'Mot interdit (VORTEX)', deleteMessageSeconds: 3600 })
      .then(() => true)
      .catch(() => false);
    return done ? 'Bannissement' : 'Échec du bannissement';
  }

  if (words.action === 'timeout') {
    const duration = Math.max(60_000, Number(words.timeoutSeconds) * 1000 || 600_000);
    const done = await member.timeout(duration, 'Mot interdit (VORTEX)').then(() => true).catch(() => false);
    return done ? `Exclusion temporaire (${Math.round(duration / 60000)} min)` : 'Échec de l’exclusion';
  }

  return 'Suppression du message';
}

// Renvoie true quand le message a été traité par le filtre de mots.
async function handleMessage({ message, member, config }) {
  const words = config.security?.words;
  if (!words?.enabled || !(words.entries ?? []).length) return false;
  if (!message.guild || message.author?.bot) return false;
  // Une commande n’est pas un message de membre : pas de faux positif.
  if (message.content.startsWith(config.prefix || PREFIX)) return false;
  if (isExempt(member, config, message)) return false;

  const match = findMatch(message.content, words.entries);
  if (!match) return false;

  await message.delete().catch(() => null);
  const action = await applyAction(message, member, words);

  cases.createCase(message.guild, {
    type: 'automod',
    userId: member.id,
    userTag: member.user.tag,
    moderatorId: message.client.user.id,
    moderatorTag: message.client.user.tag,
    reason: `Mot interdit : ${match.word}`,
  });

  await logs
    .emit(message.guild, config, 'automod', {
      title: 'Mot interdit détecté',
      body: `Message retiré dans <#${message.channel.id}>.`,
      fields: [
        { name: 'Membre', value: `<@${member.id}> (${member.user.tag})` },
        { name: 'Mot', value: `\`${cut(match.word, 60)}\`` },
        { name: 'Contenu', value: cut(message.content, 300) },
        { name: 'Sanction', value: action },
      ],
      color: COLORS.security,
    })
    .catch(() => null);

  return true;
}

function buildPanel(config) {
  const words = config.security.words;
  const list = (words.entries ?? []).map((entry) => `\`${entry.word}\``).join(' · ');

  return comp.panel({
    eyebrow: 'Filtres automatiques',
    title: 'Mots interdits',
    body: words.enabled
      ? 'Le filtre surveille chaque message et retire les mots de la liste.'
      : 'Le filtre est désactivé. Active-le avec `+filter on`.',
    fields: [
      { name: 'État', value: words.enabled ? 'Activé' : 'Désactivé' },
      { name: 'Sanction', value: actionLabel(words) },
      { name: 'Mots', value: (words.entries ?? []).length ? list.slice(0, 2500) : 'Aucun mot enregistré' },
    ],
    footer: `+filter add <mot> ${'·'} +filter remove <mot>`,
    color: COLORS.security,
  });
}

function actionLabel(words) {
  const labels = {
    delete: 'Suppression du message',
    timeout: `Exclusion temporaire (${Math.round((Number(words.timeoutSeconds) || 600) / 60)} min)`,
    kick: 'Expulsion',
    ban: 'Bannissement',
  };
  return labels[words.action] ?? 'Suppression du message';
}

module.exports = {
  normalize,
  findMatch,
  isExempt,
  handleMessage,
  buildPanel,
  actionLabel,
};
