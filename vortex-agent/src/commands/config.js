'use strict';

const comp = require('../core/components');
const logs = require('../core/logs');
const automod = require('../core/automod');
const configMenu = require('../core/configMenu');

const commands = [
  {
    name: 'config',
    category: 'config',
    description: 'Ouvrir le panneau de configuration du serveur',
    usage: '+config',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      return ctx.reply(configMenu.buildConfigRoot(ctx.guild, ctx.cfg));
    },
  },
  {
    name: 'logs',
    category: 'config',
    description: 'Configurer les salons de journaux',
    usage: '+logs',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      return ctx.reply(logs.buildOverview(ctx.guild, ctx.cfg));
    },
  },
  {
    name: 'automod',
    category: 'config',
    description: 'Configurer les filtres automatiques',
    usage: '+automod',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      return ctx.reply(automod.buildPanel(ctx.cfg));
    },
  },
  {
    name: 'embed',
    category: 'config',
    description: 'Créer un embed blanc dans le salon',
    usage: '+embed',
    userPerms: ['ManageMessages'],
    async execute(ctx) {
      return ctx.reply(
        comp.panel({
          eyebrow: 'Général',
          title: 'Créer un embed',
          description: 'Ouvre le formulaire pour créer un embed blanc et l’envoyer dans ce salon.',
          rows: [comp.row(comp.button('embed:create', 'Créer un embed', 1))],
          footer: 'Général',
        }),
      );
    },
  },
];

module.exports = commands;
