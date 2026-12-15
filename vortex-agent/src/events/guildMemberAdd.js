'use strict';

const comp = require('../core/components');
const db = require('../core/database');
const filters = require('../security/filters');
const presence = require('./presenceUpdate');
const logs = require('../core/logs');
const invites = require('../core/invites');
const captcha = require('../core/captcha');
const antiraid = require('../core/antiraid');
const extraGuards = require('../core/extraGuards');
const extraAutomation = require('../core/extraAutomation');
const { COLORS } = require('../core/constants');
const { replacePlaceholders } = require('../core/helpers');

module.exports = {
  name: 'guildMemberAdd',
  async execute(client, member) {
    const config = db.getGuild(member.guild.id);

    if (member.user.bot) {
      if (await extraGuards.handleBotJoin(member, config).catch(() => false)) return;
      if (config.botRoleId) {
        const role = member.guild.roles.cache.get(config.botRoleId);
        const me = member.guild.members.me;
        if (role && !role.managed && (!me || role.position < me.roles.highest.position)) {
          await member.roles.add(role, 'Rôle automatique des bots VORTEX').catch(() => null);
        }
      }
      await antiraid.guard(member.guild, 'botAdd', member).catch(() => null);
      return;
    }

    const security = config.security;

    const usedInvite = await invites.resolve(member.guild).catch(() => null);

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

    // Comptes trop récents : alerte ou expulsion selon la configuration.
    if (await extraGuards.handleJoin(member, config).catch(() => false)) return;

    // Captcha : le rôle vérifié n'arrive qu'après le bon clic.
    await captcha.start(member, config).catch(() => false);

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
                color: COLORS.base,
              }),
              { mentions: { users: [member.id] } },
            ),
          )
          .catch(() => null);
      }
    }

    await extraAutomation.restoreStickyRoles(member, config).catch(() => []);

    if (config.autorole.enabled && config.autorole.roles.length) {
      const roles = config.autorole.roles.filter((roleId) => {
        const role = member.guild.roles.cache.get(roleId);
        return role && role.position < member.guild.members.me.roles.highest.position && !role.managed;
      });

      if (roles.length) {
        await member.roles.add(roles, 'Autorole VORTEX').catch(() => null);
      }
    }

    await extraAutomation.applyInviteRole(member, usedInvite, config).catch(() => null);
    await extraAutomation.applyAutoNick(member, config).catch(() => false);
    await extraAutomation.sendJoinDm(member, config).catch(() => false);
    await extraGuards.updateMemberCount(member.guild, config).catch(() => null);
    await presence.syncMember(member.guild, member, config).catch(() => 0);

    await logs
      .emit(member.guild, config, 'members', {
        title: 'Membre arrivé',
        body: `<@${member.id}> a rejoint **${member.guild.name}**.`,
        fields: [
          { name: 'Membre', value: `${member.user.tag}` },
          { name: 'Compte', value: `Créé <t:${Math.floor(member.user.createdTimestamp / 1000)}:R>` },
          { name: 'Invitation', value: usedInvite ? `discord.gg/${usedInvite.code}` : 'Inconnue' },
          { name: 'Invité par', value: usedInvite?.inviterId ? `<@${usedInvite.inviterId}>` : 'Inconnu' },
          { name: 'Membres', value: String(member.guild.memberCount) },
        ],
        color: COLORS.success,
      })
      .catch(() => null);

    if (usedInvite) {
      await logs
        .emit(member.guild, config, 'invites', {
          title: 'Invitation utilisée',
          fields: [
            { name: 'Lien', value: `discord.gg/${usedInvite.code}` },
            { name: 'Auteur', value: usedInvite.inviterId ? `<@${usedInvite.inviterId}>` : 'Inconnu' },
            { name: 'Membre', value: `<@${member.id}>` },
            { name: 'Utilisations', value: String(usedInvite.uses) },
          ],
          color: COLORS.base,
        })
        .catch(() => null);
    }
  },
};