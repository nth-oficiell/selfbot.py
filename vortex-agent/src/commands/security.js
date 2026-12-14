'use strict';

const comp = require('../core/components');
const db = require('../core/database');
const cases = require('../core/cases');
const filters = require('../security/filters');
const antiraid = require('../core/antiraid');
const { COLORS, INVITE_PATTERN } = require('../core/constants');
const { cut, resolveChannel } = require('../core/helpers');
const { formatTimestamp, formatDuration, parseDuration } = require('../core/duration');

const DEFAULT_ANTIRAID = { threshold: 10, windowSeconds: 20 };
const DEFAULT_ANTISPAM = { maxMessages: 6, seconds: 5, timeoutSeconds: 300 };
const MAX_DISPLAY = 20;

function state(enabled) {
  return enabled ? 'Activé' : 'Désactivé';
}

function mark(enabled) {
  return enabled ? '✓' : '✕';
}

// Panneau de sécurité homogène : contexte, titre court, infos utiles.
function view(ctx, { eyebrow = 'Sécurité', title, body, fields, footer, color, rows }) {
  return ctx.reply(
    comp.panel({ eyebrow, title, body, fields, footer, color: color ?? COLORS.security, rows }),
  );
}

function toggleValue(input) {
  const value = String(input || '').toLowerCase();
  if (['on', 'activer', 'active', 'activé', 'enable'].includes(value)) return true;
  if (['off', 'desactiver', 'désactiver', 'inactive', 'inactif', 'disable'].includes(value)) return false;
  return null;
}

function parseAction(input) {
  const value = String(input || '').toLowerCase();
  if (['delete', 'supprimer', 'suppression'].includes(value)) return 'delete';
  if (['timeout', 'exclure', 'exclusion'].includes(value)) return 'timeout';
  return null;
}

function actionLabel(action) {
  return action === 'timeout' ? 'Suppression et exclusion temporaire' : 'Suppression du message';
}

function honeypotActionLabel(action) {
  if (action === 'ban') return 'Bannissement';
  if (action === 'kick') return 'Expulsion';
  return 'Exclusion temporaire';
}

function normalizeDomain(input) {
  const raw = String(input || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '');
  const host = raw.split('/')[0].split('?')[0].split('#')[0];
  if (!host) return null;
  return /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(host) ? host : null;
}

function inviteCodes(input) {
  const pattern = new RegExp(INVITE_PATTERN.source, 'gi');
  return [...String(input || '').matchAll(pattern)].map((match) => String(match[1]).toLowerCase());
}

function normalizeInvite(input) {
  const raw = String(input || '').trim();
  const codes = inviteCodes(raw);
  if (codes.length) return codes[0];

  const code = raw
    .replace(/^(https?:\/\/)?(discord\.gg|discord\.me|discordapp\.com\/invite)\//i, '')
    .trim()
    .toLowerCase();

  return /^[a-z0-9-]{2,}$/.test(code) ? code : null;
}

function hostOf(link) {
  try {
    return new URL(link).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
}

function listText(entries, formatter = (entry) => entry) {
  if (!entries.length) return 'Aucun';
  const shown = entries.slice(0, MAX_DISPLAY).map(formatter);
  const extra = entries.length > MAX_DISPLAY ? `\n... et ${entries.length - MAX_DISPLAY} autre(s)` : '';
  return `${shown.join('\n')}${extra}`;
}

function allowedInviteCodes(ctx, config) {
  return new Set(
    [config.vanity?.code, ctx.guild.vanityURLCode, ...(config.security.antiinvite.whitelist ?? [])]
      .filter(Boolean)
      .map((code) => String(code).toLowerCase()),
  );
}

function antiraidStatus(ctx, config) {
  return view(ctx, {
    eyebrow: 'Anti-raid',
    title: 'Surveillance des arrivées',
    body: `État : **${state(config.enabled)}**.`,
    fields: [
      { name: 'Seuil', value: `${config.threshold} arrivées` },
      { name: 'Fenêtre', value: `${config.windowSeconds} secondes` },
      { name: 'Alerte', value: 'Message dans le journal de sécurité au-delà du seuil' },
      { name: 'Mode raid', value: `${state(ctx.cfg.security.raidmode.enabled)} · expulsion ${ctx.cfg.security.raidmode.kick ? 'activée' : 'désactivée'}` },
    ],
    footer: '+antiraid on|off · +antiraid config <seuil> <secondes>',
  });
}

function antispamStatus(ctx, config) {
  return view(ctx, {
    eyebrow: 'Anti-spam',
    title: 'Détection des rafales',
    body: `État : **${state(config.enabled)}**.`,
    fields: [
      { name: 'Seuil', value: `${config.maxMessages} messages en ${config.seconds} secondes` },
      { name: 'Sanction', value: `Exclusion temporaire de ${config.timeoutSeconds} secondes` },
      { name: 'Exemptés', value: 'Staff avec Gérer les messages ou Administrateur' },
    ],
    footer: '+antispam on|off · +antispam config <messages> <secondes> <timeout>',
  });
}

function antilinkStatus(ctx, config) {
  const whitelist = config.whitelist ?? [];
  return view(ctx, {
    eyebrow: 'Anti-liens',
    title: 'Filtrage des liens',
    body: `État : **${state(config.enabled)}**.`,
    fields: [
      { name: 'Action', value: actionLabel(config.action) },
      { name: 'Domaines autorisés', value: listText(whitelist) },
      { name: 'Exemptés', value: 'Staff avec Gérer les messages ou Administrateur' },
    ],
    footer: '+antilink on|off · +antilink whitelist add <domaine>',
  });
}

function antiinviteStatus(ctx, config) {
  const whitelist = config.whitelist ?? [];
  return view(ctx, {
    eyebrow: 'Anti-invitation',
    title: 'Blocage des invitations Discord',
    body: `État : **${state(config.enabled)}**.`,
    fields: [
      { name: 'Action', value: actionLabel(config.action) },
      { name: 'Vanity du serveur', value: ctx.guild.vanityURLCode ? `discord.gg/${ctx.guild.vanityURLCode} · toujours autorisée` : 'Aucune' },
      { name: 'Code enregistré', value: ctx.cfg.vanity.code ? `discord.gg/${ctx.cfg.vanity.code} · toujours autorisé` : 'Non enregistré' },
      { name: 'Liste blanche', value: listText(whitelist, (code) => `discord.gg/${code}`) },
    ],
    footer: '+antiinvite on|off · +antiinvite whitelist add <code>',
  });
}

const security = [
  {
    name: 'antiraid',
    category: 'security',
    description: 'Protection contre les raids',
    usage: '+antiraid <on|off|config <seuil> <secondes>|reset|status>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const config = ctx.cfg.security.antiraid;
      const sub = (ctx.args[0] || '').toLowerCase();

      if (sub === 'config') {
        const threshold = Number.parseInt(ctx.args[1], 10);
        const windowSeconds = Number.parseInt(ctx.args[2], 10);

        if (!Number.isFinite(threshold) || !Number.isFinite(windowSeconds)) {
          return ctx.fail('Valeurs invalides', 'Format : `+antiraid config 10 20` (10 arrivées en 20 secondes).');
        }
        if (threshold < 2 || threshold > 100) {
          return ctx.fail('Seuil hors limites', 'Le seuil doit être compris entre 2 et 100 arrivées.');
        }
        if (windowSeconds < 5 || windowSeconds > 600) {
          return ctx.fail('Fenêtre hors limites', 'La fenêtre doit être comprise entre 5 et 600 secondes (10 minutes).');
        }

        config.threshold = threshold;
        config.windowSeconds = windowSeconds;
        db.save();

        return view(ctx, {
          eyebrow: 'Anti-raid',
          title: 'Réglages enregistrés',
          body: `Alerte au-delà de ${threshold} arrivées en ${windowSeconds} secondes.`,
          fields: [{ name: 'État', value: state(config.enabled) }],
          footer: '+antiraid status',
          color: COLORS.success,
        });
      }

      if (sub === 'reset') {
        config.threshold = DEFAULT_ANTIRAID.threshold;
        config.windowSeconds = DEFAULT_ANTIRAID.windowSeconds;
        db.save();
        return view(ctx, {
          eyebrow: 'Anti-raid',
          title: 'Valeurs par défaut restaurées',
          body: `Alerte au-delà de ${config.threshold} arrivées en ${config.windowSeconds} secondes.`,
          fields: [{ name: 'État', value: state(config.enabled) }],
          color: COLORS.success,
        });
      }

      if (sub === 'status' || sub === 'menu') {
        return ctx.reply(antiraid.statusPanel(ctx.cfg));
      }

      const value = toggleValue(sub);
      if (value === null) {
        if (sub) {
          return ctx.fail('Sous-commande inconnue', 'Utilise `on`, `off`, `config`, `reset` ou `status`.\n`+antiraid on`');
        }
        return ctx.reply(antiraid.statusPanel(ctx.cfg));
      }

      config.enabled = value;
      db.save();

      return view(ctx, {
        eyebrow: 'Anti-raid',
        title: value ? 'Surveillance activée' : 'Surveillance désactivée',
        body: value
          ? `Les vagues de plus de ${config.threshold} arrivées en ${config.windowSeconds} secondes seront signalées dans le journal de sécurité.`
          : 'La surveillance des arrivées est arrêtée.',
        fields: [
          { name: 'Seuil', value: `${config.threshold} arrivées` },
          { name: 'Fenêtre', value: `${config.windowSeconds} secondes` },
        ],
        color: value ? COLORS.success : COLORS.muted,
      });
    },
  },
  {
    name: 'antispam',
    category: 'security',
    description: 'Protection contre le spam',
    usage: '+antispam <on|off|config <messages> <secondes> <timeout>|reset|status>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const config = ctx.cfg.security.antispam;
      const sub = (ctx.args[0] || '').toLowerCase();

      if (sub === 'config') {
        const maxMessages = Number.parseInt(ctx.args[1], 10);
        const seconds = Number.parseInt(ctx.args[2], 10);
        const timeoutSeconds = ctx.args[3] === undefined ? 300 : Number.parseInt(ctx.args[3], 10);

        if (!Number.isFinite(maxMessages) || !Number.isFinite(seconds) || !Number.isFinite(timeoutSeconds)) {
          return ctx.fail('Valeurs invalides', 'Format : `+antispam config 6 5 300` (6 messages en 5 secondes, exclusion de 300 secondes).');
        }
        if (maxMessages < 2 || maxMessages > 50) {
          return ctx.fail('Seuil hors limites', 'Le nombre de messages doit être compris entre 2 et 50.');
        }
        if (seconds < 1 || seconds > 60) {
          return ctx.fail('Fenêtre hors limites', 'La fenêtre doit être comprise entre 1 et 60 secondes.');
        }
        if (timeoutSeconds < 5 || timeoutSeconds > 2419200) {
          return ctx.fail('Exclusion hors limites', 'L’exclusion doit être comprise entre 5 secondes et 28 jours (2419200 secondes).');
        }

        config.maxMessages = maxMessages;
        config.seconds = seconds;
        config.timeoutSeconds = timeoutSeconds;
        db.save();

        return view(ctx, {
          eyebrow: 'Anti-spam',
          title: 'Réglages enregistrés',
          body: `Sanction au-delà de ${maxMessages} messages en ${seconds} secondes.`,
          fields: [
            { name: 'Exclusion', value: `${timeoutSeconds} secondes` },
            { name: 'État', value: state(config.enabled) },
          ],
          color: COLORS.success,
        });
      }

      if (sub === 'reset') {
        config.maxMessages = DEFAULT_ANTISPAM.maxMessages;
        config.seconds = DEFAULT_ANTISPAM.seconds;
        config.timeoutSeconds = DEFAULT_ANTISPAM.timeoutSeconds;
        db.save();
        return view(ctx, {
          eyebrow: 'Anti-spam',
          title: 'Valeurs par défaut restaurées',
          body: `Sanction au-delà de ${config.maxMessages} messages en ${config.seconds} secondes.`,
          fields: [
            { name: 'Exclusion', value: `${config.timeoutSeconds} secondes` },
            { name: 'État', value: state(config.enabled) },
          ],
          color: COLORS.success,
        });
      }

      if (sub === 'status') {
        return antispamStatus(ctx, config);
      }

      const value = toggleValue(sub);
      if (value === null) {
        if (sub) {
          return ctx.fail('Sous-commande inconnue', 'Utilise `on`, `off`, `config`, `reset` ou `status`.\n`+antispam on`');
        }
        return antispamStatus(ctx, config);
      }

      config.enabled = value;
      db.save();

      return view(ctx, {
        eyebrow: 'Anti-spam',
        title: value ? 'Détection activée' : 'Détection désactivée',
        body: value
          ? `Au-delà de ${config.maxMessages} messages en ${config.seconds} secondes, le message est supprimé et l’auteur exclu ${config.timeoutSeconds} secondes.`
          : 'La détection de spam est arrêtée.',
        fields: [{ name: 'Staff exempté', value: 'Gérer les messages ou Administrateur' }],
        color: value ? COLORS.success : COLORS.muted,
      });
    },
  },
  {
    name: 'antilink',
    category: 'security',
    description: 'Filtrage des liens',
    usage: '+antilink <on|off|action <delete|timeout>|whitelist add|remove|list <domaine>|test <lien>|status>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const config = ctx.cfg.security.antilink;
      const sub = (ctx.args[0] || '').toLowerCase();

      if (sub === 'whitelist') {
        const action = (ctx.args[1] || '').toLowerCase();

        if (!action || action === 'list') {
          return view(ctx, {
            eyebrow: 'Anti-liens',
            title: 'Domaines autorisés',
            body: listText(config.whitelist ?? []),
            fields: [{ name: 'Total', value: `${(config.whitelist ?? []).length}` }],
            footer: '+antilink whitelist add youtube.com',
          });
        }

        const isAdd = ['add', 'ajouter'].includes(action);
        const isRemove = ['remove', 'retirer', 'delete', 'supprimer'].includes(action);
        const rawDomain = isAdd || isRemove ? ctx.args[2] : ctx.args[1];
        const domain = normalizeDomain(rawDomain);

        if (!domain) {
          return ctx.fail('Domaine invalide', 'Indique un domaine sans chemin, par exemple `youtube.com`.\n`+antilink whitelist add youtube.com`');
        }

        const present = (config.whitelist ?? []).includes(domain);

        if (isRemove || (!isAdd && present)) {
          if (!present) {
            return ctx.warn('Domaine absent', `\`${domain}\` n’est pas dans la liste blanche.`);
          }
          config.whitelist = config.whitelist.filter((entry) => entry !== domain);
          db.save();
          return view(ctx, {
            eyebrow: 'Anti-liens',
            title: 'Domaine retiré',
            body: `\`${domain}\` est de nouveau filtré.`,
            fields: [{ name: 'Liste blanche', value: listText(config.whitelist) }],
            color: COLORS.success,
          });
        }

        if (!present) config.whitelist.push(domain);
        db.save();

        return view(ctx, {
          eyebrow: 'Anti-liens',
          title: 'Domaine autorisé',
          body: `\`${domain}\` ne sera plus supprimé.`,
          fields: [{ name: 'Liste blanche', value: listText(config.whitelist) }],
          color: COLORS.success,
        });
      }

      if (sub === 'action') {
        const action = parseAction(ctx.args[1]);
        if (!action) {
          return ctx.fail('Action invalide', 'Actions disponibles : `delete` (suppression) ou `timeout` (suppression et exclusion).\n`+antilink action timeout`');
        }
        config.action = action;
        db.save();
        return view(ctx, {
          eyebrow: 'Anti-liens',
          title: 'Action mise à jour',
          body: actionLabel(action),
          fields: [{ name: 'État', value: state(config.enabled) }],
          color: COLORS.success,
        });
      }

      if (sub === 'test') {
        const inputs = ctx.args.slice(1).map((entry) => entry.trim()).filter(Boolean);
        if (!inputs.length) {
          return ctx.fail('Lien manquant', 'Exemple : `+antilink test https://youtube.com/watch?v=1`.');
        }

        const results = inputs.slice(0, 5).map((entry) => {
          const looksLikeLink = /^https?:\/\//i.test(entry) || /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/|$)/i.test(entry);
          if (!looksLikeLink) return `\`${cut(entry, 60)}\` - ignoré (ce n’est pas un lien)`;

          const link = /^https?:\/\//i.test(entry) ? entry : `https://${entry}`;
          const host = hostOf(link);
          if (!host) return `\`${cut(entry, 60)}\` - lien illisible`;
          const allowed = filters.isLinkWhitelisted(link, config.whitelist ?? []);
          return `\`${cut(host, 60)}\` - ${allowed ? 'autorisé (liste blanche)' : `bloqué (${actionLabel(config.action)})`}`;
        });

        return view(ctx, {
          eyebrow: 'Anti-liens',
          title: 'Résultat du test',
          body: results.join('\n'),
          fields: [{ name: 'Protection', value: state(config.enabled) }],
          footer: 'Test local, aucun message supprimé',
        });
      }

      if (sub === 'status') {
        return antilinkStatus(ctx, config);
      }

      const value = toggleValue(sub);
      if (value === null) {
        if (sub) {
          return ctx.fail('Sous-commande inconnue', 'Utilise `on`, `off`, `action`, `whitelist`, `test` ou `status`.\n`+antilink on`');
        }
        return antilinkStatus(ctx, config);
      }

      config.enabled = value;
      db.save();

      return view(ctx, {
        eyebrow: 'Anti-liens',
        title: value ? 'Filtrage activé' : 'Filtrage désactivé',
        body: value ? 'Les liens dont le domaine n’est pas autorisé seront supprimés.' : 'Le filtrage des liens est arrêté.',
        fields: [
          { name: 'Action', value: actionLabel(config.action) },
          { name: 'Domaines autorisés', value: `${(config.whitelist ?? []).length}` },
        ],
        color: value ? COLORS.success : COLORS.muted,
      });
    },
  },
  {
    name: 'antiinvite',
    category: 'security',
    description: 'Bloquer les invitations Discord',
    usage: '+antiinvite <on|off|action <delete|timeout>|whitelist add|remove|list <code>|test <lien>|status>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const config = ctx.cfg.security.antiinvite;
      const sub = (ctx.args[0] || '').toLowerCase();

      if (sub === 'whitelist') {
        const action = (ctx.args[1] || '').toLowerCase();

        if (!action || action === 'list') {
          return view(ctx, {
            eyebrow: 'Anti-invitation',
            title: 'Invitations autorisées',
            body: listText(config.whitelist ?? [], (code) => `discord.gg/${code}`),
            fields: [{ name: 'Total', value: `${(config.whitelist ?? []).length}` }],
            footer: '+antiinvite whitelist add <code>',
          });
        }

        const isAdd = ['add', 'ajouter'].includes(action);
        const isRemove = ['remove', 'retirer', 'delete', 'supprimer'].includes(action);
        const rawCode = isAdd || isRemove ? (ctx.args[2] || '').trim() : (ctx.args[1] || '').trim();
        const code = normalizeInvite(rawCode);

        if (!code) {
          return ctx.fail('Code invalide', 'Indique un code ou un lien Discord.\n`+antiinvite whitelist add discord.gg/rKXyCzt9zQ`');
        }

        const present = (config.whitelist ?? []).includes(code);

        if (isRemove || (!isAdd && present)) {
          if (!present) {
            return ctx.warn('Invitation absente', `\`discord.gg/${code}\` n’est pas dans la liste blanche.`);
          }
          config.whitelist = config.whitelist.filter((entry) => entry !== code);
          db.save();
          return view(ctx, {
            eyebrow: 'Anti-invitation',
            title: 'Invitation retirée',
            body: `\`discord.gg/${code}\` est de nouveau bloquée.`,
            fields: [{ name: 'Liste blanche', value: listText(config.whitelist, (entry) => `discord.gg/${entry}`) }],
            color: COLORS.success,
          });
        }

        if (!present) config.whitelist.push(code);
        db.save();

        return view(ctx, {
          eyebrow: 'Anti-invitation',
          title: 'Invitation autorisée',
          body: `\`discord.gg/${code}\` ne sera plus supprimée.`,
          fields: [{ name: 'Liste blanche', value: listText(config.whitelist, (entry) => `discord.gg/${entry}`) }],
          color: COLORS.success,
        });
      }

      if (sub === 'action') {
        const action = parseAction(ctx.args[1]);
        if (!action) {
          return ctx.fail('Action invalide', 'Actions disponibles : `delete` (suppression) ou `timeout` (suppression et exclusion).\n`+antiinvite action timeout`');
        }
        config.action = action;
        db.save();
        return view(ctx, {
          eyebrow: 'Anti-invitation',
          title: 'Action mise à jour',
          body: actionLabel(action),
          fields: [{ name: 'État', value: state(config.enabled) }],
          color: COLORS.success,
        });
      }

      if (sub === 'test') {
        const input = ctx.args.slice(1).join(' ').trim();
        if (!input) {
          return ctx.fail('Invitation manquante', 'Exemple : `+antiinvite test discord.gg/rKXyCzt9zQ`.');
        }

        const codes = inviteCodes(input);
        if (!codes.length) {
          return ctx.fail('Aucun code détecté', 'Le texte fourni ne contient pas d’invitation Discord reconnaissable.');
        }

        const allowed = allowedInviteCodes(ctx, ctx.cfg);
        const results = codes.slice(0, 5).map((code) => `discord.gg/${code} - ${allowed.has(code) ? 'autorisée (vanity ou liste blanche)' : `bloquée (${actionLabel(config.action)})`}`);

        return view(ctx, {
          eyebrow: 'Anti-invitation',
          title: 'Résultat du test',
          body: results.join('\n'),
          fields: [{ name: 'Protection', value: state(config.enabled) }],
          footer: 'Test local, aucun message supprimé',
        });
      }

      if (sub === 'status') {
        return antiinviteStatus(ctx, config);
      }

      const value = toggleValue(sub);
      if (value === null) {
        if (sub) {
          return ctx.fail('Sous-commande inconnue', 'Utilise `on`, `off`, `action`, `whitelist`, `test` ou `status`.\n`+antiinvite on`');
        }
        return antiinviteStatus(ctx, config);
      }

      config.enabled = value;
      db.save();

      return view(ctx, {
        eyebrow: 'Anti-invitation',
        title: value ? 'Blocage activé' : 'Blocage désactivé',
        body: value
          ? 'Les invitations Discord seront bloquées, sauf la vanity du serveur, le code enregistré et la liste blanche.'
          : 'Le blocage des invitations est arrêté.',
        fields: [{ name: 'Action', value: actionLabel(config.action) }],
        color: value ? COLORS.success : COLORS.muted,
      });
    },
  },
  {
    name: 'automod',
    category: 'security',
    description: 'Modération automatique native Discord',
    usage: '+automod <on|off|status|list|sync>',
    userPerms: ['ManageGuild'],
    botPerms: ['ManageGuild'],
    async execute(ctx) {
      const sub = (ctx.args[0] || '').toLowerCase();
      const config = ctx.cfg.security.automod;

      if (sub === 'on') {
        const result = await filters.enableAutomod(ctx.guild, ctx.cfg);
        const body = result.created
          ? `${result.created} règle(s) native(s) créée(s) sur Discord.`
          : 'Aucune nouvelle règle créée : elles existent déjà ou Discord a refusé la création.';

        return view(ctx, {
          eyebrow: 'AutoMod',
          title: 'Modération native activée',
          body,
          fields: [
            { name: 'Règles suivies', value: `${result.total}` },
            { name: 'Contenu filtré', value: 'Invitations Discord et liens externes' },
          ],
          footer: result.created ? undefined : 'Vérifie ma permission Gérer le serveur puis relance `+automod on`',
          color: COLORS.success,
        });
      }

      if (sub === 'off') {
        const removed = await filters.disableAutomod(ctx.guild, ctx.cfg);
        return view(ctx, {
          eyebrow: 'AutoMod',
          title: 'Modération native désactivée',
          body: `${removed} règle(s) native(s) supprimée(s).`,
          fields: [{ name: 'Règles suivies', value: `${ctx.cfg.security.automod.rules.length}` }],
          color: COLORS.muted,
        });
      }

      if (sub === 'sync') {
        const removed = await filters.disableAutomod(ctx.guild, ctx.cfg);
        const result = await filters.enableAutomod(ctx.guild, ctx.cfg);

        return view(ctx, {
          eyebrow: 'AutoMod',
          title: 'Règles resynchronisées',
          body: 'Les règles natives ont été recréées avec les motifs de VORTEX AGENT.',
          fields: [
            { name: 'Supprimées', value: `${removed}` },
            { name: 'Créées', value: `${result.created}` },
            { name: 'Règles suivies', value: `${result.total}` },
          ],
          color: COLORS.success,
        });
      }

      if (sub === 'list') {
        const fetched = await ctx.guild.autoModerationRules.fetch().catch(() => null);

        if (!fetched?.size) {
          return view(ctx, {
            eyebrow: 'AutoMod',
            title: 'Règles natives',
            body: config.rules.length
              ? `Discord ne renvoie aucune règle lisible. Règles suivies localement :\n${listText(config.rules)}`
              : 'Aucune règle native présente sur ce serveur.',
            fields: [{ name: 'Activation', value: '`+automod on` pour les créer' }],
            footer: 'Permission requise : Gérer le serveur',
          });
        }

        const rules = [...fetched.values()].slice(0, MAX_DISPLAY).map(
          (rule) => `**${cut(rule.name, 80)}** - ${rule.enabled ? 'active' : 'inactive'} - ${rule.actions?.length ?? 0} action(s)`,
        );

        return view(ctx, {
          eyebrow: 'AutoMod',
          title: 'Règles natives',
          body: rules.join('\n'),
          fields: [
            { name: 'Total', value: `${fetched.size}` },
            { name: 'Suivies par VORTEX', value: `${config.rules.length}` },
          ],
        });
      }

      if (sub === 'status') {
        // continue plus bas
      } else if (sub && sub !== 'status') {
        return ctx.fail('Sous-commande inconnue', 'Utilise `on`, `off`, `status`, `list` ou `sync`.\n`+automod status`');
      }

      const count = await filters.countAutomodRules(ctx.guild);

      return view(ctx, {
        eyebrow: 'AutoMod',
        title: 'Modération native',
        body: `État : **${state(config.enabled)}**.`,
        fields: [
          { name: 'Règles suivies localement', value: `${config.rules.length}` },
          { name: 'Règles présentes sur Discord', value: count === null ? 'Indisponible · permission Gérer le serveur requise' : `${count}` },
          { name: 'Couverture', value: 'Invitations Discord et liens externes' },
        ],
        footer: '+automod on|off · +automod sync',
      });
    },
  },
  {
    name: 'raidmode',
    category: 'security',
    description: 'Activer le mode anti-raid',
    usage: '+raidmode <on|off|kick on|off|status>',
    userPerms: ['ManageGuild'],
    botPerms: ['KickMembers'],
    async execute(ctx) {
      const config = ctx.cfg.security.raidmode;
      const sub = (ctx.args[0] || '').toLowerCase();

      if (sub === 'kick') {
        const value = toggleValue(ctx.args[1]);
        if (value === null) {
          return ctx.fail('Valeur invalide', 'Utilise `+raidmode kick on` ou `+raidmode kick off`.');
        }
        config.kick = value;
        db.save();
        return view(ctx, {
          eyebrow: 'Mode raid',
          title: 'Comportement mis à jour',
          body: value
            ? 'Chaque nouveau membre sera expulsé dès son arrivée tant que le mode raid est actif.'
            : 'Les nouveaux membres sont accueillis normalement, même en mode raid.',
          fields: [{ name: 'Mode raid', value: state(config.enabled) }],
          color: COLORS.success,
        });
      }

      if (sub === 'status') {
        return view(ctx, {
          eyebrow: 'Mode raid',
          title: 'État du mode raid',
          body: `État : **${state(config.enabled)}**.`,
          fields: [{ name: 'Expulsion des arrivées', value: config.kick ? 'Activée' : 'Désactivée' }],
          footer: '+raidmode on|off · +raidmode kick on|off',
        });
      }

      const value = toggleValue(sub);
      if (value === null) {
        if (sub) {
          return ctx.fail('Sous-commande inconnue', 'Utilise `on`, `off`, `kick on|off` ou `status`.\n`+raidmode status`');
        }
        return view(ctx, {
          eyebrow: 'Mode raid',
          title: 'État du mode raid',
          body: `État : **${state(config.enabled)}**.`,
          fields: [{ name: 'Expulsion des arrivées', value: config.kick ? 'Activée' : 'Désactivée' }],
          footer: '+raidmode on · +raidmode off',
        });
      }

      if (value && config.kick && (ctx.args[1] || '').toLowerCase() !== 'confirmer') {
        return ctx.warn('Confirmation requise', 'Le mode raid expulse chaque nouveau membre. Les membres légitimes seront aussi expulsés pendant l’activation.', [
          { name: 'Confirmer', value: '`+raidmode on confirmer`' },
          { name: 'Sans expulsion', value: '`+raidmode kick off` puis `+raidmode on`' },
        ]);
      }

      config.enabled = value;
      db.save();

      return view(ctx, {
        eyebrow: 'Mode raid',
        title: value ? 'Mode raid activé' : 'Mode raid désactivé',
        body: value
          ? config.kick
            ? 'Les nouveaux membres seront immédiatement expulsés. Pense à désactiver avec `+raidmode off` une fois le raid terminé.'
            : 'Les nouveaux membres sont surveillés, aucune expulsion automatique.'
          : 'Le mode raid est désactivé.',
        fields: [{ name: 'Expulsion des arrivées', value: config.kick ? 'Activée' : 'Désactivée' }],
        color: value ? COLORS.warning : COLORS.success,
      });
    },
  },
  {
    name: 'security',
    category: 'security',
    description: 'Afficher l’état des protections',
    usage: '+security [status|audit]',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const sub = (ctx.args[0] || '').toLowerCase();
      if (sub && !['status', 'audit'].includes(sub)) {
        return ctx.fail('Sous-commande inconnue', 'Utilise `+security` ou `+security status` pour afficher l’état des protections.');
      }

      const config = ctx.cfg.security;
      const count = await filters.countAutomodRules(ctx.guild);

      const items = [
        { label: 'Anti-raid', command: 'antiraid', enabled: config.antiraid.enabled, detail: `${config.antiraid.threshold} arrivées / ${config.antiraid.windowSeconds}s` },
        { label: 'Anti-spam', command: 'antispam', enabled: config.antispam.enabled, detail: `${config.antispam.maxMessages} messages / ${config.antispam.seconds}s` },
        { label: 'Anti-liens', command: 'antilink', enabled: config.antilink.enabled, detail: `action ${config.antilink.action}` },
        { label: 'Anti-invitation', command: 'antiinvite', enabled: config.antiinvite.enabled, detail: `action ${config.antiinvite.action}` },
        { label: 'Modération automatique', command: 'automod', enabled: config.automod.enabled, detail: `${count ?? config.automod.rules.length} règle(s)` },
        { label: 'Mode raid', command: 'raidmode', enabled: config.raidmode.enabled, detail: `expulsion ${config.raidmode.kick ? 'activée' : 'désactivée'}` },
        { label: 'Honeypot', command: 'honeypot', enabled: config.honeypot.enabled, detail: config.honeypot.channelId ? `<#${config.honeypot.channelId}>` : 'salon non configuré' },
      ];

      const active = items.filter((item) => item.enabled);
      const score = Math.round((active.length / items.length) * 100);
      const latest = cases.listCases(ctx.guild.id, { type: 'automod', limit: 1 })[0] ?? null;
      const inactive = items.filter((item) => !item.enabled).map((item) => `\`+${item.command} on\` · ${item.label}`);
      const words = config.words ?? { enabled: false, entries: [] };

      const protections = items
        .map((item) => `${mark(item.enabled)} **${item.label}** ${comp.note(item.detail)}`)
        .join('\n');

      const journals = [
        `**Général** ${comp.note(ctx.cfg.logs.channelId ? `<#${ctx.cfg.logs.channelId}>` : 'non configuré')}`,
        `**Sécurité** ${comp.note(ctx.cfg.logs.securityChannelId ? `<#${ctx.cfg.logs.securityChannelId}>` : 'journal général')}`,
        `**Mots interdits** ${comp.note(words.enabled ? `activé · ${(words.entries ?? []).length} mot(s)` : 'désactivé')}`,
      ].join('\n');

      return view(ctx, {
        eyebrow: 'Sécurité',
        title: 'État des protections',
        body: `**${score}%** ${comp.bar(score, 100, 10)}\n${comp.note(`${active.length}/${items.length} modules actifs`)}`,
        fields: [
          { name: 'Protections', value: protections },
          { name: 'Journaux', value: journals },
          { name: 'Vanity', value: ctx.cfg.vanity.code ? `discord.gg/${ctx.cfg.vanity.code} · verrou ${ctx.cfg.vanity.lock ? 'actif' : 'inactif'}` : 'Non enregistrée' },
          { name: 'Dernière alerte', value: latest ? `Cas #${latest.id} · ${formatTimestamp(latest.createdAt, 'R')}` : 'Aucune' },
          { name: 'À activer', value: inactive.length ? inactive.join('\n') : 'Toutes les protections sont activées.' },
        ],
        footer: '+logs · un salon par type · +filter · mots interdits',
      });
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

      const add = (label, ok, advice) => checks.push({ label, ok: Boolean(ok), advice });

      add('Permission Gérer le serveur', me?.permissions.has('ManageGuild'), 'Attribuez-moi la permission Gérer le serveur pour les règles natives et les logs.');
      add('Permission Gérer les messages', me?.permissions.has('ManageMessages'), 'Attribuez-moi la permission Gérer les messages pour supprimer le spam.');
      add('Permission Expulser des membres', me?.permissions.has('KickMembers'), 'Attribuez-moi la permission Expulser des membres pour le mode raid.');
      add('Permission Exclure temporairement', me?.permissions.has('ModerateMembers'), 'Attribuez-moi la permission Exclure temporairement des membres.');
      add('Permission Gérer les salons', me?.permissions.has('ManageChannels'), 'Attribuez-moi la permission Gérer les salons pour les tickets.');

      const logChannel = config.logs.channelId ? ctx.guild.channels.cache.get(config.logs.channelId) : null;
      add('Salon de journal configuré', Boolean(config.logs.channelId), 'Définis un journal avec `+setlogs #journal`.');
      add('Salon de journal accessible', Boolean(logChannel?.isSendable?.()), 'Vérifie que le salon existe et que je peux y écrire.');

      const securityLogChannel = config.logs.securityChannelId ? ctx.guild.channels.cache.get(config.logs.securityChannelId) : null;
      add('Journal de sécurité configuré', Boolean(config.logs.securityChannelId), 'Définis-le avec `+setlogs securite #vortex-securite` ou lance `+setup`.');
      add('Journal de sécurité accessible', Boolean(securityLogChannel?.isSendable?.()), 'Vérifie que le salon vortex-securite existe et que je peux y écrire.');

      const ticketCategory = config.tickets.categoryId ? ctx.guild.channels.cache.get(config.tickets.categoryId) : null;
      add('Catégorie de tickets prête', Boolean(ticketCategory), 'Lance `+ticket categorie` pour configurer les tickets.');

      add('Anti-raid actif', config.security.antiraid.enabled, 'Active-le avec `+antiraid on`.');
      add('Anti-spam actif', config.security.antispam.enabled, 'Active-le avec `+antispam on`.');
      add('Anti-liens actif', config.security.antilink.enabled, 'Active-le avec `+antilink on`.');
      add('Anti-invitation actif', config.security.antiinvite.enabled, 'Active-le avec `+antiinvite on`.');
      add('Mode raid prêt', config.security.raidmode.enabled, 'Prépare-le avec `+raidmode on` ou `+raidmode status`.');
      add('Honeypot configuré', config.security.honeypot.enabled && Boolean(config.security.honeypot.channelId), 'Configure-le avec `+honeypot setup #salon`.');

      const rules = await filters.countAutomodRules(ctx.guild);
      add('Règles natives Discord présentes', (rules ?? 0) > 0, rules === null
        ? 'Discord ne répond pas : vérifie la permission Gérer le serveur puis relance le test.'
        : 'Crée les règles avec `+automod on`.');

      add('Code vanity enregistré', Boolean(config.vanity.code), 'Enregistre-le avec `+vanity code <code>` pour l’autoriser dans l’anti-invitation.');

      const ok = checks.filter((check) => check.ok);
      const ko = checks.filter((check) => !check.ok);
      const ratio = Math.round((ok.length / checks.length) * 100);
      const verdict = ratio >= 90 ? 'Configuration solide' : ratio >= 60 ? 'Configuration perfectible' : 'Configuration critique';

      const okLines = ok.map((check) => `✓ ${check.label}`);
      const koLines = ko.map((check) => `✕ ${check.label} · ${check.advice}`);

      return view(ctx, {
        eyebrow: 'Diagnostic',
        title: 'Test des protections',
        body: `**${verdict}** · ${ok.length}/${checks.length} contrôles réussis (${ratio}%)`,
        fields: [
          { name: 'À corriger', value: koLines.length ? cut(koLines.join('\n'), 1800) : 'Aucun point bloquant' },
          { name: 'Validés', value: cut(okLines.join('\n'), 1500) },
        ],
        footer: ko.length ? 'Corrige les lignes ✕ puis relance +securitytest' : 'Aucune action requise',
        color: ratio >= 90 ? COLORS.success : ratio >= 60 ? COLORS.warning : COLORS.error,
      });
    },
  },
  {
    name: 'honeypot',
    category: 'security',
    description: 'Piéger les membres qui écrivent dans un salon leurre',
    usage: '+honeypot <setup [#salon]|on|off|action <timeout|kick|ban> [durée]|status>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const config = ctx.cfg.security.honeypot;
      const sub = (ctx.args[0] || '').toLowerCase();

      const status = () =>
        view(ctx, {
          eyebrow: 'Honeypot',
          title: 'Salon leurre',
          body: config.channelId
            ? `Salon : <#${config.channelId}> · **${state(config.enabled)}**`
            : 'Aucun salon leurre configuré.',
          fields: [
            { name: 'Sanction', value: honeypotActionLabel(config.action) },
            { name: 'Durée', value: config.action === 'timeout' ? formatDuration(config.durationSeconds * 1000) : 'Immédiate' },
            { name: 'Effet', value: 'Tout message dans ce salon est supprimé et sanctionné' },
          ],
          footer: '+honeypot setup #salon · +honeypot action <timeout|kick|ban>',
        });

      if (sub === 'setup') {
        let channel = resolveChannel(ctx.message, ctx.args[1]);

        if (channel) {
          // Un salon existant doit rester visible et écritable par les membres.
          await channel.permissionOverwrites
            .edit(
              ctx.guild.roles.everyone.id,
              { ViewChannel: true, SendMessages: true, ReadMessageHistory: true },
              { reason: 'Salon leurre VORTEX' },
            )
            .catch(() => null);
          await channel.permissionOverwrites
            .edit(
              ctx.client.user.id,
              { ViewChannel: true, SendMessages: true, ManageMessages: true, ReadMessageHistory: true },
              { reason: 'Salon leurre VORTEX' },
            )
            .catch(() => null);
        } else {
          channel = await ctx.guild.channels
            .create({
              name: 'honeypot',
              reason: 'Salon leurre VORTEX',
              permissionOverwrites: [
                { id: ctx.guild.roles.everyone.id, allow: ['ViewChannel', 'SendMessages', 'ReadMessageHistory'] },
                { id: ctx.client.user.id, allow: ['ViewChannel', 'SendMessages', 'ManageMessages', 'ReadMessageHistory'] },
              ],
            })
            .catch(() => null);
        }

        if (!channel) {
          return ctx.fail('Salon introuvable', 'Mentionne un salon ou donne-moi la permission Gérer les salons.\n`+honeypot setup #salon`');
        }

        config.channelId = channel.id;
        config.enabled = true;
        db.save();

        return view(ctx, {
          eyebrow: 'Honeypot',
          title: 'Salon leurre prêt',
          body: `Les messages écrits dans <#${channel.id}> seront sanctionnés.`,
          fields: [
            { name: 'Sanction', value: honeypotActionLabel(config.action) },
            { name: 'Durée', value: config.action === 'timeout' ? formatDuration(config.durationSeconds * 1000) : 'Immédiate' },
          ],
          footer: 'Garde ce salon visible par les membres',
          color: COLORS.success,
        });
      }

      if (sub === 'action') {
        const action = (ctx.args[1] || '').toLowerCase();
        if (!['timeout', 'kick', 'ban'].includes(action)) {
          return ctx.fail('Action invalide', 'Utilise `timeout`, `kick` ou `ban`.\n`+honeypot action timeout 1h`');
        }

        const duration = parseDuration(ctx.args[2]);
        if (action === 'timeout' && ctx.args[2] && !duration) {
          return ctx.fail('Durée invalide', 'Exemple : `+honeypot action timeout 1h`.');
        }

        config.action = action;
        if (action === 'timeout' && duration) config.durationSeconds = Math.max(60, Math.round(duration / 1000));
        db.save();

        return view(ctx, {
          eyebrow: 'Honeypot',
          title: 'Sanction mise à jour',
          fields: [
            { name: 'Action', value: honeypotActionLabel(action) },
            { name: 'Durée', value: action === 'timeout' ? formatDuration(config.durationSeconds * 1000) : 'Immédiate' },
          ],
          color: COLORS.success,
        });
      }

      if (sub === 'status') return status();

      const value = toggleValue(sub);
      if (value === null) {
        if (sub) return ctx.fail('Sous-commande inconnue', 'Utilise `setup`, `action`, `on`, `off` ou `status`.');
        return status();
      }

      if (value && !config.channelId) {
        return ctx.fail('Aucun salon leurre', 'Configure-le avec `+honeypot setup #salon`.');
      }

      config.enabled = value;
      db.save();

      return view(ctx, {
        eyebrow: 'Honeypot',
        title: value ? 'Salon leurre activé' : 'Salon leurre désactivé',
        body: value
          ? `Les messages écrits dans <#${config.channelId}> sont sanctionnés.`
          : 'Le salon leurre ne sanctionne plus les messages.',
        fields: [
          { name: 'Salon', value: config.channelId ? `<#${config.channelId}>` : 'Non configuré' },
          { name: 'Sanction', value: honeypotActionLabel(config.action) },
        ],
        color: value ? COLORS.success : COLORS.muted,
      });
    },
  },
];

module.exports = security;
