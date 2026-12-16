'use strict';

require('dotenv').config();

const fs = require('node:fs');
const path = require('node:path');
const { Client, Collection, GatewayIntentBits, Partials } = require('discord.js');

const { PREFIX } = require('./core/constants');

const token = process.env.DISCORD_TOKEN;
if (!token) {
  console.error('[VORTEX] DISCORD_TOKEN manquant. Copie .env.example vers .env et renseigne le token du bot.');
  process.exit(1);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildModeration,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildPresences,
    GatewayIntentBits.GuildVoiceStates,
  ],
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

process.on('unhandledRejection', (error) => {
  console.error('[VORTEX] Promesse rejetée :', error);
});

process.on('uncaughtException', (error) => {
  console.error('[VORTEX] Exception non capturée :', error);
});

client.login(token).catch((error) => {
  console.error('[VORTEX] Connexion impossible :', error.message);
  if (/disallowed intents/i.test(String(error.message)))
    console.error('[VORTEX] Active Presence Intent et Server Members Intent dans le portail développeur Discord.');
  process.exit(1);
});

module.exports = client;
