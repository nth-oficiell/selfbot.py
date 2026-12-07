'use strict';

const PREFIX = process.env.PREFIX || '+';

// Palette entièrement violette : les niveaux de luminosité distinguent
// les panneaux de succès, d'erreur, d'avertissement et de sécurité.
const COLORS = {
  base: 0x5b21b6,
  primary: 0x8b5cf6,
  success: 0xa78bfa,
  error: 0x6d28d9,
  warning: 0xc4b5fd,
  security: 0x7c3aed,
  ticket: 0x9333ea,
};

const CATEGORIES = [
  { id: 'moderation', label: 'Modération', description: 'Sanctions, salons et historique' },
  { id: 'security', label: 'Sécurité', description: 'Anti-raid, anti-spam, automatisations' },
  { id: 'tickets', label: 'Tickets', description: 'Support et transcriptions' },
  { id: 'administration', label: 'Administration', description: 'Configuration et outils serveur' },
  { id: 'automation', label: 'Automatisation', description: 'Messages, rôles et réponses automatiques' },
  { id: 'utilities', label: 'Utilitaires', description: 'Aide et informations' },
];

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
  CATEGORIES,
  SANCTION_LABELS,
  INVITE_PATTERN,
  LINK_PATTERN,
};
