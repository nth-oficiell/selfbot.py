'use strict';

const comp = require('../core/components');
const db = require('../core/database');
const filters = require('../security/filters');
const presence = require('./presenceUpdate');
const { replacePlaceholders } = require('../core/helpers');

module.exports = {
  name: 'guildMemberAdd',
  async execute(client, member) {
    if (member.user.bot) return;

    const config = db.getGuild(member.guild.id);
    const security = config.security;

    const joins = filters.trackJoin(member.guild.id, security.antiraid.windowSeconds);

    if (security.antiraid.enabled && joins >= Math.max(2, security.antiraid.threshold)) {
      await filters.logSecurity(
        member.guild,
        config,
        'Alerte anti-raid',
        `${joins} arrivées en moins de ${security.antiraid.windowSeconds} secondes.`,
        [{ name: 'Dernier membre', value: `<@${member.id}>` }],
      );
    }

    if (security.raidmode.enabled) {
      if (security.raidmode.kick) {
        await member.kick('Mode raid actif (VORTEX)').catch(() => null);
      }

      await filters.logSecurity(
        member.guild,
        config,
        'Mode raid',
        security.raidmode.kick
          ? `<@${member.id}> expulsé automatiquement.`
          : `<@${member.id}> détecté pendant le mode raid.`,
        [{ name: 'Expulsion automatique', value: security.raidmode.kick ? 'Activée' : 'Désactivée' }],
      );

      return;
    }

    if (config.welcome.enabled && config.welcome.channelId) {
      const channel =
        member.guild.channels.cache.get(config.welcome.channelId) ??
        (await member.guild.channels.fetch(config.welcome.channelId).catch(() => null));

      if (channel?.isSendable?.()) {
        const content = replacePlaceholders(config.welcome.message, member);
        await channel
          .send(
            comp.payload(
              comp.panel({
                title: member.guild.name,
                body: content,
                fields: [{ name: 'Membre', value: `<@${member.id}>` }],
                footer: 'VORTEX AGENT - Bienvenue',
                color: 0xa78bfa,
              }),
              { mentions: { users: [member.id] } },
            ),
          )
          .catch(() => null);
      }
    }

    if (config.autorole.enabled && config.autorole.roles.length) {
      const roles = config.autorole.roles.filter((roleId) => {
        const role = member.guild.roles.cache.get(roleId);
        return role && role.position < member.guild.members.me.roles.highest.position && !role.managed;
      });

      if (roles.length) {
        await member.roles.add(roles, 'Autorole VORTEX').catch(() => null);
      }
    }

    await presence.syncMember(member.guild, member, config).catch(() => 0);
  },
};