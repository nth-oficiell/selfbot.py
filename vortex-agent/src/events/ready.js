'use strict';

const { Events, ActivityType } = require('discord.js');
const { PREFIX } = require('../core/constants');

module.exports = {
  name: Events.ClientReady ?? 'ready',
  once: true,
  async execute(client) {
    console.log(`[VORTEX] Connecté en tant que ${client.user.tag} - ${client.guilds.cache.size} serveur(s)`);

    client.user.setPresence({
      status: 'online',
      activities: [{ name: `${PREFIX}help · VORTEX AGENT`, type: ActivityType.Watching }],
    });
  },
};
