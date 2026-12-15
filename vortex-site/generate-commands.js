'use strict';

/**
 * Régénère public/commands.js depuis le bot, pour que le site ne décrive
 * jamais autre chose que le code réel :
 *   node vortex-site/generate-commands.js
 *
 * Les compteurs affichés dans la page (hero, bande de chiffres, titres) sont
 * remplis au chargement à partir de ces données ; les valeurs écrites en dur
 * dans index.html ne servent que de secours sans JavaScript.
 */

const fs = require('node:fs');
const path = require('node:path');

const botDir = path.resolve(__dirname, '..', 'vortex-agent');
const commandsDir = path.join(botDir, 'src', 'commands');
const { CATEGORIES } = require(path.join(botDir, 'src', 'core', 'constants'));

// Accroche et icône de chaque module : même source que les libellés.
const DETAILS = {
  moderation: {
    blurb: 'Sanctions, historique paginé, notes, verrous de salon et purge ciblée.',
    icon: '<path d="M3 21h10"/><path d="M8.5 17.5L15 11"/><path d="M13 4.5l6.5 6.5"/><path d="M15.5 3l5.5 5.5-2.5 2.5L13 5.5z"/>',
  },
  security: {
    blurb: 'Anti-raid, anti-spam, filtres, gardes avancées et contrôles vérifiables.',
    icon: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-4.5"/>',
  },
  tickets: {
    blurb: 'File d’attente, notes internes, historique, transcription HTML et statistiques de support.',
    icon: '<path d="M4 9V7h16v2a3 3 0 000 6v2H4v-2a3 3 0 000-6z"/><path d="M12 7.5v1.5M12 11v2M12 15v1.5"/>',
  },
  administration: {
    blurb: 'Salons, catégories, rôles, webhooks, invitations, journal d’audit et modèles de configuration.',
    icon: '<path d="M4 7h16M4 12h16M4 17h16"/><circle cx="9" cy="7" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="7" cy="17" r="2"/>',
  },
  automation: {
    blurb: 'Bienvenue, commandes personnalisées, réactions auto, sticky, fils auto et planifications.',
    icon: '<path d="M13 2L4 13h6l-1 9 9-11h-6z"/>',
  },
  general: {
    blurb: 'Aide filtrable, diagnostic du bot et LIA, l’IA intégrée.',
    icon: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 113.5 2.3c-.7.4-1 .9-1 1.7"/><circle cx="12" cy="17" r="0.7" fill="currentColor" stroke="none"/>',
  },
  music: {
    blurb: 'Lecture vocale, file d’attente, paroles et playlists.',
    icon: '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
  },
};

const order = CATEGORIES.map((category) => category.id);
const commands = [];

for (const file of fs.readdirSync(commandsDir).filter((name) => name.endsWith('.js'))) {
  const loaded = require(path.join(commandsDir, file));
  const list = Array.isArray(loaded) ? loaded : loaded.commands || [];

  for (const command of list) {
    if (!command || !command.name) continue;
    const usage = String(command.usage || `+${command.name}`).trim();
    commands.push({
      name: command.name,
      description: command.description || '',
      usage: usage.startsWith('+') ? usage : `+${usage}`,
      category: order.includes(command.category) ? command.category : 'general',
    });
  }
}

commands.sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category) || a.name.localeCompare(b.name));

const modules = CATEGORIES.map(({ id, label }) => {
  const details = DETAILS[id] || { blurb: '', icon: '' };
  return { id, label, blurb: details.blurb, icon: details.icon };
});

const missing = modules.filter((mod) => !DETAILS[mod.id]).map((mod) => mod.id);
if (missing.length) {
  console.warn(`[site] module(s) sans accroche : ${missing.join(', ')}`);
}

const output = [
  '/* Fichier genere par vortex-site/generate-commands.js — ne pas editer a la main. */',
  `window.MODULES = ${JSON.stringify(modules, null, 2)};`,
  `window.COMMANDS = ${JSON.stringify(commands, null, 2)};`,
  `window.SITE_STATS = ${JSON.stringify({ commands: commands.length, modules: modules.length }, null, 2)};`,
  '',
].join('\n');

fs.writeFileSync(path.join(__dirname, 'public', 'commands.js'), output);
console.log(`[site] ${commands.length} commandes, ${modules.length} modules -> public/commands.js`);
