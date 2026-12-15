'use strict';

// Gris classique Discord : une seule couleur pour tous les panneaux.
const GRAY = 0x99aab5;
const PREFIX = process.env.PREFIX || '+';

const COLORS = {
  base: GRAY,
  primary: GRAY,
  info: GRAY,
  success: GRAY,
  warning: GRAY,
  error: GRAY,
  security: GRAY,
  ticket: GRAY,
  muted: GRAY,
  boost: GRAY,
};

// Symboles typographiques discrets : pas d'émojis surchargés.
const ICONS = {
  dot: '·',
  arrow: '▸',
  check: '✓',
  cross: '✕',
  warn: '!',
  spark: '✦',
  star: '★',
  emptyStar: '☆',
};

const CATEGORIES = [
  { id: 'moderation', label: 'Modération', description: 'Sanctions, salons et historique' },
  { id: 'security', label: 'Sécurité', description: 'Anti-raid, filtres et automatisations' },
  { id: 'tickets', label: 'Tickets', description: 'Support, notes et transcriptions' },
  { id: 'administration', label: 'Administration', description: 'Configuration et gestion du serveur' },
  { id: 'automation', label: 'Automatisation', description: 'Messages, rôles et réponses automatiques' },
  { id: 'general', label: 'Général', description: 'Aide, diagnostic et LIA' },
  { id: 'music', label: 'Musique', description: 'Lecture vocale et file d’attente' },
];

// Journal : un salon dédié par type d'événement.
const LOG_TYPES = {
  messages: { label: 'Messages', description: 'Messages supprimés et modifiés', icon: '✎' },
  voice: { label: 'Vocal', description: 'Connexions et déconnexions vocales', icon: '◉' },
  roles: { label: 'Rôles', description: 'Modifications des rôles', icon: '◆' },
  channels: { label: 'Salons', description: 'Créations et suppressions de salons', icon: '▤' },
  nicknames: { label: 'Pseudonymes', description: 'Changements de pseudonymes', icon: '✐' },
  members: { label: 'Membres', description: 'Arrivées et départs', icon: '⇄' },
  server: { label: 'Serveur', description: 'Modifications importantes du serveur', icon: '⬢' },
  commands: { label: 'Commandes', description: 'Historique des commandes utilisées', icon: '›' },
  invites: { label: 'Invitations', description: 'Invitations créées et invitations utilisées', icon: '↗' },
  moderation: { label: 'Sanctions', description: 'Sanctions, avertissements et modération', icon: '⚖' },
  tickets: { label: 'Tickets', description: 'Ouvertures, fermetures et notes du support', icon: '✉' },
  automod: { label: 'AutoMod', description: 'Filtres automatiques et mots interdits', icon: '⛨' },
};

const LOG_TYPE_LIST = Object.entries(LOG_TYPES).map(([id, value]) => ({ id, ...value }));

const SANCTION_LABELS = {
  ban: 'Bannissement',
  unban: 'Débannissement',
  kick: 'Expulsion',
  timeout: 'Exclusion temporaire',
  untimeout: 'Fin d’exclusion',
  warn: 'Avertissement',
  automod: 'Modération automatique',
};

const INVITE_PATTERN = /(?:discord\.gg|discord(?:app)?\.com\/invite|discord\.me)\/([a-z0-9-]{2,})/gi;
const LINK_PATTERN = /https?:\/\/[^\s<>]+/gi;

module.exports = {
  PREFIX,
  GRAY,
  COLORS,
  ICONS,
  CATEGORIES,
  LOG_TYPES,
  LOG_TYPE_LIST,
  SANCTION_LABELS,
  INVITE_PATTERN,
  LINK_PATTERN,
};
