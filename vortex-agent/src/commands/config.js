'use strict';

const comp = require('../core/components');
const logs = require('../core/logs');
const automod = require('../core/automod');
const ticketsCore = require('../core/tickets');
const configMenu = require('../core/configMenu');

const SECTIONS = {
  general: ['general', 'général', 'prefix', 'préfixe'],
  welcome: ['welcome', 'bienvenue', 'depart', 'départ', 'départs', 'departs'],
  autorole: ['autorole', 'autoroles', 'roles', 'rôles'],
  logs: ['logs', 'journaux'],
  automod: ['automod', 'automatisations', 'auto'],
  tickets: ['tickets', 'ticket', 'studio'],
};

function sectionOf(name) {
  const query = String(name ?? '').toLowerCase();
  for (const [section, names] of Object.entries(SECTIONS)) {
    if (names.includes(query)) return section;
  }
  return null;
}

function sectionPanel(section, guild, config) {
  if (section === 'general') return configMenu.buildGeneralPanel(guild, config);
  if (section === 'welcome') return configMenu.buildWelcomePanel(guild, config);
  if (section === 'autorole') return configMenu.buildAutorolePanel(guild, config);
  if (section === 'logs') return logs.buildOverview(guild, config);
  if (section === 'automod') return automod.buildPanel(config);
  if (section === 'tickets') return ticketsCore.buildStudioRoot(guild, config);
  return configMenu.buildConfigRoot(guild, config);
}

const commands = [
  {
    name: 'config',
    category: 'config',
    description: 'Ouvrir le panneau de configuration du serveur',
    usage: '+config [section]',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const query = ctx.args[0];
      const section = sectionOf(query);

      if (query && !section) {
        return ctx.reply(
          comp.panel({
            eyebrow: 'Configuration',
            title: 'Section inconnue',
            description: `\`${query}\` n’est pas une section de configuration.`,
            fields: [
              { name: 'Sections', value: '`general` · `welcome` · `autorole` · `logs` · `automod` · `tickets`' },
              { name: 'Exemple', value: `\`${ctx.prefix}config logs\`` },
            ],
            rows: [comp.row(comp.button('cfg:root', 'Ouvrir la configuration', 1))],
            footer: 'Configuration',
          }),
        );
      }

      return ctx.reply(sectionPanel(section, ctx.guild, ctx.cfg));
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
