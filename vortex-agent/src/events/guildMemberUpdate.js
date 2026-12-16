'use strict';

const { Events } = require('discord.js');
const db = require('../core/database');
const logs = require('../core/logs');

module.exports = {
  name: Events.GuildMemberUpdate ?? 'guildMemberUpdate',
  async execute(client, oldMember, newMember) {
    if (!newMember?.guild || newMember.user?.bot) return;
    if (oldMember.nickname === newMember.nickname && oldMember.roles.cache.size === newMember.roles.cache.size) {
      const sameRoles =
        oldMember.roles.cache.every((role) => newMember.roles.cache.has(role.id));
      if (sameRoles) return;
    }

    const changes = [];
    const added = newMember.roles.cache.filter((role) => !oldMember.roles.cache.has(role.id));
    const removed = oldMember.roles.cache.filter((role) => !newMember.roles.cache.has(role.id));

    if (added.size) changes.push(`**Rôles ajoutés** · ${added.map((role) => `<@&${role.id}>`).join(' ')}`);
    if (removed.size) changes.push(`**Rôles retirés** · ${removed.map((role) => `<@&${role.id}>`).join(' ')}`);
    if (oldMember.nickname !== newMember.nickname) {
      changes.push(`**Pseudo** · ${oldMember.nickname ?? oldMember.user.username} → ${newMember.nickname ?? newMember.user.username}`);
    }
    if (!changes.length) return;

    const config = db.getGuild(newMember.guild.id);
    await logs
      .emit(newMember.guild, config, 'members', {
        title: 'Membre modifié',
        description: changes.join('\n'),
        fields: [{ name: 'Membre', value: `<@${newMember.id}> (${newMember.user.tag})` }],
      })
      .catch(() => null);
  },
};
