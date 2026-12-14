'use strict';

const { Events } = require('discord.js');
const db = require('../core/database');
const logs = require('../core/logs');
const snipes = require('../core/snipes');
const { COLORS } = require('../core/constants');
const { cut } = require('../core/helpers');

module.exports = {
  name: Events.MessageUpdate ?? 'messageUpdate',
  async execute(client, oldMessage, newMessage) {
    if (!newMessage?.guild) return;
    if (newMessage.author?.bot) return;

    const before = oldMessage?.content;
    const after = newMessage.content;
    if (before === undefined && after === undefined) return;
    if (before === after) return;

    // Mémoire courte pour +snipedit.
    snipes.rememberEdit(newMessage.channelId, {
      id: newMessage.id,
      author: newMessage.author,
      before: before ?? '',
      after: after ?? '',
      url: newMessage.url,
    });

    const config = db.getGuild(newMessage.guild.id);
    if (!config.logs.channels?.messages && !config.logs.channelId) return;

    await logs
      .emit(newMessage.guild, config, 'messages', {
        title: 'Message modifié',
        fields: [
          { name: 'Auteur', value: `<@${newMessage.author.id}> (${newMessage.author.tag})` },
          { name: 'Salon', value: `<#${newMessage.channel.id}>` },
          { name: 'Avant', value: cut(before ?? 'Contenu indisponible', 900) },
          { name: 'Après', value: cut(after ?? 'Contenu indisponible', 900) },
          { name: 'Lien', value: `[Aller au message](${newMessage.url})` },
        ],
        footer: `Message ${newMessage.id}`,
        color: COLORS.warning,
      })
      .catch(() => null);
  },
};
