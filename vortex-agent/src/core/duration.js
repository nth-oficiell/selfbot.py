'use strict';

const UNIT_MS = {
  s: 1000,
  sec: 1000,
  seconde: 1000,
  secondes: 1000,
  m: 60000,
  min: 60000,
  minute: 60000,
  minutes: 60000,
  h: 3600000,
  heure: 3600000,
  heures: 3600000,
  j: 86400000,
  jour: 86400000,
  jours: 86400000,
  d: 86400000,
  w: 604800000,
  sem: 604800000,
  semaine: 604800000,
  semaines: 604800000,
};

const DURATION_PATTERN = /(\d+)\s*(semaines?|sem|jours?|jour|j|heures?|heure|h|minutes?|minute|min|m|secondes?|seconde|sec|s|w|d)(?![a-z\u00e0-\u00ff])/gi;

function parseDuration(input) {
  if (input === undefined || input === null) return null;
  const value = String(input).trim();
  if (!value) return null;

  let total = 0;
  let matched = false;

  for (const match of value.matchAll(DURATION_PATTERN)) {
    const amount = Number(match[1]);
    const unit = match[2].toLowerCase();
    if (!Number.isFinite(amount) || !UNIT_MS[unit]) continue;
    total += amount * UNIT_MS[unit];
    matched = true;
  }

  if (!matched || total <= 0) return null;
  return total;
}

function formatDuration(milliseconds) {
  const total = Math.max(0, Math.floor(Number(milliseconds) || 0));
  if (total === 0) return '0s';

  const units = [
    ['j', 86400000],
    ['h', 3600000],
    ['min', 60000],
    ['s', 1000],
  ];

  const parts = [];
  let remaining = total;
  for (const [label, size] of units) {
    const amount = Math.floor(remaining / size);
    if (amount > 0) {
      parts.push(`${amount}${label}`);
      remaining -= amount * size;
    }
  }

  return parts.slice(0, 3).join(' ');
}

function formatTimestamp(milliseconds, style = 'f') {
  return `<t:${Math.floor(Number(milliseconds) / 1000)}:${style}>`;
}

function parseTimeOfDay(input) {
  if (!input) return null;
  const match = String(input).trim().match(/^(\d{1,2})[:hH](\d{2})$/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return { hours, minutes };
}

function nextDailyRun({ hours, minutes }, from = Date.now()) {
  const next = new Date(from);
  next.setHours(hours, minutes, 0, 0);
  if (next.getTime() <= from) next.setDate(next.getDate() + 1);
  return next.getTime();
}

module.exports = {
  parseDuration,
  formatDuration,
  formatTimestamp,
  parseTimeOfDay,
  nextDailyRun,
};