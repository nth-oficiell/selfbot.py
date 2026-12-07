'use strict';

const comp = require('../core/components');
const { buildHelp } = require('../core/help');
const { CATEGORIES } = require('../core/constants');
const { formatDuration } = require('../core/duration');

const utilities = [
  {
    name: 'help',
    category: 'utilities',
    description: 'Afficher les commandes du bot',
    usage: '+help [catégorie|commande]',
    async execute(ctx) {
      const input = (ctx.args[0] || '').toLowerCase();

      if (input) {
        const command = ctx.client.commands.get(input);
        if (command) {
          return ctx.reply(
            comp.panel({
              title: `${ctx.prefix}${command.name}`,
              body: command.description,
              fields: [
                { name: 'Utilisation', value: command.usage ? `\`${command.usage}\`` : `\`${ctx.prefix}${command.name}\`` },
                { name: 'Catégorie', value: CATEGORIES.find((entry) => entry.id === command.category)?.label ?? command.category },
                { name: 'Permissions', value: command.userPerms?.length ? command.userPerms.join(', ') : 'Aucune' },
              ],
              footer: 'VORTEX AGENT - Aide',
              color: 0x5865f2,
            }),
          );
        }

        const category = CATEGORIES.find(
          (entry) => entry.id === input || entry.label.toLowerCase() === input,
        );
        if (category) {
          return ctx.reply(buildHelp(ctx.client, category.id, ctx.prefix));
        }

        return ctx.fail('Introuvable', `Aucune catégorie ni commande nommée \`${input}\`.`);
      }

      return ctx.reply(buildHelp(ctx.client, null, ctx.prefix));
    },
  },
  {
    name: 'ping',
    category: 'utilities',
    description: 'Afficher la latence du bot',
    usage: '+ping',
    async execute(ctx) {
      const message = await ctx.reply(
        comp.panel({
          title: 'Latence',
          body: 'Mesure en cours.',
          footer: 'VORTEX AGENT',
          color: 0x5865f2,
        }),
      );

      const roundtrip = Math.max(0, Date.now() - message.createdTimestamp);

      await message.edit({
        components: [
          comp.panel({
            title: 'Latence',
            fields: [
              { name: 'WebSocket', value: `${Math.round(ctx.client.ws.ping)} ms` },
              { name: 'Aller-retour', value: `${roundtrip} ms` },
              { name: 'En ligne depuis', value: formatDuration(ctx.client.uptime) },
              { name: 'Serveurs', value: `${ctx.client.guilds.cache.size}` },
              { name: 'Commandes', value: `${ctx.client.commands.size}` },
            ],
            footer: 'VORTEX AGENT',
            color: 0x5865f2,
          }),
        ],
      });

      return null;
    },
  },
];

module.exports = utilities;