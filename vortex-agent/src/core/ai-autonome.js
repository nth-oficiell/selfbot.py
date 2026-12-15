'use strict';

// Analyse automatique : toutes les 10 minutes, LIA lit les nouveaux messages
// de tous les serveurs où se trouve le bot et garde un résumé par serveur.
// Ce résumé sert de mémoire longue quand on la mentionne ou avec +ai.
const fs = require('node:fs');
const path = require('node:path');
const db = require('./database');
const { PREFIX } = require('./constants');
const { buildTranscript } = require('./ai-context');

const AI_AUTO_FILE = path.join(__dirname, '..', '..', 'data', 'ai-serveurs.json');
const AI_AUTO_INTERVAL = 10 * 60 * 1000;
const AI_AUTO_FIRST_DELAY = 20 * 1000;
const AI_AUTO_FETCH_LIMIT = 100;
const AI_AUTO_MAX_PAGES = 50;
const AI_AUTO_MAX_LINES = 400;
const AI_AUTO_MAX_LINE = 400;
const AI_AUTO_MAX_CHANNEL = 12000;
const AI_AUTO_MAX_TRANSCRIPT = 24000;

const AI_AUTO_PROMPT =
  'Tu es LIA, l’IA de VORTEX AGENT, créée par nth. Tu analyses l’activité d’un serveur Discord. Résume en français, en 5 à 8 puces très courtes : sujets, ambiance, membres actifs, décisions, tensions. Garde les pseudos. Ton insolent et moqueur. Pas de titre. Si un résumé précédent est donné, fusionne-le avec les nouveaux messages sans perdre les informations utiles.';

let autoState = null;
let autoTimer = null;
let autoFirstTimer = null;
let autoRunning = false;

function loadAutoState() {
  if (autoState) return autoState;
  try {
    const parsed = JSON.parse(fs.readFileSync(AI_AUTO_FILE, 'utf8'));
    autoState = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    autoState = {};
  }
  return autoState;
}

function saveAutoState() {
  try {
    fs.mkdirSync(path.dirname(AI_AUTO_FILE), { recursive: true });
    const temporary = `${AI_AUTO_FILE}.tmp`;
    fs.writeFileSync(temporary, JSON.stringify(loadAutoState(), null, 1));
    fs.renameSync(temporary, AI_AUTO_FILE);
  } catch {
    // Résumé non critique : on continue sans sauvegarder.
  }
}

// Résumé le plus récent du serveur, lu par LIA pour ses réponses.
function summaryFor(guildId) {
  if (!guildId) return '';
  const entry = loadAutoState()[String(guildId)];
  return entry && typeof entry.summary === 'string' ? entry.summary.trim() : '';
}

// Résumé d'un serveur avec sa date et le nombre de salons suivis.
function infoFor(guildId) {
  if (!guildId) return null;
  const entry = loadAutoState()[String(guildId)];
  if (!entry || typeof entry !== 'object') return null;
  const summary = typeof entry.summary === 'string' ? entry.summary.trim() : '';
  if (!summary) return null;
  const channels = entry.channels && typeof entry.channels === 'object' ? Object.keys(entry.channels).length : 0;
  return {
    summary,
    updatedAt: Number(entry.updatedAt) || 0,
    channels,
  };
}

function readableChannels(guild) {
  const me = guild?.members?.me ?? null;
  return [...(guild?.channels?.cache?.values?.() ?? [])].filter((channel) => {
    if (!channel || typeof channel.isTextBased !== 'function' || !channel.isTextBased()) return false;
    if (typeof channel.messages?.fetch !== 'function') return false;
    if (me && typeof channel.permissionsFor === 'function') {
      try {
        const perms = channel.permissionsFor(me);
        if (
          perms
          && typeof perms.has === 'function'
          && (!perms.has('ViewChannel') || !perms.has('ReadMessageHistory'))
        ) {
          return false;
        }
      } catch {
        // Vérification impossible : on tentera la lecture.
      }
    }
    return true;
  });
}

// Récupère les messages manquants depuis la dernière analyse. Discord renvoie
// les messages du plus récent au plus ancien, sur plusieurs pages si besoin.
async function fetchChannelMessages(channel, lastAt) {
  const messages = [];
  let before = null;

  for (let page = 0; page < AI_AUTO_MAX_PAGES; page += 1) {
    const options = { limit: AI_AUTO_FETCH_LIMIT };
    if (before) options.before = before;
    const batch = await channel.messages.fetch(options);
    if (!batch || batch.size === 0) break;

    const list = [...batch.values()];
    messages.push(...list);
    const oldest = list[list.length - 1];
    const oldestAt = Number(oldest?.createdTimestamp ?? 0);

    // Première analyse : un seul paquet, on garde les 10 dernières minutes.
    if (!lastAt) break;
    if (batch.size < AI_AUTO_FETCH_LIMIT || oldestAt <= lastAt) break;
    before = oldest.id;
  }

  return messages;
}

async function analyseGuild(guild, now = Date.now()) {
  const state = loadAutoState();
  const guildId = String(guild.id);
  const previous = state[guildId] ?? { summary: '', updatedAt: 0, channels: {} };
  const previousChannels = previous.channels ?? {};
  const nextChannels = {};
  const sections = [];
  const prefix = db.getGuild(guildId).prefix || PREFIX;

  for (const channel of readableChannels(guild)) {
    const lastAt = Number(previousChannels[channel.id]?.lastAt ?? 0);
    let fetched;
    try {
      fetched = await fetchChannelMessages(channel, lastAt);
    } catch {
      if (previousChannels[channel.id]) nextChannels[channel.id] = previousChannels[channel.id];
      continue;
    }
    if (!fetched.length) {
      if (previousChannels[channel.id]) nextChannels[channel.id] = previousChannels[channel.id];
      continue;
    }

    const newestAt = fetched.reduce((max, msg) => Math.max(max, Number(msg.createdTimestamp ?? 0)), 0);
    nextChannels[channel.id] = { lastAt: newestAt || lastAt };

    const fresh = fetched.filter((msg) => {
      if (!msg || msg.author?.bot) return false;
      const time = Number(msg.createdTimestamp ?? 0);
      return lastAt ? time > lastAt : time >= now - AI_AUTO_INTERVAL;
    });
    if (!fresh.length) continue;

    const transcript = buildTranscript(fresh, {
      prefix,
      limit: AI_AUTO_MAX_LINES,
      maxLength: AI_AUTO_MAX_CHANNEL,
      maxLine: AI_AUTO_MAX_LINE,
    });
    if (transcript) sections.push({ name: channel.name ?? 'salon', transcript });
  }

  let transcript = sections.map((section) => `#${section.name}\n${section.transcript}`).join('\n\n');
  if (transcript.length > AI_AUTO_MAX_TRANSCRIPT) {
    transcript = transcript.slice(-AI_AUTO_MAX_TRANSCRIPT);
  }

  if (!transcript) {
    state[guildId] = { ...previous, channels: nextChannels };
    saveAutoState();
    return null;
  }

  const question = [
    `Serveur : ${guild.name ?? guildId}`,
    previous.summary ? `Résumé précédent :\n${previous.summary}` : '',
    `Nouveaux messages :\n${transcript}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  // Chargement tardif pour éviter une dépendance circulaire avec +ai.
  const { askAI } = require('../commands/snoway-web');
  // Les services gratuits passent d'abord : le quota Gemini reste disponible
  // pour les questions des membres avec +ai.
  const { answer, errors = [] } = await askAI(question, AI_AUTO_PROMPT, `auto:${guildId}`, null, {
    timeoutMs: 120000,
    preferKeyless: true,
  });

  if (!answer) {
    const first = errors[0];
    console.error(
      `[LIA AUTO] ${guild.name ?? guildId} : analyse impossible${first ? ` (${first.provider} ${first.status})` : ''}`,
    );
    // On ne sauvegarde pas les curseurs : les messages seront réessayés.
    return null;
  }

  state[guildId] = {
    summary: String(answer).trim(),
    updatedAt: Date.now(),
    channels: nextChannels,
  };
  saveAutoState();
  console.log(
    `[LIA AUTO] ${guild.name ?? guildId} : résumé mis à jour (${sections.length} salon(s), ${transcript.split(/\s+/).filter(Boolean).length} mots lus)`,
  );
  return state[guildId].summary;
}

async function run(client) {
  if (autoRunning || !client?.guilds?.cache) return;
  autoRunning = true;
  try {
    for (const guild of client.guilds.cache.values()) {
      try {
        await analyseGuild(guild);
      } catch (error) {
        console.error(`[LIA AUTO] ${guild?.name ?? guild?.id ?? 'serveur'} :`, error?.message ?? error);
      }
    }
  } finally {
    autoRunning = false;
  }
}

function stop() {
  if (autoFirstTimer) clearTimeout(autoFirstTimer);
  if (autoTimer) clearInterval(autoTimer);
  autoFirstTimer = null;
  autoTimer = null;
}

function start(client) {
  stop();
  autoFirstTimer = setTimeout(() => {
    run(client).catch(() => null);
  }, AI_AUTO_FIRST_DELAY);
  autoFirstTimer.unref?.();
  autoTimer = setInterval(() => {
    run(client).catch(() => null);
  }, AI_AUTO_INTERVAL);
  autoTimer.unref?.();
}

module.exports = {
  start,
  stop,
  run,
  analyseGuild,
  summaryFor,
  infoFor,
  AI_AUTO_INTERVAL,
  AI_AUTO_PROMPT,
};
