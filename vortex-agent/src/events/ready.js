'use strict';

const { Events, ActivityType } = require('discord.js');
const timers = require('../core/timers');
const db = require('../core/database');
const { PREFIX } = require('../core/constants');

// Configuration demandée : un membre qui met cette invitation dans son
// statut personnalisé reçoit le rôle indiqué. Le drapeau évite de recréer
// l'entrée si elle est retirée plus tard avec +statusrole remove.
const VANITY_STATUS = {
  roleId: '1579184406403227769',
  text: '.gg/rKXyCzt9zQ',
  code: 'rKXyCzt9zQ',
};

function ensureVanityStatusRole(guild) {
  const config = db.getGuild(guild.id);
  if (config.statusRoles.vanityBootstrapped) return;
  if (!guild.roles.cache.has(VANITY_STATUS.roleId)) return;

  config.statusRoles.vanityBootstrapped = true;
  config.statusRoles.enabled = true;
  if (!config.vanity.code) config.vanity.code = VANITY_STATUS.code;

  if (!config.statusRoles.entries.some((entry) => entry.roleId === VANITY_STATUS.roleId)) {
    config.statusRoles.counter += 1;
    config.statusRoles.entries.push({
      id: config.statusRoles.counter,
      roleId: VANITY_STATUS.roleId,
      text: VANITY_STATUS.text,
    });
  }

  db.save();
  console.log(`[VORTEX] Rôle de statut configuré sur ${guild.name} : ${VANITY_STATUS.text} -> ${VANITY_STATUS.roleId}`);
}

module.exports = {
  name: Events.ClientReady ?? 'ready',
  once: true,
  async execute(client) {
    console.log(`[VORTEX] Connecté en tant que ${client.user.tag} - ${client.guilds.cache.size} serveur(s)`);

    for (const guild of client.guilds.cache.values()) {
      db.getGuild(guild.id);
      ensureVanityStatusRole(guild);
    }

    client.user.setPresence({
      status: 'online',
      activities: [{ name: `${PREFIX}help | VORTEX AGENT`, type: ActivityType.Watching }],
    });

    timers.start(client);
  },
};
