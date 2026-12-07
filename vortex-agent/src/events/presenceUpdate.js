'use strict';

const { ActivityType, PermissionFlagsBits } = require('discord.js');
const db = require('../core/database');

module.exports = {
  name: 'presenceUpdate',
  async execute(client, oldPresence, newPresence) {
    if (!newPresence?.guild) return;

    const config = db.getGuild(newPresence.guild.id);
    if (!config.statusRoles.enabled || !config.statusRoles.entries.length) return;

    const member = newPresence.member ?? oldPresence?.member;
    if (!member || member.user.bot) return;
    if (!newPresence.guild.members.me.permissions.has(PermissionFlagsBits.ManageRoles)) return;

    const custom = newPresence.activities.find((activity) => activity.type === ActivityType.Custom);
    const state = (custom?.state ?? '').toLowerCase();

    for (const entry of config.statusRoles.entries) {
      const role = newPresence.guild.roles.cache.get(entry.roleId);
      if (!role || role.position >= newPresence.guild.members.me.roles.highest.position || role.managed) continue;

      const matches = state.includes(entry.text.toLowerCase());
      const hasRole = member.roles.cache.has(role.id);

      try {
        if (matches && !hasRole) await member.roles.add(role, `Statut personnalisé : ${entry.text}`);
        if (!matches && hasRole) await member.roles.remove(role, 'Statut personnalisé modifié');
      } catch {
        // Permissions ou hiérarchie : on ignore ce membre.
      }
    }
  },
};