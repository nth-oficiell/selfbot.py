'use strict';

const comp = require('./components');
const db = require('./database');
const logs = require('./logs');
const { COLORS } = require('./constants');

function hoursSince(timestamp) {
  return Math.floor((Date.now() - (Number(timestamp) || Date.now())) / 3_600_000);
}

// Rappelle les tickets sans réponse dans leur salon, puis dans le journal.
async function run(client) {
  let reminded = 0;

  for (const guild of client.guilds.cache.values()) {
    const config = db.getGuild(guild.id);
    const settings = config.tickets.reminders;
    if (!settings?.enabled) continue;

    const hours = Math.max(1, Number(settings.hours) || 12);
    const delay = hours * 3_600_000;

    for (const [channelId, ticket] of Object.entries(config.tickets.open ?? {})) {
      const last = config.tickets.lastActivity?.[channelId] ?? ticket.createdAt;
      if (Date.now() - last < delay) continue;
      if (ticket.lastReminderAt && Date.now() - ticket.lastReminderAt < delay) continue;

      const channel =
        guild.channels.cache.get(channelId) ??
        (await guild.channels.fetch(channelId).catch(() => null));

      if (channel?.isSendable?.()) {
        await channel
          .send(
            comp.payload(
              comp.panel({
                eyebrow: 'Rappel',
                title: `Ticket #${ticket.id} sans réponse`,
                body: `Ce ticket attend un message depuis **${hoursSince(last)} heures**.`,
                fields: [
                  { name: 'Membre', value: `<@${ticket.userId}>` },
                  { name: 'Support', value: config.tickets.supportRoleId ? `<@&${config.tickets.supportRoleId}>` : 'Non configuré' },
                ],
                footer: 'Réponds dans ce salon ou ferme le ticket',
                color: COLORS.warning,
              }),
              {
                mentions: {
                  roles: config.tickets.supportRoleId ? [config.tickets.supportRoleId] : [],
                },
              },
            ),
          )
          .catch(() => null);
      }

      ticket.lastReminderAt = Date.now();
      reminded += 1;
    }

    if (reminded) db.save();
  }

  return reminded;
}

module.exports = { run, hoursSince };
