'use strict';

/**
 * Régénère public/commands.js depuis le bot, pour que le site ne décrive
 * jamais autre chose que le code réel :
 *   node vortex-site/generate-commands.js
 */

const fs = require('node:fs');
const path = require('node:path');

const botDir = path.resolve(__dirname, '..', 'vortex-agent');
const commandsDir = path.join(botDir, 'src', 'commands');
const { CATEGORIES } = require(path.join(botDir, 'src', 'core', 'constants'));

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
      category: order.includes(command.category) ? command.category : 'utilities',
    });
  }
}

commands.sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category) || a.name.localeCompare(b.name));

const modules = CATEGORIES.map(({ id, label, description }) => ({ id, label, description }));

const output = [
  '/* Fichier genere par vortex-site/generate-commands.js — ne pas editer a la main. */',
  `window.MODULES = ${JSON.stringify(modules, null, 2)};`,
  `window.COMMANDS = ${JSON.stringify(commands, null, 2)};`,
  '',
].join('\n');

fs.writeFileSync(path.join(__dirname, 'public', 'commands.js'), output);
console.log(`[site] ${commands.length} commandes, ${modules.length} modules -> public/commands.js`);
