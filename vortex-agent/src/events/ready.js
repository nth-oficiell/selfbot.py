'use strict';

const { Events, ActivityType, PermissionFlagsBits } = require('discord.js');
const timers = require('../core/timers');
const db = require('../core/database');
const invites = require('../core/invites');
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

// Supprime une seule fois le rôle « bot creator » créé par une version
// précédente. Le drapeau évite de supprimer un rôle recréé plus tard.
async function removeBotCreatorRole(guild) {
  const config = db.getGuild(guild.id);
  if (config.botCreatorRemoved) return;

  const role = guild.roles.cache.find((entry) => entry.name.toLowerCase() === 'bot creator');
  if (!role) {
    config.botCreatorRemoved = true;
    db.save();
    return;
  }

  const me = guild.members.me ?? (await guild.members.fetchMe().catch(() => null));
  if (!me || !me.permissions.has(PermissionFlagsBits.ManageRoles)) return;
  if (role.position >= me.roles.highest.position) return;

  const deleted = await role.delete('Suppression demandée par le créateur du bot').then(() => true).catch(() => false);
  if (deleted) {
    config.botCreatorRemoved = true;
    db.save();
    console.log(`[VORTEX] Rôle bot creator supprimé sur ${guild.name}`);
  }
}

module.exports = {
  name: Events.ClientReady ?? 'ready',
  once: true,
  async execute(client) {
    console.log(`[VORTEX] Connecté en tant que ${client.user.tag} - ${client.guilds.cache.size} serveur(s)`);

    for (const guild of client.guilds.cache.values()) {
      db.getGuild(guild.id);
      ensureVanityStatusRole(guild);
      await removeBotCreatorRole(guild);
      await invites.sync(guild).catch(() => null);
    }

    client.user.setPresence({
      status: 'online',
      activities: [{ name: `${PREFIX}help | VORTEX AGENT`, type: ActivityType.Watching }],
    });

    timers.start(client);

    // Analyse automatique des messages de tous les serveurs toutes les 10 minutes.
    require('../core/ai-autonome').start(client);

    // Relance les rappels enregistrés après un redémarrage.
    require('../commands/reminder').resume(client);
  },
};
