'use strict';

// Petits utilitaires partagés par les nouveaux modules de commandes.
const comp = require('./components');
const { COLORS } = require('./constants');
const { resolveTarget, resolveRole, resolveChannel, cut } = require('./helpers');

function panel(options = {}) {
  return comp.panel({ ...options, color: COLORS.base, humor: false });
}

function lineList(items, empty = 'Aucun élément') {
  const list = (items ?? []).filter(Boolean);
  return list.length ? list.join('\n') : empty;
}

async function requireMember(ctx, args = ctx.args, title = 'Membre introuvable') {
  const target = resolveTarget(ctx.message, args);
  if (!target.id) {
    return { error: await ctx.fail(title, 'Mentionne un membre ou donne son identifiant.') };
  }
  const member = target.member ?? (await ctx.guild.members.fetch(target.id).catch(() => null));
  if (!member) {
    return { error: await ctx.fail(title, 'Ce membre n’est pas présent sur le serveur.') };
  }
  return { target, member };
}

function requireRole(ctx, args = ctx.args, title = 'Rôle introuvable') {
  const resolved = resolveRole(ctx.message, args);
  if (!resolved.role) {
    return { error: ctx.fail(title, 'Mentionne un rôle ou donne son nom ou son identifiant.') };
  }
  return resolved;
}

function parsePage(value, fallback = 1) {
  const number = Number.parseInt(value, 10);
  return Number.isFinite(number) && number > 0 ? number : fallback;
}

function booleanArg(value) {
  const word = String(value ?? '').toLowerCase();
  if (['on', 'oui', 'true', 'activer', 'active', 'actif', 'enable'].includes(word)) return true;
  if (['off', 'non', 'false', 'desactiver', 'désactiver', 'inactive', 'inactif', 'disable'].includes(word)) return false;
  return null;
}

function state(value) {
  return value ? 'Actif' : 'Inactif';
}

const IMAGE_TYPES = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
};

// Télécharge une image et l’envoie en pièce jointe dans un panneau gris.
async function replyImage(ctx, { title, body, url, footer }) {
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(9000),
      headers: { 'User-Agent': 'VORTEX-AGENT', Accept: 'image/*' },
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const type = (response.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
    const extension = IMAGE_TYPES[type];
    if (!extension) throw new Error('Format d’image non reconnu');
    const buffer = Buffer.from(await response.arrayBuffer());
    if (!buffer.length || buffer.length > 8 * 1024 * 1024) throw new Error('Image trop lourde');
    const name = `image.${extension}`;
    return ctx.reply(
      panel({ title, body, footer: footer ?? 'Image', files: [comp.file(`attachment://${name}`)] }),
      { files: [{ attachment: buffer, name }] },
    );
  } catch (error) {
    return ctx.reply(
      panel({
        title,
        body: `${body}\n[Ouvrir l’image](${url})`,
        fields: [{ name: 'Affichage direct', value: `Impossible (${cut(error.message ?? error, 80)})` }],
        footer: footer ?? 'Image',
      }),
    );
  }
}

function truncateList(lines, limit = 1800) {
  const text = lines.join('\n');
  return text.length > limit ? `${text.slice(0, limit - 3)}...` : text;
}

module.exports = {
  panel,
  lineList,
  requireMember,
  requireRole,
  parsePage,
  booleanArg,
  state,
  replyImage,
  truncateList,
  resolveTarget,
  resolveRole,
  resolveChannel,
  cut,
};
