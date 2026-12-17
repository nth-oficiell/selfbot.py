'use strict';

require('dotenv').config();

const fs = require('node:fs');
const path = require('node:path');
const { Client, Collection, Events, GatewayIntentBits, Partials } = require('discord.js');

const { PREFIX } = require('./core/constants');

const token = process.env.DISCORD_TOKEN;
if (!token) {
  console.error('[VORTEX] DISCORD_TOKEN manquant. Copie .env.example vers .env et renseigne le token du bot.');
  process.exit(1);
}

const BASE_INTENTS = [
  GatewayIntentBits.Guilds,
  GatewayIntentBits.GuildMembers,
  GatewayIntentBits.GuildModeration,
  GatewayIntentBits.GuildMessages,
  GatewayIntentBits.MessageContent,
  GatewayIntentBits.GuildVoiceStates,
];

// Necessaire pour les roles de statut. Privilegie : doit etre active dans le
// portail developpeur Discord (onglet Bot > Presence Intent).
const PRESENCE_INTENT = GatewayIntentBits.GuildPresences;

// Fermetures Discord qui ne se reparent pas seules.
const FATAL_CLOSE_CODES = new Set([4004, 4010, 4011, 4012, 4013, 4014]);

const READY_EVENT = Events.ClientReady ?? 'ready';

function createClient(intents) {
  const client = new Client({
    intents,
    partials: [Partials.GuildMember, Partials.User, Partials.Message, Partials.Channel],
  });

  client.commands = new Collection();

  for (const file of fs.readdirSync(path.join(__dirname, 'commands'))) {
    if (!file.endsWith('.js')) continue;

    const loaded = require(path.join(__dirname, 'commands', file));
    const commands = Array.isArray(loaded) ? loaded : loaded.commands ?? [];

    for (const command of commands) {
      if (!command?.name || typeof command.execute !== 'function') continue;

      command.category = command.category ?? 'general';
      command.usage = command.usage ?? `${PREFIX}${command.name}`;

      if (client.commands.has(command.name)) {
        console.warn(`[VORTEX] Commande en double ignorée : ${command.name}`);
        continue;
      }

      client.commands.set(command.name, command);
    }
  }

  for (const file of fs.readdirSync(path.join(__dirname, 'events'))) {
    if (!file.endsWith('.js')) continue;

    const event = require(path.join(__dirname, 'events', file));
    if (!event?.name || typeof event.execute !== 'function') continue;

    if (event.once) {
      client.once(event.name, (...args) => event.execute(client, ...args));
    } else {
      client.on(event.name, (...args) => event.execute(client, ...args));
    }
  }

  console.log(`[VORTEX] ${client.commands.size} commandes chargées - préfixe ${PREFIX}`);
  return client;
}

// discord.js ne rejette pas toujours login() quand Discord refuse un intent :
// la passerelle se ferme (4014) sans jamais emettre ready. On ecoute donc la
// fermeture et on plafonne l'attente pour ne plus rester bloque hors ligne.
function connect(client, value) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      client.off(READY_EVENT, onReady);
      client.off('shardDisconnect', onDisconnect);
      client.off('shardError', onError);
      if (error) reject(error);
      else resolve(client);
    };
    const onReady = () => finish();
    const onDisconnect = (event) => {
      const code = Number(event?.code);
      if (!FATAL_CLOSE_CODES.has(code)) return;
      const message = code === 4014 ? 'Used disallowed intents' : `Discord a fermé la connexion (code ${code})`;
      finish(new Error(message));
    };
    const onError = (error) => {
      if (/disallowed intents|invalid intents|authentication failed|not authorized/i.test(String(error?.message ?? error)))
        finish(error);
    };
    const timer = setTimeout(() => finish(new Error('Délai de connexion dépassé (60 s).')), 60_000);

    client.once(READY_EVENT, onReady);
    client.on('shardDisconnect', onDisconnect);
    client.on('shardError', onError);

    client.login(value).catch((error) => finish(error));
  });
}

function isDisallowedIntents(error) {
  return /disallowed intents|4014/i.test(String(error?.message ?? error));
}

let activeClient = null;

async function start() {
  let client = createClient([...BASE_INTENTS, PRESENCE_INTENT]);

  try {
    await connect(client, token);
    activeClient = client;
    module.exports = client;
    return;
  } catch (error) {
    if (!isDisallowedIntents(error)) {
      console.error('[VORTEX] Connexion impossible :', error?.message ?? error);
      process.exit(1);
    }
  }

  // Presence Intent refuse : le bot se connecte sans, les roles de statut
  // restent inactifs tant que l'intent n'est pas active dans le portail.
  console.error('[VORTEX] Presence Intent refusé par Discord : connexion sans les rôles de statut.');
  console.error('[VORTEX] Active Presence Intent et Server Members Intent dans le portail développeur Discord (onglet Bot), puis relance.');
  await Promise.race([
    client.destroy().catch(() => {}),
    new Promise((resolve) => {
      setTimeout(resolve, 5000).unref();
    }),
  ]);

  client = createClient(BASE_INTENTS);
  try {
    await connect(client, token);
    activeClient = client;
    module.exports = client;
  } catch (error) {
    console.error('[VORTEX] Connexion impossible :', error?.message ?? error);
    process.exit(1);
  }
}

process.on('unhandledRejection', (error) => {
  console.error('[VORTEX] Promesse rejetée :', error);
});

process.on('uncaughtException', (error) => {
  console.error('[VORTEX] Exception non capturée :', error);
});

// Arret propre (docker stop, fin de cycle) : on ferme la passerelle puis on sort.
let stopping = false;
function shutdown(signal) {
  if (stopping) return;
  stopping = true;
  console.log(`[VORTEX] ${signal} reçu : arrêt du bot.`);
  const quit = () => process.exit(0);
  setTimeout(quit, 3000).unref();
  if (activeClient) {
    Promise.resolve()
      .then(() => activeClient.destroy())
      .catch(() => {})
      .finally(quit);
  } else {
    quit();
  }
}

process.once('SIGTERM', () => shutdown('SIGTERM'));
process.once('SIGINT', () => shutdown('SIGINT'));

start();
