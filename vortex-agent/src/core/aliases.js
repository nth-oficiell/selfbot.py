'use strict';

// Raccourcis : +h = +help, +p = +ping, etc.
const MAP = {
  h: 'help',
  p: 'ping',
  b: 'ban',
  ub: 'unban',
  k: 'kick',
  m: 'mute',
  w: 'warn',
  uw: 'unwarn',
  c: 'clear',
  t: 'ticket',
  ts: 'ticketstats',
  cfg: 'config',
  av: 'avatar',
  si: 'serverinfo',
  ui: 'userinfo',
  bi: 'botinfo',
  ls: 'logs',
  ai: 'chatgpt',
  ia: 'chatgpt',
  lia: 'chatgpt',
  q: 'queue',
  sk: 'skip',
  vol: 'volume',
  lp: 'play',
  r: 'reminder',
  gw: 'gwend',
  tr: 'transcript',
};

function resolve(name) {
  return MAP[String(name || '').toLowerCase()] ?? null;
}

module.exports = {
  MAP,
  resolve,
};
