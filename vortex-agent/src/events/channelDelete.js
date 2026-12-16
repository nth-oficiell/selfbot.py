'use strict';

const { Events } = require('discord.js');
const db = require('../core/database');
const logs = require('../core/logs');
const ticketsCore = require('../core/tickets');

const TYPE_LABELS = {
  0: 'Textuel',
  2: 'Vocal',
  4: 'Catégorie',
  5: 'Annonces',
  13: 'Forum',
  15: 'Forum',
  16: 'Accueil',
};

function isTicketChannel(channel) {
  if (!channel.name?.startsWith('ticket-') || !channel.parentId) return false;
  try {
    const config = db.getGuild(channel.guild.id);
    if (config.tickets.categoryId === channel.parentId) return true;
    return (config.tickets.panels ?? []).some((panel) => panel.categoryId === channel.parentId);
  } catch {
    return false;
  }
}

module.exports = {
  name: Events.ChannelDelete ?? 'channelDelete',
  async execute(client, channel) {
    if (!channel.guild) return;
    if (ticketsCore.closing.has(channel.id) || isTicketChannel(channel)) return;
    const config = db.getGuild(channel.guild.id);

    await logs
      .emit(channel.guild, config, 'server', {
        title: 'Salon supprimé',
        fields: [
          { name: 'Nom', value: channel.name ? `#${channel.name}` : 'Sans nom' },
          { name: 'Type', value: TYPE_LABELS[channel.type] ?? 'Salon' },
          { name: 'Identifiant', value: `\`${channel.id}\`` },
        ],
      })
      .catch(() => null);
  },
};
