'use strict';

const comp = require('./components');
const { CATEGORIES, COLORS } = require('./constants');

function commandsOf(client, categoryId) {
  return client.commands.filter((command) => command.category === categoryId);
}

function selectRow(client) {
  return comp.select(
    'help:select',
    'Choisir une catégorie',
    CATEGORIES.map((category) => ({
      label: `${category.label} (${commandsOf(client, category.id).size})`,
      value: category.id,
      description: category.description,
    })),
  );
}

function buildOverview(client, prefix) {
  const body = CATEGORIES.map((category) => {
    const commands = commandsOf(client, category.id);
    return `**${category.label}** - ${commands.size} commande(s)\n${category.description}`;
  }).join('\n\n');

  return comp.panel({
    title: 'VORTEX AGENT',
    body: body.slice(0, 3900),
    footer: `${client.commands.size} commandes - préfixe ${prefix} - \`${prefix}help <catégorie|commande>\``,
    rows: [selectRow(client)],
    color: COLORS.primary,
  });
}

function buildCategory(client, categoryId, prefix) {
  const category = CATEGORIES.find((entry) => entry.id === categoryId);
  if (!category) return buildOverview(client, prefix);

  const commands = commandsOf(client, categoryId);
  const body = commands
    .map((command) => {
      const usage = command.usage ? `\n\`${command.usage}\`` : '';
      return `**${prefix}${command.name}** - ${command.description}${usage}`;
    })
    .join('\n\n');

  return comp.panel({
    title: `${category.label} - ${commands.size} commande(s)`,
    body: (body || 'Aucune commande dans cette catégorie.').slice(0, 3900),
    footer: `\`${prefix}help <commande>\` pour une fiche détaillée`,
    rows: [selectRow(client)],
    color: COLORS.primary,
  });
}

function buildAll(client, prefix) {
  const body = CATEGORIES.map((category) => {
    const commands = commandsOf(client, category.id);
    return `## ${category.label}\n${commands.map((command) => `\`${prefix}${command.name}\``).join(' ')}`;
  }).join('\n\n');

  return comp.panel({
    title: 'Toutes les commandes',
    body: body.slice(0, 3900),
    footer: `${client.commands.size} commandes - \`${prefix}help <commande>\` pour le détail`,
    color: COLORS.primary,
  });
}

function buildHelp(client, categoryId, prefix) {
  if (!categoryId || !CATEGORIES.some((category) => category.id === categoryId)) {
    return buildOverview(client, prefix);
  }

  return buildCategory(client, categoryId, prefix);
}

module.exports = {
  buildHelp,
  buildAll,
};
