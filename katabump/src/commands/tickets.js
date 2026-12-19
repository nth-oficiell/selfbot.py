'use strict';

const comp = require('../core/components');
const tickets = require('../core/tickets');
const { canManageStudio } = require('../core/helpers');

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

      if (canManageStudio(ctx.member)) {
        return ctx.reply(tickets.buildStudioRoot(ctx.guild, config));
      }

      try {
        const { channel, ticket } = await tickets.createTicket(ctx.guild, ctx.author, config, null);
        return ctx.ok('Ticket ouvert', `<#${channel.id}>`, [{ name: 'Ticket', value: comp.code(`#${ticket.id}`) }]);
      } catch (error) {
        if (['TICKET_BLACKLIST', 'TICKET_MAX_OPEN', 'TICKET_COOLDOWN', 'TICKET_NO_CATEGORY'].includes(error.code)) {
          return ctx.warn('Ouverture impossible', error.message);
        }
        return ctx.fail('Ouverture impossible', `Discord a refusé : ${comp.code(String(error.message).slice(0, 200))}`);
      }
    },
  },
];

module.exports = commands;
