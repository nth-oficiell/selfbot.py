'use strict';

const comp = require('./components');
const { COLORS, ICONS, LOG_TYPE_LIST } = require('./constants');

function pathGet(target, path) {
  return path.reduce((current, key) => (current === null || current === undefined ? undefined : current[key]), target);
}

function pathSet(target, path, value) {
  let current = target;
  for (let index = 0; index < path.length - 1; index += 1) {
    if (current[path[index]] === null || typeof current[path[index]] !== 'object') current[path[index]] = {};
    current = current[path[index]];
  }
  current[path[path.length - 1]] = value;
}

// Réglages exposés dans le menu. Les mêmes chemins que +config set.
const KEYS = {
  'antiraid.actif': { path: ['security', 'antiraid', 'enabled'], type: 'boolean', label: 'Anti-raid' },
  'antiraid.seuil': { path: ['security', 'antiraid', 'threshold'], type: 'number', label: 'Seuil anti-raid', values: [3, 5, 10, 20, 50] },
  'antispam.actif': { path: ['security', 'antispam', 'enabled'], type: 'boolean', label: 'Anti-spam' },
  'antispam.max': { path: ['security', 'antispam', 'maxMessages'], type: 'number', label: 'Messages anti-spam', values: [3, 5, 6, 10, 15] },
  'antilink.actif': { path: ['security', 'antilink', 'enabled'], type: 'boolean', label: 'Anti-liens' },
  'antiinvite.actif': { path: ['security', 'antiinvite', 'enabled'], type: 'boolean', label: 'Anti-invitation' },
  'raidmode.actif': { path: ['security', 'raidmode', 'enabled'], type: 'boolean', label: 'Mode raid' },
  'automod.actif': { path: ['security', 'automod', 'enabled'], type: 'boolean', label: 'AutoMod interne' },
  'mots.actif': { path: ['security', 'words', 'enabled'], type: 'boolean', label: 'Mots interdits' },
  'honeypot.salon': { path: ['security', 'honeypot', 'channelId'], type: 'channel', label: 'Salon-leurre' },
  'tickets.categorie': { path: ['tickets', 'categoryId'], type: 'channel', label: 'Catégorie des tickets' },
  'tickets.journal': { path: ['tickets', 'logChannelId'], type: 'channel', label: 'Journal des tickets' },
  'tickets.support': { path: ['tickets', 'supportRoleId'], type: 'role', label: 'Rôle support' },
  'tickets.notes': { path: ['tickets', 'ratings', 'enabled'], type: 'boolean', label: 'Notes après ticket' },
  'tickets.rappels': { path: ['tickets', 'reminders', 'enabled'], type: 'boolean', label: 'Rappels de ticket' },
  'bienvenue.actif': { path: ['welcome', 'enabled'], type: 'boolean', label: 'Messages de bienvenue' },
  'bienvenue.salon': { path: ['welcome', 'channelId'], type: 'channel', label: 'Salon de bienvenue' },
  'depart.actif': { path: ['goodbye', 'enabled'], type: 'boolean', label: 'Messages de départ' },
  'depart.salon': { path: ['goodbye', 'channelId'], type: 'channel', label: 'Salon de départ' },
  'autorole.actif': { path: ['autorole', 'enabled'], type: 'boolean', label: 'Autorole' },
  'suggestions.salon': { path: ['suggestions', 'channelId'], type: 'channel', label: 'Salon des suggestions' },
  'suggestions.decisions': { path: ['suggestions', 'decisionsChannelId'], type: 'channel', label: 'Salon des décisions' },
  'vanity.verrou': { path: ['vanity', 'lock'], type: 'boolean', label: 'Verrou de vanity' },
  'statut.actif': { path: ['statusRoles', 'enabled'], type: 'boolean', label: 'Rôles de statut' },
};

const SECTIONS = [
  {
    id: 'securite',
    label: 'Sécurité',
    description: 'Anti-raid, anti-spam, liens, mots interdits',
    keys: [
      'antiraid.actif',
      'antiraid.seuil',
      'antispam.actif',
      'antispam.max',
      'antilink.actif',
      'antiinvite.actif',
      'raidmode.actif',
      'automod.actif',
      'mots.actif',
      'honeypot.salon',
    ],
  },
  {
    id: 'tickets',
    label: 'Tickets',
    description: 'Catégorie, journal, rôle support, notes',
    keys: ['tickets.categorie', 'tickets.journal', 'tickets.support', 'tickets.notes', 'tickets.rappels'],
  },
  {
    id: 'accueil',
    label: 'Accueil et départs',
    description: 'Bienvenue, départs, autorole',
    keys: ['bienvenue.actif', 'bienvenue.salon', 'depart.actif', 'depart.salon', 'autorole.actif'],
  },
  {
    id: 'suggestions',
    label: 'Suggestions',
    description: 'Salon des suggestions et des décisions',
    keys: ['suggestions.salon', 'suggestions.decisions'],
  },
  {
    id: 'divers',
    label: 'Divers',
    description: 'Vanity et rôles de statut',
    keys: ['vanity.verrou', 'statut.actif'],
  },
];

function displayValue(definition, value) {
  if (value === null || value === undefined || value === '') return 'Non défini';
  if (definition.type === 'channel') return `<#${value}>`;
  if (definition.type === 'role') return `<@&${value}>`;
  if (definition.type === 'boolean') return value ? 'Actif' : 'Inactif';
  return String(value);
}

function sectionValueLines(config, section) {
  return section.keys
    .map((key) => {
      const definition = KEYS[key];
      return `${definition.label} ${ICONS.dot} ${displayValue(definition, pathGet(config, definition.path))}`;
    })
    .join('\n');
}

function sectionSelect() {
  const options = SECTIONS.map((section) => ({
    label: section.label,
    value: section.id,
    description: section.description,
  }));

  options.push({ label: 'Journaux', value: 'journaux', description: 'Un salon par type de journal' });

  return comp.row(
    new (require('discord.js').StringSelectMenuBuilder)()
      .setCustomId('cfg:section')
      .setPlaceholder('Choisir une section')
      .addOptions(options),
  );
}

function hubPanel(config) {
  return comp.panel({
    eyebrow: 'Configuration',
    title: 'Réglages par menu',
    subtitle: 'Choisis une section puis un réglage',
    fields: SECTIONS.map((section) => ({
      name: section.label,
      value: sectionValueLines(config, section),
    })),
    rows: [sectionSelect()],
    footer: 'Écriture rapide : +config set <clé> <valeur>',
    color: COLORS.primary,
  });
}

function open(ctx) {
  return ctx.reply(hubPanel(ctx.cfg));
}

function logsPanel() {
  return comp.panel({
    eyebrow: 'Journaux',
    title: 'Un salon par type',
    body: 'Choisis le type de journal, puis le salon dans la liste.',
    rows: [
      comp.select(
        'logs:menu',
        'Choisir un type de journal',
        LOG_TYPE_LIST.map((type) => ({ label: type.label, value: type.id, description: type.description })),
      ),
    ],
    footer: '+logs setup pour créer tous les salons',
    color: COLORS.base,
  });
}

function buildSection(config, sectionId) {
  if (sectionId === 'journaux') return logsPanel();

  const section = SECTIONS.find((entry) => entry.id === sectionId) ?? SECTIONS[0];

  return comp.panel({
    eyebrow: `Section ${section.label}`,
    title: 'Choisir un réglage',
    subtitle: section.description,
    fields: [{ name: 'Valeurs actuelles', value: sectionValueLines(config, section) }],
    rows: [
      comp.select(
        'cfg:key',
        'Choisir un réglage',
        section.keys.map((key) => ({
          label: KEYS[key].label,
          value: key,
          description: displayValue(KEYS[key], pathGet(config, KEYS[key].path)).slice(0, 100),
        })),
      ),
    ],
    footer: 'Retour avec +config',
    color: COLORS.base,
  });
}

function editorPanel(config, key) {
  const definition = KEYS[key];
  if (!definition) {
    return comp.panel({
      title: 'Réglage inconnu',
      body: 'Ce réglage n’existe plus. Relance `+config`.',
      color: COLORS.error,
    });
  }

  const current = displayValue(definition, pathGet(config, definition.path));
  const fields = [
    { name: 'Réglage', value: definition.label },
    { name: 'Valeur actuelle', value: current },
  ];

  let rows;

  if (definition.type === 'boolean') {
    rows = [
      comp.select(`cfg:value:${key}`, 'Activer ou désactiver', [
        { label: 'Activer', value: 'on' },
        { label: 'Désactiver', value: 'off' },
      ]),
    ];
  } else if (definition.type === 'number') {
    rows = [
      comp.select(
        `cfg:value:${key}`,
        'Choisir une valeur',
        (definition.values ?? [5, 10, 20, 30, 60]).map((value) => ({ label: String(value), value: String(value) })),
      ),
    ];
  } else if (definition.type === 'channel') {
    rows = [comp.channelSelect(`cfg:value:${key}`, 'Choisir un salon')];
  } else {
    rows = [comp.roleSelect(`cfg:value:${key}`, 'Choisir un rôle')];
  }

  return comp.panel({
    eyebrow: 'Modifier un réglage',
    title: definition.label,
    body: 'Choisis la nouvelle valeur dans la liste.',
    fields,
    rows,
    footer: 'Le changement est enregistré tout de suite',
    color: COLORS.base,
  });
}

function applyValue(config, key, raw) {
  const definition = KEYS[key];
  if (!definition) return { ok: false, panel: editorPanel(config, key) };

  let value = raw;

  if (definition.type === 'boolean') value = raw === 'on' || raw === 'true';
  else if (definition.type === 'number') {
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isFinite(parsed)) return { ok: false, panel: editorPanel(config, key) };
    value = parsed;
  }

  pathSet(config, definition.path, value);

  // Un salon choisi active le module correspondant.
  if (key === 'bienvenue.salon') config.welcome.enabled = true;
  if (key === 'depart.salon') config.goodbye.enabled = true;
  if (key === 'honeypot.salon') config.security.honeypot.enabled = true;

  return {
    ok: true,
    panel: comp.ok('Réglage enregistré', `${definition.label} ${ICONS.dot} ${displayValue(definition, value)}`, [
      { name: 'Réglage', value: `\`${key}\`` },
      { name: 'Valeur', value: displayValue(definition, value) },
    ]),
  };
}

module.exports = {
  KEYS,
  SECTIONS,
  open,
  hubPanel,
  buildSection,
  editorPanel,
  applyValue,
};
