'use strict';

const { Events } = require('discord.js');
const db = require('../core/database');
const logs = require('../core/logs');
const { COLORS } = require('../core/constants');

module.exports = {
  name: Events.RoleCreate ?? 'roleCreate',
  async execute(client, role) {
    if (!role?.guild) return;
    const config = db.getGuild(role.guild.id);

    await logs
      .emit(role.guild, config, 'roles', {
        title: 'Rôle créé',
        fields: [
          { name: 'Rôle', value: `<@&${role.id}>` },
          { name: 'Nom', value: role.name },
          { name: 'Couleur', value: role.hexColor },
          { name: 'Membres', value: String(role.members?.size ?? 0) },
        ],
        color: COLORS.success,
      })
      .catch(() => null);
  },
};
