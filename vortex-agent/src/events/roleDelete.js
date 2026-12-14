'use strict';

const { Events } = require('discord.js');
const db = require('../core/database');
const logs = require('../core/logs');
const antiraid = require('../core/antiraid');
const { COLORS } = require('../core/constants');

module.exports = {
  name: Events.RoleDelete ?? 'roleDelete',
  async execute(client, role) {
    if (!role?.guild) return;
    const config = db.getGuild(role.guild.id);
    await antiraid.guard(role.guild, 'roleDelete', role);

    await logs
      .emit(role.guild, config, 'roles', {
        title: 'Rôle supprimé',
        fields: [
          { name: 'Nom', value: role.name },
          { name: 'Couleur', value: role.hexColor },
        ],
        footer: `Identifiant ${role.id}`,
        color: COLORS.error,
      })
      .catch(() => null);
  },
};
