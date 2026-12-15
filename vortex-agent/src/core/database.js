'use strict';

const fs = require('node:fs');
const path = require('node:path');

const DATA_DIR = path.join(__dirname, '..', '..', 'data');
const DATABASE_FILE = path.join(DATA_DIR, 'database.json');

function defaultGuildConfig() {
  return {
    // Préfixe propre à chaque serveur, modifiable avec +prefix.
    prefix: '+',
    permissionGrants: {},
    logs: {
      channelId: null,
      securityChannelId: null,
      categoryId: null,
      // Un salon par type d'événement (voir LOG_TYPES).
      channels: {},
      disabled: [],
    },
    security: {
      antiraid: { enabled: false, threshold: 10, windowSeconds: 20 },
      antispam: { enabled: false, maxMessages: 6, seconds: 5, timeoutSeconds: 300 },
      antilink: { enabled: false, action: 'delete', whitelist: [] },
      antiinvite: { enabled: false, action: 'delete', whitelist: [] },
      automod: { enabled: false, rules: [] },
      // Filtres de mots personnalisés, gérés par +filter.
      words: {
        enabled: false,
        action: 'timeout',
        timeoutSeconds: 600,
        entries: [],
        exemptRoles: [],
        exemptChannels: [],
      },
      raidmode: { enabled: false, kick: true },
      honeypot: { enabled: false, channelId: null, action: 'timeout', durationSeconds: 3600 },
      botGuard: { enabled: false, whitelist: [] },
      guards: {
        minAccountAge: { enabled: false, days: 7, action: 'alert' },
        antiMention: { enabled: false, max: 5, action: 'delete' },
        antiCaps: { enabled: false, percent: 70, minLength: 8, action: 'delete' },
        antiEmoji: { enabled: false, max: 8, action: 'delete' },
        antiPhish: { enabled: false, action: 'delete' },
        antiZalgo: { enabled: false, action: 'delete' },
        antiFlood: { enabled: false, maxMessages: 8, seconds: 10, action: 'timeout' },
        antiDuplicate: { enabled: false, maxRepeats: 3, action: 'delete' },
        antiShortLink: { enabled: false, action: 'delete' },
        antiFileExt: { enabled: false, action: 'delete', extensions: ['exe', 'bat', 'cmd', 'scr', 'vbs', 'vbe', 'js', 'jse', 'wsf', 'ps1', 'msi', 'jar', 'lnk', 'hta', 'reg', 'pif', 'com'] },
        antiEveryone: { enabled: false, action: 'delete' },
        antiHomoglyph: { enabled: false, action: 'delete' },
        antiInvisible: { enabled: false, action: 'delete' },
        antiNickname: { enabled: false },
        alertChannelId: null,
        trustedRoles: [],
        ignoredChannels: [],
      },
    },
    captcha: {
      enabled: false,
      channelId: null,
      roleId: null,
      unverifiedRoleId: null,
    },
    vanity: {
      code: null,
      lock: false,
    },
    tickets: {
      categoryId: null,
      logChannelId: null,
      supportRoleId: null,
      panelChannelId: null,
      panelMessageId: null,
      counter: 0,
      open: {},
      // Membres bloqués par +ticketblacklist.
      blacklist: [],
      // Dernière activité par salon de ticket, pour les rappels.
      lastActivity: {},
      reminders: { enabled: true, hours: 12 },
      ratings: { enabled: true, counter: 0, entries: [], pending: {} },
      history: [],
      autoClose: { enabled: false, hours: 24, warnHours: 12 },
      maxOpen: 1,
      cooldownMinutes: 0,
      greeting: null,
      dmTranscript: false,
      notifyOnOpen: false,
      claimLimit: 0,
      cannedReplies: [],
      cannedReplyCounter: 0,
    },
    cases: {
      counter: 0,
      entries: [],
    },
    welcome: {
      enabled: false,
      channelId: null,
      message: 'Bienvenue {user} sur {server}. Nous sommes maintenant {membercount} membres.',
    },
    goodbye: {
      enabled: false,
      channelId: null,
      message: '{user} a quitté {server}. Nous sommes maintenant {membercount} membres.',
    },
    autorole: {
      enabled: false,
      roles: [],
    },
    reactionRoles: [],
    autoresponders: [],
    schedules: [],
    statusRoles: {
      enabled: true,
      entries: [],
      counter: 0,
    },
    suggestions: {
      channelId: null,
      decisionsChannelId: null,
      counter: 0,
      items: [],
    },
    giveaways: {
      counter: 0,
      entries: [],
    },
    notes: [],
    notesCounter: 0,
    nickHistory: {},
    customAutomodRules: [],
    automodRuleCounter: 0,
    lockdown: { active: false, startedAt: null, by: null, channelIds: [], reason: null },
    inviteFreeze: { enabled: false, channelIds: [] },
    voiceBlocked: [],
    tempbans: [],
    customCommands: [],
    autoReactions: [],
    autoReactCounter: 0,
    stickies: [],
    customCommandCounter: 0,
    joinDm: { enabled: false, message: 'Bienvenue {user} sur {server} !' },
    boostMessage: { enabled: false, channelId: null, message: '{user} vient de booster {server} ! Merci !' },
    botRoleId: null,
    autoPublish: false,
    autoPublishChannels: [],
    autoThread: { enabled: false, channels: [] },
    autoThreadArchive: { enabled: false, days: 7 },
    memberCount: { enabled: false, channelId: null },
    birthdays: { enabled: false, channelId: null, roleId: null, entries: [] },
    reports: { enabled: false, channelId: null, counter: 0, entries: [] },
    autoDelete: { enabled: false, delaySeconds: 5 },
    autoPin: { enabled: false, channels: [] },
    autoSlow: { enabled: false, messages: 8, seconds: 10, slowmodeSeconds: 15 },
    autoNick: { template: null },
    tempRoles: [],
    tempRoleCounter: 0,
    stickyRoles: { enabled: false, exemptRoles: [], saved: {} },
    voiceMaster: { enabled: false, hubChannelId: null, categoryId: null, nameTemplate: 'Salon de {username}', userLimit: 0, active: {} },
    recurring: [],
    recurringCounter: 0,
    countdowns: [],
    countdownCounter: 0,
    boostRoleId: null,
    autoReactionTriggers: [],
    autoReactionTriggerCounter: 0,
    statsCounters: [],
    tempAccess: [],
    tempAccessCounter: 0,
    regexResponders: [],
    regexResponderCounter: 0,
    responderSettings: { cooldownSeconds: 0, mode: 'contains' },
    customCommandCooldownSeconds: 0,
    inviteRoles: [],
    templates: [],
  };
}

let state = { settings: { humor: true }, guilds: {} };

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
    state = { guilds: {} };
  }

  for (const config of Object.values(state.guilds)) {
    applyDefaults(config, defaultGuildConfig());
  }

  if (!isPlainObject(state.settings)) state.settings = { humor: true };
  if (typeof state.settings.humor !== 'boolean') state.settings.humor = true;
  // Propriétaires ajoutés avec +owner (en plus des identifiants fixes).
  if (!Array.isArray(state.settings.owners)) state.settings.owners = [];
  if (typeof state.settings.maintenance !== 'boolean') state.settings.maintenance = false;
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

function getSnapshot() {
  return JSON.parse(JSON.stringify(state));
}

load();

module.exports = {
  getGuild,
  getSettings,
  save,
  reload: load,
  getSnapshot,
  defaultGuildConfig,
};