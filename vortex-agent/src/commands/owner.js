'use strict';

const comp = require('../core/components');

const commands = [
  {
    name: 'say',
    category: 'owner',
    description: 'Faire parler le bot dans le salon',
    usage: '+say <message>',
    ownerOnly: true,
    silent: true,
    async execute(ctx) {
      const text = ctx.rawArgs;
      if (!text) return ctx.fail('Message manquant', `\`${ctx.prefix}say <message>\``);
      await ctx.channel.send({ content: text.slice(0, 2000), allowedMentions: { parse: [] } }).catch(() => null);
      await ctx.message.delete().catch(() => null);
      return null;
    },
  },
  {
    name: 'restart',
    category: 'owner',
    description: 'Redémarrer le bot',
    usage: '+restart',
    ownerOnly: true,
    silent: true,
    async execute(ctx) {
      await ctx.reply(
        comp.panel({
          eyebrow: 'Propriétaire',
          title: 'Redémarrage',
          description: 'Le bot redémarre dans un instant.',
          footer: 'Propriétaire',
        }),
      );
      setTimeout(() => process.exit(75), 900);
      return null;
    },
  },
  {
    name: 'serveurs',
    category: 'owner',
    description: 'Lister les serveurs où se trouve le bot',
    usage: '+serveurs',
    ownerOnly: true,
    async execute(ctx) {
      const guilds = [...ctx.client.guilds.cache.values()]
        .sort((a, b) => b.memberCount - a.memberCount)
        .slice(0, 25);
      const lines = guilds
        .map((guild) => `**${guild.name}** ${comp.note(`· ${guild.memberCount} membres · \`${guild.id}\``)}`)
        .join('\n');
      return ctx.reply(
        comp.panel({
          eyebrow: 'Propriétaire',
          title: 'Serveurs',
          description: lines || 'Aucun serveur.',
          fields: [{ name: 'Total', value: `${ctx.client.guilds.cache.size}` }],
          footer: 'Propriétaire',
        }),
      );
    },
  },
];

module.exports = commands;
