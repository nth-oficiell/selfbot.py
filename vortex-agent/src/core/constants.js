'use strict';

// Gris Discord : le fond des salons (#313338), pour des panneaux discrets
// qui se fondent dans le thème sombre.
const DISCORD_GRAY = 0x313338;
const PREFIX = process.env.PREFIX || '+';

const COLORS = {
  base: DISCORD_GRAY,
  primary: DISCORD_GRAY,
  info: DISCORD_GRAY,
  success: DISCORD_GRAY,
  warning: DISCORD_GRAY,
  error: DISCORD_GRAY,
  security: DISCORD_GRAY,
  ticket: DISCORD_GRAY,
  muted: DISCORD_GRAY,
  boost: DISCORD_GRAY,
};

const ICONS = {
  dot: '·',
  arrow: '›',
  star: '★',
  emptyStar: '☆',
};

const CATEGORIES = [
  { id: 'general', label: 'Général', description: 'Aide et informations' },
  { id: 'moderation', label: 'Modération', description: 'Sanctions, salons, historique' },
  { id: 'tickets', label: 'Tickets', description: 'Support et transcriptions' },
  { id: 'config', label: 'Configuration', description: 'Journaux, accueil, rôles' },
  { id: 'music', label: 'Musique', description: 'Lecture vocale' },
  { id: 'owner', label: 'Propriétaire', description: 'Outils réservés' },
];

// Journal : un salon dédié par type d'événement.
const LOG_TYPES = {
  messages: { label: 'Messages', description: 'Supprimés et modifiés', icon: '✎' },
  members: { label: 'Membres', description: 'Arrivées, départs, rôles', icon: '⇄' },
  moderation: { label: 'Modération', description: 'Sanctions', icon: '⚖' },
  voice: { label: 'Vocal', description: 'Connexions vocales', icon: '◉' },
  server: { label: 'Serveur', description: 'Salons, rôles et serveur', icon: '⬢' },
  tickets: { label: 'Tickets', description: 'Ouvertures et fermetures', icon: '✉' },
  security: { label: 'Sécurité', description: 'Filtres automatiques', icon: '⛨' },
};

const LOG_TYPE_LIST = Object.entries(LOG_TYPES).map(([id, value]) => ({ id, ...value }));

const SANCTION_LABELS = {
  ban: 'Bannissement',
  unban: 'Débannissement',
  kick: 'Expulsion',
  timeout: 'Exclusion temporaire',
  untimeout: 'Fin d’exclusion',
  warn: 'Avertissement',
};

module.exports = {
  PREFIX,
  DISCORD_GRAY,
  COLORS,
  ICONS,
  CATEGORIES,
  LOG_TYPES,
  LOG_TYPE_LIST,
  SANCTION_LABELS,
};
