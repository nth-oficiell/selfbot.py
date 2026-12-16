'use strict';

const comp = require('./components');
const logs = require('./logs');
const { isOwner } = require('./owners');

const INVITE_PATTERN = /(?:discord\.gg|discord(?:app)?\.com\/invite|discord\.me)\/[a-z0-9-]{2,}/i;
const LINK_PATTERN = /https?:\/\/[^\s<>]+/i;
const SPAM_WINDOW_MS = 5000;
const SPAM_MAX_MESSAGES = 6;
const spamTracker = new Map();
const FILTER_LABELS = {
  links: 'Filtre liens',
  invites: 'Filtre invitations',
  spam: 'Filtre spam',
  words: 'Filtre mots interdits',
};

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parseWords(input) {
  return [
    ...new Set(
      String(input ?? '')
        .split(/[,\n;]+/)
        .map((word) => word.trim().toLowerCase())
        .filter((word) => word.length >= 2 && word.length <= 40),
    ),
  ].slice(0, 200);
}

function isBypassed(member) {
  if (!member) return true;
  if (member.user?.bot) return true;
  if (isOwner(member)) return true;
  return Boolean(member.permissions?.has('ManageMessages') || member.permissions?.has('Administrator'));
}

function matchedWord(content, entries) {
  const text = String(content ?? '');
  if (!text || !entries?.length) return null;
  const lower = text.toLowerCase();
  for (const word of entries) {
    if (!lower.includes(word)) continue;
    const pattern = new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRegExp(word)}($|[^\\p{L}\\p{N}])`, 'iu');
    if (pattern.test(text)) return word;
  }
  return null;
}

// Vérifie un message : liens, invitations, spam et mots interdits.
// Renvoie true si le message a été supprimé.
async function handleMessage(message, member, config) {
  const automod = config.security?.automod;
  if (!automod || isBypassed(member)) return false;

  const content = String(message.content ?? '');
  let reason = null;
  let sanction = 'delete';

  if (automod.invites?.enabled && INVITE_PATTERN.test(content)) {
    reason = 'Invitation non autorisée';
  } else if (automod.links?.enabled && LINK_PATTERN.test(content)) {
    reason = 'Lien non autorisé';
  } else if (automod.words?.enabled && automod.words.entries?.length) {
    const word = matchedWord(content, automod.words.entries);
    if (word) reason = `Mot interdit : ${word}`;
  }

  if (!reason && automod.spam?.enabled) {
    const key = `${message.guild.id}:${member.id}`;
    const now = Date.now();
    const stamps = (spamTracker.get(key) ?? []).filter((time) => now - time < SPAM_WINDOW_MS);
    stamps.push(now);
    spamTracker.set(key, stamps);
    if (spamTracker.size > 5000) spamTracker.clear();
    if (stamps.length >= SPAM_MAX_MESSAGES) {
      spamTracker.delete(key);
      reason = 'Spam';
      sanction = 'timeout';
    }
  }

  if (!reason) return false;

  await message.delete().catch(() => null);
  if (sanction === 'timeout') {
    await member.timeout(5 * 60 * 1000, 'Spam automatique').catch(() => null);
  }

  const notice = await message.channel
    .send(
      comp.payload(
        comp.warning('Message supprimé', `${reason}.`, [{ name: 'Membre', value: `<@${member.id}>` }], 'Automatisation'),
      ),
    )
    .catch(() => null);
  if (notice) {
    const timer = setTimeout(() => notice.delete().catch(() => null), 6000);
    timer.unref?.();
  }

  logs
    .emit(message.guild, config, 'security', {
      title: 'Message supprimé',
      description: `${reason}.`,
      fields: [
        { name: 'Membre', value: `<@${member.id}> (${message.author.tag})` },
        { name: 'Salon', value: `<#${message.channel.id}>` },
        { name: 'Contenu', value: comp.note(String(content).slice(0, 500) || '—') },
      ],
    })
    .catch(() => null);

  return true;
}

function stateLabel(enabled) {
  return enabled ? 'Activé' : 'Désactivé';
}

function buildPanel(config, flash) {
  const automod = config.security.automod;
  const words = automod.words?.entries ?? [];
  const active = Object.keys(FILTER_LABELS).filter((key) => automod[key]?.enabled).length;

  return comp.panel({
    eyebrow: 'Configuration',
    title: 'Automatisations',
    description:
      'Les filtres suppriment les messages interdits. Les membres du staff et les propriétaires ne sont jamais concernés.',
    fields: [
      { name: 'Filtres actifs', value: `${active} / ${Object.keys(FILTER_LABELS).length}` },
      { name: 'Liens', value: stateLabel(automod.links?.enabled) },
      { name: 'Invitations', value: stateLabel(automod.invites?.enabled) },
      { name: 'Spam', value: `${stateLabel(automod.spam?.enabled)} · exclusion de 5 min` },
      {
        name: 'Mots interdits',
        value: `${stateLabel(automod.words?.enabled)} · ${words.length} mot(s)`,
      },
      {
        name: 'Liste',
        value: words.length ? words.slice(0, 30).join(', ') + (words.length > 30 ? '…' : '') : 'Aucun mot enregistré',
      },
    ],
    rows: [
      comp.row(
        comp.button('automod:toggle:links', 'Liens', automod.links?.enabled ? 1 : 2),
        comp.button('automod:toggle:invites', 'Invitations', automod.invites?.enabled ? 1 : 2),
        comp.button('automod:toggle:spam', 'Spam', automod.spam?.enabled ? 1 : 2),
        comp.button('automod:toggle:words', 'Mots interdits', automod.words?.enabled ? 1 : 2),
      ),
      comp.row(
        comp.button('automod:words', 'Modifier les mots interdits', 2),
        comp.button('automod:clear', 'Vider la liste', 2, { disabled: !words.length }),
        comp.button('cfg:root', 'Retour', 2),
      ),
    ],
    hint: flash || 'Clique sur un bouton pour activer ou désactiver un filtre.',
    footer: 'Automatisations',
  });
}

module.exports = {
  FILTER_LABELS,
  parseWords,
  handleMessage,
  buildPanel,
  escapeRegExp,
};
