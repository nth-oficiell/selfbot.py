'use strict';

// Commandes d’automatisation : nettoyage, rôles temporaires, vocal dynamique,
// messages récurrents, compteurs, réponses regex et diagnostics.
const { ChannelType, PermissionFlagsBits } = require('discord.js');
const db = require('../core/database');
const kit = require('../core/extraKit');
const { parseDuration, formatDuration } = require('../core/duration');
const { hierarchyProblem } = require('../core/guards');

const { panel, requireMember, requireRole, state, cut, confirmed, resolveChannel, resolveOverwriteTarget, permissionKey, permissionLabel } = kit;

const STAT_TYPES = ['membres', 'humains', 'bots', 'boosts', 'roles', 'salons', 'emojis'];

function ensureArray(config, key) {
  if (!Array.isArray(config[key])) config[key] = [];
  return config[key];
}

function resolveCategory(ctx, token) {
  if (!token) return null;
  const mentioned = ctx.message.mentions?.channels?.first?.() ?? null;
  const stripped = kit.resolveTarget ? String(token).replace(/[<#!>]/g, '') : token;
  const channel = mentioned ?? ctx.guild.channels.cache.get(stripped) ?? null;
  if (!channel || channel.type !== ChannelType.GuildCategory) return null;
  return channel;
}

function inviteCode(raw) {
  return String(raw ?? '')
    .trim()
    .replace(/^(?:https?:\/\/)?(?:www\.)?discord(?:\.gg|\.com\/invite)\//i, '')
    .split(/[?#/]/)[0]
    .toLowerCase();
}

function daysUntilBirthday(day, month) {
  const now = new Date();
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  let target = Date.UTC(now.getUTCFullYear(), month - 1, day);
  if (target < today) target = Date.UTC(now.getUTCFullYear() + 1, month - 1, day);
  return Math.round((target - today) / 86_400_000);
}

const commands = [
  {
    name: 'autodelete',
    category: 'automation',
    description: 'Supprimer automatiquement les messages de commande après un délai',
    usage: '+autodelete <on|off|status> [secondes]',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      if (!ctx.cfg.autoDelete) ctx.cfg.autoDelete = { enabled: false, delaySeconds: 5 };
      const settings = ctx.cfg.autoDelete;
      const sub = (ctx.args[0] ?? 'status').toLowerCase();
      if (sub === 'status') {
        return ctx.reply(panel({ title: 'Suppression automatique des commandes', fields: [{ name: 'État', value: state(settings.enabled) }, { name: 'Délai', value: `${settings.delaySeconds} seconde(s)` }], footer: 'Automatisation VORTEX' }));
      }
      const parsed = kit.booleanArg(sub);
      if (parsed === null) return ctx.fail('Utilisation incorrecte', 'Utilise `+autodelete on 5` ou `off`.');
      settings.enabled = parsed;
      const seconds = Number.parseInt(ctx.args[1], 10);
      if (Number.isFinite(seconds) && seconds >= 1) settings.delaySeconds = Math.min(300, seconds);
      db.save();
      return ctx.ok('Suppression automatique modifiée', `Les commandes seront supprimées après ${settings.delaySeconds} seconde(s) : ${state(settings.enabled)}.`);
    },
  },
  {
    name: 'autopin',
    category: 'automation',
    description: 'Épingler automatiquement les messages d’un salon',
    usage: '+autopin <#salon|off|status>',
    userPerms: ['ManageMessages'],
    botPerms: ['SendMessages', 'ManageMessages'],
    async execute(ctx) {
      if (!ctx.cfg.autoPin) ctx.cfg.autoPin = { enabled: false, channels: [] };
      const settings = ctx.cfg.autoPin;
      if (!Array.isArray(settings.channels)) settings.channels = [];
      const sub = (ctx.args[0] ?? 'status').toLowerCase();
      if (!sub || sub === 'status') {
        return ctx.reply(panel({ title: 'Épinglage automatique', fields: [{ name: 'État', value: state(settings.enabled) }, { name: 'Salons', value: settings.channels.length ? settings.channels.map((id) => `<#${id}>`).join(', ') : 'Aucun' }], footer: 'Automatisation VORTEX' }));
      }
      if (['off', 'non', 'disable'].includes(sub)) {
        settings.enabled = false;
        db.save();
        return ctx.ok('Épinglage automatique désactivé', 'Les nouveaux messages ne seront plus épinglés.');
      }
      const channel = resolveChannel(ctx.message, ctx.args[0]);
      if (!channel) return ctx.fail('Salon introuvable', 'Mentionne un salon : `+autopin #annonces`.');
      if (!settings.channels.includes(channel.id)) settings.channels.push(channel.id);
      settings.enabled = true;
      db.save();
      return ctx.ok('Épinglage automatique activé', `Les messages de <#${channel.id}> seront épinglés automatiquement.`);
    },
  },
  {
    name: 'autoslow',
    category: 'automation',
    description: 'Activer le mode lent automatiquement en cas de flood',
    usage: '+autoslow <on|off|status> [messages] [secondes] [mode_lent]',
    userPerms: ['ManageChannels'],
    botPerms: ['SendMessages', 'ManageChannels'],
    async execute(ctx) {
      if (!ctx.cfg.autoSlow) ctx.cfg.autoSlow = { enabled: false, messages: 8, seconds: 10, slowmodeSeconds: 15 };
      const settings = ctx.cfg.autoSlow;
      const sub = (ctx.args[0] ?? 'status').toLowerCase();
      if (sub === 'status') {
        return ctx.reply(panel({ title: 'Mode lent automatique', fields: [{ name: 'État', value: state(settings.enabled) }, { name: 'Seuil', value: `${settings.messages} messages / ${settings.seconds}s` }, { name: 'Mode lent appliqué', value: `${settings.slowmodeSeconds}s` }], footer: 'Automatisation VORTEX' }));
      }
      const parsed = kit.booleanArg(sub);
      if (parsed === null) return ctx.fail('Utilisation incorrecte', 'Utilise `+autoslow on 8 10 15`.');
      settings.enabled = parsed;
      const [, messages, seconds, slow] = ctx.args.map((arg) => Number.parseInt(arg, 10));
      if (Number.isFinite(messages) && messages >= 3) settings.messages = Math.min(50, messages);
      if (Number.isFinite(seconds) && seconds >= 2) settings.seconds = Math.min(120, seconds);
      if (Number.isFinite(slow) && slow >= 5) settings.slowmodeSeconds = Math.min(21600, slow);
      db.save();
      return ctx.ok('Mode lent automatique modifié', `Auto-slow ${state(parsed)} : ${settings.messages} messages en ${settings.seconds}s déclenchent ${settings.slowmodeSeconds}s de mode lent.`);
    },
  },
  {
    name: 'autothreadarchive',
    category: 'automation',
    description: 'Archiver automatiquement les fils inactifs',
    usage: '+autothreadarchive <on|off|status> [jours]',
    userPerms: ['ManageThreads'],
    async execute(ctx) {
      if (!ctx.cfg.autoThreadArchive) ctx.cfg.autoThreadArchive = { enabled: false, days: 7 };
      const settings = ctx.cfg.autoThreadArchive;
      const sub = (ctx.args[0] ?? 'status').toLowerCase();
      if (sub === 'status') {
        return ctx.reply(panel({ title: 'Archivage automatique des fils', fields: [{ name: 'État', value: state(settings.enabled) }, { name: 'Délai', value: `${settings.days} jour(s)` }], footer: 'Automatisation VORTEX' }));
      }
      const parsed = kit.booleanArg(sub);
      if (parsed === null) return ctx.fail('Utilisation incorrecte', 'Utilise `+autothreadarchive on 7`.');
      settings.enabled = parsed;
      const days = Number.parseInt(ctx.args[1], 10);
      if (Number.isFinite(days) && days >= 1) settings.days = Math.min(180, days);
      db.save();
      return ctx.ok('Archivage automatique modifié', `${state(parsed)} : les fils inactifs depuis ${settings.days} jour(s) seront archivés.`);
    },
  },
  {
    name: 'autonick',
    category: 'automation',
    description: 'Définir un pseudo automatique pour les nouveaux membres',
    usage: '+autonick <modèle|off|status>',
    userPerms: ['ManageNicknames'],
    botPerms: ['SendMessages', 'ManageNicknames'],
    async execute(ctx) {
      if (!ctx.cfg.autoNick) ctx.cfg.autoNick = { template: null };
      const sub = (ctx.args[0] ?? 'status').toLowerCase();
      if (sub === 'status' || !ctx.args.length) {
        return ctx.reply(panel({ title: 'Pseudo automatique', fields: [{ name: 'Modèle', value: ctx.cfg.autoNick.template ? `\`${ctx.cfg.autoNick.template}\`` : 'Aucun' }], footer: 'Automatisation VORTEX' }));
      }
      if (['off', 'non', 'aucun'].includes(sub)) {
        ctx.cfg.autoNick.template = null;
        db.save();
        return ctx.ok('Pseudo automatique désactivé', 'Les nouveaux membres garderont leur pseudo actuel.');
      }
      const template = ctx.args.join(' ').trim();
      if (!template || template.length > 60) return ctx.fail('Modèle invalide', 'Utilise par exemple `+autonick {username} | {server}` (60 caractères max).');
      ctx.cfg.autoNick.template = template;
      db.save();
      return ctx.ok('Pseudo automatique enregistré', `Modèle : \`${template}\`.`, [
        { name: 'Variables', value: '{user}, {username}, {tag}, {server}, {membercount}' },
      ]);
    },
  },
  {
    name: 'temprole',
    category: 'automation',
    description: 'Donner un rôle à un membre pour une durée limitée',
    usage: '+temprole <membre> <rôle> <durée>',
    userPerms: ['ManageRoles'],
    botPerms: ['SendMessages', 'ManageRoles'],
    async execute(ctx) {
      const { target, error, member } = await requireMember(ctx);
      if (error) return error;
      const roleResult = kit.resolveRole(ctx.message, ctx.args.slice(1));
      if (!roleResult.role) return ctx.fail('Rôle introuvable', 'Utilise `+temprole @membre @rôle 2h`.');
      const role = roleResult.role;
      const duration = parseDuration(roleResult.rest.join(' '));
      if (!duration) return ctx.fail('Durée invalide', 'Exemples : `10m`, `2h`, `3j`.');
      const me = ctx.guild.members.me;
      if (role.managed) return ctx.fail('Rôle géré', 'Ce rôle est géré par une intégration.');
      if (me && role.position >= (me.roles?.highest?.position ?? 0)) return ctx.fail('Hiérarchie insuffisante', 'Mon rôle est trop bas pour attribuer ce rôle.');
      const problem = hierarchyProblem(ctx.member ?? ctx.author, member, ctx.guild);
      if (problem) return ctx.fail('Action impossible', problem);
      const added = await member.roles.add(role, `Rôle temporaire (${formatDuration(duration)}) - ${ctx.author.tag}`)?.then(() => true).catch(() => false);
      if (!added) return ctx.fail('Ajout impossible', 'Je ne peux pas ajouter ce rôle à ce membre.');
      ensureArray(ctx.cfg, 'tempRoles');
      ctx.cfg.tempRoleCounter = (Number(ctx.cfg.tempRoleCounter) || 0) + 1;
      const entry = { id: ctx.cfg.tempRoleCounter, userId: target.id, roleId: role.id, expiresAt: Date.now() + duration, createdAt: Date.now(), by: ctx.author.id };
      ctx.cfg.tempRoles.push(entry);
      db.save();
      return ctx.ok('Rôle temporaire attribué', `<@&${role.id}> donné à <@${target.id}> pour ${formatDuration(duration)}.`, [
        { name: 'Expiration', value: `<t:${Math.floor(entry.expiresAt / 1000)}:R>` },
        { name: 'Référence', value: `#${entry.id}` },
      ]);
    },
  },
  {
    name: 'temproles',
    category: 'automation',
    description: 'Lister les rôles temporaires actifs',
    usage: '+temproles [membre]',
    userPerms: ['ManageRoles'],
    async execute(ctx) {
      let filterId = null;
      if (ctx.args.length) {
        const { target, error } = await requireMember(ctx);
        if (error) return error;
        filterId = target.id;
      }
      const list = ensureArray(ctx.cfg, 'tempRoles').filter((entry) => !filterId || entry.userId === filterId).sort((a, b) => a.expiresAt - b.expiresAt);
      if (!list.length) return ctx.info('Aucun rôle temporaire', 'Aucun rôle temporaire actif.');
      const lines = list.slice(0, 30).map((entry) => `- **#${entry.id}** · <@${entry.userId}> · <@&${entry.roleId}> · expire <t:${Math.floor(entry.expiresAt / 1000)}:R>`);
      return ctx.reply(panel({ title: 'Rôles temporaires actifs', body: lines.join('\n'), fields: [{ name: 'Total', value: `${list.length}` }], footer: 'Automatisation VORTEX' }));
    },
  },
  {
    name: 'temprolecancel',
    category: 'automation',
    description: 'Annuler les rôles temporaires d’un membre',
    usage: '+temprolecancel <membre> [rôle]',
    userPerms: ['ManageRoles'],
    botPerms: ['SendMessages', 'ManageRoles'],
    async execute(ctx) {
      const { target, error, member } = await requireMember(ctx);
      if (error) return error;
      const roleArg = ctx.args.slice(1).find((token) => /^\d{17,20}$/.test(kit.cut(token, 30).replace(/[<@&>]/g, '')));
      const list = ensureArray(ctx.cfg, 'tempRoles');
      const matches = list.filter((entry) => entry.userId === target.id && (!roleArg || entry.roleId === roleArg.replace(/[<@&>]/g, '')));
      if (!matches.length) return ctx.info('Aucun rôle temporaire', `<@${target.id}> n’a aucun rôle temporaire correspondant.`);
      let removed = 0;
      for (const entry of matches) {
        const ok = await member.roles.remove(entry.roleId, 'Annulation du rôle temporaire VORTEX')?.then(() => true).catch(() => false);
        if (ok) removed += 1;
      }
      ctx.cfg.tempRoles = list.filter((entry) => !matches.includes(entry));
      db.save();
      return ctx.ok('Rôles temporaires annulés', `${matches.length} entrée(s) supprimée(s), ${removed} rôle(s) retiré(s) à <@${target.id}>.`);
    },
  },
  {
    name: 'stickyroles',
    category: 'automation',
    description: 'Restaurer les rôles d’un membre qui revient sur le serveur',
    usage: '+stickyroles <on|off|status>',
    userPerms: ['ManageRoles'],
    async execute(ctx) {
      if (!ctx.cfg.stickyRoles) ctx.cfg.stickyRoles = { enabled: false, exemptRoles: [], saved: {} };
      const settings = ctx.cfg.stickyRoles;
      const sub = (ctx.args[0] ?? 'status').toLowerCase();
      if (sub === 'status') {
        return ctx.reply(panel({ title: 'Rôles persistants', fields: [{ name: 'État', value: state(settings.enabled) }, { name: 'Membres enregistrés', value: `${Object.keys(settings.saved ?? {}).length}` }, { name: 'Rôles exemptés', value: `${settings.exemptRoles?.length ?? 0}` }], footer: 'Automatisation VORTEX' }));
      }
      const parsed = kit.booleanArg(sub);
      if (parsed === null) return ctx.fail('Utilisation incorrecte', 'Utilise `+stickyroles on`, `off` ou `status`.');
      settings.enabled = parsed;
      db.save();
      return ctx.ok('Rôles persistants modifiés', parsed ? 'Les rôles des membres partants seront mémorisés et restaurés à leur retour.' : 'Les rôles ne seront plus restaurés automatiquement.');
    },
  },
  {
    name: 'stickyrolesexempt',
    category: 'automation',
    description: 'Gérer les rôles exclus de la restauration automatique',
    usage: '+stickyrolesexempt <ajouter|retirer|liste> [rôle]',
    userPerms: ['ManageRoles'],
    async execute(ctx) {
      if (!ctx.cfg.stickyRoles) ctx.cfg.stickyRoles = { enabled: false, exemptRoles: [], saved: {} };
      const settings = ctx.cfg.stickyRoles;
      if (!Array.isArray(settings.exemptRoles)) settings.exemptRoles = [];
      const sub = (ctx.args[0] ?? 'liste').toLowerCase();
      if (sub === 'liste' || sub === 'list') {
        if (!settings.exemptRoles.length) return ctx.info('Aucun rôle exempté', 'Tous les rôles sont restaurés quand `+stickyroles` est actif.');
        const lines = settings.exemptRoles.map((id) => `- <@&${id}>`);
        return ctx.reply(panel({ title: 'Rôles exemptés de restauration', body: lines.join('\n'), fields: [{ name: 'Total', value: `${settings.exemptRoles.length}` }], footer: 'Automatisation VORTEX' }));
      }
      const { role, error } = requireRole(ctx, ctx.args.slice(1));
      if (error) return error;
      if (['ajouter', 'add'].includes(sub)) {
        if (!settings.exemptRoles.includes(role.id)) settings.exemptRoles.push(role.id);
        db.save();
        return ctx.ok('Rôle exempté', `<@&${role.id}> ne sera plus restauré automatiquement.`);
      }
      if (['retirer', 'remove', 'delete'].includes(sub)) {
        settings.exemptRoles = settings.exemptRoles.filter((id) => id !== role.id);
        db.save();
        return ctx.ok('Exemption retirée', `<@&${role.id}> pourra de nouveau être restauré.`);
      }
      return ctx.fail('Utilisation incorrecte', 'Utilise `+stickyrolesexempt ajouter @rôle`, `retirer @rôle` ou `liste`.');
    },
  },
  {
    name: 'stickyrolesclean',
    category: 'automation',
    description: 'Vider la mémoire des rôles persistants',
    usage: '+stickyrolesclean confirmer',
    userPerms: ['ManageRoles'],
    async execute(ctx) {
      if (!ctx.cfg.stickyRoles?.enabled && !Object.keys(ctx.cfg.stickyRoles?.saved ?? {}).length) return ctx.info('Rien à nettoyer', 'Aucun rôle persistant enregistré.');
      if (!confirmed(ctx)) return ctx.warn('Confirmation requise', 'Ajoute `confirmer` pour oublier tous les rôles mémorisés.');
      const count = Object.keys(ctx.cfg.stickyRoles.saved ?? {}).length;
      ctx.cfg.stickyRoles.saved = {};
      db.save();
      return ctx.ok('Mémoire vidée', `${count} membre(s) retiré(s) de la mémoire des rôles persistants.`);
    },
  },
  {
    name: 'voicemaster',
    category: 'automation',
    description: 'Activer les salons vocaux temporaires',
    usage: '+voicemaster <on|off|status>',
    userPerms: ['ManageChannels'],
    botPerms: ['SendMessages', 'ManageChannels'],
    async execute(ctx) {
      if (!ctx.cfg.voiceMaster) ctx.cfg.voiceMaster = { enabled: false, hubChannelId: null, categoryId: null, nameTemplate: 'Salon de {username}', userLimit: 0, active: {} };
      const settings = ctx.cfg.voiceMaster;
      const sub = (ctx.args[0] ?? 'status').toLowerCase();
      if (sub === 'status') {
        return ctx.reply(panel({ title: 'Salons vocaux temporaires', fields: [{ name: 'État', value: state(settings.enabled) }, { name: 'Salon déclencheur', value: settings.hubChannelId ? `<#${settings.hubChannelId}>` : 'Non défini' }, { name: 'Catégorie', value: settings.categoryId ? `<#${settings.categoryId}>` : 'Celle du salon déclencheur' }, { name: 'Modèle', value: settings.nameTemplate }, { name: 'Limite', value: settings.userLimit ? `${settings.userLimit} membre(s)` : 'Illimitée' }, { name: 'Salons actifs', value: `${Object.keys(settings.active ?? {}).length}` }], footer: 'Automatisation VORTEX' }));
      }
      const parsed = kit.booleanArg(sub);
      if (parsed === null) return ctx.fail('Utilisation incorrecte', 'Utilise `+voicemaster on`, `off` ou `status`.');
      if (parsed && !settings.hubChannelId) return ctx.fail('Salon déclencheur manquant', 'Définis-le avec `+voicemasterhub #salon` avant d’activer.');
      settings.enabled = parsed;
      db.save();
      return ctx.ok('Salons vocaux temporaires modifiés', parsed ? 'Rejoindre le salon déclencheur créera un salon vocal personnel.' : 'Les membres qui rejoignent le salon déclencheur resteront dedans.');
    },
  },
  {
    name: 'voicemasterhub',
    category: 'automation',
    description: 'Définir le salon vocal qui crée les salons temporaires',
    usage: '+voicemasterhub <#salon>',
    userPerms: ['ManageChannels'],
    async execute(ctx) {
      if (!ctx.cfg.voiceMaster) ctx.cfg.voiceMaster = { enabled: false, hubChannelId: null, categoryId: null, nameTemplate: 'Salon de {username}', userLimit: 0, active: {} };
      const channel = resolveChannel(ctx.message, ctx.args[0]);
      if (!channel) return ctx.fail('Salon introuvable', 'Mentionne un salon vocal.');
      ctx.cfg.voiceMaster.hubChannelId = channel.id;
      db.save();
      return ctx.ok('Salon déclencheur défini', `Les membres qui rejoignent <#${channel.id}> obtiennent leur salon temporaire.`, [
        { name: 'Activer', value: '`+voicemaster on`' },
      ]);
    },
  },
  {
    name: 'voicemastername',
    category: 'automation',
    description: 'Définir le modèle de nom des salons vocaux temporaires',
    usage: '+voicemastername <modèle|off>',
    userPerms: ['ManageChannels'],
    async execute(ctx) {
      if (!ctx.cfg.voiceMaster) ctx.cfg.voiceMaster = { enabled: false, hubChannelId: null, categoryId: null, nameTemplate: 'Salon de {username}', userLimit: 0, active: {} };
      const raw = ctx.args.join(' ').trim();
      if (!raw || ['off', 'defaut', 'défaut'].includes(raw.toLowerCase())) {
        ctx.cfg.voiceMaster.nameTemplate = 'Salon de {username}';
        db.save();
        return ctx.ok('Modèle réinitialisé', 'Les salons s’appelleront `Salon de {username}`.');
      }
      if (raw.length > 80) return ctx.fail('Modèle trop long', 'Limite de 80 caractères.');
      ctx.cfg.voiceMaster.nameTemplate = raw;
      db.save();
      return ctx.ok('Modèle enregistré', `Nouveau modèle : \`${raw}\`.`, [{ name: 'Variables', value: '{username}, {user}, {tag}, {count}' }]);
    },
  },
  {
    name: 'voicemasterlimit',
    category: 'automation',
    description: 'Définir la limite de membres des salons vocaux temporaires',
    usage: '+voicemasterlimit <nombre|0>',
    userPerms: ['ManageChannels'],
    async execute(ctx) {
      if (!ctx.cfg.voiceMaster) ctx.cfg.voiceMaster = { enabled: false, hubChannelId: null, categoryId: null, nameTemplate: 'Salon de {username}', userLimit: 0, active: {} };
      const limit = Number.parseInt(ctx.args[0], 10);
      if (!Number.isFinite(limit) || limit < 0 || limit > 99) return ctx.fail('Limite invalide', 'Donne un nombre entre 0 (illimité) et 99.');
      ctx.cfg.voiceMaster.userLimit = limit;
      db.save();
      return ctx.ok('Limite modifiée', limit ? `Les salons temporaires accepteront ${limit} membre(s) maximum.` : 'Les salons temporaires seront illimités.');
    },
  },
  {
    name: 'voicemastercategory',
    category: 'automation',
    description: 'Définir la catégorie des salons vocaux temporaires',
    usage: '+voicemastercategory <#catégorie|off|status>',
    userPerms: ['ManageChannels'],
    async execute(ctx) {
      if (!ctx.cfg.voiceMaster) ctx.cfg.voiceMaster = { enabled: false, hubChannelId: null, categoryId: null, nameTemplate: 'Salon de {username}', userLimit: 0, active: {} };
      const sub = (ctx.args[0] ?? 'status').toLowerCase();
      if (sub === 'status') return ctx.reply(panel({ title: 'Catégorie des salons temporaires', fields: [{ name: 'Catégorie', value: ctx.cfg.voiceMaster.categoryId ? `<#${ctx.cfg.voiceMaster.categoryId}>` : 'Celle du salon déclencheur' }], footer: 'Automatisation VORTEX' }));
      if (['off', 'aucun', 'non'].includes(sub)) {
        ctx.cfg.voiceMaster.categoryId = null;
        db.save();
        return ctx.ok('Catégorie retirée', 'Les salons temporaires seront créés dans la catégorie du salon déclencheur.');
      }
      const category = resolveCategory(ctx, ctx.args[0]);
      if (!category) return ctx.fail('Catégorie introuvable', 'Mentionne une catégorie de salons.');
      ctx.cfg.voiceMaster.categoryId = category.id;
      db.save();
      return ctx.ok('Catégorie définie', `Les salons temporaires seront créés dans <#${category.id}>.`);
    },
  },
  {
    name: 'recurringadd',
    category: 'automation',
    description: 'Programmer un message récurrent dans un salon',
    usage: '+recurringadd <#salon> <intervalle> <message>',
    userPerms: ['ManageGuild'],
    botPerms: ['SendMessages'],
    async execute(ctx) {
      const channel = resolveChannel(ctx.message, ctx.args[0]);
      if (!channel) return ctx.fail('Salon introuvable', 'Utilise `+recurringadd #salon 6h Votre message`.');
      const interval = parseDuration(ctx.args[1]);
      if (!interval || interval < 60_000) return ctx.fail('Intervalle invalide', 'Intervalle minimum : 1 minute (exemples : `30m`, `6h`, `1j`).');
      const content = ctx.args.slice(2).join(' ').trim();
      if (!content) return ctx.fail('Message manquant', 'Ajoute le texte à publier après l’intervalle.');
      ensureArray(ctx.cfg, 'recurring');
      if (ctx.cfg.recurring.length >= 25) return ctx.fail('Limite atteinte', 'Maximum 25 messages récurrents.');
      ctx.cfg.recurringCounter = (Number(ctx.cfg.recurringCounter) || 0) + 1;
      const entry = { id: ctx.cfg.recurringCounter, channelId: channel.id, intervalMs: interval, content: cut(content, 1500), nextRun: Date.now() + interval, createdAt: Date.now(), createdBy: ctx.author.id };
      ctx.cfg.recurring.push(entry);
      db.save();
      return ctx.ok('Message récurrent programmé', `Le message **#${entry.id}** sera publié dans <#${channel.id}> toutes les ${formatDuration(interval)}.`, [
        { name: 'Prochaine diffusion', value: `<t:${Math.floor(entry.nextRun / 1000)}:R>` },
      ]);
    },
  },
  {
    name: 'recurringremove',
    category: 'automation',
    description: 'Supprimer un message récurrent',
    usage: '+recurringremove <numéro>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const id = Number.parseInt(ctx.args[0], 10);
      if (!Number.isFinite(id)) return ctx.fail('Numéro manquant', 'Utilise `+recurringremove 1`.');
      const list = ensureArray(ctx.cfg, 'recurring');
      if (!list.some((entry) => entry.id === id)) return ctx.fail('Message introuvable', `Aucun message récurrent #${id}.`);
      ctx.cfg.recurring = list.filter((entry) => entry.id !== id);
      db.save();
      return ctx.ok('Message récurrent supprimé', `Le message **#${id}** ne sera plus publié.`);
    },
  },
  {
    name: 'recurringlist',
    category: 'automation',
    description: 'Lister les messages récurrents du serveur',
    usage: '+recurringlist',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const list = ensureArray(ctx.cfg, 'recurring');
      if (!list.length) return ctx.info('Aucun message récurrent', 'Utilise `+recurringadd #salon 6h message`.');
      const lines = list.slice(0, 25).map((entry) => `- **#${entry.id}** · <#${entry.channelId}> · toutes les ${formatDuration(entry.intervalMs)} · prochain <t:${Math.floor(entry.nextRun / 1000)}:R> · ${cut(entry.content, 60)}`);
      return ctx.reply(panel({ title: 'Messages récurrents', body: lines.join('\n'), fields: [{ name: 'Total', value: `${list.length}` }], footer: 'Automatisation VORTEX' }));
    },
  },
  {
    name: 'countdownchannel',
    category: 'automation',
    description: 'Créer un compte à rebours affiché dans le nom d’un salon',
    usage: '+countdownchannel <#salon> <durée> [libellé]',
    userPerms: ['ManageChannels'],
    botPerms: ['SendMessages', 'ManageChannels'],
    async execute(ctx) {
      const channel = resolveChannel(ctx.message, ctx.args[0]);
      if (!channel?.setName) return ctx.fail('Salon introuvable', 'Mentionne un salon vocal dont je peux modifier le nom.');
      const duration = parseDuration(ctx.args[1]);
      if (!duration) return ctx.fail('Durée invalide', 'Exemples : `2h`, `3j`, `1h30m`.');
      ensureArray(ctx.cfg, 'countdowns');
      if (ctx.cfg.countdowns.length >= 10) return ctx.fail('Limite atteinte', 'Maximum 10 comptes à rebours.');
      ctx.cfg.countdownCounter = (Number(ctx.cfg.countdownCounter) || 0) + 1;
      const label = cut(ctx.args.slice(2).join(' ') || 'Compte à rebours', 60);
      const entry = { id: ctx.cfg.countdownCounter, channelId: channel.id, label, targetAt: Date.now() + duration, createdAt: Date.now(), lastUpdate: 0 };
      ctx.cfg.countdowns.push(entry);
      db.save();
      return ctx.ok('Compte à rebours créé', `Le salon <#${channel.id}> affichera le temps restant avant ${label}.`, [
        { name: 'Fin', value: `<t:${Math.floor(entry.targetAt / 1000)}:f>` },
        { name: 'Référence', value: `#${entry.id}` },
      ]);
    },
  },
  {
    name: 'countdownremove',
    category: 'automation',
    description: 'Supprimer un compte à rebours',
    usage: '+countdownremove <numéro>',
    userPerms: ['ManageChannels'],
    async execute(ctx) {
      const id = Number.parseInt(ctx.args[0], 10);
      if (!Number.isFinite(id)) return ctx.fail('Numéro manquant', 'Utilise `+countdownremove 1`.');
      const list = ensureArray(ctx.cfg, 'countdowns');
      if (!list.some((entry) => entry.id === id)) return ctx.fail('Compte à rebours introuvable', `Aucun compte à rebours #${id}.`);
      ctx.cfg.countdowns = list.filter((entry) => entry.id !== id);
      db.save();
      return ctx.ok('Compte à rebours supprimé', `Le compte à rebours **#${id}** a été retiré. Le nom du salon ne sera plus modifié.`);
    },
  },
  {
    name: 'countdownlist',
    category: 'automation',
    description: 'Lister les comptes à rebours actifs',
    usage: '+countdownlist',
    userPerms: ['ManageChannels'],
    async execute(ctx) {
      const list = ensureArray(ctx.cfg, 'countdowns');
      if (!list.length) return ctx.info('Aucun compte à rebours', 'Utilise `+countdownchannel #salon 2h Lancement`.');
      const lines = list.map((entry) => {
        const remaining = Number(entry.targetAt) - Date.now();
        return `- **#${entry.id}** · <#${entry.channelId}> · **${cut(entry.label, 40)}** · ${remaining > 0 ? `dans ${formatDuration(remaining)}` : 'terminé'}`;
      });
      return ctx.reply(panel({ title: 'Comptes à rebours', body: lines.join('\n'), fields: [{ name: 'Total', value: `${list.length}` }], footer: 'Automatisation VORTEX' }));
    },
  },
  {
    name: 'boostrole',
    category: 'automation',
    description: 'Donner un rôle aux membres qui boostent le serveur',
    usage: '+boostrole <rôle|off|status>',
    userPerms: ['ManageRoles'],
    botPerms: ['SendMessages', 'ManageRoles'],
    async execute(ctx) {
      const sub = (ctx.args[0] ?? 'status').toLowerCase();
      if (sub === 'status' || !ctx.args.length) {
        return ctx.reply(panel({ title: 'Rôle de boost', fields: [{ name: 'Rôle', value: ctx.cfg.boostRoleId ? `<@&${ctx.cfg.boostRoleId}>` : 'Aucun' }], footer: 'Automatisation VORTEX' }));
      }
      if (['off', 'non', 'aucun', 'retirer'].includes(sub)) {
        ctx.cfg.boostRoleId = null;
        db.save();
        return ctx.ok('Rôle de boost retiré', 'Les boosters ne recevront plus de rôle automatique.');
      }
      const { role, error } = requireRole(ctx);
      if (error) return error;
      if (role.managed) return ctx.fail('Rôle géré', 'Choisis un rôle géré manuellement.');
      const me = ctx.guild.members.me;
      if (me && role.position >= (me.roles?.highest?.position ?? 0)) return ctx.fail('Hiérarchie insuffisante', 'Mon rôle est trop bas pour gérer ce rôle.');
      ctx.cfg.boostRoleId = role.id;
      db.save();
      return ctx.ok('Rôle de boost défini', `<@&${role.id}> sera ajouté aux boosters et retiré à la fin de leur boost.`);
    },
  },
  {
    name: 'reactkeyword',
    category: 'automation',
    description: 'Ajouter une réaction automatique quand un mot-clé apparaît',
    usage: '+reactkeyword <mot-clé> <émoji> [#salon]',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const trigger = ctx.args[0];
      const emoji = ctx.args[1];
      if (!trigger || !emoji) return ctx.fail('Utilisation incorrecte', 'Utilise `+reactkeyword bonjour 👋` ou `+reactkeyword annonce 📢 #annonces`.');
      const channel = ctx.args[2] ? resolveChannel(ctx.message, ctx.args[2]) : null;
      if (ctx.args[2] && !channel) return ctx.fail('Salon introuvable', 'Mentionne un salon valide en troisième argument.');
      ensureArray(ctx.cfg, 'autoReactionTriggers');
      if (ctx.cfg.autoReactionTriggers.length >= 50) return ctx.fail('Limite atteinte', 'Maximum 50 réactions par mot-clé.');
      ctx.cfg.autoReactionTriggerCounter = (Number(ctx.cfg.autoReactionTriggerCounter) || 0) + 1;
      const entry = { id: ctx.cfg.autoReactionTriggerCounter, trigger: String(trigger).toLowerCase().slice(0, 60), emoji: String(emoji).slice(0, 80), channelId: channel?.id ?? null, createdAt: Date.now() };
      ctx.cfg.autoReactionTriggers.push(entry);
      db.save();
      return ctx.ok('Réaction par mot-clé ajoutée', `Les messages contenant **${cut(trigger, 40)}** recevront ${emoji}.`, [
        { name: 'Référence', value: `#${entry.id}` },
        { name: 'Salon', value: channel ? `<#${channel.id}>` : 'Tous les salons' },
      ]);
    },
  },
  {
    name: 'reactkeywordremove',
    category: 'automation',
    description: 'Supprimer une réaction automatique par mot-clé',
    usage: '+reactkeywordremove <numéro>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const id = Number.parseInt(ctx.args[0], 10);
      if (!Number.isFinite(id)) return ctx.fail('Numéro manquant', 'Utilise `+reactkeywordremove 1`.');
      const list = ensureArray(ctx.cfg, 'autoReactionTriggers');
      if (!list.some((entry) => entry.id === id)) return ctx.fail('Réaction introuvable', `Aucune réaction par mot-clé #${id}.`);
      ctx.cfg.autoReactionTriggers = list.filter((entry) => entry.id !== id);
      db.save();
      return ctx.ok('Réaction supprimée', `La réaction **#${id}** a été retirée.`);
    },
  },
  {
    name: 'reactkeywordlist',
    category: 'automation',
    description: 'Lister les réactions automatiques par mot-clé',
    usage: '+reactkeywordlist',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const list = ensureArray(ctx.cfg, 'autoReactionTriggers');
      if (!list.length) return ctx.info('Aucune réaction par mot-clé', 'Utilise `+reactkeyword mot-clé émoji`.');
      const lines = list.slice(0, 35).map((entry) => `- **#${entry.id}** · **${cut(entry.trigger, 40)}** → ${entry.emoji} · ${entry.channelId ? `<#${entry.channelId}>` : 'tous les salons'}`);
      return ctx.reply(panel({ title: 'Réactions par mot-clé', body: lines.join('\n'), fields: [{ name: 'Total', value: `${list.length}` }], footer: 'Automatisation VORTEX' }));
    },
  },
  {
    name: 'statscounteradd',
    category: 'automation',
    description: 'Ajouter un salon compteur de statistiques',
    usage: '+statscounteradd <#salon> <type>',
    userPerms: ['ManageChannels'],
    botPerms: ['SendMessages', 'ManageChannels'],
    async execute(ctx) {
      const channel = resolveChannel(ctx.message, ctx.args[0]);
      if (!channel?.setName) return ctx.fail('Salon introuvable', 'Mentionne un salon dont je peux modifier le nom.');
      const type = (ctx.args[1] ?? '').toLowerCase();
      if (!STAT_TYPES.includes(type)) return ctx.fail('Type inconnu', `Types possibles : ${STAT_TYPES.join(', ')}.`);
      ensureArray(ctx.cfg, 'statsCounters');
      if (ctx.cfg.statsCounters.length >= 20) return ctx.fail('Limite atteinte', 'Maximum 20 compteurs.');
      const id = Math.max(0, ...ctx.cfg.statsCounters.map((entry) => Number(entry.id) || 0)) + 1;
      ctx.cfg.statsCounters.push({ id, channelId: channel.id, type, lastUpdate: 0 });
      db.save();
      return ctx.ok('Compteur ajouté', `Le salon <#${channel.id}> affichera le compteur **${type}**.`, [{ name: 'Référence', value: `#${id}` }]);
    },
  },
  {
    name: 'statscounterremove',
    category: 'automation',
    description: 'Supprimer un salon compteur de statistiques',
    usage: '+statscounterremove <numéro>',
    userPerms: ['ManageChannels'],
    async execute(ctx) {
      const id = Number.parseInt(ctx.args[0], 10);
      if (!Number.isFinite(id)) return ctx.fail('Numéro manquant', 'Utilise `+statscounterremove 1`.');
      const list = ensureArray(ctx.cfg, 'statsCounters');
      if (!list.some((entry) => entry.id === id)) return ctx.fail('Compteur introuvable', `Aucun compteur #${id}.`);
      ctx.cfg.statsCounters = list.filter((entry) => entry.id !== id);
      db.save();
      return ctx.ok('Compteur supprimé', `Le compteur **#${id}** a été retiré.`);
    },
  },
  {
    name: 'statscounterlist',
    category: 'automation',
    description: 'Lister les compteurs de statistiques',
    usage: '+statscounterlist',
    userPerms: ['ManageChannels'],
    async execute(ctx) {
      const list = ensureArray(ctx.cfg, 'statsCounters');
      if (!list.length) return ctx.info('Aucun compteur', 'Utilise `+statscounteradd #salon membres`.');
      const lines = list.map((entry) => `- **#${entry.id}** · <#${entry.channelId}> · **${entry.type}**${entry.lastName ? ` · ${cut(entry.lastName, 50)}` : ''}`);
      return ctx.reply(panel({ title: 'Compteurs de statistiques', body: lines.join('\n'), fields: [{ name: 'Total', value: `${list.length}` }], footer: 'Automatisation VORTEX' }));
    },
  },
  {
    name: 'tempaccess',
    category: 'automation',
    description: 'Accorder une permission temporaire dans un salon',
    usage: '+tempaccess <#salon> <membre|rôle> <permission> <durée>',
    userPerms: ['ManageChannels'],
    botPerms: ['SendMessages', 'ManageChannels'],
    async execute(ctx) {
      const channel = resolveChannel(ctx.message, ctx.args[0]);
      if (!channel) return ctx.fail('Salon introuvable', 'Mentionne le salon cible en premier.');
      const rest = ctx.args.slice(1);
      const target = resolveOverwriteTarget(ctx.message, rest, ctx.guild);
      if (!target) return ctx.fail('Cible introuvable', 'Mentionne un membre ou un rôle après le salon.');
      const key = permissionKey(rest[target.consumed]);
      if (!key) return ctx.fail('Permission inconnue', 'Exemples : `voir`, `envoyer`, `connecter`, `parler`.');
      const duration = parseDuration(rest.slice(target.consumed + 1).join(' '));
      if (!duration) return ctx.fail('Durée invalide', 'Exemples : `10m`, `2h`, `1j`.');
      const ok = await channel.permissionOverwrites?.edit?.(target.id, { [key]: true }, { type: target.type, reason: `Accès temporaire (${formatDuration(duration)}) VORTEX` })?.then(() => true).catch(() => false);
      if (!ok) return ctx.fail('Ajout impossible', 'Je ne peux pas modifier les permissions de ce salon.');
      ensureArray(ctx.cfg, 'tempAccess');
      if (ctx.cfg.tempAccess.length >= 50) return ctx.fail('Limite atteinte', 'Maximum 50 accès temporaires.');
      ctx.cfg.tempAccessCounter = (Number(ctx.cfg.tempAccessCounter) || 0) + 1;
      const entry = { id: ctx.cfg.tempAccessCounter, channelId: channel.id, targetId: target.id, type: target.type, permission: key, expiresAt: Date.now() + duration, createdAt: Date.now() };
      ctx.cfg.tempAccess.push(entry);
      db.save();
      return ctx.ok('Accès temporaire accordé', `${permissionLabel(key)} autorisée pour ${target.label} dans <#${channel.id}> pendant ${formatDuration(duration)}.`, [
        { name: 'Expiration', value: `<t:${Math.floor(entry.expiresAt / 1000)}:R>` },
        { name: 'Référence', value: `#${entry.id}` },
      ]);
    },
  },
  {
    name: 'tempaccesslist',
    category: 'automation',
    description: 'Lister les accès temporaires actifs',
    usage: '+tempaccesslist',
    userPerms: ['ManageChannels'],
    async execute(ctx) {
      const list = ensureArray(ctx.cfg, 'tempAccess');
      if (!list.length) return ctx.info('Aucun accès temporaire', 'Utilise `+tempaccess #salon @membre voir 2h`.');
      const lines = list.slice(0, 30).map((entry) => `- **#${entry.id}** · <#${entry.channelId}> · <@${entry.targetId}> · ${permissionLabel(entry.permission)} · expire <t:${Math.floor(entry.expiresAt / 1000)}:R>`);
      return ctx.reply(panel({ title: 'Accès temporaires', body: lines.join('\n'), fields: [{ name: 'Total', value: `${list.length}` }], footer: 'Automatisation VORTEX' }));
    },
  },
  {
    name: 'tempaccesscancel',
    category: 'automation',
    description: 'Annuler un accès temporaire avant son expiration',
    usage: '+tempaccesscancel <numéro>',
    userPerms: ['ManageChannels'],
    botPerms: ['SendMessages', 'ManageChannels'],
    async execute(ctx) {
      const id = Number.parseInt(ctx.args[0], 10);
      if (!Number.isFinite(id)) return ctx.fail('Numéro manquant', 'Utilise `+tempaccesscancel 1`.');
      const list = ensureArray(ctx.cfg, 'tempAccess');
      const entry = list.find((item) => item.id === id);
      if (!entry) return ctx.fail('Accès introuvable', `Aucun accès temporaire #${id}.`);
      const channel = ctx.guild.channels.cache.get(entry.channelId) ?? (await ctx.guild.channels.fetch?.(entry.channelId).catch(() => null));
      const ok = await channel?.permissionOverwrites?.edit?.(entry.targetId, { [entry.permission]: null }, { reason: 'Fin anticipée de l’accès temporaire VORTEX' })?.then(() => true).catch(() => false);
      ctx.cfg.tempAccess = list.filter((item) => item.id !== id);
      db.save();
      return ctx.ok('Accès temporaire annulé', ok ? `La permission a été retirée pour <@${entry.targetId}>.` : 'Entrée supprimée (le salon ou la permission était introuvable).');
    },
  },
  {
    name: 'regexadd',
    category: 'automation',
    description: 'Ajouter une réponse automatique par expression régulière',
    usage: '+regexadd <motif regex> <réponse>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const pattern = ctx.args[0];
      const response = ctx.args.slice(1).join(' ').trim();
      if (!pattern || !response) return ctx.fail('Utilisation incorrecte', 'Utilise `+regexadd bonjour.* (salut|bonsoir) Salut à toi !`.');
      if (pattern.length > 200) return ctx.fail('Motif trop long', 'Limite de 200 caractères.');
      try {
        new RegExp(pattern, 'i');
      } catch (error) {
        return ctx.fail('Expression invalide', cut(error.message, 200));
      }
      ensureArray(ctx.cfg, 'regexResponders');
      if (ctx.cfg.regexResponders.length >= 30) return ctx.fail('Limite atteinte', 'Maximum 30 réponses regex.');
      ctx.cfg.regexResponderCounter = (Number(ctx.cfg.regexResponderCounter) || 0) + 1;
      const entry = { id: ctx.cfg.regexResponderCounter, pattern, flags: 'i', response: cut(response, 1000), channelId: null, createdAt: Date.now() };
      ctx.cfg.regexResponders.push(entry);
      db.save();
      return ctx.ok('Réponse regex ajoutée', `Référence **#${entry.id}** · motif \`${cut(pattern, 100)}\`.`, [
        { name: 'Réponse', value: cut(response, 200) },
        { name: 'Variables', value: '{user}, {match}, {args}' },
      ]);
    },
  },
  {
    name: 'regexremove',
    category: 'automation',
    description: 'Supprimer une réponse automatique par regex',
    usage: '+regexremove <numéro>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const id = Number.parseInt(ctx.args[0], 10);
      if (!Number.isFinite(id)) return ctx.fail('Numéro manquant', 'Utilise `+regexremove 1`.');
      const list = ensureArray(ctx.cfg, 'regexResponders');
      const entry = list.find((item) => item.id === id);
      if (!entry) return ctx.fail('Réponse introuvable', `Aucune réponse regex #${id}.`);
      ctx.cfg.regexResponders = list.filter((item) => item.id !== id);
      db.save();
      return ctx.ok('Réponse regex supprimée', `La réponse **#${id}** (\`${cut(entry.pattern, 80)}\`) a été retirée.`);
    },
  },
  {
    name: 'regexlist',
    category: 'automation',
    description: 'Lister les réponses automatiques par regex',
    usage: '+regexlist',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const list = ensureArray(ctx.cfg, 'regexResponders');
      if (!list.length) return ctx.info('Aucune réponse regex', 'Utilise `+regexadd motif réponse`.');
      const lines = list.slice(0, 25).map((entry) => `- **#${entry.id}** · \`${cut(entry.pattern, 60)}\` → ${cut(entry.response, 60)}`);
      return ctx.reply(panel({ title: 'Réponses automatiques regex', body: lines.join('\n'), fields: [{ name: 'Total', value: `${list.length}` }], footer: 'Automatisation VORTEX' }));
    },
  },
  {
    name: 'scheduleedit',
    category: 'automation',
    description: 'Modifier le message d’une publication programmée',
    usage: '+scheduleedit <numéro> <nouveau message>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const id = Number.parseInt(ctx.args[0], 10);
      const content = ctx.args.slice(1).join(' ').trim();
      if (!Number.isFinite(id) || !content) return ctx.fail('Utilisation incorrecte', 'Utilise `+scheduleedit 1 Nouveau message`.');
      const list = ensureArray(ctx.cfg, 'schedules');
      const entry = list.find((item) => item.id === id);
      if (!entry) return ctx.fail('Publication introuvable', `Aucune publication programmée #${id}.`);
      entry.content = cut(content, 1800);
      entry.editedAt = Date.now();
      entry.editedBy = ctx.author.id;
      db.save();
      return ctx.ok('Publication modifiée', `Le message de la publication **#${id}** a été mis à jour.`, [
        { name: 'Contenu', value: cut(entry.content, 300) },
      ]);
    },
  },
  {
    name: 'scheduletoggle',
    category: 'automation',
    description: 'Mettre en pause ou reprendre une publication programmée',
    usage: '+scheduletoggle <numéro>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const id = Number.parseInt(ctx.args[0], 10);
      if (!Number.isFinite(id)) return ctx.fail('Numéro manquant', 'Utilise `+scheduletoggle 1`.');
      const list = ensureArray(ctx.cfg, 'schedules');
      const entry = list.find((item) => item.id === id);
      if (!entry) return ctx.fail('Publication introuvable', `Aucune publication programmée #${id}.`);
      entry.paused = !entry.paused;
      db.save();
      return ctx.ok(entry.paused ? 'Publication mise en pause' : 'Publication reprise', `La publication **#${id}** est maintenant ${entry.paused ? 'en pause' : 'active'}.`, [
        { name: 'Prochaine diffusion', value: entry.nextRun ? `<t:${Math.floor(entry.nextRun / 1000)}:R>` : 'Inconnue' },
      ]);
    },
  },
  {
    name: 'inviteroleadd',
    category: 'automation',
    description: 'Donner un rôle aux membres invités avec un lien précis',
    usage: '+inviteroleadd <code ou lien> <rôle>',
    userPerms: ['ManageRoles'],
    botPerms: ['SendMessages', 'ManageRoles'],
    async execute(ctx) {
      const code = inviteCode(ctx.args[0]);
      if (!code) return ctx.fail('Code manquant', 'Utilise `+inviteroleadd discord.gg/abc123 @Invité`.');
      const { role, error } = requireRole(ctx, ctx.args.slice(1));
      if (error) return error;
      if (role.managed) return ctx.fail('Rôle géré', 'Choisis un rôle géré manuellement.');
      const me = ctx.guild.members.me;
      if (me && role.position >= (me.roles?.highest?.position ?? 0)) return ctx.fail('Hiérarchie insuffisante', 'Mon rôle est trop bas pour attribuer ce rôle.');
      ensureArray(ctx.cfg, 'inviteRoles');
      const existing = ctx.cfg.inviteRoles.find((entry) => entry.code === code);
      if (existing) {
        existing.roleId = role.id;
      } else {
        ctx.cfg.inviteRoles.push({ code, roleId: role.id, createdAt: Date.now() });
      }
      db.save();
      return ctx.ok('Rôle d’invitation enregistré', `Les membres invités avec \`${code}\` recevront <@&${role.id}>.`);
    },
  },
  {
    name: 'inviteroleremove',
    category: 'automation',
    description: 'Retirer un rôle d’invitation',
    usage: '+inviteroleremove <code ou lien>',
    userPerms: ['ManageRoles'],
    async execute(ctx) {
      const code = inviteCode(ctx.args[0]);
      if (!code) return ctx.fail('Code manquant', 'Utilise `+inviteroleremove abc123`.');
      const list = ensureArray(ctx.cfg, 'inviteRoles');
      const entry = list.find((item) => item.code === code);
      if (!entry) return ctx.fail('Règle introuvable', `Aucune règle pour l’invitation \`${code}\`.`);
      ctx.cfg.inviteRoles = list.filter((item) => item.code !== code);
      db.save();
      return ctx.ok('Rôle d’invitation retiré', `Les invités via \`${code}\` ne recevront plus <@&${entry.roleId}>.`);
    },
  },
  {
    name: 'inviterolelist',
    category: 'automation',
    description: 'Lister les rôles attribués selon l’invitation utilisée',
    usage: '+inviterolelist',
    userPerms: ['ManageRoles'],
    async execute(ctx) {
      const list = ensureArray(ctx.cfg, 'inviteRoles');
      if (!list.length) return ctx.info('Aucune règle', 'Utilise `+inviteroleadd discord.gg/code @rôle`.');
      const lines = list.slice(0, 30).map((entry) => `- \`${entry.code}\` → <@&${entry.roleId}>`);
      return ctx.reply(panel({ title: 'Rôles d’invitation', body: lines.join('\n'), fields: [{ name: 'Total', value: `${list.length}` }], footer: 'Automatisation VORTEX' }));
    },
  },
  {
    name: 'respondercooldown',
    category: 'automation',
    description: 'Définir le délai minimum entre deux réponses automatiques',
    usage: '+respondercooldown <secondes|status>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      if (!ctx.cfg.responderSettings) ctx.cfg.responderSettings = { cooldownSeconds: 0, mode: 'contains' };
      const settings = ctx.cfg.responderSettings;
      const sub = (ctx.args[0] ?? 'status').toLowerCase();
      if (sub === 'status') {
        return ctx.reply(panel({ title: 'Réponses automatiques', fields: [{ name: 'Délai', value: `${settings.cooldownSeconds} seconde(s)` }, { name: 'Mode de déclenchement', value: settings.mode || 'contains' }], footer: 'Automatisation VORTEX' }));
      }
      const seconds = Number.parseInt(sub, 10);
      if (!Number.isFinite(seconds) || seconds < 0 || seconds > 3600) return ctx.fail('Valeur invalide', 'Donne un nombre de secondes entre 0 et 3600.');
      settings.cooldownSeconds = seconds;
      db.save();
      return ctx.ok('Délai modifié', seconds ? `Un membre ne recevra qu’une réponse automatique toutes les ${seconds} seconde(s).` : 'Aucun délai entre les réponses automatiques.');
    },
  },
  {
    name: 'customcooldown',
    category: 'automation',
    description: 'Définir un délai entre deux utilisations des commandes personnalisées',
    usage: '+customcooldown <secondes|status>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const sub = (ctx.args[0] ?? 'status').toLowerCase();
      if (sub === 'status') {
        return ctx.reply(panel({ title: 'Délai des commandes personnalisées', fields: [{ name: 'Délai', value: `${Number(ctx.cfg.customCommandCooldownSeconds) || 0} seconde(s)` }], footer: 'Automatisation VORTEX' }));
      }
      const seconds = Number.parseInt(sub, 10);
      if (!Number.isFinite(seconds) || seconds < 0 || seconds > 3600) return ctx.fail('Valeur invalide', 'Donne un nombre de secondes entre 0 et 3600.');
      ctx.cfg.customCommandCooldownSeconds = seconds;
      db.save();
      return ctx.ok('Délai modifié', seconds ? `Les commandes personnalisées ont maintenant un délai de ${seconds} seconde(s) par membre.` : 'Les commandes personnalisées n’ont plus de délai.');
    },
  },
  {
    name: 'birthdayupcoming',
    category: 'automation',
    description: 'Lister les anniversaires à venir',
    usage: '+birthdayupcoming [jours]',
    async execute(ctx) {
      const settings = ctx.cfg.birthdays;
      const entries = Array.isArray(settings?.entries) ? settings.entries : [];
      if (!entries.length) return ctx.info('Aucun anniversaire', 'Enregistre le tien avec `+birthdayset JJ/MM`.');
      const horizon = Math.max(1, Math.min(365, Number.parseInt(ctx.args[0], 10) || 14));
      const upcoming = entries
        .map((entry) => ({ ...entry, inDays: daysUntilBirthday(entry.day, entry.month) }))
        .filter((entry) => entry.inDays <= horizon)
        .sort((a, b) => a.inDays - b.inDays);
      if (!upcoming.length) return ctx.info('Aucun anniversaire proche', `Aucun anniversaire dans les ${horizon} prochain(s) jour(s).`);
      const lines = upcoming.slice(0, 30).map((entry) => `- <@${entry.userId}> · **${String(entry.day).padStart(2, '0')}/${String(entry.month).padStart(2, '0')}** · ${entry.inDays === 0 ? 'aujourd’hui' : `dans ${entry.inDays} jour(s)`}`);
      return ctx.reply(panel({ title: 'Anniversaires à venir', body: lines.join('\n'), fields: [{ name: 'Fenêtre', value: `${horizon} jour(s)` }, { name: 'Total', value: `${upcoming.length}` }], footer: 'Automatisation VORTEX' }));
    },
  },
  {
    name: 'birthdayrole',
    category: 'automation',
    description: 'Donner un rôle le jour de l’anniversaire d’un membre',
    usage: '+birthdayrole <rôle|off|status>',
    userPerms: ['ManageRoles'],
    botPerms: ['SendMessages', 'ManageRoles'],
    async execute(ctx) {
      if (!ctx.cfg.birthdays) ctx.cfg.birthdays = { enabled: false, channelId: null, roleId: null, entries: [] };
      const settings = ctx.cfg.birthdays;
      const sub = (ctx.args[0] ?? 'status').toLowerCase();
      if (sub === 'status' || !ctx.args.length) {
        return ctx.reply(panel({ title: 'Rôle d’anniversaire', fields: [{ name: 'Rôle', value: settings.roleId ? `<@&${settings.roleId}>` : 'Aucun' }], footer: 'Automatisation VORTEX' }));
      }
      if (['off', 'non', 'aucun', 'retirer'].includes(sub)) {
        settings.roleId = null;
        db.save();
        return ctx.ok('Rôle d’anniversaire retiré', 'Plus aucun rôle ne sera donné le jour des anniversaires.');
      }
      const { role, error } = requireRole(ctx);
      if (error) return error;
      if (role.managed) return ctx.fail('Rôle géré', 'Choisis un rôle géré manuellement.');
      const me = ctx.guild.members.me;
      if (me && role.position >= (me.roles?.highest?.position ?? 0)) return ctx.fail('Hiérarchie insuffisante', 'Mon rôle est trop bas pour gérer ce rôle.');
      settings.roleId = role.id;
      db.save();
      return ctx.ok('Rôle d’anniversaire défini', `<@&${role.id}> sera ajouté le jour J puis retiré le lendemain.`);
    },
  },
  {
    name: 'autopublishchannels',
    category: 'automation',
    description: 'Choisir les salons d’annonces publiés automatiquement',
    usage: '+autopublishchannels <#salon|retirer #salon|off|liste|status>',
    userPerms: ['ManageGuild'],
    botPerms: ['SendMessages', 'ManageGuild'],
    async execute(ctx) {
      if (!Array.isArray(ctx.cfg.autoPublishChannels)) ctx.cfg.autoPublishChannels = [];
      const channels = ctx.cfg.autoPublishChannels;
      const sub = (ctx.args[0] ?? 'status').toLowerCase();
      if (['status', 'liste', 'list'].includes(sub)) {
        return ctx.reply(panel({ title: 'Publication automatique croisée', fields: [{ name: 'État', value: state(ctx.cfg.autoPublish) }, { name: 'Salons autorisés', value: channels.length ? channels.map((id) => `<#${id}>`).join(', ') : 'Tous les salons d’annonces' }], footer: 'Automatisation VORTEX' }));
      }
      if (['off', 'non', 'aucun'].includes(sub)) {
        ctx.cfg.autoPublish = false;
        ctx.cfg.autoPublishChannels = [];
        db.save();
        return ctx.ok('Publication automatique désactivée', 'Les annonces ne seront plus publiées automatiquement.');
      }
      if (['retirer', 'remove', 'delete'].includes(sub)) {
        const channel = resolveChannel(ctx.message, ctx.args[1]);
        if (!channel) return ctx.fail('Salon introuvable', 'Mentionne le salon à retirer.');
        ctx.cfg.autoPublishChannels = channels.filter((id) => id !== channel.id);
        if (!ctx.cfg.autoPublishChannels.length) ctx.cfg.autoPublish = false;
        db.save();
        return ctx.ok('Salon retiré', `<#${channel.id}> n’est plus autorisé à la publication automatique.`);
      }
      const channel = resolveChannel(ctx.message, ctx.args[0]);
      if (!channel) return ctx.fail('Salon introuvable', 'Mentionne un salon d’annonces.');
      if (!channels.includes(channel.id)) channels.push(channel.id);
      ctx.cfg.autoPublish = true;
      db.save();
      return ctx.ok('Salon autorisé', `Les messages de <#${channel.id}> seront publiés automatiquement.`, [
        { name: 'Salons autorisés', value: channels.map((id) => `<#${id}>`).join(', ') },
      ]);
    },
  },
  {
    name: 'variables',
    category: 'automation',
    description: 'Afficher les variables disponibles dans les messages automatiques',
    usage: '+variables',
    async execute(ctx) {
      return ctx.reply(panel({
        title: 'Variables disponibles',
        body: 'Utilise ces balises dans les messages de bienvenue, départ, DM, boost et pseudos automatiques.',
        fields: [
          { name: '{user}', value: 'Mention du membre' },
          { name: '{username}', value: 'Nom d’utilisateur Discord' },
          { name: '{tag}', value: 'Pseudo complet avec discriminant' },
          { name: '{server}', value: 'Nom du serveur' },
          { name: '{membercount}', value: 'Nombre de membres du serveur' },
          { name: '{args}', value: 'Arguments (commandes personnalisées)' },
          { name: '{match} / {args}', value: 'Correspondance et groupes (réponses regex)' },
        ],
        footer: 'Automatisation VORTEX',
      }));
    },
  },
  {
    name: 'automationcheck',
    category: 'automation',
    description: 'Diagnostiquer les automatisations du serveur',
    usage: '+automationcheck',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const cfg = ctx.cfg;
      const issues = [];
      const ok = [];
      const vm = cfg.voiceMaster ?? {};
      if (vm.enabled && !vm.hubChannelId) issues.push('Salons vocaux temporaires actifs sans salon déclencheur.');
      if (vm.enabled && vm.hubChannelId && !ctx.guild.channels.cache.has(vm.hubChannelId)) issues.push('Le salon déclencheur des vocaux temporaires n’existe plus.');
      if (cfg.autoPublish && !(cfg.autoPublishChannels ?? []).length && ![...ctx.guild.channels.cache.values()].some((channel) => channel.type === ChannelType.GuildAnnouncement)) issues.push('Publication automatique active mais aucun salon d’annonces.');
      if (cfg.autoPin?.enabled && !(cfg.autoPin.channels ?? []).length) issues.push('Épinglage automatique actif sans salon configuré.');
      if (cfg.autoPin?.enabled && (cfg.autoPin.channels ?? []).length) ok.push('Épinglage automatique configuré.');
      if (cfg.autoDelete?.enabled) ok.push(`Suppression des commandes après ${cfg.autoDelete.delaySeconds}s.`);
      if (cfg.stickyRoles?.enabled && !ctx.guild.members.me?.permissions?.has?.(PermissionFlagsBits.ManageRoles) && ctx.member?.id) issues.push('Rôles persistants actifs mais je n’ai pas Gérer les rôles.');
      const birthdayRole = cfg.birthdays?.roleId ? ctx.guild.roles.cache.get(cfg.birthdays.roleId) : null;
      if (cfg.birthdays?.roleId && !birthdayRole) issues.push('Le rôle d’anniversaire configuré n’existe plus.');
      else if (birthdayRole && ctx.guild.members.me && birthdayRole.position >= (ctx.guild.members.me.roles?.highest?.position ?? 0)) issues.push('Le rôle d’anniversaire est au-dessus de mon rôle.');
      const channelsToCheck = [...new Set([cfg.voiceMaster?.hubChannelId, ...(cfg.countdowns ?? []).map((entry) => entry.channelId), ...(cfg.statsCounters ?? []).map((entry) => entry.channelId), ...(cfg.recurring ?? []).map((entry) => entry.channelId)].filter(Boolean))];
      for (const id of channelsToCheck) {
        if (!ctx.guild.channels.cache.has(id)) issues.push(`Un salon configuré est introuvable : \`${id}\`.`);
      }
      if (!issues.length) ok.push('Aucune incohérence détectée.');
      const lines = [...issues.map((text) => `- ❌ ${text}`), ...ok.map((text) => `- ✅ ${text}`)];
      return ctx.reply(panel({ title: 'Diagnostic des automatisations', body: lines.join('\n'), fields: [{ name: 'Problèmes', value: `${issues.length}` }], footer: 'Automatisation VORTEX' }));
    },
  },
  {
    name: 'automationlist',
    category: 'automation',
    description: 'Lister les automatisations et leur état',
    usage: '+automationlist',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const cfg = ctx.cfg;
      const rows = [
        ['Suppression des commandes', cfg.autoDelete?.enabled, `${cfg.autoDelete?.delaySeconds ?? 5}s`],
        ['Épinglage automatique', cfg.autoPin?.enabled, `${cfg.autoPin?.channels?.length ?? 0} salon(s)`],
        ['Mode lent automatique', cfg.autoSlow?.enabled, `${cfg.autoSlow?.messages ?? 8} msg / ${cfg.autoSlow?.seconds ?? 10}s`],
        ['Archivage des fils', cfg.autoThreadArchive?.enabled, `${cfg.autoThreadArchive?.days ?? 7} jour(s)`],
        ['Pseudo automatique', Boolean(cfg.autoNick?.template), cfg.autoNick?.template ? cut(cfg.autoNick.template, 40) : 'désactivé'],
        ['Rôles persistants', cfg.stickyRoles?.enabled, `${Object.keys(cfg.stickyRoles?.saved ?? {}).length} membre(s)`],
        ['Vocaux temporaires', cfg.voiceMaster?.enabled, cfg.voiceMaster?.hubChannelId ? `<#${cfg.voiceMaster.hubChannelId}>` : 'sans hub'],
        ['Réactions par mot-clé', (cfg.autoReactionTriggers ?? []).length > 0, `${(cfg.autoReactionTriggers ?? []).length}`],
        ['Réponses regex', (cfg.regexResponders ?? []).length > 0, `${(cfg.regexResponders ?? []).length}`],
        ['Messages récurrents', (cfg.recurring ?? []).length > 0, `${(cfg.recurring ?? []).length}`],
        ['Comptes à rebours', (cfg.countdowns ?? []).length > 0, `${(cfg.countdowns ?? []).length}`],
        ['Compteurs de stats', (cfg.statsCounters ?? []).length > 0, `${(cfg.statsCounters ?? []).length}`],
        ['Rôles temporaires', (cfg.tempRoles ?? []).length > 0, `${(cfg.tempRoles ?? []).length}`],
        ['Accès temporaires', (cfg.tempAccess ?? []).length > 0, `${(cfg.tempAccess ?? []).length}`],
        ['Rôles d’invitation', (cfg.inviteRoles ?? []).length > 0, `${(cfg.inviteRoles ?? []).length}`],
        ['Publication automatique', Boolean(cfg.autoPublish), `${(cfg.autoPublishChannels ?? []).length || 'tous'} salon(s)`],
      ];
      const lines = rows.map(([label, active, detail]) => `- ${active ? '✅' : '⬜'} **${label}** · ${detail}`);
      return ctx.reply(panel({ title: 'Automatisations du serveur', body: lines.join('\n'), footer: 'Automatisation VORTEX' }));
    },
  },
  {
    name: 'automationstats',
    category: 'automation',
    description: 'Afficher les statistiques des automatisations',
    usage: '+automationstats',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const cfg = ctx.cfg;
      const schedules = Array.isArray(cfg.schedules) ? cfg.schedules : [];
      const paused = schedules.filter((entry) => entry.paused).length;
      return ctx.reply(panel({
        title: 'Statistiques des automatisations',
        fields: [
          { name: 'Commandes personnalisées', value: `${(cfg.customCommands ?? []).length}` },
          { name: 'Réponses automatiques', value: `${(cfg.autoresponders ?? []).length}` },
          { name: 'Réponses regex', value: `${(cfg.regexResponders ?? []).length}` },
          { name: 'Réactions par mot-clé', value: `${(cfg.autoReactionTriggers ?? []).length}` },
          { name: 'Publications programmées', value: `${schedules.length} (${paused} en pause)` },
          { name: 'Messages récurrents', value: `${(cfg.recurring ?? []).length}` },
          { name: 'Comptes à rebours', value: `${(cfg.countdowns ?? []).length}` },
          { name: 'Compteurs de stats', value: `${(cfg.statsCounters ?? []).length}` },
          { name: 'Rôles temporaires actifs', value: `${(cfg.tempRoles ?? []).length}` },
          { name: 'Accès temporaires actifs', value: `${(cfg.tempAccess ?? []).length}` },
          { name: 'Rôles d’invitation', value: `${(cfg.inviteRoles ?? []).length}` },
          { name: 'Modèles de configuration', value: `${(cfg.templates ?? []).length}` },
        ],
        footer: 'Automatisation VORTEX',
      }));
    },
  },
  {
    name: 'respondermode',
    category: 'automation',
    description: 'Choisir comment les réponses automatiques détectent leur déclencheur',
    usage: '+respondermode <contains|exact|starts|word|status>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      if (!ctx.cfg.responderSettings) ctx.cfg.responderSettings = { cooldownSeconds: 0, mode: 'contains' };
      const sub = (ctx.args[0] ?? 'status').toLowerCase();
      if (sub === 'status') {
        return ctx.reply(panel({ title: 'Mode des réponses automatiques', fields: [{ name: 'Mode', value: ctx.cfg.responderSettings.mode || 'contains' }, { name: 'Délai', value: `${ctx.cfg.responderSettings.cooldownSeconds || 0}s` }], footer: 'Automatisation VORTEX' }));
      }
      const modes = ['contains', 'exact', 'starts', 'word'];
      if (!modes.includes(sub)) return ctx.fail('Mode inconnu', `Modes possibles : ${modes.join(', ')}.`);
      ctx.cfg.responderSettings.mode = sub;
      db.save();
      const labels = { contains: 'contient le déclencheur', exact: 'correspond exactement', starts: 'commence par le déclencheur', word: 'contient le mot entier' };
      return ctx.ok('Mode modifié', `Une réponse automatique se déclenche quand le message ${labels[sub]}.`);
    },
  },
];

module.exports = commands;
