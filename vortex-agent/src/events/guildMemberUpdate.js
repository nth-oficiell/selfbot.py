'use strict';

const { Events } = require('discord.js');
const db = require('../core/database');
const logs = require('../core/logs');
const { COLORS } = require('../core/constants');
const { cut } = require('../core/helpers');
const extraAutomation = require('../core/extraAutomation');

module.exports = {
  name: Events.GuildMemberUpdate ?? 'guildMemberUpdate',
  async execute(client, oldMember, newMember) {
    if (!newMember?.guild || newMember.user?.bot) return;

    const config = db.getGuild(newMember.guild.id);

    if (!oldMember.premiumSince && newMember.premiumSince) {
      await extraAutomation.sendBoostMessage(newMember.guild, newMember, config).catch(() => false);
    }

    if (oldMember.nickname !== newMember.nickname) {
      await logs
        .emit(newMember.guild, config, 'nicknames', {
          title: 'Pseudonyme modifié',
          fields: [
            { name: 'Membre', value: `<@${newMember.id}> (${newMember.user.tag})` },
            { name: 'Avant', value: cut(oldMember.nickname ?? newMember.user.username, 100) },
            { name: 'Après', value: cut(newMember.nickname ?? newMember.user.username, 100) },
          ],
          color: COLORS.primary,
        })
        .catch(() => null);
    }

    const added = newMember.roles.cache.filter((role) => !oldMember.roles.cache.has(role.id));
    const removed = oldMember.roles.cache.filter((role) => !newMember.roles.cache.has(role.id));

    if (added.size || removed.size) {
      const fields = [{ name: 'Membre', value: `<@${newMember.id}> (${newMember.user.tag})` }];
      if (added.size) fields.push({ name: 'Rôles ajoutés', value: [...added.values()].map((role) => `<@&${role.id}>`).join(' · ') });
      if (removed.size) fields.push({ name: 'Rôles retirés', value: [...removed.values()].map((role) => `<@&${role.id}>`).join(' · ') });

      await logs
        .emit(newMember.guild, config, 'roles', {
          title: 'Rôles d’un membre modifiés',
          fields,
          color: COLORS.primary,
        })
        .catch(() => null);
    }
  },
};
