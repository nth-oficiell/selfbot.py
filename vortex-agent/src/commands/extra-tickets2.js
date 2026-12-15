'use strict';

// Commandes de tickets : file d’attente, notes, historique et support.
const db = require('../core/database');
const tickets = require('../core/tickets');
const { formatTimestamp } = require('../core/duration');
const { cut } = require('../core/helpers');
const { isOwner } = require('../core/owners');
const kit = require('../core/extraKit');

const { panel } = kit;

const PRIORITY_ORDER = { Haute: 0, haute: 0, Normale: 1, normale: 1, Basse: 2, basse: 2 };

function isStaff(member) {
  if (!member) return false;
  if (isOwner(member)) return true;
  return Boolean(member.permissions?.has?.('ManageChannels') || member.permissions?.has?.('Administrator'));
}

function priorityRank(ticket) {
  return PRIORITY_ORDER[ticket?.priority] ?? 1;
}

function currentTicket(ctx) {
  if (!isStaff(ctx.member)) return { error: ctx.fail('Réservé au staff', 'Cette commande est réservée au support.') };
  const ticket = tickets.getTicket(ctx.guild.id, ctx.channel.id);
  if (!ticket) return { error: ctx.info('Pas un ticket', 'Cette commande marche seulement dans un salon de ticket.') };
  return { ticket };
}

function openTickets(ctx) {
  return Object.entries(ctx.cfg.tickets.open ?? {}).map(([channelId, ticket]) => ({ channelId, ...ticket }));
}

module.exports = [
  {
    name: 'ticketlist',
    category: 'tickets',
    description: 'Lister tous les tickets ouverts du serveur',
    usage: '+ticketlist',
    userPerms: ['ManageChannels'],
    async execute(ctx) {
      if (!isStaff(ctx.member)) return ctx.fail('Réservé au staff', 'Cette commande est réservée au support.');
      const list = openTickets(ctx);
      if (!list.length) return ctx.info('Aucun ticket ouvert', 'La file est vide.');
      return ctx.reply(panel({
        title: 'Tickets ouverts',
        body: list.slice(0, 20).map((ticket) => `- **#${ticket.id}** <#${ticket.channelId}> ${compNote(`· <@${ticket.userId}> · ${ticket.claimedBy ? `pris par <@${ticket.claimedBy}>` : 'non pris'}`)}`).join('\n'),
        fields: [{ name: 'Total', value: `${list.length}` }],
      }));
    },
  },
  {
    name: 'ticketqueue',
    category: 'tickets',
    description: 'Afficher les tickets ouverts triés par priorité',
    usage: '+ticketqueue',
    userPerms: ['ManageChannels'],
    async execute(ctx) {
      if (!isStaff(ctx.member)) return ctx.fail('Réservé au staff', 'Cette commande est réservée au support.');
      const list = openTickets(ctx).sort((a, b) => priorityRank(a) - priorityRank(b) || (a.createdAt ?? 0) - (b.createdAt ?? 0));
      if (!list.length) return ctx.info('File vide', 'Aucun ticket ouvert.');
      return ctx.reply(panel({
        title: 'File des tickets',
        body: list.slice(0, 20).map((ticket, index) => `${index + 1}. **#${ticket.id}** ${compNote(`· ${ticket.priority ?? 'Normale'} · <#${ticket.channelId}> · ${ticket.claimedBy ? `pris par <@${ticket.claimedBy}>` : 'libre'}`)}`).join('\n'),
        fields: [{ name: 'Total', value: `${list.length}` }],
      }));
    },
  },
  {
    name: 'ticketmine',
    category: 'tickets',
    description: 'Lister les tickets que tu as pris en charge',
    usage: '+ticketmine',
    userPerms: ['ManageChannels'],
    async execute(ctx) {
      if (!isStaff(ctx.member)) return ctx.fail('Réservé au staff', 'Cette commande est réservée au support.');
      const list = openTickets(ctx).filter((ticket) => ticket.claimedBy === ctx.author.id);
      if (!list.length) return ctx.info('Aucun ticket', 'Tu n’as pris en charge aucun ticket ouvert.');
      return ctx.reply(panel({
        title: 'Mes tickets',
        body: list.map((ticket) => `- **#${ticket.id}** <#${ticket.channelId}> ${compNote(`· <@${ticket.userId}> · priorité ${ticket.priority ?? 'Normale'}`)}`).join('\n'),
        fields: [{ name: 'Total', value: `${list.length}` }],
      }));
    },
  },
  {
    name: 'ticketunclaimed',
    category: 'tickets',
    description: 'Lister les tickets ouverts sans membre du staff',
    usage: '+ticketunclaimed',
    userPerms: ['ManageChannels'],
    async execute(ctx) {
      if (!isStaff(ctx.member)) return ctx.fail('Réservé au staff', 'Cette commande est réservée au support.');
      const list = openTickets(ctx).filter((ticket) => !ticket.claimedBy);
      if (!list.length) return ctx.info('Aucun ticket libre', 'Tous les tickets ouverts sont pris en charge.');
      return ctx.reply(panel({
        title: 'Tickets sans prise en charge',
        body: list.map((ticket) => `- **#${ticket.id}** <#${ticket.channelId}> ${compNote(`· <@${ticket.userId}> · ${ticket.priority ?? 'Normale'}`)}`).join('\n'),
        fields: [{ name: 'Total', value: `${list.length}` }],
      }));
    },
  },
  {
    name: 'ticketinfo',
    category: 'tickets',
    description: 'Afficher les détails du ticket courant',
    usage: '+ticketinfo',
    userPerms: ['ManageChannels'],
    async execute(ctx) {
      const { ticket, error } = currentTicket(ctx);
      if (error) return error;
      return ctx.reply(panel({
        title: `Ticket #${ticket.id}`,
        fields: [
          { name: 'Membre', value: `<@${ticket.userId}> (${ticket.userTag ?? ticket.userId})` },
          { name: 'Pris en charge par', value: ticket.claimedBy ? `<@${ticket.claimedBy}>` : 'Personne' },
          { name: 'Priorité', value: ticket.priority ?? 'Normale' },
          { name: 'Ouvert', value: ticket.createdAt ? formatTimestamp(ticket.createdAt, 'R') : 'Inconnu' },
          { name: 'Notes internes', value: `${Array.isArray(ticket.notes) ? ticket.notes.length : 0}` },
          { name: 'Dernière activité', value: ctx.cfg.tickets.lastActivity?.[ctx.channel.id] ? formatTimestamp(ctx.cfg.tickets.lastActivity[ctx.channel.id], 'R') : 'Inconnue' },
        ],
      }));
    },
  },
  {
    name: 'ticketnotes',
    category: 'tickets',
    description: 'Lister les notes internes du ticket courant',
    usage: '+ticketnotes',
    userPerms: ['ManageChannels'],
    async execute(ctx) {
      const { ticket, error } = currentTicket(ctx);
      if (error) return error;
      const notes = Array.isArray(ticket.notes) ? ticket.notes : [];
      if (!notes.length) return ctx.info('Aucune note', 'Ajoute une note avec `+ticketnote <texte>`.');
      return ctx.reply(panel({
        title: `Notes du ticket #${ticket.id}`,
        body: notes.map((entry, index) => `**${index + 1}.** <@${entry.by}> ${compNote(`· ${entry.at ? formatTimestamp(entry.at, 'R') : 'date inconnue'}`)}\n${cut(entry.text, 300)}`).join('\n\n'),
        fields: [{ name: 'Total', value: `${notes.length}` }],
      }));
    },
  },
  {
    name: 'ticketeditnote',
    category: 'tickets',
    description: 'Modifier une note interne du ticket courant',
    usage: '+ticketeditnote <numéro> <nouveau texte>',
    userPerms: ['ManageChannels'],
    async execute(ctx) {
      const { ticket, error } = currentTicket(ctx);
      if (error) return error;
      const notes = Array.isArray(ticket.notes) ? ticket.notes : [];
      const index = Number.parseInt(ctx.args[0], 10);
      if (!Number.isFinite(index) || index < 1 || index > notes.length) {
        return ctx.fail('Numéro invalide', `Choisis un numéro entre 1 et ${notes.length || 1}. Voir \`+ticketnotes\`.`);
      }
      const text = cut(ctx.args.slice(1).join(' '), 500);
      if (!text) return ctx.fail('Texte manquant', 'Écris le nouveau texte après le numéro.');
      notes[index - 1].text = text;
      notes[index - 1].editedBy = ctx.author.id;
      notes[index - 1].editedAt = Date.now();
      db.save();
      return ctx.ok('Note modifiée', `La note ${index} du ticket #${ticket.id} a été mise à jour.`, [{ name: 'Texte', value: text }]);
    },
  },
  {
    name: 'ticketdelnote',
    category: 'tickets',
    description: 'Supprimer une note interne du ticket courant',
    usage: '+ticketdelnote <numéro>',
    userPerms: ['ManageChannels'],
    async execute(ctx) {
      const { ticket, error } = currentTicket(ctx);
      if (error) return error;
      const notes = Array.isArray(ticket.notes) ? ticket.notes : [];
      const index = Number.parseInt(ctx.args[0], 10);
      if (!Number.isFinite(index) || index < 1 || index > notes.length) {
        return ctx.fail('Numéro invalide', `Choisis un numéro entre 1 et ${notes.length || 1}.`);
      }
      notes.splice(index - 1, 1);
      ticket.notes = notes;
      db.save();
      return ctx.ok('Note supprimée', `La note ${index} du ticket #${ticket.id} a été retirée.`, [{ name: 'Restantes', value: `${notes.length}` }]);
    },
  },
  {
    name: 'ticketclearnotes',
    category: 'tickets',
    description: 'Effacer toutes les notes internes du ticket courant',
    usage: '+ticketclearnotes',
    userPerms: ['ManageChannels'],
    async execute(ctx) {
      const { ticket, error } = currentTicket(ctx);
      if (error) return error;
      const count = Array.isArray(ticket.notes) ? ticket.notes.length : 0;
      if (!count) return ctx.info('Aucune note', 'Rien à effacer.');
      ticket.notes = [];
      db.save();
      return ctx.ok('Notes effacées', `${count} note(s) supprimée(s) du ticket #${ticket.id}.`);
    },
  },
  {
    name: 'ticketunclaim',
    category: 'tickets',
    description: 'Libérer la prise en charge du ticket courant',
    usage: '+ticketunclaim',
    userPerms: ['ManageChannels'],
    async execute(ctx) {
      const { ticket, error } = currentTicket(ctx);
      if (error) return error;
      if (!ticket.claimedBy) return ctx.info('Ticket libre', 'Ce ticket n’est pris en charge par personne.');
      const previous = ticket.claimedBy;
      ticket.claimedBy = null;
      db.save();
      return ctx.ok('Ticket libéré', `<@${previous}> ne suit plus le ticket #${ticket.id}.`);
    },
  },
  {
    name: 'ticketuser',
    category: 'tickets',
    description: 'Afficher les informations du membre qui a ouvert le ticket',
    usage: '+ticketuser',
    userPerms: ['ManageChannels'],
    async execute(ctx) {
      const { ticket, error } = currentTicket(ctx);
      if (error) return error;
      const member = ctx.guild.members.cache.get(ticket.userId) ?? (await ctx.guild.members.fetch(ticket.userId).catch(() => null));
      const all = [...openTickets(ctx), ...(ctx.cfg.tickets.history ?? [])];
      const total = all.filter((entry) => entry.userId === ticket.userId).length;
      return ctx.reply(panel({
        title: 'Auteur du ticket',
        fields: [
          { name: 'Membre', value: `<@${ticket.userId}> (${ticket.userTag ?? 'inconnu'})` },
          { name: 'Compte créé', value: member?.user?.createdTimestamp ? formatTimestamp(member.user.createdTimestamp) : 'Inconnu' },
          { name: 'Arrivée serveur', value: member?.joinedTimestamp ? formatTimestamp(member.joinedTimestamp) : 'Inconnu' },
          { name: 'Tickets connus', value: `${total}` },
          { name: 'Ticket actuel', value: `#${ticket.id}` },
        ],
      }));
    },
  },
  {
    name: 'tickethistory',
    category: 'tickets',
    description: 'Afficher l’historique des tickets fermés',
    usage: '+tickethistory',
    userPerms: ['ManageChannels'],
    async execute(ctx) {
      if (!isStaff(ctx.member)) return ctx.fail('Réservé au staff', 'Cette commande est réservée au support.');
      const history = Array.isArray(ctx.cfg.tickets.history) ? ctx.cfg.tickets.history : [];
      if (!history.length) return ctx.info('Historique vide', 'Aucun ticket fermé n’a encore été enregistré.');
      return ctx.reply(panel({
        title: 'Tickets fermés',
        body: history.slice(0, 15).map((entry) => `- **#${entry.id}** <@${entry.userId}> ${compNote(`· fermé ${entry.closedAt ? formatTimestamp(entry.closedAt, 'R') : 'date inconnue'}${entry.closedBy ? ` par <@${entry.closedBy}>` : ''} · ${cut(entry.reason, 70)}`)}`).join('\n'),
        fields: [{ name: 'Total enregistré', value: `${history.length}` }],
      }));
    },
  },
  {
    name: 'ticketlast',
    category: 'tickets',
    description: 'Afficher le dernier ticket fermé',
    usage: '+ticketlast [membre]',
    userPerms: ['ManageChannels'],
    async execute(ctx) {
      if (!isStaff(ctx.member)) return ctx.fail('Réservé au staff', 'Cette commande est réservée au support.');
      const history = Array.isArray(ctx.cfg.tickets.history) ? ctx.cfg.tickets.history : [];
      if (!history.length) return ctx.info('Historique vide', 'Aucun ticket fermé enregistré.');
      const target = ctx.args.length ? kit.resolveTarget(ctx.message, ctx.args) : { id: null };
      const list = target.id ? history.filter((entry) => entry.userId === target.id) : history;
      if (!list.length) return ctx.info('Aucun ticket', `Aucun ticket fermé pour <@${target.id}>.`);
      const entry = list[0];
      return ctx.reply(panel({
        title: `Dernier ticket fermé · #${entry.id}`,
        fields: [
          { name: 'Membre', value: `<@${entry.userId}> (${entry.userTag ?? 'inconnu'})` },
          { name: 'Fermé par', value: entry.closedBy ? `<@${entry.closedBy}>` : 'Automatique' },
          { name: 'Date', value: entry.closedAt ? formatTimestamp(entry.closedAt, 'f') : 'Inconnue' },
          { name: 'Raison', value: cut(entry.reason ?? 'Aucune raison fournie', 400) },
          { name: 'Priorité', value: entry.priority ?? 'Normale' },
          { name: 'Notes internes', value: `${entry.notes ?? 0}` },
        ],
      }));
    },
  },
  {
    name: 'ticketsupport',
    category: 'tickets',
    description: 'Définir le rôle support des tickets',
    usage: '+ticketsupport <rôle|off>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const config = ctx.cfg.tickets;
      if (!ctx.args.length || ctx.args[0].toLowerCase() === 'status') {
        return ctx.info('Rôle support', `Rôle actuel : ${config.supportRoleId ? `<@&${config.supportRoleId}>` : 'aucun'}.`);
      }
      if (['off', 'aucun', 'none'].includes((ctx.args[0] ?? '').toLowerCase())) {
        config.supportRoleId = null;
        db.save();
        return ctx.ok('Rôle support retiré', 'Aucun rôle n’est associé au support.');
      }
      const resolved = kit.requireRole(ctx);
      if (resolved.error) return resolved.error;
      config.supportRoleId = resolved.role.id;
      db.save();
      return ctx.ok('Rôle support défini', `<@&${resolved.role.id}> verra maintenant les nouveaux tickets.`);
    },
  },
  {
    name: 'ticketping',
    category: 'tickets',
    description: 'Mentionner le membre du ticket courant',
    usage: '+ticketping [message]',
    userPerms: ['ManageChannels'],
    async execute(ctx) {
      const { ticket, error } = currentTicket(ctx);
      if (error) return error;
      const text = cut(ctx.rawArgs ?? 'Merci de patienter, le support arrive.', 400);
      return ctx.reply(
        panel({
          title: 'Rappel au membre',
          body: `<@${ticket.userId}> ${text}`,
          footer: `Ticket #${ticket.id}`,
        }),
        { mentions: { users: [ticket.userId] } },
      );
    },
  },
  {
    name: 'ticketsearch',
    category: 'tickets',
    description: 'Rechercher un ticket ouvert ou fermé',
    usage: '+ticketsearch <membre, numéro ou texte>',
    userPerms: ['ManageChannels'],
    async execute(ctx) {
      if (!isStaff(ctx.member)) return ctx.fail('Réservé au staff', 'Cette commande est réservée au support.');
      const query = (ctx.rawArgs ?? '').trim().toLowerCase();
      if (!query) return ctx.fail('Recherche vide', 'Donne un identifiant, un pseudo ou un mot.');
      const open = openTickets(ctx).map((entry) => ({ ...entry, closed: false }));
      const closed = (ctx.cfg.tickets.history ?? []).map((entry) => ({ ...entry, closed: true }));
      const results = [...open, ...closed]
        .filter((entry) => [entry.id, entry.userId, entry.userTag, entry.reason, entry.closedByTag].some((value) => String(value ?? '').toLowerCase().includes(query)))
        .slice(0, 15);
      if (!results.length) return ctx.info('Aucun résultat', `Aucun ticket ne correspond à **${cut(query, 60)}**.`);
      return ctx.reply(panel({
        title: 'Résultats des tickets',
        body: results.map((entry) => `- **#${entry.id}** ${entry.closed ? 'fermé' : `ouvert <#${entry.channelId}>`} ${compNote(`· <@${entry.userId}>${entry.reason ? ` · ${cut(entry.reason, 60)}` : ''}`)}`).join('\n'),
        fields: [{ name: 'Résultats', value: `${results.length}` }],
      }));
    },
  },
];

function compNote(text) {
  return `-# ${text}`;
}
