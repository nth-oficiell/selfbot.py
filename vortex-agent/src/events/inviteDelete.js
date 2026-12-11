'use strict';

const { Events } = require('discord.js');
const db = require('../core/database');
const logs = require('../core/logs');
const { COLORS } = require('../core/constants');

module.exports = {
  name: Events.InviteDelete ?? 'inviteDelete',
  async execute(client, invite) {
    if (!invite?.guild) return;
    const config = db.getGuild(invite.guild.id);

    await logs
      .emit(invite.guild, config, 'invites', {
        title: 'Invitation supprimée',
        fields: [
          { name: 'Lien', value: `discord.gg/${invite.code}` },
          { name: 'Salon', value: invite.channelId ? `<#${invite.channelId}>` : 'Inconnu' },
        ],
        color: COLORS.error,
      })
      .catch(() => null);
  },
};
