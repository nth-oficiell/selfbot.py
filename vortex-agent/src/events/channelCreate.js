'use strict';

const { Events } = require('discord.js');
const db = require('../core/database');
const logs = require('../core/logs');
const antiraid = require('../core/antiraid');
const { COLORS } = require('../core/constants');

module.exports = {
  name: Events.ChannelCreate ?? 'channelCreate',
  async execute(client, channel) {
    if (!channel?.guild) return;
    const config = db.getGuild(channel.guild.id);
    await antiraid.guard(channel.guild, 'channelCreate', channel);

    await logs
      .emit(channel.guild, config, 'channels', {
        title: 'Salon créé',
        fields: [
          { name: 'Salon', value: `<#${channel.id}>` },
          { name: 'Nom', value: channel.name },
          { name: 'Type', value: String(channel.type) },
          { name: 'Parent', value: channel.parent ? `${channel.parent.name}` : 'Aucun' },
        ],
        color: COLORS.success,
      })
      .catch(() => null);
  },
};
