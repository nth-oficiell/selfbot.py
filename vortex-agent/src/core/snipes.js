'use strict';

// Mémoire courte des derniers messages supprimés ou modifiés.
// Volontairement en RAM : rien n'est écrit sur disque, tout repart au redémarrage.
const LIMIT = 100;
const deletes = new Map();
const edits = new Map();

function push(map, channelId, entry) {
  if (!channelId) return;

  const list = map.get(channelId) ?? [];
  list.unshift({ ...entry, at: Date.now() });
  if (list.length > LIMIT) list.length = LIMIT;
  map.set(channelId, list);
}

function rememberDelete(channelId, data) {
  push(deletes, channelId, {
    id: data.id ?? null,
    authorId: data.author?.id ?? null,
    authorTag: data.author?.tag ?? null,
    content: String(data.content ?? '').slice(0, 1800),
    attachments: Number(data.attachments ?? 0),
  });
}

function rememberEdit(channelId, data) {
  push(edits, channelId, {
    id: data.id ?? null,
    authorId: data.author?.id ?? null,
    authorTag: data.author?.tag ?? null,
    before: String(data.before ?? '').slice(0, 1200),
    after: String(data.after ?? '').slice(0, 1200),
    url: data.url ?? null,
  });
}

function last(channelId, kind = 'delete') {
  const map = kind === 'edit' ? edits : deletes;
  return map.get(channelId)?.[0] ?? null;
}

module.exports = {
  rememberDelete,
  rememberEdit,
  last,
};
