'use strict';

const { Events } = require('discord.js');
const db = require('../core/database');
const logs = require('../core/logs');
const { cut } = require('../core/helpers');

module.exports = {
  name: Events.MessageUpdate ?? 'messageUpdate',
  async execute(client, oldMessage, newMessage) {
    if (!newMessage.guild || newMessage.author?.bot) return;
    if (oldMessage.partial || !oldMessage.content) return;

    const before = oldMessage.content ?? '';
    const after = newMessage.content ?? '';
    if (before === after) return;

    const config = db.getGuild(newMessage.guild.id);
    await logs
      .emit(newMessage.guild, config, 'messages', {
        title: 'Message modifié',
        fields: [
          { name: 'Auteur', value: `<@${newMessage.author.id}> (${newMessage.author.tag})` },
          { name: 'Salon', value: `<#${newMessage.channelId}>` },
          { name: 'Lien', value: `[Voir le message](https://discord.com/channels/${newMessage.guild.id}/${newMessage.channelId}/${newMessage.id})` },
          { name: 'Avant', value: cut(before, 500) },
          { name: 'Après', value: after ? cut(after, 500) : 'Message supprimé' },
        ],
      })
      .catch(() => null);
  },
};
