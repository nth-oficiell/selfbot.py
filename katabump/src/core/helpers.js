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

async function resolveMember(guild, message, args) {
  const { id, consumed } = resolveTarget(message, args);
  if (!id) return { member: null, consumed: 0, reason: args.join(' ').trim() };
  const member = guild.members.cache.get(id) ?? (await guild.members.fetch(id).catch(() => null));
  return { member, consumed, reason: args.slice(consumed).join(' ').trim() };
}

function resolveChannel(message, token) {
  if (!token) return null;
  if (String(token).toLowerCase() === 'ici') return message.channel;

  const id = stripId(token);
  const mentioned = message.mentions.channels?.first?.() ?? null;
  if (mentioned) return mentioned;
  return message.guild.channels.cache.get(id) ?? null;
}

function cut(value, max = 100) {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim();
  if (!text) return 'Aucun';
  return text.length > max ? `${text.slice(0, Math.max(0, max - 1))}…` : text;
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

function timestamp(milliseconds, style = 'R') {
  const seconds = Math.floor(Number(milliseconds) / 1000);
  if (!Number.isFinite(seconds)) return '—';
  return `<t:${seconds}:${style}>`;
}

const DURATION_UNITS = {
  s: 1000,
  m: 60 * 1000,
  h: 60 * 60 * 1000,
  d: 24 * 60 * 60 * 1000,
  w: 7 * 24 * 60 * 60 * 1000,
};

// « 10m », « 2h30m », « 1j » (j = jour) → millisecondes. Renvoie null si invalide.
function parseDuration(input) {
  const text = String(input ?? '').trim().toLowerCase().replace(/j/g, 'd');
  if (!text) return null;

  const unit = text.endsWith('s') || text.endsWith('m') || text.endsWith('h') || text.endsWith('d') || text.endsWith('w')
    ? text
    : `${text}m`;

  const matches = unit.match(/(\d+)\s*([smhdw])/g);
  if (!matches || matches.join('') !== unit.replace(/\s+/g, '').replace(/(\d+)([j])/g, '$1d')) {
    if (!/^(\d+\s*[smhdw])+$/.test(unit)) return null;
  }

  let total = 0;
  for (const match of unit.matchAll(/(\d+)\s*([smhdw])/g)) {
    total += Number(match[1]) * DURATION_UNITS[match[2]];
  }
  return total > 0 ? total : null;
}

function formatDuration(milliseconds) {
  let rest = Math.max(0, Math.round(Number(milliseconds) || 0));
  const days = Math.floor(rest / 86400000);
  rest %= 86400000;
  const hours = Math.floor(rest / 3600000);
  rest %= 3600000;
  const minutes = Math.floor(rest / 60000);
  const seconds = Math.floor((rest % 60000) / 1000);

  const parts = [];
  if (days) parts.push(`${days} j`);
  if (hours) parts.push(`${hours} h`);
  if (minutes) parts.push(`${minutes} min`);
  if (seconds && !days && !hours) parts.push(`${seconds} s`);
  return parts.length ? parts.join(' ') : '0 s';
}

function canManageTickets(member, permissions = null) {
  if (!member) return false;
  if (isOwner(member)) return true;
  const perms = permissions ?? member.permissions;
  return Boolean(perms?.has?.('ManageChannels') || perms?.has?.('Administrator'));
}

function canConfigure(member, permissions = null) {
  if (!member) return false;
  if (isOwner(member)) return true;
  const perms = permissions ?? member.permissions;
  return Boolean(perms?.has?.('ManageGuild') || perms?.has?.('Administrator'));
}

// Studio des tickets : Gérer les salons (staff tickets) ou Gérer le serveur (config).
function canManageStudio(member, permissions = null) {
  return canManageTickets(member, permissions) || canConfigure(member, permissions);
}

module.exports = {
  stripId,
  resolveTarget,
  resolveMember,
  resolveChannel,
  cut,
  escapeHtml,
  replacePlaceholders,
  timestamp,
  parseDuration,
  formatDuration,
  canManageTickets,
  canConfigure,
  canManageStudio,
};
