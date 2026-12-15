'use strict';

// Petits utilitaires partagés par les nouveaux modules de commandes.
const { PermissionFlagsBits } = require('discord.js');
const comp = require('./components');
const { COLORS } = require('./constants');
const { resolveTarget, resolveRole, resolveChannel, cut, stripId } = require('./helpers');

const PERMISSION_ALIASES = {
  voir: 'ViewChannel', voir_salons: 'ViewChannel', view: 'ViewChannel', viewchannel: 'ViewChannel',
  envoyer: 'SendMessages', send: 'SendMessages', sendmessages: 'SendMessages',
  historique: 'ReadMessageHistory', readhistory: 'ReadMessageHistory', readmessagehistory: 'ReadMessageHistory',
  fichiers: 'AttachFiles', attach: 'AttachFiles', attachfiles: 'AttachFiles',
  liens: 'EmbedLinks', embed: 'EmbedLinks', embedlinks: 'EmbedLinks',
  reactions: 'AddReactions', addreactions: 'AddReactions',
  gerer_salons: 'ManageChannels', managechannels: 'ManageChannels',
  gerer_roles: 'ManageRoles', manageroles: 'ManageRoles',
  gerer_messages: 'ManageMessages', managemessages: 'ManageMessages',
  gerer_webhooks: 'ManageWebhooks', managewebhooks: 'ManageWebhooks',
  gerer_serveur: 'ManageGuild', manageserver: 'ManageGuild', manageguild: 'ManageGuild',
  expulser: 'KickMembers', kick: 'KickMembers', kickmembers: 'KickMembers',
  bannir: 'BanMembers', ban: 'BanMembers', banmembers: 'BanMembers',
  moderer: 'ModerateMembers', timeout: 'ModerateMembers', moderatemembers: 'ModerateMembers',
  mentionner: 'MentionEveryone', everyone: 'MentionEveryone', mentioneveryone: 'MentionEveryone',
  administrateur: 'Administrator', admin: 'Administrator', administrator: 'Administrator',
  vocal: 'Connect', connect: 'Connect', connecter: 'Connect',
  parler: 'Speak', speak: 'Speak',
  audit: 'ViewAuditLog', viewauditlog: 'ViewAuditLog', viewaudit: 'ViewAuditLog',
  pseudos: 'ManageNicknames', managenicknames: 'ManageNicknames',
  expressions: 'ManageEmojisAndStickers', manageemojis: 'ManageEmojisAndStickers',
  evenements: 'ManageEvents', manageevents: 'ManageEvents',
  fils: 'CreatePublicThreads', threads: 'CreatePublicThreads',
};

function permissionKey(input) {
  const raw = String(input ?? '').trim();
  if (!raw) return null;
  if (PermissionFlagsBits[raw] !== undefined) return raw;
  const alias = PERMISSION_ALIASES[raw.toLowerCase().replace(/[^a-z_]/g, '_')];
  if (alias && PermissionFlagsBits[alias] !== undefined) return alias;
  return null;
}

function permissionLabel(name) {
  return String(name).replace(/([a-z])([A-Z])/g, '$1 $2');
}

function confirmed(ctx, word = 'confirmer') {
  return (ctx.args ?? []).some((arg) => String(arg).toLowerCase() === word);
}

function resolveTargetLoose(message, args, guild) {
  const target = resolveTarget(message, args);
  if (target.id) return target;
  const raw = args[0] ? stripId(args[0]) : '';
  if (!/^\d{17,20}$/.test(raw)) return { id: null, consumed: 0, reason: args.join(' ') };
  const member = guild?.members?.cache?.get?.(raw) ?? null;
  return { id: raw, member, user: member?.user ?? null, consumed: 1, reason: args.slice(1).join(' ') };
}

function resolveOverwriteTarget(message, args, guild) {
  const member = message.mentions?.members?.first?.() ?? null;
  const role = message.mentions?.roles?.first?.() ?? null;
  if (member) return { id: member.id, type: 'member', label: `<@${member.id}>`, consumed: 1 };
  if (role) return { id: role.id, type: 'role', label: `<@&${role.id}>`, consumed: 1 };
  const raw = args[0] ? stripId(args[0]) : '';
  if (!/^\d{17,20}$/.test(raw)) return null;
  if (guild?.members?.cache?.has?.(raw)) return { id: raw, type: 'member', label: `<@${raw}>`, consumed: 1 };
  const foundRole = guild?.roles?.cache?.get?.(raw);
  if (foundRole) return { id: raw, type: 'role', label: `<@&${raw}>`, consumed: 1 };
  return null;
}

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
  resolveTargetLoose,
  resolveOverwriteTarget,
  resolveRole,
  resolveChannel,
  permissionKey,
  permissionLabel,
  confirmed,
  cut,
};
