'use strict';

const comp = require('../core/components');
const db = require('../core/database');
const cases = require('../core/cases');
const filters = require('../security/filters');

function state(enabled) {
  return enabled ? 'ACTIF' : 'INACTIF';
}

function toggleValue(input) {
  const value = String(input || '').toLowerCase();
  if (['on', 'activer', 'active', 'activé', 'enable'].includes(value)) return true;
  if (['off', 'desactiver', 'désactiver', 'inactive', 'inactif', 'disable'].includes(value)) return false;
  return null;
}

const security = [
  {
    name: 'antiraid',
    category: 'security',
    description: 'Protection contre les raids',
    usage: '+antiraid <on|off|config <seuil> <secondes>>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const config = ctx.cfg.security.antiraid;
      const sub = (ctx.args[0] || '').toLowerCase();

      if (sub === 'config') {
        const threshold = Number.parseInt(ctx.args[1], 10);
        const windowSeconds = Number.parseInt(ctx.args[2], 10);
        if (!threshold || !windowSeconds) {
          return ctx.fail('Valeurs invalides', 'Exemple : `+antiraid config 10 20` (10 arrivées en 20 secondes).');
        }
        config.threshold = threshold;
        config.windowSeconds = windowSeconds;
        db.save();
        return ctx.secure('Anti-raid configuré', null, [
          { name: 'Seuil', value: `${threshold} arrivées` },
          { name: 'Fenêtre', value: `${windowSeconds} secondes` },
        ]);
      }

      const value = toggleValue(sub);
      if (value === null) {
        return ctx.secure('Anti-raid', `Protection ${state(config.enabled)}.`, [
          { name: 'Seuil', value: `${config.threshold} arrivées` },
          { name: 'Fenêtre', value: `${config.windowSeconds} secondes` },
          { name: 'Activation', value: '`+antiraid on` ou `+antiraid off`' },
        ]);
      }

      config.enabled = value;
      db.save();

      return ctx.secure(`Anti-raid ${state(value)}`, value ? 'Les vagues d’arrivées déclencheront une alerte.' : 'La surveillance des arrivées est arrêtée.');
    },
  },
  {
    name: 'antispam',
    category: 'security',
    description: 'Protection contre le spam',
    usage: '+antispam <on|off|config <messages> <secondes> <timeout>>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const config = ctx.cfg.security.antispam;
      const sub = (ctx.args[0] || '').toLowerCase();

      if (sub === 'config') {
        const maxMessages = Number.parseInt(ctx.args[1], 10);
        const seconds = Number.parseInt(ctx.args[2], 10);
        const timeoutSeconds = Number.parseInt(ctx.args[3], 10) || 300;
        if (!maxMessages || !seconds) {
          return ctx.fail('Valeurs invalides', 'Exemple : `+antispam config 6 5 300` (6 messages en 5 secondes, exclusion de 300 secondes).');
        }
        config.maxMessages = maxMessages;
        config.seconds = seconds;
        config.timeoutSeconds = timeoutSeconds;
        db.save();
        return ctx.secure('Anti-spam configuré', null, [
          { name: 'Messages', value: `${maxMessages} messages` },
          { name: 'Fenêtre', value: `${seconds} secondes` },
          { name: 'Exclusion', value: `${timeoutSeconds} secondes` },
        ]);
      }

      const value = toggleValue(sub);
      if (value === null) {
        return ctx.secure('Anti-spam', `Protection ${state(config.enabled)}.`, [
          { name: 'Seuil', value: `${config.maxMessages} messages en ${config.seconds}s` },
          { name: 'Exclusion', value: `${config.timeoutSeconds}s` },
          { name: 'Activation', value: '`+antispam on` ou `+antispam off`' },
        ]);
      }

      config.enabled = value;
      db.save();

      return ctx.secure(`Anti-spam ${state(value)}`, value ? 'Les messages en rafale seront supprimés et l’auteur exclu temporairement.' : 'La détection de spam est arrêtée.');
    },
  },
  {
    name: 'antilink',
    category: 'security',
    description: 'Filtrage des liens',
    usage: '+antilink <on|off|whitelist <domaine>|action <delete|timeout>>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const config = ctx.cfg.security.antilink;
      const sub = (ctx.args[0] || '').toLowerCase();

      if (sub === 'whitelist') {
        const domain = (ctx.args[1] || '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0];
        if (!domain) return ctx.fail('Domaine manquant', 'Exemple : `+antilink whitelist youtube.com`.');

        if (config.whitelist.includes(domain)) {
          config.whitelist = config.whitelist.filter((entry) => entry !== domain);
          db.save();
          return ctx.secure('Domaine retiré de la liste blanche', domain);
        }

        config.whitelist.push(domain);
        db.save();
        return ctx.secure('Domaine ajouté à la liste blanche', domain, [
          { name: 'Liste blanche', value: config.whitelist.join(', ') || 'Vide' },
        ]);
      }

      if (sub === 'action') {
        const action = (ctx.args[1] || '').toLowerCase();
        if (!['delete', 'timeout'].includes(action)) return ctx.fail('Action invalide', 'Actions disponibles : `delete` ou `timeout`.');
        config.action = action;
        db.save();
        return ctx.secure('Action anti-liens mise à jour', action === 'timeout' ? 'Suppression et exclusion temporaire.' : 'Suppression du message.');
      }

      const value = toggleValue(sub);
      if (value === null) {
        return ctx.secure('Anti-liens', `Protection ${state(config.enabled)}.`, [
          { name: 'Action', value: config.action },
          { name: 'Domaines autorisés', value: config.whitelist.join(', ') || 'Aucun' },
          { name: 'Activation', value: '`+antilink on` ou `+antilink off`' },
        ]);
      }

      config.enabled = value;
      db.save();

      return ctx.secure(`Anti-liens ${state(value)}`, value ? 'Les liens non autorisés seront supprimés.' : 'Le filtrage des liens est arrêté.');
    },
  },
  {
    name: 'antiinvite',
    category: 'security',
    description: 'Bloquer les invitations Discord',
    usage: '+antiinvite <on|off|whitelist <code>|action <delete|timeout>>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const config = ctx.cfg.security.antiinvite;
      const sub = (ctx.args[0] || '').toLowerCase();

      if (sub === 'whitelist') {
        const code = (ctx.args[1] || '').trim().replace(/^(https?:\/\/)?(discord\.gg|discord\.me|discordapp\.com\/invite)\//i, '');
        if (!code) return ctx.fail('Code manquant', 'Exemple : `+antiinvite whitelist rKXyCzt9zQ`.');

        if (config.whitelist.includes(code)) {
          config.whitelist = config.whitelist.filter((entry) => entry !== code);
          db.save();
          return ctx.secure('Invitation retirée de la liste blanche', `discord.gg/${code}`);
        }

        config.whitelist.push(code);
        db.save();
        return ctx.secure('Invitation autorisée', `discord.gg/${code}`, [
          { name: 'Liste blanche', value: config.whitelist.map((entry) => `discord.gg/${entry}`).join(', ') || 'Vide' },
        ]);
      }

      if (sub === 'action') {
        const action = (ctx.args[1] || '').toLowerCase();
        if (!['delete', 'timeout'].includes(action)) return ctx.fail('Action invalide', 'Actions disponibles : `delete` ou `timeout`.');
        config.action = action;
        db.save();
        return ctx.secure('Action anti-invitation mise à jour', action === 'timeout' ? 'Suppression et exclusion temporaire.' : 'Suppression du message.');
      }

      const value = toggleValue(sub);
      if (value === null) {
        return ctx.secure('Anti-invitation', `Protection ${state(config.enabled)}.`, [
          { name: 'Action', value: config.action },
          { name: 'Invitation du serveur', value: ctx.guild.vanityURLCode ? `discord.gg/${ctx.guild.vanityURLCode} (toujours autorisée)` : 'Aucune' },
          { name: 'Liste blanche', value: config.whitelist.map((entry) => `discord.gg/${entry}`).join(', ') || 'Vide' },
          { name: 'Activation', value: '`+antiinvite on` ou `+antiinvite off`' },
        ]);
      }

      config.enabled = value;
      db.save();

      return ctx.secure(
        `Anti-invitation ${state(value)}`,
        value ? 'Les invitations Discord seront bloquées, sauf la liste blanche et la vanity du serveur.' : 'Le blocage des invitations est arrêté.',
      );
    },
  },
  {
    name: 'automod',
    category: 'security',
    description: 'Modération automatique native Discord',
    usage: '+automod <on|off|status>',
    userPerms: ['ManageGuild'],
    botPerms: ['ManageGuild'],
    async execute(ctx) {
      const sub = (ctx.args[0] || '').toLowerCase();
      const config = ctx.cfg.security.automod;

      if (sub === 'on') {
        const result = await filters.enableAutomod(ctx.guild, ctx.cfg);
        return ctx.secure('Modération automatique activée', `${result.created} règle(s) native(s) créée(s).`, [
          { name: 'Règles suivies', value: `${result.total}` },
          { name: 'Contenu filtré', value: 'Invitations Discord et liens externes' },
        ]);
      }

      if (sub === 'off') {
        const removed = await filters.disableAutomod(ctx.guild, ctx.cfg);
        return ctx.secure('Modération automatique désactivée', `${removed} règle(s) native(s) supprimée(s).`);
      }

      const count = await filters.countAutomodRules(ctx.guild);
      return ctx.secure('Modération automatique', `État : ${state(config.enabled)}.`, [
        { name: 'Règles enregistrées', value: `${config.rules.length}` },
        { name: 'Règles présentes sur Discord', value: count === null ? 'Indisponible' : `${count}` },
        { name: 'Activation', value: '`+automod on` ou `+automod off`' },
      ]);
    },
  },
  {
    name: 'raidmode',
    category: 'security',
    description: 'Activer le mode anti-raid',
    usage: '+raidmode <on|off|kick on|off>',
    userPerms: ['ManageGuild'],
    botPerms: ['KickMembers'],
    async execute(ctx) {
      const config = ctx.cfg.security.raidmode;
      const sub = (ctx.args[0] || '').toLowerCase();

      if (sub === 'kick') {
        const value = toggleValue(ctx.args[1]);
        if (value === null) return ctx.fail('Valeur invalide', 'Utilise `+raidmode kick on` ou `+raidmode kick off`.');
        config.kick = value;
        db.save();
        return ctx.secure('Comportement du mode raid', value ? 'Les nouveaux membres seront expulsés.' : 'Les nouveaux membres seront accueillis normalement.');
      }

      const value = toggleValue(sub);
      if (value === null) {
        return ctx.secure('Mode raid', `État : ${state(config.enabled)}.`, [
          { name: 'Expulsion des arrivées', value: config.kick ? 'Activée' : 'Désactivée' },
          { name: 'Activation', value: '`+raidmode on` ou `+raidmode off`' },
        ]);
      }

      config.enabled = value;
      db.save();

      return ctx.secure(`Mode raid ${state(value)}`, value
        ? config.kick
          ? 'Les nouveaux membres seront immédiatement expulsés.'
          : 'Les nouveaux membres sont surveillés, aucune expulsion automatique.'
        : 'Le mode raid est désactivé.');
    },
  },
  {
    name: 'security',
    category: 'security',
    description: 'Afficher l’état des protections',
    usage: '+security',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const config = ctx.cfg.security;
      const rules = await filters.countAutomodRules(ctx.guild);

      return ctx.secure('État des protections', null, [
        { name: 'Anti-raid', value: `${state(config.antiraid.enabled)} - ${config.antiraid.threshold} arrivées / ${config.antiraid.windowSeconds}s` },
        { name: 'Anti-spam', value: `${state(config.antispam.enabled)} - ${config.antispam.maxMessages} messages / ${config.antispam.seconds}s` },
        { name: 'Anti-liens', value: `${state(config.antilink.enabled)} - action ${config.antilink.action}` },
        { name: 'Anti-invitation', value: `${state(config.antiinvite.enabled)} - action ${config.antiinvite.action}` },
        { name: 'Modération automatique', value: `${state(config.automod.enabled)} - ${rules ?? config.automod.rules.length} règle(s)` },
        { name: 'Mode raid', value: `${state(config.raidmode.enabled)} - expulsion ${config.raidmode.kick ? 'activée' : 'désactivée'}` },
        { name: 'Salon de logs', value: ctx.cfg.logs.channelId ? `<#${ctx.cfg.logs.channelId}>` : 'Non configuré' },
        { name: 'Vanity', value: ctx.cfg.vanity.code ? `discord.gg/${ctx.cfg.vanity.code}` : 'Non enregistrée' },
      ]);
    },
  },
  {
    name: 'securitytest',
    category: 'security',
    description: 'Tester les protections du serveur',
    usage: '+securitytest',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const config = ctx.cfg;
      const me = ctx.guild.members.me;
      const checks = [];

      checks.push({ label: 'Permission Gérer le serveur', ok: me.permissions.has('ManageGuild') });
      checks.push({ label: 'Permission Gérer les messages', ok: me.permissions.has('ManageMessages') });
      checks.push({ label: 'Permission Expulser des membres', ok: me.permissions.has('KickMembers') });
      checks.push({ label: 'Salon de logs configuré', ok: Boolean(config.logs.channelId) });
      checks.push({ label: 'Catégorie de tickets configurée', ok: Boolean(config.tickets.categoryId) });
      checks.push({ label: 'Anti-raid actif', ok: config.security.antiraid.enabled });
      checks.push({ label: 'Anti-spam actif', ok: config.security.antispam.enabled });
      checks.push({ label: 'Anti-liens actif', ok: config.security.antilink.enabled });
      checks.push({ label: 'Anti-invitation actif', ok: config.security.antiinvite.enabled });
      checks.push({ label: 'Mode raid prêt', ok: config.security.raidmode.enabled });

      const rules = await filters.countAutomodRules(ctx.guild);
      checks.push({ label: 'Règles natives Discord présentes', ok: (rules ?? 0) > 0 });

      const passed = checks.filter((check) => check.ok).length;
      const body = checks.map((check) => `${check.ok ? '[OK]' : '[KO]'} ${check.label}`).join('\n');
      const ratio = Math.round((passed / checks.length) * 100);
      const latest = cases.listCases(ctx.guild.id, { limit: 1 })[0] ?? null;

      return ctx.secure('Test des protections', body, [
        { name: 'Résultat', value: `${passed}/${checks.length} contrôles réussis (${ratio}%)` },
        { name: 'Dernière sanction', value: latest ? `Cas #${latest.id}` : 'Aucune' },
      ]);
    },
  },
];

module.exports = security;