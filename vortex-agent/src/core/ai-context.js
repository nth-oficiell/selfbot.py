'use strict';

// Transforme les derniers messages d'un salon en texte court pour LIA.
// Les commandes et les messages sans texte sont ignorés.
function buildTranscript(messages, options = {}) {
  const { prefix = '+', limit = 12, maxLength = 1800, maxLine = 200, ignoreId = null } = options;
  const list = messages?.values ? [...messages.values()] : Array.isArray(messages) ? [...messages] : [];
  const lines = [];

  // Discord renvoie le message le plus récent en premier.
  for (const message of list.reverse()) {
    // Le message qui déclenche la réponse n'est pas répété dans le contexte.
    if (ignoreId && message?.id === ignoreId) continue;
    const raw = String(message?.content ?? '').trim();
    if (!raw || raw.startsWith(prefix)) continue;

    const name =
      message.member?.displayName ?? message.author?.globalName ?? message.author?.username ?? 'membre';
    const text = raw
      .replace(/<@!?\d+>/g, '@membre')
      .replace(/<#\d+>/g, '#salon')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, maxLine);

    if (text) lines.push(`${name}: ${text}`);
  }

  return lines.slice(-limit).join('\n').slice(-maxLength);
}

module.exports = { buildTranscript };
