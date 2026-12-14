'use strict';

const { ChannelType, PermissionFlagsBits } = require('discord.js');
const comp = require('../core/components');
const { COLORS } = require('../core/constants');
const { cut } = require('../core/helpers');
const { formatTimestamp } = require('../core/duration');

const PAGE_SIZE = 10;
const MAX_BRING = 100;
const REPO_URL = 'https://github.com/nth-oficiell/selfbot.py';

const CHANNEL_TYPES = {
  [ChannelType.GuildText]: 'Textuel',
  [ChannelType.GuildVoice]: 'Vocal',
  [ChannelType.GuildCategory]: 'Catégorie',
  [ChannelType.GuildAnnouncement]: 'Annonces',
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

// Accepte "2", "page 2" ou "page=2".
function pageFrom(args, offset = 0) {
  const token = (args[offset] ?? '').toLowerCase().replace(/^page\s*=?/, '');
  const parsed = Number.parseInt(token, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
}

function paginate(list, page, perPage = PAGE_SIZE) {
  const totalPages = Math.max(1, Math.ceil(list.length / perPage));
  const current = Math.min(Math.max(1, page), totalPages);
  const start = (current - 1) * perPage;
  return {
    items: list.slice(start, start + perPage),
    page: current,
    totalPages,
    start,
    total: list.length,
  };
}

function footerFor(page, noun) {
  return `${page.total} ${noun} · page ${page.page}/${page.totalPages}`;
}

function emptyPage(ctx, title, body) {
  return ctx.info(title, body, [{ name: 'Suite', value: 'Change de page avec un numéro, par exemple `2`.' }]);
}

const informationExtra = [
  {
    name: 'alladmin',
    category: 'utilities',
    description: 'Lister les membres qui ont la permission Administrateur',
    usage: '+alladmin [page]',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const admins = [...ctx.guild.members.cache.values()]
        .filter((member) => member.permissions.has(PermissionFlagsBits.Administrator))
        .sort((a, b) => a.user.username.localeCompare(b.user.username));

      if (!admins.length) {
        return emptyPage(ctx, 'Aucun administrateur', 'Aucun membre en cache ne possède la permission Administrateur.');
      }

      const page = paginate(admins, pageFrom(ctx.args));
      const body = page.items
        .map((member, index) => {
          const position = page.start + index + 1;
          return `**${position}.** <@${member.id}> ${comp.note(`· ${member.user.tag} · ${member.id}`)}`;
        })
        .join('\n');

      return ctx.reply(
        comp.panel({
          eyebrow: 'Serveur',
          title: 'Administrateurs',
          subtitle: `${admins.length} membre(s) avec tous les droits`,
          body,
          fields: [{ name: 'Page', value: `${page.page}/${page.totalPages}` }],
          footer: footerFor(page, 'administrateur(s)'),
          color: COLORS.security,
        }),
      );
    },
  },
  {
    name: 'allbots',
    category: 'utilities',
    description: 'Lister les bots présents sur le serveur',
    usage: '+allbots [page]',
    async execute(ctx) {
      const bots = [...ctx.guild.members.cache.values()]
        .filter((member) => member.user.bot)
        .sort((a, b) => (a.joinedTimestamp ?? 0) - (b.joinedTimestamp ?? 0));

      if (!bots.length) {
        return emptyPage(ctx, 'Aucun bot', 'Aucun bot en cache sur ce serveur.');
      }

      const page = paginate(bots, pageFrom(ctx.args));
      const body = page.items
        .map((member, index) => {
          const position = page.start + index + 1;
          const joined = member.joinedTimestamp ? ` · arrivé ${formatTimestamp(member.joinedTimestamp, 'R')}` : '';
          return `**${position}.** ${cut(member.user.tag, 60)} ${comp.note(`· ${member.id}${joined}`)}`;
        })
        .join('\n');

      return ctx.reply(
        comp.panel({
          eyebrow: 'Serveur',
          title: 'Bots',
          subtitle: `${bots.length} bot(s) en cache`,
          body,
          fields: [{ name: 'Page', value: `${page.page}/${page.totalPages}` }],
          footer: footerFor(page, 'bot(s)'),
          color: COLORS.primary,
        }),
      );
    },
  },
  {
    name: 'allchannel',
    category: 'utilities',
    description: 'Lister tous les salons du serveur',
    usage: '+allchannel [page]',
    async execute(ctx) {
      const channels = [...ctx.guild.channels.cache.values()]
        .filter((channel) => channel.type !== ChannelType.GuildCategory)
        .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));

      if (!channels.length) {
        return emptyPage(ctx, 'Aucun salon', 'Aucun salon en cache sur ce serveur.');
      }

      const page = paginate(channels, pageFrom(ctx.args));
      const body = page.items
        .map((channel, index) => {
          const position = page.start + index + 1;
          const parent = channel.parent ? channel.parent.name : 'Sans catégorie';
          return `**${position}.** <#${channel.id}> ${comp.note(`· ${channelType(channel.type)} · ${cut(parent, 40)}`)}`;
        })
        .join('\n');

      return ctx.reply(
        comp.panel({
          eyebrow: 'Serveur',
          title: 'Salons',
          subtitle: `${channels.length} salon(s)`,
          body,
          fields: [{ name: 'Page', value: `${page.page}/${page.totalPages}` }],
          footer: footerFor(page, 'salon(s)'),
          color: COLORS.base,
        }),
      );
    },
  },
  {
    name: 'vocal',
    category: 'utilities',
    description: 'Lister les membres connectés en vocal',
    usage: '+vocal',
    async execute(ctx) {
      const connected = [...ctx.guild.members.cache.values()].filter(
        (member) => member.voice && member.voice.channelId,
      );

      if (!connected.length) {
        return ctx.info('Personne en vocal', 'Aucun membre en cache n’est connecté à un salon vocal.');
      }

      const byChannel = new Map();
      for (const member of connected) {
        const channel = member.voice.channel;
        if (!channel) continue;
        if (!byChannel.has(channel.id)) byChannel.set(channel.id, { channel, members: [] });
        byChannel.get(channel.id).members.push(member);
      }

      if (!byChannel.size) {
        return ctx.info('Personne en vocal', 'Aucun membre en cache n’est connecté à un salon vocal.');
      }

      const blocks = [...byChannel.values()]
        .sort((a, b) => b.members.length - a.members.length)
        .slice(0, 8)
        .map(({ channel, members }) => {
          const names = members
            .slice(0, 15)
            .map((member) => `<@${member.id}>`)
            .join(' · ');
          const more = members.length > 15 ? ` ${comp.note(`+ ${members.length - 15}`)}` : '';
          return `**${cut(channel.name, 60)}** ${comp.note(`· ${members.length}`)}\n${names}${more}`;
        });

      return ctx.reply(
        comp.panel({
          eyebrow: 'Vocal',
          title: 'Membres connectés',
          subtitle: `${connected.length} membre(s) dans ${byChannel.size} salon(s)`,
          body: blocks.join('\n\n').slice(0, 3400),
          footer: 'Données du cache Discord',
          color: COLORS.primary,
        }),
      );
    },
  },
  {
    name: 'support',
    category: 'utilities',
    description: 'Afficher les commandes d’aide et le dépôt du bot',
    usage: '+support',
    async execute(ctx) {
      return ctx.reply(
        comp.panel({
          eyebrow: 'Aide',
          title: 'Support',
          body: 'Voici où trouver de l’aide sans attendre.',
          fields: [
            { name: 'Commandes', value: `\`${ctx.prefix}help\` puis \`${ctx.prefix}help all\`` },
            { name: 'Tickets', value: `\`${ctx.prefix}ticket\` pour ouvrir un ticket, \`${ctx.prefix}ticket categorie\` pour configurer` },
            { name: 'Avis', value: `\`${ctx.prefix}ratings\` pour voir les notes du support` },
            { name: 'Code source', value: `[Dépôt GitHub](${REPO_URL})` },
          ],
          footer: `Préfixe ${ctx.prefix} · installation avec deploy.js`,
          color: COLORS.primary,
        }),
      );
    },
  },
  {
    name: 'bringall',
    category: 'utilities',
    description: 'Déplacer les membres en vocal vers ton salon',
    usage: '+bringall',
    userPerms: ['MoveMembers'],
    botPerms: ['MoveMembers'],
    async execute(ctx) {
      const target = ctx.member?.voice?.channel ?? null;
      if (!target) {
        return ctx.fail('Salon vocal introuvable', 'Connecte-toi d’abord à un salon vocal, puis relance la commande.');
      }

      const members = [...ctx.guild.members.cache.values()]
        .filter((member) => member.voice && member.voice.channelId && member.voice.channelId !== target.id)
        .filter((member) => !member.user.bot)
        .filter((member) => member.id !== ctx.author.id)
        .slice(0, MAX_BRING);

      if (!members.length) {
        return ctx.info('Personne à déplacer', `Aucun membre connecté ailleurs que dans <#${target.id}>.`);
      }

      let moved = 0;
      let failed = 0;

      for (const member of members) {
        const result = await member.voice
          .setChannel(target, `Déplacement groupé par ${ctx.author.tag}`)
          .then(() => true)
          .catch(() => false);

        if (result) moved += 1;
        else failed += 1;
      }

      return ctx.ok('Déplacement terminé', `Les membres sont maintenant dans <#${target.id}>.`, [
        { name: 'Salon cible', value: `<#${target.id}>` },
        { name: 'Déplacés', value: `${moved}` },
        { name: 'Échecs', value: `${failed}` },
        { name: 'Analysés', value: `${members.length}` },
      ]);
    },
  },
];

module.exports = informationExtra;
