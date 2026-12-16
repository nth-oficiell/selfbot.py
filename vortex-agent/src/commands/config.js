'use strict';

const comp = require('../core/components');
const db = require('../core/database');
const logs = require('../core/logs');
const automod = require('../core/automod');
const statusRoles = require('../core/statusRoles');
const ticketsCore = require('../core/tickets');
const configMenu = require('../core/configMenu');
const { cut } = require('../core/helpers');

const SECTIONS = {
  general: ['general', 'général', 'prefix', 'préfixe'],
  welcome: ['welcome', 'bienvenue', 'depart', 'départ', 'départs', 'departs'],
  autorole: ['autorole', 'autoroles', 'roles', 'rôles'],
  statusrole: ['statusrole', 'statusroles', 'statut', 'statuts', 'statutrole'],
  logs: ['logs', 'journaux'],
  automod: ['automod', 'automatisations', 'auto'],
  tickets: ['tickets', 'ticket', 'studio'],
};

function toggleValue(input) {
  const value = String(input || '').toLowerCase();
  if (['on', 'activer', 'active', 'activé'].includes(value)) return true;
  if (['off', 'desactiver', 'désactiver', 'inactive', 'inactif'].includes(value)) return false;
  return null;
}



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
  if (section === 'statusrole') return statusRoles.buildPanel(guild, config);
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
              {
                name: 'Sections',
                value: '`general` · `welcome` · `autorole` · `statusrole` · `logs` · `automod` · `tickets`',
              },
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
    name: 'statusrole',
    category: 'config',
    description: 'Donner un rôle selon le statut personnalisé',
    usage: '+statusrole <add @rôle texte | remove <id> | list | sync | check | test | clear | on | off>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const store = ctx.cfg.statusRoles;
      statusRoles.entriesOf(ctx.cfg);
      const sub = (ctx.args[0] || '').toLowerCase();

      if (sub === 'add') {
        const role = statusRoles.resolveRole(ctx.guild, ctx.message, ctx.args[1]);
        const consumed = role ? 1 : 0;
        const text = statusRoles.normalizeText(ctx.args.slice(1 + consumed).join(' '));

        if (!role) {
          return ctx.fail(
            'Rôle introuvable',
            `Mentionne le rôle à attribuer.\n\`${ctx.prefix}statusrole add @YouTube youtube\``,
          );
        }
        const problem = statusRoles.roleProblem(ctx.guild, role);
        if (problem) return ctx.fail('Association impossible', `${problem}.`);
        if (!text) {
          return ctx.fail('Texte manquant', 'Indique le texte à détecter dans le statut personnalisé.');
        }
        if (text.length > statusRoles.MAX_TEXT) {
          return ctx.fail('Texte trop long', `La limite est de ${statusRoles.MAX_TEXT} caractères.`);
        }

        const result = statusRoles.addEntry(ctx.cfg, role.id, text);
        if (!result.ok) return ctx.fail('Association refusée', result.message);
        db.save();

        return ctx.ok('Rôle de statut ajouté', null, [
          { name: 'Rôle', value: `<@&${role.id}>` },
          { name: 'Texte détecté', value: result.entry.text },
          { name: 'Identifiant', value: `#${result.entry.id}` },
          { name: 'État', value: statusRoles.stateLabel(store.enabled) },
        ]);
      }

      if (sub === 'remove') {
        const id = Number.parseInt(ctx.args[1], 10);
        if (!Number.isFinite(id)) {
          return ctx.fail('Identifiant invalide', `Utilise \`${ctx.prefix}statusrole remove <id>\`.`);
        }
        if (!statusRoles.removeEntry(ctx.cfg, id)) {
          return ctx.fail('Association introuvable', `Vérifie l’identifiant avec \`${ctx.prefix}statusrole list\`.`);
        }
        db.save();
        return ctx.ok('Rôle de statut retiré', `#${id}`);
      }

      if (sub === 'clear') {
        const total = statusRoles.clearEntries(ctx.cfg);
        db.save();
        return ctx.ok('Associations supprimées', `${total} entrée(s) retirée(s).`);
      }

      if (sub === 'sync') {
        if (!store.enabled) {
          return ctx.fail('Rôles de statut désactivés', `Active-les avec \`${ctx.prefix}statusrole on\`.`);
        }
        if (!statusRoles.entriesOf(ctx.cfg).length) {
          return ctx.fail('Aucune association', `Ajoute-en avec \`${ctx.prefix}statusrole add @role texte\`.`);
        }

        const result = await statusRoles.syncGuild(ctx.guild, ctx.cfg);
        if (!result.ok) return ctx.fail('Synchronisation impossible', result.message);
        return ctx.ok(
          'Synchronisation terminée',
          `${result.changed} rôle(s) mis à jour sur ${result.scanned} membre(s) en ligne.`,
          [
            { name: 'Associations', value: `${statusRoles.entriesOf(ctx.cfg).length}` },
            { name: 'Conseil', value: 'La synchronisation est aussi automatique à chaque changement de statut.' },
          ],
        );
      }

      if (sub === 'check' || sub === 'debug') {
        let activities = ctx.member.presence?.activities;
        if (!Array.isArray(activities)) {
          const fetched = await ctx.guild.members
            .fetch({ user: ctx.member.id, withPresences: true })
            .catch(() => null);
          activities = fetched?.presence?.activities;
        }
        return ctx.reply(statusRoles.buildCheckPanel(ctx.guild, ctx.member, ctx.cfg, activities));
      }

      if (sub === 'test') {
        if (!store.enabled) {
          return ctx.fail('Rôles de statut désactivés', `Active-les avec \`${ctx.prefix}statusrole on\`.`);
        }
        if (!statusRoles.entriesOf(ctx.cfg).length) {
          return ctx.fail('Aucune association', `Ajoute-en avec \`${ctx.prefix}statusrole add @role texte\`.`);
        }

        let activities = ctx.member.presence?.activities;
        if (!Array.isArray(activities)) {
          const fetched = await ctx.guild.members
            .fetch({ user: ctx.member.id, withPresences: true })
            .catch(() => null);
          activities = fetched?.presence?.activities;
        }
        if (!Array.isArray(activities)) {
          return ctx.fail(
            'Statut indisponible',
            'Discord ne m’envoie pas ton statut. Vérifie que Presence Intent et Server Members Intent sont activés dans le portail développeur Discord.',
          );
        }

        const status = statusRoles.customStatus(activities);
        const changed = await statusRoles.syncMember(ctx.guild, ctx.member, ctx.cfg, activities).catch(() => 0);
        return ctx.ok('Test du rôle de statut', changed ? `${changed} rôle(s) mis à jour.` : 'Aucun changement.', [
          { name: 'Ton statut', value: status ? `\`${cut(status, 100)}\`` : 'Aucun statut personnalisé' },
          { name: 'Conseil', value: `Utilise \`${ctx.prefix}statusrole check\` pour voir la hiérarchie.` },
        ]);
      }

      if (sub === 'list' || !sub) {
        return ctx.reply(statusRoles.buildPanel(ctx.guild, ctx.cfg));
      }

      const value = toggleValue(sub);
      if (value !== null) {
        store.enabled = value;
        db.save();
        return ctx.ok(
          `Rôles de statut ${value ? 'activés' : 'désactivés'}`,
          value
            ? 'Les rôles seront attribués selon le statut personnalisé.'
            : 'La synchronisation des statuts est arrêtée.',
        );
      }

      return ctx.reply(
        comp.panel({
          eyebrow: 'Rôles de statut',
          title: 'Rôles selon le statut',
          description: `État : **${statusRoles.stateLabel(store.enabled)}**`,
          fields: [
            { name: 'Associations', value: `${statusRoles.entriesOf(ctx.cfg).length}` },
            {
              name: 'Actions',
              value: '`add` · `remove` · `list` · `sync` · `check` · `test` · `clear` · `on` · `off`',
            },
            { name: 'Exemple', value: `\`${ctx.prefix}statusrole add @YouTube youtube\`` },
          ],
          footer: 'Rôles de statut',
        }),
      );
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
