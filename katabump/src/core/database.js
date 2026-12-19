'use strict';

const fs = require('node:fs');
const path = require('node:path');

const DATA_DIR = path.join(__dirname, '..', '..', 'data');
const DATABASE_FILE = path.join(DATA_DIR, 'database.json');

function defaultGuildConfig() {
  return {
    prefix: '+',
    logs: {
      channelId: null,
      channels: {},
    },
    security: {
      automod: {
        links: { enabled: false },
        invites: { enabled: false },
        spam: { enabled: false },
        words: { enabled: false, entries: [] },
      },
    },
    tickets: {
      categoryId: null,
      supportRoleId: null,
      logChannelId: null,
      dmTranscript: true,
      maxOpen: 1,
      cooldownMinutes: 0,
      greeting: null,
      counter: 0,
      open: {},
      history: [],
      panels: [],
      panelCounter: 0,
      blacklist: [],
    },
    cases: {
      counter: 0,
      entries: [],
    },
    welcome: {
      enabled: false,
      channelId: null,
      message: 'Bienvenue {user} sur **{server}** ! Nous sommes maintenant {membercount} membres.',
    },
    goodbye: {
      enabled: false,
      channelId: null,
      message: '{user} a quitté **{server}**. Nous sommes maintenant {membercount} membres.',
    },
    autorole: {
      enabled: false,
      roles: [],
    },
    statusRoles: {
      enabled: true,
      entries: [],
      counter: 0,
    },
  };
}

let state = { settings: { owners: [] }, guilds: {} };

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function applyDefaults(target, defaults) {
  for (const [key, value] of Object.entries(defaults)) {
    if (target[key] === undefined) {
      target[key] = value;
    } else if (isPlainObject(value) && isPlainObject(target[key])) {
      applyDefaults(target[key], value);
    }
  }
  return target;
}

function load() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(DATABASE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DATABASE_FILE, 'utf8'));
      if (isPlainObject(parsed) && isPlainObject(parsed.guilds)) state = parsed;
    }
  } catch (error) {
    console.error('[BASE DE DONNÉES] Lecture impossible, démarrage avec une base vide :', error.message);
    state = { settings: {}, guilds: {} };
  }

  if (!isPlainObject(state.settings)) state.settings = {};
  if (!Array.isArray(state.settings.owners)) state.settings.owners = [];

  for (const config of Object.values(state.guilds)) {
    applyDefaults(config, defaultGuildConfig());
    if (!isPlainObject(config.tickets.open)) config.tickets.open = {};
    if (!Array.isArray(config.tickets.panels)) config.tickets.panels = [];
    if (!Array.isArray(config.tickets.history)) config.tickets.history = [];
    if (!isPlainObject(config.logs.channels)) config.logs.channels = {};
    if (!Array.isArray(config.cases.entries)) config.cases.entries = [];
    if (!Array.isArray(config.statusRoles.entries)) config.statusRoles.entries = [];
    if (!Number.isFinite(Number(config.statusRoles.counter))) config.statusRoles.counter = 0;
  }
}

function save() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const temporaryFile = `${DATABASE_FILE}.tmp`;
    fs.writeFileSync(temporaryFile, JSON.stringify(state, null, 2));
    fs.renameSync(temporaryFile, DATABASE_FILE);
  } catch (error) {
    console.error('[BASE DE DONNÉES] Écriture impossible :', error.message);
  }
}

function getGuild(guildId) {
  if (!guildId) throw new Error('Identifiant de serveur manquant');
  if (!state.guilds[guildId]) {
    state.guilds[guildId] = defaultGuildConfig();
    save();
  }
  return applyDefaults(state.guilds[guildId], defaultGuildConfig());
}

function getSettings() {
  return state.settings;
}

load();

module.exports = {
  getGuild,
  getSettings,
  save,
  reload: load,
  defaultGuildConfig,
};
