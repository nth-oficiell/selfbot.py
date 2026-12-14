'use strict';

const { Events } = require('discord.js');
const db = require('../core/database');
const logs = require('../core/logs');
const snipes = require('../core/snipes');
const { COLORS } = require('../core/constants');
const { cut } = require('../core/helpers');

module.exports = {
  name: Events.MessageDelete ?? 'messageDelete',
  async execute(client, message) {
    if (!message?.guild) return;
    if (message.author?.bot) return;

    const full = message.partial ? await message.fetch().catch(() => null) : message;
    const config = db.getGuild(message.guild.id);
    if (!config.logs.channels?.messages && !config.logs.channelId) return;

    const author = full?.author ?? message.author;

    // Mémoire courte pour +snipe, même quand le journal Messages est coupé.
    snipes.rememberDelete(message.channelId, {
      id: message.id,
      author,
      content: full?.content ?? '',
      attachments: full?.attachments?.size ?? message.attachments?.size ?? 0,
    });

    await logs
      .emit(message.guild, config, 'messages', {
        title: 'Message supprimé',
        body: cut(full?.content, 1800) || '-# Contenu indisponible',
        fields: [
          { name: 'Auteur', value: author ? `<@${author.id}> (${author.tag})` : 'Inconnu' },
          { name: 'Salon', value: `<#${message.channel.id}>` },
          { name: 'Fichiers', value: String(full?.attachments?.size ?? 0) },
        ],
        footer: `Message ${message.id}`,
        color: COLORS.error,
      })
      .catch(() => null);
  },
};
