'use strict';

const { ButtonStyle } = require('discord.js');
const db = require('./database');
const comp = require('./components');
const { COLORS } = require('./constants');
const { formatTimestamp } = require('./duration');
const { pickWinners } = require('./helpers');

const timers = new Map();

function getGiveaway(guildId, giveawayId) {
  const config = db.getGuild(guildId);
  return config.giveaways.entries.find((entry) => entry.id === giveawayId) ?? null;
}

function buildPanel(giveaway, { disabled = false } = {}) {
  const participants = new Set(giveaway.participants ?? []);
  const status = giveaway.ended
    ? giveaway.winners?.length
      ? `Terminé - gagnant(s) : ${giveaway.winners.map((id) => `<@${id}>`).join(', ')}`
      : 'Terminé - aucun participant'
    : `Fin ${formatTimestamp(giveaway.endsAt, 'R')}`;

  return comp.panel({
    title: 'Concours',
    body: `**Prix**\n${giveaway.prize}\n\n**Gagnants**\n${giveaway.winnerCount}\n\n**Statut**\n${status}`,
    fields: [{ name: 'Participants', value: String(participants.size) }],
    rows: [
      comp.row(
        comp.button(`gw:enter:${giveaway.id}`, 'Participer', ButtonStyle.Success, { disabled }),
      ),
    ],
    footer: `Concours ${giveaway.id} - organisé par ${giveaway.hostTag ?? 'un membre'}`,
    color: COLORS.base,
  });
}

async function resolveChannel(client, guildId, channelId) {
  const guild = client.guilds.cache.get(guildId) ?? (await client.guilds.fetch(guildId).catch(() => null));
  if (!guild) return null;
  return guild.channels.cache.get(channelId) ?? (await guild.channels.fetch(channelId).catch(() => null));
}

async function endGiveaway(client, guildId, giveawayId, { reroll = false } = {}) {
  const config = db.getGuild(guildId);
  const giveaway = getGiveaway(guildId, giveawayId);
  if (!giveaway) return { ok: false, message: 'Concours introuvable.' };

  if (!reroll) {
    if (giveaway.ended) return { ok: false, message: 'Ce concours est déjà terminé.' };
    giveaway.ended = true;
    giveaway.endedAt = Date.now();
  } else if (!giveaway.ended) {
    return { ok: false, message: 'Le concours doit être terminé avant de pouvoir relancer le tirage.' };
  }

  const previousWinners = new Set(reroll ? giveaway.winners ?? [] : []);
  const pool = [...new Set(giveaway.participants ?? [])].filter((id) => !previousWinners.has(id));
  const winners = pickWinners(pool, Math.max(1, Number(giveaway.winnerCount) || 1));

  giveaway.winners = reroll ? winners : winners;
  db.save();

  const channel = await resolveChannel(client, guildId, giveaway.channelId);
  if (!channel?.isSendable?.()) return { ok: true, winners, message: 'Concours terminé, salon introuvable.' };

  await channel
    .send(
      comp.payload(
        comp.panel({
          title: reroll ? 'Nouveau tirage' : 'Concours terminé',
          body: winners.length
            ? `**Prix**\n${giveaway.prize}\n\n**Gagnant(s)**\n${winners.map((id) => `<@${id}>`).join(', ')}`
            : `**Prix**\n${giveaway.prize}\n\nAucun participant n’a été enregistré.`,
          footer: `Concours ${giveaway.id}`,
          color: COLORS.base,
        }),
      ),
    )
    .catch(() => null);

  if (giveaway.messageId) {
    const message = await channel.messages.fetch(giveaway.messageId).catch(() => null);
    if (message) {
      await message
        .edit({ components: [buildPanel(giveaway, { disabled: true })] })
        .catch(() => null);
    }
  }

  return { ok: true, winners };
}

function schedule(client, guildId, giveaway) {
  clearTimeout(timers.get(giveaway.id));
  const delay = Math.max(0, giveaway.endsAt - Date.now());
  if (delay > 2_000_000_000) return;

  const timer = setTimeout(() => {
    timers.delete(giveaway.id);
    endGiveaway(client, guildId, giveaway.id).catch(() => null);
  }, delay);

  timer.unref?.();
  timers.set(giveaway.id, timer);
}

function armAll(client) {
  for (const guild of client.guilds.cache.values()) {
    const config = db.getGuild(guild.id);
    for (const giveaway of config.giveaways.entries) {
      if (!giveaway.ended) schedule(client, guild.id, giveaway);
    }
  }
}

module.exports = {
  getGiveaway,
  buildPanel,
  endGiveaway,
  schedule,
  armAll,
};