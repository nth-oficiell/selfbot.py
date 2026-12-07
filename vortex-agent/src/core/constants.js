'use strict';

const PREFIX = process.env.PREFIX || '+';

const COLORS = {
  base: 0x2b2d31,
  primary: 0x5865f2,
  success: 0x57f287,
  error: 0xed4245,
  warning: 0xfee75c,
  security: 0x9b59b6,
  ticket: 0x2ecc71,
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