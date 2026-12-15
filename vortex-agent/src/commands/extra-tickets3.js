'use strict';

// Commandes de tickets : réglages avancés, attribution, réponses rapides et suivi.
const db = require('../core/database');
const kit = require('../core/extraKit');
const tickets = require('../core/tickets');
const { isStaff } = require('../core/helpers');
const { formatDuration } = require('../core/duration');

const { panel, requireMember, state, cut, confirmed } = kit;

function ensureSettings(ctx) {
  if (!ctx.cfg.tickets || typeof ctx.cfg.tickets !== 'object') ctx.cfg.tickets = {};
  const settings = ctx.cfg.tickets;
  if (!Array.isArray(settings.history)) settings.history = [];
  if (!Array.isArray(settings.blacklist)) settings.blacklist = [];
  if (!Array.isArray(settings.cannedReplies)) settings.cannedReplies = [];
  if (!settings.open || typeof settings.open !== 'object') settings.open = {};
  if (!settings.autoClose || typeof settings.autoClose !== 'object') settings.autoClose = { enabled: false, hours: 24, warnHours: 12 };
  if (!settings.ratings || typeof settings.ratings !== 'object') settings.ratings = { enabled: true, counter: 0, entries: [], pending: {} };
  if (!Array.isArray(settings.ratings.entries)) settings.ratings.entries = [];
  if (!settings.lastActivity || typeof settings.lastActivity !== 'object') settings.lastActivity = {};
  return settings;
}

function canSupport(ctx) {
  if (isStaff(ctx.member)) return true;
  const roleId = ctx.cfg.tickets?.supportRoleId;
  return Boolean(roleId && ctx.member?.roles?.cache?.has?.(roleId));
}

function currentTicket(ctx) {
  return tickets.getTicket(ctx.guild.id, ctx.channel.id);
}

function staffRating(settings, userId) {
  const entries = settings.ratings.entries.filter((entry) => entry.supportId === userId);
  if (!entries.length) return null;
  const average = entries.reduce((total, entry) => total + (Number(entry.stars) || 0), 0) / entries.length;
  return { count: entries.length, average };
}

const commands = [
  {
    name: 'ticketautoclose',
    category: 'tickets',
    description: 'Fermer automatiquement les tickets inactifs',
    usage: '+ticketautoclose <on|off|status> [heures] [avertissement]',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const settings = ensureSettings(ctx);
      const autoClose = settings.autoClose;
      const sub = (ctx.args[0] ?? 'status').toLowerCase();
      if (sub === 'status') {
        return ctx.reply(panel({
          title: 'Fermeture automatique des tickets',
          fields: [
            { name: 'État', value: state(autoClose.enabled) },
            { name: 'Inactivité avant fermeture', value: `${autoClose.hours} heure(s)` },
            { name: 'Avertissement', value: autoClose.warnHours ? `${autoClose.warnHours} heure(s) avant` : 'Aucun' },
          ],
          footer: 'Tickets VORTEX',
        }));
      }
      const parsed = kit.booleanArg(sub);
      if (parsed === null) return ctx.fail('Utilisation incorrecte', 'Utilise `+ticketautoclose on 24 12`.');
      autoClose.enabled = parsed;
      const hours = Number.parseInt(ctx.args[1], 10);
      const warn = Number.parseInt(ctx.args[2], 10);
      if (Number.isFinite(hours) && hours >= 1) autoClose.hours = Math.min(720, hours);
      if (Number.isFinite(warn) && warn >= 0) autoClose.warnHours = Math.min(autoClose.hours, warn);
      if (autoClose.warnHours >= autoClose.hours) autoClose.warnHours = Math.max(0, autoClose.hours - 1);
      db.save();
      return ctx.ok('Fermeture automatique modifiée', `${state(parsed)} : fermeture après ${autoClose.hours}h d’inactivité${autoClose.warnHours ? `, avertissement ${autoClose.warnHours}h avant` : ''}.`);
    },
  },
  {
    name: 'ticketwarn',
    category: 'tickets',
    description: 'Définir le délai d’avertissement avant la fermeture automatique',
    usage: '+ticketwarn <heures|off|status>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const settings = ensureSettings(ctx);
      const autoClose = settings.autoClose;
      const sub = (ctx.args[0] ?? 'status').toLowerCase();
      if (sub === 'status') {
        return ctx.reply(panel({ title: 'Avertissement des tickets', fields: [{ name: 'Délai', value: autoClose.warnHours ? `${autoClose.warnHours} heure(s) avant fermeture` : 'Aucun avertissement' }], footer: 'Tickets VORTEX' }));
      }
      if (['off', 'non', 'aucun'].includes(sub)) {
        autoClose.warnHours = 0;
        db.save();
        return ctx.ok('Avertissement désactivé', 'Les tickets inactifs seront fermés sans message préalable.');
      }
      const hours = Number.parseInt(sub, 10);
      if (!Number.isFinite(hours) || hours < 1 || hours > 720) return ctx.fail('Valeur invalide', 'Donne un nombre d’heures entre 1 et 720.');
      autoClose.warnHours = Math.min(hours, Math.max(0, autoClose.hours - 1));
      db.save();
      return ctx.ok('Avertissement modifié', `Les tickets inactifs recevront un avertissement ${autoClose.warnHours}h avant leur fermeture automatique.`);
    },
  },
  {
    name: 'ticketmax',
    category: 'tickets',
    description: 'Limiter le nombre de tickets ouverts par membre',
    usage: '+ticketmax <nombre|illimité|status>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const settings = ensureSettings(ctx);
      const sub = (ctx.args[0] ?? 'status').toLowerCase();
      if (sub === 'status') {
        return ctx.reply(panel({ title: 'Limite de tickets ouverts', fields: [{ name: 'Limite', value: Number(settings.maxOpen) > 0 ? `${settings.maxOpen} ticket(s) par membre` : 'Illimitée' }], footer: 'Tickets VORTEX' }));
      }
      if (['illimite', 'illimité', 'illimité', 'off', 'aucun', '0'].includes(sub)) {
        settings.maxOpen = 0;
        db.save();
        return ctx.ok('Limite retirée', 'Chaque membre peut ouvrir autant de tickets qu’il veut.');
      }
      const max = Number.parseInt(sub, 10);
      if (!Number.isFinite(max) || max < 1 || max > 10) return ctx.fail('Valeur invalide', 'Donne un nombre entre 1 et 10, ou `illimité`.');
      settings.maxOpen = max;
      db.save();
      return ctx.ok('Limite modifiée', `Un membre peut ouvrir au maximum ${max} ticket(s) simultanément.`);
    },
  },
  {
    name: 'ticketcooldown',
    category: 'tickets',
    description: 'Imposer un délai avant de rouvrir un ticket après fermeture',
    usage: '+ticketcooldown <minutes|off|status>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const settings = ensureSettings(ctx);
      const sub = (ctx.args[0] ?? 'status').toLowerCase();
      if (sub === 'status') {
        return ctx.reply(panel({ title: 'Délai entre deux tickets', fields: [{ name: 'Délai', value: Number(settings.cooldownMinutes) > 0 ? `${settings.cooldownMinutes} minute(s)` : 'Aucun' }], footer: 'Tickets VORTEX' }));
      }
      if (['off', 'non', 'aucun', '0'].includes(sub)) {
        settings.cooldownMinutes = 0;
        db.save();
        return ctx.ok('Délai supprimé', 'Un membre peut rouvrir un ticket immédiatement après la fermeture.');
      }
      const minutes = Number.parseInt(sub, 10);
      if (!Number.isFinite(minutes) || minutes < 1 || minutes > 10080) return ctx.fail('Valeur invalide', 'Donne un nombre de minutes entre 1 et 10080.');
      settings.cooldownMinutes = minutes;
      db.save();
      return ctx.ok('Délai modifié', `Un membre devra attendre ${minutes} minute(s) après la fermeture de son ticket pour en rouvrir un.`);
    },
  },
  {
    name: 'ticketgreeting',
    category: 'tickets',
    description: 'Ajouter un message d’accueil personnalisé dans les nouveaux tickets',
    usage: '+ticketgreeting <texte|off|status>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const settings = ensureSettings(ctx);
      const sub = (ctx.args[0] ?? 'status').toLowerCase();
      if (!ctx.args.length || sub === 'status') {
        return ctx.reply(panel({ title: 'Message d’accueil des tickets', body: settings.greeting || 'Aucun message d’accueil personnalisé.', footer: 'Tickets VORTEX' }));
      }
      if (['off', 'non', 'aucun', 'retirer'].includes(sub)) {
        settings.greeting = null;
        db.save();
        return ctx.ok('Message d’accueil retiré', 'Les nouveaux tickets afficheront seulement le message par défaut.');
      }
      const greeting = cut(ctx.args.join(' '), 600);
      settings.greeting = greeting;
      db.save();
      return ctx.ok('Message d’accueil enregistré', 'Il apparaîtra dans le premier message de chaque nouveau ticket.', [{ name: 'Aperçu', value: greeting }]);
    },
  },
  {
    name: 'ticketdmtranscript',
    category: 'tickets',
    description: 'Envoyer la transcription du ticket en message privé au membre',
    usage: '+ticketdmtranscript <on|off|status>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const settings = ensureSettings(ctx);
      const sub = (ctx.args[0] ?? 'status').toLowerCase();
      if (sub === 'status') {
        return ctx.reply(panel({ title: 'Transcription en message privé', fields: [{ name: 'État', value: state(settings.dmTranscript) }], footer: 'Tickets VORTEX' }));
      }
      const parsed = kit.booleanArg(sub);
      if (parsed === null) return ctx.fail('Utilisation incorrecte', 'Utilise `+ticketdmtranscript on`, `off` ou `status`.');
      settings.dmTranscript = parsed;
      db.save();
      return ctx.ok('Option modifiée', parsed ? 'Le membre recevra la transcription de son ticket en message privé à la fermeture.' : 'Le membre ne recevra plus la transcription en message privé.');
    },
  },
  {
    name: 'ticketnotify',
    category: 'tickets',
    description: 'Prévenir le rôle support à l’ouverture d’un ticket',
    usage: '+ticketnotify <on|off|status>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const settings = ensureSettings(ctx);
      const sub = (ctx.args[0] ?? 'status').toLowerCase();
      if (sub === 'status') {
        return ctx.reply(panel({ title: 'Notification du support', fields: [{ name: 'État', value: state(settings.notifyOnOpen) }, { name: 'Rôle support', value: settings.supportRoleId ? `<@&${settings.supportRoleId}>` : 'Non défini' }], footer: 'Tickets VORTEX' }));
      }
      const parsed = kit.booleanArg(sub);
      if (parsed === null) return ctx.fail('Utilisation incorrecte', 'Utilise `+ticketnotify on`, `off` ou `status`.');
      if (parsed && !settings.supportRoleId) return ctx.fail('Rôle support manquant', 'Définis un rôle support avant d’activer les notifications.');
      settings.notifyOnOpen = parsed;
      db.save();
      return ctx.ok('Notification modifiée', parsed ? 'Le rôle support sera mentionné dans chaque nouveau ticket.' : 'Le rôle support ne sera plus mentionné automatiquement.');
    },
  },
  {
    name: 'ticketassign',
    category: 'tickets',
    description: 'Attribuer le ticket courant à un membre du support',
    usage: '+ticketassign <membre>',
    async execute(ctx) {
      const settings = ensureSettings(ctx);
      const ticket = currentTicket(ctx);
      if (!ticket) return ctx.fail('Ticket introuvable', 'Utilise cette commande dans un salon de ticket actif.');
      if (!canSupport(ctx)) return ctx.fail('Permission refusée', 'Seul le support peut attribuer un ticket.');
      const { target, error, member } = await requireMember(ctx);
      if (error) return error;
      const isSupportMember = isStaff(member) || (settings.supportRoleId && member.roles?.cache?.has?.(settings.supportRoleId));
      if (!isSupportMember) return ctx.fail('Membre hors support', `<@${target.id}> ne fait pas partie du support.`);
      if (ticket.claimedBy !== target.id && tickets.claimLimitReached(ctx.cfg, target.id, ctx.channel.id)) {
        return ctx.fail('Limite atteinte', `<@${target.id}> a atteint sa limite de tickets pris en charge.`);
      }
      ticket.claimedBy = target.id;
      ticket.assignedBy = ctx.author.id;
      ticket.assignedAt = Date.now();
      if (!ticket.claimedAt) ticket.claimedAt = Date.now();
      db.save();
      await ctx.channel.setTopic(`Ticket ${ticket.id} - ${ticket.userTag} - pris en charge par ${member.user?.tag ?? target.id}`).catch(() => null);
      return ctx.ok('Ticket attribué', `Le ticket **#${ticket.id}** est maintenant suivi par <@${target.id}>.`, [
        { name: 'Attribué par', value: `<@${ctx.author.id}>` },
      ]);
    },
  },
  {
    name: 'ticketunassignall',
    category: 'tickets',
    description: 'Libérer tous les tickets actuellement pris en charge',
    usage: '+ticketunassignall',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const settings = ensureSettings(ctx);
      const entries = Object.entries(settings.open).filter(([, ticket]) => ticket.claimedBy);
      if (!entries.length) return ctx.info('Aucun ticket attribué', 'Aucun ticket ouvert n’est pris en charge actuellement.');
      let count = 0;
      for (const [channelId, ticket] of entries) {
        ticket.claimedBy = null;
        ticket.assignedBy = null;
        ticket.assignedAt = null;
        count += 1;
        const channel = ctx.guild.channels.cache.get(channelId) ?? (await ctx.guild.channels.fetch?.(channelId).catch(() => null));
        await channel?.setTopic?.(`Ticket ${ticket.id} - ${ticket.userTag}`).catch(() => null);
      }
      db.save();
      return ctx.ok('Tickets libérés', `${count} ticket(s) ne sont plus attribués et attendent une prise en charge.`);
    },
  },
  {
    name: 'ticketparticipants',
    category: 'tickets',
    description: 'Lister les participants d’un ticket avec leur nombre de messages',
    usage: '+ticketparticipants',
    async execute(ctx) {
      const ticket = currentTicket(ctx);
      if (!ticket) return ctx.fail('Ticket introuvable', 'Utilise cette commande dans un salon de ticket actif.');
      const counts = new Map();
      counts.set(ticket.userId, 0);
      if (ticket.claimedBy) counts.set(ticket.claimedBy, 0);
      const messages = await ctx.channel.messages?.fetch?.({ limit: 100 }).catch(() => null);
      for (const message of messages?.values?.() ?? []) {
        const authorId = message.author?.id;
        if (!authorId || message.author?.bot) continue;
        counts.set(authorId, (counts.get(authorId) ?? 0) + 1);
      }
      const lines = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20).map(([userId, count]) => `- <@${userId}>${userId === ticket.userId ? ' · **demandeur**' : userId === ticket.claimedBy ? ' · **support assigné**' : ''} · ${count} message(s)`);
      return ctx.reply(panel({ title: `Participants du ticket #${ticket.id}`, body: lines.join('\n'), fields: [{ name: 'Participants', value: `${counts.size}` }], footer: 'Tickets VORTEX' }));
    },
  },
  {
    name: 'tickettop',
    category: 'tickets',
    description: 'Classer les membres du support par tickets traités',
    usage: '+tickettop',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const settings = ensureSettings(ctx);
      const counts = new Map();
      for (const entry of settings.history) {
        if (!entry.claimedBy) continue;
        counts.set(entry.claimedBy, (counts.get(entry.claimedBy) ?? 0) + 1);
      }
      if (!counts.size) return ctx.info('Aucun historique', 'Aucun ticket fermé n’a été pris en charge par un membre du support.');
      const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15);
      const lines = ranked.map(([userId, count], index) => {
        const rating = staffRating(settings, userId);
        return `${index + 1}. <@${userId}> · **${count}** ticket(s)${rating ? ` · ${rating.average.toFixed(1)}/5 (${rating.count} avis)` : ''}`;
      });
      return ctx.reply(panel({ title: 'Classement du support', body: lines.join('\n'), fields: [{ name: 'Membres classés', value: `${ranked.length}` }], footer: 'Tickets VORTEX' }));
    },
  },
  {
    name: 'ticketreviews',
    category: 'tickets',
    description: 'Afficher les derniers avis laissés sur les tickets',
    usage: '+ticketreviews [nombre]',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const settings = ensureSettings(ctx);
      const entries = settings.ratings.entries;
      if (!entries.length) return ctx.info('Aucun avis', 'Aucun membre n’a encore noté un ticket.');
      const limit = Math.max(1, Math.min(30, Number.parseInt(ctx.args[0], 10) || 10));
      const average = entries.reduce((total, entry) => total + (Number(entry.stars) || 0), 0) / entries.length;
      const lines = entries.slice(-limit).reverse().map((entry) => `- **${'★'.repeat(Math.max(1, Math.min(5, Number(entry.stars) || 1)))}** (${entry.stars}/5) · ticket **#${entry.ticketId}** · <@${entry.userId}>${entry.supportId ? ` → <@${entry.supportId}>` : ''} · ${entry.createdAt ? `<t:${Math.floor(entry.createdAt / 1000)}:R>` : ''}`);
      return ctx.reply(panel({ title: 'Avis sur les tickets', body: lines.join('\n'), fields: [{ name: 'Note moyenne', value: `${average.toFixed(2)} / 5` }, { name: 'Total des avis', value: `${entries.length}` }], footer: 'Tickets VORTEX' }));
    },
  },
  {
    name: 'ticketoverview',
    category: 'tickets',
    description: 'Afficher un tableau de bord complet des tickets',
    usage: '+ticketoverview',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const settings = ensureSettings(ctx);
      const open = Object.entries(settings.open);
      const claimed = open.filter(([, ticket]) => ticket.claimedBy).length;
      const avg = settings.ratings.entries.length
        ? (settings.ratings.entries.reduce((total, entry) => total + (Number(entry.stars) || 0), 0) / settings.ratings.entries.length).toFixed(2)
        : 'Aucun';
      const oldest = open.slice().sort((a, b) => (a[1].createdAt ?? 0) - (b[1].createdAt ?? 0))[0];
      return ctx.reply(panel({
        title: 'Tableau de bord des tickets',
        fields: [
          { name: 'Tickets ouverts', value: `${open.length}` },
          { name: 'Pris en charge', value: `${claimed}` },
          { name: 'En attente', value: `${open.length - claimed}` },
          { name: 'Plus ancien', value: oldest ? `<#${oldest[0]}> · ${formatDuration(Date.now() - (oldest[1].createdAt ?? Date.now()))}` : 'Aucun' },
          { name: 'Historique', value: `${settings.history.length} ticket(s) fermé(s)` },
          { name: 'Note moyenne', value: avg === 'Aucun' ? 'Aucun avis' : `${avg} / 5 (${settings.ratings.entries.length} avis)` },
          { name: 'Limite par membre', value: Number(settings.maxOpen) > 0 ? `${settings.maxOpen}` : 'Illimitée' },
          { name: 'Délai entre tickets', value: Number(settings.cooldownMinutes) > 0 ? `${settings.cooldownMinutes} min` : 'Aucun' },
          { name: 'Fermeture auto', value: settings.autoClose.enabled ? `${settings.autoClose.hours}h (avertissement ${settings.autoClose.warnHours}h)` : 'Désactivée' },
          { name: 'Limite par staff', value: Number(settings.claimLimit) > 0 ? `${settings.claimLimit} ticket(s)` : 'Illimitée' },
          { name: 'Membres bloqués', value: `${settings.blacklist.length}` },
          { name: 'Réponses rapides', value: `${settings.cannedReplies.length}` },
        ],
        footer: 'Tickets VORTEX',
      }));
    },
  },
  {
    name: 'ticketoldest',
    category: 'tickets',
    description: 'Lister les tickets ouverts depuis le plus longtemps',
    usage: '+ticketoldest [nombre]',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const settings = ensureSettings(ctx);
      const open = Object.entries(settings.open).sort((a, b) => (a[1].createdAt ?? 0) - (b[1].createdAt ?? 0));
      if (!open.length) return ctx.info('Aucun ticket ouvert', 'Aucun ticket n’est ouvert actuellement.');
      const limit = Math.max(1, Math.min(25, Number.parseInt(ctx.args[0], 10) || 10));
      const lines = open.slice(0, limit).map(([channelId, ticket]) => `- **#${ticket.id}** <#${channelId}> · <@${ticket.userId}> · ouvert depuis ${formatDuration(Date.now() - (ticket.createdAt ?? Date.now()))} · ${ticket.claimedBy ? `suivi par <@${ticket.claimedBy}>` : 'libre'}`);
      return ctx.reply(panel({ title: 'Tickets les plus anciens', body: lines.join('\n'), fields: [{ name: 'Ouverts', value: `${open.length}` }], footer: 'Tickets VORTEX' }));
    },
  },
  {
    name: 'ticketrecent',
    category: 'tickets',
    description: 'Lister les tickets ouverts les plus récents',
    usage: '+ticketrecent [nombre]',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const settings = ensureSettings(ctx);
      const open = Object.entries(settings.open).sort((a, b) => (b[1].createdAt ?? 0) - (a[1].createdAt ?? 0));
      if (!open.length) return ctx.info('Aucun ticket ouvert', 'Aucun ticket n’est ouvert actuellement.');
      const limit = Math.max(1, Math.min(25, Number.parseInt(ctx.args[0], 10) || 10));
      const lines = open.slice(0, limit).map(([channelId, ticket]) => `- **#${ticket.id}** <#${channelId}> · <@${ticket.userId}> · ouvert <t:${Math.floor((ticket.createdAt ?? Date.now()) / 1000)}:R> · ${ticket.claimedBy ? `suivi par <@${ticket.claimedBy}>` : 'libre'}`);
      return ctx.reply(panel({ title: 'Tickets les plus récents', body: lines.join('\n'), fields: [{ name: 'Ouverts', value: `${open.length}` }], footer: 'Tickets VORTEX' }));
    },
  },
  {
    name: 'ticketblacklistclear',
    category: 'tickets',
    description: 'Vider la liste des membres bloqués des tickets',
    usage: '+ticketblacklistclear confirmer',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const settings = ensureSettings(ctx);
      if (!settings.blacklist.length) return ctx.info('Liste vide', 'Aucun membre n’est bloqué pour les tickets.');
      if (!confirmed(ctx)) return ctx.warn('Confirmation requise', 'Ajoute `confirmer` pour autoriser de nouveau tous les membres à ouvrir un ticket.');
      const count = settings.blacklist.length;
      settings.blacklist = [];
      db.save();
      return ctx.ok('Liste vidée', `${count} membre(s) retiré(s) de la liste noire des tickets.`);
    },
  },
  {
    name: 'ticketstafflist',
    category: 'tickets',
    description: 'Lister les membres capables de répondre aux tickets',
    usage: '+ticketstafflist',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const settings = ensureSettings(ctx);
      const supportId = settings.supportRoleId;
      const role = supportId ? ctx.guild.roles.cache.get(supportId) : null;
      const members = role?.members?.size ? [...role.members.values()] : [...ctx.guild.members.cache.values()].filter((member) => !member.user?.bot && (isStaff(member) || member.permissions?.has?.('ManageMessages')));
      if (!members.length) return ctx.info('Support introuvable', 'Aucun rôle support configuré et aucun membre avec des permissions de gestion.');
      const openCounts = new Map();
      for (const ticket of Object.values(settings.open)) {
        if (ticket.claimedBy) openCounts.set(ticket.claimedBy, (openCounts.get(ticket.claimedBy) ?? 0) + 1);
      }
      const lines = members.slice(0, 25).map((member) => `- <@${member.id}> · ${cut(member.user?.tag ?? member.id, 45)} · ${openCounts.get(member.id) ?? 0} ticket(s) en cours`);
      return ctx.reply(panel({ title: 'Équipe support', body: lines.join('\n'), fields: [{ name: 'Rôle support', value: role ? `<@&${role.id}>` : 'Non défini' }, { name: 'Membres', value: `${members.length}` }], footer: 'Tickets VORTEX' }));
    },
  },
  {
    name: 'ticketprofile',
    category: 'tickets',
    description: 'Afficher le profil de support d’un membre',
    usage: '+ticketprofile [membre]',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const settings = ensureSettings(ctx);
      let member = ctx.member;
      if (ctx.args.length) {
        const result = await requireMember(ctx);
        if (result.error) return result.error;
        member = result.member;
      }
      if (!member) return ctx.fail('Membre introuvable', 'Impossible de trouver ce membre.');
      const opened = settings.history.filter((entry) => entry.userId === member.id).length + Object.values(settings.open).filter((ticket) => ticket.userId === member.id).length;
      const claimed = settings.history.filter((entry) => entry.claimedBy === member.id);
      const openClaimed = Object.values(settings.open).filter((ticket) => ticket.claimedBy === member.id).length;
      const rating = staffRating(settings, member.id);
      return ctx.reply(panel({
        title: 'Profil de support',
        fields: [
          { name: 'Membre', value: `<@${member.id}> (${cut(member.user?.tag ?? member.id, 55)})` },
          { name: 'Tickets ouverts', value: `${opened}` },
          { name: 'Tickets pris en charge', value: `${claimed.length} fermé(s) · ${openClaimed} en cours` },
          { name: 'Note moyenne', value: rating ? `${rating.average.toFixed(2)} / 5 (${rating.count} avis)` : 'Aucun avis' },
          { name: 'Liste noire tickets', value: state(settings.blacklist.includes(member.id)) },
        ],
        footer: 'Tickets VORTEX',
      }));
    },
  },
  {
    name: 'tickethistoryexport',
    category: 'tickets',
    description: 'Exporter l’historique des tickets en JSON',
    usage: '+tickethistoryexport',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const settings = ensureSettings(ctx);
      if (!settings.history.length) return ctx.info('Historique vide', 'Aucun ticket fermé à exporter.');
      const json = JSON.stringify(settings.history.slice(0, 200), null, 2);
      return ctx.reply(panel({ title: 'Export de l’historique des tickets', body: cut(json, 3500), fields: [{ name: 'Tickets exportés', value: `${Math.min(200, settings.history.length)}` }], footer: 'Tickets VORTEX' }));
    },
  },
  {
    name: 'ticketclearhistory',
    category: 'tickets',
    description: 'Vider l’historique des tickets fermés',
    usage: '+ticketclearhistory confirmer',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const settings = ensureSettings(ctx);
      if (!settings.history.length) return ctx.info('Historique vide', 'Aucun ticket fermé dans l’historique.');
      if (!confirmed(ctx)) return ctx.warn('Confirmation requise', 'Ajoute `confirmer` pour supprimer définitivement l’historique des tickets fermés (les tickets ouverts ne sont pas touchés).');
      const count = settings.history.length;
      settings.history = [];
      db.save();
      return ctx.ok('Historique vidé', `${count} ticket(s) fermé(s) retiré(s) de l’historique.`);
    },
  },
  {
    name: 'ticketclaimlimit',
    category: 'tickets',
    description: 'Limiter le nombre de tickets qu’un membre du support peut prendre en charge',
    usage: '+ticketclaimlimit <nombre|illimité|status>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const settings = ensureSettings(ctx);
      const sub = (ctx.args[0] ?? 'status').toLowerCase();
      if (sub === 'status') {
        return ctx.reply(panel({ title: 'Limite de prise en charge', fields: [{ name: 'Limite', value: Number(settings.claimLimit) > 0 ? `${settings.claimLimit} ticket(s) par membre du support` : 'Illimitée' }], footer: 'Tickets VORTEX' }));
      }
      if (['illimite', 'illimité', 'off', 'aucun', '0'].includes(sub)) {
        settings.claimLimit = 0;
        db.save();
        return ctx.ok('Limite retirée', 'Le support peut prendre en charge autant de tickets qu’il veut.');
      }
      const limit = Number.parseInt(sub, 10);
      if (!Number.isFinite(limit) || limit < 1 || limit > 20) return ctx.fail('Valeur invalide', 'Donne un nombre entre 1 et 20, ou `illimité`.');
      settings.claimLimit = limit;
      db.save();
      return ctx.ok('Limite modifiée', `Un membre du support peut suivre au maximum ${limit} ticket(s) simultanément.`);
    },
  },
  {
    name: 'ticketreplyadd',
    category: 'tickets',
    description: 'Créer une réponse rapide pour les tickets',
    usage: '+ticketreplyadd <titre> | <contenu>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const settings = ensureSettings(ctx);
      const raw = ctx.args.join(' ');
      const separator = raw.indexOf('|');
      if (separator === -1) return ctx.fail('Format invalide', 'Utilise `+ticketreplyadd Bienvenue | Merci d’avoir ouvert un ticket, un membre du support arrive.`.');
      const title = cut(raw.slice(0, separator), 60);
      const content = cut(raw.slice(separator + 1), 1200);
      if (!title || !content || title === 'Aucun' || content === 'Aucun') return ctx.fail('Contenu manquant', 'Le titre et le contenu sont obligatoires.');
      if (settings.cannedReplies.length >= 50) return ctx.fail('Limite atteinte', 'Maximum 50 réponses rapides.');
      settings.cannedReplyCounter = (Number(settings.cannedReplyCounter) || 0) + 1;
      const entry = { id: settings.cannedReplyCounter, title, content, createdAt: Date.now(), createdBy: ctx.author.id };
      settings.cannedReplies.push(entry);
      db.save();
      return ctx.ok('Réponse rapide créée', `La réponse **#${entry.id}** est disponible avec \`+ticketreply ${entry.id}\`.`, [
        { name: 'Titre', value: title },
        { name: 'Contenu', value: cut(content, 200) },
      ]);
    },
  },
  {
    name: 'ticketreply',
    category: 'tickets',
    description: 'Envoyer une réponse rapide dans le ticket courant',
    usage: '+ticketreply <numéro>',
    async execute(ctx) {
      const settings = ensureSettings(ctx);
      const ticket = currentTicket(ctx);
      if (!ticket) return ctx.fail('Ticket introuvable', 'Utilise cette commande dans un salon de ticket actif.');
      if (!canSupport(ctx)) return ctx.fail('Permission refusée', 'Seul le support peut répondre avec une réponse rapide.');
      const id = Number.parseInt(ctx.args[0], 10);
      if (!Number.isFinite(id)) return ctx.fail('Numéro manquant', 'Utilise `+ticketreply 1` (voir `+ticketreplylist`).');
      const entry = settings.cannedReplies.find((item) => item.id === id);
      if (!entry) return ctx.fail('Réponse introuvable', `Aucune réponse rapide #${id}.`);
      const sent = await ctx.channel
        .send(
          kit.panel({
            title: entry.title,
            body: `<@${ticket.userId}>\n${entry.content}`,
            footer: `Réponse rapide · ${ctx.author.tag ?? ctx.author.username}`,
          }),
        )
        .catch(() => null);
      if (!sent) return ctx.fail('Envoi impossible', 'Je ne peux pas envoyer de message dans ce ticket.');
      settings.lastActivity[ctx.channel.id] = Date.now();
      ticket.autoWarned = false;
      db.save();
      return ctx.ok('Réponse envoyée', `La réponse rapide **#${entry.id}** a été publiée dans le ticket **#${ticket.id}**.`);
    },
  },
  {
    name: 'ticketreplyremove',
    category: 'tickets',
    description: 'Supprimer une réponse rapide de ticket',
    usage: '+ticketreplyremove <numéro>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const settings = ensureSettings(ctx);
      const id = Number.parseInt(ctx.args[0], 10);
      if (!Number.isFinite(id)) return ctx.fail('Numéro manquant', 'Utilise `+ticketreplyremove 1`.');
      const entry = settings.cannedReplies.find((item) => item.id === id);
      if (!entry) return ctx.fail('Réponse introuvable', `Aucune réponse rapide #${id}.`);
      settings.cannedReplies = settings.cannedReplies.filter((item) => item.id !== id);
      db.save();
      return ctx.ok('Réponse rapide supprimée', `La réponse **#${id}** (**${cut(entry.title, 60)}**) a été supprimée.`);
    },
  },
  {
    name: 'ticketreplylist',
    category: 'tickets',
    description: 'Lister les réponses rapides disponibles',
    usage: '+ticketreplylist',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const settings = ensureSettings(ctx);
      if (!settings.cannedReplies.length) return ctx.info('Aucune réponse rapide', 'Utilise `+ticketreplyadd titre | contenu`.');
      const lines = settings.cannedReplies.slice(0, 30).map((entry) => `- **#${entry.id}** · **${cut(entry.title, 50)}** · ${cut(entry.content, 80)}`);
      return ctx.reply(panel({ title: 'Réponses rapides des tickets', body: lines.join('\n'), fields: [{ name: 'Total', value: `${settings.cannedReplies.length}` }], footer: 'Tickets VORTEX' }));
    },
  },
  {
    name: 'ticketreopen',
    category: 'tickets',
    description: 'Rouvrir un ticket fermé pour le même membre',
    usage: '+ticketreopen <numéro>',
    userPerms: ['ManageGuild'],
    botPerms: ['SendMessages', 'ManageChannels'],
    async execute(ctx) {
      const settings = ensureSettings(ctx);
      const id = Number.parseInt(ctx.args[0], 10);
      if (!Number.isFinite(id)) return ctx.fail('Numéro manquant', 'Utilise `+ticketreopen 12`.');
      const entry = settings.history.find((item) => item.id === id);
      if (!entry) return ctx.fail('Ticket introuvable', `Aucun ticket fermé #${id} dans l’historique.`);
      if (!entry.userId) return ctx.fail('Données incomplètes', 'Ce ticket n’a pas de membre associé.');
      const user = await ctx.client.users?.fetch?.(entry.userId).catch(() => null);
      if (!user) return ctx.fail('Membre introuvable', 'Je ne peux plus contacter ce membre sur Discord.');
      const cooldown = settings.cooldownMinutes;
      try {
        // Un membre du staff qui rouvre un ticket n’est pas bloqué par le délai membre.
        settings.cooldownMinutes = 0;
        const { channel, ticket } = await tickets.createTicket(ctx.guild, user, ctx.cfg);
        entry.reopenedAt = Date.now();
        entry.reopenedBy = ctx.author.id;
        entry.reopenedAs = ticket.id;
        db.save();
        return ctx.ok('Ticket rouvert', `Un nouveau ticket **#${ticket.id}** a été créé pour <@${entry.userId}> : <#${channel.id}>.`);
      } catch (error) {
        if (['TICKET_BLACKLIST', 'TICKET_MAX_OPEN', 'TICKET_COOLDOWN'].includes(error.code)) return ctx.warn('Ouverture refusée', error.message);
        return ctx.fail('Réouverture impossible', cut(error.message, 200));
      } finally {
        settings.cooldownMinutes = cooldown;
      }
    },
  },
  {
    name: 'ticketstale',
    category: 'tickets',
    description: 'Lister les tickets sans activité depuis un certain temps',
    usage: '+ticketstale [heures]',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const settings = ensureSettings(ctx);
      const hours = Math.max(1, Math.min(720, Number.parseInt(ctx.args[0], 10) || 24));
      const cutoff = Date.now() - hours * 3_600_000;
      const list = Object.entries(settings.open)
        .map(([channelId, ticket]) => ({ channelId, ticket, last: settings.lastActivity[channelId] ?? ticket.createdAt ?? 0 }))
        .filter((item) => item.last < cutoff)
        .sort((a, b) => a.last - b.last);
      if (!list.length) return ctx.ok('Aucun ticket inactif', `Tous les tickets ouverts ont eu de l’activité dans les ${hours} dernière(s) heure(s).`);
      const lines = list.slice(0, 25).map((item) => `- **#${item.ticket.id}** <#${item.channelId}> · <@${item.ticket.userId}> · inactif depuis ${formatDuration(Date.now() - item.last)} · ${item.ticket.claimedBy ? `suivi par <@${item.ticket.claimedBy}>` : 'libre'}`);
      return ctx.reply(panel({ title: 'Tickets inactifs', body: lines.join('\n'), fields: [{ name: 'Seuil', value: `${hours} heure(s)` }, { name: 'Tickets concernés', value: `${list.length}` }], footer: 'Tickets VORTEX' }));
    },
  },
];

module.exports = commands;
