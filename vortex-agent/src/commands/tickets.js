'use strict';

const tickets = require('../core/tickets');
const { canManageTickets } = require('../core/helpers');

const commands = [
  {
    name: 'ticket',
    category: 'tickets',
    description: 'Ouvrir un ticket ou gérer les panneaux de tickets',
    usage: '+ticket',
    aliases: ['support'],
    async execute(ctx) {
      const config = ctx.cfg;
      const current = tickets.getTicket(ctx.guild.id, ctx.channel.id);
      if (current) return ctx.reply(tickets.buildTicketActions(current));

      if (canManageTickets(ctx.member)) {
        return ctx.reply(tickets.buildStudioRoot(ctx.guild, config));
      }

      try {
        const { channel, ticket } = await tickets.createTicket(ctx.guild, ctx.author, config, null);
        return ctx.ok('Ticket ouvert', `Ton salon privé : <#${channel.id}>.`, [
          { name: 'Ticket', value: `#${ticket.id}` },
          { name: 'Suite', value: 'Décris ta demande dans le salon du ticket.' },
        ]);
      } catch (error) {
        if (['TICKET_BLACKLIST', 'TICKET_MAX_OPEN', 'TICKET_COOLDOWN', 'TICKET_NO_CATEGORY'].includes(error.code)) {
          return ctx.warn('Ouverture impossible', error.message);
        }
        return ctx.fail(
          'Ouverture impossible',
          `Discord a refusé la création du salon.\n\`\`\`${String(error.message).slice(0, 300)}\`\`\``,
        );
      }
    },
  },
];

module.exports = commands;
