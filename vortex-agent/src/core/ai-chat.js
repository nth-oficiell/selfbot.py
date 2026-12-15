'use strict';

// LIA dans le chat : quand on la mentionne, elle lit les derniers messages du
// salon et répond en texte simple, avec la mémoire de la conversation.
const db = require('./database');
const { PREFIX } = require('./constants');
const { cut, splitText } = require('./helpers');
const { buildTranscript } = require('./ai-context');
const { askAI, AI_DEFAULT_PROMPT } = require('../commands/snoway-web');

const PING_COOLDOWN = new Map();
const PING_COOLDOWN_MS = 6000;
// Un seul appel LIA toutes les 4 secondes par salon : 50 membres ne peuvent
// pas lancer 50 appels d'un coup.
const CHANNEL_COOLDOWN = new Map();
const CHANNEL_COOLDOWN_MS = 4000;
const CHANNEL_BUSY = new Set();

function isMentioned(client, message) {
  if (!client?.user?.id || !message?.mentions) return false;
  return Boolean(
    message.mentions.users?.has(client.user.id) || message.mentions.repliedUser?.id === client.user.id,
  );
}

function stripMention(client, content) {
  return String(content ?? '')
    .replace(new RegExp(`<@!?${client.user.id}>`, 'g'), ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function answerMention(client, message, config) {
  if (!isMentioned(client, message)) return false;

  // Réglage « +ai ping off » : le serveur peut couper les mentions.
  const off = db.getSettings().aiPingOff;
  if (Array.isArray(off) && off.includes(message.guild?.id)) return false;

  const key = `${message.channel.id}:${message.author.id}`;
  const now = Date.now();
  if (now - (PING_COOLDOWN.get(key) ?? 0) < PING_COOLDOWN_MS) return true;
  if (now - (CHANNEL_COOLDOWN.get(message.channel.id) ?? 0) < CHANNEL_COOLDOWN_MS) return true;
  if (CHANNEL_BUSY.has(message.channel.id)) return true;

  PING_COOLDOWN.set(key, now);
  CHANNEL_COOLDOWN.set(message.channel.id, now);
  if (PING_COOLDOWN.size > 1000) PING_COOLDOWN.clear();
  if (CHANNEL_COOLDOWN.size > 1000) CHANNEL_COOLDOWN.clear();
  CHANNEL_BUSY.add(message.channel.id);

  try {
    if (typeof message.channel.sendTyping === 'function') {
      await message.channel.sendTyping().catch(() => null);
    }

    const recent = await message.channel.messages.fetch({ limit: 50 }).catch(() => null);
    const transcript = recent
      ? buildTranscript(recent, {
          prefix: config?.prefix || PREFIX,
          ignoreId: message.id,
          limit: 40,
          maxLength: 8000,
          maxLine: 400,
        })
      : '';
    const asked = stripMention(client, message.content) || 'Présente-toi en une phrase.';
    const author = message.member?.displayName ?? message.author?.username ?? 'ce membre';

    // Le propriétaire peut changer la consigne avec « +ai prompt » : elle
    // s'applique aussi aux mentions.
    const basePrompt = String(db.getSettings().aiPrompt ?? '').trim() || AI_DEFAULT_PROMPT;
    const prompt = `${basePrompt} Tu réponds à une mention dans un salon Discord : tiens compte des derniers messages et réponds directement à ${author}. Ne répète pas la question.`;
    const question = `${
      transcript ? `Derniers messages du salon #${message.channel.name ?? 'salon'} :\n${transcript}\n\n` : ''
    }${author} te mentionne : ${asked}`;

    const { answer, errors = [] } = await askAI(
      question,
      prompt,
      `${message.guild?.id ?? 'dm'}:${message.author.id}`,
      // Seule la question de l'utilisateur entre en mémoire, jamais le transcript.
      asked,
    );

    if (answer) {
      const chunks = splitText(answer, 1900);
      await message.reply({
        content: chunks[0],
        allowedMentions: { parse: [], repliedUser: false },
      });
      for (const chunk of chunks.slice(1)) {
        await message.channel.send({ content: chunk, allowedMentions: { parse: [] } }).catch(() => null);
      }
    } else {
      const first = errors[0];
      const reason = first ? `${first.provider} ${first.status}` : 'aucune réponse';
      await message
        .reply({
          content: `Je n’ai pas pu répondre (${cut(reason, 80)}). Lance \`+ai test\` pour voir la clé.`,
          allowedMentions: { parse: [], repliedUser: false },
        })
        .catch(() => null);
    }
  } catch (error) {
    console.error('[LIA] mention :', error?.message ?? error);
  } finally {
    CHANNEL_BUSY.delete(message.channel.id);
  }

  return true;
}

module.exports = { answerMention, isMentioned, stripMention };
