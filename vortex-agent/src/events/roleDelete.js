'use strict';

const { Events } = require('discord.js');
const db = require('../core/database');
const logs = require('../core/logs');

module.exports = {
  name: Events.RoleDelete ?? 'roleDelete',
  async execute(client, role) {
    if (!role.guild) return;
    const config = db.getGuild(role.guild.id);

    await logs
      .emit(role.guild, config, 'server', {
        title: 'Rôle supprimé',
        fields: [
          { name: 'Nom', value: role.name },
          { name: 'Identifiant', value: `\`${role.id}\`` },
        ],
      })
      .catch(() => null);
  },
};
