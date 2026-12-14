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
  const lines = CATEGORIES.map((category) => {
    const commands = commandsOf(client, category.id);
    return `**${category.label}** ${comp.note(`${commands.size} commande(s) · ${category.description}`)}`;
  });

  return comp.panel({
    eyebrow: 'Centre d’aide',
    title: 'VORTEX AGENT',
    subtitle: `${client.commands.size} commandes · préfixe ${prefix}`,
    body:
      (intro ? `${String(intro).slice(0, 1500)}\n\n` : '') +
      'Choisis une catégorie dans le menu ou écris `' + prefix + 'help <commande>` pour voir le détail d’une commande.',
    fields: [{ name: 'Catégories', value: lines.join('\n') }],
    rows: [selectRow(client)],
    footer: `${prefix}help tout pour la liste complète`,
    color: COLORS.primary,
  });
}

function buildCategory(client, categoryId, prefix) {
  const category = CATEGORIES.find((entry) => entry.id === categoryId);
  if (!category) return buildOverview(client, prefix);

  const commands = commandsOf(client, categoryId);
  const body = [...commands.values()]
    .map((command) => `**${prefix}${command.name}** ${comp.note(command.description)}`)
    .join('\n');

  return comp.panel({
    eyebrow: category.label,
    title: `${commands.size} commande(s)`,
    body: category.description,
    fields: [{ name: 'Commandes', value: (body || '—').slice(0, 3200) }],
    rows: [selectRow(client)],
    footer: `\`${prefix}help <commande>\` pour la fiche détaillée`,
    color: COLORS.primary,
  });
}

function buildAll(client, prefix) {
  const body = CATEGORIES.map((category) => {
    const commands = commandsOf(client, category.id);
    return `**${category.label}**\n${[...commands.values()].map((command) => `\`${prefix}${command.name}\``).join(' ')}`;
  }).join('\n\n');

  return comp.panel({
    eyebrow: 'Centre d’aide',
    title: 'Toutes les commandes',
    body: `Préfixe ${prefix}`,
    fields: [{ name: 'Liste', value: body.slice(0, 3400) }],
    footer: `${client.commands.size} commandes · \`${prefix}help <commande>\` pour le détail`,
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
