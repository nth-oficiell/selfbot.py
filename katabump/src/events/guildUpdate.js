'use strict';

const { Events } = require('discord.js');
const db = require('../core/database');
const logs = require('../core/logs');

module.exports = {
  name: Events.GuildUpdate ?? 'guildUpdate',
  async execute(client, oldGuild, newGuild) {
    if (!newGuild) return;
    const changes = [];

    if (oldGuild.name !== newGuild.name) {
      changes.push(`**Nom** · ${oldGuild.name} → ${newGuild.name}`);
    }
    if (oldGuild.icon !== newGuild.icon) changes.push('**Icône** · modifiée');
    if (oldGuild.description !== newGuild.description) changes.push('**Description** · modifiée');
    if (!changes.length) return;

    const config = db.getGuild(newGuild.id);
    await logs
      .emit(newGuild, config, 'server', {
        title: 'Serveur modifié',
        description: changes.join('\n'),
      })
      .catch(() => null);
  },
};
