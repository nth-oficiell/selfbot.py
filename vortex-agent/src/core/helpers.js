'use strict';

const { isOwner } = require('./owners');

function stripId(value) {
  return String(value || '').replace(/[<@!&>]/g, '');
}

function resolveTarget(message, args) {
  const member = message.mentions.members?.first?.() ?? null;
  const user = message.mentions.users?.first?.() ?? null;
  const rawId = args[0] && /^\d{17,20}$/.test(stripId(args[0])) ? stripId(args[0]) : null;
  const id = member?.id ?? user?.id ?? rawId ?? null;
  const consumed = id ? 1 : 0;

  return {
    member,
    user,
    id,
    consumed,
    reason: args.slice(consumed).join(' ').trim(),
  };
}

function resolveRole(message, args) {
  const mentioned = message.mentions.roles?.first?.() ?? null;
  const raw = args[0] ? stripId(args[0]) : null;
  const role = mentioned ?? (raw ? message.guild.roles.cache.get(raw) ?? null : null);
  const consumed = role ? 1 : 0;

  return {
    role,
    consumed,
    rest: args.slice(consumed),
  };
}

function resolveChannel(message, token) {
  if (!token) return null;
  if (token.toLowerCase() === 'ici') return message.channel;

  const id = stripId(token);
  const mentioned = message.mentions.channels?.first?.() ?? null;
  if (mentioned) return mentioned;
  return message.guild.channels.cache.get(id) ?? null;
}

function cut(value, max = 100) {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim();
  if (!text) return 'Aucun';
  return text.length > max ? `${text.slice(0, Math.max(0, max - 3))}...` : text;
}

// Découpe un texte long en morceaux de 1900 caractères pour Discord.
function splitText(value, max = 1900) {
  const text = String(value ?? '');
  if (!text) return [];
  const limit = Math.max(100, Number(max) || 1900);
  if (text.length <= limit) return [text];

  const chunks = [];
  let rest = text;
  while (rest.length > limit) {
    let at = rest.lastIndexOf('\n', limit);
    if (at < limit * 0.6) at = rest.lastIndexOf(' ', limit);
    if (at < limit * 0.6) at = limit;
    const piece = rest.slice(0, at).trimEnd();
    if (piece) chunks.push(piece);
    rest = rest.slice(at).replace(/^\s+/, '');
  }
  if (rest.trim()) chunks.push(rest.trimEnd());
  return chunks;
}

// Garde les retours à la ligne et les espaces internes, nettoie seulement les bords.
function cleanText(value) {
  return String(value ?? '')
    .replace(/\\n/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/^\n+|\n+$/g, '')
    .trim();
}

function truncateText(value, max = 3000) {
  const text = String(value ?? '');
  if (text.length <= max) return text;

  const slice = text.slice(0, max - 1);
  const lastBreak = slice.lastIndexOf('\n');
  const body = lastBreak > max * 0.6 ? slice.slice(0, lastBreak) : slice;
  return `${body.trimEnd()}…`;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function replacePlaceholders(template, member) {
  return String(template ?? '')
    .replace(/{user}/g, `<@${member.id}>`)
    .replace(/{username}/g, member.user.username)
    .replace(/{server}/g, member.guild.name)
    .replace(/{membercount}/g, String(member.guild.memberCount));
}

function parseColor(input) {
  if (!input) return null;
  const value = String(input).trim().replace(/^#|^0x/i, '');
  if (!/^[0-9a-f]{6}$/i.test(value)) return null;
  return Number.parseInt(value, 16);
}

function chunk(list, size) {
  const output = [];
  for (let index = 0; index < list.length; index += size) {
    output.push(list.slice(index, index + size));
  }
  return output;
}

function randomId() {
  return Math.random().toString(36).slice(2, 8);
}

function pickWinners(participants, count) {
  const pool = [...new Set(participants)];
  const winners = [];
  while (winners.length < count && pool.length > 0) {
    const index = Math.floor(Math.random() * pool.length);
    winners.push(pool.splice(index, 1)[0]);
  }
  return winners;
}

function isStaff(member) {
  if (!member) return false;
  if (isOwner(member)) return true;
  return member.permissions.has('ManageMessages') || member.permissions.has('Administrator');
}

module.exports = {
  resolveTarget,
  resolveRole,
  resolveChannel,
  cut,
  splitText,
  cleanText,
  truncateText,
  escapeHtml,
  replacePlaceholders,
  parseColor,
  chunk,
  randomId,
  pickWinners,
  isStaff,
  stripId,
};