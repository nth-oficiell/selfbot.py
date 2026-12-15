'use strict';

// Commandes de sécurité : protections avancées, analyse de liens, audits et confinement.
const { ChannelType, PermissionFlagsBits, AuditLogEvent } = require('discord.js');
const db = require('../core/database');
const kit = require('../core/extraKit');
const extraGuards = require('../core/extraGuards');

const { panel, requireMember, state, cut, confirmed, resolveChannel } = kit;

const GUARD_DEFAULTS = {
  antiZalgo: { enabled: false, action: 'delete' },
  antiFlood: { enabled: false, maxMessages: 8, seconds: 10, action: 'timeout' },
  antiDuplicate: { enabled: false, maxRepeats: 3, action: 'delete' },
  antiShortLink: { enabled: false, action: 'delete' },
  antiFileExt: {
    enabled: false,
    action: 'delete',
    extensions: ['exe', 'bat', 'cmd', 'scr', 'vbs', 'vbe', 'js', 'jse', 'wsf', 'ps1', 'msi', 'jar', 'lnk', 'hta', 'reg', 'pif', 'com'],
  },
  antiEveryone: { enabled: false, action: 'delete' },
  antiHomoglyph: { enabled: false, action: 'delete' },
  antiInvisible: { enabled: false, action: 'delete' },
  antiNickname: { enabled: false },
};

const ACTIONS = ['delete', 'timeout', 'kick', 'alert'];

function ensureGuards(config) {
  if (!config.security) config.security = {};
  if (!config.security.guards || typeof config.security.guards !== 'object') config.security.guards = {};
  const guards = config.security.guards;
  for (const [key, defaults] of Object.entries(GUARD_DEFAULTS)) {
    if (!guards[key] || typeof guards[key] !== 'object') guards[key] = { ...defaults, ...(defaults.extensions ? { extensions: [...defaults.extensions] } : {}) };
    else {
      for (const [field, value] of Object.entries(defaults)) {
        if (guards[key][field] === undefined) guards[key][field] = Array.isArray(value) ? [...value] : value;
      }
    }
  }
  if (!Array.isArray(guards.trustedRoles)) guards.trustedRoles = [];
  if (!Array.isArray(guards.ignoredChannels)) guards.ignoredChannels = [];
  return guards;
}

function guardFields(rule) {
  return Object.entries(rule)
    .filter(([key]) => key !== 'enabled')
    .map(([key, value]) => ({ name: key, value: Array.isArray(value) ? value.join(', ').slice(0, 200) || 'Aucun' : String(value) }));
}

function simpleGuard(name, key, description) {
  return {
    name,
    category: 'security',
    description,
    usage: `+${name} <on|off|status> [action]`,
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const guards = ensureGuards(ctx.cfg);
      if (!guards[key]) guards[key] = { ...GUARD_DEFAULTS[key] };
      const rule = guards[key];
      const sub = (ctx.args[0] ?? 'status').toLowerCase();
      if (sub === 'status') {
        return ctx.reply(panel({ title: description, fields: [{ name: 'État', value: state(rule.enabled) }, ...guardFields(rule)], footer: 'Sécurité VORTEX' }));
      }
      const parsed = kit.booleanArg(sub);
      if (parsed === null) return ctx.fail('Utilisation incorrecte', `Utilise \`+${name} on\`, \`off\` ou \`status\`.`);
      rule.enabled = parsed;
      const action = (ctx.args[1] ?? '').toLowerCase();
      if (action) {
        if (!ACTIONS.includes(action)) return ctx.fail('Action inconnue', 'Actions possibles : delete, timeout, kick, alert.');
        if (key !== 'antiNickname') rule.action = action;
      }
      db.save();
      return ctx.ok(parsed ? 'Protection activée' : 'Protection désactivée', `${description} : ${state(parsed)}.`, guardFields(rule));
    },
  };
}

function actionName(action) {
  const match = Object.entries(AuditLogEvent ?? {}).find(([, value]) => value === action);
  return match ? match[0] : `Action ${action}`;
}

function reportsOf(ctx) {
  if (!ctx.cfg.reports) ctx.cfg.reports = { enabled: false, channelId: null, counter: 0, entries: [] };
  if (!Array.isArray(ctx.cfg.reports.entries)) ctx.cfg.reports.entries = [];
  return ctx.cfg.reports.entries;
}

async function fetchGuildWebhooks(ctx) {
  const fetched = await ctx.guild.fetchWebhooks?.().catch(() => null);
  return fetched ?? ctx.guild.webhooks?.cache ?? ctx.client.webhooks?.cache ?? null;
}

function everyoneCanView(channel, everyoneId) {
  const overwrite = channel.permissionOverwrites?.cache?.get?.(everyoneId);
  if (overwrite) {
    const allow = typeof overwrite.allow?.has === 'function' ? overwrite.allow.has(PermissionFlagsBits.ViewChannel) : false;
    const deny = typeof overwrite.deny?.has === 'function' ? overwrite.deny.has(PermissionFlagsBits.ViewChannel) : false;
    if (deny) return false;
    if (allow) return true;
  }
  if (typeof channel.permissionsFor === 'function') {
    const perms = channel.permissionsFor(everyoneId);
    if (perms?.has) return perms.has(PermissionFlagsBits.ViewChannel);
  }
  return !overwrite;
}

function everyoneDenied(channel, everyoneId, flag) {
  const overwrite = channel.permissionOverwrites?.cache?.get?.(everyoneId);
  if (!overwrite) return false;
  return Boolean(overwrite.deny?.has?.(flag));
}

const commands = [
  simpleGuard('antizalgo', 'antiZalgo', 'Bloquer les textes zalgo'),
  simpleGuard('antishortlink', 'antiShortLink', 'Bloquer les liens raccourcis'),
  simpleGuard('antieveryone', 'antiEveryone', 'Bloquer les mentions @everyone et @here'),
  simpleGuard('antihomoglyph', 'antiHomoglyph', 'Bloquer les messages mélangeant plusieurs alphabets'),
  simpleGuard('antiinvisible', 'antiInvisible', 'Bloquer les caractères invisibles'),
  simpleGuard('antinickname', 'antiNickname', 'Retirer les pseudos contenant liens ou mentions interdites'),
  {
    name: 'antiflood',
    category: 'security',
    description: 'Bloquer les rafales de messages',
    usage: '+antiflood <on|off|status> [messages] [secondes] [action]',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const rule = ensureGuards(ctx.cfg).antiFlood;
      const sub = (ctx.args[0] ?? 'status').toLowerCase();
      if (sub === 'status') {
        return ctx.reply(panel({ title: 'Protection anti-flood', fields: [{ name: 'État', value: state(rule.enabled) }, ...guardFields(rule)], footer: 'Sécurité VORTEX' }));
      }
      const parsed = kit.booleanArg(sub);
      if (parsed === null) return ctx.fail('Utilisation incorrecte', 'Utilise `+antiflood on 8 10 timeout`.');
      rule.enabled = parsed;
      const max = Number.parseInt(ctx.args[1], 10);
      const seconds = Number.parseInt(ctx.args[2], 10);
      const action = (ctx.args[3] ?? '').toLowerCase();
      if (Number.isFinite(max) && max >= 2) rule.maxMessages = Math.min(50, max);
      if (Number.isFinite(seconds) && seconds >= 1) rule.seconds = Math.min(120, seconds);
      if (action) {
        if (!ACTIONS.includes(action)) return ctx.fail('Action inconnue', 'Actions possibles : delete, timeout, kick, alert.');
        rule.action = action;
      }
      db.save();
      return ctx.ok('Anti-flood modifié', `Anti-flood ${state(rule.enabled)} : ${rule.maxMessages} messages en ${rule.seconds} seconde(s), action ${rule.action}.`);
    },
  },
  {
    name: 'antiduplicate',
    category: 'security',
    description: 'Bloquer les messages répétés à l’identique',
    usage: '+antiduplicate <on|off|status> [répétitions] [action]',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const rule = ensureGuards(ctx.cfg).antiDuplicate;
      const sub = (ctx.args[0] ?? 'status').toLowerCase();
      if (sub === 'status') {
        return ctx.reply(panel({ title: 'Protection anti-doublon', fields: [{ name: 'État', value: state(rule.enabled) }, ...guardFields(rule)], footer: 'Sécurité VORTEX' }));
      }
      const parsed = kit.booleanArg(sub);
      if (parsed === null) return ctx.fail('Utilisation incorrecte', 'Utilise `+antiduplicate on 3 delete`.');
      rule.enabled = parsed;
      const max = Number.parseInt(ctx.args[1], 10);
      const action = (ctx.args[2] ?? '').toLowerCase();
      if (Number.isFinite(max) && max >= 2) rule.maxRepeats = Math.min(10, max);
      if (action) {
        if (!ACTIONS.includes(action)) return ctx.fail('Action inconnue', 'Actions possibles : delete, timeout, kick, alert.');
        rule.action = action;
      }
      db.save();
      return ctx.ok('Anti-doublon modifié', `Anti-doublon ${state(rule.enabled)} : ${rule.maxRepeats} répétition(s), action ${rule.action}.`);
    },
  },
  {
    name: 'antifileext',
    category: 'security',
    description: 'Gérer les extensions de fichiers bloquées',
    usage: '+antifileext <on|off|status|ajouter <ext>|retirer <ext>|reset>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const rule = ensureGuards(ctx.cfg).antiFileExt;
      const sub = (ctx.args[0] ?? 'status').toLowerCase();
      if (sub === 'status') {
        return ctx.reply(panel({ title: 'Fichiers dangereux', fields: [{ name: 'État', value: state(rule.enabled) }, { name: 'Action', value: rule.action }, { name: 'Extensions', value: rule.extensions.join(', ').slice(0, 500) || 'Aucune' }], footer: 'Sécurité VORTEX' }));
      }
      if (['ajouter', 'add'].includes(sub)) {
        const ext = String(ctx.args[1] ?? '').toLowerCase().replace(/^\./, '');
        if (!/^[a-z0-9]{1,10}$/.test(ext)) return ctx.fail('Extension invalide', 'Exemple : `+antifileext ajouter exe`.');
        if (!rule.extensions.includes(ext)) rule.extensions.push(ext);
        db.save();
        return ctx.ok('Extension ajoutée', `Les fichiers \`.${ext}\` seront maintenant bloqués.`, [{ name: 'Extensions', value: rule.extensions.join(', ').slice(0, 400) }]);
      }
      if (['retirer', 'remove', 'delete'].includes(sub)) {
        const ext = String(ctx.args[1] ?? '').toLowerCase().replace(/^\./, '');
        if (!rule.extensions.includes(ext)) return ctx.info('Extension absente', `\`.${ext}\` n’est pas dans la liste.`);
        rule.extensions = rule.extensions.filter((item) => item !== ext);
        db.save();
        return ctx.ok('Extension retirée', `Les fichiers \`.${ext}\` ne sont plus bloqués.`);
      }
      if (sub === 'reset') {
        rule.extensions = [...GUARD_DEFAULTS.antiFileExt.extensions];
        db.save();
        return ctx.ok('Liste réinitialisée', 'Les extensions par défaut sont de nouveau bloquées.');
      }
      const parsed = kit.booleanArg(sub);
      if (parsed === null) return ctx.fail('Utilisation incorrecte', 'Utilise `+antifileext on`, `off`, `status`, `ajouter exe` ou `retirer exe`.');
      rule.enabled = parsed;
      const action = (ctx.args[1] ?? '').toLowerCase();
      if (action && ACTIONS.includes(action)) rule.action = action;
      db.save();
      return ctx.ok('Protection modifiée', `Fichiers dangereux : ${state(parsed)}.`, [{ name: 'Extensions', value: rule.extensions.join(', ').slice(0, 400) }]);
    },
  },
  {
    name: 'guardalerts',
    category: 'security',
    description: 'Définir le salon qui reçoit les alertes des gardes',
    usage: '+guardalerts [#salon|off|status]',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const guards = ensureGuards(ctx.cfg);
      const sub = (ctx.args[0] ?? 'status').toLowerCase();
      if (sub === 'status') {
        return ctx.reply(panel({ title: 'Salon des alertes de garde', fields: [{ name: 'Salon', value: guards.alertChannelId ? `<#${guards.alertChannelId}>` : 'Aucun' }], footer: 'Sécurité VORTEX' }));
      }
      if (['off', 'non', 'aucun', 'retirer'].includes(sub)) {
        guards.alertChannelId = null;
        db.save();
        return ctx.ok('Salon retiré', 'Les alertes des gardes ne sont plus envoyées dans un salon dédié.');
      }
      const channel = resolveChannel(ctx.message, ctx.args[0]);
      if (!channel?.isSendable?.()) return ctx.fail('Salon introuvable', 'Mentionne un salon où je peux écrire.');
      guards.alertChannelId = channel.id;
      db.save();
      return ctx.ok('Salon enregistré', `Les alertes des gardes iront dans <#${channel.id}>.`);
    },
  },
  {
    name: 'trustcheck',
    category: 'security',
    description: 'Vérifier si un membre est de confiance pour les protections',
    usage: '+trustcheck <membre>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const { target, error, member } = await requireMember(ctx);
      if (error) return error;
      const guards = ensureGuards(ctx.cfg);
      const trusted = extraGuards.isTrustedMember(member, ctx.cfg, null);
      const viaRoles = (guards.trustedRoles ?? []).filter((roleId) => member.roles?.cache?.has?.(roleId));
      const staff = require('../core/helpers').isStaff(member);
      return ctx.reply(panel({
        title: 'Vérification de confiance',
        fields: [
          { name: 'Membre', value: `<@${target.id}>` },
          { name: 'De confiance', value: state(trusted) },
          { name: 'Staff', value: state(staff) },
          { name: 'Rôles de confiance', value: viaRoles.length ? viaRoles.map((id) => `<@&${id}>`).join(', ') : 'Aucun' },
          { name: 'Rôles de confiance configurés', value: `${guards.trustedRoles.length}` },
        ],
        footer: 'Sécurité VORTEX',
      }));
    },
  },
  {
    name: 'guardtest',
    category: 'security',
    description: 'Tester les protections sur un texte sans rien envoyer',
    usage: '+guardtest <texte>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const text = ctx.args.join(' ').trim();
      if (!text) return ctx.fail('Texte manquant', 'Utilise `+guardtest achat free nitro http://bit.ly/xxx`.');
      const found = extraGuards.analyzeText(text, ctx.cfg);
      if (!found.length) return ctx.ok('Aucune alerte', 'Ce texte ne déclenche aucune protection activée.', [{ name: 'Texte testé', value: cut(text, 200) }]);
      const lines = found.map((item) => `- **${item.label}** · règle \`${item.rule}\` · action ${item.action}`);
      return ctx.reply(panel({ title: 'Protections déclenchées', body: lines.join('\n'), fields: [{ name: 'Texte testé', value: cut(text, 200) }, { name: 'Détections', value: `${found.length}` }], footer: 'Test des gardes' }));
    },
  },
  {
    name: 'guardstats',
    category: 'security',
    description: 'Afficher les statistiques des protections déclenchées',
    usage: '+guardstats',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const stats = extraGuards.getStats();
      const guards = ensureGuards(ctx.cfg);
      const enabled = Object.entries(GUARD_DEFAULTS).filter(([key]) => guards[key]?.enabled).map(([key]) => key);
      const fields = [{ name: 'Déclenchements depuis le démarrage', value: `${stats.total}` }, { name: 'Gardes actives', value: `${enabled.length} / ${Object.keys(GUARD_DEFAULTS).length}` }];
      for (const [rule, count] of Object.entries(stats.byRule).sort((a, b) => b[1] - a[1]).slice(0, 10)) {
        fields.push({ name: rule, value: `${count}` });
      }
      return ctx.reply(panel({ title: 'Statistiques des gardes', fields, footer: 'Sécurité VORTEX' }));
    },
  },
  {
    name: 'automodcreate',
    category: 'security',
    description: 'Créer une règle de filtrage automatique personnalisée',
    usage: '+automodcreate <motif|regex:motif> [supprimer|timeout|kick|alert]',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const pattern = ctx.args[0];
      if (!pattern) return ctx.fail('Motif manquant', 'Utilise `+automodcreate insulte timeout` ou `+automodcreate regex:https?://\\S+ supprimer`.');
      if (!Array.isArray(ctx.cfg.customAutomodRules)) ctx.cfg.customAutomodRules = [];
      if (ctx.cfg.customAutomodRules.length >= 50) return ctx.fail('Limite atteinte', 'Maximum 50 règles automatiques personnalisées.');
      if (String(pattern).startsWith('regex:')) {
        try {
          new RegExp(String(pattern).slice(6), 'i');
        } catch (error) {
          return ctx.fail('Expression invalide', cut(error.message, 200));
        }
      }
      const actionMap = { supprimer: 'delete', delete: 'delete', timeout: 'timeout', kick: 'kick', alert: 'alert', alerte: 'alert' };
      const action = actionMap[(ctx.args[1] ?? 'supprimer').toLowerCase()] ?? 'delete';
      ctx.cfg.automodRuleCounter = (Number(ctx.cfg.automodRuleCounter) || 0) + 1;
      const rule = { id: ctx.cfg.automodRuleCounter, pattern: String(pattern).slice(0, 200), action, enabled: true, createdAt: Date.now(), createdBy: ctx.author.id };
      ctx.cfg.customAutomodRules.push(rule);
      db.save();
      return ctx.ok('Règle créée', `La règle automatique **#${rule.id}** est active.`, [
        { name: 'Motif', value: `\`${cut(rule.pattern, 120)}\`` },
        { name: 'Action', value: action },
      ]);
    },
  },
  {
    name: 'automoddelete',
    category: 'security',
    description: 'Supprimer une règle de filtrage automatique personnalisée',
    usage: '+automoddelete <numéro>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const id = Number.parseInt(ctx.args[0], 10);
      if (!Number.isFinite(id)) return ctx.fail('Numéro manquant', 'Utilise `+automoddelete 1`.');
      const list = Array.isArray(ctx.cfg.customAutomodRules) ? ctx.cfg.customAutomodRules : [];
      const rule = list.find((entry) => entry.id === id);
      if (!rule) return ctx.fail('Règle introuvable', `Aucune règle automatique #${id}.`);
      ctx.cfg.customAutomodRules = list.filter((entry) => entry.id !== id);
      db.save();
      return ctx.ok('Règle supprimée', `La règle automatique **#${id}** (\`${cut(rule.pattern, 80)}\`) a été supprimée.`);
    },
  },
  {
    name: 'phishscan',
    category: 'security',
    description: 'Analyser un texte ou un lien contre le phishing',
    usage: '+phishscan <texte ou lien>',
    async execute(ctx) {
      const text = ctx.args.join(' ').trim();
      if (!text) return ctx.fail('Texte manquant', 'Colle un message ou un lien à analyser.');
      const found = extraGuards.analyzeText(text, ctx.cfg);
      const links = text.match(/https?:\/\/[^\s<>]+/gi) ?? [];
      const flagged = found.filter((item) => ['antiPhish', 'antiShortLink', 'antiHomoglyph', 'antiInvisible'].includes(item.rule));
      const lines = links.slice(0, 5).map((link) => `- ${extraGuards.isShortLink(link) ? '⚠️' : '•'} ${cut(link, 120)}`);
      const verdict = extraGuards.isPhishText(text) || flagged.length ? 'Suspect' : 'Rien de suspect détecté';
      return ctx.reply(panel({
        title: 'Analyse anti-phishing',
        body: lines.join('\n') || 'Aucun lien trouvé dans le texte.',
        fields: [
          { name: 'Verdict', value: verdict },
          { name: 'Alertes', value: found.length ? found.map((item) => item.label).join(', ') : 'Aucune' },
        ],
        footer: 'Sécurité VORTEX',
      }));
    },
  },
  {
    name: 'unshorten',
    category: 'security',
    description: 'Suivre les redirections d’un lien raccourci',
    usage: '+unshorten <url>',
    async execute(ctx) {
      const input = ctx.args[0] ?? '';
      if (!/^https?:\/\//i.test(input)) return ctx.fail('Lien invalide', 'Donne un lien complet commençant par http:// ou https://.');
      const chain = [input];
      let current = input;
      let status = 0;
      try {
        for (let step = 0; step < 6; step += 1) {
          const response = await fetch(current, { method: 'GET', redirect: 'manual', signal: AbortSignal.timeout(8000), headers: { 'User-Agent': 'VORTEX-AGENT' } });
          status = response.status;
          const location = response.headers.get('location');
          if (!location || status < 300 || status >= 400) break;
          const next = new URL(location, current).toString();
          if (chain.includes(next)) break;
          chain.push(next);
          current = next;
        }
      } catch (error) {
        return ctx.fail('Analyse impossible', `Le lien n’a pas répondu : ${cut(error.message ?? error, 150)}`);
      }
      const lines = chain.map((url, index) => `${index === 0 ? 'Départ' : index === chain.length - 1 ? 'Final' : `Étape ${index}`} : ${cut(url, 200)}`);
      return ctx.reply(panel({ title: 'Redirections du lien', body: lines.join('\n'), fields: [{ name: 'Étapes', value: `${chain.length - 1}` }, { name: 'Dernier code HTTP', value: `${status || 'inconnu'}` }], footer: 'Sécurité VORTEX' }));
    },
  },
  {
    name: 'domainage',
    category: 'security',
    description: 'Vérifier l’âge d’un nom de domaine via RDAP',
    usage: '+domainage <domaine ou url>',
    async execute(ctx) {
      const raw = ctx.args[0] ?? '';
      let hostname;
      try {
        hostname = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`).hostname.toLowerCase().replace(/^www\./, '');
      } catch {
        return ctx.fail('Domaine invalide', 'Utilise `+domainage example.com`.');
      }
      if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(hostname)) return ctx.fail('Domaine invalide', 'Utilise `+domainage example.com`.');
      const data = await fetch(`https://rdap.org/domain/${encodeURIComponent(hostname)}`, { signal: AbortSignal.timeout(9000), headers: { Accept: 'application/rdap+json' } })
        .then((response) => (response.ok ? response.json() : null))
        .catch(() => null);
      if (!data) return ctx.fail('Recherche impossible', 'Le registre RDAP n’a pas répondu pour ce domaine.');
      const events = Array.isArray(data.events) ? data.events : [];
      const created = events.find((event) => ['registration', 'registered', 'created'].includes(String(event.eventAction).toLowerCase()));
      const expires = events.find((event) => String(event.eventAction).toLowerCase() === 'expiration');
      if (!created?.eventDate) return ctx.info('Date inconnue', `Aucune date de création trouvée pour **${hostname}**.`);
      const createdMs = new Date(created.eventDate).getTime();
      const days = Math.max(0, Math.floor((Date.now() - createdMs) / 86_400_000));
      return ctx.reply(panel({
        title: 'Âge du domaine',
        fields: [
          { name: 'Domaine', value: `\`${hostname}\`` },
          { name: 'Créé le', value: created.eventDate },
          { name: 'Âge', value: `${days} jour(s)` },
          { name: 'Fiabilité indicative', value: days < 30 ? 'Très récent, prudence' : days < 180 ? 'Récent' : 'Ancien' },
          { name: 'Expiration', value: expires?.eventDate ?? 'Inconnue' },
        ],
        footer: 'Sécurité VORTEX',
      }));
    },
  },
  {
    name: 'unverifiedlist',
    category: 'security',
    description: 'Lister les comptes récents non encore vérifiés',
    usage: '+unverifiedlist',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      if (typeof ctx.guild.members.fetch === 'function') await ctx.guild.members.fetch().catch(() => null);
      const cutoff = Date.now() - 7 * 86_400_000;
      const list = [...ctx.guild.members.cache.values()].filter((member) => !member.user?.bot && (member.user?.createdTimestamp ?? 0) > cutoff);
      if (!list.length) return ctx.info('Aucun compte récent', 'Aucun membre n’a un compte créé depuis moins de 7 jours.');
      const lines = list.slice(0, 30).map((member) => `- <@${member.id}> · compte créé ${formatAge(member.user.createdTimestamp)}`);
      return ctx.reply(panel({ title: 'Comptes récents', body: lines.join('\n'), fields: [{ name: 'Total', value: `${list.length}` }], footer: 'Sécurité VORTEX' }));
    },
  },
  {
    name: 'newaccounts',
    category: 'security',
    description: 'Lister les membres arrivés récemment sur le serveur',
    usage: '+newaccounts',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      if (typeof ctx.guild.members.fetch === 'function') await ctx.guild.members.fetch().catch(() => null);
      const cutoff = Date.now() - 7 * 86_400_000;
      const list = [...ctx.guild.members.cache.values()].filter((member) => (member.joinedTimestamp ?? 0) > cutoff).sort((a, b) => (b.joinedTimestamp ?? 0) - (a.joinedTimestamp ?? 0));
      if (!list.length) return ctx.info('Aucun nouvel arrivant', 'Aucun membre n’a rejoint le serveur depuis moins de 7 jours.');
      const lines = list.slice(0, 30).map((member) => `- <@${member.id}> · arrivé ${formatAge(member.joinedTimestamp)}`);
      return ctx.reply(panel({ title: 'Nouveaux membres', body: lines.join('\n'), fields: [{ name: 'Total', value: `${list.length}` }], footer: 'Sécurité VORTEX' }));
    },
  },
  {
    name: 'botaccounts',
    category: 'security',
    description: 'Lister les bots présents sur le serveur',
    usage: '+botaccounts',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      if (typeof ctx.guild.members.fetch === 'function') await ctx.guild.members.fetch().catch(() => null);
      const bots = [...ctx.guild.members.cache.values()].filter((member) => member.user?.bot);
      if (!bots.length) return ctx.info('Aucun bot', 'Aucun bot n’est présent sur le serveur.');
      const lines = bots.slice(0, 30).map((member) => `- <@${member.id}> · ${cut(member.user?.tag ?? member.id, 50)}${member.joinedTimestamp ? ` · arrivé ${formatAge(member.joinedTimestamp)}` : ''}`);
      return ctx.reply(panel({ title: 'Bots du serveur', body: lines.join('\n'), fields: [{ name: 'Total', value: `${bots.length}` }], footer: 'Sécurité VORTEX' }));
    },
  },
  {
    name: 'webhookaudit',
    category: 'security',
    description: 'Auditer les webhooks du serveur',
    usage: '+webhookaudit',
    userPerms: ['ManageWebhooks'],
    async execute(ctx) {
      const hooks = await fetchGuildWebhooks(ctx);
      if (!hooks) return ctx.fail('Lecture impossible', 'Je ne peux pas récupérer les webhooks du serveur.');
      if (!hooks.size) return ctx.ok('Audit propre', 'Aucun webhook n’est présent sur le serveur.');
      const list = [...hooks.values()];
      const orphan = list.filter((hook) => !hook.owner && !String(hook.name ?? '').startsWith('VORTEX'));
      const lines = list.slice(0, 25).map((hook) => `- **${cut(hook.name, 40)}** · \`${hook.id}\` · ${hook.channelId ? `<#${hook.channelId}>` : 'sans salon'}${hook.owner ? ` · <@${hook.owner.id}>` : ' · sans propriétaire'}`);
      return ctx.reply(panel({ title: 'Audit des webhooks', body: lines.join('\n'), fields: [{ name: 'Total', value: `${list.length}` }, { name: 'À vérifier', value: `${orphan.length}` }], footer: 'Sécurité VORTEX' }));
    },
  },
  {
    name: 'inviteaudit',
    category: 'security',
    description: 'Auditer les invitations actives du serveur',
    usage: '+inviteaudit',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const invites = await ctx.guild.invites?.fetch?.().catch(() => null);
      if (!invites) return ctx.fail('Lecture impossible', 'Je ne peux pas récupérer les invitations du serveur.');
      const list = [...(invites.values?.() ?? [])];
      if (!list.length) return ctx.ok('Audit propre', 'Aucune invitation active sur le serveur.');
      const permanent = list.filter((invite) => !invite.maxAge && !invite.maxUses);
      const lines = list.slice(0, 25).map((invite) => `- \`${invite.code}\` · ${invite.uses ?? 0} utilisation(s)${invite.maxUses ? ` / ${invite.maxUses}` : ''}${invite.inviter ? ` · <@${invite.inviter.id}>` : ' · créateur inconnu'}${invite.temporary ? ' · temporaire' : ''}`);
      return ctx.reply(panel({ title: 'Audit des invitations', body: lines.join('\n'), fields: [{ name: 'Total', value: `${list.length}` }, { name: 'Permanentes', value: `${permanent.length}` }], footer: 'Sécurité VORTEX' }));
    },
  },
  {
    name: 'publicchannels',
    category: 'security',
    description: 'Lister les salons visibles par @everyone',
    usage: '+publicchannels',
    userPerms: ['ManageChannels'],
    async execute(ctx) {
      const everyone = ctx.guild.roles.everyone.id;
      const channels = [...ctx.guild.channels.cache.values()].filter((channel) => channel.type !== ChannelType.GuildCategory && everyoneCanView(channel, everyone));
      if (!channels.length) return ctx.info('Aucun salon public', 'Aucun salon n’est visible par @everyone.');
      const lines = channels.slice(0, 35).map((channel) => `- <#${channel.id}> · **${cut(channel.name, 50)}**`);
      return ctx.reply(panel({ title: 'Salons publics', body: lines.join('\n'), fields: [{ name: 'Total', value: `${channels.length}` }], footer: 'Sécurité VORTEX' }));
    },
  },
  {
    name: 'nsfwchannels',
    category: 'security',
    description: 'Lister les salons marqués comme NSFW',
    usage: '+nsfwchannels',
    userPerms: ['ManageChannels'],
    async execute(ctx) {
      const channels = [...ctx.guild.channels.cache.values()].filter((channel) => channel.nsfw);
      if (!channels.length) return ctx.info('Aucun salon NSFW', 'Aucun salon n’est marqué comme NSFW.');
      const lines = channels.slice(0, 35).map((channel) => `- <#${channel.id}> · **${cut(channel.name, 60)}**`);
      return ctx.reply(panel({ title: 'Salons NSFW', body: lines.join('\n'), fields: [{ name: 'Total', value: `${channels.length}` }], footer: 'Sécurité VORTEX' }));
    },
  },
  {
    name: 'slowchannels',
    category: 'security',
    description: 'Lister les salons qui ont un mode lent actif',
    usage: '+slowchannels',
    userPerms: ['ManageChannels'],
    async execute(ctx) {
      const channels = [...ctx.guild.channels.cache.values()].filter((channel) => (channel.rateLimitPerUser ?? 0) > 0).sort((a, b) => (b.rateLimitPerUser ?? 0) - (a.rateLimitPerUser ?? 0));
      if (!channels.length) return ctx.info('Aucun mode lent', 'Aucun salon n’a de mode lent actif.');
      const lines = channels.slice(0, 35).map((channel) => `- <#${channel.id}> · **${channel.rateLimitPerUser}s**`);
      return ctx.reply(panel({ title: 'Salons en mode lent', body: lines.join('\n'), fields: [{ name: 'Total', value: `${channels.length}` }], footer: 'Sécurité VORTEX' }));
    },
  },
  {
    name: 'lockedchannels',
    category: 'security',
    description: 'Lister les salons verrouillés pour @everyone',
    usage: '+lockedchannels',
    userPerms: ['ManageChannels'],
    async execute(ctx) {
      const everyone = ctx.guild.roles.everyone.id;
      const channels = [...ctx.guild.channels.cache.values()].filter((channel) => channel.type !== ChannelType.GuildCategory && (everyoneDenied(channel, everyone, PermissionFlagsBits.SendMessages) || everyoneDenied(channel, everyone, PermissionFlagsBits.ViewChannel)));
      if (!channels.length) return ctx.info('Aucun salon verrouillé', 'Aucun salon n’a de permission refusée à @everyone.');
      const lines = channels.slice(0, 35).map((channel) => {
        const flags = [];
        if (everyoneDenied(channel, everyone, PermissionFlagsBits.ViewChannel)) flags.push('masqué');
        if (everyoneDenied(channel, everyone, PermissionFlagsBits.SendMessages)) flags.push('écriture bloquée');
        return `- <#${channel.id}> · ${flags.join(', ')}`;
      });
      return ctx.reply(panel({ title: 'Salons verrouillés', body: lines.join('\n'), fields: [{ name: 'Total', value: `${channels.length}` }], footer: 'Sécurité VORTEX' }));
    },
  },
  {
    name: 'raidcheck',
    category: 'security',
    description: 'Évaluer la préparation du serveur contre les raids',
    usage: '+raidcheck',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const cfg = ctx.cfg;
      const recentJoins = [...ctx.guild.members.cache.values()].filter((member) => Date.now() - (member.joinedTimestamp ?? 0) < 10 * 60_000).length;
      const guards = ensureGuards(cfg);
      const rows = [
        ['Anti-raid', cfg.security?.antiraid?.enabled, `seuil ${cfg.security?.antiraid?.threshold ?? 10} en ${cfg.security?.antiraid?.windowSeconds ?? 20}s`],
        ['Mode raid', cfg.security?.raidmode?.enabled, cfg.security.raidmode?.enabled ? 'actif' : 'inactif'],
        ['Captcha', cfg.captcha?.enabled, cfg.captcha?.enabled ? 'actif' : 'inactif'],
        ['Âge minimum du compte', guards.minAccountAge?.enabled, `${guards.minAccountAge?.days ?? 7} jour(s), action ${guards.minAccountAge?.action ?? 'alert'}`],
        ['Protection des bots', cfg.security?.botGuard?.enabled, `${cfg.security?.botGuard?.whitelist?.length ?? 0} bot(s) autorisé(s)`],
        ['Anti-flood', guards.antiFlood?.enabled, `${guards.antiFlood?.maxMessages ?? 8} msg / ${guards.antiFlood?.seconds ?? 10}s`],
        ['Arrivées récentes', recentJoins > 0, `${recentJoins} en 10 minutes`],
      ];
      const active = rows.filter(([, ok]) => ok).length;
      const lines = rows.map(([label, ok, detail]) => `- ${ok ? '✅' : '❌'} **${label}** · ${detail}`);
      return ctx.reply(panel({ title: 'Préparation anti-raid', body: lines.join('\n'), fields: [{ name: 'Protections actives', value: `${active} / ${rows.length}` }], footer: 'Sécurité VORTEX' }));
    },
  },
  {
    name: 'securityscore',
    category: 'security',
    description: 'Calculer un score de sécurité du serveur',
    usage: '+securityscore',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const cfg = ctx.cfg;
      const guards = ensureGuards(cfg);
      const enabledGuards = Object.entries(GUARD_DEFAULTS).filter(([key]) => guards[key]?.enabled).length;
      const checks = [
        ['Anti-raid', Boolean(cfg.security?.antiraid?.enabled)],
        ['Anti-spam', Boolean(cfg.security?.antispam?.enabled)],
        ['Anti-lien', Boolean(cfg.security?.antilink?.enabled)],
        ['Anti-invitation', Boolean(cfg.security?.antiinvite?.enabled)],
        ['Filtre de mots', Boolean(cfg.security?.words?.enabled)],
        ['AutoMod', Boolean(cfg.security?.automod?.enabled)],
        ['Protection des bots', Boolean(cfg.security?.botGuard?.enabled)],
        ['Mode raid', Boolean(cfg.security?.raidmode?.enabled)],
        ['Captcha', Boolean(cfg.captcha?.enabled)],
        ['Gardes avancées', enabledGuards >= 5],
        ['Vérification renforcée', (ctx.guild.verificationLevel ?? 0) >= 2],
        ['2FA modération', (ctx.guild.mfaLevel ?? 0) === 1],
        ['Journal de sécurité', Boolean(cfg.logs?.securityChannelId)],
        ['Salon d’alerte des gardes', Boolean(guards.alertChannelId)],
      ];
      const passed = checks.filter(([, ok]) => ok).length;
      const score = Math.round((passed / checks.length) * 100);
      const missing = checks.filter(([, ok]) => !ok).map(([label]) => label);
      return ctx.reply(panel({
        title: 'Score de sécurité',
        fields: [
          { name: 'Score', value: `${score} / 100` },
          { name: 'Points validés', value: `${passed} / ${checks.length}` },
          { name: 'À renforcer', value: missing.length ? missing.join(', ') : 'Rien, configuration solide' },
        ],
        footer: 'Sécurité VORTEX',
      }));
    },
  },
  {
    name: 'overwriteaudit',
    category: 'security',
    description: 'Auditer les permissions spéciales d’un salon',
    usage: '+overwriteaudit [#salon]',
    userPerms: ['ManageChannels'],
    async execute(ctx) {
      const channel = ctx.args[0] ? resolveChannel(ctx.message, ctx.args[0]) ?? ctx.channel : ctx.channel;
      const overwrites = [...(channel.permissionOverwrites?.cache?.values?.() ?? [])];
      if (!overwrites.length) return ctx.info('Aucune permission spéciale', `Le salon <#${channel.id}> n’a aucune permission personnalisée.`);
      const lines = overwrites.slice(0, 30).map((overwrite) => {
        const allows = overwrite.allow?.toArray?.() ?? [];
        const denies = overwrite.deny?.toArray?.() ?? [];
        const target = overwrite.type === 1 || overwrite.type === 'member' ? `<@${overwrite.id}>` : `<@&${overwrite.id}>`;
        return `- ${target} · ✅ ${allows.length ? allows.slice(0, 5).join(', ') : 'rien'} · ❌ ${denies.length ? denies.slice(0, 5).join(', ') : 'rien'}`;
      });
      return ctx.reply(panel({ title: 'Permissions spéciales du salon', body: lines.join('\n'), fields: [{ name: 'Salon', value: `<#${channel.id}>` }, { name: 'Entrées', value: `${overwrites.length}` }], footer: 'Sécurité VORTEX' }));
    },
  },
  {
    name: 'unusedroles',
    category: 'security',
    description: 'Lister les rôles qui n’ont aucun membre',
    usage: '+unusedroles',
    userPerms: ['ManageRoles'],
    async execute(ctx) {
      if (typeof ctx.guild.members.fetch === 'function') await ctx.guild.members.fetch().catch(() => null);
      const roles = [...ctx.guild.roles.cache.values()].filter((role) => role.id !== ctx.guild.roles.everyone.id && !role.managed && (role.members?.size ?? 0) === 0);
      if (!roles.length) return ctx.ok('Aucun rôle inutilisé', 'Tous les rôles gérés manuellement ont au moins un membre.');
      const lines = roles.slice(0, 35).map((role) => `- <@&${role.id}> · position ${role.position}`);
      return ctx.reply(panel({ title: 'Rôles sans membre', body: lines.join('\n'), fields: [{ name: 'Total', value: `${roles.length}` }], footer: 'Sécurité VORTEX' }));
    },
  },
  {
    name: 'accountcheck',
    category: 'security',
    description: 'Analyser le compte d’un membre',
    usage: '+accountcheck <membre>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const { target, error, member } = await requireMember(ctx);
      if (error) return error;
      const created = member.user?.createdTimestamp ?? 0;
      const ageDays = created ? Math.floor((Date.now() - created) / 86_400_000) : 0;
      const notes = [];
      if (ageDays < 7) notes.push('Compte très récent');
      else if (ageDays < 30) notes.push('Compte récent');
      if (member.user?.bot) notes.push('Compte bot');
      if (!member.avatar && !member.user?.avatar) notes.push('Aucune photo de profil');
      if ((member.joinedTimestamp ?? 0) > Date.now() - 86_400_000) notes.push('Arrivé depuis moins de 24h');
      if (!notes.length) notes.push('Aucun signal particulier');
      return ctx.reply(panel({
        title: 'Analyse de compte',
        fields: [
          { name: 'Membre', value: `<@${target.id}> (${cut(member.user?.tag ?? target.id, 60)})` },
          { name: 'Âge du compte', value: `${ageDays} jour(s)` },
          { name: 'Créé', value: created ? `<t:${Math.floor(created / 1000)}:f>` : 'Inconnu' },
          { name: 'Arrivé', value: member.joinedTimestamp ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:f>` : 'Inconnu' },
          { name: 'Points d’attention', value: notes.join(', ') },
        ],
        footer: 'Sécurité VORTEX',
      }));
    },
  },
  {
    name: 'reportlist',
    category: 'security',
    description: 'Lister les signalements enregistrés',
    usage: '+reportlist [ouverts|tous|traités]',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const entries = reportsOf(ctx);
      const filter = (ctx.args[0] ?? 'tous').toLowerCase();
      let list = entries;
      if (['ouverts', 'open', 'pending'].includes(filter)) list = entries.filter((entry) => entry.status !== 'closed');
      else if (['traités', 'traites', 'closed', 'fermés', 'fermes'].includes(filter)) list = entries.filter((entry) => entry.status === 'closed');
      if (!list.length) return ctx.info('Aucun signalement', 'Aucun signalement ne correspond à ce filtre.');
      const lines = list.slice(0, 25).map((entry) => `- **#${entry.id}** · <@${entry.targetId}> signalé par <@${entry.authorId}> · ${entry.status === 'closed' ? 'traité' : 'ouvert'} · ${cut(entry.reason, 80)}`);
      return ctx.reply(panel({ title: 'Signalements', body: lines.join('\n'), fields: [{ name: 'Affichés', value: `${Math.min(25, list.length)} / ${list.length}` }], footer: 'Sécurité VORTEX' }));
    },
  },
  {
    name: 'reportview',
    category: 'security',
    description: 'Afficher le détail d’un signalement',
    usage: '+reportview <numéro>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const id = Number.parseInt(ctx.args[0], 10);
      if (!Number.isFinite(id)) return ctx.fail('Numéro manquant', 'Utilise `+reportview 3`.');
      const entry = reportsOf(ctx).find((item) => item.id === id);
      if (!entry) return ctx.fail('Signalement introuvable', `Aucun signalement #${id}.`);
      return ctx.reply(panel({
        title: `Signalement #${entry.id}`,
        body: cut(entry.reason, 800),
        fields: [
          { name: 'Membre signalé', value: `<@${entry.targetId}>` },
          { name: 'Signalé par', value: `<@${entry.authorId}>` },
          { name: 'Salon', value: entry.channelId ? `<#${entry.channelId}>` : 'Inconnu' },
          { name: 'Statut', value: entry.status === 'closed' ? `Traité${entry.handledBy ? ` par <@${entry.handledBy}>` : ''}` : 'Ouvert' },
          { name: 'Date', value: entry.createdAt ? `<t:${Math.floor(entry.createdAt / 1000)}:f>` : 'Inconnue' },
        ],
        footer: 'Sécurité VORTEX',
      }));
    },
  },
  {
    name: 'reportclear',
    category: 'security',
    description: 'Supprimer un signalement ou vider l’historique',
    usage: '+reportclear confirmer [numéro]',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      if (!confirmed(ctx)) return ctx.warn('Confirmation requise', 'Ajoute `confirmer` pour supprimer un signalement (avec son numéro) ou tout l’historique.');
      const entries = reportsOf(ctx);
      const id = Number.parseInt(ctx.args.find((arg) => /^\d+$/.test(arg)) ?? '', 10);
      if (Number.isFinite(id)) {
        const entry = entries.find((item) => item.id === id);
        if (!entry) return ctx.fail('Signalement introuvable', `Aucun signalement #${id}.`);
        ctx.cfg.reports.entries = entries.filter((item) => item.id !== id);
        db.save();
        return ctx.ok('Signalement supprimé', `Le signalement **#${id}** a été retiré de l’historique.`);
      }
      const count = entries.length;
      ctx.cfg.reports.entries = [];
      db.save();
      return ctx.ok('Historique vidé', `${count} signalement(s) supprimé(s).`);
    },
  },
  {
    name: 'lockdown',
    category: 'security',
    description: 'Confiner le serveur en bloquant l’écriture pour @everyone',
    usage: '+lockdown [raison]',
    userPerms: ['ManageChannels'],
    botPerms: ['SendMessages', 'ManageChannels'],
    async execute(ctx) {
      if (ctx.cfg.lockdown?.active) return ctx.warn('Serveur déjà confiné', 'Utilise `+endlockdown` pour lever le confinement.');
      const everyone = ctx.guild.roles.everyone.id;
      const channels = [...ctx.guild.channels.cache.values()].filter((channel) => [ChannelType.GuildText, ChannelType.GuildAnnouncement].includes(channel.type));
      const channelIds = [];
      for (const channel of channels) {
        const ok = await channel.permissionOverwrites?.edit?.(everyone, { SendMessages: false }, { type: 'role', reason: 'Confinement du serveur VORTEX' })?.then(() => true).catch(() => false);
        if (ok) channelIds.push(channel.id);
      }
      ctx.cfg.lockdown = { active: true, startedAt: Date.now(), by: ctx.author.id, channelIds, reason: cut(ctx.args.join(' '), 200) || null };
      db.save();
      return ctx.ok('Serveur confiné', `${channelIds.length} salon(s) verrouillé(s) : @everyone ne peut plus écrire.`, [
        { name: 'Raison', value: ctx.cfg.lockdown.reason ?? 'Aucune raison précisée' },
        { name: 'Pour lever', value: '`+endlockdown`' },
      ]);
    },
  },
  {
    name: 'endlockdown',
    category: 'security',
    description: 'Lever le confinement du serveur',
    usage: '+endlockdown',
    userPerms: ['ManageChannels'],
    botPerms: ['SendMessages', 'ManageChannels'],
    async execute(ctx) {
      const lockdown = ctx.cfg.lockdown ?? {};
      if (!lockdown.active) return ctx.info('Aucun confinement', 'Le serveur n’est pas confiné actuellement.');
      const everyone = ctx.guild.roles.everyone.id;
      let count = 0;
      for (const channelId of lockdown.channelIds ?? []) {
        const channel = ctx.guild.channels.cache.get(channelId) ?? (await ctx.guild.channels.fetch?.(channelId).catch(() => null));
        if (!channel) continue;
        const ok = await channel.permissionOverwrites?.edit?.(everyone, { SendMessages: null }, { type: 'role', reason: 'Fin du confinement VORTEX' })?.then(() => true).catch(() => false);
        if (ok) count += 1;
      }
      ctx.cfg.lockdown = { active: false, startedAt: lockdown.startedAt ?? null, endedAt: Date.now(), by: ctx.author.id, channelIds: [], reason: null };
      db.save();
      return ctx.ok('Confinement levé', `${count} salon(s) rouvert(s) à l’écriture pour @everyone.`);
    },
  },
  {
    name: 'auditdanger',
    category: 'security',
    description: 'Repérer les actions dangereuses récentes dans le journal d’audit',
    usage: '+auditdanger',
    userPerms: ['ViewAuditLog'],
    async execute(ctx) {
      const logs = await ctx.guild.fetchAuditLogs?.({ limit: 100 }).catch(() => null);
      if (!logs) return ctx.fail('Lecture impossible', 'Je ne peux pas consulter le journal d’audit.');
      const dangerous = [
        AuditLogEvent.MemberBanAdd,
        AuditLogEvent.MemberKick,
        AuditLogEvent.ChannelDelete,
        AuditLogEvent.RoleDelete,
        AuditLogEvent.WebhookCreate,
        AuditLogEvent.MemberRoleUpdate,
        AuditLogEvent.MessageBulkDelete,
      ].filter((value) => value !== undefined);
      const entries = [...(logs.entries?.values?.() ?? [])].filter((entry) => dangerous.includes(entry.action));
      if (!entries.length) return ctx.ok('Aucune action dangereuse', 'Aucune action sensible récente dans le journal d’audit.');
      const lines = entries.slice(0, 15).map((entry) => `- **${actionName(entry.action)}** · ${entry.executorId ? `<@${entry.executorId}>` : 'auteur inconnu'}${entry.targetId ? ` · cible \`${entry.targetId}\`` : ''}`);
      return ctx.reply(panel({ title: 'Actions dangereuses récentes', body: lines.join('\n'), fields: [{ name: 'Actions', value: `${entries.length}` }], footer: 'Journal d’audit' }));
    },
  },
  {
    name: 'invitefreeze',
    category: 'security',
    description: 'Geler les invitations du serveur et bloquer leur création',
    usage: '+invitefreeze <on|off|status>',
    userPerms: ['ManageChannels'],
    botPerms: ['SendMessages', 'ManageChannels'],
    async execute(ctx) {
      if (!ctx.cfg.inviteFreeze || typeof ctx.cfg.inviteFreeze !== 'object') ctx.cfg.inviteFreeze = { enabled: false, channelIds: [] };
      const freeze = ctx.cfg.inviteFreeze;
      const sub = (ctx.args[0] ?? 'status').toLowerCase();
      if (sub === 'status') {
        return ctx.reply(panel({ title: 'Gel des invitations', fields: [{ name: 'État', value: state(freeze.enabled) }, { name: 'Salons bloqués', value: `${freeze.channelIds?.length ?? 0}` }], footer: 'Sécurité VORTEX' }));
      }
      const parsed = kit.booleanArg(sub);
      if (parsed === null) return ctx.fail('Utilisation incorrecte', 'Utilise `+invitefreeze on`, `off` ou `status`.');
      const everyone = ctx.guild.roles.everyone.id;
      if (parsed) {
        const invites = await ctx.guild.invites?.fetch?.().catch(() => null);
        let removed = 0;
        for (const invite of invites?.values?.() ?? []) {
          const ok = await invite.delete?.('Gel des invitations VORTEX')?.then(() => true).catch(() => false);
          if (ok) removed += 1;
        }
        const channelIds = [];
        for (const channel of ctx.guild.channels.cache.values()) {
          if (![ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.GuildVoice].includes(channel.type)) continue;
          const ok = await channel.permissionOverwrites?.edit?.(everyone, { CreateInstantInvite: false }, { type: 'role', reason: 'Gel des invitations VORTEX' })?.then(() => true).catch(() => false);
          if (ok) channelIds.push(channel.id);
        }
        ctx.cfg.inviteFreeze = { enabled: true, channelIds };
        db.save();
        return ctx.ok('Invitations gelées', `${removed} invitation(s) supprimée(s), ${channelIds.length} salon(s) verrouillé(s).`);
      }
      let restored = 0;
      for (const channelId of freeze.channelIds ?? []) {
        const channel = ctx.guild.channels.cache.get(channelId) ?? (await ctx.guild.channels.fetch?.(channelId).catch(() => null));
        if (!channel) continue;
        const ok = await channel.permissionOverwrites?.edit?.(everyone, { CreateInstantInvite: null }, { type: 'role', reason: 'Fin du gel des invitations VORTEX' })?.then(() => true).catch(() => false);
        if (ok) restored += 1;
      }
      ctx.cfg.inviteFreeze = { enabled: false, channelIds: [] };
      db.save();
      return ctx.ok('Invitations dégelées', `${restored} salon(s) rouvert(s) à la création d’invitations.`);
    },
  },
];

function formatAge(timestamp) {
  const diff = Math.max(0, Date.now() - Number(timestamp ?? 0));
  const days = Math.floor(diff / 86_400_000);
  if (days >= 1) return `il y a ${days} jour(s)`;
  const hours = Math.floor(diff / 3_600_000);
  if (hours >= 1) return `il y a ${hours} heure(s)`;
  const minutes = Math.floor(diff / 60_000);
  return `il y a ${minutes} minute(s)`;
}

module.exports = commands;
