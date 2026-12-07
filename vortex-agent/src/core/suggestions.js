'use strict';

const { ButtonStyle } = require('discord.js');
const comp = require('./components');
const { formatTimestamp } = require('./duration');
const { cut } = require('./helpers');

const STATUS_LABELS = {
  open: 'En attente',
  accepted: 'Acceptée',
  denied: 'Refusée',
};

function getSuggestion(guildId, suggestionId) {
  // Import local pour éviter un cycle de dépendances au chargement.
  const db = require('./database');
  const config = db.getGuild(guildId);
  return config.suggestions.items.find((item) => item.id === suggestionId) ?? null;
}

function buildPanel(suggestion) {
  const up = suggestion.up?.length ?? 0;
  const down = suggestion.down?.length ?? 0;
  const status = STATUS_LABELS[suggestion.status] ?? suggestion.status;

  return comp.panel({
    title: `Suggestion #${suggestion.id}`,
    body: suggestion.content,
    fields: [
      { name: 'Auteur', value: `<@${suggestion.authorId}>` },
      { name: 'Votes', value: `Pour : ${up} - Contre : ${down}` },
      { name: 'Statut', value: status },
      { name: 'Date', value: formatTimestamp(suggestion.createdAt) },
    ],
    rows: [
      comp.row(
        comp.button(`sug:up:${suggestion.id}`, 'Pour', ButtonStyle.Success),
        comp.button(`sug:down:${suggestion.id}`, 'Contre', ButtonStyle.Danger),
        comp.button(`sug:accept:${suggestion.id}`, 'Accepter', ButtonStyle.Primary),
        comp.button(`sug:deny:${suggestion.id}`, 'Refuser', ButtonStyle.Secondary),
      ),
    ],
    footer: cut(`Auteur ${suggestion.authorTag}`, 120),
    color: suggestion.status === 'accepted' ? 0xa78bfa : suggestion.status === 'denied' ? 0x6d28d9 : 0x8b5cf6,
  });
}

module.exports = {
  getSuggestion,
  buildPanel,
  STATUS_LABELS,
};