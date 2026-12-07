'use strict';

const comp = require('../core/components');
const db = require('../core/database');
const { replacePlaceholders } = require('../core/helpers');

module.exports = {
  name: 'guildMemberRemove',
  async execute(client, member) {
    if (member.user?.bot) return;

    const config = db.getGuild(member.guild.id);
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
            color: 0xed4245,
          }),
        ),
      )
      .catch(() => null);
  },
};