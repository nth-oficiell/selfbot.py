'use strict';

// Suit les invitations utilisées. Discord ne dit pas quelle invitation a
// servi : on compare le nombre d'utilisations avant et après l'arrivée.
const cache = new Map();

function snapshot(invites) {
  const map = new Map();
  for (const invite of invites.values()) {
    map.set(invite.code, invite.uses ?? 0);
  }
  return map;
}

async function sync(guild) {
  const invites = await guild.invites.fetch().catch(() => null);
  if (!invites) return cache.get(guild.id) ?? null;

  const map = snapshot(invites);
  cache.set(guild.id, map);
  return map;
}

async function resolve(guild) {
  const previous = cache.get(guild.id) ?? new Map();
  const invites = await guild.invites.fetch().catch(() => null);
  if (!invites) return null;

  let used = null;
  for (const invite of invites.values()) {
    const before = previous.get(invite.code) ?? 0;
    if ((invite.uses ?? 0) > before) {
      used = invite;
      break;
    }
  }

  cache.set(guild.id, snapshot(invites));

  if (!used) return null;
  return {
    code: used.code,
    inviterId: used.inviterId ?? used.inviter?.id ?? null,
    uses: used.uses ?? 0,
    maxUses: used.maxUses ?? 0,
    channelId: used.channelId ?? used.channel?.id ?? null,
  };
}

function forget(guildId) {
  cache.delete(guildId);
}

module.exports = { sync, resolve, forget };
