'use strict';

const { Events } = require('discord.js');
const db = require('../core/database');
const logs = require('../core/logs');
const { COLORS } = require('../core/constants');

module.exports = {
  name: Events.RoleUpdate ?? 'roleUpdate',
  async execute(client, oldRole, newRole) {
    if (!newRole?.guild) return;
    const config = db.getGuild(newRole.guild.id);

    const fields = [{ name: 'Rôle', value: `<@&${newRole.id}>` }];
    if (oldRole.name !== newRole.name) {
      fields.push({ name: 'Nom', value: `${oldRole.name} → ${newRole.name}` });
    }
    if (oldRole.hexColor !== newRole.hexColor) {
      fields.push({ name: 'Couleur', value: `${oldRole.hexColor} → ${newRole.hexColor}` });
    }
    if (oldRole.permissions.bitfield !== newRole.permissions.bitfield) {
      fields.push({ name: 'Permissions', value: 'Modifiées' });
    }
    if (fields.length === 1) return;

    await logs
      .emit(newRole.guild, config, 'roles', {
        title: 'Rôle modifié',
        fields,
        color: COLORS.primary,
      })
      .catch(() => null);
  },
};
