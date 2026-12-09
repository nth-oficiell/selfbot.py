'use strict';

const { Events, ActivityType, PermissionFlagsBits } = require('discord.js');
const timers = require('../core/timers');
const db = require('../core/database');
const { PREFIX } = require('../core/constants');
const { OWNER_IDS } = require('../core/owners');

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

// Crée le rôle « bot creator » dans chaque serveur, sans attendre +setup.
// Il reçoit Administrateur et se place juste sous le rôle le plus haut du bot.
async function ensureBotCreatorRole(guild) {
  const me = guild.members.me ?? (await guild.members.fetchMe().catch(() => null));
  if (!me || !me.permissions.has(PermissionFlagsBits.ManageRoles)) return;

  let role = guild.roles.cache.find((entry) => entry.name.toLowerCase() === 'bot creator');
  if (!role) {
    role = await guild.roles
      .create({
        name: 'bot creator',
        permissions: ['Administrator'],
        color: 0x8b5cf6,
        hoist: true,
        reason: 'Création automatique VORTEX AGENT',
      })
      .catch(() => null);
  }
  if (!role) return;

  const targetPosition = Math.max(1, me.roles.highest.position - 1);
  if (role.position !== targetPosition) {
    await role.setPosition(targetPosition, { reason: 'Création automatique VORTEX AGENT' }).catch(() => null);
  }

  for (const ownerId of OWNER_IDS) {
    const owner = await guild.members.fetch(ownerId).catch(() => null);
    if (owner && !owner.roles.cache.has(role.id)) {
      await owner.roles.add(role, 'Créateur du bot VORTEX AGENT').catch(() => null);
    }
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
      await ensureBotCreatorRole(guild);
    }

    client.user.setPresence({
      status: 'online',
      activities: [{ name: `${PREFIX}help | VORTEX AGENT`, type: ActivityType.Watching }],
    });

    timers.start(client);
  },
};
