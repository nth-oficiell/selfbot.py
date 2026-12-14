'use strict';

// LIA dans le chat : quand on la mentionne, elle lit les derniers messages du
// salon et répond en texte simple, avec la mémoire de la conversation.
const { PREFIX } = require('./constants');
const { cut } = require('./helpers');
const { buildTranscript } = require('./ai-context');
const { askAI, AI_DEFAULT_PROMPT } = require('../commands/snoway-web');

const PING_COOLDOWN = new Map();
const PING_COOLDOWN_MS = 6000;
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

  const key = `${message.channel.id}:${message.author.id}`;
  const now = Date.now();
  if (now - (PING_COOLDOWN.get(key) ?? 0) < PING_COOLDOWN_MS) return true;
  if (CHANNEL_BUSY.has(message.channel.id)) return true;

  PING_COOLDOWN.set(key, now);
  if (PING_COOLDOWN.size > 1000) PING_COOLDOWN.clear();
  CHANNEL_BUSY.add(message.channel.id);

  try {
    if (typeof message.channel.sendTyping === 'function') {
      await message.channel.sendTyping().catch(() => null);
    }

    const recent = await message.channel.messages.fetch({ limit: 15 }).catch(() => null);
    const transcript = recent ? buildTranscript(recent, { prefix: config?.prefix || PREFIX }) : '';
    const asked = stripMention(client, message.content) || 'Présente-toi en une phrase.';
    const author = message.member?.displayName ?? message.author?.username ?? 'ce membre';

    // Consigne dédiée : tenir compte du salon et répondre à la bonne personne.
    const prompt = `${AI_DEFAULT_PROMPT} Tu réponds à une mention dans un salon Discord : tiens compte des derniers messages et réponds directement à ${author}. Ne répète pas la question.`;
    const question = `${
      transcript ? `Derniers messages du salon #${message.channel.name ?? 'salon'} :\n${transcript}\n\n` : ''
    }${author} te mentionne : ${asked}`;

    const { answer, errors = [] } = await askAI(
      question,
      prompt,
      `${message.guild?.id ?? 'dm'}:${message.author.id}`,
    );

    if (answer) {
      await message.reply({
        content: cut(answer, 1900),
        allowedMentions: { parse: [], repliedUser: false },
      });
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
