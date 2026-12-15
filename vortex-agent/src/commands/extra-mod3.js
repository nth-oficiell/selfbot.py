'use strict';

// Commandes de modération : dossiers, purges ciblées, fils, vocal et rôles.
const { ChannelType, PermissionFlagsBits } = require('discord.js');
const db = require('../core/database');
const cases = require('../core/cases');
const kit = require('../core/extraKit');
const { hierarchyProblem } = require('../core/guards');
const { formatDuration } = require('../core/duration');

const { panel, requireMember, requireRole, state, cut, confirmed, resolveChannel } = kit;

function botHierarchyProblem(ctx, role) {
  const me = ctx.guild?.members?.me;
  if (!me || !role) return null;
  if (role.managed) return 'Ce rôle est géré par un service externe.';
  if (role.position >= (me.roles?.highest?.position ?? 0)) return 'Mon rôle est trop haut dans la hiérarchie pour gérer ce rôle.';
  return null;
}

async function fetchRecent(ctx, channel = ctx.channel, limit = 100) {
  if (typeof channel?.messages?.fetch !== 'function') return null;
  return channel.messages.fetch({ limit }).catch(() => null);
}

async function deleteSelected(ctx, channel, messages, label) {
  const list = [...messages];
  if (!list.length) return ctx.info('Rien à supprimer', `Aucun message correspondant à « ${label} » dans les 100 derniers.`);
  const ids = list.map((message) => message.id);
  try {
    const deleted = await channel.bulkDelete(ids, true);
    const count = typeof deleted === 'number' ? deleted : deleted?.size ?? ids.length;
    return ctx.ok('Purge terminée', `${count} message(s) supprimé(s) : ${label}.`, [{ name: 'Salon', value: `<#${channel.id}>` }]);
  } catch {
    let count = 0;
    for (const message of list) {
      const ok = await message.delete?.()?.then(() => true).catch(() => false);
      if (ok) count += 1;
    }
    if (!count) return ctx.fail('Suppression impossible', 'Discord a refusé la suppression des messages.');
    return ctx.ok('Purge terminée', `${count} message(s) supprimé(s) en mode lent : ${label}.`, [{ name: 'Salon', value: `<#${channel.id}>` }]);
  }
}

function messageAuthorIsTarget(ctx) {
  return (message) => message.author?.id !== ctx.author.id && !message.author?.bot;
}

function resolveThreadChannel(ctx) {
  if (ctx.channel?.isThread?.()) return { channel: ctx.channel, rest: ctx.args };
  const channel = resolveChannel(ctx.message, ctx.args[0]);
  if (!channel) return { channel: null, rest: [] };
  return { channel, rest: ctx.args.slice(1) };
}

async function fetchActiveThreads(ctx) {
  const fetched = await ctx.guild.channels?.fetchActiveThreads?.().catch(() => null);
  return fetched?.threads ?? null;
}

function editBotOverwrites(ctx, voiceChannels, patch) {
  let count = 0;
  for (const channel of voiceChannels) {
    if (typeof channel.permissionOverwrites?.edit !== 'function') continue;
    const done = channel.permissionOverwrites
      .edit(ctx.guild.roles.everyone.id, patch, { type: 'role', reason: 'Gestion vocale VORTEX' })
      .then(() => true)
      .catch(() => false);
    Promise.resolve(done).then((ok) => {
      if (ok) count += 1;
    });
  }
  return count;
}

const commands = [
  {
    name: 'banlistsearch',
    category: 'moderation',
    description: 'Rechercher dans les bannis par pseudo ou raison',
    usage: '+banlistsearch <texte>',
    userPerms: ['BanMembers'],
    async execute(ctx) {
      const query = ctx.args.join(' ').trim().toLowerCase();
      if (!query) return ctx.fail('Recherche vide', 'Donne un pseudo, un identifiant ou un mot de la raison.');
      const bans = await Promise.resolve(ctx.guild.bans?.fetch?.()).catch(() => null);
      if (!bans) return ctx.fail('Liste indisponible', 'Je ne peux pas récupérer la liste des bannis.');
      const matches = [...(bans.values?.() ?? [])].filter((entry) => {
        const tag = String(entry.user?.tag ?? '').toLowerCase();
        const username = String(entry.user?.username ?? '').toLowerCase();
        const id = String(entry.user?.id ?? '');
        const reason = String(entry.reason ?? '').toLowerCase();
        return tag.includes(query) || username.includes(query) || id.includes(query) || reason.includes(query);
      });
      if (!matches.length) return ctx.info('Aucun résultat', `Aucun banni ne correspond à « ${cut(query, 80)} ».`);
      const lines = matches.slice(0, 20).map((entry) => `- **${entry.user?.tag ?? entry.user?.id}** (\`${entry.user?.id}\`) · ${cut(entry.reason ?? 'Aucune raison', 80)}`);
      return ctx.reply(panel({ title: 'Recherche dans les bannis', body: lines.join('\n'), fields: [{ name: 'Résultats', value: `${matches.length}` }], footer: 'Modération VORTEX' }));
    },
  },
  {
    name: 'caseedit',
    category: 'moderation',
    description: 'Modifier la raison d’un dossier de sanction',
    usage: '+caseedit <numéro> <nouvelle raison>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const id = Number.parseInt(ctx.args[0], 10);
      const reason = ctx.args.slice(1).join(' ').trim();
      if (!Number.isFinite(id) || !reason) return ctx.fail('Utilisation incorrecte', 'Utilise `+caseedit 12 nouvelle raison`.');
      const entry = cases.findCase(ctx.guild.id, id);
      if (!entry) return ctx.fail('Dossier introuvable', `Aucun dossier #${id}.`);
      const previous = entry.reason;
      entry.reason = cut(reason, 500);
      entry.editedBy = ctx.author.id;
      entry.editedAt = Date.now();
      db.save();
      return ctx.ok('Dossier modifié', `La raison du dossier **#${id}** a été mise à jour.`, [
        { name: 'Ancienne raison', value: cut(previous, 200) },
        { name: 'Nouvelle raison', value: cut(entry.reason, 200) },
      ]);
    },
  },
  {
    name: 'casereopen',
    category: 'moderation',
    description: 'Réouvrir un dossier de sanction clôturé',
    usage: '+casereopen <numéro>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const id = Number.parseInt(ctx.args[0], 10);
      if (!Number.isFinite(id)) return ctx.fail('Numéro manquant', 'Utilise `+casereopen 12`.');
      const entry = cases.findCase(ctx.guild.id, id);
      if (!entry) return ctx.fail('Dossier introuvable', `Aucun dossier #${id}.`);
      if (entry.active) return ctx.info('Déjà actif', `Le dossier **#${id}** est déjà ouvert.`);
      entry.active = true;
      entry.reopenedBy = ctx.author.id;
      entry.reopenedAt = Date.now();
      db.save();
      return ctx.ok('Dossier réouvert', `Le dossier **#${id}** est de nouveau actif.`);
    },
  },
  {
    name: 'caseexport',
    category: 'moderation',
    description: 'Exporter les dossiers d’un membre en JSON',
    usage: '+caseexport [membre]',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      let userId = null;
      if (ctx.args.length) {
        const { target, error } = await requireMember(ctx);
        if (error) return error;
        userId = target.id;
      }
      const entries = cases.listCases(ctx.guild.id, { userId, limit: 100 });
      if (!entries.length) return ctx.info('Aucun dossier', userId ? 'Ce membre n’a aucun dossier.' : 'Aucun dossier enregistré.');
      const json = JSON.stringify(entries, null, 2);
      return ctx.reply(panel({ title: 'Export des dossiers', body: cut(json, 3500), fields: [{ name: 'Dossiers', value: `${entries.length}` }], footer: 'Modération VORTEX' }));
    },
  },
  {
    name: 'caseassign',
    category: 'moderation',
    description: 'Assigner un dossier à un membre du staff',
    usage: '+caseassign <numéro> <membre>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const id = Number.parseInt(ctx.args[0], 10);
      if (!Number.isFinite(id)) return ctx.fail('Numéro manquant', 'Utilise `+caseassign 12 @membre`.');
      const { target, error } = await requireMember(ctx, ctx.args.slice(1));
      if (error) return error;
      const entry = cases.findCase(ctx.guild.id, id);
      if (!entry) return ctx.fail('Dossier introuvable', `Aucun dossier #${id}.`);
      entry.assignedTo = target.id;
      entry.assignedAt = Date.now();
      db.save();
      return ctx.ok('Dossier assigné', `Le dossier **#${id}** est attribué à <@${target.id}>.`);
    },
  },
  {
    name: 'casepriority',
    category: 'moderation',
    description: 'Définir la priorité d’un dossier',
    usage: '+casepriority <numéro> <basse|normale|haute|urgente>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const id = Number.parseInt(ctx.args[0], 10);
      const level = (ctx.args[1] ?? '').toLowerCase();
      if (!Number.isFinite(id) || !['basse', 'normale', 'haute', 'urgente'].includes(level)) {
        return ctx.fail('Utilisation incorrecte', 'Utilise `+casepriority 12 haute` (basse, normale, haute ou urgente).');
      }
      const entry = cases.findCase(ctx.guild.id, id);
      if (!entry) return ctx.fail('Dossier introuvable', `Aucun dossier #${id}.`);
      entry.priority = level;
      db.save();
      return ctx.ok('Priorité modifiée', `Le dossier **#${id}** est maintenant en priorité **${level}**.`);
    },
  },
  {
    name: 'nickhistory',
    category: 'moderation',
    description: 'Voir l’historique des pseudos d’un membre',
    usage: '+nickhistory <membre>',
    userPerms: ['ManageNicknames'],
    async execute(ctx) {
      const { target, error } = await requireMember(ctx);
      if (error) return error;
      if (!ctx.cfg.nickHistory || typeof ctx.cfg.nickHistory !== 'object') ctx.cfg.nickHistory = {};
      const history = ctx.cfg.nickHistory[target.id] ?? [];
      if (!history.length) return ctx.info('Historique vide', `Aucun ancien pseudo enregistré pour <@${target.id}>.`);
      const lines = history.slice(-15).reverse().map((entry) => `- **${cut(entry.old ?? 'Aucun', 32)}** → **${cut(entry.new ?? 'Aucun', 32)}**`);
      return ctx.reply(panel({ title: 'Historique des pseudos', body: lines.join('\n'), fields: [{ name: 'Membre', value: `<@${target.id}>` }, { name: 'Entrées', value: `${history.length}` }], footer: 'Modération VORTEX' }));
    },
  },
  {
    name: 'purgebetween',
    category: 'moderation',
    description: 'Supprimer les messages entre deux identifiants dans un salon',
    usage: '+purgebetween <#salon> <id-début> <id-fin>',
    userPerms: ['ManageMessages'],
    botPerms: ['SendMessages', 'ManageMessages'],
    async execute(ctx) {
      const channel = resolveChannel(ctx.message, ctx.args[0]);
      if (!channel) return ctx.fail('Salon introuvable', 'Mentionne le salon cible : `+purgebetween #salon 123... 456...`.');
      const ids = ctx.args.slice(1).filter((arg) => /^\d{17,20}$/.test(arg)).map(BigInt).sort((a, b) => (a < b ? -1 : 1));
      if (ids.length < 2) return ctx.fail('Identifiants manquants', 'Donne deux identifiants de messages valides (début et fin).');
      const fetched = await channel.messages?.fetch?.({ after: ids[0].toString(), before: ids[1].toString(), limit: 100 }).catch(() => null);
      if (!fetched) return ctx.fail('Lecture impossible', 'Je ne peux pas lire les messages de ce salon.');
      const list = [...fetched.values()].filter((message) => message.id !== ctx.message?.id);
      return deleteSelected(ctx, channel, list, 'messages entre les deux identifiants');
    },
  },
  {
    name: 'purgeinvites',
    category: 'moderation',
    description: 'Supprimer les messages contenant une invitation Discord',
    usage: '+purgeinvites [#salon]',
    userPerms: ['ManageMessages'],
    botPerms: ['SendMessages', 'ManageMessages'],
    async execute(ctx) {
      const channel = ctx.args[0] ? resolveChannel(ctx.message, ctx.args[0]) ?? ctx.channel : ctx.channel;
      const messages = await fetchRecent(ctx, channel);
      if (!messages) return ctx.fail('Lecture impossible', 'Je ne peux pas lire ce salon.');
      const selected = [...messages.values()].filter((message) => messageAuthorIsTarget(ctx)(message) && /(?:discord\.(?:gg|com\/invite)\/)[a-z0-9-]+/i.test(String(message.content ?? '')));
      return deleteSelected(ctx, channel, selected, 'invitations Discord');
    },
  },
  {
    name: 'purgelinks',
    category: 'moderation',
    description: 'Supprimer les messages contenant des liens',
    usage: '+purgelinks [#salon]',
    userPerms: ['ManageMessages'],
    botPerms: ['SendMessages', 'ManageMessages'],
    async execute(ctx) {
      const channel = ctx.args[0] ? resolveChannel(ctx.message, ctx.args[0]) ?? ctx.channel : ctx.channel;
      const messages = await fetchRecent(ctx, channel);
      if (!messages) return ctx.fail('Lecture impossible', 'Je ne peux pas lire ce salon.');
      const selected = [...messages.values()].filter((message) => messageAuthorIsTarget(ctx)(message) && /https?:\/\//i.test(String(message.content ?? '')));
      return deleteSelected(ctx, channel, selected, 'liens');
    },
  },
  {
    name: 'purgeimages',
    category: 'moderation',
    description: 'Supprimer les messages contenant des images',
    usage: '+purgeimages [#salon]',
    userPerms: ['ManageMessages'],
    botPerms: ['SendMessages', 'ManageMessages'],
    async execute(ctx) {
      const channel = ctx.args[0] ? resolveChannel(ctx.message, ctx.args[0]) ?? ctx.channel : ctx.channel;
      const messages = await fetchRecent(ctx, channel);
      if (!messages) return ctx.fail('Lecture impossible', 'Je ne peux pas lire ce salon.');
      const selected = [...messages.values()].filter((message) => {
        if (!messageAuthorIsTarget(ctx)(message)) return false;
        const attachments = [...(message.attachments?.values?.() ?? [])];
        return attachments.some((file) => String(file.contentType ?? '').startsWith('image/') || /\.(png|jpe?g|gif|webp|bmp)$/i.test(String(file.name ?? file.url ?? '')));
      });
      return deleteSelected(ctx, channel, selected, 'images');
    },
  },
  {
    name: 'purgewebhooks',
    category: 'moderation',
    description: 'Supprimer les messages envoyés par des webhooks',
    usage: '+purgewebhooks [#salon]',
    userPerms: ['ManageMessages'],
    botPerms: ['SendMessages', 'ManageMessages'],
    async execute(ctx) {
      const channel = ctx.args[0] ? resolveChannel(ctx.message, ctx.args[0]) ?? ctx.channel : ctx.channel;
      const messages = await fetchRecent(ctx, channel);
      if (!messages) return ctx.fail('Lecture impossible', 'Je ne peux pas lire ce salon.');
      const selected = [...messages.values()].filter((message) => message.id !== ctx.message?.id && Boolean(message.webhookId));
      return deleteSelected(ctx, channel, selected, 'messages de webhooks');
    },
  },
  {
    name: 'purgecommands',
    category: 'moderation',
    description: 'Supprimer les messages qui ressemblent à des commandes',
    usage: '+purgecommands [#salon]',
    userPerms: ['ManageMessages'],
    botPerms: ['SendMessages', 'ManageMessages'],
    async execute(ctx) {
      const channel = ctx.args[0] ? resolveChannel(ctx.message, ctx.args[0]) ?? ctx.channel : ctx.channel;
      const messages = await fetchRecent(ctx, channel);
      if (!messages) return ctx.fail('Lecture impossible', 'Je ne peux pas lire ce salon.');
      const prefix = ctx.cfg.prefix || '+';
      const selected = [...messages.values()].filter((message) => messageAuthorIsTarget(ctx)(message) && String(message.content ?? '').startsWith(prefix));
      return deleteSelected(ctx, channel, selected, 'commandes');
    },
  },
  {
    name: 'purgepins',
    category: 'moderation',
    description: 'Dépinner et supprimer les messages épinglés d’un salon',
    usage: '+purgepins [#salon] confirmer',
    userPerms: ['ManageMessages'],
    botPerms: ['SendMessages', 'ManageMessages'],
    async execute(ctx) {
      if (!confirmed(ctx)) return ctx.warn('Confirmation requise', 'Cette action supprime tous les messages épinglés. Ajoute `confirmer` à la fin.');
      const channel = resolveChannel(ctx.message, ctx.args[0]) ?? ctx.channel;
      const pinned = await channel.messages?.fetchPinned?.().catch(() => null);
      if (!pinned) return ctx.fail('Lecture impossible', 'Je ne peux pas récupérer les messages épinglés.');
      if (!pinned.size) return ctx.info('Aucun épinglé', 'Ce salon n’a aucun message épinglé.');
      let count = 0;
      for (const message of pinned.values()) {
        const done = await message.delete?.()?.then(() => true).catch(() => false);
        if (done) count += 1;
      }
      return ctx.ok('Épinglés supprimés', `${count} message(s) épinglé(s) supprimé(s).`, [{ name: 'Salon', value: `<#${channel.id}>` }]);
    },
  },
  {
    name: 'purgeold',
    category: 'moderation',
    description: 'Supprimer les messages plus anciens qu’un nombre de jours',
    usage: '+purgeold <jours> [#salon]',
    userPerms: ['ManageMessages'],
    botPerms: ['SendMessages', 'ManageMessages'],
    async execute(ctx) {
      const days = Math.max(1, Number.parseInt(ctx.args[0], 10) || 0);
      if (!days) return ctx.fail('Durée manquante', 'Utilise `+purgeold 7` pour supprimer les messages de plus de 7 jours.');
      const channel = ctx.args[1] ? resolveChannel(ctx.message, ctx.args[1]) ?? ctx.channel : ctx.channel;
      const messages = await fetchRecent(ctx, channel);
      if (!messages) return ctx.fail('Lecture impossible', 'Je ne peux pas lire ce salon.');
      const cutoff = Date.now() - days * 86_400_000;
      const selected = [...messages.values()].filter((message) => message.id !== ctx.message?.id && (message.createdTimestamp ?? Date.now()) < cutoff);
      return deleteSelected(ctx, channel, selected, `messages de plus de ${days} jour(s)`);
    },
  },
  {
    name: 'threadlist',
    category: 'moderation',
    description: 'Lister les fils actifs du serveur',
    usage: '+threadlist',
    userPerms: ['ManageThreads'],
    async execute(ctx) {
      const threads = await fetchActiveThreads(ctx);
      if (!threads) return ctx.fail('Liste indisponible', 'Je ne peux pas récupérer les fils actifs.');
      if (!threads.size) return ctx.info('Aucun fil actif', 'Le serveur n’a aucun fil actif pour le moment.');
      const lines = [...threads.values()].slice(0, 25).map((thread) => `- **${cut(thread.name, 50)}** · <#${thread.id}>${thread.parentId ? ` · <#${thread.parentId}>` : ''}`);
      return ctx.reply(panel({ title: 'Fils actifs', body: lines.join('\n'), fields: [{ name: 'Total', value: `${threads.size}` }], footer: 'Modération VORTEX' }));
    },
  },
  {
    name: 'threadsarchive',
    category: 'moderation',
    description: 'Archiver tous les fils actifs du serveur',
    usage: '+threadsarchive',
    userPerms: ['ManageThreads'],
    botPerms: ['SendMessages', 'ManageThreads'],
    async execute(ctx) {
      const threads = await fetchActiveThreads(ctx);
      if (!threads) return ctx.fail('Liste indisponible', 'Je ne peux pas récupérer les fils actifs.');
      if (!threads.size) return ctx.info('Aucun fil actif', 'Tous les fils sont déjà archivés.');
      let count = 0;
      for (const thread of threads.values()) {
        const ok = await thread.setArchived?.(true, 'Archivage global VORTEX')?.then(() => true).catch(() => false);
        if (ok) count += 1;
      }
      return ctx.ok('Fils archivés', `${count} fil(s) actif(s) archivé(s) sur ${threads.size}.`);
    },
  },
  {
    name: 'threadsclean',
    category: 'moderation',
    description: 'Archiver les fils actifs inactifs depuis un nombre de jours',
    usage: '+threadsclean [jours]',
    userPerms: ['ManageThreads'],
    botPerms: ['SendMessages', 'ManageThreads'],
    async execute(ctx) {
      const days = Math.max(1, Number.parseInt(ctx.args[0], 10) || 14);
      const threads = await fetchActiveThreads(ctx);
      if (!threads) return ctx.fail('Liste indisponible', 'Je ne peux pas récupérer les fils actifs.');
      const cutoff = Date.now() - days * 86_400_000;
      let count = 0;
      for (const thread of threads.values()) {
        const stamp = thread.archiveTimestamp ?? thread.createdTimestamp ?? 0;
        if (!stamp || stamp < cutoff) {
          const ok = await thread.setArchived?.(true, 'Nettoyage automatique VORTEX')?.then(() => true).catch(() => false);
          if (ok) count += 1;
        }
      }
      return ctx.ok('Nettoyage terminé', `${count} fil(s) archivé(s) (inactifs depuis plus de ${days} jour(s)).`);
    },
  },
  {
    name: 'threadadd',
    category: 'moderation',
    description: 'Ajouter un membre à un fil',
    usage: '+threadadd <#fil> <membre>',
    userPerms: ['ManageThreads'],
    botPerms: ['SendMessages', 'ManageThreads'],
    async execute(ctx) {
      const { channel, rest } = resolveThreadChannel(ctx);
      if (!channel?.isThread?.()) return ctx.fail('Fil introuvable', 'Utilise la commande dans un fil ou mentionne un fil.');
      const { target, error } = await requireMember(ctx, rest);
      if (error) return error;
      const ok = await channel.members?.add?.(target.id)?.then(() => true).catch(() => false);
      if (!ok) return ctx.fail('Ajout impossible', 'Je ne peux pas ajouter ce membre à ce fil.');
      return ctx.ok('Membre ajouté', `<@${target.id}> participe maintenant au fil **${cut(channel.name, 60)}**.`);
    },
  },
  {
    name: 'threadremove',
    category: 'moderation',
    description: 'Retirer un membre d’un fil',
    usage: '+threadremove <#fil> <membre>',
    userPerms: ['ManageThreads'],
    botPerms: ['SendMessages', 'ManageThreads'],
    async execute(ctx) {
      const { channel, rest } = resolveThreadChannel(ctx);
      if (!channel?.isThread?.()) return ctx.fail('Fil introuvable', 'Utilise la commande dans un fil ou mentionne un fil.');
      const { target, error } = await requireMember(ctx, rest);
      if (error) return error;
      const ok = await channel.members?.remove?.(target.id)?.then(() => true).catch(() => false);
      if (!ok) return ctx.fail('Retrait impossible', 'Je ne peux pas retirer ce membre de ce fil.');
      return ctx.ok('Membre retiré', `<@${target.id}> ne fait plus partie du fil **${cut(channel.name, 60)}**.`);
    },
  },
  {
    name: 'threadmembers',
    category: 'moderation',
    description: 'Lister les membres d’un fil',
    usage: '+threadmembers [#fil]',
    userPerms: ['ManageThreads'],
    async execute(ctx) {
      const { channel } = resolveThreadChannel(ctx);
      if (!channel?.isThread?.()) return ctx.fail('Fil introuvable', 'Utilise la commande dans un fil ou mentionne un fil.');
      const fetched = await channel.members?.fetch?.().catch(() => null);
      const list = [...(fetched?.values?.() ?? channel.members?.cache?.values?.() ?? [])];
      if (!list.length) return ctx.info('Aucun membre', 'Ce fil ne contient aucun membre listé.');
      const lines = list.slice(0, 30).map((member) => `- <@${member.id ?? member}>${member.user?.tag ? ` (${member.user.tag})` : ''}`);
      return ctx.reply(panel({ title: 'Membres du fil', body: lines.join('\n'), fields: [{ name: 'Total', value: `${list.length}` }], footer: 'Modération VORTEX' }));
    },
  },
  {
    name: 'voiceblock',
    category: 'moderation',
    description: 'Bloquer un membre des salons vocaux',
    usage: '+voiceblock <membre>',
    userPerms: ['ManageChannels'],
    botPerms: ['SendMessages', 'ManageChannels'],
    async execute(ctx) {
      const { target, error } = await requireMember(ctx);
      if (error) return error;
      if (target.id === ctx.author.id) return ctx.fail('Action impossible', 'Tu ne peux pas te bloquer toi-même.');
      const channels = [...ctx.guild.channels.cache.values()].filter((channel) => channel.type === ChannelType.GuildVoice);
      let count = 0;
      for (const channel of channels) {
        const ok = await channel.permissionOverwrites?.edit?.(target.id, { Connect: false }, { type: 'member', reason: 'Blocage vocal VORTEX' })?.then(() => true).catch(() => false);
        if (ok) count += 1;
      }
      await target.voice?.disconnect?.('Blocage vocal VORTEX').catch(() => null);
      if (!Array.isArray(ctx.cfg.voiceBlocked)) ctx.cfg.voiceBlocked = [];
      if (!ctx.cfg.voiceBlocked.includes(target.id)) ctx.cfg.voiceBlocked.push(target.id);
      db.save();
      return ctx.ok('Membre bloqué du vocal', `<@${target.id}> ne peut plus se connecter aux salons vocaux (${count} salon(s) modifié(s)).`);
    },
  },
  {
    name: 'voiceunblock',
    category: 'moderation',
    description: 'Débloquer un membre des salons vocaux',
    usage: '+voiceunblock <membre>',
    userPerms: ['ManageChannels'],
    botPerms: ['SendMessages', 'ManageChannels'],
    async execute(ctx) {
      const { target, error } = await requireMember(ctx);
      if (error) return error;
      const channels = [...ctx.guild.channels.cache.values()].filter((channel) => channel.type === ChannelType.GuildVoice);
      let count = 0;
      for (const channel of channels) {
        const overwrite = channel.permissionOverwrites?.cache?.get?.(target.id);
        if (!overwrite) continue;
        const ok = await channel.permissionOverwrites?.edit?.(target.id, { Connect: null }, { type: 'member', reason: 'Déblocage vocal VORTEX' })?.then(() => true).catch(() => false);
        if (ok) count += 1;
      }
      if (Array.isArray(ctx.cfg.voiceBlocked)) {
        ctx.cfg.voiceBlocked = ctx.cfg.voiceBlocked.filter((id) => id !== target.id);
      }
      db.save();
      return ctx.ok('Membre débloqué', `<@${target.id}> peut de nouveau se connecter au vocal (${count} salon(s) modifié(s)).`);
    },
  },
  {
    name: 'deafall',
    category: 'moderation',
    description: 'Rendre sourds tous les membres en vocal',
    usage: '+deafall',
    userPerms: ['DeafenMembers'],
    botPerms: ['SendMessages', 'DeafenMembers'],
    async execute(ctx) {
      let count = 0;
      for (const channel of ctx.guild.channels.cache.values()) {
        if (channel.type !== ChannelType.GuildVoice) continue;
        for (const member of channel.members?.values?.() ?? []) {
          if (member.user?.bot || member.voice?.deaf) continue;
          const ok = await member.voice?.setDeaf?.(true, 'Sourdine globale VORTEX')?.then(() => true).catch(() => false);
          if (ok) count += 1;
        }
      }
      return ctx.ok('Sourdine globale', `${count} membre(s) rendu(s) sourd(s) dans les salons vocaux.`);
    },
  },
  {
    name: 'undeafall',
    category: 'moderation',
    description: 'Rendre l’ouïe à tous les membres en vocal',
    usage: '+undeafall',
    userPerms: ['DeafenMembers'],
    botPerms: ['SendMessages', 'DeafenMembers'],
    async execute(ctx) {
      let count = 0;
      for (const channel of ctx.guild.channels.cache.values()) {
        if (channel.type !== ChannelType.GuildVoice) continue;
        for (const member of channel.members?.values?.() ?? []) {
          if (member.user?.bot || !member.voice?.deaf) continue;
          const ok = await member.voice?.setDeaf?.(false, 'Réactivation globale VORTEX')?.then(() => true).catch(() => false);
          if (ok) count += 1;
        }
      }
      return ctx.ok('Sourdine levée', `${count} membre(s) ne sont plus sourds dans les salons vocaux.`);
    },
  },
  {
    name: 'muteallvc',
    category: 'moderation',
    description: 'Rendre muets tous les membres en vocal',
    usage: '+muteallvc',
    userPerms: ['MuteMembers'],
    botPerms: ['SendMessages', 'MuteMembers'],
    async execute(ctx) {
      let count = 0;
      for (const channel of ctx.guild.channels.cache.values()) {
        if (channel.type !== ChannelType.GuildVoice) continue;
        for (const member of channel.members?.values?.() ?? []) {
          if (member.user?.bot || member.voice?.mute) continue;
          const ok = await member.voice?.setMute?.(true, 'Mute global VORTEX')?.then(() => true).catch(() => false);
          if (ok) count += 1;
        }
      }
      return ctx.ok('Mute global', `${count} membre(s) rendu(s) muet(s) dans les salons vocaux.`);
    },
  },
  {
    name: 'unmuteallvc',
    category: 'moderation',
    description: 'Rendre la parole à tous les membres en vocal',
    usage: '+unmuteallvc',
    userPerms: ['MuteMembers'],
    botPerms: ['SendMessages', 'MuteMembers'],
    async execute(ctx) {
      let count = 0;
      for (const channel of ctx.guild.channels.cache.values()) {
        if (channel.type !== ChannelType.GuildVoice) continue;
        for (const member of channel.members?.values?.() ?? []) {
          if (member.user?.bot || !member.voice?.mute) continue;
          const ok = await member.voice?.setMute?.(false, 'Démute global VORTEX')?.then(() => true).catch(() => false);
          if (ok) count += 1;
        }
      }
      return ctx.ok('Mute levé', `${count} membre(s) peuvent de nouveau parler dans les salons vocaux.`);
    },
  },
  {
    name: 'lockallvc',
    category: 'moderation',
    description: 'Verrouiller tous les salons vocaux',
    usage: '+lockallvc',
    userPerms: ['ManageChannels'],
    botPerms: ['SendMessages', 'ManageChannels'],
    async execute(ctx) {
      const channels = [...ctx.guild.channels.cache.values()].filter((channel) => channel.type === ChannelType.GuildVoice);
      let count = 0;
      for (const channel of channels) {
        const ok = await channel.permissionOverwrites?.edit?.(ctx.guild.roles.everyone.id, { Connect: false }, { type: 'role', reason: 'Verrouillage vocal VORTEX' })?.then(() => true).catch(() => false);
        if (ok) count += 1;
      }
      return ctx.ok('Vocaux verrouillés', `${count} salon(s) vocal(aux) verrouillé(s) pour @everyone.`);
    },
  },
  {
    name: 'unlockallvc',
    category: 'moderation',
    description: 'Déverrouiller tous les salons vocaux',
    usage: '+unlockallvc',
    userPerms: ['ManageChannels'],
    botPerms: ['SendMessages', 'ManageChannels'],
    async execute(ctx) {
      const channels = [...ctx.guild.channels.cache.values()].filter((channel) => channel.type === ChannelType.GuildVoice);
      let count = 0;
      for (const channel of channels) {
        const ok = await channel.permissionOverwrites?.edit?.(ctx.guild.roles.everyone.id, { Connect: null }, { type: 'role', reason: 'Déverrouillage vocal VORTEX' })?.then(() => true).catch(() => false);
        if (ok) count += 1;
      }
      return ctx.ok('Vocaux déverrouillés', `${count} salon(s) vocal(aux) rouvert(s) pour @everyone.`);
    },
  },
  {
    name: 'hideallvc',
    category: 'moderation',
    description: 'Masquer tous les salons vocaux',
    usage: '+hideallvc',
    userPerms: ['ManageChannels'],
    botPerms: ['SendMessages', 'ManageChannels'],
    async execute(ctx) {
      const channels = [...ctx.guild.channels.cache.values()].filter((channel) => channel.type === ChannelType.GuildVoice);
      let count = 0;
      for (const channel of channels) {
        const ok = await channel.permissionOverwrites?.edit?.(ctx.guild.roles.everyone.id, { ViewChannel: false }, { type: 'role', reason: 'Masquage vocal VORTEX' })?.then(() => true).catch(() => false);
        if (ok) count += 1;
      }
      return ctx.ok('Vocaux masqués', `${count} salon(s) vocal(aux) masqué(s) pour @everyone.`);
    },
  },
  {
    name: 'showallvc',
    category: 'moderation',
    description: 'Rendre visibles tous les salons vocaux',
    usage: '+showallvc',
    userPerms: ['ManageChannels'],
    botPerms: ['SendMessages', 'ManageChannels'],
    async execute(ctx) {
      const channels = [...ctx.guild.channels.cache.values()].filter((channel) => channel.type === ChannelType.GuildVoice);
      let count = 0;
      for (const channel of channels) {
        const ok = await channel.permissionOverwrites?.edit?.(ctx.guild.roles.everyone.id, { ViewChannel: null }, { type: 'role', reason: 'Affichage vocal VORTEX' })?.then(() => true).catch(() => false);
        if (ok) count += 1;
      }
      return ctx.ok('Vocaux visibles', `${count} salon(s) vocal(aux) de nouveau visible(s) pour @everyone.`);
    },
  },
  {
    name: 'rolecount',
    category: 'moderation',
    description: 'Compter les membres qui possèdent un rôle',
    usage: '+rolecount <rôle>',
    async execute(ctx) {
      const { role, error } = requireRole(ctx);
      if (error) return error;
      const members = role.members ?? ctx.guild.members.cache.filter((member) => member.roles.cache.has(role.id));
      const total = members.size ?? 0;
      const humans = [...members.values()].filter((member) => !member.user?.bot).length;
      return ctx.reply(panel({ title: 'Effectif d’un rôle', fields: [{ name: 'Rôle', value: `<@&${role.id}>` }, { name: 'Membres', value: `${total}` }, { name: 'Humains', value: `${humans}` }, { name: 'Bots', value: `${total - humans}` }], footer: 'Modération VORTEX' }));
    },
  },
  {
    name: 'rolemembers',
    category: 'moderation',
    description: 'Lister les membres qui possèdent un rôle',
    usage: '+rolemembers <rôle>',
    userPerms: ['ManageRoles'],
    async execute(ctx) {
      const { role, error } = requireRole(ctx);
      if (error) return error;
      const members = role.members ?? ctx.guild.members.cache.filter((member) => member.roles.cache.has(role.id));
      const list = [...members.values()];
      if (!list.length) return ctx.info('Rôle vide', `Aucun membre ne possède <@&${role.id}>.`);
      const lines = list.slice(0, 30).map((member) => `- <@${member.id}>${member.nickname ? ` (${cut(member.nickname, 32)})` : ''}`);
      return ctx.reply(panel({ title: 'Membres du rôle', body: lines.join('\n'), fields: [{ name: 'Rôle', value: `<@&${role.id}>` }, { name: 'Total', value: `${list.length}` }], footer: 'Modération VORTEX' }));
    },
  },
  {
    name: 'roleall',
    category: 'moderation',
    description: 'Ajouter un rôle à tous les membres du serveur',
    usage: '+roleall <rôle>',
    userPerms: ['ManageRoles'],
    botPerms: ['SendMessages', 'ManageRoles'],
    async execute(ctx) {
      const { role, error } = requireRole(ctx);
      if (error) return error;
      const problem = botHierarchyProblem(ctx, role);
      if (problem) return ctx.fail('Action impossible', problem);
      const members = await ctx.guild.members.fetch().catch(() => ctx.guild.members.cache);
      let count = 0;
      for (const member of members.values()) {
        if (member.user?.bot || member.roles.cache.has(role.id)) continue;
        const ok = await member.roles.add(role, 'Ajout massif de rôle VORTEX')?.then(() => true).catch(() => false);
        if (ok) count += 1;
      }
      return ctx.ok('Rôle ajouté à tous', `<@&${role.id}> ajouté à ${count} membre(s).`);
    },
  },
  {
    name: 'roleremoveall',
    category: 'moderation',
    description: 'Retirer un rôle à tous les membres du serveur',
    usage: '+roleremoveall <rôle>',
    userPerms: ['ManageRoles'],
    botPerms: ['SendMessages', 'ManageRoles'],
    async execute(ctx) {
      const { role, error } = requireRole(ctx);
      if (error) return error;
      const problem = botHierarchyProblem(ctx, role);
      if (problem) return ctx.fail('Action impossible', problem);
      const members = await ctx.guild.members.fetch().catch(() => ctx.guild.members.cache);
      let count = 0;
      for (const member of members.values()) {
        if (!member.roles.cache.has(role.id)) continue;
        const ok = await member.roles.remove(role, 'Retrait massif de rôle VORTEX')?.then(() => true).catch(() => false);
        if (ok) count += 1;
      }
      return ctx.ok('Rôle retiré à tous', `<@&${role.id}> retiré à ${count} membre(s).`);
    },
  },
  {
    name: 'modroles',
    category: 'moderation',
    description: 'Lister les rôles disposant de permissions de modération',
    usage: '+modroles',
    async execute(ctx) {
      const flags = [
        PermissionFlagsBits.Administrator,
        PermissionFlagsBits.BanMembers,
        PermissionFlagsBits.KickMembers,
        PermissionFlagsBits.ManageMessages,
        PermissionFlagsBits.ModerateMembers,
        PermissionFlagsBits.ManageChannels,
        PermissionFlagsBits.ManageRoles,
      ];
      const roles = [...ctx.guild.roles.cache.values()].filter((role) => role.id !== ctx.guild.roles.everyone.id && !role.managed && flags.some((flag) => role.permissions?.has?.(flag)));
      if (!roles.length) return ctx.info('Aucun rôle de modération', 'Aucun rôle ne possède de permission de modération.');
      const lines = roles.slice(0, 30).map((role) => `- <@&${role.id}> · ${role.members?.size ?? 0} membre(s) · position ${role.position}`);
      return ctx.reply(panel({ title: 'Rôles de modération', body: lines.join('\n'), fields: [{ name: 'Total', value: `${roles.length}` }], footer: 'Modération VORTEX' }));
    },
  },
];

module.exports = commands;
