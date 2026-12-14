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
      label: `${category.label} · ${commandsOf(client, category.id).size}`,
      value: category.id,
      description: category.description,
    })),
  );
}

function buildOverview(client, prefix, intro) {
  return comp.panel({
    body:
      `**${client.commands.size} commandes** · préfixe \`${prefix}\`` +
      (intro ? `\n${String(intro).slice(0, 300)}` : ''),
    rows: [selectRow(client)],
    color: COLORS.primary,
  });
}

function buildCategory(client, categoryId, prefix) {
  const category = CATEGORIES.find((entry) => entry.id === categoryId);
  if (!category) return buildOverview(client, prefix);

  const commands = commandsOf(client, categoryId);
  const names = [...commands.values()].map((command) => `\`${prefix}${command.name}\``).join(' ');

  return comp.panel({
    body: `**${category.label}** · ${commands.size}\n${names || '—'}`,
    rows: [selectRow(client)],
    color: COLORS.primary,
  });
}

function buildAll(client, prefix) {
  const body = CATEGORIES.map((category) => {
    const names = [...commandsOf(client, category.id).values()]
      .map((command) => `\`${prefix}${command.name}\``)
      .join(' ');
    return `**${category.label}** ${names}`;
  }).join('\n\n');

  return comp.panel({
    body: body.slice(0, 3800),
    color: COLORS.primary,
  });
}

function buildHelp(client, categoryId, prefix, intro) {
  if (!categoryId || !CATEGORIES.some((category) => category.id === categoryId)) {
    return buildOverview(client, prefix, intro);
  }

  return buildCategory(client, categoryId, prefix);
}

module.exports = {
  buildHelp,
  buildAll,
};
