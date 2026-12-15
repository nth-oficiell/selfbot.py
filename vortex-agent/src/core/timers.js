'use strict';

const db = require('./database');
const comp = require('./components');
const giveaways = require('./giveaways');
const reminders = require('./reminders');
const { COLORS } = require('./constants');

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
      if (item.paused) continue;
      if (!item.nextRun || item.nextRun > now) continue;

      const channel = await resolveChannel(client, guild.id, item.channelId);
      if (channel?.isSendable?.()) {
        await channel
          .send(comp.payload(comp.panel({ body: item.content, footer: `Message programmé - ${item.id}`, color: COLORS.base })))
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

// Anniversaires : un message par membre le jour J, une seule fois par an.
async function runBirthdays(client) {
  const now = new Date();
  const day = now.getUTCDate();
  const month = now.getUTCMonth() + 1;
  const year = now.getUTCFullYear();

  for (const guild of client.guilds.cache.values()) {
    const config = db.getGuild(guild.id);
    const settings = config.birthdays;
    if (!settings || !Array.isArray(settings.entries)) continue;

    // Rôle d’anniversaire : ajouté le jour J, retiré le lendemain.
    if (settings.roleId) {
      const role = guild.roles?.cache?.get?.(settings.roleId);
      const me = guild.members?.me;
      if (role && !role.managed && (!me || role.position < (me.roles?.highest?.position ?? 0))) {
        for (const entry of settings.entries) {
          const isToday = entry.day === day && entry.month === month;
          const member = guild.members.cache.get(entry.userId) ?? (await guild.members.fetch(entry.userId).catch(() => null));
          if (!member) continue;
          const hasRole = member.roles?.cache?.has?.(role.id);
          if (isToday && !hasRole) await member.roles.add(role, 'Anniversaire du jour (VORTEX)').catch(() => null);
          else if (!isToday && hasRole) await member.roles.remove(role, 'Fin de l’anniversaire (VORTEX)').catch(() => null);
        }
      }
    }

    if (!settings.enabled || !settings.channelId) continue;
    const todays = settings.entries.filter((entry) => entry.day === day && entry.month === month && entry.lastYear !== year);
    if (!todays.length) continue;
    const channel = await resolveChannel(client, guild.id, settings.channelId);
    if (!channel?.isSendable?.()) continue;
    for (const entry of todays) {
      await channel
        .send(comp.payload(comp.panel({
          title: 'Anniversaire',
          body: `Joyeux anniversaire <@${entry.userId}> !`,
          footer: 'VORTEX AGENT - Anniversaires',
          color: COLORS.base,
          humor: false,
        }), { mentions: { users: [entry.userId] } }))
        .catch(() => null);
      entry.lastYear = year;
    }
    db.save();
  }
}

// Rôles temporaires arrivés à échéance : retrait automatique du rôle.
async function runTempRoles(client) {
  const now = Date.now();
  for (const guild of client.guilds.cache.values()) {
    const config = db.getGuild(guild.id);
    if (!Array.isArray(config.tempRoles) || !config.tempRoles.length) continue;
    let changed = false;
    for (const entry of [...config.tempRoles]) {
      if (!entry || Number(entry.expiresAt) > now) continue;
      const member = guild.members.cache.get(entry.userId) ?? (await guild.members.fetch(entry.userId).catch(() => null));
      if (member && entry.roleId) await member.roles.remove(entry.roleId, 'Fin du rôle temporaire VORTEX').catch(() => null);
      config.tempRoles = config.tempRoles.filter((item) => item.id !== entry.id);
      changed = true;
    }
    if (changed) db.save();
  }
}

// Accès temporaires à un salon arrivés à échéance : retrait de la permission.
async function runTempAccess(client) {
  const now = Date.now();
  for (const guild of client.guilds.cache.values()) {
    const config = db.getGuild(guild.id);
    if (!Array.isArray(config.tempAccess) || !config.tempAccess.length) continue;
    let changed = false;
    for (const entry of [...config.tempAccess]) {
      if (!entry || Number(entry.expiresAt) > now) continue;
      const channel = await resolveChannel(client, guild.id, entry.channelId);
      await channel?.permissionOverwrites?.edit?.(entry.targetId, { [entry.permission]: null }, { reason: 'Fin de l’accès temporaire VORTEX' }).catch(() => null);
      config.tempAccess = config.tempAccess.filter((item) => item.id !== entry.id);
      changed = true;
    }
    if (changed) db.save();
  }
}

// Messages récurrents : diffusion puis calcul de la prochaine échéance.
async function runRecurring(client) {
  const now = Date.now();
  for (const guild of client.guilds.cache.values()) {
    const config = db.getGuild(guild.id);
    if (!Array.isArray(config.recurring) || !config.recurring.length) continue;
    let changed = false;
    for (const item of [...config.recurring]) {
      if (!item || Number(item.nextRun) > now) continue;
      const channel = await resolveChannel(client, guild.id, item.channelId);
      if (channel?.isSendable?.()) {
        await channel
          .send(comp.payload(comp.panel({ body: item.content, footer: `Message récurrent · ${item.id}`, color: COLORS.base, humor: false })))
          .catch(() => null);
      }
      const interval = Math.max(60_000, Number(item.intervalMs) || 3_600_000);
      item.nextRun = now + interval;
      changed = true;
    }
    if (changed) db.save();
  }
}

// Comptes à rebours vocaux : le nom du salon affiche le temps restant.
async function runCountdowns(client) {
  const now = Date.now();
  for (const guild of client.guilds.cache.values()) {
    const config = db.getGuild(guild.id);
    if (!Array.isArray(config.countdowns) || !config.countdowns.length) continue;
    let changed = false;
    for (const entry of config.countdowns) {
      if (!entry || !entry.channelId || !entry.targetAt) continue;
      if (entry.lastUpdate && now - entry.lastUpdate < 6 * 60 * 1000) continue;
      const channel = await resolveChannel(client, guild.id, entry.channelId);
      if (!channel || typeof channel.setName !== 'function') continue;
      const remaining = Number(entry.targetAt) - now;
      const label = String(entry.label || 'Compte à rebours').slice(0, 60);
      let value;
      if (remaining <= 0) {
        value = `${label} · terminé`;
      } else {
        const days = Math.floor(remaining / 86_400_000);
        const hours = Math.floor((remaining % 86_400_000) / 3_600_000);
        const minutes = Math.floor((remaining % 3_600_000) / 60_000);
        if (days > 0) value = `${label} · ${days}j ${hours}h`;
        else if (hours > 0) value = `${label} · ${hours}h ${minutes}m`;
        else value = `${label} · ${minutes}m`;
      }
      value = value.slice(0, 100);
      if (channel.name !== value) await channel.setName(value, 'Compte à rebours VORTEX').catch(() => null);
      entry.lastName = value;
      entry.lastUpdate = now;
      changed = true;
    }
    if (changed) db.save();
  }
}

// Compteurs de statistiques : met à jour des salons vocaux avec les chiffres du serveur.
async function runStatsCounters(client) {
  const now = Date.now();
  const labels = { membres: 'Membres', humains: 'Humains', bots: 'Bots', boosts: 'Boosts', roles: 'Rôles', salons: 'Salons', emojis: 'Émojis' };
  for (const guild of client.guilds.cache.values()) {
    const config = db.getGuild(guild.id);
    if (!Array.isArray(config.statsCounters) || !config.statsCounters.length) continue;
    let changed = false;
    const members = [...(guild.members?.cache?.values?.() ?? [])];
    for (const entry of config.statsCounters) {
      if (!entry || !entry.channelId) continue;
      if (entry.lastUpdate && now - entry.lastUpdate < 6 * 60 * 1000) continue;
      const channel = await resolveChannel(client, guild.id, entry.channelId);
      if (!channel || typeof channel.setName !== 'function') continue;
      let value = 0;
      if (entry.type === 'membres') value = guild.memberCount ?? members.length;
      else if (entry.type === 'humains') value = members.filter((member) => !member.user?.bot).length;
      else if (entry.type === 'bots') value = members.filter((member) => member.user?.bot).length;
      else if (entry.type === 'boosts') value = guild.premiumSubscriptionCount ?? 0;
      else if (entry.type === 'roles') value = guild.roles?.cache?.size ?? 0;
      else if (entry.type === 'salons') value = guild.channels?.cache?.size ?? 0;
      else if (entry.type === 'emojis') value = guild.emojis?.cache?.size ?? 0;
      else continue;
      const name = `${labels[entry.type] ?? entry.type} : ${value}`;
      if (channel.name !== name) await channel.setName(name, 'Compteur de statistiques VORTEX').catch(() => null);
      entry.lastName = name;
      entry.lastUpdate = now;
      changed = true;
    }
    if (changed) db.save();
  }
}

// Archivage automatique des fils inactifs.
async function runAutoThreadArchive(client) {
  const now = Date.now();
  for (const guild of client.guilds.cache.values()) {
    const config = db.getGuild(guild.id);
    const settings = config.autoThreadArchive;
    if (!settings?.enabled) continue;
    const days = Math.max(1, Number(settings.days) || 7);
    const cutoff = now - days * 86_400_000;
    const result = await guild.channels?.fetchActiveThreads?.().catch(() => null);
    const threads = result?.threads ?? null;
    if (!threads?.values) continue;
    for (const thread of threads.values()) {
      if (thread.archived || typeof thread.setArchived !== 'function') continue;
      const stamp = thread.archiveTimestamp ?? thread.createdTimestamp ?? thread.createdAt?.getTime?.() ?? 0;
      if (stamp && stamp < cutoff) await thread.setArchived(true, 'Archivage automatique VORTEX').catch(() => null);
    }
  }
}

// Fermeture automatique des tickets inactifs, avec avertissement préalable.
async function runTicketAutoClose(client) {
  const tickets = require('./tickets');
  const now = Date.now();
  for (const guild of client.guilds.cache.values()) {
    const config = db.getGuild(guild.id);
    const settings = config.tickets?.autoClose;
    if (!settings?.enabled) continue;
    const closeMs = Math.max(1, Number(settings.hours) || 24) * 3_600_000;
    const warnMs = Math.max(0, Number(settings.warnHours) || 0) * 3_600_000;
    for (const [channelId, ticket] of [...Object.entries(config.tickets.open ?? {})]) {
      if (!ticket) continue;
      const last = config.tickets.lastActivity?.[channelId] ?? ticket.createdAt ?? now;
      const inactive = now - last;
      if (inactive < closeMs) {
        if (warnMs > 0 && inactive >= warnMs && !ticket.autoWarned) {
          const channel = await resolveChannel(client, guild.id, channelId);
          if (channel?.isSendable?.()) {
            await channel
              .send(
                comp.payload(
                  comp.panel({
                    title: 'Ticket bientôt fermé',
                    body: `Ce ticket est inactif depuis un moment. Sans réponse, il sera fermé automatiquement dans moins de ${Math.max(1, Math.ceil((closeMs - inactive) / 3_600_000))} heure(s).`,
                    footer: 'VORTEX AGENT - Tickets',
                    color: COLORS.base,
                    humor: false,
                  }),
                ),
              )
              .catch(() => null);
          }
          ticket.autoWarned = true;
          db.save();
        }
        continue;
      }
      const channel = await resolveChannel(client, guild.id, channelId);
      if (!channel?.guild || !channel.client) continue;
      await tickets.closeTicket({ channel, ticket, config, closedBy: null, reason: 'Inactivité prolongée' }).catch(() => null);
    }
  }
}

async function tick(client) {
  try {
    await runSchedules(client);
  } catch (error) {
    console.error('[MINUTEUR] Erreur planification :', error.message);
  }

  const tasks = [
    ['rôles temporaires', runTempRoles],
    ['accès temporaires', runTempAccess],
    ['messages récurrents', runRecurring],
    ['comptes à rebours', runCountdowns],
    ['compteurs de statistiques', runStatsCounters],
    ['archivage des fils', runAutoThreadArchive],
    ['fermeture des tickets', runTicketAutoClose],
  ];
  for (const [label, task] of tasks) {
    try {
      await task(client);
    } catch (error) {
      console.error(`[MINUTEUR] Erreur ${label} :`, error.message);
    }
  }

  try {
    await runTempbans(client);
  } catch (error) {
    console.error('[MINUTEUR] Erreur bannissements temporaires :', error.message);
  }

  try {
    await runBirthdays(client);
  } catch (error) {
    console.error('[MINUTEUR] Erreur anniversaires :', error.message);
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