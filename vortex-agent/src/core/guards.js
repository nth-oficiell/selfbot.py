'use strict';

const { PermissionFlagsBits } = require('discord.js');
const { isOwner } = require('./owners');

const PERMISSION_LABELS = {
  Administrator: 'Administrateur',
  BanMembers: 'Bannir des membres',
  KickMembers: 'Expulser des membres',
  ManageChannels: 'Gérer les salons',
  ManageGuild: 'Gérer le serveur',
  ManageMessages: 'Gérer les messages',
  ManageRoles: 'Gérer les rôles',
  ModerateMembers: 'Exclure temporairement des membres',
  ManageNicknames: 'Gérer les pseudos',
  ViewChannel: 'Voir les salons',
  SendMessages: 'Envoyer des messages',
  ReadMessageHistory: 'Voir l’historique des messages',
  AttachFiles: 'Joindre des fichiers',
  AddReactions: 'Ajouter des réactions',
  EmbedLinks: 'Intégrer des liens',
  UseExternalEmojis: 'Utiliser des émojis externes',
};

function missingPermissions(member, permissionNames = []) {
  if (!member) return permissionNames;
  if (isOwner(member)) return [];
  return permissionNames
    .filter((name) => {
      const flag = PermissionFlagsBits[name];
      if (flag === undefined) return false;
      return !member.permissions.has(flag);
    })
    .map((name) => PERMISSION_LABELS[name] ?? name);
}

function hierarchyProblem(author, target, guild) {
  if (!target) return null;
  if (target.id === author.id) return 'Tu ne peux pas t’appliquer cette action à toi-même.';
  if (target.id === guild.members.me.id) return 'Je ne peux pas m’appliquer cette action à moi-même.';
  if (isOwner(author)) return null;
  if (guild.ownerId === author.id) return null;

  // ctx.author est un User : on récupère le membre du serveur pour lire ses rôles.
  const authorMember = author.roles ? author : guild.members.cache.get(author.id);
  const authorTop = authorMember?.roles?.highest?.position ?? 0;
  const targetTop = target.roles?.highest?.position ?? 0;
  if (!authorMember || targetTop >= authorTop) return 'Ce membre possède un rôle égal ou supérieur au tien.';
  return null;
}

module.exports = {
  PERMISSION_LABELS,
  missingPermissions,
  hierarchyProblem,
};