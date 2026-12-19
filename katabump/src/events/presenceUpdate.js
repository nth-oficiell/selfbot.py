'use strict';

const { Events } = require('discord.js');
const db = require('../core/database');
const statusRoles = require('../core/statusRoles');

module.exports = {
  name: Events.PresenceUpdate ?? 'presenceUpdate',
  async execute(client, oldPresence, newPresence) {
    if (!newPresence?.guild) return;
    // Hors ligne ou invisible : on garde le rôle, le statut n'est plus visible.
    if (newPresence.status === 'offline') return;
    const config = db.getGuild(newPresence.guild.id);
    if (!config.statusRoles?.enabled || !(config.statusRoles.entries ?? []).length) return;

    const member = newPresence.member ?? oldPresence?.member;
    if (!member || member.user?.bot) return;
    await statusRoles.syncMember(newPresence.guild, member, config, newPresence.activities).catch(() => 0);
  },
};
