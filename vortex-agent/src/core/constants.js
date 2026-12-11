'use strict';

// Palette violette unifiée : une seule teinte, plusieurs niveaux.
// Les écarts de luminosité servent à distinguer le type de message.
const PREFIX = process.env.PREFIX || '+';

const COLORS = {
  base: 0x5b21b6,
  primary: 0x7c3aed,
  info: 0x7c3aed,
  success: 0x8b5cf6,
  warning: 0xa78bfa,
  error: 0x3b0764,
  security: 0x6d28d9,
  ticket: 0x9333ea,
  muted: 0x4c1d95,
  boost: 0xc084fc,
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
  { id: 'administration', label: 'Administration', description: 'Configuration et outils serveur' },
  { id: 'automation', label: 'Automatisation', description: 'Messages, rôles et réponses automatiques' },
  { id: 'utilities', label: 'Utilitaires', description: 'Aide et informations' },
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
  COLORS,
  ICONS,
  CATEGORIES,
  LOG_TYPES,
  LOG_TYPE_LIST,
  SANCTION_LABELS,
  INVITE_PATTERN,
  LINK_PATTERN,
};
