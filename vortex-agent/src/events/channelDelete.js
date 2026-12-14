'use strict';

const { Events } = require('discord.js');
const db = require('../core/database');
const logs = require('../core/logs');
const antiraid = require('../core/antiraid');
const { COLORS } = require('../core/constants');

module.exports = {
  name: Events.ChannelDelete ?? 'channelDelete',
  async execute(client, channel) {
    if (!channel?.guild) return;
    const config = db.getGuild(channel.guild.id);

    await antiraid.guard(channel.guild, 'channelDelete', channel);

    // Un journal supprimé ne peut plus recevoir d'événement.
    for (const [type, id] of Object.entries(config.logs.channels ?? {})) {
      if (id === channel.id) {
        delete config.logs.channels[type];
        db.save();
      }
    }

    await logs
      .emit(channel.guild, config, 'channels', {
        title: 'Salon supprimé',
        fields: [
          { name: 'Nom', value: channel.name },
          { name: 'Type', value: String(channel.type) },
          { name: 'Parent', value: channel.parent ? `${channel.parent.name}` : 'Aucun' },
        ],
        footer: `Identifiant ${channel.id}`,
        color: COLORS.error,
      })
      .catch(() => null);
  },
};
