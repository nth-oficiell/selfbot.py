'use strict';

const comp = require('./components');
const { CATEGORIES } = require('./constants');

function buildHelp(client, categoryId, prefix) {
  const selectRow = comp.select(
    'help:select',
    'Choisir une catégorie',
    CATEGORIES.map((category) => ({
      label: category.label,
      value: category.id,
      description: category.description,
    })),
  );

  if (!categoryId || !CATEGORIES.some((category) => category.id === categoryId)) {
    const body = CATEGORIES.map((category) => {
      const commands = client.commands.filter((command) => command.category === category.id);
      return `**${category.label}**\n${commands.map((command) => `\`${prefix}${command.name}\``).join(' ')}`;
    }).join('\n\n');

    return comp.panel({
      title: 'VORTEX AGENT',
      body: `Préfixe : \`${prefix}\`\n\n${body}`,
      footer: `${client.commands.size} commandes disponibles - ${prefix}help <catégorie> pour les détails`,
      rows: [selectRow],
    });
  }

  const category = CATEGORIES.find((entry) => entry.id === categoryId);
  const commands = client.commands.filter((command) => command.category === categoryId);

  const body = commands
    .map((command) => {
      const lines = [`**${prefix}${command.name}**`, command.description];
      if (command.usage) lines.push(`\`${command.usage}\``);
      return lines.join('\n');
    })
    .join('\n\n');

  return comp.panel({
    title: category.label,
    body: body || 'Aucune commande dans cette catégorie.',
    footer: `${commands.size} commandes - ${category.description}`,
    rows: [selectRow],
  });
}

module.exports = { buildHelp };