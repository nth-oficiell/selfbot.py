'use strict';

const { Events, ActivityType } = require('discord.js');
const timers = require('../core/timers');
const db = require('../core/database');
const { PREFIX } = require('../core/constants');

module.exports = {
  name: Events.ClientReady ?? 'ready',
  once: true,
  async execute(client) {
    console.log(`[VORTEX] Connecté en tant que ${client.user.tag} - ${client.guilds.cache.size} serveur(s)`);

    for (const guild of client.guilds.cache.values()) {
      db.getGuild(guild.id);
    }

    client.user.setPresence({
      status: 'online',
      activities: [{ name: `${PREFIX}help | VORTEX AGENT`, type: ActivityType.Watching }],
    });

    timers.start(client);
  },
};