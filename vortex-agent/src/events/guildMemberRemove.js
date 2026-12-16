'use strict';

const { Events } = require('discord.js');
const comp = require('../core/components');
const db = require('../core/database');
const logs = require('../core/logs');
const { replacePlaceholders } = require('../core/helpers');

module.exports = {
  name: Events.GuildMemberRemove ?? 'guildMemberRemove',
  async execute(client, member) {
    if (!member.guild) return;
    const config = db.getGuild(member.guild.id);

    if (config.goodbye.enabled && config.goodbye.channelId) {
      const channel = member.guild.channels.cache.get(config.goodbye.channelId);
      if (channel?.isSendable?.()) {
        const text = replacePlaceholders(config.goodbye.message || '{username} a quitté le serveur.', member);
        await channel
          .send(
            comp.payload(
              comp.panel({
                eyebrow: 'Départ',
                title: member.user.username,
                description: text,
                footer: 'Départ',
              }),
            ),
          )
          .catch(() => null);
      }
    }

    logs
      .emit(member.guild, config, 'members', {
        title: 'Départ d’un membre',
        description: `<@${member.id}> a quitté le serveur.`,
        fields: [
          { name: 'Membre', value: `${member.user.tag} (<@${member.id}>)` },
          { name: 'Rôles', value: member.roles?.cache?.size ? `${Math.max(0, member.roles.cache.size - 1)}` : '—' },
        ],
      })
      .catch(() => null);
  },
};
