'use strict';

const { Events } = require('discord.js');
const comp = require('../core/components');
const db = require('../core/database');
const logs = require('../core/logs');
const statusRoles = require('../core/statusRoles');
const { replacePlaceholders, timestamp } = require('../core/helpers');

module.exports = {
  name: Events.GuildMemberAdd ?? 'guildMemberAdd',
  async execute(client, member) {
    const config = db.getGuild(member.guild.id);

    if (config.autorole.enabled && Array.isArray(config.autorole.roles) && config.autorole.roles.length) {
      const me = member.guild.members.me;
      const top = me?.roles?.highest?.position ?? 0;
      const roles = config.autorole.roles.filter((roleId) => {
        const role = member.guild.roles.cache.get(roleId);
        return role && !role.managed && role.id !== member.guild.id && role.position < top;
      });
      if (roles.length) await member.roles.add(roles, 'Rôle automatique').catch(() => null);
    }

    if (config.statusRoles?.enabled && config.statusRoles.entries?.length) {
      await statusRoles
        .syncMember(member.guild, member, config, member.presence?.activities)
        .catch(() => 0);
    }

    if (config.welcome.enabled && config.welcome.channelId) {
      const channel = member.guild.channels.cache.get(config.welcome.channelId);
      if (channel?.isSendable?.()) {
        const text = replacePlaceholders(config.welcome.message || 'Bienvenue {user} !', member);
        await channel
          .send(
            comp.payload(
              comp.panel({
                eyebrow: 'Bienvenue',
                title: member.user.username,
                description: text,
                footer: 'Bienvenue',
              }),
              { mentions: { users: [member.id] } },
            ),
          )
          .catch(() => null);
      }
    }

    logs
      .emit(member.guild, config, 'members', {
        title: 'Arrivée d’un membre',
        description: `<@${member.id}> a rejoint le serveur.`,
        fields: [
          { name: 'Membre', value: `${member.user.tag} (<@${member.id}>)` },
          { name: 'Compte créé', value: `${timestamp(member.user.createdTimestamp, 'f')} (${timestamp(member.user.createdTimestamp)})` },
        ],
      })
      .catch(() => null);
  },
};
