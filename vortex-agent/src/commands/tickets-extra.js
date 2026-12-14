'use strict';

// Commandes de tickets en plus : notes, priorité, transfert, blocage.
const db = require('../core/database');
const tickets = require('../core/tickets');
const { resolveTarget, cut } = require('../core/helpers');
const { isOwner } = require('../core/owners');

const PRIORITIES = { basse: 'Basse', normale: 'Normale', haute: 'Haute' };

function isStaff(member) {
  if (!member) return false;
  return isOwner(member) || member.permissions.has('ManageChannels');
}

function ticketOf(ctx) {
  if (!isStaff(ctx.member)) return { error: ctx.fail('Réservé au staff', 'Cette commande est réservée au support.') };

  const ticket = tickets.getTicket(ctx.guild.id, ctx.channel.id);
  if (!ticket) return { error: ctx.info('Pas un ticket', 'Cette commande marche seulement dans un ticket.') };

  return { ticket };
}

module.exports = [
  {
    name: 'ticketnote',
    category: 'tickets',
    description: 'Ajouter une note interne au ticket',
    usage: '+ticketnote <texte>',
    userPerms: ['ManageChannels'],
    async execute(ctx) {
      const { ticket, error } = ticketOf(ctx);
      if (error) return error;

      const text = ctx.args.join(' ').trim();
      if (!text) return ctx.fail('Note vide', 'Écris la note après la commande.');

      ticket.notes = Array.isArray(ticket.notes) ? ticket.notes : [];
      ticket.notes.push({ text: cut(text, 500), by: ctx.author.id, at: Date.now() });
      db.save();

      return ctx.ok('Note ajoutée', `${ticket.notes.length} note(s) sur ce ticket.`);
    },
  },
  {
    name: 'ticketpriority',
    category: 'tickets',
    description: 'Changer la priorité du ticket',
    usage: '+ticketpriority <basse|normale|haute>',
    userPerms: ['ManageChannels'],
    async execute(ctx) {
      const { ticket, error } = ticketOf(ctx);
      if (error) return error;

      const value = PRIORITIES[(ctx.args[0] ?? '').toLowerCase()];
      if (!value) return ctx.fail('Priorité inconnue', 'Utilise `basse`, `normale` ou `haute`.');

      ticket.priority = value;
      db.save();

      return ctx.ok('Priorité changée', `Priorité ${value.toLowerCase()}.`);
    },
  },
  {
    name: 'tickettransfer',
    category: 'tickets',
    description: 'Transférer le ticket à un membre du staff',
    usage: '+tickettransfer <membre>',
    userPerms: ['ManageChannels'],
    async execute(ctx) {
      const { ticket, error } = ticketOf(ctx);
      if (error) return error;

      const target = resolveTarget(ctx.message, ctx.args);
      if (!target.id) return ctx.fail('Membre manquant', 'Mentionne un membre du staff.');

      ticket.claimedBy = target.id;
      db.save();

      return ctx.ok('Ticket transféré', `<@${target.id}> suit maintenant ce ticket.`);
    },
  },
  {
    name: 'ticketrename',
    category: 'tickets',
    description: 'Renommer le salon du ticket',
    usage: '+ticketrename <nom>',
    userPerms: ['ManageChannels'],
    botPerms: ['ManageChannels'],
    async execute(ctx) {
      const { error } = ticketOf(ctx);
      if (error) return error;

      const name = tickets.sanitize(ctx.args.join('-'));
      if (!name) return ctx.fail('Nom invalide', 'Donne un nom simple, sans caractères spéciaux.');

      await ctx.channel.setName(`ticket-${name}`).catch(() => null);
      return ctx.ok('Ticket renommé', `Nouveau nom : ${name}.`);
    },
  },
  {
    name: 'ticketcloseall',
    category: 'tickets',
    description: 'Fermer tous les tickets ouverts',
    usage: '+ticketcloseall confirmer',
    userPerms: ['ManageChannels'],
    botPerms: ['ManageChannels'],
    async execute(ctx) {
      if (!isStaff(ctx.member)) return ctx.fail('Réservé au staff', 'Cette commande est réservée au support.');

      if ((ctx.args[0] ?? '').toLowerCase() !== 'confirmer') {
        return ctx.warn('Confirmation requise', 'Écris `+ticketcloseall confirmer`.');
      }

      const ids = Object.keys(ctx.cfg.tickets.open ?? {});
      if (!ids.length) return ctx.info('Aucun ticket', 'Il n’y a rien à fermer.');

      let closed = 0;
      for (const id of ids.slice(0, 25)) {
        const ticket = ctx.cfg.tickets.open[id];
        const channel =
          ctx.guild.channels.cache.get(id) ??
          (await ctx.guild.channels.fetch(id).catch(() => null));

        if (!channel) {
          delete ctx.cfg.tickets.open[id];
          continue;
        }

        await tickets
          .closeTicket({ channel, ticket, config: ctx.cfg, closedBy: ctx.author, reason: 'Fermeture globale' })
          .catch(() => null);
        closed += 1;
      }

      db.save();
      return ctx.ok('Tickets fermés', `${closed} ticket(s) fermé(s).`);
    },
  },
  {
    name: 'ticketblacklist',
    category: 'tickets',
    description: 'Bloquer ou débloquer un membre des tickets',
    usage: '+ticketblacklist <membre|remove <membre>|list>',
    userPerms: ['ManageChannels'],
    async execute(ctx) {
      if (!isStaff(ctx.member)) return ctx.fail('Réservé au staff', 'Cette commande est réservée au support.');

      const config = ctx.cfg;
      if (!Array.isArray(config.tickets.blacklist)) config.tickets.blacklist = [];

      const action = (ctx.args[0] ?? '').toLowerCase();

      if (!action || action === 'list' || action === 'liste') {
        const entries = config.tickets.blacklist.map((id) => `<@${id}>`).join(' · ');
        return ctx.info('Membres bloqués des tickets', null, [{ name: 'Liste', value: entries || '—' }]);
      }

      const remove = action === 'remove' || action === 'retirer';
      const target = resolveTarget(ctx.message, remove ? ctx.args.slice(1) : ctx.args);
      if (!target.id) return ctx.fail('Membre manquant', 'Mentionne un membre.');

      if (remove) {
        const before = config.tickets.blacklist.length;
        config.tickets.blacklist = config.tickets.blacklist.filter((id) => id !== target.id);
        if (config.tickets.blacklist.length === before) return ctx.info('Pas bloqué', `<@${target.id}> peut ouvrir un ticket.`);
        db.save();
        return ctx.ok('Membre débloqué', `<@${target.id}> peut ouvrir un ticket.`);
      }

      if (config.tickets.blacklist.includes(target.id)) {
        return ctx.info('Déjà bloqué', `<@${target.id}> ne peut pas ouvrir de ticket.`);
      }

      config.tickets.blacklist.push(target.id);
      db.save();
      return ctx.ok('Membre bloqué', `<@${target.id}> ne peut plus ouvrir de ticket.`);
    },
  },
  {
    name: 'ticketstats',
    category: 'tickets',
    description: 'Afficher les chiffres des tickets',
    usage: '+ticketstats',
    userPerms: ['ManageChannels'],
    async execute(ctx) {
      if (!isStaff(ctx.member)) return ctx.fail('Réservé au staff', 'Cette commande est réservée au support.');

      const config = ctx.cfg;
      const open = Object.values(config.tickets.open ?? {});
      const notes = config.tickets.ratings?.entries ?? [];
      const average = notes.length
        ? (notes.reduce((sum, entry) => sum + Number(entry.value || 0), 0) / notes.length).toFixed(1)
        : '—';

      return ctx.info('Tickets', null, [
        { name: 'Ouverts', value: `${open.length}` },
        { name: 'Créés', value: `${config.tickets.counter}` },
        { name: 'Notes', value: `${average} (${notes.length})` },
        { name: 'Bloqués', value: `${(config.tickets.blacklist ?? []).length}` },
      ]);
    },
  },
];
