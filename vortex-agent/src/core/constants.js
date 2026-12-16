'use strict';

// Blanc : couleur unique de tous les panneaux et embeds du bot.
const WHITE = 0xffffff;
const PREFIX = process.env.PREFIX || '+';

const COLORS = {
  base: WHITE,
  primary: WHITE,
  info: WHITE,
  success: WHITE,
  warning: WHITE,
  error: WHITE,
  security: WHITE,
  ticket: WHITE,
  muted: WHITE,
  boost: WHITE,
};

const ICONS = {
  dot: '·',
  arrow: '›',
  star: '★',
  emptyStar: '☆',
};

const CATEGORIES = [
  { id: 'general', label: 'Général', description: 'Aide, informations et préfixe' },
  { id: 'moderation', label: 'Modération', description: 'Sanctions, salons et historique' },
  { id: 'tickets', label: 'Tickets', description: 'Support, panneaux et transcriptions' },
  { id: 'config', label: 'Configuration', description: 'Journaux, accueil, rôles et automatisations' },
  { id: 'music', label: 'Musique', description: 'Lecture vocale et file d’attente' },
  { id: 'owner', label: 'Propriétaire', description: 'Outils réservés aux propriétaires' },
];

// Journal : un salon dédié par type d'événement.
const LOG_TYPES = {
  messages: { label: 'Messages', description: 'Messages supprimés et modifiés', icon: '✎' },
  members: { label: 'Membres', description: 'Arrivées, départs, rôles et pseudonymes', icon: '⇄' },
  moderation: { label: 'Modération', description: 'Sanctions et avertissements', icon: '⚖' },
  voice: { label: 'Vocal', description: 'Connexions et déconnexions vocales', icon: '◉' },
  server: { label: 'Serveur', description: 'Salons, rôles et modifications du serveur', icon: '⬢' },
  tickets: { label: 'Tickets', description: 'Ouvertures et fermetures des tickets', icon: '✉' },
  security: { label: 'Sécurité', description: 'Filtres automatiques et mots interdits', icon: '⛨' },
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
  WHITE,
  COLORS,
  ICONS,
  CATEGORIES,
  LOG_TYPES,
  LOG_TYPE_LIST,
  SANCTION_LABELS,
};
