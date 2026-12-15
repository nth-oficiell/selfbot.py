'use strict';

const comp = require('../core/components');
const db = require('../core/database');
const { COLORS } = require('../core/constants');
const { parseDuration, formatDuration, formatTimestamp } = require('../core/duration');
const { cut } = require('../core/helpers');

const MAX_DELAY = 30 * 24 * 60 * 60 * 1000;
const MAX_TIMEOUT = 2_147_000_000;
const timers = new Map();

async function deliver(client, guildId, id) {
  const config = db.getGuild(guildId);
  const entry = (config.reminders ?? []).find((item) => item.id === id);
  if (!entry) return;

  config.reminders = config.reminders.filter((item) => item.id !== id);
  db.save();

  const channel = await client.channels.fetch(entry.channelId).catch(() => null);
  if (!channel?.isSendable?.()) return;

  await channel
    .send(
      comp.payload(
        comp.panel({
          eyebrow: 'Rappel',
          title: entry.text.slice(0, 90),
          body: entry.text,
          fields: [{ name: 'Demandé par', value: `<@${entry.userId}>` }],
          footer: `Programmé pour ${formatTimestamp(entry.at)}`,
          color: COLORS.primary,
        }),
      ),
    )
    .catch(() => null);
}

function schedule(client, guildId, entry) {
  if (timers.has(entry.id)) clearTimeout(timers.get(entry.id));

  const arm = () => {
    const delay = entry.at - Date.now();
    if (delay <= 0) {
      timers.delete(entry.id);
      deliver(client, guildId, entry.id).catch(() => null);
      return;
    }

    const wait = Math.min(delay, MAX_TIMEOUT);
    timers.set(
      entry.id,
      setTimeout(() => {
        if (Date.now() < entry.at) arm();
        else {
          timers.delete(entry.id);
          deliver(client, guildId, entry.id).catch(() => null);
        }
      }, wait),
    );
  };

  arm();
}

function resume(client) {
  for (const guild of client.guilds.cache.values()) {
    const config = db.getGuild(guild.id);
    for (const entry of config.reminders ?? []) schedule(client, guild.id, entry);
  }
}

const commands = [
  {
    name: 'reminder',
    category: 'automation',
    description: 'Programmer un rappel dans un salon',
    usage: '+reminder <durée> <texte> | +reminder list | +reminder remove <id>',
    async execute(ctx) {
      const action = (ctx.args[0] || '').toLowerCase();
      const config = ctx.cfg;

      if (!ctx.args.length) {
        return ctx.info('Rappels', 'Je préviens le salon à l’heure choisie.', [
          { name: 'Créer', value: '`+reminder 2h Vérifier les tickets`' },
          { name: 'Consulter', value: '`+reminder list`' },
          { name: 'Retirer', value: '`+reminder remove <id>`' },
          { name: 'Limite', value: '30 jours maximum' },
        ]);
      }

      if (action === 'list' || action === 'liste') {
        const entries = (config.reminders ?? []).sort((a, b) => a.at - b.at).slice(0, 15);
        if (!entries.length) return ctx.info('Aucun rappel', 'Ce serveur n’a aucun rappel programmé.');

        const body = entries
          .map((entry) => `**#${entry.id}** ${formatTimestamp(entry.at, 'R')}\n-# <#${entry.channelId}> · ${cut(entry.text, 80)}`)
          .join('\n');

        return ctx.info('Rappels programmés', body.slice(0, 3400), [
          { name: 'Total', value: `${(config.reminders ?? []).length}` },
        ]);
      }

      if (action === 'remove' || action === 'supprimer') {
        const id = Number.parseInt(ctx.args[1], 10);
        const entries = config.reminders ?? [];
        const entry = entries.find((item) => item.id === id);
        if (!entry) return ctx.fail('Rappel introuvable', 'Vérifie la liste avec `+reminder list`.');

        config.reminders = entries.filter((item) => item.id !== id);
        db.save();
        if (timers.has(id)) {
          clearTimeout(timers.get(id));
          timers.delete(id);
        }

        return ctx.ok('Rappel retiré', `Le rappel #${id} est supprimé.`);
      }

      const duration = parseDuration(ctx.args[0]);
      if (!duration) {
        return ctx.fail('Durée invalide', 'Exemple : `+reminder 1h30 Vérifier les tickets`.');
      }
      if (duration > MAX_DELAY) {
        return ctx.fail('Durée trop longue', 'La durée maximale d’un rappel est de 30 jours.');
      }

      const text = ctx.args.slice(1).join(' ').trim();
      if (!text) {
        return ctx.fail('Texte manquant', 'Ajoute le texte du rappel : `+reminder 1h Penser à fermer les tickets`.');
      }

      config.remindersCounter = (config.remindersCounter ?? 0) + 1;
      const entry = {
        id: config.remindersCounter,
        userId: ctx.author.id,
        channelId: ctx.channel.id,
        text: cut(text, 1000),
        at: Date.now() + duration,
        createdAt: Date.now(),
      };

      config.reminders = config.reminders ?? [];
      config.reminders.push(entry);
      db.save();
      schedule(ctx.client, ctx.guild.id, entry);

      return ctx.ok('Rappel programmé', null, [
        { name: 'Identifiant', value: `#${entry.id}` },
        { name: 'Dans', value: formatDuration(duration) },
        { name: 'Date', value: formatTimestamp(entry.at) },
        { name: 'Salon', value: `<#${ctx.channel.id}>` },
      ]);
    },
  },
];

module.exports = commands;
module.exports.resume = resume;
