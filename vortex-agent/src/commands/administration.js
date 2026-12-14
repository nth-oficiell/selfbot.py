'use strict';

const { ChannelType } = require('discord.js');
const comp = require('../core/components');
const db = require('../core/database');
const configMenu = require('../core/configMenu');
const giveaways = require('../core/giveaways');
const tickets = require('../core/tickets');
const { resolveChannel, resolveRole, parseColor, cut, cleanText, truncateText, randomId } = require('../core/helpers');
const { parseDuration, formatTimestamp, formatDuration } = require('../core/duration');
const { COLORS } = require('../core/constants');
const { OWNER_IDS } = require('../core/owners');

const MAX_GIVEAWAY = 7 * 24 * 60 * 60 * 1000;
const MAX_BACKUPS = 5;
const MAX_IMPORT_BYTES = 2 * 1024 * 1024;
const MAX_TEXT = 3500;

// Coupe sur une seule ligne, sans renvoyer la valeur par défaut de cut().
function singleLine(value, max = 200) {
  const text = cleanText(value);
  return text ? cut(text, max) : '';
}

const ALLOWED_ROOTS = new Set([
  'logs',
  'security',
  'vanity',
  'tickets',
  'welcome',
  'goodbye',
  'autorole',
  'reactionRoles',
  'autoresponders',
  'schedules',
  'statusRoles',
  'suggestions',
  'giveaways',
]);

const CONFIG_KEYS = {
  logs: { path: ['logs', 'channelId'], type: 'channel', label: 'Salon de journal' },
  'tickets.categorie': { path: ['tickets', 'categoryId'], type: 'channel', label: 'Catégorie des tickets' },
  'tickets.salon': { path: ['tickets', 'panelChannelId'], type: 'channel', label: 'Salon du panneau de tickets' },
  'tickets.journal': { path: ['tickets', 'logChannelId'], type: 'channel', label: 'Journal des tickets' },
  'tickets.support': { path: ['tickets', 'supportRoleId'], type: 'role', label: 'Rôle support' },
  'bienvenue.actif': { path: ['welcome', 'enabled'], type: 'boolean', label: 'Messages de bienvenue' },
  'bienvenue.salon': { path: ['welcome', 'channelId'], type: 'channel', label: 'Salon de bienvenue' },
  'depart.actif': { path: ['goodbye', 'enabled'], type: 'boolean', label: 'Messages de départ' },
  'depart.salon': { path: ['goodbye', 'channelId'], type: 'channel', label: 'Salon de départ' },
  'autorole.actif': { path: ['autorole', 'enabled'], type: 'boolean', label: 'Autorole' },
  'antiraid.actif': { path: ['security', 'antiraid', 'enabled'], type: 'boolean', label: 'Anti-raid' },
  'antiraid.seuil': { path: ['security', 'antiraid', 'threshold'], type: 'number', min: 2, max: 100, label: 'Seuil anti-raid (arrivées)' },
  'antiraid.fenetre': { path: ['security', 'antiraid', 'windowSeconds'], type: 'number', min: 5, max: 600, label: 'Fenêtre anti-raid (secondes)' },
  'antispam.actif': { path: ['security', 'antispam', 'enabled'], type: 'boolean', label: 'Anti-spam' },
  'antispam.max': { path: ['security', 'antispam', 'maxMessages'], type: 'number', min: 2, max: 30, label: 'Messages anti-spam' },
  'antispam.fenetre': { path: ['security', 'antispam', 'seconds'], type: 'number', min: 1, max: 120, label: 'Fenêtre anti-spam (secondes)' },
  'antispam.exclusion': { path: ['security', 'antispam', 'timeoutSeconds'], type: 'number', min: 30, max: 2419200, label: 'Exclusion anti-spam (secondes)' },
  'antilink.actif': { path: ['security', 'antilink', 'enabled'], type: 'boolean', label: 'Anti-liens' },
  'antiinvite.actif': { path: ['security', 'antiinvite', 'enabled'], type: 'boolean', label: 'Anti-invitation' },
  'vanity.code': { path: ['vanity', 'code'], type: 'string', label: 'Code de vanity' },
  'vanity.verrou': { path: ['vanity', 'lock'], type: 'boolean', label: 'Verrou de vanity' },
  'suggestions.salon': { path: ['suggestions', 'channelId'], type: 'channel', label: 'Salon des suggestions' },
  'suggestions.decisions': { path: ['suggestions', 'decisionsChannelId'], type: 'channel', label: 'Salon des décisions' },
  'statut.actif': { path: ['statusRoles', 'enabled'], type: 'boolean', label: 'Rôles de statut' },
};

const CONFIG_TYPES = {
  channel: 'salon',
  role: 'rôle',
  boolean: 'on|off',
  number: 'nombre',
  string: 'texte',
};

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function pathGet(target, path) {
  return path.reduce((current, key) => (current === null || current === undefined ? undefined : current[key]), target);
}

function pathSet(target, path, value) {
  let current = target;
  for (let index = 0; index < path.length - 1; index += 1) {
    if (current[path[index]] === null || typeof current[path[index]] !== 'object') current[path[index]] = {};
    current = current[path[index]];
  }
  current[path[path.length - 1]] = value;
}

function toggleValue(input) {
  const value = String(input || '').toLowerCase();
  if (['on', 'oui', 'true', 'activer', 'active', 'actif', 'enable'].includes(value)) return true;
  if (['off', 'non', 'false', 'desactiver', 'désactiver', 'inactive', 'inactif', 'disable'].includes(value)) return false;
  return null;
}

function state(value) {
  return value ? 'Actif' : 'Inactif';
}

function channelText(channelId) {
  return channelId ? `<#${channelId}>` : 'Non défini';
}

function roleText(roleId) {
  return roleId ? `<@&${roleId}>` : 'Non défini';
}

function formatValue(definition, value) {
  if (value === null || value === undefined || value === '') return 'Non défini';
  if (definition.type === 'channel') return `<#${value}>`;
  if (definition.type === 'role') return `<@&${value}>`;
  if (definition.type === 'boolean') return value ? 'Actif' : 'Inactif';
  return String(value);
}

function listKeys() {
  const entries = Object.entries(CONFIG_KEYS).map(
    ([key, definition]) => `\`${key}\` - ${definition.label} (${CONFIG_TYPES[definition.type]})`,
  );
  return cut(entries.join('\n'), MAX_TEXT);
}

function withFile(container, buffer, fileName) {
  return {
    ...comp.payload(container),
    files: [{ attachment: buffer, name: fileName }],
  };
}

function exportableConfig(config) {
  const copy = clone(config);
  delete copy.cases;
  delete copy.backups;
  if (copy.tickets) delete copy.tickets.open;
  if (copy.giveaways) delete copy.giveaways.entries;
  if (copy.suggestions) delete copy.suggestions.items;
  return copy;
}

function applyConfig(target, source) {
  const preserved = {
    cases: target.cases,
    openTickets: target.tickets?.open ?? {},
    giveawayEntries: target.giveaways?.entries ?? [],
    suggestionItems: target.suggestions?.items ?? [],
    backups: target.backups ?? [],
  };

  for (const key of Object.keys(source)) {
    if (key === 'cases' || key === 'backups') continue;

    if (key === 'tickets') {
      const counter = Math.max(target.tickets?.counter ?? 0, source.tickets?.counter ?? 0);
      target.tickets = { ...clone(source.tickets ?? {}), open: preserved.openTickets, counter };
      continue;
    }
    if (key === 'giveaways') {
      const counter = Math.max(target.giveaways?.counter ?? 0, source.giveaways?.counter ?? 0);
      target.giveaways = { ...clone(source.giveaways ?? {}), entries: preserved.giveawayEntries, counter };
      continue;
    }
    if (key === 'suggestions') {
      const counter = Math.max(target.suggestions?.counter ?? 0, source.suggestions?.counter ?? 0);
      target.suggestions = { ...clone(source.suggestions ?? {}), items: preserved.suggestionItems, counter };
      continue;
    }
    target[key] = clone(source[key]);
  }

  target.cases = preserved.cases;
  return target;
}

async function findOrCreateChannel(guild, name, options = {}) {
  const existing = guild.channels.cache.find(
    (channel) => channel.name === name && channel.type === (options.type ?? ChannelType.GuildText),
  );
  if (existing) return { channel: existing, created: false };

  const channel = await guild.channels.create({ name, ...options });
  return { channel, created: true };
}

async function verifySetup(ctx) {
  const me = ctx.guild.members.me;
  const config = ctx.cfg;
  const checks = [];
  const push = (label, ok, fix) => checks.push({ label, ok, fix });

  push('Permission Gérer le serveur', me.permissions.has('ManageGuild'), 'Accorder « Gérer le serveur » au rôle du bot.');
  push('Permission Gérer les salons', me.permissions.has('ManageChannels'), 'Accorder « Gérer les salons » au rôle du bot.');
  push('Permission Gérer les messages', me.permissions.has('ManageMessages'), 'Accorder « Gérer les messages » au rôle du bot.');
  push('Permission Gérer les rôles', me.permissions.has('ManageRoles'), 'Accorder « Gérer les rôles » au rôle du bot.');
  push('Permission Expulser des membres', me.permissions.has('KickMembers'), 'Accorder « Expulser des membres » au rôle du bot.');

  const logs = config.logs.channelId ? ctx.guild.channels.cache.get(config.logs.channelId) : null;
  push('Salon de journal configuré', Boolean(logs), 'Utiliser `+setlogs #salon`.');
  push('Journal accessible en écriture', Boolean(logs?.isSendable?.()), 'Donner au bot le droit d’écrire dans le salon de journal.');

  const securityLogs = config.logs.securityChannelId ? ctx.guild.channels.cache.get(config.logs.securityChannelId) : null;
  push('Journal de sécurité configuré', Boolean(securityLogs), 'Lancer `+setup` ou `+setlogs securite #vortex-securite`.');
  push('Journal de sécurité accessible en écriture', Boolean(securityLogs?.isSendable?.()), 'Donner au bot le droit d’écrire dans le salon vortex-securite.');

  const category = config.tickets.categoryId ? ctx.guild.channels.cache.get(config.tickets.categoryId) : null;
  push('Catégorie des tickets présente', Boolean(category), 'Lancer `+ticket categorie` ou définir `+config set tickets.categorie #catégorie`.');

  const panelChannel = config.tickets.panelChannelId
    ? ctx.guild.channels.cache.get(config.tickets.panelChannelId)
    : null;
  push('Salon du panneau de tickets', Boolean(panelChannel), 'Lancer `+ticket salon #salon`.');

  let panelPresent = false;
  if (panelChannel && config.tickets.panelMessageId) {
    const message = await panelChannel.messages.fetch(config.tickets.panelMessageId).catch(() => null);
    panelPresent = Boolean(message);
  }
  push('Panneau de tickets présent', panelPresent, 'Recréer le panneau avec `+ticketpanel`.');

  push('Anti-spam actif', config.security.antispam.enabled, 'Utiliser `+antispam on`.');
  push('Anti-invitation actif', config.security.antiinvite.enabled, 'Utiliser `+antiinvite on`.');
  push('Anti-liens actif', config.security.antilink.enabled, 'Utiliser `+antilink on`.');
  push('Anti-raid actif', config.security.antiraid.enabled, 'Utiliser `+antiraid on`.');
  push('Mode raid prêt', config.security.raidmode.enabled, 'Utiliser `+raidmode on` en cas d’attaque.');
  push('Vanity enregistrée', Boolean(config.vanity.code), 'Utiliser `+vanity code <code>`.');

  const rules = await require('../security/filters').countAutomodRules(ctx.guild).catch(() => null);
  push('Règles natives de modération', (rules ?? 0) > 0, 'Activer la modération automatique avec `+automod on`.');

  const passed = checks.filter((check) => check.ok).length;
  const score = Math.round((passed / checks.length) * 100);
  const body = cut(
    checks.map((check) => `${check.ok ? '[OK]' : '[KO]'} ${check.label}`).join('\n'),
    MAX_TEXT,
  );
  const fixes = checks.filter((check) => !check.ok).map((check) => `- ${check.fix}`);
  const fields = [
    { name: 'Score', value: `${passed}/${checks.length} contrôles (${score}%)` },
  ];

  if (fixes.length) fields.push({ name: 'Actions correctives', value: cut(fixes.join('\n'), 1000) });

  return ctx.secure('Vérification de la configuration', body, fields);
}

const administration = [
  {
    name: 'setup',
    category: 'administration',
    description: 'Configuration initiale du serveur',
    usage: '+setup | +setup verify',
    userPerms: ['ManageGuild', 'ManageChannels'],
    botPerms: ['ManageChannels', 'ManageGuild'],
    async execute(ctx) {
      if ((ctx.args[0] || '').toLowerCase() === 'verify') return verifySetup(ctx);

      const created = [];
      const steps = [];
      let logChannels = [];
      const reason = 'Configuration VORTEX AGENT';

      const staffOverwrites = [
        { id: ctx.guild.roles.everyone.id, deny: ['ViewChannel'] },
        { id: ctx.client.user.id, allow: ['ViewChannel', 'SendMessages', 'ReadMessageHistory', 'ManageMessages'] },
        ...[...OWNER_IDS].map((id) => ({ id, allow: ['ViewChannel', 'SendMessages', 'ReadMessageHistory'] })),
      ];
      const openOverwrites = [
        { id: ctx.guild.roles.everyone.id, allow: ['ViewChannel', 'SendMessages', 'ReadMessageHistory'] },
        { id: ctx.client.user.id, allow: ['ViewChannel', 'SendMessages', 'ManageMessages', 'ReadMessageHistory'] },
      ];

      try {
        await ctx.guild.channels.fetch();

        const securityCategory = await findOrCreateChannel(ctx.guild, '🛡️・SÉCURITÉ', {
          type: ChannelType.GuildCategory,
          position: 0,
          reason,
        });
        if (securityCategory.created) created.push('Catégorie 🛡️・SÉCURITÉ');

        const logs = await findOrCreateChannel(ctx.guild, '📋・vortex-logs', {
          type: ChannelType.GuildText,
          parent: securityCategory.channel.id,
          topic: 'Sanctions et événements généraux VORTEX AGENT',
          permissionOverwrites: staffOverwrites,
          reason,
        });
        if (logs.created) created.push('📋・vortex-logs');
        ctx.cfg.logs.channelId = logs.channel.id;

        const securityLogs = await findOrCreateChannel(ctx.guild, '🚨・vortex-securite', {
          type: ChannelType.GuildText,
          parent: securityCategory.channel.id,
          topic: 'Alertes de sécurité VORTEX AGENT',
          permissionOverwrites: staffOverwrites,
          reason,
        });
        if (securityLogs.created) created.push('🚨・vortex-securite');
        ctx.cfg.logs.securityChannelId = securityLogs.channel.id;

        const honeypot = await findOrCreateChannel(ctx.guild, '🍯・honeypot', {
          type: ChannelType.GuildText,
          parent: securityCategory.channel.id,
          topic: 'Salon leurre : écrire ici déclenche une sanction',
          permissionOverwrites: openOverwrites,
          reason,
        });
        if (honeypot.created) created.push('🍯・honeypot');
        ctx.cfg.security.honeypot.channelId = honeypot.channel.id;
        ctx.cfg.security.honeypot.enabled = true;

        const supportCategory = await findOrCreateChannel(ctx.guild, '🎫・SUPPORT', {
          type: ChannelType.GuildCategory,
          position: 1,
          reason,
        });
        if (supportCategory.created) created.push('Catégorie 🎫・SUPPORT');

        const ticketLogs = await findOrCreateChannel(ctx.guild, '📩・vortex-tickets', {
          type: ChannelType.GuildText,
          parent: supportCategory.channel.id,
          topic: 'Transcriptions et fermetures de tickets',
          permissionOverwrites: staffOverwrites,
          reason,
        });
        if (ticketLogs.created) created.push('📩・vortex-tickets');
        ctx.cfg.tickets.logChannelId = ticketLogs.channel.id;

        const panel = await findOrCreateChannel(ctx.guild, '🎟️・tickets', {
          type: ChannelType.GuildText,
          parent: supportCategory.channel.id,
          topic: 'Ouvre un ticket avec le panneau ci-dessous',
          reason,
        });
        if (panel.created) created.push('🎟️・tickets');
        ctx.cfg.tickets.panelChannelId = panel.channel.id;

        const ticketCategory = await findOrCreateChannel(ctx.guild, '📂・TICKETS', {
          type: ChannelType.GuildCategory,
          position: 2,
          reason,
        });
        if (ticketCategory.created) created.push('Catégorie 📂・TICKETS');
        ctx.cfg.tickets.categoryId = ticketCategory.channel.id;

        const communityCategory = await findOrCreateChannel(ctx.guild, '💬・COMMUNAUTÉ', {
          type: ChannelType.GuildCategory,
          position: 3,
          reason,
        });
        if (communityCategory.created) created.push('Catégorie 💬・COMMUNAUTÉ');

        const welcome = await findOrCreateChannel(ctx.guild, '👋・vortex-bienvenue', {
          type: ChannelType.GuildText,
          parent: communityCategory.channel.id,
          topic: 'Messages de bienvenue',
          reason,
        });
        if (welcome.created) created.push('👋・vortex-bienvenue');
        ctx.cfg.welcome.channelId = welcome.channel.id;
        ctx.cfg.welcome.enabled = true;

        const goodbye = await findOrCreateChannel(ctx.guild, '🚪・vortex-depart', {
          type: ChannelType.GuildText,
          parent: communityCategory.channel.id,
          topic: 'Messages de départ',
          reason,
        });
        if (goodbye.created) created.push('🚪・vortex-depart');
        ctx.cfg.goodbye.channelId = goodbye.channel.id;
        ctx.cfg.goodbye.enabled = true;

        const suggestions = await findOrCreateChannel(ctx.guild, '💡・vortex-suggestions', {
          type: ChannelType.GuildText,
          parent: communityCategory.channel.id,
          topic: 'Suggestions des membres',
          reason,
        });
        if (suggestions.created) created.push('💡・vortex-suggestions');
        ctx.cfg.suggestions.channelId = suggestions.channel.id;

        let panelMessage = null;
        if (ctx.cfg.tickets.panelMessageId) {
          panelMessage = await panel.channel.messages.fetch(ctx.cfg.tickets.panelMessageId).catch(() => null);
        }
        if (!panelMessage) {
          panelMessage = await panel.channel.send(comp.payload(tickets.buildPanel()));
          ctx.cfg.tickets.panelMessageId = panelMessage.id;
          steps.push('Panneau de tickets publié');
        } else {
          steps.push('Panneau de tickets déjà présent');
        }

        // Un salon de journal par type d'événement (messages, vocal, rôles...).
        logChannels = await require('../core/logs').ensureChannels(ctx.guild, ctx.cfg).catch(() => []);
        if (logChannels.length) steps.push(`${logChannels.length} salon(s) de journal créé(s)`);

        ctx.cfg.security.antispam.enabled = true;
        ctx.cfg.security.antiinvite.enabled = true;

        db.save();

        steps.push(`Journal général : <#${logs.channel.id}>`);
        steps.push(`Journal de sécurité : <#${securityLogs.channel.id}>`);
        steps.push(`Journal des tickets : <#${ticketLogs.channel.id}>`);
        steps.push(`Honeypot : <#${honeypot.channel.id}>`);
        steps.push(`Bienvenue : <#${welcome.channel.id}> - Départ : <#${goodbye.channel.id}>`);
        steps.push(`Suggestions : <#${suggestions.channel.id}>`);
        steps.push(`Tickets : <#${panel.channel.id}>`);
        steps.push('Anti-spam et anti-invitation activés');
      } catch (error) {
        return ctx.fail('Configuration impossible', `Discord a refusé une étape.\n\`\`\`${String(error.message ?? error).slice(0, 300)}\`\`\``);
      }

      const fixes = [];
      if (!ctx.cfg.security.antiraid.enabled) fixes.push('`+antiraid on` pour surveiller les raids');
      if (!ctx.cfg.security.antilink.enabled) fixes.push('`+antilink on` pour filtrer les liens');

      return ctx.ok('Configuration terminée', cut(steps.map((step) => `- ${step}`).join('\n'), MAX_TEXT), [
        { name: 'Éléments créés', value: created.length ? created.join(', ') : 'Aucun, tout existait déjà' },
        {
          name: 'Journaux',
          value: logChannels.length
            ? `${logChannels.length} salon(s) créé(s) : ${logChannels.map((channel) => `<#${channel.id}>`).join(' · ')}`
            : 'Tous les salons de journal existent déjà.',
        },
        { name: 'Étapes suivantes', value: fixes.length ? fixes.join(' - ') : '`+config` pour vérifier, `+setup verify` pour contrôler' },
        { name: 'Contrôle', value: '`+setup verify` liste les permissions et modules manquants.' },
      ]);
    },
  },
  {
    name: 'config',
    category: 'administration',
    description: 'Consulter et modifier la configuration du serveur',
    usage: '+config [get <clé>|set <clé> <valeur>|reset <clé>|export|import confirmer]',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const config = ctx.cfg;
      const sub = (ctx.args[0] || '').toLowerCase();

      // Sans argument : configuration par menus de sélection.
      if (!sub || sub === 'menu') return configMenu.open(ctx);

      if (sub === 'get') {
        const key = (ctx.args[1] || '').toLowerCase();
        const definition = CONFIG_KEYS[key];
        if (!definition) {
          return ctx.fail('Clé inconnue', `Clés disponibles :\n${listKeys()}`);
        }

        return ctx.secure('Valeur de configuration', null, [
          { name: 'Clé', value: `\`${key}\`` },
          { name: 'Réglage', value: definition.label },
          { name: 'Valeur', value: formatValue(definition, pathGet(config, definition.path)) },
          { name: 'Modifier', value: `\`+config set ${key} <valeur>\`` },
        ]);
      }

      if (sub === 'set') {
        const key = (ctx.args[1] || '').toLowerCase();
        const definition = CONFIG_KEYS[key];
        if (!definition) {
          return ctx.fail('Clé inconnue', `Clés disponibles :\n${listKeys()}`);
        }

        const raw = ctx.args.slice(2).join(' ').trim();
        if (!raw) {
          return ctx.fail('Valeur manquante', `Format : \`+config set ${key} <${CONFIG_TYPES[definition.type]}>\``);
        }

        let value = null;

        if (definition.type === 'boolean') {
          value = toggleValue(raw);
          if (value === null) {
            return ctx.fail('Valeur invalide', `Utilise \`on\` ou \`off\` pour \`${key}\`.`);
          }
        } else if (definition.type === 'number') {
          value = Number.parseInt(raw, 10);
          if (!Number.isFinite(value)) {
            return ctx.fail('Valeur invalide', `\`${key}\` attend un nombre entre ${definition.min} et ${definition.max}.`);
          }
          if (value < definition.min || value > definition.max) {
            return ctx.fail('Valeur hors limites', `\`${key}\` doit rester entre ${definition.min} et ${definition.max}.`);
          }
        } else if (definition.type === 'channel') {
          const channel = resolveChannel(ctx.message, raw);
          if (!channel) {
            return ctx.fail('Salon introuvable', 'Mentionne un salon valide ou fournis son identifiant.');
          }
          value = channel.id;
        } else if (definition.type === 'role') {
          const { role } = resolveRole(ctx.message, [raw]);
          if (!role) {
            return ctx.fail('Rôle introuvable', 'Mentionne un rôle valide ou fournis son identifiant.');
          }
          value = role.id;
        } else {
          value = cut(raw, 200);
          if (key === 'vanity.code') {
            value = value
              .replace(/^(https?:\/\/)?(discord\.gg|discord\.me|discordapp\.com\/invite)\//i, '')
              .replace(/\s+/g, '');
          }
        }

        pathSet(config, definition.path, value);
        if (key === 'bienvenue.salon' && !config.welcome.enabled) config.welcome.enabled = true;
        if (key === 'depart.salon' && !config.goodbye.enabled) config.goodbye.enabled = true;
        db.save();

        return ctx.secure('Configuration mise à jour', null, [
          { name: 'Clé', value: `\`${key}\`` },
          { name: 'Réglage', value: definition.label },
          { name: 'Nouvelle valeur', value: formatValue(definition, value) },
          { name: 'Contrôle', value: `\`+config get ${key}\`` },
        ]);
      }

      if (sub === 'reset') {
        const key = (ctx.args[1] || '').toLowerCase();
        const definition = CONFIG_KEYS[key];
        if (!definition) {
          return ctx.fail('Clé inconnue', `Clés disponibles :\n${listKeys()}`);
        }

        const defaults = db.defaultGuildConfig();
        const defaultValue = pathGet(defaults, definition.path) ?? null;
        pathSet(config, definition.path, defaultValue);
        db.save();

        return ctx.ok('Réglage réinitialisé', null, [
          { name: 'Clé', value: `\`${key}\`` },
          { name: 'Valeur par défaut', value: formatValue(definition, defaultValue) },
        ]);
      }

      if (sub === 'export') {
        const data = exportableConfig(ctx.cfg);
        const fileName = `vortex-settings-${ctx.guild.id}.json`;
        const payload = {
          version: 1,
          guildId: ctx.guild.id,
          guildName: ctx.guild.name,
          exportedAt: new Date().toISOString(),
          settings: data,
        };
        const buffer = Buffer.from(JSON.stringify(payload, null, 2), 'utf8');

        const container = comp.panel({
          eyebrow: 'Administration',
          title: 'Export de configuration',
          body: 'Le fichier contient les réglages des modules, sans les sanctions, les tickets ouverts ni les participations en cours.',
          fields: [
            { name: 'Serveur', value: ctx.guild.name },
            { name: 'Fichier', value: fileName },
            { name: 'Taille', value: `${Math.max(1, Math.round(Buffer.byteLength(buffer) / 1024))} Ko` },
          ],
          files: [comp.file(`attachment://${fileName}`)],
          footer: 'Réglages exportés',
          color: COLORS.primary,
        });

        await ctx.channel.send(withFile(container, buffer, fileName));
        return null;
      }

      if (sub === 'import') {
        if ((ctx.args[1] || '').toLowerCase() !== 'confirmer') {
          return ctx.warn('Confirmation requise', 'L’import remplace les réglages actuels.\nJoins le fichier JSON puis écris `+config import confirmer`.');
        }

        const attachment = ctx.message.attachments.first();
        if (!attachment) {
          return ctx.fail('Fichier manquant', 'Joins le fichier JSON exporté par `+config export`.');
        }
        if (attachment.size > MAX_IMPORT_BYTES) {
          return ctx.fail('Fichier trop lourd', 'La limite est de 2 Mo.');
        }

        let parsed = null;
        try {
          const response = await fetch(attachment.url);
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          parsed = JSON.parse(await response.text());
        } catch (error) {
          return ctx.fail('Lecture impossible', `Le fichier n’est pas un JSON valide.\n\`\`\`${String(error.message ?? error).slice(0, 200)}\`\`\``);
        }

        const settings = parsed?.settings ?? parsed?.config ?? parsed;
        if (!settings || typeof settings !== 'object' || Array.isArray(settings)) {
          return ctx.fail('Structure invalide', 'Le fichier doit contenir un objet `settings`.');
        }

        const roots = Object.keys(settings);
        const unknown = roots.filter((root) => !ALLOWED_ROOTS.has(root));
        if (!roots.length || unknown.length) {
          return ctx.fail('Structure invalide', unknown.length
            ? `Clés non reconnues : ${unknown.slice(0, 10).join(', ')}.`
            : 'Le fichier ne contient aucun réglage.');
        }

        applyConfig(ctx.cfg, settings);
        db.save();

        return ctx.ok('Configuration importée', null, [
          { name: 'Modules importés', value: `${roots.length}` },
          { name: 'Modules', value: cut(roots.join(', '), 500) },
          { name: 'Contrôle', value: '`+config` et `+setup verify`' },
        ]);
      }

      const openTickets = Object.keys(config.tickets.open ?? {}).length;
      const backups = (config.backups ?? []).length;
      const words = config.security.words ?? { enabled: false, entries: [] };

      return ctx.reply(
        comp.panel({
          eyebrow: 'Administration',
          title: 'Configuration du serveur',
          body: `Préfixe \`${ctx.prefix}\` ${comp.note('· toutes les commandes passent par lui')}`,
          fields: [
            {
              name: 'Journaux',
              value: `Général : ${channelText(config.logs.channelId)}\nSécurité : ${channelText(config.logs.securityChannelId)}`,
            },
            {
              name: 'Tickets',
              value: `${config.tickets.categoryId ? 'Catégorie configurée' : 'Catégorie absente'} · ${openTickets} ouvert(s)\nSupport : ${roleText(config.tickets.supportRoleId)}\nPanneau : ${channelText(config.tickets.panelChannelId)}\nNotes : ${config.tickets.ratings.enabled ? 'activées' : 'désactivées'}`,
            },
            {
              name: 'Communauté',
              value: `Bienvenue : ${config.welcome.enabled ? `vers ${channelText(config.welcome.channelId)}` : 'désactivée'}\nDépart : ${config.goodbye.enabled ? `vers ${channelText(config.goodbye.channelId)}` : 'désactivé'}\nAutorole : ${config.autorole.enabled ? `${config.autorole.roles.length} rôle(s)` : 'désactivé'}\nRôles par bouton : ${config.reactionRoles.length} panneau(x)\nRéponses automatiques : ${config.autoresponders.length}`,
            },
            {
              name: 'Automatisations',
              value: `Messages programmés : ${config.schedules.length}\nRôles de statut : ${config.statusRoles.entries.length} configuration(s)\nSuggestions : ${config.suggestions.channelId ? `<#${config.suggestions.channelId}>` : 'non configurées'}\nVanity : ${config.vanity.code ? `discord.gg/${config.vanity.code} · verrou ${config.vanity.lock ? 'actif' : 'inactif'}` : 'non enregistrée'}`,
            },
            {
              name: 'Protections',
              value: `Anti-raid ${state(config.security.antiraid.enabled)} · Anti-spam ${state(config.security.antispam.enabled)}\nAnti-liens ${state(config.security.antilink.enabled)} · Anti-invitation ${state(config.security.antiinvite.enabled)}\nMots interdits : ${words.entries.length} (${words.enabled ? 'actif' : 'inactif'})`,
            },
            {
              name: 'Données',
              value: `Sanctions enregistrées : ${config.cases.entries.length}\nSauvegardes : ${backups}/${MAX_BACKUPS}`,
            },
          ],
          footer: '+config get|set|reset <clé> · +config export',
          color: COLORS.base,
        }),
      );
    },
  },
  {
    name: 'setlogs',
    category: 'administration',
    description: 'Configurer le salon de journal',
    usage: '+setlogs <#salon|off|view|test>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const input = (ctx.args[0] || '').toLowerCase();
      const config = ctx.cfg;

      if (['view', 'status', 'etat', 'état'].includes(input)) {
        const channel = config.logs.channelId ? ctx.guild.channels.cache.get(config.logs.channelId) : null;
        const securityChannel = config.logs.securityChannelId ? ctx.guild.channels.cache.get(config.logs.securityChannelId) : null;
        const dedicated = Object.values(config.logs.channels ?? {}).filter(Boolean).length;

        return ctx.reply(
          comp.panel({
            eyebrow: 'Administration',
            title: 'Journaux des événements',
            body: 'Le journal général reçoit les événements sans salon dédié.',
            fields: [
              { name: 'Journal général', value: `${channelText(config.logs.channelId)} ${channel?.isSendable?.() ? '' : comp.note('· inaccessible')}` },
              { name: 'Journal de sécurité', value: config.logs.securityChannelId ? `${channelText(config.logs.securityChannelId)} ${securityChannel?.isSendable?.() ? '' : comp.note('· inaccessible')}` : 'Utilise le journal général' },
              { name: 'Salons dédiés', value: `${dedicated}/12 types configurés` },
              { name: 'Types disponibles', value: 'Messages, vocal, rôles, salons, pseudonymes, membres, serveur, commandes, invitations, sanctions, tickets, automod' },
              { name: 'Configurer', value: '`+setlogs #salon` · `+setlogs securite #salon` · `+setlogs off` · `+setlogs test`' },
              { name: 'Un salon par type', value: '`+logs` : choisis un type dans le menu et donne-lui son salon.' },
            ],
            footer: 'Un seul salon reste possible avec +setlogs',
            color: COLORS.base,
          }),
        );
      }

      if (['securite', 'sécurité', 'security'].includes(input)) {
        const channel = resolveChannel(ctx.message, ctx.args[1]);
        if (!channel?.isSendable?.()) {
          return ctx.fail('Salon introuvable', 'Mentionne un salon textuel où j’ai la permission d’écrire.\n`+setlogs securite #journal-securite`');
        }

        config.logs.securityChannelId = channel.id;
        db.save();

        return ctx.ok('Journal de sécurité configuré', null, [
          { name: 'Salon', value: `<#${channel.id}>` },
          { name: 'Contenu', value: 'Alertes anti-raid, anti-spam, anti-liens, anti-invitation et honeypot' },
        ]);
      }

      if (input === 'test') {
        if (!config.logs.channelId) {
          return ctx.fail('Journal non configuré', 'Définis-le avec `+setlogs #salon`.');
        }

        const channel = ctx.guild.channels.cache.get(config.logs.channelId);
        if (!channel?.isSendable?.()) {
          return ctx.fail('Journal inaccessible', 'Vérifie que le salon existe et que j’ai le droit d’y écrire.');
        }

        await channel.send(
          comp.payload(
            comp.panel({
              eyebrow: 'Journal',
              title: 'Test du journal',
              body: `Ce message confirme que le journal est correctement configuré par ${ctx.author.username}.`,
              footer: 'Test demandé depuis +setlogs',
              color: COLORS.primary,
            }),
          ),
        ).catch(() => null);

        return ctx.ok('Test envoyé', `Un panneau de contrôle a été publié dans <#${channel.id}>.`);
      }

      if (['off', 'aucun', 'none', 'disable'].includes(input)) {
        config.logs.channelId = null;
        config.logs.securityChannelId = null;
        db.save();
        return ctx.ok('Journaux désactivés', 'Aucune sanction ni alerte ne sera envoyée dans un salon.');
      }

      const channel = resolveChannel(ctx.message, ctx.args[0]);
      if (!channel?.isSendable?.()) {
        return ctx.fail('Salon introuvable', 'Mentionne un salon textuel où j’ai la permission d’écrire.\n`+setlogs #journal`');
      }

      config.logs.channelId = channel.id;
      db.save();

      return ctx.ok('Journal configuré', null, [
        { name: 'Salon', value: `<#${channel.id}>` },
        { name: 'Contenu', value: 'Sanctions, alertes de sécurité et tickets fermés' },
        { name: 'Vérifier', value: '`+setlogs test`' },
      ]);
    },
  },
  {
    name: 'backup',
    category: 'administration',
    description: 'Sauvegarder et restaurer la configuration du serveur',
    usage: '+backup [create|list|restore <id> confirmer|delete <id> confirmer|export <id>]',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const config = ctx.cfg;
      config.backups = config.backups ?? [];
      const sub = (ctx.args[0] || '').toLowerCase();

      if (sub === 'list') {
        if (!config.backups.length) {
          return ctx.info('Aucune sauvegarde', 'Utilise `+backup create [libellé]` pour en créer une.');
        }

        const body = cut(
          config.backups
            .slice()
            .sort((a, b) => b.createdAt - a.createdAt)
            .map((entry) => `**${entry.id}** - ${entry.label || 'Sans libellé'}\n${formatTimestamp(entry.createdAt)} - ${Math.max(1, Math.round((entry.size ?? 0) / 1024))} Ko${entry.authorId ? ` - <@${entry.authorId}>` : ''}`)
            .join('\n\n'),
          MAX_TEXT,
        );

        return ctx.info('Sauvegardes disponibles', body, [
          { name: 'Total', value: `${config.backups.length}/${MAX_BACKUPS}` },
          { name: 'Restaurer', value: '`+backup restore <id> confirmer`' },
          { name: 'Exporter', value: '`+backup export <id>`' },
        ]);
      }

      if (sub === 'restore') {
        const id = (ctx.args[1] || '').trim();
        const confirmed = (ctx.args[2] || '').toLowerCase() === 'confirmer';
        if (!id) return ctx.fail('Identifiant manquant', 'Utilise `+backup restore <id> confirmer`.');

        const entry = config.backups.find((item) => item.id === id);
        if (!entry) return ctx.fail('Sauvegarde introuvable', 'Vérifie la liste avec `+backup list`.');

        if (!confirmed) {
          return ctx.warn('Confirmation requise', `La restauration de **${id}** remplace la configuration actuelle. Les sanctions et tickets ouverts sont conservés.\nÉcris \`+backup restore ${id} confirmer\` pour appliquer.`);
        }

        applyConfig(config, entry.data);
        db.save();

        return ctx.ok('Sauvegarde restaurée', null, [
          { name: 'Sauvegarde', value: `${entry.id} - ${entry.label || 'Sans libellé'}` },
          { name: 'Date', value: formatTimestamp(entry.createdAt) },
          { name: 'Contrôle', value: '`+config` et `+setup verify`' },
        ]);
      }

      if (sub === 'delete') {
        const id = (ctx.args[1] || '').trim();
        const confirmed = (ctx.args[2] || '').toLowerCase() === 'confirmer';
        if (!id) return ctx.fail('Identifiant manquant', 'Utilise `+backup delete <id> confirmer`.');

        const entry = config.backups.find((item) => item.id === id);
        if (!entry) return ctx.fail('Sauvegarde introuvable', 'Vérifie la liste avec `+backup list`.');
        if (!confirmed) {
          return ctx.warn('Confirmation requise', `Écris \`+backup delete ${id} confirmer\` pour supprimer cette sauvegarde.`);
        }

        config.backups = config.backups.filter((item) => item.id !== id);
        db.save();

        return ctx.ok('Sauvegarde supprimée', `La sauvegarde ${id} a été retirée.`);
      }

      if (sub === 'export') {
        const id = (ctx.args[1] || '').trim();
        const entry = config.backups.find((item) => item.id === id);
        if (!entry) return ctx.fail('Sauvegarde introuvable', 'Vérifie la liste avec `+backup list`.');

        const fileName = `vortex-backup-${entry.id}.json`;
        const buffer = Buffer.from(JSON.stringify(entry.data, null, 2), 'utf8');
        const container = comp.panel({
          eyebrow: 'Administration',
          title: 'Export de sauvegarde',
          body: `Configuration sauvegardée le ${formatTimestamp(entry.createdAt)}.`,
          fields: [
            { name: 'Sauvegarde', value: entry.id },
            { name: 'Fichier', value: fileName },
          ],
          files: [comp.file(`attachment://${fileName}`)],
          footer: 'Sauvegarde exportée',
          color: COLORS.primary,
        });

        await ctx.channel.send(withFile(container, buffer, fileName));
        return null;
      }

      if (sub && sub !== 'create') {
        return ctx.info('Sauvegardes', null, [
          { name: 'Créer', value: '`+backup create [libellé]`' },
          { name: 'Lister', value: '`+backup list`' },
          { name: 'Restaurer', value: '`+backup restore <id> confirmer`' },
          { name: 'Exporter', value: '`+backup export <id>`' },
          { name: 'Supprimer', value: '`+backup delete <id> confirmer`' },
        ]);
      }

      const label = ctx.args.slice(1).join(' ').trim() || 'Sauvegarde manuelle';
      const data = exportableConfig(config);

      while (config.backups.length >= MAX_BACKUPS) config.backups.shift();

      const entry = {
        id: `bk${randomId()}`,
        label: cut(label, 60),
        createdAt: Date.now(),
        authorId: ctx.author.id,
        size: Buffer.byteLength(JSON.stringify(data)),
        data,
      };

      config.backups.push(entry);
      db.save();

      const fileName = `vortex-backup-${entry.id}.json`;
      const buffer = Buffer.from(JSON.stringify(data, null, 2), 'utf8');
      const container = comp.panel({
        eyebrow: 'Administration',
        title: 'Sauvegarde créée',
        body: 'Le fichier contient les réglages des modules, sans les sanctions, les tickets ouverts ni les participations en cours.',
        fields: [
          { name: 'Sauvegarde', value: entry.id },
          { name: 'Libellé', value: entry.label },
          { name: 'Date', value: formatTimestamp(entry.createdAt) },
          { name: 'Taille', value: `${Math.max(1, Math.round(Buffer.byteLength(buffer) / 1024))} Ko` },
          { name: 'Sauvegardes stockées', value: `${config.backups.length}/${MAX_BACKUPS}` },
        ],
        files: [comp.file(`attachment://${fileName}`)],
        footer: 'Sauvegarde enregistrée',
        color: COLORS.primary,
      });

      await ctx.channel.send(withFile(container, buffer, fileName));
      return null;
    },
  },
  {
    name: 'embed',
    category: 'administration',
    description: 'Publier un message mis en forme dans un salon',
    usage: '+embed <#salon|ici|preview> Titre | Description | [#couleur] | [pied de page]',
    userPerms: ['ManageMessages'],
    botPerms: ['SendMessages'],
    async execute(ctx) {
      if (!ctx.args.length) {
        return ctx.reply(
          comp.panel({
            eyebrow: 'Administration',
            title: 'Publier un message',
            body: 'Écris le titre puis la description. Les retours à la ligne sont conservés.',
            fields: [
              { name: 'Format', value: '`+embed #salon Titre | Description | #8b5cf6 | pied de page`' },
              { name: 'Lignes', value: 'Un vrai retour à la ligne est gardé. Le code `\\n` marche aussi.' },
              { name: 'Séparateur', value: 'Le `|` sépare le titre, la description, la couleur et le pied de page.' },
              { name: 'Couleur', value: 'Hexadécimal `#8b5cf6` ou `0x8b5cf6`' },
              { name: 'Aperçu', value: '`+embed preview Titre | Description`' },
              { name: 'Sans séparateur', value: 'La première ligne sert de titre, les suivantes de description.' },
            ],
            footer: 'Seuls le titre et la description sont obligatoires',
            color: COLORS.base,
          }),
        );
      }

      const source = String(ctx.rawArgs ?? ctx.args.join(' ')).trim();
      const headMatch = source.match(/^(\S+)\s*([\s\S]*)$/);
      const sub = (headMatch?.[1] ?? '').toLowerCase();
      const rest = headMatch?.[2] ?? '';
      const isPreview = sub === 'preview' || sub === 'apercu' || sub === 'aperçu';

      const channel = isPreview ? ctx.channel : resolveChannel(ctx.message, sub);

      if (!channel?.isSendable?.()) {
        return ctx.fail('Salon introuvable', 'Mentionne un salon textuel, écris `ici` ou utilise `preview`.\n`+embed #annonces Titre | Description | #8b5cf6`');
      }

      const blocks = rest.split('|');
      let title = '';
      let description = '';
      let colorInput = '';
      let footer = '';

      if (blocks.length >= 2) {
        title = singleLine(blocks[0], 200);
        description = truncateText(cleanText(blocks[1]), 3000);
        colorInput = cleanText(blocks[2] ?? '');
        footer = singleLine(blocks[3], 200);
      } else {
        // Sans séparateur : la première ligne sert de titre, le reste de description.
        const lines = cleanText(rest).split('\n');
        title = singleLine(lines[0], 200);
        description = truncateText(cleanText(lines.slice(1).join('\n')), 3000);
      }

      if (!title || !description) {
        return ctx.fail('Contenu incomplet', 'Format attendu :\n`+embed #salon Titre | Description | #8b5cf6 | pied de page`\nSeuls le titre et la description sont obligatoires.');
      }

      const color = parseColor(colorInput) ?? COLORS.primary;
      const container = comp.panel({
        title,
        body: description,
        footer: footer || `Publié par ${ctx.author.username}`,
        color,
      });

      try {
        const message = await channel.send(comp.payload(container));
        return ctx.ok(isPreview ? 'Aperçu publié' : 'Message publié', null, [
          { name: 'Salon', value: `<#${channel.id}>` },
          { name: 'Titre', value: title },
          { name: 'Couleur', value: `#${color.toString(16).padStart(6, '0')}` },
          { name: 'Message', value: `[Accéder au message](https://discord.com/channels/${ctx.guild.id}/${channel.id}/${message.id})` },
        ]);
      } catch (error) {
        return ctx.fail('Publication impossible', `Discord a refusé l’envoi.\n\`\`\`${String(error.message ?? error).slice(0, 300)}\`\`\``);
      }
    },
  },
  {
    name: 'giveaway',
    category: 'administration',
    description: 'Organiser et gérer des concours',
    usage: '+giveaway <start <durée> <gagnants> <prix> [--salon #salon]|end <id>|reroll <id>|list|delete <id> confirmer|stats>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const config = ctx.cfg.giveaways;
      const sub = (ctx.args[0] || '').toLowerCase();

      if (!sub || sub === 'help' || sub === 'aide') {
        return ctx.reply(
          comp.panel({
            eyebrow: 'Administration',
            title: 'Concours',
            body: 'Un concours se termine seul à la date prévue. Les membres participent avec un bouton.',
            fields: [
              { name: 'Lancer', value: '`+giveaway start 1h 1 Nitro Classic`' },
              { name: 'Salon ciblé', value: '`+giveaway start 2h 3 Prix --salon #annonces`' },
              { name: 'Gérer', value: '`+giveaway end gw1` · `+giveaway reroll gw1` · `+giveaway delete gw1 confirmer`' },
              { name: 'Consulter', value: '`+giveaway list` · `+giveaway stats`' },
              { name: 'Limites', value: 'Durée maximale 7 jours, 1 à 20 gagnants.' },
            ],
            footer: 'Préfixe + sur toutes les commandes',
            color: COLORS.base,
          }),
        );
      }

      if (sub === 'start') {
        const rest = ctx.args.slice(1);
        let targetChannel = ctx.channel;
        const channelIndex = rest.findIndex((arg) => arg === '--salon' || arg === '--channel');

        if (channelIndex !== -1) {
          const resolved = resolveChannel(ctx.message, rest[channelIndex + 1]);
          if (!resolved?.isSendable?.()) {
            return ctx.fail('Salon introuvable', 'Indique un salon textuel accessible après `--salon`.\n`+giveaway start 1h 1 Prix --salon #annonces`');
          }
          targetChannel = resolved;
          rest.splice(channelIndex, 2);
        }

        const duration = parseDuration(rest[0]);
        const winnerCount = Number.parseInt(rest[1], 10);
        const prize = rest.slice(2).join(' ').trim();

        if (!duration || !prize) {
          return ctx.fail('Paramètres invalides', 'Format : `+giveaway start 1h 1 Nitro Classic` ou `+giveaway start 30m 2 Prix --salon #annonces`.');
        }
        if (duration > MAX_GIVEAWAY) {
          return ctx.fail('Durée trop longue', 'La durée maximale d’un concours est de 7 jours.');
        }
        if (!Number.isFinite(winnerCount) || winnerCount < 1 || winnerCount > 20) {
          return ctx.fail('Gagnants invalides', 'Indique un nombre de gagnants entre 1 et 20.');
        }

        config.counter += 1;
        const id = `gw${config.counter}`;

        const giveaway = {
          id,
          channelId: targetChannel.id,
          messageId: null,
          prize: cut(prize, 200),
          winnerCount,
          hostId: ctx.author.id,
          hostTag: ctx.author.tag,
          participants: [],
          winners: [],
          ended: false,
          createdAt: Date.now(),
          endsAt: Date.now() + duration,
        };

        let message = null;
        try {
          message = await targetChannel.send(comp.payload(giveaways.buildPanel(giveaway)));
        } catch (error) {
          return ctx.fail('Lancement impossible', `Discord a refusé la publication.\n\`\`\`${String(error.message ?? error).slice(0, 300)}\`\`\``);
        }

        giveaway.messageId = message.id;
        config.entries.push(giveaway);
        db.save();
        giveaways.schedule(ctx.client, ctx.guild.id, giveaway);

        return ctx.ok('Concours lancé', null, [
          { name: 'Identifiant', value: id },
          { name: 'Prix', value: giveaway.prize },
          { name: 'Salon', value: `<#${targetChannel.id}>` },
          { name: 'Gagnants', value: `${winnerCount}` },
          { name: 'Fin', value: `${formatTimestamp(giveaway.endsAt, 'R')} (${formatDuration(duration)})` },
        ]);
      }

      if (sub === 'end' || sub === 'reroll') {
        const id = (ctx.args[1] || '').trim();
        if (!id) return ctx.fail('Identifiant manquant', `Utilise \`+giveaway ${sub} <id>\`.`);

        const result = await giveaways.endGiveaway(ctx.client, ctx.guild.id, id, { reroll: sub === 'reroll' });
        if (!result.ok) return ctx.fail('Action impossible', result.message);

        return ctx.ok(sub === 'end' ? 'Concours terminé' : 'Tirage relancé', null, [
          { name: 'Identifiant', value: id },
          { name: 'Gagnant(s)', value: result.winners?.length ? result.winners.map((winner) => `<@${winner}>`).join(', ') : 'Aucun' },
        ]);
      }

      if (sub === 'delete') {
        const id = (ctx.args[1] || '').trim();
        const confirmed = (ctx.args[2] || '').toLowerCase() === 'confirmer';
        if (!id) return ctx.fail('Identifiant manquant', 'Utilise `+giveaway delete <id> confirmer`.');

        const entry = config.entries.find((item) => item.id === id);
        if (!entry) return ctx.fail('Concours introuvable', 'Vérifie la liste avec `+giveaway list`.');

        if (!confirmed) {
          return ctx.warn('Confirmation requise', `Le concours **${id}** et son message seront supprimés.\nÉcris \`+giveaway delete ${id} confirmer\`.`);
        }

        const channel = ctx.guild.channels.cache.get(entry.channelId);
        if (channel) {
          const message = await channel.messages.fetch(entry.messageId).catch(() => null);
          if (message) await message.delete().catch(() => null);
        }

        config.entries = config.entries.filter((item) => item.id !== id);
        db.save();

        return ctx.ok('Concours supprimé', null, [
          { name: 'Identifiant', value: id },
          { name: 'Prix', value: entry.prize },
        ]);
      }

      if (sub === 'stats') {
        const total = config.entries.length;
        const active = config.entries.filter((entry) => !entry.ended).length;
        const participants = config.entries.reduce(
          (sum, entry) => sum + new Set(entry.participants ?? []).size,
          0,
        );

        return ctx.info('Statistiques des concours', null, [
          { name: 'Total', value: `${total}` },
          { name: 'En cours', value: `${active}` },
          { name: 'Terminés', value: `${total - active}` },
          { name: 'Participations cumulées', value: `${participants}` },
        ]);
      }

      if (sub === 'list') {
        const active = config.entries.filter((entry) => !entry.ended);
        if (!active.length) {
          return ctx.info('Aucun concours actif', 'Utilise `+giveaway start 1h 1 Prix` pour en lancer un.');
        }

        const body = cut(
          active
            .map((entry) => `**${entry.id}** - ${entry.prize}\n<#${entry.channelId}> - fin ${formatTimestamp(entry.endsAt, 'R')} - ${new Set(entry.participants).size} participant(s) - ${entry.winnerCount} gagnant(s)`)
            .join('\n\n'),
          MAX_TEXT,
        );

        return ctx.info('Concours actifs', body, [
          { name: 'Terminer', value: '`+giveaway end <id>`' },
          { name: 'Supprimer', value: '`+giveaway delete <id> confirmer`' },
        ]);
      }

      return ctx.fail('Sous-commande inconnue', 'Utilise `start`, `end`, `reroll`, `list`, `delete` ou `stats`.');
    },
  },
  {
    name: 'vanity',
    category: 'administration',
    description: 'Suivre et protéger la vanity du serveur',
    usage: '+vanity [status|code <code>|lock on|off|check]',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const config = ctx.cfg.vanity;
      const sub = (ctx.args[0] || '').toLowerCase();

      if (sub === 'lock') {
        const value = toggleValue(ctx.args[1]);
        if (value === null) return ctx.fail('Valeur invalide', 'Utilise `+vanity lock on` ou `+vanity lock off`.');

        config.lock = value;
        if (config.lock && !config.code) config.code = ctx.guild.vanityURLCode ?? null;
        db.save();

        return ctx.ok(`Verrou ${config.lock ? 'activé' : 'désactivé'}`, config.lock
          ? 'Tout changement de vanity déclenche une alerte dans le journal avec le code attendu. La restauration se fait depuis les paramètres du serveur.'
          : 'Les changements de vanity sont seulement journalisés.', [
          { name: 'Vanity actuelle', value: ctx.guild.vanityURLCode ? `discord.gg/${ctx.guild.vanityURLCode}` : 'Aucune' },
          { name: 'Code attendu', value: config.code ? `discord.gg/${config.code}` : 'Non enregistré' },
        ]);
      }

      if (sub === 'code') {
        const code = (ctx.args[1] || '')
          .trim()
          .replace(/^(https?:\/\/)?(discord\.gg|discord\.me|discordapp\.com\/invite)\//i, '');

        if (!code) return ctx.fail('Code manquant', 'Exemple : `+vanity code rKXyCzt9zQ`.');

        config.code = code;
        db.save();

        return ctx.ok('Vanity enregistrée', `discord.gg/${code}`, [
          { name: 'Verrou', value: config.lock ? 'Actif' : 'Inactif' },
          { name: 'Anti-invitation', value: 'Cette invitation est automatiquement autorisée' },
          { name: 'Contrôle', value: '`+vanity check`' },
        ]);
      }

      if (sub === 'check') {
        const actual = ctx.guild.vanityURLCode ?? null;
        const expected = config.code ?? null;

        if (!expected) {
          return ctx.info('Aucun code enregistré', 'Utilise `+vanity code <code>` pour définir la vanity attendue.');
        }
        if (!actual) {
          return ctx.warn('Vanity indisponible', 'Ce serveur n’a pas de vanity active. Vérifie les paramètres du serveur ou le niveau d’accès requis.');
        }
        if (actual.toLowerCase() === expected.toLowerCase()) {
          return ctx.ok('Vanity conforme', `discord.gg/${actual}`, [
            { name: 'Code attendu', value: `discord.gg/${expected}` },
            { name: 'Verrou', value: config.lock ? 'Actif' : 'Inactif' },
          ]);
        }

        return ctx.warn('Vanity modifiée', `La vanity réelle est **discord.gg/${actual}** alors que le code attendu est **discord.gg/${expected}**.`, [
          { name: 'Verrou', value: config.lock ? 'Actif - une alerte a été journalisée' : 'Inactif' },
          { name: 'Rétablir', value: 'Depuis les paramètres du serveur, puis `+vanity code` pour mettre à jour la référence.' },
        ]);
      }

      const actual = ctx.guild.vanityURLCode ?? null;
      return ctx.info('Vanity du serveur', null, [
        { name: 'Vanity Discord', value: actual ? `discord.gg/${actual}` : 'Aucune vanity active sur ce serveur' },
        { name: 'Code enregistré', value: config.code ? `discord.gg/${config.code}` : 'Non enregistré' },
        { name: 'Verrou', value: config.lock ? 'Actif - alerte en cas de changement' : 'Inactif' },
        { name: 'Conformité', value: actual && config.code ? (actual.toLowerCase() === config.code.toLowerCase() ? 'Conforme' : 'Différente') : 'À vérifier' },
        { name: 'Commandes', value: '`+vanity status|code <code>|lock on|off|check`' },
      ]);
    },
  },
];

module.exports = administration;
