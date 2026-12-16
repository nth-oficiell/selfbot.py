'use strict';

const comp = require('./components');
const { CATEGORIES } = require('./constants');

function visibleCategories(owner) {
  return CATEGORIES.filter((category) => owner || category.id !== 'owner');
}

function commandsOf(client, categoryId, owner) {
  return client.commands.filter((command) => command.category === categoryId && (owner || !command.ownerOnly));
}

function selectRow(client, prefix, owner) {
  return comp.select(
    'help:select',
    'Choisir une catégorie',
    visibleCategories(owner).map((category) => ({
      label: `${category.label} · ${commandsOf(client, category.id, owner).size}`,
      value: category.id,
      description: category.description,
    })),
  );
}

function buildOverview(client, prefix, owner = false) {
  const total = [...client.commands.values()].filter((command) => owner || !command.ownerOnly).length;
  const lines = visibleCategories(owner)
    .map((category) => `**${category.label}** ${comp.note(`· ${category.description}`)}`)
    .join('\n');

  return comp.panel({
    eyebrow: 'Aide',
    title: 'VORTEX AGENT',
    description: `**${total} commandes** ${comp.note(`· préfixe \`${prefix}\``)}\nChoisis une catégorie dans le menu ci-dessous.`,
    fields: [{ name: 'Catégories', value: lines }],
    rows: [selectRow(client, prefix, owner)],
    footer: `${prefix}help`,
  });
}

function buildCategory(client, categoryId, prefix, owner = false) {
  const category = CATEGORIES.find((entry) => entry.id === categoryId);
  if (!category || (!owner && category.id === 'owner')) return buildOverview(client, prefix, owner);

  const commands = [...commandsOf(client, categoryId, owner).values()];
  const list = commands.length
    ? commands.map((command) => `**\`${prefix}${command.name}\`** ${comp.note(`· ${command.description}`)}`).join('\n')
    : 'Aucune commande.';

  return comp.panel({
    eyebrow: 'Aide',
    title: category.label,
    description: `**${commands.length} commandes** ${comp.note(`· ${category.description}`)}\n\n${list}`,
    rows: [selectRow(client, prefix, owner)],
    footer: `${prefix}help`,
  });
}

function buildHelp(client, categoryId, prefix, owner = false) {
  if (!categoryId) return buildOverview(client, prefix, owner);
  return buildCategory(client, categoryId, prefix, owner);
}

module.exports = {
  buildHelp,
  buildOverview,
  buildCategory,
};
