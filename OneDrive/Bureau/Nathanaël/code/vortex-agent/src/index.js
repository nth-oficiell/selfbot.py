'use strict';

/*--------------------------------------------------------------------------
  VORTEX AGENT — multi-bot
  Lance plusieurs bots Discord dans un seul processus, chacun avec son propre
  token, son propre préfixe et son propre état (presence, cache). Ils tournent
  en parallèle via Promise.all. La base de données (data/database.json) est
  partagée entre tous les bots.

  Configuration : config/bots.json
  [
    { "name": "lia", "token": "...", "prefix": "+" },
    { "name": "spud", "token": "...", "prefix": "!" }
  ]

  Rétro-compatible : si bots.json est absent, on lit DISCORD_TOKEN + PREFIX
  depuis .env (un seul bot).
--------------------------------------------------------------------------*/

require('dotenv').config();

const fs = require('node:fs');
const path = require('node:path');
const { Client, Collection, GatewayIntentBits, Partials } = require('discord.js');

const db = require('./core/database');
const { PREFIX } = require('./core/constants');
const comp = require('./core/components');

const ROOT = path.join(__dirname, '..');
const BOTS_FILE = path.join(ROOT, 'config', 'bots.json');

const INTENTS = [
  GatewayIntentBits.Guilds,
  GatewayIntentBits.GuildMembers,
  GatewayIntentBits.GuildModeration,
  GatewayIntentBits.GuildMessages,
  GatewayIntentBits.MessageContent,
  GatewayIntentBits.GuildPresences,
  GatewayIntentBits.GuildVoiceStates,
  GatewayIntentBits.GuildInvites,
  GatewayIntentBits.GuildMessageReactions,
];

const PARTIALS = [Partials.GuildMember, Partials.User, Partials.Message, Partials.Channel];

function loadBots() {
  if (!fs.existsSync(BOTS_FILE)) return null;
  try {
    const data = JSON.parse(fs.readFileSync(BOTS_FILE, 'utf8'));
    return Array.isArray(data) ? data : [data];
  } catch (error) {
    console.error(`[VORTEX] Impossible de lire ${BOTS_FILE} :`, error.message);
    return null;
  }
}

function resolveToken(bot) {
  return process.env.DISCORD_TOKEN;
}

function loadCommands(client) {
  const commandsDir = path.join(__dirname, 'commands');
  for (const file of fs.readdirSync(commandsDir)) {
    if (!file.endsWith('.js')) continue;

    const loaded = require(path.join(commandsDir, file));
    const commands = Array.isArray(loaded) ? loaded : loaded.commands ?? [];

    for (const command of commands) {
      if (!command?.name || typeof command.execute !== 'function') continue;

      command.category = command.category ?? 'utilities';
      command.usage = command.usage ?? `${client.prefix}${command.name}`;

      if (client.commands.has(command.name)) {
        console.warn(`[VORTEX:${client.botName}] Commande en double ignorée : ${command.name}`);
        continue;
      }

      client.commands.set(command.name, command);
    }
  }
}

function loadEvents(client) {
  const eventsDir = path.join(__dirname, 'events');
  for (const file of fs.readdirSync(eventsDir)) {
    if (!file.endsWith('.js')) continue;

    const event = require(path.join(eventsDir, file));
    if (!event?.name || typeof event.execute !== 'function') continue;

    if (event.once) {
      client.once(event.name, (...args) => event.execute(client, ...args));
    } else {
      client.on(event.name, (...args) => event.execute(client, ...args));
    }
  }
}

function createBot(botConfig) {
  const token = resolveToken(botConfig);
  if (!token) {
    console.warn(`[VORTEX] Bot "${botConfig.name || 'inconnu'}" sans token, ignoré.`);
    return null;
  }

  const prefix = botConfig.prefix || PREFIX;
  const botName = botConfig.name || 'vortex';

  const client = new Client({
    intents: INTENTS,
    partials: PARTIALS,
  });

  client.token = token;
  client.prefix = prefix;
  client.botName = botName;
  client.commands = new Collection();

  loadCommands(client);
  loadEvents(client);

  console.log(`[VORTEX:${botName}] ${client.commands.size} commandes chargées - préfixe ${prefix}`);

  client.login(token).catch((error) => {
    console.error(`[VORTEX:${botName}] Connexion impossible :`, error.message);
  });

  return client;
}

async function main() {
  const botsConfig = loadBots();
  const clients = [];

  if (botsConfig) {
    for (const bot of botsConfig) {
      const client = createBot(bot);
      if (client) clients.push(client);
    }
  } else {
    // Rétro-compatibilité : un seul bot via .env.
    const token = process.env.DISCORD_TOKEN;
    if (!token) {
      console.error('[VORTEX] DISCORD_TOKEN manquant. Crée config/bots.json ou renseigne .env.');
      process.exit(1);
    }
    const client = createBot({ name: 'vortex', token, prefix: PREFIX });
    if (client) clients.push(client);
  }

  if (!clients.length) {
    console.error('[VORTEX] Aucun bot configuré. Remplis config/bots.json ou .env.');
    process.exit(1);
  }

  process.on('unhandledRejection', (error) => {
    console.error('[VORTEX] Promesse rejetée :', error);
  });

  process.on('uncaughtException', (error) => {
    console.error('[VORTEX] Exception non capturée :', error);
  });

  console.log(`[VORTEX] Lancement de ${clients.length} bot(s) en parallèle...`);
}

main();

module.exports = { createBot, loadBots, resolveToken };
