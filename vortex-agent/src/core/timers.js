'use strict';

const db = require('./database');
const comp = require('./components');
const giveaways = require('./giveaways');
const reminders = require('./reminders');

let interval = null;

async function resolveChannel(client, guildId, channelId) {
  const guild = client.guilds.cache.get(guildId) ?? (await client.guilds.fetch(guildId).catch(() => null));
  if (!guild) return null;
  return guild.channels.cache.get(channelId) ?? (await guild.channels.fetch(channelId).catch(() => null));
}

async function runSchedules(client) {
  const now = Date.now();

  for (const guild of client.guilds.cache.values()) {
    const config = db.getGuild(guild.id);
    if (!config.schedules.length) continue;

    let changed = false;

    for (const item of [...config.schedules]) {
      if (!item.nextRun || item.nextRun > now) continue;

      const channel = await resolveChannel(client, guild.id, item.channelId);
      if (channel?.isSendable?.()) {
        await channel
          .send(comp.payload(comp.panel({ body: item.content, footer: `Message programmé - ${item.id}`, color: 0x8b5cf6 })))
          .catch(() => null);
      }

      if (item.mode === 'daily' && item.time) {
        item.nextRun = require('./duration').nextDailyRun(item.time);
      } else {
        config.schedules = config.schedules.filter((entry) => entry.id !== item.id);
      }

      changed = true;
    }

    if (changed) db.save();
  }
}

// Bannissements temporaires arrivés à échéance : débannissement automatique.
async function runTempbans(client) {
  const now = Date.now();

  for (const guild of client.guilds.cache.values()) {
    const config = db.getGuild(guild.id);
    if (!Array.isArray(config.tempbans) || !config.tempbans.length) continue;

    let changed = false;
    for (const item of [...config.tempbans]) {
      if (!item || Number(item.unbanAt) > now) continue;
      await guild.members.unban(item.userId, 'Fin du bannissement temporaire').catch(() => null);
      config.tempbans = config.tempbans.filter((entry) => entry !== item);
      changed = true;
    }
    if (changed) db.save();
  }
}

async function tick(client) {
  try {
    await runSchedules(client);
  } catch (error) {
    console.error('[MINUTEUR] Erreur planification :', error.message);
  }

  try {
    await runTempbans(client);
  } catch (error) {
    console.error('[MINUTEUR] Erreur bannissements temporaires :', error.message);
  }

  try {
    await reminders.run(client);
  } catch (error) {
    console.error('[MINUTEUR] Erreur rappels :', error.message);
  }
}

function start(client) {
  stop();
  interval = setInterval(() => tick(client), 30_000);
  interval.unref?.();
  tick(client).catch(() => null);
  giveaways.armAll(client);
}

function stop() {
  if (interval) clearInterval(interval);
  interval = null;
}

module.exports = { start, stop, tick };