'use strict';

const comp = require('../core/components');
const db = require('../core/database');
const logs = require('../core/logs');
const { COLORS } = require('../core/constants');
const { replacePlaceholders } = require('../core/helpers');
const extraGuards = require('../core/extraGuards');
const extraAutomation = require('../core/extraAutomation');

module.exports = {
  name: 'guildMemberRemove',
  async execute(client, member) {
    if (member.user?.bot) return;

    const config = db.getGuild(member.guild.id);
    const stickySaved = await extraAutomation.saveStickyRoles(member, config).catch(() => 0);
    if (stickySaved) db.save();
    await extraGuards.updateMemberCount(member.guild, config).catch(() => null);

    await logs
      .emit(member.guild, config, 'members', {
        title: 'Membre parti',
        body: `**${member.user?.tag ?? 'Membre inconnu'}** a quitté le serveur.`,
        fields: [
          { name: 'Identifiant', value: `\`${member.id}\`` },
          { name: 'Arrivé', value: member.joinedTimestamp ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:R>` : 'Inconnu' },
          { name: 'Membres', value: String(member.guild.memberCount) },
        ],
        color: COLORS.error,
      })
      .catch(() => null);

    if (!config.goodbye.enabled || !config.goodbye.channelId) return;

    const channel =
      member.guild.channels.cache.get(config.goodbye.channelId) ??
      (await member.guild.channels.fetch(config.goodbye.channelId).catch(() => null));

    if (!channel?.isSendable?.()) return;

    const content = replacePlaceholders(config.goodbye.message, member);
    const rendered = String(content).replace(/{membercount}/g, String(member.guild.memberCount));

    await channel
      .send(
        comp.payload(
          comp.panel({
            title: member.guild.name,
            body: rendered.replace(/<@\d+>/g, `**${member.user?.username ?? 'Membre'}**`),
            fields: [{ name: 'Membre', value: `${member.user?.tag ?? 'Inconnu'}` }],
            footer: 'VORTEX AGENT - Départ',
            color: COLORS.base,
          }),
        ),
      )
      .catch(() => null);
  },
};