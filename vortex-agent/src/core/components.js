'use strict';

const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelSelectMenuBuilder,
  ContainerBuilder,
  FileBuilder,
  MessageFlags,
  RoleSelectMenuBuilder,
  SeparatorBuilder,
  SeparatorSpacingSize,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  TextDisplayBuilder,
} = require('discord.js');

const { COLORS, ICONS } = require('./constants');
const { quip, enabled: humorEnabled } = require('./humor');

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

function bulletList(items) {
  return items.filter(Boolean).map((item) => `- ${item}`).join('\n');
}

function stars(value, max = 5) {
  const filled = Math.max(0, Math.min(max, Math.round(Number(value) || 0)));
  return `${ICONS.star.repeat(filled)}${ICONS.emptyStar.repeat(max - filled)}`;
}

function bar(value, max = 100, size = 10) {
  const total = Math.max(1, Number(max) || 100);
  const filled = Math.max(0, Math.min(size, Math.round((Number(value) || 0) / total * size)));
  return `${'▰'.repeat(filled)}${'▱'.repeat(size - filled)}`;
}

function cleanFooter(footer) {
  const text = String(footer ?? '')
    .replace(/^VORTEX AGENT\s*[-·•]\s*/i, '')
    .trim();

  return /^VORTEX AGENT$/i.test(text) ? '' : text;
}

// Panneau standard : en-tête discret, titre hiérarchisé, corps lisible,
// champs alignés, barre de boutons puis pied de page de marque.
function panel({
  eyebrow,
  title,
  subtitle,
  body,
  hint,
  fields = [],
  footer,
  color = COLORS.base,
  rows = [],
  files = [],
  divider = true,
  humor = true,
} = {}) {
  // Une seule couleur pour tous les panneaux : le gris classique Discord.
  void color;
  const container = new ContainerBuilder().setAccentColor(COLORS.base);

  // Le plus court possible : une phrase, puis les champs et les boutons.
  const text = body || title || subtitle || eyebrow;
  const visibleFields = (Array.isArray(fields) ? fields : []).filter((entry) => entry && entry.name);
  const visibleRows = rows.filter(Boolean);
  const hintText = hint ? String(hint).slice(0, 110) : '';

  if (text) container.addTextDisplayComponents(display(text));

  if (visibleFields.length) {
    container.addSeparatorComponents(separator());
    for (const field of visibleFields) {
      const rawValue = Array.isArray(field.value) ? field.value.join('\n') : field.value;
      const value = rawValue === undefined || rawValue === null || rawValue === '' ? '—' : rawValue;
      const raw = String(value);
      const inline = !raw.includes('\n') && raw.length <= 70;
      container.addTextDisplayComponents(display(inline ? `**${field.name}** ${ICONS.dot} ${raw}` : `**${field.name}**\n${raw}`));
    }
  }

  if (visibleRows.length) {
    // Une seule petite ligne d'aide, juste au-dessus des boutons ou des menus.
    container.addTextDisplayComponents(display(note(hintText || 'Sélectionne une option ci-dessous.')));
    container.addSeparatorComponents(separator());
    for (const row of visibleRows) container.addActionRowComponents(row);
  } else if (hintText) {
    container.addTextDisplayComponents(display(note(hintText)));
  }

  // Pied de page discret, seulement si la commande en donne un.
  const foot = footer ? cleanFooter(footer) : '';
  if (foot) {
    container.addSeparatorComponents(separator());
    container.addTextDisplayComponents(display(note(foot)));
  }

  // Les composants File restent en dernière position du conteneur.
  for (const file of files) {
    if (file) container.addFileComponents(file);
  }

  return container;
}

// Réponse courte : une seule phrase, sans titre ni champs.
function joinLine(title, body) {
  if (title && body) return `**${title}** ${body}`;
  return title ? `**${title}**` : String(body ?? '');
}

function success(title, body, fields, hint) {
  return panel({ body: joinLine(title, body), fields, color: COLORS.success, hint });
}

function failure(title, body, fields, hint) {
  return panel({ body: joinLine(title, body), fields, color: COLORS.error, hint });
}

function warning(title, body, fields, hint) {
  return panel({ body: joinLine(title, body), fields, color: COLORS.warning, hint });
}

function info(title, body, fields, hint) {
  return panel({ body: joinLine(title, body), fields, color: COLORS.primary, hint });
}

function secure(title, body, fields, hint) {
  return panel({ body: joinLine(title, body), fields, color: COLORS.security, hint });
}

function payload(container, { ephemeral = false, mentions = { parse: [] }, files } = {}) {
  return {
    flags: ephemeral ? COMPONENTS_V2 | MessageFlags.Ephemeral : COMPONENTS_V2,
    components: [container],
    allowedMentions: mentions,
    ...(Array.isArray(files) && files.length ? { files } : {}),
  };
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
        if (option.emoji) builder.setEmoji(option.emoji);
        return builder;
      }),
    );

  return row(menu);
}

function channelSelect(customId, placeholder, channelTypes = []) {
  const menu = new ChannelSelectMenuBuilder()
    .setCustomId(customId)
    .setPlaceholder(String(placeholder).slice(0, 150))
    .setMinValues(1)
    .setMaxValues(1);

  if (channelTypes.length) menu.setChannelTypes(channelTypes);
  return row(menu);
}

function roleSelect(customId, placeholder) {
  const menu = new RoleSelectMenuBuilder()
    .setCustomId(customId)
    .setPlaceholder(String(placeholder).slice(0, 150))
    .setMinValues(1)
    .setMaxValues(1);

  return row(menu);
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
  bulletList,
  stars,
  bar,
  panel,
  success,
  failure,
  warning,
  // Alias courts utilisés par les interactions.
  ok: success,
  fail: failure,
  warn: warning,
  info,
  secure,
  payload,
  button,
  row,
  select,
  channelSelect,
  roleSelect,
  file,
};
