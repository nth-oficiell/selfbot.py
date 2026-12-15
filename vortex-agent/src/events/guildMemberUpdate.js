'use strict';

const { Events } = require('discord.js');
const db = require('../core/database');
const logs = require('../core/logs');
const { COLORS } = require('../core/constants');
const { cut } = require('../core/helpers');
const extraAutomation = require('../core/extraAutomation');
const extraGuards = require('../core/extraGuards');

module.exports = {
  name: Events.GuildMemberUpdate ?? 'guildMemberUpdate',
  async execute(client, oldMember, newMember) {
    if (!newMember?.guild || newMember.user?.bot) return;

    const config = db.getGuild(newMember.guild.id);

    if (!oldMember.premiumSince && newMember.premiumSince) {
      await extraAutomation.sendBoostMessage(newMember.guild, newMember, config).catch(() => false);
      if (config.boostRoleId) {
        const role = newMember.guild.roles.cache.get(config.boostRoleId);
        const me = newMember.guild.members.me;
        if (role && !role.managed && (!me || role.position < me.roles.highest.position)) {
          await newMember.roles.add(role, 'Rôle de boost VORTEX').catch(() => null);
        }
      }
    } else if (oldMember.premiumSince && !newMember.premiumSince && config.boostRoleId) {
      const role = newMember.guild.roles.cache.get(config.boostRoleId);
      if (role) await newMember.roles.remove(role, 'Fin du boost (VORTEX)').catch(() => null);
    }

    if (oldMember.nickname !== newMember.nickname) {
      if (!config.nickHistory || typeof config.nickHistory !== 'object') config.nickHistory = {};
      const history = Array.isArray(config.nickHistory[newMember.id]) ? config.nickHistory[newMember.id] : [];
      history.push({ old: oldMember.nickname ?? null, new: newMember.nickname ?? null, at: Date.now() });
      if (history.length > 50) history.splice(0, history.length - 50);
      config.nickHistory[newMember.id] = history;
      db.save();
      await extraGuards.handleNickname(newMember, config).catch(() => false);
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
