'use strict';

const comp = require('../core/components');
const db = require('../core/database');
const ratings = require('../core/ratings');
const { COLORS } = require('../core/constants');

function hoursLabel(value) {
  return `${value} heure(s)`;
}

const commands = [
  {
    name: 'ratings',
    category: 'tickets',
    description: 'Notes du support données par les membres',
    userPerms: ['ManageMessages'],
    usage: '+ratings | +ratings on|off | +ratings clear',
    async execute(ctx) {
      const config = ctx.cfg;
      const action = (ctx.args[0] ?? '').toLowerCase();

      if (action === 'on' || action === 'off') {
        config.tickets.ratings.enabled = action === 'on';
        db.save();
        return ctx.ok(
          action === 'on' ? 'Notes activées' : 'Notes désactivées',
          action === 'on'
            ? 'Chaque membre reçoit un message privé après la fermeture de son ticket.'
            : 'Plus aucune demande de note ne sera envoyée.',
        );
      }

      if (action === 'clear') {
        config.tickets.ratings.counter = 0;
        config.tickets.ratings.entries = [];
        config.tickets.ratings.pending = {};
        db.save();
        return ctx.ok('Notes réinitialisées', 'Les notes enregistrées ont été effacées.');
      }

      const data = ratings.stats(config);
      const bars = data.counts.map((entry) => `${comp.stars(entry.stars)} ${comp.bar(entry.count, Math.max(1, data.total), 8)} ${entry.count}`);

      return ctx.reply(
        comp.panel({
          eyebrow: 'Support',
          title: 'Notes des membres',
          body: data.total
            ? `Moyenne : **${data.average.toFixed(2)}/5** ${comp.stars(data.average)}`
            : 'Aucune note enregistrée pour le moment.',
          fields: [
            { name: 'Répartition', value: bars.join('\n') || '—' },
            { name: 'Dernières notes', value: (data.entries.slice(-5).reverse().map((entry) => `${comp.stars(entry.stars)} · ${comp.note(`ticket #${entry.ticketId} · <@${entry.userId}>`)}`).join('\n') || '—') },
            { name: 'État', value: config.tickets.ratings.enabled ? 'Activées' : 'Désactivées' },
          ],
          footer: '+ratings on|off · +ratings clear',
          color: COLORS.ticket,
        }),
      );
    },
  },
  {
    name: 'ticketreminder',
    category: 'tickets',
    description: 'Rappels pour les tickets sans réponse',
    userPerms: ['ManageGuild'],
    usage: '+ticketreminder <on|off|heures <nombre>|status|run>',
    async execute(ctx) {
      const config = ctx.cfg;
      const settings = config.tickets.reminders;
      const action = (ctx.args[0] ?? '').toLowerCase();

      if (action === 'on' || action === 'off') {
        settings.enabled = action === 'on';
        db.save();
        return ctx.ok(
          action === 'on' ? 'Rappels activés' : 'Rappels désactivés',
          action === 'on'
            ? `Un ticket sans réponse reçoit un rappel toutes les ${hoursLabel(settings.hours)}.`
            : 'Les tickets silencieux ne déclencheront plus de rappel.',
        );
      }

      if (action === 'heures' || action === 'hours') {
        const value = Number(ctx.args[1]);
        if (!Number.isFinite(value) || value < 1 || value > 168) {
          return ctx.fail('Durée invalide', 'Choisis un nombre d’heures entre 1 et 168.');
        }
        settings.hours = Math.round(value);
        save(ctx);
        return ctx.ok('Délai mis à jour', `Rappel après ${hoursLabel(settings.hours)} sans réponse.`);
      }

      if (action === 'run') {
        const count = await require('../core/reminders').run(ctx.client);
        return ctx.ok('Vérification terminée', `${count} rappel(s) envoyé(s).`);
      }

      const open = Object.values(config.tickets.open).length;
      return ctx.reply(
        comp.panel({
          eyebrow: 'Support',
          title: 'Rappels des tickets',
          body: settings.enabled
            ? `Un rappel part quand un ticket reste sans réponse pendant **${hoursLabel(settings.hours)}**.`
            : 'Les rappels sont désactivés.',
          fields: [
            { name: 'Tickets ouverts', value: String(open) },
            { name: 'État', value: settings.enabled ? 'Activés' : 'Désactivés' },
          ],
          footer: '+ticketreminder heures 12',
          color: COLORS.ticket,
        }),
      );
    },
  },
];

function save(ctx) {
  db.save();
}

module.exports = commands;
