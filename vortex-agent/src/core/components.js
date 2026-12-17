'use strict';

const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelSelectMenuBuilder,
  ContainerBuilder,
  EmbedBuilder,
  FileBuilder,
  MessageFlags,
  ModalBuilder,
  RoleSelectMenuBuilder,
  SeparatorBuilder,
  SeparatorSpacingSize,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  TextDisplayBuilder,
  TextInputBuilder,
  TextInputStyle,
  UserSelectMenuBuilder,
} = require('discord.js');

const { COLORS } = require('./constants');

const COMPONENTS_V2 = MessageFlags.IsComponentsV2;
const BRAND = 'VORTEX AGENT';

function display(content) {
  return new TextDisplayBuilder().setContent(String(content).slice(0, 4000));
}

function separator() {
  return new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small);
}

function note(text) {
  return `-# ${text}`;
}

// Valeur en style code : `texte`.
function code(value) {
  const text = String(value ?? '')
    .replace(/`/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
  return text ? `\`${text}\`` : '`—`';
}

function fieldBlock(fields) {
  const lines = [];
  for (const field of fields) {
    const rawValue = Array.isArray(field.value) ? field.value.join('\n') : field.value;
    const value = rawValue === undefined || rawValue === null || rawValue === '' ? '—' : String(rawValue);
    const inline = field.inline ?? (!value.includes('\n') && value.length <= 44);
    lines.push(inline ? `**${field.name}** · ${value}` : `**${field.name}**\n${value}`);
  }
  return lines.join('\n');
}

// Panneau standard : conteneur gris Discord, en-tête discret, champs alignés
// dans un seul bloc compact, actions puis pied de page de marque.
function panel({
  eyebrow,
  title,
  description,
  body,
  hint,
  fields = [],
  footer,
  rows = [],
  files = [],
  color,
} = {}) {
  void color;
  const container = new ContainerBuilder().setAccentColor(COLORS.base);

  const header = [];
  if (eyebrow) header.push(note(String(eyebrow).toUpperCase()));
  if (title) header.push(`## ${title}`);
  const text = description || body;
  if (text) header.push(String(text));
  if (header.length) container.addTextDisplayComponents(display(header.join('\n')));

  const visibleFields = (Array.isArray(fields) ? fields : []).filter((entry) => entry && entry.name);

  if (visibleFields.length) {
    container.addSeparatorComponents(separator());
    container.addTextDisplayComponents(display(fieldBlock(visibleFields)));
  }

  if (hint) container.addTextDisplayComponents(display(note(String(hint).slice(0, 200))));

  const visibleRows = rows.filter(Boolean);
  if (visibleRows.length) {
    container.addSeparatorComponents(separator());
    for (const row of visibleRows) container.addActionRowComponents(row);
  }

  if (footer !== false) {
    if (visibleFields.length || visibleRows.length) container.addSeparatorComponents(separator());
    const foot = String(footer ?? '').trim();
    container.addTextDisplayComponents(display(note(foot ? `${BRAND} · ${foot}` : BRAND)));
  }

  // Les composants File restent en dernière position du conteneur.
  for (const file of files) {
    if (file) container.addFileComponents(file);
  }

  return container;
}

// Réponse courte : un titre en gras puis un texte bref, sans pied de page.
function notice(title, body, fields, hint) {
  const line = title && body ? `**${title}**\n${body}` : title ? `**${title}**` : String(body ?? '');
  return panel({ body: line, fields, hint, footer: false });
}

function success(title, body, fields, hint) {
  return notice(title, body, fields, hint);
}

function failure(title, body, fields, hint) {
  return notice(title, body, fields, hint);
}

function warning(title, body, fields, hint) {
  return notice(title, body, fields, hint);
}

function info(title, body, fields, hint) {
  return notice(title, body, fields, hint);
}

function payload(container, { ephemeral = false, mentions = { parse: [] }, files } = {}) {
  return {
    flags: ephemeral ? COMPONENTS_V2 | MessageFlags.Ephemeral : COMPONENTS_V2,
    components: [container],
    allowedMentions: mentions,
    ...(Array.isArray(files) && files.length ? { files } : {}),
  };
}

// Embed classique gris Discord, sobre et sans horodatage.
function embed({ title, description, fields = [], footer, image, thumbnail } = {}) {
  const builder = new EmbedBuilder().setColor(COLORS.base);
  if (title) builder.setTitle(String(title).slice(0, 256));
  if (description) builder.setDescription(String(description).slice(0, 4096));
  if (fields.length) builder.addFields(fields.slice(0, 25));
  if (image) builder.setImage(image);
  if (thumbnail) builder.setThumbnail(thumbnail);
  builder.setFooter({ text: footer ? `${BRAND} · ${footer}` : BRAND });
  return builder;
}

function button(customId, label, style = ButtonStyle.Secondary, options = {}) {
  const builder = new ButtonBuilder()
    .setCustomId(customId)
    .setLabel(String(label).slice(0, 80))
    .setStyle(style);

  if (options.disabled) builder.setDisabled(true);
  if (options.emoji) builder.setEmoji(options.emoji);
  return builder;
}

function row(...components) {
  const builder = new ActionRowBuilder();
  const list = components.flat().filter(Boolean).slice(0, 5);
  builder.addComponents(...list);
  return builder;
}

function select(customId, placeholder, options, settings = {}) {
  const list = options.slice(0, 25);
  const menu = new StringSelectMenuBuilder()
    .setCustomId(customId)
    .setPlaceholder(String(placeholder).slice(0, 150))
    .addOptions(
      list.map((option) => {
        const builder = new StringSelectMenuOptionBuilder()
          .setLabel(String(option.label).slice(0, 100))
          .setValue(String(option.value));

        if (option.description) builder.setDescription(String(option.description).slice(0, 100));
        if (option.emoji) builder.setEmoji(option.emoji);
        if (option.default) builder.setDefault(true);
        return builder;
      }),
    );

  if (settings.multi) {
    menu.setMinValues(settings.minValues ?? 0).setMaxValues(settings.maxValues ?? Math.max(1, list.length));
  }

  return row(menu);
}

function channelSelect(customId, placeholder, channelTypes = [], options = {}) {
  const menu = new ChannelSelectMenuBuilder()
    .setCustomId(customId)
    .setPlaceholder(String(placeholder).slice(0, 150))
    .setMinValues(options.minValues ?? 1)
    .setMaxValues(options.maxValues ?? 1);

  if (channelTypes.length) menu.setChannelTypes(channelTypes);
  if (options.defaults?.length && typeof menu.setDefaultChannels === 'function') {
    menu.setDefaultChannels(options.defaults);
  }
  return row(menu);
}

function roleSelect(customId, placeholder, options = {}) {
  const menu = new RoleSelectMenuBuilder()
    .setCustomId(customId)
    .setPlaceholder(String(placeholder).slice(0, 150))
    .setMinValues(options.minValues ?? 1)
    .setMaxValues(options.maxValues ?? 1);

  if (options.defaults?.length && typeof menu.setDefaultRoles === 'function') {
    menu.setDefaultRoles(options.defaults);
  }
  return row(menu);
}

function userSelect(customId, placeholder, options = {}) {
  const menu = new UserSelectMenuBuilder()
    .setCustomId(customId)
    .setPlaceholder(String(placeholder).slice(0, 150))
    .setMinValues(options.minValues ?? 1)
    .setMaxValues(options.maxValues ?? 1);

  if (options.defaults?.length && typeof menu.setDefaultUsers === 'function') {
    menu.setDefaultUsers(options.defaults);
  }
  return row(menu);
}

function modal(customId, title, inputs = []) {
  const builder = new ModalBuilder().setCustomId(customId).setTitle(String(title).slice(0, 45));

  for (const input of inputs.slice(0, 5)) {
    const field = new TextInputBuilder()
      .setCustomId(input.id)
      .setLabel(String(input.label).slice(0, 45))
      .setStyle(input.paragraph ? TextInputStyle.Paragraph : TextInputStyle.Short)
      .setRequired(input.required !== false);

    if (input.placeholder) field.setPlaceholder(String(input.placeholder).slice(0, 100));
    if (input.maxLength) field.setMaxLength(Math.min(4000, input.maxLength));
    if (input.value !== undefined && input.value !== null && String(input.value) !== '') {
      field.setValue(String(input.value).slice(0, 4000));
    }
    builder.addComponents(new ActionRowBuilder().addComponents(field));
  }

  return builder;
}

function file(url) {
  return new FileBuilder().setURL(url);
}

module.exports = {
  BRAND,
  COMPONENTS_V2,
  display,
  separator,
  note,
  code,
  panel,
  success,
  failure,
  warning,
  info,
  ok: success,
  fail: failure,
  warn: warning,
  payload,
  embed,
  button,
  row,
  select,
  channelSelect,
  roleSelect,
  userSelect,
  modal,
  file,
};
