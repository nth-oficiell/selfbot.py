'use strict';

const { Events } = require('discord.js');
const db = require('../core/database');
const logs = require('../core/logs');
const antiraid = require('../core/antiraid');
const { COLORS } = require('../core/constants');

module.exports = {
  name: Events.InviteCreate ?? 'inviteCreate',
  async execute(client, invite) {
    if (!invite?.guild) return;
    const config = db.getGuild(invite.guild.id);
    await antiraid.guard(invite.guild, 'inviteCreate', invite);

    await logs
      .emit(invite.guild, config, 'invites', {
        title: 'Invitation créée',
        fields: [
          { name: 'Lien', value: `discord.gg/${invite.code}` },
          { name: 'Auteur', value: invite.inviterId ? `<@${invite.inviterId}>` : 'Inconnu' },
          { name: 'Salon', value: invite.channelId ? `<#${invite.channelId}>` : 'Inconnu' },
          { name: 'Utilisations', value: `${invite.uses ?? 0} / ${invite.maxUses || '∞'}` },
          { name: 'Expiration', value: invite.expiresAt ? `<t:${Math.floor(invite.expiresAt.getTime() / 1000)}:R>` : 'Jamais' },
        ],
        color: COLORS.success,
      })
      .catch(() => null);
  },
};
