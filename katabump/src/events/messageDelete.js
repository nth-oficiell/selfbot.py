'use strict';

const { Events } = require('discord.js');
const db = require('../core/database');
const logs = require('../core/logs');
const { cut } = require('../core/helpers');

module.exports = {
  name: Events.MessageDelete ?? 'messageDelete',
  async execute(client, message) {
    if (!message.guild || message.author?.bot) return;
    if (message.partial) return;

    const config = db.getGuild(message.guild.id);
    const content = message.content || '';
    const attachments = message.attachments?.size ?? 0;

    await logs
      .emit(message.guild, config, 'messages', {
        title: 'Message supprimé',
        fields: [
          { name: 'Auteur', value: `<@${message.author.id}> (${message.author.tag})` },
          { name: 'Salon', value: `<#${message.channelId}>` },
          {
            name: 'Contenu',
            value: content ? cut(content, 800) : attachments ? `${attachments} pièce(s) jointe(s)` : 'Aucun texte',
          },
        ],
      })
      .catch(() => null);
  },
};
