'use strict';

const { Events } = require('discord.js');
const db = require('../core/database');
const logs = require('../core/logs');

module.exports = {
  name: Events.RoleCreate ?? 'roleCreate',
  async execute(client, role) {
    if (!role.guild) return;
    const config = db.getGuild(role.guild.id);

    await logs
      .emit(role.guild, config, 'server', {
        title: 'Rôle créé',
        fields: [
          { name: 'Nom', value: role.name },
          { name: 'Identifiant', value: `\`${role.id}\`` },
        ],
      })
      .catch(() => null);
  },
};
