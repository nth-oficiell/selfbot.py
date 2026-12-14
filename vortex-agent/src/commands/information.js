'use strict';

const { ChannelType, version } = require('discord.js');
const comp = require('../core/components');
const snipes = require('../core/snipes');
const { COLORS } = require('../core/constants');
const { resolveTarget, resolveChannel, cut, stripId } = require('../core/helpers');
const { PERMISSION_LABELS } = require('../core/guards');
const { formatDuration, formatTimestamp } = require('../core/duration');

const CHANNEL_TYPES = {
  [ChannelType.GuildText]: 'Salon textuel',
  [ChannelType.GuildVoice]: 'Salon vocal',
  [ChannelType.GuildCategory]: 'Catégorie',
  [ChannelType.GuildAnnouncement]: 'Salon d’annonces',
  [ChannelType.AnnouncementThread]: 'Fil d’annonces',
  [ChannelType.PublicThread]: 'Fil public',
  [ChannelType.PrivateThread]: 'Fil privé',
  [ChannelType.GuildStageVoice]: 'Conférence',
  [ChannelType.GuildForum]: 'Forum',
  [ChannelType.GuildMedia]: 'Média',
};

function channelType(type) {
  return CHANNEL_TYPES[type] ?? 'Autre';
}

function roleList(member, limit = 12) {
  const roles = [...member.roles.cache.values()]
    .filter((role) => role.id !== member.guild.id)
    .sort((a, b) => b.position - a.position);

  if (!roles.length) return 'Aucun';
  const shown = roles.slice(0, limit).map((role) => `<@&${role.id}>`).join(' · ');
  return roles.length > limit ? `${shown}\n${comp.note(`+ ${roles.length - limit} autre(s)`)}` : shown;
}

function permissionList(member, limit = 25) {
  const names = member.permissions.toArray();
  if (!names.length) return 'Aucune';

  const labels = names.slice(0, limit).map((name) => PERMISSION_LABELS[name] ?? name);
  const extra = names.length > limit ? ` ${comp.note(`+ ${names.length - limit}`)}` : '';
  return `${labels.join(' · ')}${extra}`;
}

// Retrouve un membre, un utilisateur ou l'auteur, sans jamais planter.
async function findUser(ctx) {
  const hasInput = Array.isArray(ctx.args) && ctx.args.length > 0;
  const target = hasInput ? resolveTarget(ctx.message, ctx.args) : { id: ctx.author.id, member: null, user: ctx.author };

  if (!target.id) return { error: true };

  const member = target.member ?? (await ctx.guild.members.fetch(target.id).catch(() => null));
  const user = target.user ?? member?.user ?? (await ctx.client.users.fetch(target.id).catch(() => null));

  if (!user) return { error: true };
  return { target, member, user };
}

function missingUser(ctx) {
  return ctx.fail(
    'Membre introuvable',
    `Mentionne un membre valide ou fournis son identifiant.\n\`${ctx.command.usage}\``,
  );
}

// Envoie le panneau avec l'image intégrée. Si Discord refuse le fichier,
// la même fiche part avec un simple lien.
async function sendImagePanel(ctx, { eyebrow, title, fields, url }) {
  const build = (withFile) =>
    comp.panel({
      eyebrow,
      title,
      body: withFile ? undefined : `[Ouvrir l’image](${url})`,
      fields,
      files: withFile ? [comp.file(url)] : [],
      color: COLORS.primary,
    });

  try {
    return await ctx.reply(build(true));
  } catch {
    return ctx.reply(build(false));
  }
}

async function avatarPanel(ctx, eyebrow, title) {
  const found = await findUser(ctx);
  if (found.error) return missingUser(ctx);

  const url = found.user.displayAvatarURL({ size: 4096, extension: 'png' });
  const fields = [
    { name: 'Membre', value: `<@${found.user.id}> (${found.user.tag})` },
    { name: 'Identifiant', value: `\`${found.user.id}\`` },
    { name: 'Lien direct', value: `[image](${url})` },
  ];

  return sendImagePanel(ctx, { eyebrow, title, fields, url });
}

const information = [
  {
    name: 'avatar',
    category: 'utilities',
    description: 'Afficher l’avatar d’un membre',
    usage: '+avatar [membre]',
    async execute(ctx) {
      return avatarPanel(ctx, 'Profil', 'Avatar');
    },
  },
  {
    name: 'banner',
    category: 'utilities',
    description: 'Afficher la bannière d’un membre',
    usage: '+banner [membre]',
    async execute(ctx) {
      const found = await findUser(ctx);
      if (found.error) return missingUser(ctx);

      const user =
        typeof found.user.fetch === 'function'
          ? await found.user.fetch(true).catch(() => found.user)
          : found.user;
      const url = user.bannerURL?.({ size: 4096, extension: 'png' }) ?? null;

      if (!url) {
        return ctx.info('Aucune bannière', `<@${found.user.id}> n’a pas de bannière visible.`, [
          { name: 'Membre', value: `${found.user.tag}` },
          { name: 'Astuce', value: 'Une bannière apparaît avec Nitro ou un profil de serveur.' },
        ]);
      }

      return sendImagePanel(ctx, {
        eyebrow: 'Profil',
        title: 'Bannière',
        url,
        fields: [
          { name: 'Membre', value: `<@${found.user.id}> (${found.user.tag})` },
          { name: 'Lien direct', value: `[image](${url})` },
        ],
      });
    },
  },
  {
    name: 'pfp',
    category: 'utilities',
    description: 'Afficher la photo de profil d’un membre',
    usage: '+pfp [membre]',
    async execute(ctx) {
      return avatarPanel(ctx, 'Profil', 'Photo de profil');
    },
  },
  {
    name: 'userinfo',
    category: 'utilities',
    description: 'Afficher les informations d’un compte',
    usage: '+userinfo [membre]',
    async execute(ctx) {
      const found = await findUser(ctx);
      if (found.error) return missingUser(ctx);

      const { member, user } = found;
      const activeCases = ctx.cfg.cases.entries.filter((entry) => entry.userId === user.id && entry.active);
      const warns = activeCases.filter((entry) => entry.type === 'warn').length;

      return ctx.reply(
        comp.panel({
          eyebrow: 'Profil',
          title: user.tag,
          subtitle: `Identifiant ${user.id}`,
          fields: [
            { name: 'Membre', value: `<@${user.id}>` },
            { name: 'Compte créé', value: formatTimestamp(user.createdTimestamp) },
            { name: 'Arrivée sur le serveur', value: member?.joinedTimestamp ? formatTimestamp(member.joinedTimestamp) : '—' },
            { name: 'Bot', value: user.bot ? 'Oui' : 'Non' },
            { name: 'Pseudo sur le serveur', value: member?.nickname ? cut(member.nickname, 100) : '—' },
            { name: 'Rôles', value: member ? roleList(member, 10) : '—' },
            { name: 'Sanctions actives', value: `${activeCases.length}${warns ? ` ${comp.note(`· ${warns} avertissement(s)`)}` : ''}` },
          ],
          color: COLORS.primary,
        }),
      );
    },
  },
  {
    name: 'serverinfo',
    category: 'utilities',
    description: 'Afficher les informations du serveur',
    usage: '+serverinfo',
    async execute(ctx) {
      const { guild } = ctx;
      const owner = await guild.fetchOwner().catch(() => null);
      const humans = guild.members.cache.filter((member) => !member.user.bot).size;
      const bots = guild.members.cache.filter((member) => member.user.bot).size;
      const text = guild.channels.cache.filter((channel) => channel.type === ChannelType.GuildText).size;
      const voice = guild.channels.cache.filter((channel) => channel.type === ChannelType.GuildVoice).size;

      return ctx.reply(
        comp.panel({
          eyebrow: 'Serveur',
          title: guild.name,
          subtitle: `Identifiant ${guild.id}`,
          fields: [
            { name: 'Propriétaire', value: owner ? `<@${owner.id}> (${owner.user.tag})` : '—' },
            { name: 'Créé le', value: formatTimestamp(guild.createdTimestamp) },
            { name: 'Membres', value: `${guild.memberCount}${comp.note(` · ${humans} humains · ${bots} bots en cache`)}` },
            { name: 'Salons', value: `${guild.channels.cache.size} au total${comp.note(` · ${text} textuels · ${voice} vocaux`)}` },
            { name: 'Rôles', value: `${guild.roles.cache.size}` },
            { name: 'Boosts', value: `${guild.premiumSubscriptionCount ?? 0}${comp.note(` · niveau ${guild.premiumTier ?? 0}`)}` },
            { name: 'Émojis et autocollants', value: `${guild.emojis.cache.size} émojis${comp.note(` · ${guild.stickers.cache.size} autocollants`)}` },
          ],
          footer: `Vérification du serveur : ${guild.verificationLevel}`,
          color: COLORS.base,
        }),
      );
    },
  },
  {
    name: 'botinfo',
    category: 'utilities',
    description: 'Afficher l’état et la version du bot',
    usage: '+botinfo',
    async execute(ctx) {
      const memory = process.memoryUsage();
      const startedAt = Date.now() - ctx.client.uptime;

      return ctx.reply(
        comp.panel({
          eyebrow: 'Système',
          title: comp.BRAND,
          subtitle: `Préfixe ${ctx.prefix}`,
          fields: [
            { name: 'En ligne depuis', value: `${formatDuration(ctx.client.uptime)}${comp.note(` · ${formatTimestamp(startedAt)}`)}` },
            { name: 'Latence', value: `${Math.round(ctx.client.ws.ping)} ms` },
            { name: 'Mémoire', value: `${Math.round(memory.heapUsed / 1024 / 1024)} Mo ${comp.note(`· sur ${Math.round(memory.heapTotal / 1024 / 1024)} Mo`)}` },
            { name: 'Serveurs', value: `${ctx.client.guilds.cache.size}` },
            { name: 'Commandes', value: `${ctx.client.commands.size}` },
            { name: 'discord.js', value: version },
            { name: 'Node.js', value: process.version },
          ],
          footer: 'État mesuré en direct',
          color: COLORS.primary,
        }),
      );
    },
  },
  {
    name: 'member',
    category: 'utilities',
    description: 'Afficher la fiche d’un membre du serveur',
    usage: '+member [membre]',
    async execute(ctx) {
      const found = await findUser(ctx);
      if (found.error) return missingUser(ctx);

      if (!found.member) {
        return ctx.fail('Membre absent', `<@${found.user.id}> n’est pas sur ce serveur.`);
      }

      const { member } = found;
      const topRole = member.roles.highest;
      const keyPermissions = ['Administrator', 'ManageGuild', 'ManageChannels', 'ManageRoles', 'ManageMessages', 'KickMembers', 'BanMembers']
        .filter((name) => member.permissions.has(name))
        .map((name) => PERMISSION_LABELS[name] ?? name);

      return ctx.reply(
        comp.panel({
          eyebrow: 'Serveur',
          title: member.user.tag,
          subtitle: `Identifiant ${member.id}`,
          fields: [
            { name: 'Mention', value: `<@${member.id}>` },
            { name: 'Pseudo', value: member.nickname ? cut(member.nickname, 100) : 'Aucun' },
            { name: 'Rôle le plus haut', value: topRole ? `<@&${topRole.id}>` : 'Aucun' },
            { name: 'Rôles', value: roleList(member, 15) },
            { name: 'Arrivée', value: member.joinedTimestamp ? formatTimestamp(member.joinedTimestamp) : '—' },
            { name: 'Compte créé', value: formatTimestamp(member.user.createdTimestamp) },
            { name: 'Permissions clés', value: keyPermissions.length ? keyPermissions.join(' · ') : 'Aucune' },
            { name: 'Booste depuis', value: member.premiumSinceTimestamp ? formatTimestamp(member.premiumSinceTimestamp) : '—' },
          ],
          color: COLORS.base,
        }),
      );
    },
  },
  {
    name: 'boosters',
    category: 'utilities',
    description: 'Lister les membres qui boostent le serveur',
    usage: '+boosters',
    async execute(ctx) {
      const boosters = [...ctx.guild.members.cache.values()]
        .filter((member) => member.premiumSinceTimestamp)
        .sort((a, b) => (a.premiumSinceTimestamp ?? 0) - (b.premiumSinceTimestamp ?? 0));

      if (!boosters.length) {
        return ctx.info('Aucun booster', 'Personne ne booste le serveur pour le moment.', [
          { name: 'Niveau', value: `${ctx.guild.premiumTier ?? 0}` },
        ]);
      }

      const lines = boosters
        .slice(0, 20)
        .map((member) => `**${member.user.tag}** ${comp.note(`· depuis ${formatTimestamp(member.premiumSinceTimestamp, 'R')}`)}`)
        .join('\n');

      return ctx.reply(
        comp.panel({
          eyebrow: 'Serveur',
          title: 'Boosters',
          subtitle: `${ctx.guild.premiumSubscriptionCount ?? 0} boost(s) · niveau ${ctx.guild.premiumTier ?? 0}`,
          body: lines.slice(0, 3200),
          fields: boosters.length > 20 ? [{ name: 'Note', value: `${boosters.length - 20} booster(s) non affiché(s)` }] : [],
          footer: `${boosters.length} booster(s) en cache`,
          color: COLORS.boost,
        }),
      );
    },
  },
  {
    name: 'myperm',
    category: 'utilities',
    description: 'Afficher les permissions d’un membre',
    usage: '+myperm [membre]',
    async execute(ctx) {
      const found = await findUser(ctx);
      if (found.error) return missingUser(ctx);

      if (!found.member) {
        return ctx.fail('Membre absent', `<@${found.user.id}> n’est pas sur ce serveur.`);
      }

      return ctx.reply(
        comp.panel({
          eyebrow: 'Permission',
          title: `Permissions de ${found.member.user.tag}`,
          subtitle: `Identifiant ${found.member.id}`,
          fields: [
            { name: 'Membre', value: `<@${found.member.id}>` },
            { name: 'Rôle le plus haut', value: found.member.roles.highest ? `<@&${found.member.roles.highest.id}>` : 'Aucun' },
            { name: 'Total', value: `${found.member.permissions.toArray().length} permission(s)` },
            { name: 'Liste', value: permissionList(found.member) },
          ],
          color: COLORS.primary,
        }),
      );
    },
  },
  {
    name: 'channel',
    category: 'utilities',
    description: 'Afficher les informations d’un salon',
    usage: '+channel [#salon]',
    async execute(ctx) {
      const channel = resolveChannel(ctx.message, ctx.args[0]) ?? ctx.channel;
      const parent = channel.parent ?? null;

      return ctx.reply(
        comp.panel({
          eyebrow: 'Salon',
          title: channel.name ?? channel.id,
          subtitle: `Identifiant ${channel.id}`,
          fields: [
            { name: 'Mention', value: `<#${channel.id}>` },
            { name: 'Type', value: channelType(channel.type) },
            { name: 'Créé le', value: channel.createdTimestamp ? formatTimestamp(channel.createdTimestamp) : '—' },
            { name: 'Catégorie', value: parent ? `${parent.name} ${comp.note(`· ${parent.id}`)}` : 'Aucune' },
            { name: 'Sujet', value: channel.topic ? cut(channel.topic, 300) : '—' },
            { name: 'Mode lent', value: channel.rateLimitPerUser ? `${channel.rateLimitPerUser} s` : 'Désactivé' },
            { name: 'Contenu réservé aux adultes', value: channel.nsfw ? 'Oui' : 'Non' },
          ],
          footer: `Position ${channel.position ?? 0}`,
          color: COLORS.base,
        }),
      );
    },
  },
  {
    name: 'inviteinfo',
    category: 'utilities',
    description: 'Afficher les informations d’une invitation',
    usage: '+inviteinfo <code|lien>',
    async execute(ctx) {
      if (!ctx.args.length) {
        return ctx.fail('Code manquant', `Donne un code ou un lien d’invitation.\n\`${ctx.command.usage}\``);
      }

      const match = ctx.args[0].match(/(?:discord\.gg\/|discord(?:app)?\.com\/invite\/)([\w-]+)/i);
      const code = stripId(match ? match[1] : ctx.args[0]).trim();
      if (!code) return ctx.fail('Code invalide', 'Le lien ne contient aucun code d’invitation.');

      const invite = await ctx.client.fetchInvite(code).catch(() => null);
      if (!invite) {
        return ctx.fail('Invitation introuvable', `Aucune invitation valide pour \`${cut(code, 50)}\`. Elle a peut-être expiré.`);
      }

      return ctx.reply(
        comp.panel({
          eyebrow: 'Invitation',
          title: invite.guild?.name ?? code,
          subtitle: `Code ${invite.code}`,
          fields: [
            { name: 'Serveur', value: invite.guild ? `${invite.guild.name} ${comp.note(`· ${invite.guild.id}`)}` : '—' },
            { name: 'Salon', value: invite.channel ? `#${invite.channel.name}` : '—' },
            { name: 'Créateur', value: invite.inviter ? `${invite.inviter.tag}` : '—' },
            { name: 'Utilisations', value: `${invite.uses ?? 0}${invite.maxUses ? ` / ${invite.maxUses}` : ' · illimitées'}` },
            { name: 'Expire', value: invite.expiresTimestamp ? formatTimestamp(invite.expiresTimestamp) : 'Jamais' },
            { name: 'Créée', value: invite.createdTimestamp ? formatTimestamp(invite.createdTimestamp) : '—' },
            { name: 'Membres en ligne', value: invite.presenceCount !== undefined ? `${invite.presenceCount} / ${invite.memberCount ?? '?'}` : '—' },
          ],
          color: COLORS.primary,
        }),
      );
    },
  },
  {
    name: 'snipe',
    category: 'utilities',
    description: 'Afficher le dernier message supprimé du salon',
    usage: '+snipe',
    async execute(ctx) {
      const entry = snipes.last(ctx.channel.id, 'delete');

      if (!entry) {
        return ctx.info('Rien à afficher', 'Aucun message supprimé vu dans ce salon depuis que le bot est en ligne.');
      }

      return ctx.reply(
        comp.panel({
          eyebrow: 'Dernière suppression',
          title: entry.authorTag ? `Message de ${entry.authorTag}` : 'Message supprimé',
          subtitle: formatTimestamp(entry.at),
          body: cut(entry.content, 1500) || '-# Contenu indisponible',
          fields: [
            { name: 'Auteur', value: entry.authorId ? `<@${entry.authorId}>` : 'Inconnu' },
            { name: 'Fichiers', value: `${entry.attachments}` },
          ],
          footer: 'Mémoire du bot · effacée au redémarrage',
          color: COLORS.error,
        }),
      );
    },
  },
  {
    name: 'stats',
    category: 'utilities',
    description: 'Afficher l’activité du serveur',
    usage: '+stats',
    async execute(ctx) {
      const { guild } = ctx;
      const humans = guild.members.cache.filter((member) => !member.user.bot).size;
      const bots = guild.members.cache.filter((member) => member.user.bot).size;
      const openTickets = Object.keys(ctx.cfg.tickets.open ?? {}).length;
      const activeCases = ctx.cfg.cases.entries.filter((entry) => entry.active).length;
      const warns = ctx.cfg.cases.entries.filter((entry) => entry.type === 'warn').length;
      const giveaways = (ctx.cfg.giveaways?.entries ?? []).filter((entry) => !entry.ended).length;

      return ctx.reply(
        comp.panel({
          eyebrow: 'Statistiques',
          title: guild.name,
          subtitle: `Relevé du ${formatTimestamp(Date.now())}`,
          fields: [
            { name: 'Membres', value: `${guild.memberCount}${comp.note(` · ${humans} humains · ${bots} bots`)}` },
            { name: 'Salons', value: `${guild.channels.cache.size}` },
            { name: 'Rôles', value: `${guild.roles.cache.size}` },
            { name: 'Boosts', value: `${guild.premiumSubscriptionCount ?? 0}${comp.note(` · niveau ${guild.premiumTier ?? 0}`)}` },
            { name: 'Sanctions enregistrées', value: `${ctx.cfg.cases.entries.length}${comp.note(` · ${activeCases} active(s) · ${warns} avertissement(s)`)}` },
            { name: 'Tickets ouverts', value: `${openTickets}` },
            { name: 'Concours en cours', value: `${giveaways}` },
            { name: 'Commandes du bot', value: `${ctx.client.commands.size}` },
          ],
          footer: 'Chiffres du cache Discord',
          color: COLORS.base,
        }),
      );
    },
  },
];

module.exports = information;
