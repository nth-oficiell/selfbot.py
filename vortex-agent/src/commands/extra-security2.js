'use strict';

// Commandes de sécurité : protections supplémentaires, rôles de confiance,
// vérification manuelle et signalements.
const comp = require('../core/components');
const db = require('../core/database');
const { COLORS } = require('../core/constants');
const { cut, resolveChannel } = require('../core/helpers');
const kit = require('../core/extraKit');

const { panel, requireMember, requireRole, booleanArg, state } = kit;

function guards(ctx) {
  if (!ctx.cfg.security) ctx.cfg.security = {};
  if (!ctx.cfg.security.guards) {
    ctx.cfg.security.guards = {
      minAccountAge: { enabled: false, days: 7, action: 'alert' },
      antiMention: { enabled: false, max: 5, action: 'delete' },
      antiCaps: { enabled: false, percent: 70, minLength: 8, action: 'delete' },
      antiEmoji: { enabled: false, max: 8, action: 'delete' },
      antiPhish: { enabled: false, action: 'delete' },
      trustedRoles: [],
      ignoredChannels: [],
    };
  }
  const g = ctx.cfg.security.guards;
  if (!Array.isArray(g.trustedRoles)) g.trustedRoles = [];
  if (!Array.isArray(g.ignoredChannels)) g.ignoredChannels = [];
  return g;
}

function rulePanel(title, rule, fields) {
  return panel({
    title,
    body: `${state(rule.enabled)} · ${fields.map(([label, value]) => `${label} : ${value}`).join(' · ')}`,
    fields: [
      { name: 'État', value: state(rule.enabled) },
      ...fields.map(([name, value]) => ({ name, value: String(value) })),
    ],
  });
}

function toggleRule(ctx, rule, title, label, extraHandler) {
  const sub = (ctx.args[0] ?? '').toLowerCase();
  if (!sub || sub === 'status' || sub === 'statut') return ctx.reply(rulePanel(title, rule, extraHandler.describe()));
  if (['on', 'off'].includes(sub)) {
    rule.enabled = sub === 'on';
    db.save();
    return ctx.ok(`${label} ${sub === 'on' ? 'activé' : 'désactivé'}`, null, extraHandler.describe().map(([name, value]) => ({ name, value: String(value) })));
  }
  if (extraHandler.action) return extraHandler.action(ctx, sub, rule, label);
  return ctx.fail('Action inconnue', `Utilise \`on\`, \`off\` ou \`status\`.`);
}

const securityCommands = [
  {
    name: 'minage',
    category: 'security',
    description: 'Bloquer ou signaler les comptes trop récents à l’arrivée',
    usage: '+minage <on|off|days <jours>|action <alert|kick>|status>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const rule = guards(ctx).minAccountAge;
      const result = await toggleRule(ctx, rule, 'Âge minimum du compte', 'Âge minimum', {
        describe: () => [['Jours requis', rule.days], ['Action', rule.action === 'kick' ? 'Expulsion' : 'Alerte']],
        action: async (context, sub, target, label) => {
          if (sub === 'days' || sub === 'jours') {
            const days = Number.parseInt(context.args[1], 10);
            if (!Number.isFinite(days) || days < 1 || days > 365) return context.fail('Durée invalide', 'Donne un nombre de jours entre 1 et 365.');
            target.days = days;
            db.save();
            return context.ok('Durée modifiée', `${label} : comptes de moins de **${days} jour(s)**.`);
          }
          if (sub === 'action') {
            const action = (context.args[1] ?? '').toLowerCase();
            if (!['alert', 'kick'].includes(action)) return context.fail('Action invalide', 'Choix : `alert` (signaler) ou `kick` (expulser).');
            target.action = action;
            db.save();
            return context.ok('Action modifiée', `${label} : ${action === 'kick' ? 'expulsion' : 'alerte dans le journal'}.`);
          }
          return context.fail('Action inconnue', 'Utilise `on`, `off`, `days`, `action` ou `status`.');
        },
      });
      return result;
    },
  },
  {
    name: 'antimention',
    category: 'security',
    description: 'Limiter les mentions massives dans un message',
    usage: '+antimention <on|off|max <nombre>|action <delete|timeout>|status>',
    userPerms: ['ManageGuild'],
    botPerms: ['ManageMessages'],
    async execute(ctx) {
      const rule = guards(ctx).antiMention;
      return toggleRule(ctx, rule, 'Mentions massives', 'Anti-mentions', {
        describe: () => [['Mentions max', rule.max], ['Action', rule.action === 'timeout' ? 'Suppression + timeout' : 'Suppression']],
        action: async (context, sub, target, label) => {
          if (sub === 'max') {
            const max = Number.parseInt(context.args[1], 10);
            if (!Number.isFinite(max) || max < 2 || max > 50) return context.fail('Limite invalide', 'Entre 2 et 50 mentions.');
            target.max = max;
            db.save();
            return context.ok('Limite modifiée', `${label} : **${max}** mentions maximum.`);
          }
          if (sub === 'action') {
            const action = (context.args[1] ?? '').toLowerCase();
            if (!['delete', 'timeout'].includes(action)) return context.fail('Action invalide', 'Choix : `delete` ou `timeout`.');
            target.action = action;
            db.save();
            return context.ok('Action modifiée', `${label} : ${action === 'timeout' ? 'suppression et timeout' : 'suppression'}.`);
          }
          return context.fail('Action inconnue', 'Utilise `on`, `off`, `max`, `action` ou `status`.');
        },
      });
    },
  },
  {
    name: 'anticaps',
    category: 'security',
    description: 'Supprimer les messages écrits en majuscules',
    usage: '+anticaps <on|off|percent <pourcentage>|min <longueur>|action <delete|timeout>|status>',
    userPerms: ['ManageGuild'],
    botPerms: ['ManageMessages'],
    async execute(ctx) {
      const rule = guards(ctx).antiCaps;
      return toggleRule(ctx, rule, 'Majuscules excessives', 'Anti-majuscules', {
        describe: () => [['Seuil', `${rule.percent}%`], ['Longueur min', rule.minLength], ['Action', rule.action === 'timeout' ? 'Suppression + timeout' : 'Suppression']],
        action: async (context, sub, target, label) => {
          if (sub === 'percent' || sub === 'pourcentage') {
            const percent = Number.parseInt(context.args[1], 10);
            if (!Number.isFinite(percent) || percent < 30 || percent > 100) return context.fail('Seuil invalide', 'Entre 30 et 100%.');
            target.percent = percent;
            db.save();
            return context.ok('Seuil modifié', `${label} : **${percent}%** de majuscules.`);
          }
          if (sub === 'min' || sub === 'longueur') {
            const min = Number.parseInt(context.args[1], 10);
            if (!Number.isFinite(min) || min < 4 || min > 100) return context.fail('Longueur invalide', 'Entre 4 et 100 caractères.');
            target.minLength = min;
            db.save();
            return context.ok('Longueur modifiée', `${label} : à partir de **${min}** lettres.`);
          }
          if (sub === 'action') {
            const action = (context.args[1] ?? '').toLowerCase();
            if (!['delete', 'timeout'].includes(action)) return context.fail('Action invalide', 'Choix : `delete` ou `timeout`.');
            target.action = action;
            db.save();
            return context.ok('Action modifiée', `${label} : ${action === 'timeout' ? 'suppression et timeout' : 'suppression'}.`);
          }
          return context.fail('Action inconnue', 'Utilise `on`, `off`, `percent`, `min`, `action` ou `status`.');
        },
      });
    },
  },
  {
    name: 'antiemoji',
    category: 'security',
    description: 'Limiter les rafales d’émojis dans un message',
    usage: '+antiemoji <on|off|max <nombre>|action <delete|timeout>|status>',
    userPerms: ['ManageGuild'],
    botPerms: ['ManageMessages'],
    async execute(ctx) {
      const rule = guards(ctx).antiEmoji;
      return toggleRule(ctx, rule, 'Émojis excessifs', 'Anti-émojis', {
        describe: () => [['Émojis max', rule.max], ['Action', rule.action === 'timeout' ? 'Suppression + timeout' : 'Suppression']],
        action: async (context, sub, target, label) => {
          if (sub === 'max') {
            const max = Number.parseInt(context.args[1], 10);
            if (!Number.isFinite(max) || max < 3 || max > 50) return context.fail('Limite invalide', 'Entre 3 et 50 émojis.');
            target.max = max;
            db.save();
            return context.ok('Limite modifiée', `${label} : **${max}** émojis maximum.`);
          }
          if (sub === 'action') {
            const action = (context.args[1] ?? '').toLowerCase();
            if (!['delete', 'timeout'].includes(action)) return context.fail('Action invalide', 'Choix : `delete` ou `timeout`.');
            target.action = action;
            db.save();
            return context.ok('Action modifiée', `${label} : ${action === 'timeout' ? 'suppression et timeout' : 'suppression'}.`);
          }
          return context.fail('Action inconnue', 'Utilise `on`, `off`, `max`, `action` ou `status`.');
        },
      });
    },
  },
  {
    name: 'antiphish',
    category: 'security',
    description: 'Bloquer les liens de phishing connus',
    usage: '+antiphish <on|off|action <delete|timeout>|status>',
    userPerms: ['ManageGuild'],
    botPerms: ['ManageMessages'],
    async execute(ctx) {
      const rule = guards(ctx).antiPhish;
      return toggleRule(ctx, rule, 'Anti-phishing', 'Anti-phishing', {
        describe: () => [['Action', rule.action === 'timeout' ? 'Suppression + timeout' : 'Suppression']],
        action: async (context, sub, target, label) => {
          if (sub === 'action') {
            const action = (context.args[1] ?? '').toLowerCase();
            if (!['delete', 'timeout'].includes(action)) return context.fail('Action invalide', 'Choix : `delete` ou `timeout`.');
            target.action = action;
            db.save();
            return context.ok('Action modifiée', `${label} : ${action === 'timeout' ? 'suppression et timeout' : 'suppression'}.`);
          }
          return context.fail('Action inconnue', 'Utilise `on`, `off`, `action` ou `status`.');
        },
      });
    },
  },
  {
    name: 'antibot',
    category: 'security',
    description: 'Expulser les bots ajoutés sans autorisation',
    usage: '+antibot <on|off|allow <id>|remove <id>|list|status>',
    userPerms: ['ManageGuild'],
    botPerms: ['KickMembers'],
    async execute(ctx) {
      if (!ctx.cfg.security.botGuard) ctx.cfg.security.botGuard = { enabled: false, whitelist: [] };
      const guard = ctx.cfg.security.botGuard;
      if (!Array.isArray(guard.whitelist)) guard.whitelist = [];
      const sub = (ctx.args[0] ?? '').toLowerCase();
      if (!sub || sub === 'status') {
        return ctx.reply(panel({
          title: 'Protection des bots',
          fields: [
            { name: 'État', value: state(guard.enabled) },
            { name: 'Bots autorisés', value: guard.whitelist.length ? guard.whitelist.map((id) => `<@${id}>`).join(', ') : 'Aucun' },
            { name: 'Utilisation', value: '`+antibot on`, `+antibot allow <id>`, `+antibot remove <id>`' },
          ],
        }));
      }
      if (['on', 'off'].includes(sub)) {
        guard.enabled = sub === 'on';
        db.save();
        return ctx.ok(`Protection des bots ${guard.enabled ? 'activée' : 'désactivée'}`, guard.enabled ? 'Tout bot non autorisé sera expulsé à son arrivée.' : 'Les bots peuvent de nouveau rejoindre le serveur.');
      }
      if (sub === 'list' || sub === 'liste') {
        return ctx.reply(panel({ title: 'Bots autorisés', body: guard.whitelist.length ? guard.whitelist.map((id) => `- <@${id}>`).join('\n') : 'Aucun bot autorisé.' }));
      }
      if (sub === 'allow' || sub === 'remove' || sub === 'retirer') {
        const raw = String(ctx.args[1] ?? '').replace(/[<@!>]/g, '');
        if (!/^\d{17,20}$/.test(raw)) return ctx.fail('Identifiant invalide', 'Donne l’identifiant du bot.');
        if (sub === 'allow') {
          if (!guard.whitelist.includes(raw)) guard.whitelist.push(raw);
          db.save();
          return ctx.ok('Bot autorisé', `<@${raw}> pourra rester sur le serveur.`);
        }
        const before = guard.whitelist.length;
        guard.whitelist = guard.whitelist.filter((id) => id !== raw);
        if (guard.whitelist.length === before) return ctx.info('Pas dans la liste', `<@${raw}> n’est pas autorisé.`);
        db.save();
        return ctx.ok('Bot retiré', `<@${raw}> n’est plus autorisé.`);
      }
      return ctx.fail('Action inconnue', 'Utilise `on`, `off`, `allow`, `remove`, `list` ou `status`.');
    },
  },
  {
    name: 'trustadd',
    category: 'security',
    description: 'Exempter un rôle des protections supplémentaires',
    usage: '+trustadd <rôle>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const resolved = requireRole(ctx);
      if (resolved.error) return resolved.error;
      const list = guards(ctx).trustedRoles;
      if (list.includes(resolved.role.id)) return ctx.info('Déjà exempté', `<@&${resolved.role.id}> est déjà un rôle de confiance.`);
      list.push(resolved.role.id);
      db.save();
      return ctx.ok('Rôle de confiance ajouté', `<@&${resolved.role.id}> n’est plus concerné par les protections supplémentaires.`);
    },
  },
  {
    name: 'trustremove',
    category: 'security',
    description: 'Retirer un rôle de la liste de confiance',
    usage: '+trustremove <rôle>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const resolved = requireRole(ctx);
      if (resolved.error) return resolved.error;
      const list = guards(ctx).trustedRoles;
      if (!list.includes(resolved.role.id)) return ctx.info('Pas dans la liste', `<@&${resolved.role.id}> n’est pas un rôle de confiance.`);
      ctx.cfg.security.guards.trustedRoles = list.filter((id) => id !== resolved.role.id);
      db.save();
      return ctx.ok('Rôle retiré', `<@&${resolved.role.id}> est de nouveau concerné par les protections.`);
    },
  },
  {
    name: 'trustlist',
    category: 'security',
    description: 'Lister les rôles de confiance exemptés des protections',
    usage: '+trustlist',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const list = guards(ctx).trustedRoles;
      return ctx.reply(panel({
        title: 'Rôles de confiance',
        body: list.length ? list.map((id) => `- <@&${id}>`).join('\n') : 'Aucun rôle de confiance.',
        fields: [{ name: 'Total', value: `${list.length}` }],
      }));
    },
  },
  {
    name: 'guardignore',
    category: 'security',
    description: 'Ignorer les protections supplémentaires dans certains salons',
    usage: '+guardignore <add|remove|list> [#salon]',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const g = guards(ctx);
      const sub = (ctx.args[0] ?? '').toLowerCase();
      if (!sub || sub === 'list' || sub === 'liste') {
        return ctx.reply(panel({
          title: 'Salons ignorés',
          body: g.ignoredChannels.length ? g.ignoredChannels.map((id) => `- <#${id}>`).join('\n') : 'Aucun salon ignoré.',
          fields: [{ name: 'Total', value: `${g.ignoredChannels.length}` }],
        }));
      }
      if (!['add', 'remove', 'retirer'].includes(sub)) return ctx.fail('Action inconnue', 'Utilise `add`, `remove` ou `list`.');
      const channel = resolveChannel(ctx.message, ctx.args[1]) ?? (['ici', 'here'].includes((ctx.args[1] ?? '').toLowerCase()) ? ctx.channel : null);
      if (!channel) return ctx.fail('Salon introuvable', 'Mentionne un salon.');
      if (sub === 'add') {
        if (!g.ignoredChannels.includes(channel.id)) g.ignoredChannels.push(channel.id);
        db.save();
        return ctx.ok('Salon ignoré', `Les protections supplémentaires ne s’appliquent plus dans <#${channel.id}>.`);
      }
      const before = g.ignoredChannels.length;
      ctx.cfg.security.guards.ignoredChannels = g.ignoredChannels.filter((id) => id !== channel.id);
      if (ctx.cfg.security.guards.ignoredChannels.length === before) return ctx.info('Pas dans la liste', `<#${channel.id}> n’est pas ignoré.`);
      db.save();
      return ctx.ok('Salon retiré', `<#${channel.id}> est de nouveau surveillé.`);
    },
  },
  {
    name: 'guardstatus',
    category: 'security',
    description: 'Afficher l’état des protections supplémentaires',
    usage: '+guardstatus',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const g = guards(ctx);
      const botGuard = ctx.cfg.security.botGuard ?? { enabled: false, whitelist: [] };
      return ctx.reply(panel({
        title: 'Protections supplémentaires',
        fields: [
          { name: 'Âge du compte', value: `${state(g.minAccountAge?.enabled)} · ${g.minAccountAge?.days ?? 7} j · ${g.minAccountAge?.action ?? 'alert'}` },
          { name: 'Mentions massives', value: `${state(g.antiMention?.enabled)} · max ${g.antiMention?.max ?? 5} · ${g.antiMention?.action ?? 'delete'}` },
          { name: 'Majuscules', value: `${state(g.antiCaps?.enabled)} · ${g.antiCaps?.percent ?? 70}% · ${g.antiCaps?.action ?? 'delete'}` },
          { name: 'Émojis', value: `${state(g.antiEmoji?.enabled)} · max ${g.antiEmoji?.max ?? 8} · ${g.antiEmoji?.action ?? 'delete'}` },
          { name: 'Anti-phishing', value: `${state(g.antiPhish?.enabled)} · ${g.antiPhish?.action ?? 'delete'}` },
          { name: 'Protection des bots', value: `${state(botGuard.enabled)} · ${(botGuard.whitelist ?? []).length} autorisé(s)` },
          { name: 'Rôles de confiance', value: `${g.trustedRoles.length}` },
          { name: 'Salons ignorés', value: `${g.ignoredChannels.length}` },
        ],
      }));
    },
  },
  {
    name: 'captcharole',
    category: 'security',
    description: 'Définir le rôle donné après le captcha',
    usage: '+captcharole <rôle|off>',
    userPerms: ['ManageGuild'],
    botPerms: ['ManageRoles'],
    async execute(ctx) {
      const captcha = require('../core/captcha').settings(ctx.cfg);
      if (!ctx.args.length) return ctx.info('Rôle vérifié', `Rôle actuel : ${captcha.roleId ? `<@&${captcha.roleId}>` : 'aucun'}.`);
      if (['off', 'aucun', 'none'].includes((ctx.args[0] ?? '').toLowerCase())) {
        captcha.roleId = null;
        db.save();
        return ctx.ok('Rôle vérifié retiré', 'Le captcha ne donnera plus de rôle après réussite.');
      }
      const resolved = requireRole(ctx);
      if (resolved.error) return resolved.error;
      captcha.roleId = resolved.role.id;
      db.save();
      return ctx.ok('Rôle vérifié défini', `<@&${resolved.role.id}> sera donné après le captcha.`);
    },
  },
  {
    name: 'captchachannel',
    category: 'security',
    description: 'Définir le salon où le captcha est envoyé',
    usage: '+captchachannel <#salon|off>',
    userPerms: ['ManageGuild'],
    botPerms: ['ManageChannels'],
    async execute(ctx) {
      const captcha = require('../core/captcha').settings(ctx.cfg);
      if (!ctx.args.length) return ctx.info('Salon du captcha', `Salon actuel : ${captcha.channelId ? `<#${captcha.channelId}>` : 'aucun'}.`);
      if (['off', 'aucun', 'none'].includes((ctx.args[0] ?? '').toLowerCase())) {
        captcha.channelId = null;
        db.save();
        return ctx.ok('Salon du captcha retiré', 'Le captcha ne sera plus envoyé.');
      }
      const channel = resolveChannel(ctx.message, ctx.args[0]);
      if (!channel) return ctx.fail('Salon introuvable', 'Mentionne un salon textuel.');
      captcha.channelId = channel.id;
      db.save();
      return ctx.ok('Salon du captcha défini', `Les nouveaux captchas iront dans <#${channel.id}>.`);
    },
  },
  {
    name: 'verify',
    category: 'security',
    description: 'Vérifier manuellement un membre',
    usage: '+verify <membre>',
    userPerms: ['ManageRoles'],
    botPerms: ['ManageRoles'],
    async execute(ctx) {
      const { member, error } = await requireMember(ctx);
      if (error) return error;
      const captcha = require('../core/captcha').settings(ctx.cfg);
      if (!captcha.roleId) return ctx.fail('Rôle vérifié non configuré', 'Définis-le avec `+captcharole <rôle>`.');
      await member.roles.add(captcha.roleId, `Vérifié par ${ctx.author.tag}`).catch(() => null);
      if (captcha.unverifiedRoleId && member.roles.cache.has(captcha.unverifiedRoleId)) {
        await member.roles.remove(captcha.unverifiedRoleId, `Vérifié par ${ctx.author.tag}`).catch(() => null);
      }
      return ctx.ok('Membre vérifié', `<@${member.id}> a reçu <@&${captcha.roleId}>.`);
    },
  },
  {
    name: 'unverify',
    category: 'security',
    description: 'Retirer la vérification à un membre',
    usage: '+unverify <membre>',
    userPerms: ['ManageRoles'],
    botPerms: ['ManageRoles'],
    async execute(ctx) {
      const { member, error } = await requireMember(ctx);
      if (error) return error;
      const captcha = require('../core/captcha').settings(ctx.cfg);
      if (!captcha.roleId) return ctx.fail('Rôle vérifié non configuré', 'Définis-le avec `+captcharole <rôle>`.');
      if (member.roles.cache.has(captcha.roleId)) await member.roles.remove(captcha.roleId, `Vérification retirée par ${ctx.author.tag}`).catch(() => null);
      if (captcha.unverifiedRoleId) await member.roles.add(captcha.unverifiedRoleId, `Vérification retirée par ${ctx.author.tag}`).catch(() => null);
      return ctx.ok('Vérification retirée', `<@${member.id}> n’est plus vérifié.`);
    },
  },
  {
    name: 'report',
    category: 'security',
    description: 'Signaler un membre au staff',
    usage: '+report <membre> <raison>',
    botPerms: ['SendMessages'],
    async execute(ctx) {
      const { target, member, error } = await requireMember(ctx);
      if (error) return error;
      const reason = (target.reason ?? '').trim();
      if (!reason) return ctx.fail('Raison manquante', 'Explique le problème : `+report @membre insulte dans le salon`.');
      const settings = ctx.cfg.reports ?? { enabled: false, channelId: null };
      if (!settings.enabled || !settings.channelId) return ctx.fail('Signalements désactivés', 'Un administrateur doit configurer `+reportchannel #salon`.');
      const channel = ctx.guild.channels.cache.get(settings.channelId) ?? (await ctx.guild.channels.fetch(settings.channelId).catch(() => null));
      if (!channel?.isSendable?.()) return ctx.fail('Salon introuvable', 'Le salon des signalements est introuvable.');
      if (!Array.isArray(ctx.cfg.reports.entries)) ctx.cfg.reports.entries = [];
      ctx.cfg.reports.counter = (Number(ctx.cfg.reports.counter) || 0) + 1;
      const reportId = ctx.cfg.reports.counter;
      ctx.cfg.reports.entries.unshift({
        id: reportId,
        targetId: member.id,
        authorId: ctx.author.id,
        reason: cut(reason, 800),
        channelId: ctx.channel.id,
        status: 'open',
        handledBy: null,
        createdAt: Date.now(),
      });
      if (ctx.cfg.reports.entries.length > 200) ctx.cfg.reports.entries.length = 200;
      db.save();
      await channel
        .send(
          comp.payload(
            comp.panel({
              title: `Signalement #${reportId}`,
              body: cut(reason, 800),
              fields: [
                { name: 'Référence', value: `#${reportId}` },
                { name: 'Membre signalé', value: `<@${member.id}> (${member.user?.tag ?? member.id})` },
                { name: 'Signalé par', value: `<@${ctx.author.id}>` },
                { name: 'Salon', value: `<#${ctx.channel.id}>` },
              ],
              footer: 'VORTEX AGENT - Signalements',
              color: COLORS.base,
              humor: false,
            }),
            { mentions: { parse: [] } },
          ),
        )
        .catch(() => null);
      return ctx.ok('Signalement envoyé', 'Le staff a reçu ton signalement.', [
        { name: 'Référence', value: `#${reportId}` },
        { name: 'Membre', value: `<@${member.id}>` },
        { name: 'Raison', value: cut(reason, 200) },
      ]);
    },
  },
  {
    name: 'guardreset',
    category: 'security',
    description: 'Réinitialiser les protections supplémentaires',
    usage: '+guardreset confirmer',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      if ((ctx.args[0] ?? '').toLowerCase() !== 'confirmer') {
        return ctx.warn('Confirmation requise', 'Écris `+guardreset confirmer` pour remettre à zéro les protections supplémentaires, les rôles de confiance et les salons ignorés.');
      }
      ctx.cfg.security.guards = {
        minAccountAge: { enabled: false, days: 7, action: 'alert' },
        antiMention: { enabled: false, max: 5, action: 'delete' },
        antiCaps: { enabled: false, percent: 70, minLength: 8, action: 'delete' },
        antiEmoji: { enabled: false, max: 8, action: 'delete' },
        antiPhish: { enabled: false, action: 'delete' },
        trustedRoles: [],
        ignoredChannels: [],
      };
      if (!ctx.cfg.security.botGuard) ctx.cfg.security.botGuard = { enabled: false, whitelist: [] };
      ctx.cfg.security.botGuard.enabled = false;
      ctx.cfg.security.botGuard.whitelist = [];
      db.save();
      return ctx.ok('Protections réinitialisées', 'Toutes les protections supplémentaires sont désactivées et leurs listes sont vidées.');
    },
  },
  {
    name: 'reportchannel',
    category: 'security',
    description: 'Configurer le salon qui reçoit les signalements',
    usage: '+reportchannel <#salon|off|status>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      if (!ctx.cfg.reports) ctx.cfg.reports = { enabled: false, channelId: null };
      const settings = ctx.cfg.reports;
      const sub = (ctx.args[0] ?? '').toLowerCase();
      if (!sub || sub === 'status') {
        return ctx.reply(panel({
          title: 'Salon des signalements',
          fields: [
            { name: 'État', value: state(settings.enabled) },
            { name: 'Salon', value: settings.channelId ? `<#${settings.channelId}>` : 'Non défini' },
            { name: 'Utilisation', value: '`+report <membre> <raison>` · `+reportchannel #salon` · `+reportchannel off`' },
          ],
        }));
      }
      if (sub === 'off') {
        settings.enabled = false;
        db.save();
        return ctx.ok('Signalements désactivés', 'Les membres ne peuvent plus signaler.');
      }
      const channel = resolveChannel(ctx.message, ctx.args[0]);
      if (!channel) return ctx.fail('Salon introuvable', 'Mentionne un salon textuel.');
      settings.channelId = channel.id;
      settings.enabled = true;
      db.save();
      return ctx.ok('Salon des signalements configuré', `Les signalements arriveront dans <#${channel.id}>.`);
    },
  },
  {
    name: 'securitywhitelist',
    category: 'security',
    description: 'Afficher toutes les listes blanches de sécurité',
    usage: '+securitywhitelist',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const sec = ctx.cfg.security ?? {};
      const words = sec.words ?? {};
      const g = guards(ctx);
      const join = (list, format = (id) => `<#${id}>`, empty = 'Aucun') => (list?.length ? list.map(format).join(', ') : empty);
      return ctx.reply(panel({
        title: 'Listes blanches de sécurité',
        fields: [
          { name: 'Liens autorisés', value: join(sec.antilink?.whitelist ?? [], (domain) => `\`${domain}\``) },
          { name: 'Invitations autorisées', value: join(sec.antiinvite?.whitelist ?? [], (code) => `discord.gg/${code}`) },
          { name: 'Rôles exemptés du filtre', value: join(words.exemptRoles ?? [], (id) => `<@&${id}>`) },
          { name: 'Salons exemptés du filtre', value: join(words.exemptChannels ?? []) },
          { name: 'Rôles de confiance', value: join(g.trustedRoles, (id) => `<@&${id}>`) },
          { name: 'Salons ignorés', value: join(g.ignoredChannels) },
          { name: 'Bots autorisés', value: join(sec.botGuard?.whitelist ?? [], (id) => `<@${id}>`) },
        ],
      }));
    },
  },
];

module.exports = securityCommands;
