'use strict';

// Commandes d’administration : salons, catégories, rôles, webhooks, invitations,
// journal d’audit, modèles de configuration et paramètres du serveur.
const { ChannelType, PermissionFlagsBits, AuditLogEvent } = require('discord.js');
const db = require('../core/database');
const kit = require('../core/extraKit');
const { isOwner } = require('../core/owners');
const { parseColor, stripId } = require('../core/helpers');
const { formatTimestamp } = require('../core/duration');

const { panel, requireMember, requireRole, state, cut, confirmed, resolveChannel, resolveOverwriteTarget, permissionKey, permissionLabel } = kit;

function findRole(ctx, token) {
  if (!token) return null;
  const raw = stripId(token).toLowerCase();
  return [...ctx.guild.roles.cache.values()].find((role) => role.id === raw || String(role.name).toLowerCase() === raw) ?? null;
}

function resolveCategory(ctx, token) {
  if (!token) return null;
  const mentioned = ctx.message.mentions?.channels?.first?.() ?? null;
  const raw = ctx.guild.channels.cache.get(stripId(token)) ?? null;
  const channel = mentioned ?? raw;
  if (!channel) return null;
  if (channel.type !== ChannelType.GuildCategory) return null;
  return channel;
}

function resolveWebhook(ctx, id) {
  return ctx.client.webhooks?.cache?.get?.(id) ?? ctx.client.webhooks?.get?.(id) ?? null;
}

async function fetchGuildWebhooks(ctx) {
  const fetched = await ctx.guild.fetchWebhooks?.().catch(() => null);
  return fetched ?? ctx.guild.webhooks?.cache ?? ctx.client.webhooks?.cache ?? null;
}

async function setChannelField(ctx, field, args, label) {
  const sub = (args[0] ?? '').toLowerCase();
  if (!sub || sub === 'status') {
    return ctx.reply(panel({ title: label, fields: [{ name: 'Salon configuré', value: ctx.cfg[field] ? `<#${ctx.cfg[field]}>` : 'Aucun' }], footer: 'Administration VORTEX' }));
  }
  if (['off', 'non', 'aucun', 'retirer'].includes(sub)) {
    ctx.cfg[field] = null;
    db.save();
    return ctx.ok('Salon retiré', `${label} : aucun salon configuré.`);
  }
  const channel = resolveChannel(ctx.message, args[0]);
  if (!channel) return ctx.fail('Salon introuvable', `Mentionne un salon ou écris \`off\` : \`+${ctx.command.name} #salon\`.`);
  ctx.cfg[field] = channel.id;
  db.save();
  return ctx.ok('Salon enregistré', `${label} : <#${channel.id}>.`);
}

function actionName(action) {
  if (!action) return 'Action inconnue';
  const match = Object.entries(AuditLogEvent ?? {}).find(([, value]) => value === action);
  return match ? match[0] : `Action ${action}`;
}

const commands = [
  {
    name: 'channeltopic',
    category: 'administration',
    description: 'Définir le sujet d’un salon',
    usage: '+channeltopic <#salon> <sujet|off>',
    userPerms: ['ManageChannels'],
    botPerms: ['SendMessages', 'ManageChannels'],
    async execute(ctx) {
      const channel = resolveChannel(ctx.message, ctx.args[0]);
      if (!channel?.setTopic) return ctx.fail('Salon introuvable', 'Utilise `+channeltopic #salon nouveau sujet`.');
      const raw = ctx.args.slice(1).join(' ').trim();
      if (!raw) return ctx.fail('Sujet manquant', 'Donne le nouveau sujet du salon.');
      const topic = ['off', 'aucun', 'retirer'].includes(raw.toLowerCase()) ? '' : cut(raw, 1000);
      const ok = await channel.setTopic(topic, 'Sujet modifié (VORTEX)')?.then(() => true).catch(() => false);
      if (!ok) return ctx.fail('Modification impossible', 'Je ne peux pas modifier le sujet de ce salon.');
      return ctx.ok('Sujet modifié', topic ? `Le sujet de <#${channel.id}> a été mis à jour.` : `Le sujet de <#${channel.id}> a été retiré.`);
    },
  },
  {
    name: 'channelinfo',
    category: 'administration',
    description: 'Afficher les informations d’un salon',
    usage: '+channelinfo [#salon]',
    async execute(ctx) {
      const channel = ctx.args[0] ? resolveChannel(ctx.message, ctx.args[0]) ?? ctx.channel : ctx.channel;
      const typeName = Object.keys(ChannelType).find((key) => ChannelType[key] === channel.type) ?? String(channel.type);
      return ctx.reply(panel({
        title: 'Informations du salon',
        fields: [
          { name: 'Nom', value: `#${cut(channel.name, 80)}` },
          { name: 'Identifiant', value: `\`${channel.id}\`` },
          { name: 'Type', value: typeName },
          { name: 'Catégorie', value: channel.parentId ? `<#${channel.parentId}>` : 'Aucune' },
          { name: 'Position', value: `${channel.position ?? 0}` },
          { name: 'Mode lent', value: `${channel.rateLimitPerUser ?? 0} seconde(s)` },
          { name: 'NSFW', value: state(channel.nsfw) },
          { name: 'Créé', value: channel.createdAt ? formatTimestamp(channel.createdAt.getTime?.() ?? channel.createdTimestamp ?? 0) : 'Inconnu' },
        ],
        footer: 'Administration VORTEX',
      }));
    },
  },
  {
    name: 'categoryrename',
    category: 'administration',
    description: 'Renommer une catégorie de salons',
    usage: '+categoryrename <#catégorie> <nouveau nom>',
    userPerms: ['ManageChannels'],
    botPerms: ['SendMessages', 'ManageChannels'],
    async execute(ctx) {
      const category = resolveCategory(ctx, ctx.args[0]);
      if (!category) return ctx.fail('Catégorie introuvable', 'Mentionne une catégorie de salons.');
      const name = cut(ctx.args.slice(1).join(' '), 100);
      if (!name || name === 'Aucun') return ctx.fail('Nom manquant', 'Donne le nouveau nom de la catégorie.');
      const ok = await category.setName(name, 'Renommage VORTEX')?.then(() => true).catch(() => false);
      if (!ok) return ctx.fail('Renommage impossible', 'Je ne peux pas renommer cette catégorie.');
      return ctx.ok('Catégorie renommée', `La catégorie s’appelle maintenant **${name}**.`);
    },
  },
  {
    name: 'categorydelete',
    category: 'administration',
    description: 'Supprimer une catégorie de salons',
    usage: '+categorydelete <#catégorie> confirmer',
    userPerms: ['ManageChannels'],
    botPerms: ['SendMessages', 'ManageChannels'],
    async execute(ctx) {
      const category = resolveCategory(ctx, ctx.args[0]);
      if (!category) return ctx.fail('Catégorie introuvable', 'Mentionne une catégorie de salons.');
      if (!confirmed(ctx)) return ctx.warn('Confirmation requise', 'Les salons de la catégorie ne seront pas supprimés, seulement la catégorie. Ajoute `confirmer`.');
      const ok = await category.delete?.('Suppression de catégorie VORTEX')?.then(() => true).catch(() => false);
      if (!ok) return ctx.fail('Suppression impossible', 'Je ne peux pas supprimer cette catégorie.');
      return ctx.ok('Catégorie supprimée', 'La catégorie a été supprimée. Ses salons sont maintenant sans catégorie.');
    },
  },
  {
    name: 'categorylist',
    category: 'administration',
    description: 'Lister les catégories du serveur',
    usage: '+categorylist',
    async execute(ctx) {
      const categories = [...ctx.guild.channels.cache.values()].filter((channel) => channel.type === ChannelType.GuildCategory).sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
      if (!categories.length) return ctx.info('Aucune catégorie', 'Le serveur n’a aucune catégorie.');
      const lines = categories.map((category) => {
        const count = [...ctx.guild.channels.cache.values()].filter((channel) => channel.parentId === category.id).length;
        return `- **${cut(category.name, 60)}** · <#${category.id}> · ${count} salon(s)`;
      });
      return ctx.reply(panel({ title: 'Catégories du serveur', body: lines.join('\n'), fields: [{ name: 'Total', value: `${categories.length}` }], footer: 'Administration VORTEX' }));
    },
  },
  {
    name: 'categorychannels',
    category: 'administration',
    description: 'Lister les salons d’une catégorie',
    usage: '+categorychannels <#catégorie>',
    async execute(ctx) {
      const category = resolveCategory(ctx, ctx.args[0]);
      if (!category) return ctx.fail('Catégorie introuvable', 'Mentionne une catégorie de salons.');
      const children = [...ctx.guild.channels.cache.values()].filter((channel) => channel.parentId === category.id).sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
      if (!children.length) return ctx.info('Catégorie vide', 'Aucun salon dans cette catégorie.');
      const lines = children.slice(0, 35).map((channel) => `- **${cut(channel.name, 60)}** · <#${channel.id}> · type ${channel.type}`);
      return ctx.reply(panel({ title: `Salons de ${cut(category.name, 60)}`, body: lines.join('\n'), fields: [{ name: 'Total', value: `${children.length}` }], footer: 'Administration VORTEX' }));
    },
  },
  {
    name: 'categoryinfo',
    category: 'administration',
    description: 'Afficher les informations d’une catégorie',
    usage: '+categoryinfo <#catégorie>',
    async execute(ctx) {
      const category = resolveCategory(ctx, ctx.args[0]);
      if (!category) return ctx.fail('Catégorie introuvable', 'Mentionne une catégorie de salons.');
      const children = [...ctx.guild.channels.cache.values()].filter((channel) => channel.parentId === category.id).length;
      const overwrites = category.permissionOverwrites?.cache?.size ?? 0;
      return ctx.reply(panel({
        title: 'Informations de la catégorie',
        fields: [
          { name: 'Nom', value: cut(category.name, 80) },
          { name: 'Identifiant', value: `\`${category.id}\`` },
          { name: 'Position', value: `${category.position ?? 0}` },
          { name: 'Salons', value: `${children}` },
          { name: 'Permissions spéciales', value: `${overwrites}` },
        ],
        footer: 'Administration VORTEX',
      }));
    },
  },
  {
    name: 'channelinvites',
    category: 'administration',
    description: 'Lister les invitations d’un salon',
    usage: '+channelinvites [#salon]',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const channel = ctx.args[0] ? resolveChannel(ctx.message, ctx.args[0]) ?? ctx.channel : ctx.channel;
      const invites = await channel.fetchInvites?.().catch(() => null);
      if (!invites) return ctx.fail('Lecture impossible', 'Je ne peux pas récupérer les invitations de ce salon.');
      if (!invites.size) return ctx.info('Aucune invitation', 'Ce salon n’a aucune invitation active.');
      const lines = [...invites.values()].slice(0, 25).map((invite) => `- \`${invite.code}\` · ${invite.uses ?? 0}/${invite.maxUses || '∞'} utilisation(s)${invite.inviter ? ` · <@${invite.inviter.id}>` : ''}`);
      return ctx.reply(panel({ title: 'Invitations du salon', body: lines.join('\n'), fields: [{ name: 'Salon', value: `<#${channel.id}>` }, { name: 'Total', value: `${invites.size}` }], footer: 'Administration VORTEX' }));
    },
  },
  {
    name: 'channelwebhooks',
    category: 'administration',
    description: 'Lister les webhooks d’un salon',
    usage: '+channelwebhooks [#salon]',
    userPerms: ['ManageWebhooks'],
    async execute(ctx) {
      const channel = ctx.args[0] ? resolveChannel(ctx.message, ctx.args[0]) ?? ctx.channel : ctx.channel;
      const hooks = await channel.fetchWebhooks?.().catch(() => null);
      if (!hooks) return ctx.fail('Lecture impossible', 'Je ne peux pas récupérer les webhooks de ce salon.');
      if (!hooks.size) return ctx.info('Aucun webhook', 'Ce salon n’a aucun webhook.');
      const lines = [...hooks.values()].slice(0, 25).map((hook) => `- **${cut(hook.name, 50)}** · \`${hook.id}\`${hook.owner ? ` · <@${hook.owner.id}>` : ''}`);
      return ctx.reply(panel({ title: 'Webhooks du salon', body: lines.join('\n'), fields: [{ name: 'Salon', value: `<#${channel.id}>` }, { name: 'Total', value: `${hooks.size}` }], footer: 'Administration VORTEX' }));
    },
  },
  {
    name: 'webhookcreate',
    category: 'administration',
    description: 'Créer un webhook dans un salon',
    usage: '+webhookcreate <#salon> <nom>',
    userPerms: ['ManageWebhooks'],
    botPerms: ['SendMessages', 'ManageWebhooks'],
    async execute(ctx) {
      const channel = resolveChannel(ctx.message, ctx.args[0]);
      if (!channel) return ctx.fail('Salon introuvable', 'Utilise `+webhookcreate #salon nom-du-webhook`.');
      const name = cut(ctx.args.slice(1).join(' '), 80);
      if (!name || name === 'Aucun') return ctx.fail('Nom manquant', 'Donne un nom au webhook.');
      const hook = await channel.createWebhook?.({ name, reason: `Créé par ${ctx.author.tag}` }).catch(() => null);
      if (!hook) return ctx.fail('Création impossible', 'Je ne peux pas créer de webhook dans ce salon.');
      return ctx.ok('Webhook créé', `Le webhook **${cut(hook.name, 60)}** a été créé dans <#${channel.id}>.`, [
        { name: 'Identifiant', value: `\`${hook.id}\`` },
        { name: 'Envoi', value: `\`+webhooksend ${hook.id} ton message\`` },
      ]);
    },
  },
  {
    name: 'webhooklist',
    category: 'administration',
    description: 'Lister tous les webhooks du serveur',
    usage: '+webhooklist',
    userPerms: ['ManageWebhooks'],
    async execute(ctx) {
      const hooks = await fetchGuildWebhooks(ctx);
      if (!hooks) return ctx.fail('Lecture impossible', 'Je ne peux pas récupérer les webhooks du serveur.');
      if (!hooks.size) return ctx.info('Aucun webhook', 'Le serveur n’a aucun webhook.');
      const lines = [...hooks.values()].slice(0, 30).map((hook) => `- **${cut(hook.name, 50)}** · \`${hook.id}\` · ${hook.channelId ? `<#${hook.channelId}>` : 'sans salon'}`);
      return ctx.reply(panel({ title: 'Webhooks du serveur', body: lines.join('\n'), fields: [{ name: 'Total', value: `${hooks.size}` }], footer: 'Administration VORTEX' }));
    },
  },
  {
    name: 'webhookdelete',
    category: 'administration',
    description: 'Supprimer un webhook par son identifiant',
    usage: '+webhookdelete <identifiant> confirmer',
    userPerms: ['ManageWebhooks'],
    botPerms: ['SendMessages', 'ManageWebhooks'],
    async execute(ctx) {
      const id = stripId(ctx.args[0] ?? '');
      if (!/^\d{17,20}$/.test(id)) return ctx.fail('Identifiant manquant', 'Utilise `+webhookdelete 123456789012345678 confirmer`.');
      if (!confirmed(ctx)) return ctx.warn('Confirmation requise', 'Ajoute `confirmer` pour supprimer définitivement ce webhook.');
      let hook = resolveWebhook(ctx, id);
      if (!hook) {
        const hooks = await fetchGuildWebhooks(ctx);
        hook = hooks?.get?.(id) ?? null;
      }
      if (!hook) return ctx.fail('Webhook introuvable', 'Aucun webhook avec cet identifiant.');
      const ok = await hook.delete?.('Suppression VORTEX')?.then(() => true).catch(() => false);
      if (!ok) return ctx.fail('Suppression impossible', 'Je ne peux pas supprimer ce webhook.');
      return ctx.ok('Webhook supprimé', `Le webhook **${cut(hook.name, 60)}** a été supprimé.`);
    },
  },
  {
    name: 'webhooksend',
    category: 'administration',
    description: 'Envoyer un message via un webhook',
    usage: '+webhooksend <identifiant> <message>',
    userPerms: ['ManageWebhooks'],
    async execute(ctx) {
      const id = stripId(ctx.args[0] ?? '');
      const message = ctx.args.slice(1).join(' ').trim();
      if (!/^\d{17,20}$/.test(id) || !message) return ctx.fail('Utilisation incorrecte', 'Utilise `+webhooksend 123456789012345678 ton message`.');
      let hook = resolveWebhook(ctx, id);
      if (!hook) {
        const hooks = await fetchGuildWebhooks(ctx);
        hook = hooks?.get?.(id) ?? null;
      }
      if (!hook) {
        hook = await ctx.client.fetchWebhook?.(id).catch(() => null);
      }
      if (!hook) return ctx.fail('Webhook introuvable', 'Aucun webhook avec cet identifiant.');
      const ok = await hook.send?.({ content: cut(message, 1900), username: 'VORTEX AGENT', allowedMentions: { parse: [] } })?.then(() => true).catch(() => false);
      if (!ok) return ctx.fail('Envoi impossible', 'Je ne peux pas envoyer de message avec ce webhook.');
      return ctx.ok('Message envoyé', `Le message a été publié via **${cut(hook.name, 60)}**.`);
    },
  },
  {
    name: 'webhookinfo',
    category: 'administration',
    description: 'Afficher les informations d’un webhook',
    usage: '+webhookinfo <identifiant>',
    userPerms: ['ManageWebhooks'],
    async execute(ctx) {
      const id = stripId(ctx.args[0] ?? '');
      if (!/^\d{17,20}$/.test(id)) return ctx.fail('Identifiant manquant', 'Utilise `+webhookinfo 123456789012345678`.');
      let hook = resolveWebhook(ctx, id);
      if (!hook) {
        const hooks = await fetchGuildWebhooks(ctx);
        hook = hooks?.get?.(id) ?? null;
      }
      if (!hook) return ctx.fail('Webhook introuvable', 'Aucun webhook avec cet identifiant.');
      return ctx.reply(panel({
        title: 'Informations du webhook',
        fields: [
          { name: 'Nom', value: cut(hook.name, 80) },
          { name: 'Identifiant', value: `\`${hook.id}\`` },
          { name: 'Salon', value: hook.channelId ? `<#${hook.channelId}>` : 'Inconnu' },
          { name: 'Propriétaire', value: hook.owner ? `<@${hook.owner.id}>` : 'Inconnu' },
          { name: 'Type', value: hook.type ?? 'Inconnu' },
        ],
        footer: 'Administration VORTEX',
      }));
    },
  },
  {
    name: 'channelallow',
    category: 'administration',
    description: 'Autoriser une permission à un membre ou rôle dans un salon',
    usage: '+channelallow <#salon> <membre|rôle> <permission>',
    userPerms: ['ManageChannels'],
    botPerms: ['SendMessages', 'ManageChannels'],
    async execute(ctx) {
      const channel = resolveChannel(ctx.message, ctx.args[0]);
      if (!channel) return ctx.fail('Salon introuvable', 'Mentionne le salon cible en premier.');
      const rest = ctx.args.slice(1);
      const target = resolveOverwriteTarget(ctx.message, rest, ctx.guild);
      if (!target) return ctx.fail('Cible introuvable', 'Mentionne un membre ou un rôle après le salon.');
      const key = permissionKey(rest[target.consumed]);
      if (!key) return ctx.fail('Permission inconnue', 'Utilise par exemple : `voir`, `envoyer`, `gerer_messages`, `connecter`.');
      const ok = await channel.permissionOverwrites?.edit?.(target.id, { [key]: true }, { type: target.type, reason: 'Permission accordée (VORTEX)' })?.then(() => true).catch(() => false);
      if (!ok) return ctx.fail('Modification impossible', 'Je ne peux pas modifier les permissions de ce salon.');
      return ctx.ok('Permission accordée', `${permissionLabel(key)} autorisée pour ${target.label} dans <#${channel.id}>.`);
    },
  },
  {
    name: 'channeldeny',
    category: 'administration',
    description: 'Refuser une permission à un membre ou rôle dans un salon',
    usage: '+channeldeny <#salon> <membre|rôle> <permission>',
    userPerms: ['ManageChannels'],
    botPerms: ['SendMessages', 'ManageChannels'],
    async execute(ctx) {
      const channel = resolveChannel(ctx.message, ctx.args[0]);
      if (!channel) return ctx.fail('Salon introuvable', 'Mentionne le salon cible en premier.');
      const rest = ctx.args.slice(1);
      const target = resolveOverwriteTarget(ctx.message, rest, ctx.guild);
      if (!target) return ctx.fail('Cible introuvable', 'Mentionne un membre ou un rôle après le salon.');
      const key = permissionKey(rest[target.consumed]);
      if (!key) return ctx.fail('Permission inconnue', 'Utilise par exemple : `voir`, `envoyer`, `gerer_messages`, `connecter`.');
      const ok = await channel.permissionOverwrites?.edit?.(target.id, { [key]: false }, { type: target.type, reason: 'Permission refusée (VORTEX)' })?.then(() => true).catch(() => false);
      if (!ok) return ctx.fail('Modification impossible', 'Je ne peux pas modifier les permissions de ce salon.');
      return ctx.ok('Permission refusée', `${permissionLabel(key)} refusée à ${target.label} dans <#${channel.id}>.`);
    },
  },
  {
    name: 'channelreset',
    category: 'administration',
    description: 'Réinitialiser les permissions d’un membre ou rôle dans un salon',
    usage: '+channelreset <#salon> <membre|rôle> [permission]',
    userPerms: ['ManageChannels'],
    botPerms: ['SendMessages', 'ManageChannels'],
    async execute(ctx) {
      const channel = resolveChannel(ctx.message, ctx.args[0]);
      if (!channel) return ctx.fail('Salon introuvable', 'Mentionne le salon cible en premier.');
      const rest = ctx.args.slice(1);
      const target = resolveOverwriteTarget(ctx.message, rest, ctx.guild);
      if (!target) return ctx.fail('Cible introuvable', 'Mentionne un membre ou un rôle après le salon.');
      const token = rest[target.consumed];
      if (token) {
        const key = permissionKey(token);
        if (!key) return ctx.fail('Permission inconnue', 'Permission invalide. Exemples : `voir`, `envoyer`, `connecter`.');
        const ok = await channel.permissionOverwrites?.edit?.(target.id, { [key]: null }, { type: target.type, reason: 'Permission réinitialisée (VORTEX)' })?.then(() => true).catch(() => false);
        if (!ok) return ctx.fail('Modification impossible', 'Je ne peux pas réinitialiser cette permission.');
        return ctx.ok('Permission réinitialisée', `${permissionLabel(key)} remise par défaut pour ${target.label} dans <#${channel.id}>.`);
      }
      const ok = await channel.permissionOverwrites?.delete?.(target.id, 'Permissions réinitialisées (VORTEX)')?.then(() => true).catch(() => false);
      if (!ok) return ctx.fail('Modification impossible', 'Je ne peux pas supprimer cette permission spéciale.');
      return ctx.ok('Permissions réinitialisées', `Toutes les permissions spéciales de ${target.label} dans <#${channel.id}> ont été supprimées.`);
    },
  },
  {
    name: 'rolepermissions',
    category: 'administration',
    description: 'Afficher les permissions d’un rôle',
    usage: '+rolepermissions <rôle>',
    async execute(ctx) {
      const { role, error } = requireRole(ctx);
      if (error) return error;
      const perms = role.permissions?.toArray?.() ?? [];
      if (!perms.length) return ctx.info('Aucune permission', `<@&${role.id}> n’a aucune permission spéciale.`);
      const lines = perms.slice(0, 40).map((perm) => `- ${permissionLabel(perm)}`);
      return ctx.reply(panel({ title: 'Permissions du rôle', body: lines.join('\n'), fields: [{ name: 'Rôle', value: `<@&${role.id}>` }, { name: 'Total', value: `${perms.length}` }], footer: 'Administration VORTEX' }));
    },
  },
  {
    name: 'rolelist',
    category: 'administration',
    description: 'Lister les rôles du serveur',
    usage: '+rolelist',
    async execute(ctx) {
      const roles = [...ctx.guild.roles.cache.values()].sort((a, b) => (b.position ?? 0) - (a.position ?? 0));
      if (!roles.length) return ctx.info('Aucun rôle', 'Le serveur n’a aucun rôle.');
      const lines = roles.slice(0, 40).map((role) => `- <@&${role.id}> · **${cut(role.name, 50)}** · position ${role.position} · ${role.members?.size ?? 0} membre(s)`);
      return ctx.reply(panel({ title: 'Rôles du serveur', body: lines.join('\n'), fields: [{ name: 'Total', value: `${roles.length}` }], footer: 'Administration VORTEX' }));
    },
  },
  {
    name: 'roleicon',
    category: 'administration',
    description: 'Définir l’icône d’un rôle',
    usage: '+roleicon <rôle> <url image>',
    userPerms: ['ManageRoles'],
    botPerms: ['SendMessages', 'ManageRoles'],
    async execute(ctx) {
      const { role, error } = requireRole(ctx);
      if (error) return error;
      const url = ctx.args[1] ?? ctx.args.slice(1).join(' ').trim();
      if (!/^https?:\/\//i.test(url)) return ctx.fail('Lien manquant', 'Donne un lien d’image valide après le rôle.');
      const ok = await (role.setIcon ? role.setIcon(url, 'Icône de rôle VORTEX') : ctx.guild.roles.edit(role, { icon: url }))?.then(() => true).catch(() => false);
      if (!ok) return ctx.fail('Modification impossible', 'Je ne peux pas définir l’icône de ce rôle (vérifie la taille de l’image et mes permissions).');
      return ctx.ok('Icône définie', `L’icône de <@&${role.id}> a été mise à jour.`);
    },
  },
  {
    name: 'roleiconclear',
    category: 'administration',
    description: 'Retirer l’icône d’un rôle',
    usage: '+roleiconclear <rôle>',
    userPerms: ['ManageRoles'],
    botPerms: ['SendMessages', 'ManageRoles'],
    async execute(ctx) {
      const { role, error } = requireRole(ctx);
      if (error) return error;
      const ok = await (role.setIcon ? role.setIcon(null, 'Icône retirée (VORTEX)') : ctx.guild.roles.edit(role, { icon: null }))?.then(() => true).catch(() => false);
      if (!ok) return ctx.fail('Modification impossible', 'Je ne peux pas retirer l’icône de ce rôle.');
      return ctx.ok('Icône retirée', `<@&${role.id}> n’a plus d’icône.`);
    },
  },
  {
    name: 'rolecolorreset',
    category: 'administration',
    description: 'Réinitialiser la couleur d’un rôle',
    usage: '+rolecolorreset <rôle>',
    userPerms: ['ManageRoles'],
    botPerms: ['SendMessages', 'ManageRoles'],
    async execute(ctx) {
      const { role, error } = requireRole(ctx);
      if (error) return error;
      const ok = await role.setColor?.(null, 'Couleur réinitialisée (VORTEX)')?.then(() => true).catch(() => false);
      if (!ok) return ctx.fail('Modification impossible', 'Je ne peux pas modifier la couleur de ce rôle.');
      return ctx.ok('Couleur réinitialisée', `<@&${role.id}> a retrouvé la couleur par défaut.`);
    },
  },
  {
    name: 'rolebulkcreate',
    category: 'administration',
    description: 'Créer plusieurs rôles d’un coup',
    usage: '+rolebulkcreate <nom1, nom2, ...> [couleur hex]',
    userPerms: ['ManageRoles'],
    botPerms: ['SendMessages', 'ManageRoles'],
    async execute(ctx) {
      const raw = ctx.args.join(' ');
      if (!raw.trim()) return ctx.fail('Noms manquants', 'Utilise `+rolebulkcreate Membre, VIP, Invité #99aab5`.');
      const parts = raw.split(/[,|]/).map((part) => part.trim()).filter(Boolean);
      let colorToken = null;
      if (parts.length > 1 && /^(?:#|0x)?[0-9a-f]{6}$/i.test(parts[parts.length - 1])) colorToken = parts.pop();
      const color = parseColor(colorToken) ?? 0x99aab5;
      const names = [...new Set(parts.map((name) => cut(name, 90)))].slice(0, 20);
      if (!names.length) return ctx.fail('Noms invalides', 'Donne au moins un nom de rôle valide.');
      const created = [];
      for (const name of names) {
        if ([...ctx.guild.roles.cache.values()].some((role) => role.name.toLowerCase() === name.toLowerCase())) continue;
        const role = await ctx.guild.roles.create?.({ name, color, reason: `Création groupée (${ctx.author.tag})` }).catch(() => null);
        if (role) created.push(role);
      }
      if (!created.length) return ctx.fail('Aucun rôle créé', 'Les rôles existent déjà ou je n’ai pas la permission.');
      return ctx.ok('Rôles créés', `${created.length} rôle(s) créé(s).`, created.slice(0, 15).map((role) => ({ name: cut(role.name, 60), value: `<@&${role.id}>` })));
    },
  },
  {
    name: 'rolecompare',
    category: 'administration',
    description: 'Comparer deux rôles du serveur',
    usage: '+rolecompare <rôle1> <rôle2>',
    async execute(ctx) {
      const first = findRole(ctx, ctx.args[0]);
      const second = findRole(ctx, ctx.args[1]);
      if (!first || !second) return ctx.fail('Rôles introuvables', 'Utilise `+rolecompare rôle1 rôle2` (noms ou identifiants).');
      const permCount = (role) => role.permissions?.toArray?.().length ?? 0;
      return ctx.reply(panel({
        title: 'Comparaison de rôles',
        fields: [
          { name: 'Premier rôle', value: `<@&${first.id}> · position ${first.position} · ${first.members?.size ?? 0} membre(s) · ${permCount(first)} permission(s) · couleur \`${first.hexColor ?? 'aucune'}\`` },
          { name: 'Second rôle', value: `<@&${second.id}> · position ${second.position} · ${second.members?.size ?? 0} membre(s) · ${permCount(second)} permission(s) · couleur \`${second.hexColor ?? 'aucune'}\`` },
          { name: 'Hiérarchie', value: first.position === second.position ? 'Même position' : `<@&${first.position > second.position ? first.id : second.id}> est au-dessus de l’autre.` },
        ],
        footer: 'Administration VORTEX',
      }));
    },
  },
  {
    name: 'rolemanaged',
    category: 'administration',
    description: 'Lister les rôles gérés par des services externes',
    usage: '+rolemanaged',
    userPerms: ['ManageRoles'],
    async execute(ctx) {
      const roles = [...ctx.guild.roles.cache.values()].filter((role) => role.managed);
      if (!roles.length) return ctx.info('Aucun rôle géré', 'Aucun rôle n’est géré par un bot ou une intégration.');
      const lines = roles.slice(0, 30).map((role) => `- <@&${role.id}> · **${cut(role.name, 50)}**${role.tags?.botId ? ` · bot \`${role.tags.botId}\`` : ''}`);
      return ctx.reply(panel({ title: 'Rôles gérés', body: lines.join('\n'), fields: [{ name: 'Total', value: `${roles.length}` }], footer: 'Administration VORTEX' }));
    },
  },
  {
    name: 'emojilist',
    category: 'administration',
    description: 'Lister les émojis du serveur',
    usage: '+emojilist',
    async execute(ctx) {
      const emojis = [...(ctx.guild.emojis?.cache?.values?.() ?? [])];
      if (!emojis.length) return ctx.info('Aucun émoji', 'Le serveur n’a aucun émoji personnalisé.');
      const lines = emojis.slice(0, 35).map((emoji) => `- ${emoji.toString?.() ?? `<:${emoji.name}:${emoji.id}>`} · **${cut(emoji.name, 40)}** · \`${emoji.id}\`${emoji.animated ? ' · animé' : ''}`);
      return ctx.reply(panel({ title: 'Émojis du serveur', body: lines.join('\n'), fields: [{ name: 'Total', value: `${emojis.length}` }, { name: 'Statiques / animés', value: `${emojis.filter((e) => !e.animated).length} / ${emojis.filter((e) => e.animated).length}` }], footer: 'Administration VORTEX' }));
    },
  },
  {
    name: 'stickerlist',
    category: 'administration',
    description: 'Lister les stickers du serveur',
    usage: '+stickerlist',
    async execute(ctx) {
      const stickers = [...(ctx.guild.stickers?.cache?.values?.() ?? [])];
      if (!stickers.length) return ctx.info('Aucun sticker', 'Le serveur n’a aucun sticker.');
      const lines = stickers.slice(0, 30).map((sticker) => `- **${cut(sticker.name, 50)}** · \`${sticker.id}\`${sticker.description ? ` · ${cut(sticker.description, 60)}` : ''}`);
      return ctx.reply(panel({ title: 'Stickers du serveur', body: lines.join('\n'), fields: [{ name: 'Total', value: `${stickers.length}` }], footer: 'Administration VORTEX' }));
    },
  },
  {
    name: 'inviteinfo',
    category: 'administration',
    description: 'Afficher les informations d’une invitation Discord',
    usage: '+inviteinfo <code ou lien>',
    async execute(ctx) {
      const raw = ctx.args[0] ?? '';
      const code = raw.replace(/^https?:\/\/(?:www\.)?discord(?:\.gg|\.com\/invite)\//i, '').split(/[/?#]/)[0];
      if (!code) return ctx.fail('Code manquant', 'Utilise `+inviteinfo discord.gg/code` ou donne le code.');
      const invite = await ctx.client.fetchInvite?.(code).catch(() => null);
      if (!invite) return ctx.fail('Invitation invalide', 'Cette invitation est introuvable ou expirée.');
      return ctx.reply(panel({
        title: 'Informations de l’invitation',
        fields: [
          { name: 'Code', value: `\`${invite.code}\`` },
          { name: 'Serveur', value: invite.guild ? `${cut(invite.guild.name, 80)}${invite.guild.id ? ` (\`${invite.guild.id}\`)` : ''}` : 'Inconnu' },
          { name: 'Salon', value: invite.channel ? `#${cut(invite.channel.name, 60)}` : 'Inconnu' },
          { name: 'Inviteur', value: invite.inviter ? `${cut(invite.inviter.tag ?? invite.inviter.username, 60)}` : 'Inconnu' },
          { name: 'Utilisations', value: `${invite.uses ?? 0}${invite.maxUses ? ` / ${invite.maxUses}` : ''}` },
          { name: 'Expire', value: invite.expiresAt ? formatTimestamp(invite.expiresAt.getTime?.() ?? new Date(invite.expiresAt).getTime()) : 'Jamais' },
        ],
        footer: 'Administration VORTEX',
      }));
    },
  },
  {
    name: 'invitetop',
    category: 'administration',
    description: 'Classer les invitations du serveur par utilisations',
    usage: '+invitetop',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const invites = await ctx.guild.invites?.fetch?.().catch(() => null);
      if (!invites) return ctx.fail('Lecture impossible', 'Je ne peux pas récupérer les invitations du serveur.');
      const list = [...(invites.values?.() ?? [])].sort((a, b) => (b.uses ?? 0) - (a.uses ?? 0));
      if (!list.length) return ctx.info('Aucune invitation', 'Le serveur n’a aucune invitation active.');
      const lines = list.slice(0, 20).map((invite, index) => `${index + 1}. \`${invite.code}\` · ${invite.uses ?? 0} utilisation(s)${invite.inviter ? ` · <@${invite.inviter.id}>` : ''}${invite.channel ? ` · #${cut(invite.channel.name, 40)}` : ''}`);
      return ctx.reply(panel({ title: 'Classement des invitations', body: lines.join('\n'), fields: [{ name: 'Total', value: `${list.length}` }], footer: 'Administration VORTEX' }));
    },
  },
  {
    name: 'auditby',
    category: 'administration',
    description: 'Voir les dernières actions d’audit d’un membre',
    usage: '+auditby <membre> [nombre]',
    userPerms: ['ViewAuditLog'],
    async execute(ctx) {
      const { target, error } = await requireMember(ctx);
      if (error) return error;
      const limit = Math.min(50, Math.max(1, Number.parseInt(ctx.args[1], 10) || 15));
      const logs = await ctx.guild.fetchAuditLogs?.({ limit: 50 }).catch(() => null);
      if (!logs) return ctx.fail('Lecture impossible', 'Je ne peux pas consulter le journal d’audit.');
      const entries = [...(logs.entries?.values?.() ?? [])].filter((entry) => entry.executorId === target.id).slice(0, limit);
      if (!entries.length) return ctx.info('Aucune action', `Aucune action récente de <@${target.id}> dans le journal d’audit.`);
      const lines = entries.map((entry) => `- **${actionName(entry.action)}** · ${entry.targetId ? `cible \`${entry.targetId}\`` : 'sans cible'} · ${entry.createdTimestamp ? formatTimestamp(entry.createdTimestamp, 'R') : 'date inconnue'}`);
      return ctx.reply(panel({ title: 'Actions d’un membre', body: lines.join('\n'), fields: [{ name: 'Membre', value: `<@${target.id}>` }, { name: 'Actions', value: `${entries.length}` }], footer: 'Journal d’audit' }));
    },
  },
  {
    name: 'auditstats',
    category: 'administration',
    description: 'Résumer les actions récentes du journal d’audit',
    usage: '+auditstats',
    userPerms: ['ViewAuditLog'],
    async execute(ctx) {
      const logs = await ctx.guild.fetchAuditLogs?.({ limit: 100 }).catch(() => null);
      if (!logs) return ctx.fail('Lecture impossible', 'Je ne peux pas consulter le journal d’audit.');
      const entries = [...(logs.entries?.values?.() ?? [])];
      if (!entries.length) return ctx.info('Journal vide', 'Aucune action récente dans le journal d’audit.');
      const counts = new Map();
      for (const entry of entries) {
        const name = actionName(entry.action);
        counts.set(name, (counts.get(name) ?? 0) + 1);
      }
      const lines = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([name, count]) => `- **${name}** : ${count}`);
      return ctx.reply(panel({ title: 'Statistiques du journal d’audit', body: lines.join('\n'), fields: [{ name: 'Actions analysées', value: `${entries.length}` }], footer: 'Journal d’audit' }));
    },
  },
  {
    name: 'dbstats',
    category: 'administration',
    description: 'Afficher les statistiques de la base du serveur',
    usage: '+dbstats',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const cfg = ctx.cfg;
      let size = 0;
      try {
        size = Buffer.byteLength(JSON.stringify(cfg));
      } catch {
        size = 0;
      }
      return ctx.reply(panel({
        title: 'Statistiques de la base',
        fields: [
          { name: 'Taille de la configuration', value: `${(size / 1024).toFixed(1)} Ko` },
          { name: 'Dossiers de sanction', value: `${cfg.cases?.entries?.length ?? 0}` },
          { name: 'Tickets historiques', value: `${cfg.tickets?.history?.length ?? 0}` },
          { name: 'Tickets ouverts', value: `${Object.keys(cfg.tickets?.open ?? {}).length}` },
          { name: 'Signalements', value: `${cfg.reports?.entries?.length ?? 0}` },
          { name: 'Commandes personnalisées', value: `${cfg.customCommands?.length ?? 0}` },
          { name: 'Rappels', value: `${cfg.reminders?.length ?? 0}` },
        ],
        footer: 'Administration VORTEX',
      }));
    },
  },
  {
    name: 'cachestats',
    category: 'administration',
    description: 'Afficher l’état du cache et de la mémoire du bot',
    usage: '+cachestats',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const memory = process.memoryUsage();
      const uptime = Math.floor((ctx.client.uptime ?? 0) / 1000);
      return ctx.reply(panel({
        title: 'Cache et mémoire',
        fields: [
          { name: 'Salons en cache', value: `${ctx.guild.channels.cache.size}` },
          { name: 'Rôles en cache', value: `${ctx.guild.roles.cache.size}` },
          { name: 'Membres en cache', value: `${ctx.guild.members.cache.size}` },
          { name: 'Émojis en cache', value: `${ctx.guild.emojis?.cache?.size ?? 0}` },
          { name: 'Mémoire utilisée', value: `${(memory.heapUsed / 1024 / 1024).toFixed(1)} Mo` },
          { name: 'En ligne depuis', value: `${Math.floor(uptime / 3600)}h ${Math.floor((uptime % 3600) / 60)}min` },
        ],
        footer: 'Administration VORTEX',
      }));
    },
  },
  {
    name: 'serverlimits',
    category: 'administration',
    description: 'Afficher les limites et capacités du serveur',
    usage: '+serverlimits',
    async execute(ctx) {
      const guild = ctx.guild;
      return ctx.reply(panel({
        title: 'Limites du serveur',
        fields: [
          { name: 'Membres', value: `${guild.memberCount ?? guild.members.cache.size} / ${guild.maximumMembers ?? 'inconnu'}` },
          { name: 'Présences', value: `${guild.maxPresences ?? 'inconnu'}` },
          { name: 'Niveau de boost', value: `${guild.premiumTier ?? 0} (${guild.premiumSubscriptionCount ?? 0} boost(s))` },
          { name: 'Limite vidéo', value: `${guild.maxVideoChannelUsers ?? 'inconnu'} participant(s)` },
          { name: 'Vérification', value: `${guild.verificationLevel ?? 'inconnu'}` },
          { name: 'Nb de rôles max', value: `${guild.roles?.cache?.size ?? 0} utilisés` },
        ],
        footer: 'Administration VORTEX',
      }));
    },
  },
  {
    name: 'maintenance',
    category: 'administration',
    description: 'Activer ou couper la maintenance globale du bot',
    usage: '+maintenance [on|off|status]',
    async execute(ctx) {
      if (!isOwner(ctx.author) && !isOwner(ctx.member)) return ctx.fail('Réservé au propriétaire', 'Seul le propriétaire du bot peut gérer la maintenance globale.');
      const settings = db.getSettings();
      const sub = (ctx.args[0] ?? 'status').toLowerCase();
      if (sub === 'status') {
        return ctx.reply(panel({ title: 'Maintenance globale', fields: [{ name: 'État', value: state(settings.maintenance) }], footer: 'Administration VORTEX' }));
      }
      const parsed = kit.booleanArg(sub);
      if (parsed === null) return ctx.fail('Utilisation incorrecte', 'Utilise `+maintenance on`, `off` ou `status`.');
      settings.maintenance = parsed;
      if (!Array.isArray(settings.owners)) settings.owners = [];
      db.save();
      return ctx.ok('Maintenance modifiée', parsed ? 'Le bot est en maintenance : seuls les propriétaires peuvent utiliser les commandes.' : 'La maintenance est désactivée, tout le monde peut de nouveau utiliser le bot.');
    },
  },
  {
    name: 'blacklistlist',
    category: 'administration',
    description: 'Lister les membres sur liste noire globale du bot',
    usage: '+blacklistlist',
    async execute(ctx) {
      if (!isOwner(ctx.author) && !isOwner(ctx.member)) return ctx.fail('Réservé au propriétaire', 'Seul le propriétaire du bot peut consulter la liste noire globale.');
      const list = db.getSettings().blacklist ?? [];
      if (!list.length) return ctx.info('Liste vide', 'Aucun membre sur la liste noire globale.');
      const lines = list.slice(0, 40).map((id) => `- <@${id}> · \`${id}\``);
      return ctx.reply(panel({ title: 'Liste noire globale', body: lines.join('\n'), fields: [{ name: 'Total', value: `${list.length}` }], footer: 'Administration VORTEX' }));
    },
  },
  {
    name: 'templatecreate',
    category: 'administration',
    description: 'Enregistrer la configuration actuelle comme modèle',
    usage: '+templatecreate <nom>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const name = cut(ctx.args.join(' '), 40);
      if (!name || name === 'Aucun') return ctx.fail('Nom manquant', 'Utilise `+templatecreate accueil`.');
      if (!Array.isArray(ctx.cfg.templates)) ctx.cfg.templates = [];
      if (ctx.cfg.templates.some((template) => template.name.toLowerCase() === name.toLowerCase())) return ctx.fail('Modèle existant', `Un modèle nommé **${name}** existe déjà.`);
      const cfg = ctx.cfg;
      ctx.cfg.templates.push({
        name,
        createdAt: Date.now(),
        createdBy: ctx.author.id,
        data: {
          prefix: cfg.prefix,
          welcome: cfg.welcome,
          goodbye: cfg.goodbye,
          autorole: cfg.autorole,
          joinDm: cfg.joinDm,
          boostMessage: cfg.boostMessage,
          autoThread: cfg.autoThread,
          autoReactions: cfg.autoReactions,
          autoresponders: cfg.autoresponders,
          tickets: {
            categoryId: cfg.tickets?.categoryId ?? null,
            supportRoleId: cfg.tickets?.supportRoleId ?? null,
            logChannelId: cfg.tickets?.logChannelId ?? null,
            greeting: cfg.tickets?.greeting ?? null,
          },
        },
      });
      db.save();
      return ctx.ok('Modèle créé', `Le modèle **${name}** a été enregistré.`);
    },
  },
  {
    name: 'templatelist',
    category: 'administration',
    description: 'Lister les modèles de configuration du serveur',
    usage: '+templatelist',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const list = Array.isArray(ctx.cfg.templates) ? ctx.cfg.templates : [];
      if (!list.length) return ctx.info('Aucun modèle', 'Utilise `+templatecreate nom` pour enregistrer la configuration actuelle.');
      const lines = list.slice(0, 30).map((template) => `- **${cut(template.name, 40)}** · ${template.createdAt ? formatTimestamp(template.createdAt, 'R') : 'date inconnue'}`);
      return ctx.reply(panel({ title: 'Modèles de configuration', body: lines.join('\n'), fields: [{ name: 'Total', value: `${list.length}` }], footer: 'Administration VORTEX' }));
    },
  },
  {
    name: 'templatedelete',
    category: 'administration',
    description: 'Supprimer un modèle de configuration',
    usage: '+templatedelete <nom>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const name = ctx.args.join(' ').trim().toLowerCase();
      if (!name) return ctx.fail('Nom manquant', 'Utilise `+templatedelete nom`.');
      const list = Array.isArray(ctx.cfg.templates) ? ctx.cfg.templates : [];
      const found = list.find((template) => template.name.toLowerCase() === name);
      if (!found) return ctx.fail('Modèle introuvable', `Aucun modèle nommé **${cut(ctx.args.join(' '), 40)}**.`);
      ctx.cfg.templates = list.filter((template) => template !== found);
      db.save();
      return ctx.ok('Modèle supprimé', `Le modèle **${cut(found.name, 40)}** a été supprimé.`);
    },
  },
  {
    name: 'ruleschannel',
    category: 'administration',
    description: 'Définir le salon des règles du serveur',
    usage: '+ruleschannel [#salon|off|status]',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      return setChannelField(ctx, 'rulesChannelId', ctx.args, 'Salon des règles');
    },
  },
  {
    name: 'publicupdates',
    category: 'administration',
    description: 'Définir le salon des annonces publiques du serveur',
    usage: '+publicupdates [#salon|off|status]',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      return setChannelField(ctx, 'publicUpdatesChannelId', ctx.args, 'Salon des annonces publiques');
    },
  },
  {
    name: 'safetyalerts',
    category: 'administration',
    description: 'Définir le salon des alertes de sécurité Discord',
    usage: '+safetyalerts [#salon|off|status]',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      return setChannelField(ctx, 'safetyAlertsChannelId', ctx.args, 'Salon des alertes de sécurité');
    },
  },
  {
    name: 'serverdetails',
    category: 'administration',
    description: 'Afficher les informations détaillées du serveur',
    usage: '+serverdetails',
    async execute(ctx) {
      const guild = ctx.guild;
      return ctx.reply(panel({
        title: 'Détails du serveur',
        fields: [
          { name: 'Nom', value: cut(guild.name, 90) },
          { name: 'Identifiant', value: `\`${guild.id}\`` },
          { name: 'Propriétaire', value: guild.ownerId ? `<@${guild.ownerId}>` : 'Inconnu' },
          { name: 'Membres', value: `${guild.memberCount ?? guild.members?.cache?.size ?? 0}` },
          { name: 'Salons', value: `${guild.channels?.cache?.size ?? 0}` },
          { name: 'Rôles', value: `${guild.roles?.cache?.size ?? 0}` },
          { name: 'Boosts', value: `${guild.premiumSubscriptionCount ?? 0} (niveau ${guild.premiumTier ?? 0})` },
          { name: 'Créé', value: guild.createdTimestamp ? formatTimestamp(guild.createdTimestamp) : 'Inconnu' },
        ],
        footer: 'Administration VORTEX',
      }));
    },
  },
  {
    name: 'memberdetails',
    category: 'administration',
    description: 'Afficher les informations détaillées d’un membre',
    usage: '+memberdetails <membre>',
    async execute(ctx) {
      const { target, error, member } = await requireMember(ctx);
      if (error) return error;
      const roles = [...(member.roles?.cache?.values?.() ?? [])].filter((role) => role.id !== ctx.guild.id);
      return ctx.reply(panel({
        title: 'Détails du membre',
        fields: [
          { name: 'Membre', value: `<@${target.id}> (${cut(member.user?.tag ?? target.id, 60)})` },
          { name: 'Identifiant', value: `\`${target.id}\`` },
          { name: 'Pseudo', value: cut(member.nickname ?? 'Aucun', 60) },
          { name: 'Rôle le plus haut', value: member.roles?.highest?.id ? `<@&${member.roles.highest.id}>` : 'Aucun' },
          { name: 'Rôles', value: `${roles.length}` },
          { name: 'Compte créé', value: member.user?.createdTimestamp ? formatTimestamp(member.user.createdTimestamp) : 'Inconnu' },
          { name: 'A rejoint', value: member.joinedTimestamp ? formatTimestamp(member.joinedTimestamp) : 'Inconnu' },
          { name: 'Boost', value: member.premiumSince ? `Depuis ${formatTimestamp(member.premiumSince.getTime?.() ?? member.premiumSince)}` : 'Non' },
        ],
        footer: 'Administration VORTEX',
      }));
    },
  },
  {
    name: 'memberfind',
    category: 'administration',
    description: 'Rechercher des membres par pseudo',
    usage: '+memberfind <texte>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const query = ctx.args.join(' ').trim().toLowerCase();
      if (!query) return ctx.fail('Recherche vide', 'Utilise `+memberfind alex`.');
      const matches = [...ctx.guild.members.cache.values()].filter((member) => {
        const haystack = `${member.user?.username ?? ''} ${member.user?.tag ?? ''} ${member.nickname ?? ''} ${member.displayName ?? ''}`.toLowerCase();
        return haystack.includes(query);
      });
      if (!matches.length) return ctx.info('Aucun résultat', `Aucun membre en cache ne correspond à « ${cut(query, 60)} ».`);
      const lines = matches.slice(0, 25).map((member) => `- <@${member.id}> · ${cut(member.user?.tag ?? member.id, 50)}${member.nickname ? ` · **${cut(member.nickname, 40)}**` : ''}`);
      return ctx.reply(panel({ title: 'Recherche de membres', body: lines.join('\n'), fields: [{ name: 'Résultats', value: `${matches.length}` }], footer: 'Administration VORTEX' }));
    },
  },
  {
    name: 'admins',
    category: 'administration',
    description: 'Lister les membres administrateurs du serveur',
    usage: '+admins',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const admins = [...ctx.guild.members.cache.values()].filter((member) => !member.user?.bot && (member.permissions?.has?.(PermissionFlagsBits.Administrator) || member.id === ctx.guild.ownerId));
      if (!admins.length) return ctx.info('Aucun administrateur', 'Aucun membre en cache ne possède la permission Administrateur.');
      const lines = admins.slice(0, 30).map((member) => `- <@${member.id}> · ${cut(member.user?.tag ?? member.id, 50)}`);
      return ctx.reply(panel({ title: 'Administrateurs du serveur', body: lines.join('\n'), fields: [{ name: 'Total', value: `${admins.length}` }], footer: 'Administration VORTEX' }));
    },
  },
  {
    name: 'stafflist',
    category: 'administration',
    description: 'Lister les membres du staff selon leurs permissions',
    usage: '+stafflist',
    async execute(ctx) {
      const flags = [PermissionFlagsBits.KickMembers, PermissionFlagsBits.BanMembers, PermissionFlagsBits.ManageMessages, PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ManageRoles, PermissionFlagsBits.ModerateMembers, PermissionFlagsBits.Administrator];
      const staff = [...ctx.guild.members.cache.values()].filter((member) => !member.user?.bot && flags.some((flag) => member.permissions?.has?.(flag)));
      if (!staff.length) return ctx.info('Aucun staff', 'Aucun membre en cache ne possède de permission de modération.');
      const lines = staff.slice(0, 35).map((member) => `- <@${member.id}> · ${cut(member.user?.tag ?? member.id, 50)}`);
      return ctx.reply(panel({ title: 'Équipe du serveur', body: lines.join('\n'), fields: [{ name: 'Total', value: `${staff.length}` }], footer: 'Administration VORTEX' }));
    },
  },
  {
    name: 'permissionaudit',
    category: 'administration',
    description: 'Auditer les rôles qui possèdent des permissions sensibles',
    usage: '+permissionaudit',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const dangerous = ['Administrator', 'ManageGuild', 'ManageRoles', 'ManageChannels', 'BanMembers', 'KickMembers', 'ManageWebhooks', 'ManageMessages'];
      const rows = [];
      for (const role of ctx.guild.roles.cache.values()) {
        if (role.id === ctx.guild.roles.everyone.id) continue;
        const held = dangerous.filter((name) => role.permissions?.has?.(PermissionFlagsBits[name]));
        if (held.length) rows.push({ role, held });
      }
      if (!rows.length) return ctx.ok('Aucun risque détecté', 'Aucun rôle ne possède de permission sensible.');
      rows.sort((a, b) => b.held.length - a.held.length);
      const lines = rows.slice(0, 20).map(({ role, held }) => `- <@&${role.id}> · ${held.length} permission(s) sensible(s) : ${held.slice(0, 4).join(', ')}${held.length > 4 ? '…' : ''}`);
      return ctx.reply(panel({ title: 'Audit des permissions', body: lines.join('\n'), fields: [{ name: 'Rôles concernés', value: `${rows.length}` }], footer: 'Administration VORTEX' }));
    },
  },
  {
    name: 'permroles',
    category: 'administration',
    description: 'Lister les rôles qui possèdent une permission précise',
    usage: '+permroles [permission]',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const key = permissionKey(ctx.args[0] ?? 'Administrator');
      if (!key) return ctx.fail('Permission inconnue', 'Exemples : `Administrator`, `ManageRoles`, `BanMembers`, `ManageChannels`.');
      const flag = PermissionFlagsBits[key];
      const roles = [...ctx.guild.roles.cache.values()].filter((role) => role.permissions?.has?.(flag));
      if (!roles.length) return ctx.info('Aucun rôle', `Aucun rôle ne possède ${permissionLabel(key)}.`);
      const lines = roles.slice(0, 30).map((role) => `- <@&${role.id}> · ${cut(role.name, 50)}`);
      return ctx.reply(panel({ title: 'Rôles avec une permission', body: lines.join('\n'), fields: [{ name: 'Permission', value: permissionLabel(key) }, { name: 'Total', value: `${roles.length}` }], footer: 'Administration VORTEX' }));
    },
  },
  {
    name: 'hoistlist',
    category: 'administration',
    description: 'Lister les rôles affichés séparément dans la liste des membres',
    usage: '+hoistlist',
    async execute(ctx) {
      const roles = [...ctx.guild.roles.cache.values()].filter((role) => role.hoist).sort((a, b) => (b.position ?? 0) - (a.position ?? 0));
      if (!roles.length) return ctx.info('Aucun rôle affiché', 'Aucun rôle n’est configuré pour être affiché séparément.');
      const lines = roles.slice(0, 35).map((role) => `- <@&${role.id}> · position ${role.position}`);
      return ctx.reply(panel({ title: 'Rôles affichés', body: lines.join('\n'), fields: [{ name: 'Total', value: `${roles.length}` }], footer: 'Administration VORTEX' }));
    },
  },
  {
    name: 'defaultnotifications',
    category: 'administration',
    description: 'Choisir les notifications par défaut du serveur',
    usage: '+defaultnotifications <tous|mentions|status>',
    userPerms: ['ManageGuild'],
    botPerms: ['SendMessages', 'ManageGuild'],
    async execute(ctx) {
      const sub = (ctx.args[0] ?? 'status').toLowerCase();
      if (sub === 'status') {
        return ctx.reply(panel({ title: 'Notifications par défaut', fields: [{ name: 'Niveau', value: ctx.guild.defaultMessageNotifications === 1 ? 'Mentions uniquement' : 'Tous les messages' }], footer: 'Administration VORTEX' }));
      }
      let value;
      if (['tous', 'all', 'messages'].includes(sub)) value = 0;
      else if (['mentions', 'mention'].includes(sub)) value = 1;
      else return ctx.fail('Utilisation incorrecte', 'Utilise `+defaultnotifications tous`, `mentions` ou `status`.');
      const ok = await (ctx.guild.setDefaultMessageNotifications ? ctx.guild.setDefaultMessageNotifications(value) : ctx.guild.edit({ defaultMessageNotifications: value }))?.then(() => true).catch(() => false);
      if (!ok) return ctx.fail('Modification impossible', 'Je ne peux pas modifier les notifications par défaut.');
      return ctx.ok('Notifications modifiées', value === 0 ? 'Les membres reçoivent tous les messages par défaut.' : 'Les membres ne reçoivent que les mentions par défaut.');
    },
  },
  {
    name: 'mfa',
    category: 'administration',
    description: 'Exiger l’authentification à deux facteurs pour la modération',
    usage: '+mfa <on|off|status>',
    userPerms: ['ManageGuild'],
    botPerms: ['SendMessages', 'ManageGuild'],
    async execute(ctx) {
      const sub = (ctx.args[0] ?? 'status').toLowerCase();
      if (sub === 'status') {
        return ctx.reply(panel({ title: 'Double authentification', fields: [{ name: 'Statut', value: (ctx.guild.mfaLevel ?? 0) === 1 ? 'Exigée pour les actions de modération' : 'Non exigée' }], footer: 'Administration VORTEX' }));
      }
      const parsed = kit.booleanArg(sub);
      if (parsed === null) return ctx.fail('Utilisation incorrecte', 'Utilise `+mfa on`, `off` ou `status`.');
      const level = parsed ? 1 : 0;
      const ok = await (ctx.guild.setMFALevel ? ctx.guild.setMFALevel(level) : ctx.guild.edit({ mfaLevel: level }))?.then(() => true).catch(() => false);
      if (!ok) return ctx.fail('Modification impossible', 'Je ne peux pas modifier le niveau de double authentification.');
      return ctx.ok('Double authentification modifiée', parsed ? 'Les actions de modération exigent maintenant la 2FA.' : 'La 2FA n’est plus exigée pour la modération.');
    },
  },
  {
    name: 'serverdescription',
    category: 'administration',
    description: 'Définir la description publique du serveur',
    usage: '+serverdescription <texte|off>',
    userPerms: ['ManageGuild'],
    botPerms: ['SendMessages', 'ManageGuild'],
    async execute(ctx) {
      const raw = ctx.args.join(' ').trim();
      if (!raw || raw.toLowerCase() === 'status') {
        return ctx.reply(panel({ title: 'Description du serveur', body: ctx.guild.description || 'Aucune description définie.', footer: 'Administration VORTEX' }));
      }
      const description = ['off', 'aucun', 'retirer'].includes(raw.toLowerCase()) ? null : cut(raw, 300);
      const ok = await ctx.guild.edit?.({ description })?.then(() => true).catch(() => false);
      if (!ok) return ctx.fail('Modification impossible', 'Je ne peux pas modifier la description du serveur.');
      return ctx.ok('Description modifiée', description ? 'La description du serveur a été mise à jour.' : 'La description du serveur a été retirée.');
    },
  },
  {
    name: 'serverchannels',
    category: 'administration',
    description: 'Compter les salons du serveur par type',
    usage: '+serverchannels',
    async execute(ctx) {
      const counts = {};
      for (const channel of ctx.guild.channels.cache.values()) {
        const name = Object.keys(ChannelType).find((key) => ChannelType[key] === channel.type) ?? `type ${channel.type}`;
        counts[name] = (counts[name] ?? 0) + 1;
      }
      const fields = Object.entries(counts).map(([name, count]) => ({ name, value: `${count}` }));
      if (!fields.length) return ctx.info('Aucun salon', 'Le cache ne contient aucun salon.');
      return ctx.reply(panel({ title: 'Salons par type', fields, footer: 'Administration VORTEX' }));
    },
  },
  {
    name: 'serverroles',
    category: 'administration',
    description: 'Résumer les rôles du serveur',
    usage: '+serverroles',
    async execute(ctx) {
      const roles = [...ctx.guild.roles.cache.values()];
      const managed = roles.filter((role) => role.managed).length;
      const top = roles.slice().sort((a, b) => (b.position ?? 0) - (a.position ?? 0)).slice(0, 12);
      const lines = top.map((role) => `- <@&${role.id}> · position ${role.position}`).join('\n');
      return ctx.reply(panel({
        title: 'Résumé des rôles',
        body: lines || 'Aucun rôle.',
        fields: [
          { name: 'Total', value: `${roles.length}` },
          { name: 'Rôles gérés', value: `${managed}` },
          { name: 'Rôles affichés', value: `${roles.filter((role) => role.hoist).length}` },
        ],
        footer: 'Administration VORTEX',
      }));
    },
  },
  {
    name: 'memberstats',
    category: 'administration',
    description: 'Afficher les statistiques des membres du serveur',
    usage: '+memberstats',
    async execute(ctx) {
      if (typeof ctx.guild.members.fetch === 'function') await ctx.guild.members.fetch().catch(() => null);
      const members = [...ctx.guild.members.cache.values()];
      const bots = members.filter((member) => member.user?.bot).length;
      const boosts = members.filter((member) => member.premiumSince).length;
      return ctx.reply(panel({
        title: 'Statistiques des membres',
        fields: [
          { name: 'Total', value: `${ctx.guild.memberCount ?? members.length}` },
          { name: 'Humains', value: `${members.length - bots}` },
          { name: 'Bots', value: `${bots}` },
          { name: 'Boosters', value: `${boosts}` },
          { name: 'Niveau de boost', value: `${ctx.guild.premiumTier ?? 0}` },
        ],
        footer: 'Administration VORTEX',
      }));
    },
  },
  {
    name: 'serverboosts',
    category: 'administration',
    description: 'Lister les boosters et le niveau de boost du serveur',
    usage: '+serverboosts',
    async execute(ctx) {
      const boosters = [...ctx.guild.members.cache.values()].filter((member) => member.premiumSince);
      const lines = boosters.slice(0, 30).map((member) => `- <@${member.id}> · depuis ${formatTimestamp(member.premiumSince.getTime?.() ?? member.premiumSince)}`);
      return ctx.reply(panel({
        title: 'Boosts du serveur',
        body: lines.join('\n') || 'Aucun booster en cache.',
        fields: [
          { name: 'Boosts', value: `${ctx.guild.premiumSubscriptionCount ?? boosters.length}` },
          { name: 'Niveau', value: `${ctx.guild.premiumTier ?? 0}` },
        ],
        footer: 'Administration VORTEX',
      }));
    },
  },
  {
    name: 'integrationslist',
    category: 'administration',
    description: 'Lister les intégrations du serveur',
    usage: '+integrationslist',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const integrations = await ctx.guild.fetchIntegrations?.().catch(() => null);
      if (!integrations) return ctx.fail('Lecture impossible', 'Je ne peux pas récupérer les intégrations du serveur.');
      const list = [...(integrations.values?.() ?? integrations)];
      if (!list.length) return ctx.info('Aucune intégration', 'Le serveur n’a aucune intégration active.');
      const lines = list.slice(0, 25).map((entry) => `- **${cut(entry.name ?? entry.type, 50)}** · type ${entry.type ?? 'inconnu'}`);
      return ctx.reply(panel({ title: 'Intégrations du serveur', body: lines.join('\n'), fields: [{ name: 'Total', value: `${list.length}` }], footer: 'Administration VORTEX' }));
    },
  },
];

module.exports = commands;
