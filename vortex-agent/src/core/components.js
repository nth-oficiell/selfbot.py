'use strict';

const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ContainerBuilder,
  FileBuilder,
  MessageFlags,
  SeparatorBuilder,
  SeparatorSpacingSize,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  TextDisplayBuilder,
} = require('discord.js');

const { COLORS } = require('./constants');

const COMPONENTS_V2 = MessageFlags.IsComponentsV2;

function display(content) {
  return new TextDisplayBuilder().setContent(String(content).slice(0, 4000));
}

function separator() {
  return new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small);
}

function panel({ title, body, fields = [], footer, color = COLORS.base, rows = [], files = [] } = {}) {
  const container = new ContainerBuilder().setAccentColor(Number(color) || COLORS.base);

  if (title) container.addTextDisplayComponents(display(`## ${title}`));
  if (body) container.addTextDisplayComponents(display(body));

  const visibleFields = fields.filter((field) => field && field.name);
  if (visibleFields.length) {
    container.addSeparatorComponents(separator());
    for (const field of visibleFields) {
      const value = field.value === undefined || field.value === null || field.value === '' ? 'Non défini' : field.value;
      container.addTextDisplayComponents(display(`**${field.name}**\n${value}`));
    }
  }

  for (const row of rows) {
    if (row) container.addActionRowComponents(row);
  }

  if (footer) {
    container.addSeparatorComponents(separator());
    container.addTextDisplayComponents(display(`-# ${footer}`));
  }

  // Les composants File restent en dernière position du conteneur.
  for (const file of files) {
    if (file) container.addFileComponents(file);
  }

  return container;
}

function success(title, body, fields) {
  return panel({ title, body, fields, color: COLORS.success });
}

function failure(title, body, fields) {
  return panel({ title, body, fields, color: COLORS.error });
}

function warning(title, body, fields) {
  return panel({ title, body, fields, color: COLORS.warning });
}

function info(title, body, fields) {
  return panel({ title, body, fields, color: COLORS.primary });
}

function secure(title, body, fields) {
  return panel({ title, body, fields, color: COLORS.security });
}

function payload(container, { ephemeral = false, mentions = { parse: [] } } = {}) {
  return {
    flags: ephemeral ? COMPONENTS_V2 | MessageFlags.Ephemeral : COMPONENTS_V2,
    components: [container],
    allowedMentions: mentions,
  };
}

function button(customId, label, style = ButtonStyle.Secondary, options = {}) {
  const builder = new ButtonBuilder()
    .setCustomId(customId)
    .setLabel(String(label).slice(0, 80))
    .setStyle(style);

  if (options.disabled) builder.setDisabled(true);
  return builder;
}

function row(...components) {
  const builder = new ActionRowBuilder();
  const list = components.flat().filter(Boolean).slice(0, 5);
  builder.addComponents(...list);
  return builder;
}

function select(customId, placeholder, options) {
  const menu = new StringSelectMenuBuilder()
    .setCustomId(customId)
    .setPlaceholder(String(placeholder).slice(0, 150))
    .addOptions(
      options.slice(0, 25).map((option) => {
        const builder = new StringSelectMenuOptionBuilder()
          .setLabel(String(option.label).slice(0, 100))
          .setValue(String(option.value));

        if (option.description) builder.setDescription(String(option.description).slice(0, 100));
        return builder;
      }),
    );

  return row(menu);
}

function file(url) {
  return new FileBuilder().setURL(url);
}

module.exports = {
  COMPONENTS_V2,
  display,
  separator,
  panel,
  success,
  failure,
  warning,
  info,
  secure,
  payload,
  button,
  row,
  select,
  file,
};