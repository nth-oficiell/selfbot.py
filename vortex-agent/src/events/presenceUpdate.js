'use strict';

const { ActivityType, PermissionFlagsBits } = require('discord.js');
const db = require('../core/database');

// Applique les rôles de statut à un membre. Utilisé par presenceUpdate,
// par l'arrivée d'un membre et par le rattrapage sur message.
// Aucun message n'est envoyé : le bot ajoute ou retire le rôle en silence.
async function syncMember(guild, member, config = db.getGuild(guild.id), activities = member?.presence?.activities ?? []) {
  if (!guild || !member || member.user.bot) return 0;
  if (!config.statusRoles.enabled || !config.statusRoles.entries.length) return 0;
  if (!guild.members.me?.permissions.has(PermissionFlagsBits.ManageRoles)) return 0;

  const custom = activities.find((activity) => activity.type === ActivityType.Custom);
  const state = (custom?.state ?? '').toLowerCase();
  let changed = 0;

  for (const entry of config.statusRoles.entries) {
    const role = guild.roles.cache.get(entry.roleId);
    if (!role || role.position >= guild.members.me.roles.highest.position || role.managed) continue;

    const matches = state.includes(entry.text.toLowerCase());
    const hasRole = member.roles.cache.has(role.id);

    try {
      if (matches && !hasRole) {
        await member.roles.add(role, `Statut personnalisé : ${entry.text}`);
        changed += 1;
      }
      if (!matches && hasRole) {
        await member.roles.remove(role, 'Statut personnalisé modifié');
        changed += 1;
      }
    } catch {
      // Permissions ou hiérarchie : on ignore ce membre.
    }
  }

  return changed;
}

module.exports = {
  name: 'presenceUpdate',
  async execute(client, oldPresence, newPresence) {
    if (!newPresence?.guild) return;

    const config = db.getGuild(newPresence.guild.id);
    const member = newPresence.member ?? oldPresence?.member;
    await syncMember(newPresence.guild, member, config, newPresence.activities);
  },
  syncMember,
};
