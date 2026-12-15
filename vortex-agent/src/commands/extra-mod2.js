'use strict';

// Commandes de modération : notes, historique, purges ciblées, fils, vocal et rôles.
const db = require('../core/database');
const cases = require('../core/cases');
const { COLORS } = require('../core/constants');
const { cut, resolveChannel, resolveRole } = require('../core/helpers');
const { formatDuration, formatTimestamp, parseDuration } = require('../core/duration');
const { hierarchyProblem } = require('../core/guards');
const kit = require('../core/extraKit');

const { panel, requireMember, requireRole, booleanArg, state } = kit;

function meMember(ctx) {
  return ctx.guild?.members?.me ?? null;
}

function botHierarchyProblem(ctx, role) {
  const me = meMember(ctx);
  if (!me || !role) return null;
  if (role.managed) return 'Ce rôle est géré par un service externe.';
  if (role.position >= (me.roles?.highest?.position ?? 0)) return 'Mon rôle est trop bas pour gérer ce rôle.';
  return null;
}

async function fetchMessages(ctx, limit = 100) {
  if (typeof ctx.channel?.messages?.fetch !== 'function') return null;
  return ctx.channel.messages.fetch({ limit }).catch(() => null);
}

async function deleteMessages(ctx, messages, label) {
  if (!messages.length) return ctx.info('Rien à supprimer', 'Aucun message ne correspond dans les 100 derniers.');
  try {
    const deleted = await ctx.channel.bulkDelete(messages.map((message) => message.id), true);
    const count = typeof deleted === 'number' ? deleted : deleted?.size ?? messages.length;
    return ctx.ok('Messages supprimés', `${count} message(s) supprimé(s) (${label}).`, [
      { name: 'Salon', value: `<#${ctx.channel.id}>` },
    ]);
  } catch (error) {
    return ctx.fail('Suppression impossible', `Discord a refusé l’action.\n\`\`\`${String(error.message ?? error).slice(0, 250)}\`\`\``);
  }
}

async function purge(targetCtx, predicate, label) {
  const messages = await fetchMessages(targetCtx);
  if (!messages) return targetCtx.fail('Lecture impossible', 'Je ne peux pas lire les messages de ce salon.');
  const now = Date.now();
  const selected = [...messages.values()].filter(
    (message) => message.id !== targetCtx.message?.id && now - (message.createdTimestamp ?? now) < 14 * 24 * 60 * 60 * 1000 && predicate(message),
  );
  return deleteMessages(targetCtx, selected, label);
}

function notesList(config) {
  if (!Array.isArray(config.notes)) config.notes = [];
  return config.notes;
}

function threadOf(ctx) {
  if (!ctx.channel?.isThread?.()) return null;
  return ctx.channel;
}

module.exports = [
  {
    name: 'slowmodeall',
    category: 'moderation',
    description: 'Appliquer le mode lent à tous les salons textuels d’une catégorie',
    usage: '+slowmodeall <durée|off> [tout]',
    userPerms: ['ManageChannels'],
    botPerms: ['ManageChannels'],
    async execute(ctx) {
      const input = (ctx.args[0] ?? '').toLowerCase();
      const off = ['off', '0', 'non', 'aucun'].includes(input);
      let seconds = 0;
      if (!off) {
        const ms = parseDuration(input);
        seconds = ms ? Math.round(ms / 1000) : Number.parseInt(input, 10);
        if (!Number.isFinite(seconds) || seconds <= 0 || seconds > 21600) {
          return ctx.fail('Durée invalide', 'Utilise une durée entre `5s` et `6h` (`10s`, `1m`, `2h`), ou `off`.');
        }
      }
      const everyChannel = (ctx.args[1] ?? '').toLowerCase() === 'tout';
      const categoryId = ctx.channel?.parentId ?? null;
      const channels = [...ctx.guild.channels.cache.values()].filter((channel) => {
        if (typeof channel.setRateLimitPerUser !== 'function') return false;
        if (everyChannel) return true;
        if (categoryId) return channel.parentId === categoryId;
        return channel.id === ctx.channel.id;
      });
      if (!channels.length) return ctx.fail('Aucun salon', 'Aucun salon textuel à modifier.');
      let updated = 0;
      for (const channel of channels) {
        if (await channel.setRateLimitPerUser(seconds, `Mode lent global par ${ctx.author.tag}`).then(() => true).catch(() => false)) updated += 1;
      }
      return ctx.ok('Mode lent appliqué', `${updated}/${channels.length} salon(s) ${seconds ? `réglé(s) sur ${formatDuration(seconds * 1000)}` : 'libéré(s) du mode lent'}.`, [
        { name: 'Portée', value: everyChannel ? 'Tous les salons textuels' : categoryId ? `Catégorie <#${categoryId}>` : `<#${ctx.channel.id}>` },
      ]);
    },
  },
  {
    name: 'caseclose',
    category: 'moderation',
    description: 'Clôturer un cas de modération',
    usage: '+caseclose <numéro>',
    userPerms: ['ManageMessages'],
    async execute(ctx) {
      const id = Number.parseInt(ctx.args[0], 10);
      if (!Number.isFinite(id)) return ctx.fail('Numéro invalide', 'Utilise `+caseclose <numéro>`.');
      const entry = cases.findCase(ctx.guild.id, id);
      if (!entry) return ctx.fail('Cas introuvable', `Aucun cas de modération avec le numéro ${id}.`);
      if (entry.active === false) return ctx.info('Cas déjà clôturé', `Le cas #${id} est déjà fermé.`);
      entry.active = false;
      entry.closedBy = ctx.author.id;
      entry.closedAt = Date.now();
      db.save();
      return ctx.ok('Cas clôturé', `Le cas #${id} est marqué comme traité.`, [
        { name: 'Type', value: cases.labelFor(entry.type) },
        { name: 'Membre', value: entry.userId ? `<@${entry.userId}>` : 'Inconnu' },
        { name: 'Clôturé par', value: `<@${ctx.author.id}>` },
      ]);
    },
  },
  {
    name: 'memberroles',
    category: 'moderation',
    description: 'Lister les rôles d’un membre',
    usage: '+memberroles <membre>',
    userPerms: ['ManageMessages'],
    async execute(ctx) {
      const { member, error } = await requireMember(ctx);
      if (error) return error;
      const roles = [...member.roles.cache.values()]
        .filter((role) => role.id !== ctx.guild.roles.everyone.id)
        .sort((a, b) => b.position - a.position);
      return ctx.reply(panel({
        title: `Rôles de ${member.user?.tag ?? member.user?.username ?? member.id}`,
        body: roles.length ? roles.map((role) => `- <@&${role.id}>`).join('\n') : 'Aucun rôle particulier.',
        fields: [{ name: 'Total', value: `${roles.length}` }],
      }));
    },
  },
  {
    name: 'joinpos',
    category: 'moderation',
    description: 'Afficher la position d’arrivée d’un membre sur le serveur',
    usage: '+joinpos <membre>',
    async execute(ctx) {
      const { member, error } = await requireMember(ctx);
      if (error) return error;
      const members = [...ctx.guild.members.cache.values()].filter((item) => item.joinedTimestamp);
      members.sort((a, b) => a.joinedTimestamp - b.joinedTimestamp);
      const index = members.findIndex((item) => item.id === member.id);
      return ctx.reply(panel({
        title: 'Position d’arrivée',
        body: `<@${member.id}> est le membre n° **${index >= 0 ? index + 1 : '?'}** sur ${ctx.guild.memberCount ?? members.length}.`,
        fields: [
          { name: 'Arrivée', value: member.joinedTimestamp ? formatTimestamp(member.joinedTimestamp, 'R') : 'Inconnue' },
          { name: 'Compte créé', value: member.user?.createdTimestamp ? formatTimestamp(member.user.createdTimestamp, 'R') : 'Inconnu' },
        ],
      }));
    },
  },
  {
    name: 'newmembers',
    category: 'moderation',
    description: 'Lister les derniers membres arrivés sur le serveur',
    usage: '+newmembers',
    userPerms: ['ManageMessages'],
    async execute(ctx) {
      const members = [...ctx.guild.members.cache.values()]
        .filter((member) => member.joinedTimestamp && !member.user?.bot)
        .sort((a, b) => b.joinedTimestamp - a.joinedTimestamp)
        .slice(0, 10);
      if (!members.length) return ctx.info('Aucun membre', 'Le cache des membres est vide.');
      return ctx.reply(panel({
        title: 'Derniers arrivés',
        body: members.map((member, index) => `${index + 1}. <@${member.id}> ${compNote(formatTimestamp(member.joinedTimestamp, 'R'))}`).join('\n'),
      }));
    },
  },
  {
    name: 'oldestmembers',
    category: 'moderation',
    description: 'Lister les plus anciens comptes du serveur',
    usage: '+oldestmembers',
    async execute(ctx) {
      const members = [...ctx.guild.members.cache.values()]
        .filter((member) => member.user && !member.user.bot)
        .sort((a, b) => (a.user.createdTimestamp ?? 0) - (b.user.createdTimestamp ?? 0))
        .slice(0, 10);
      if (!members.length) return ctx.info('Aucun membre', 'Le cache des membres est vide.');
      return ctx.reply(panel({
        title: 'Plus anciens comptes',
        body: members.map((member, index) => `${index + 1}. <@${member.id}> ${compNote(formatTimestamp(member.user.createdTimestamp, 'R'))}`).join('\n'),
      }));
    },
  },
  {
    name: 'note',
    category: 'moderation',
    description: 'Ajouter une note interne sur un membre',
    usage: '+note <membre> <texte>',
    userPerms: ['ManageMessages'],
    async execute(ctx) {
      const { target, member, error } = await requireMember(ctx);
      if (error) return error;
      const text = (target.reason ?? '').trim();
      if (!text) return ctx.fail('Note vide', 'Écris la note après la mention.\n`+note @membre A déjà été averti pour spam`');
      const list = notesList(ctx.cfg);
      const id = (ctx.cfg.notesCounter ?? Math.max(0, ...list.map((entry) => entry.id ?? 0))) + 1;
      ctx.cfg.notesCounter = id;
      list.push({ id, userId: member.id, authorId: ctx.author.id, authorTag: ctx.author.tag ?? ctx.author.username, text: cut(text, 500), createdAt: Date.now() });
      db.save();
      return ctx.ok('Note ajoutée', null, [
        { name: 'Membre', value: `<@${member.id}>` },
        { name: 'Note', value: `#${id}` },
        { name: 'Total', value: `${list.filter((entry) => entry.userId === member.id).length} note(s)` },
      ]);
    },
  },
  {
    name: 'notes',
    category: 'moderation',
    description: 'Consulter les notes internes d’un membre',
    usage: '+notes <membre>',
    userPerms: ['ManageMessages'],
    async execute(ctx) {
      const { member, error } = await requireMember(ctx);
      if (error) return error;
      const entries = notesList(ctx.cfg).filter((entry) => entry.userId === member.id);
      if (!entries.length) return ctx.info('Aucune note', `Aucune note pour <@${member.id}>.`);
      return ctx.reply(panel({
        title: `Notes de ${member.user?.tag ?? member.id}`,
        body: entries.slice(-15).reverse().map((entry) => `**#${entry.id}** ${compNote(formatTimestamp(entry.createdAt))} par <@${entry.authorId}>\n${cut(entry.text, 200)}`).join('\n\n'),
        fields: [{ name: 'Total', value: `${entries.length}` }],
      }));
    },
  },
  {
    name: 'delnote',
    category: 'moderation',
    description: 'Supprimer une note interne par son numéro',
    usage: '+delnote <numéro>',
    userPerms: ['ManageMessages'],
    async execute(ctx) {
      const id = Number.parseInt(ctx.args[0], 10);
      if (!Number.isFinite(id)) return ctx.fail('Numéro invalide', 'Utilise `+delnote <numéro>`.');
      const list = notesList(ctx.cfg);
      const entry = list.find((item) => item.id === id);
      if (!entry) return ctx.fail('Note introuvable', `Aucune note avec le numéro ${id}.`);
      ctx.cfg.notes = list.filter((item) => item.id !== id);
      db.save();
      return ctx.ok('Note supprimée', `La note #${id} a été retirée.`, [{ name: 'Membre', value: `<@${entry.userId}>` }]);
    },
  },
  {
    name: 'clearnotes',
    category: 'moderation',
    description: 'Effacer toutes les notes d’un membre',
    usage: '+clearnotes <membre>',
    userPerms: ['ManageMessages'],
    async execute(ctx) {
      const { member, error } = await requireMember(ctx);
      if (error) return error;
      const list = notesList(ctx.cfg);
      const count = list.filter((entry) => entry.userId === member.id).length;
      if (!count) return ctx.info('Aucune note', `Rien à effacer pour <@${member.id}>.`);
      ctx.cfg.notes = list.filter((entry) => entry.userId !== member.id);
      db.save();
      return ctx.ok('Notes effacées', `${count} note(s) supprimée(s) pour <@${member.id}>.`);
    },
  },
  {
    name: 'modstats',
    category: 'moderation',
    description: 'Afficher les statistiques des sanctions du serveur',
    usage: '+modstats',
    userPerms: ['ManageMessages'],
    async execute(ctx) {
      const entries = ctx.cfg.cases?.entries ?? [];
      if (!entries.length) return ctx.info('Aucune sanction', 'Aucun cas enregistré pour le moment.');
      const byType = {};
      const byMod = {};
      for (const entry of entries) {
        byType[entry.type] = (byType[entry.type] ?? 0) + 1;
        const key = entry.moderatorTag ?? entry.moderatorId ?? 'Automatique';
        byMod[key] = (byMod[key] ?? 0) + 1;
      }
      return ctx.reply(panel({
        title: 'Statistiques de modération',
        fields: [
          { name: 'Total', value: `${entries.length}` },
          { name: 'Par type', value: Object.entries(byType).sort((a, b) => b[1] - a[1]).map(([type, count]) => `${cases.labelFor(type)} : ${count}`).join('\n') },
          { name: 'Modérateurs', value: Object.entries(byMod).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([name, count]) => `${cut(name, 40)} : ${count}`).join('\n') },
        ],
      }));
    },
  },
  {
    name: 'recentcases',
    category: 'moderation',
    description: 'Lister les derniers cas de modération',
    usage: '+recentcases',
    userPerms: ['ManageMessages'],
    async execute(ctx) {
      const entries = cases.listCases(ctx.guild.id, { limit: 15 });
      if (!entries.length) return ctx.info('Aucun cas', 'Aucune sanction enregistrée.');
      return ctx.reply(panel({
        title: 'Derniers cas',
        body: entries.map((entry) => `**#${entry.id}** ${cases.labelFor(entry.type)} ${compNote(`· <@${entry.userId ?? '0'}> · ${cut(entry.reason, 80)}`)}`).join('\n'),
      }));
    },
  },
  {
    name: 'casesearch',
    category: 'moderation',
    description: 'Rechercher dans les cas de modération',
    usage: '+casesearch <texte, membre ou type>',
    userPerms: ['ManageMessages'],
    async execute(ctx) {
      const query = String(ctx.rawArgs ?? '').trim().toLowerCase();
      if (!query) return ctx.fail('Recherche vide', 'Donne un membre, un type ou un mot de la raison.');
      const entries = (ctx.cfg.cases?.entries ?? [])
        .filter((entry) => [entry.id, entry.type, entry.userId, entry.userTag, entry.moderatorTag, entry.reason].some((value) => String(value ?? '').toLowerCase().includes(query)))
        .sort((a, b) => b.id - a.id)
        .slice(0, 15);
      if (!entries.length) return ctx.info('Aucun résultat', `Aucun cas ne correspond à **${cut(query, 80)}**.`);
      return ctx.reply(panel({
        title: 'Résultats de recherche',
        body: entries.map((entry) => `**#${entry.id}** ${cases.labelFor(entry.type)} ${compNote(`· <@${entry.userId ?? '0'}> · ${cut(entry.reason, 90)}`)}`).join('\n'),
        fields: [{ name: 'Résultats', value: `${entries.length}` }],
      }));
    },
  },
  {
    name: 'baninfo',
    category: 'moderation',
    description: 'Afficher les informations d’un bannissement',
    usage: '+baninfo <membre|id>',
    userPerms: ['BanMembers'],
    async execute(ctx) {
      const raw = ctx.message?.mentions?.users?.first?.()?.id ?? String(ctx.args[0] ?? '').replace(/[<@!>]/g, '');
      if (!/^\d{17,20}$/.test(raw)) return ctx.fail('Identifiant manquant', 'Mentionne un membre banni ou donne son identifiant.');
      const ban = await ctx.guild.bans.fetch(raw).catch(() => null);
      if (!ban) return ctx.info('Aucun bannissement', `Aucune trace de bannissement pour \`${raw}\`.`);
      return ctx.reply(panel({
        title: 'Bannissement',
        fields: [
          { name: 'Utilisateur', value: `${ban.user?.tag ?? ban.user?.username ?? raw} (<@${raw}>)` },
          { name: 'Raison', value: cut(ban.reason ?? 'Aucune raison fournie', 800) },
        ],
      }));
    },
  },
  {
    name: 'timeoutlist',
    category: 'moderation',
    description: 'Lister les membres actuellement en exclusion temporaire',
    usage: '+timeoutlist',
    userPerms: ['ModerateMembers'],
    async execute(ctx) {
      const now = Date.now();
      const members = [...ctx.guild.members.cache.values()]
        .filter((member) => (member.communicationDisabledUntilTimestamp ?? 0) > now)
        .sort((a, b) => a.communicationDisabledUntilTimestamp - b.communicationDisabledUntilTimestamp)
        .slice(0, 20);
      if (!members.length) return ctx.info('Aucune exclusion active', 'Aucun membre n’est actuellement en timeout.');
      return ctx.reply(panel({
        title: 'Exclusions temporaires',
        body: members.map((member) => `- <@${member.id}> ${compNote(`· fin ${formatTimestamp(member.communicationDisabledUntilTimestamp, 'R')}`)}`).join('\n'),
        fields: [{ name: 'Total', value: `${members.length}` }],
      }));
    },
  },
  {
    name: 'tempbanlist',
    category: 'moderation',
    description: 'Lister les bannissements temporaires programmés',
    usage: '+tempbanlist',
    userPerms: ['BanMembers'],
    async execute(ctx) {
      const entries = Array.isArray(ctx.cfg.tempbans) ? ctx.cfg.tempbans : [];
      if (!entries.length) return ctx.info('Aucun bannissement temporaire', 'La liste est vide.');
      return ctx.reply(panel({
        title: 'Bannissements temporaires',
        body: entries.map((entry) => `- <@${entry.userId}> ${compNote(`· débannissement ${formatTimestamp(entry.unbanAt, 'R')}${entry.reason ? ` · ${cut(entry.reason, 80)}` : ''}`)}`).join('\n'),
        fields: [{ name: 'Total', value: `${entries.length}` }],
      }));
    },
  },
  {
    name: 'canceltempban',
    category: 'moderation',
    description: 'Annuler un bannissement temporaire et débannir le membre',
    usage: '+canceltempban <membre|id>',
    userPerms: ['BanMembers'],
    botPerms: ['BanMembers'],
    async execute(ctx) {
      const raw = ctx.message?.mentions?.users?.first?.()?.id ?? String(ctx.args[0] ?? '').replace(/[<@!>]/g, '');
      if (!/^\d{17,20}$/.test(raw)) return ctx.fail('Membre manquant', 'Mentionne le membre ou donne son identifiant.');
      const entries = Array.isArray(ctx.cfg.tempbans) ? ctx.cfg.tempbans : [];
      if (!entries.some((entry) => entry.userId === raw)) return ctx.fail('Introuvable', `<@${raw}> n’a pas de bannissement temporaire programmé.`);
      ctx.cfg.tempbans = entries.filter((entry) => entry.userId !== raw);
      await ctx.guild.members.unban(raw, `Annulation du bannissement temporaire par ${ctx.author.tag}`).catch(() => null);
      db.save();
      return ctx.ok('Bannissement temporaire annulé', `<@${raw}> a été débanni.`);
    },
  },
  {
    name: 'purgebots',
    category: 'moderation',
    description: 'Supprimer les messages récents des bots dans le salon',
    usage: '+purgebots',
    userPerms: ['ManageMessages'],
    botPerms: ['ManageMessages'],
    async execute(ctx) {
      return purge(ctx, (message) => message.author?.bot, 'messages de bots');
    },
  },
  {
    name: 'purgeembeds',
    category: 'moderation',
    description: 'Supprimer les messages récents contenant un embed',
    usage: '+purgeembeds',
    userPerms: ['ManageMessages'],
    botPerms: ['ManageMessages'],
    async execute(ctx) {
      return purge(ctx, (message) => (message.embeds?.length ?? 0) > 0, 'messages avec embed');
    },
  },
  {
    name: 'purgefiles',
    category: 'moderation',
    description: 'Supprimer les messages récents contenant une pièce jointe',
    usage: '+purgefiles',
    userPerms: ['ManageMessages'],
    botPerms: ['ManageMessages'],
    async execute(ctx) {
      return purge(ctx, (message) => (message.attachments?.size ?? 0) > 0, 'messages avec fichier');
    },
  },
  {
    name: 'purgecontains',
    category: 'moderation',
    description: 'Supprimer les messages récents qui contiennent un texte',
    usage: '+purgecontains <texte>',
    userPerms: ['ManageMessages'],
    botPerms: ['ManageMessages'],
    async execute(ctx) {
      const needle = ctx.rawArgs?.trim().toLowerCase();
      if (!needle) return ctx.fail('Texte manquant', 'Exemple : `+purgecontains discord.gg`.');
      return purge(ctx, (message) => String(message.content ?? '').toLowerCase().includes(needle), `contenant « ${cut(needle, 40)} »`);
    },
  },
  {
    name: 'purgebefore',
    category: 'moderation',
    description: 'Supprimer les messages récents plus anciens qu’un identifiant',
    usage: '+purgebefore <id du message>',
    userPerms: ['ManageMessages'],
    botPerms: ['ManageMessages'],
    async execute(ctx) {
      const id = String(ctx.args[0] ?? '').replace(/\D/g, '');
      if (!/^\d{17,20}$/.test(id)) return ctx.fail('Identifiant invalide', 'Donne l’identifiant d’un message.');
      return purge(ctx, (message) => message.id < id, 'messages plus anciens');
    },
  },
  {
    name: 'purgeafter',
    category: 'moderation',
    description: 'Supprimer les messages récents plus nouveaux qu’un identifiant',
    usage: '+purgeafter <id du message>',
    userPerms: ['ManageMessages'],
    botPerms: ['ManageMessages'],
    async execute(ctx) {
      const id = String(ctx.args[0] ?? '').replace(/\D/g, '');
      if (!/^\d{17,20}$/.test(id)) return ctx.fail('Identifiant invalide', 'Donne l’identifiant d’un message.');
      return purge(ctx, (message) => message.id > id, 'messages plus récents');
    },
  },
  {
    name: 'slowmodeview',
    category: 'moderation',
    description: 'Afficher le mode lent actuel d’un salon',
    usage: '+slowmodeview [#salon]',
    async execute(ctx) {
      const channel = (ctx.args[0] && resolveChannel(ctx.message, ctx.args[0])) || ctx.channel;
      const seconds = channel?.rateLimitPerUser ?? 0;
      return ctx.reply(panel({
        title: 'Mode lent',
        body: seconds ? `Le mode lent est de **${formatDuration(seconds * 1000)}** dans <#${channel.id}>.` : `Le mode lent est désactivé dans <#${channel.id}>.`,
        fields: [{ name: 'Salon', value: `<#${channel.id}>` }],
      }));
    },
  },
  {
    name: 'slowmodeoff',
    category: 'moderation',
    description: 'Désactiver le mode lent d’un salon',
    usage: '+slowmodeoff [#salon]',
    userPerms: ['ManageChannels'],
    botPerms: ['ManageChannels'],
    async execute(ctx) {
      const channel = (ctx.args[0] && resolveChannel(ctx.message, ctx.args[0])) || ctx.channel;
      if (typeof channel?.setRateLimitPerUser !== 'function') return ctx.fail('Salon incompatible', 'Le mode lent existe seulement dans les salons textuels.');
      await channel.setRateLimitPerUser(0, `Mode lent désactivé par ${ctx.author.tag}`).catch(() => null);
      return ctx.ok('Mode lent désactivé', `Le délai est retiré dans <#${channel.id}>.`);
    },
  },
  {
    name: 'unpinall',
    category: 'moderation',
    description: 'Désépingler tous les messages épinglés du salon',
    usage: '+unpinall [confirmer]',
    userPerms: ['ManageMessages'],
    botPerms: ['ManageMessages'],
    async execute(ctx) {
      if ((ctx.args[0] ?? '').toLowerCase() !== 'confirmer') {
        return ctx.warn('Confirmation requise', 'Écris `+unpinall confirmer` pour désépingler tous les messages du salon.');
      }
      const pinned = await ctx.channel.messages?.fetchPinned?.().catch(() => null);
      if (!pinned) return ctx.fail('Lecture impossible', 'Je ne peux pas lire les messages épinglés.');
      if (!pinned.size) return ctx.info('Aucun message épinglé', 'Rien à désépingler.');
      let count = 0;
      for (const message of pinned.values()) {
        if (await message.unpin().then(() => true).catch(() => false)) count += 1;
      }
      return ctx.ok('Messages désépinglés', `${count} message(s) désépinglé(s).`);
    },
  },
  {
    name: 'clearreactions',
    category: 'moderation',
    description: 'Retirer toutes les réactions d’un message',
    usage: '+clearreactions [id du message]',
    userPerms: ['ManageMessages'],
    botPerms: ['ManageMessages'],
    async execute(ctx) {
      const id = ctx.args[0] ?? ctx.message?.reference?.messageId ?? null;
      if (!id) return ctx.fail('Message manquant', 'Réponds à un message ou donne son identifiant.');
      const message = await ctx.channel.messages?.fetch?.(id).catch(() => null);
      if (!message) return ctx.fail('Message introuvable', 'Impossible de trouver ce message dans ce salon.');
      await message.reactions?.removeAll?.().catch(() => null);
      return ctx.ok('Réactions retirées', 'Toutes les réactions du message ont été supprimées.');
    },
  },
  {
    name: 'threadcreate',
    category: 'moderation',
    description: 'Créer un fil public dans le salon courant',
    usage: '+threadcreate <nom>',
    userPerms: ['CreatePublicThreads'],
    botPerms: ['CreatePublicThreads'],
    async execute(ctx) {
      const name = cut(ctx.rawArgs ?? '', 90);
      if (!name || name === 'Aucun') return ctx.fail('Nom manquant', 'Exemple : `+threadcreate Aide sur mon code`.');
      if (typeof ctx.channel?.threads?.create !== 'function') return ctx.fail('Salon incompatible', 'Impossible de créer un fil ici.');
      const thread = await ctx.channel.threads.create({ name, autoArchiveDuration: 1440, reason: `Fil créé par ${ctx.author.tag}` }).catch(() => null);
      if (!thread) return ctx.fail('Création impossible', 'Discord a refusé la création du fil.');
      return ctx.ok('Fil créé', `Le fil <#${thread.id}> est ouvert.`);
    },
  },
  {
    name: 'threads',
    category: 'moderation',
    description: 'Lister les fils actifs du serveur',
    usage: '+threads',
    async execute(ctx) {
      const fetched = await ctx.guild.channels.fetchActiveThreads?.().catch(() => null);
      const collection = fetched?.threads ?? ctx.guild.channels.cache.filter((channel) => channel.isThread?.());
      const threads = [...collection.values()].slice(0, 20);
      if (!threads.length) return ctx.info('Aucun fil actif', 'Aucun fil n’est ouvert actuellement.');
      return ctx.reply(panel({
        title: 'Fils actifs',
        body: threads.map((thread) => `- <#${thread.id}> ${compNote(`· ${cut(thread.name ?? 'Sans nom', 60)}`)}`).join('\n'),
        fields: [{ name: 'Total', value: `${collection.size ?? threads.length}` }],
      }));
    },
  },
  {
    name: 'threadlock',
    category: 'moderation',
    description: 'Verrouiller le fil courant',
    usage: '+threadlock',
    userPerms: ['ManageThreads'],
    botPerms: ['ManageThreads'],
    async execute(ctx) {
      const thread = threadOf(ctx);
      if (!thread) return ctx.fail('Pas un fil', 'Cette commande marche seulement dans un fil.');
      await thread.setLocked?.(true, `Verrouillé par ${ctx.author.tag}`).catch(() => null);
      return ctx.ok('Fil verrouillé', 'Les membres ne peuvent plus écrire dans ce fil.');
    },
  },
  {
    name: 'threadunlock',
    category: 'moderation',
    description: 'Déverrouiller le fil courant',
    usage: '+threadunlock',
    userPerms: ['ManageThreads'],
    botPerms: ['ManageThreads'],
    async execute(ctx) {
      const thread = threadOf(ctx);
      if (!thread) return ctx.fail('Pas un fil', 'Cette commande marche seulement dans un fil.');
      await thread.setLocked?.(false, `Déverrouillé par ${ctx.author.tag}`).catch(() => null);
      return ctx.ok('Fil déverrouillé', 'Les membres peuvent de nouveau écrire.');
    },
  },
  {
    name: 'threadarchive',
    category: 'moderation',
    description: 'Archiver le fil courant',
    usage: '+threadarchive',
    userPerms: ['ManageThreads'],
    botPerms: ['ManageThreads'],
    async execute(ctx) {
      const thread = threadOf(ctx);
      if (!thread) return ctx.fail('Pas un fil', 'Cette commande marche seulement dans un fil.');
      await thread.setArchived?.(true, `Archivé par ${ctx.author.tag}`).catch(() => null);
      return ctx.ok('Fil archivé', 'Le fil est maintenant archivé.');
    },
  },
  {
    name: 'threadrename',
    category: 'moderation',
    description: 'Renommer le fil courant',
    usage: '+threadrename <nom>',
    userPerms: ['ManageThreads'],
    botPerms: ['ManageThreads'],
    async execute(ctx) {
      const thread = threadOf(ctx);
      if (!thread) return ctx.fail('Pas un fil', 'Cette commande marche seulement dans un fil.');
      const name = cut(ctx.rawArgs ?? '', 90);
      if (!name || name === 'Aucun') return ctx.fail('Nom manquant', 'Écris le nouveau nom du fil.');
      await thread.setName?.(name).catch(() => null);
      return ctx.ok('Fil renommé', `Nouveau nom : **${name}**.`);
    },
  },
  {
    name: 'voicemute',
    category: 'moderation',
    description: 'Rendre un membre muet dans le vocal',
    usage: '+voicemute <membre> [raison]',
    userPerms: ['MuteMembers'],
    botPerms: ['MuteMembers'],
    async execute(ctx) {
      const { member, error } = await requireMember(ctx);
      if (error) return error;
      if (!member.voice?.channel) return ctx.fail('Pas en vocal', `<@${member.id}> n’est pas connecté en vocal.`);
      try {
        await member.voice.setMute(true, ctx.rawArgs?.split(' ').slice(1).join(' ') || `Mute vocal par ${ctx.author.tag}`);
      } catch (error_) {
        return ctx.fail('Action impossible', `Discord a refusé le mute vocal.\n\`\`\`${String(error_.message ?? error_).slice(0, 200)}\`\`\``);
      }
      return ctx.ok('Membre rendu muet', `<@${member.id}> ne peut plus parler dans le vocal.`);
    },
  },
  {
    name: 'voiceunmute',
    category: 'moderation',
    description: 'Rendre la parole à un membre dans le vocal',
    usage: '+voiceunmute <membre>',
    userPerms: ['MuteMembers'],
    botPerms: ['MuteMembers'],
    async execute(ctx) {
      const { member, error } = await requireMember(ctx);
      if (error) return error;
      if (!member.voice?.channel) return ctx.fail('Pas en vocal', `<@${member.id}> n’est pas connecté en vocal.`);
      await member.voice.setMute(false, `Unmute vocal par ${ctx.author.tag}`).catch(() => null);
      return ctx.ok('Membre unmute', `<@${member.id}> peut de nouveau parler.`);
    },
  },
  {
    name: 'voicemove',
    category: 'moderation',
    description: 'Déplacer un membre dans un autre salon vocal',
    usage: '+voicemove <membre> <#salon>',
    userPerms: ['MoveMembers'],
    botPerms: ['MoveMembers'],
    async execute(ctx) {
      const { target, member, error } = await requireMember(ctx);
      if (error) return error;
      const channel = resolveChannel(ctx.message, ctx.args[target.consumed ?? 1]);
      if (!channel) return ctx.fail('Salon introuvable', 'Mentionne le salon vocal de destination.');
      if (!member.voice?.channel) return ctx.fail('Pas en vocal', `<@${member.id}> n’est pas connecté en vocal.`);
      await member.voice.setChannel(channel, `Déplacé par ${ctx.author.tag}`).catch(() => null);
      return ctx.ok('Membre déplacé', `<@${member.id}> est maintenant dans <#${channel.id}>.`);
    },
  },
  {
    name: 'vclimit',
    category: 'moderation',
    description: 'Définir la limite de places d’un salon vocal',
    usage: '+vclimit <0-99> [#salon]',
    userPerms: ['ManageChannels'],
    botPerms: ['ManageChannels'],
    async execute(ctx) {
      const limit = Number.parseInt(ctx.args[0], 10);
      if (!Number.isFinite(limit) || limit < 0 || limit > 99) return ctx.fail('Limite invalide', 'Utilise un nombre entre 0 (illimité) et 99.');
      const channel = (ctx.args[1] && resolveChannel(ctx.message, ctx.args[1])) || ctx.member?.voice?.channel;
      if (!channel) return ctx.fail('Salon introuvable', 'Connecte-toi en vocal ou mentionne un salon vocal.');
      if (typeof channel.setUserLimit !== 'function') return ctx.fail('Salon incompatible', 'Ce salon n’est pas vocal.');
      await channel.setUserLimit(limit, `Limite définie par ${ctx.author.tag}`).catch(() => null);
      return ctx.ok('Limite modifiée', limit ? `Le salon <#${channel.id}> accepte maintenant ${limit} membre(s).` : `Le salon <#${channel.id}> est de nouveau illimité.`);
    },
  },
  {
    name: 'vcinfo',
    category: 'moderation',
    description: 'Afficher les membres connectés dans un salon vocal',
    usage: '+vcinfo [#salon]',
    async execute(ctx) {
      const channel = (ctx.args[0] && resolveChannel(ctx.message, ctx.args[0])) || ctx.member?.voice?.channel;
      if (!channel) return ctx.fail('Salon introuvable', 'Connecte-toi en vocal ou mentionne un salon vocal.');
      const members = [...(channel.members?.values?.() ?? [])];
      return ctx.reply(panel({
        title: `Vocal · ${cut(channel.name ?? 'Salon', 60)}`,
        body: members.length
          ? members.map((member) => `- <@${member.id}> ${compNote(`· micro ${member.voice?.mute ? 'coupé' : 'actif'} · son ${member.voice?.deaf ? 'coupé' : 'actif'}`)}`).join('\n')
          : 'Personne n’est connecté dans ce salon.',
        fields: [
          { name: 'Connectés', value: `${members.length}${channel.userLimit ? ` / ${channel.userLimit}` : ''}` },
          { name: 'Salon', value: `<#${channel.id}>` },
        ],
      }));
    },
  },
  {
    name: 'vcmoveall',
    category: 'moderation',
    description: 'Déplacer tous les membres de ton vocal vers un autre salon',
    usage: '+vcmoveall <#salon>',
    userPerms: ['MoveMembers'],
    botPerms: ['MoveMembers'],
    async execute(ctx) {
      const source = ctx.member?.voice?.channel;
      if (!source) return ctx.fail('Pas en vocal', 'Connecte-toi d’abord dans le salon vocal de départ.');
      const destination = resolveChannel(ctx.message, ctx.args[0]);
      if (!destination) return ctx.fail('Destination introuvable', 'Mentionne le salon vocal de destination.');
      if (destination.id === source.id) return ctx.fail('Même salon', 'Choisis un salon différent.');
      let moved = 0;
      for (const member of [...source.members.values()]) {
        if (member.id === ctx.client?.user?.id) continue;
        if (await member.voice?.setChannel(destination, `Déplacement collectif par ${ctx.author.tag}`).then(() => true).catch(() => false)) moved += 1;
      }
      return ctx.ok('Membres déplacés', `${moved} membre(s) déplacé(s) vers <#${destination.id}>.`);
    },
  },
  {
    name: 'vckickall',
    category: 'moderation',
    description: 'Déconnecter tous les membres de ton salon vocal',
    usage: '+vckickall confirmer',
    userPerms: ['MoveMembers'],
    botPerms: ['MoveMembers'],
    async execute(ctx) {
      const source = ctx.member?.voice?.channel;
      if (!source) return ctx.fail('Pas en vocal', 'Connecte-toi dans le salon vocal à vider.');
      if ((ctx.args[0] ?? '').toLowerCase() !== 'confirmer') {
        return ctx.warn('Confirmation requise', `Écris \`+vckickall confirmer\` pour déconnecter tout le monde de <#${source.id}>.`);
      }
      let count = 0;
      for (const member of [...source.members.values()]) {
        if (member.id === ctx.client?.user?.id) continue;
        if (await member.voice?.disconnect(`Déconnexion collective par ${ctx.author.tag}`).then(() => true).catch(() => false)) count += 1;
      }
      return ctx.ok('Vocal vidé', `${count} membre(s) déconnecté(s) de <#${source.id}>.`);
    },
  },
  {
    name: 'roleadd',
    category: 'moderation',
    description: 'Ajouter un rôle à un membre',
    usage: '+roleadd <membre> <rôle>',
    userPerms: ['ManageRoles'],
    botPerms: ['ManageRoles'],
    async execute(ctx) {
      const { target, member, error } = await requireMember(ctx);
      if (error) return error;
      const resolved = requireRole(ctx, ctx.args.slice(target.consumed));
      if (resolved.error) return resolved.error;
      const problem = hierarchyProblem(ctx.member ?? ctx.author, member, ctx.guild);
      if (problem) return ctx.fail('Action refusée', problem);
      const roleProblem = botHierarchyProblem(ctx, resolved.role);
      if (roleProblem) return ctx.fail('Rôle trop haut', roleProblem);
      if (member.roles.cache.has(resolved.role.id)) return ctx.info('Rôle déjà présent', `<@${member.id}> a déjà <@&${resolved.role.id}>.`);
      await member.roles.add(resolved.role, `Rôle ajouté par ${ctx.author.tag}`).catch(() => null);
      return ctx.ok('Rôle ajouté', `<@&${resolved.role.id}> a été attribué à <@${member.id}>.`);
    },
  },
  {
    name: 'roleremove',
    category: 'moderation',
    description: 'Retirer un rôle à un membre',
    usage: '+roleremove <membre> <rôle>',
    userPerms: ['ManageRoles'],
    botPerms: ['ManageRoles'],
    async execute(ctx) {
      const { target, member, error } = await requireMember(ctx);
      if (error) return error;
      const resolved = requireRole(ctx, ctx.args.slice(target.consumed));
      if (resolved.error) return resolved.error;
      const problem = hierarchyProblem(ctx.member ?? ctx.author, member, ctx.guild);
      if (problem) return ctx.fail('Action refusée', problem);
      const roleProblem = botHierarchyProblem(ctx, resolved.role);
      if (roleProblem) return ctx.fail('Rôle trop haut', roleProblem);
      if (!member.roles.cache.has(resolved.role.id)) return ctx.info('Rôle absent', `<@${member.id}> n’a pas <@&${resolved.role.id}>.`);
      await member.roles.remove(resolved.role, `Rôle retiré par ${ctx.author.tag}`).catch(() => null);
      return ctx.ok('Rôle retiré', `<@&${resolved.role.id}> a été retiré à <@${member.id}>.`);
    },
  },
  {
    name: 'rolehoist',
    category: 'moderation',
    description: 'Afficher ou masquer un rôle séparément dans la liste des membres',
    usage: '+rolehoist <rôle> <on|off>',
    userPerms: ['ManageRoles'],
    botPerms: ['ManageRoles'],
    async execute(ctx) {
      const resolved = requireRole(ctx);
      if (resolved.error) return resolved.error;
      const value = booleanArg(ctx.args[resolved.consumed]);
      if (value === null) return ctx.fail('Valeur manquante', 'Utilise `on` ou `off`.');
      const roleProblem = botHierarchyProblem(ctx, resolved.role);
      if (roleProblem) return ctx.fail('Rôle trop haut', roleProblem);
      await resolved.role.setHoist?.(value, `Modifié par ${ctx.author.tag}`).catch(() => null);
      return ctx.ok('Affichage du rôle modifié', `<@&${resolved.role.id}> est maintenant ${value ? 'affiché séparément' : 'regroupé avec les autres rôles'}.`, [
        { name: 'Rôle', value: `<@&${resolved.role.id}>` },
        { name: 'Affichage séparé', value: state(value) },
      ]);
    },
  },
  {
    name: 'rolemention',
    category: 'moderation',
    description: 'Rendre un rôle mentionnable ou non',
    usage: '+rolemention <rôle> <on|off>',
    userPerms: ['ManageRoles'],
    botPerms: ['ManageRoles'],
    async execute(ctx) {
      const resolved = requireRole(ctx);
      if (resolved.error) return resolved.error;
      const value = booleanArg(ctx.args[resolved.consumed]);
      if (value === null) return ctx.fail('Valeur manquante', 'Utilise `on` ou `off`.');
      const roleProblem = botHierarchyProblem(ctx, resolved.role);
      if (roleProblem) return ctx.fail('Rôle trop haut', roleProblem);
      await resolved.role.setMentionable?.(value, `Modifié par ${ctx.author.tag}`).catch(() => null);
      return ctx.ok('Mention du rôle modifiée', `<@&${resolved.role.id}> est maintenant ${value ? 'mentionnable' : 'non mentionnable'}.`);
    },
  },
];

function compNote(text) {
  return `-# ${text}`;
}
