'use strict';

const { ActivityType, version } = require('discord.js');
const comp = require('../core/components');
const db = require('../core/database');
const { isOwner } = require('../core/owners');
const { COLORS, PREFIX } = require('../core/constants');
const { cut, cleanText, truncateText } = require('../core/helpers');
const { formatDuration, formatTimestamp } = require('../core/duration');

const DEFAULT_ACTIVITY = `${PREFIX}help | VORTEX AGENT`;
const GUILDS_PER_PAGE = 10;
const MAX_SAY = 2000;
const MIN_NAME = 2;
const MAX_NAME = 32;

// Compteur de relances : une seule incrémentation par processus.
let restartCounted = false;

function ownerOnly(ctx) {
  if (isOwner(ctx.author)) return true;
  ctx.fail('Réservé au propriétaire', 'Cette commande est réservée au propriétaire du bot.');
  return false;
}

function usagePanel(ctx, title, body, lines) {
  return ctx.reply(
    comp.panel({
      eyebrow: 'Propriétaire',
      title,
      body,
      fields: lines,
      footer: ctx.command.usage,
      color: COLORS.base,
      humor: false,
    }),
  );
}

function isImageUrl(value) {
  try {
    const url = new URL(String(value));
    if (!['http:', 'https:'].includes(url.protocol)) return false;
    return /\.(png|jpe?g|gif|webp)$/i.test(url.pathname);
  } catch {
    return false;
  }
}

const ownerTools = [
  {
    name: 'say',
    category: 'administration',
    description: 'Faire parler le bot dans le salon',
    usage: '+say <texte>',
    async execute(ctx) {
      if (!ownerOnly(ctx)) return;

      const text = truncateText(cleanText(ctx.rawArgs ?? ctx.args.join(' ')), MAX_SAY);
      if (!text) {
        return usagePanel(ctx, 'Faire parler le bot', 'Écris le texte à publier. Les retours à la ligne sont gardés.', [
          { name: 'Exemple', value: '`+say Bonsoir tout le monde.`' },
          { name: 'Limite', value: `${MAX_SAY} caractères` },
        ]);
      }

      if (!ctx.channel?.isSendable?.()) {
        return ctx.fail('Envoi impossible', 'Je ne peux pas écrire dans ce salon.');
      }

      const container = comp.panel({
        body: text,
        footer: `Message de ${ctx.author.username}`,
        color: COLORS.primary,
        humor: false,
      });

      try {
        const message = await ctx.channel.send(comp.payload(container));
        await ctx.message.delete().catch(() => null);

        return ctx.ok('Message publié', null, [
          { name: 'Salon', value: `<#${ctx.channel.id}>` },
          { name: 'Auteur', value: `<@${ctx.author.id}>` },
          {
            name: 'Message',
            value: `[Accéder au message](https://discord.com/channels/${ctx.guild.id}/${ctx.channel.id}/${message.id})`,
          },
        ]);
      } catch (error) {
        return ctx.fail(
          'Publication impossible',
          `Discord a refusé l’envoi.\n\`\`\`${String(error.message ?? error).slice(0, 300)}\`\`\``,
        );
      }
    },
  },
  {
    name: 'activity',
    category: 'administration',
    description: 'Changer le statut affiché du bot',
    usage: '+activity <texte|reset>',
    async execute(ctx) {
      if (!ownerOnly(ctx)) return;

      const input = cleanText(ctx.rawArgs ?? ctx.args.join(' '));
      if (!input) {
        return usagePanel(ctx, 'Statut du bot', 'Choisis le texte affiché à côté du nom du bot.', [
          { name: 'Changer', value: '`+activity surveille les tickets`' },
          { name: 'Remettre', value: '`+activity reset`' },
          { name: 'Actuel', value: cut(ctx.client.user?.presence?.activities?.[0]?.name ?? DEFAULT_ACTIVITY, 120) },
        ]);
      }

      const text = input.toLowerCase() === 'reset' ? DEFAULT_ACTIVITY : cut(input, 128);

      try {
        await ctx.client.user.setPresence({
          status: 'online',
          activities: [{ name: text, type: ActivityType.Watching }],
        });
      } catch (error) {
        return ctx.fail('Changement refusé', `Discord a refusé le statut.\n\`\`\`${String(error.message ?? error).slice(0, 300)}\`\`\``);
      }

      return ctx.ok(input.toLowerCase() === 'reset' ? 'Statut remis' : 'Statut changé', null, [
        { name: 'Texte', value: text },
        { name: 'Type', value: 'Regarde' },
      ]);
    },
  },
  {
    name: 'serveurs',
    category: 'administration',
    description: 'Lister les serveurs du bot',
    usage: '+serveurs [page]',
    async execute(ctx) {
      if (!ownerOnly(ctx)) return;

      const guilds = [...ctx.client.guilds.cache.values()].sort((a, b) => b.memberCount - a.memberCount);
      if (!guilds.length) return ctx.fail('Aucun serveur', 'Le bot n’est présent sur aucun serveur.');

      const totalPages = Math.max(1, Math.ceil(guilds.length / GUILDS_PER_PAGE));
      const requested = Number.parseInt(ctx.args[0], 10);
      const page = Math.min(Math.max(1, Number.isFinite(requested) ? requested : 1), totalPages);
      const start = (page - 1) * GUILDS_PER_PAGE;
      const visible = guilds.slice(start, start + GUILDS_PER_PAGE);

      const body = visible
        .map((guild) => {
          const members = [
            `${guild.memberCount} membres`,
            guild.ownerId ? `propriétaire <@${guild.ownerId}>` : null,
          ]
            .filter(Boolean)
            .join(' · ');

          return `**${cut(guild.name, 80)}**\n-# \`${guild.id}\` · ${members} · ${formatTimestamp(guild.createdAt?.getTime?.() ?? Date.now(), 'R')}`;
        })
        .join('\n');

      return ctx.reply(
        comp.panel({
          eyebrow: 'Propriétaire',
          title: 'Serveurs du bot',
          subtitle: `${guilds.length} serveur(s) au total`,
          body,
          fields: [
            { name: 'Page', value: `${page}/${totalPages}` },
            {
              name: 'Membres cumulés',
              value: String(guilds.reduce((sum, guild) => sum + guild.memberCount, 0)),
            },
          ],
          footer: totalPages > 1 ? `${PREFIX}serveurs <page>` : null,
          color: COLORS.base,
          humor: false,
        }),
      );
    },
  },
  {
    name: 'uptime',
    category: 'administration',
    description: 'Afficher l’état et la durée de fonctionnement du bot',
    usage: '+uptime',
    async execute(ctx) {
      if (!ownerOnly(ctx)) return;

      const settings = db.getSettings();
      if (!restartCounted) {
        settings.restarts = (Number(settings.restarts) || 0) + 1;
        db.save();
        restartCounted = true;
      }

      const memory = process.memoryUsage();
      const clientUptime = Number(ctx.client.uptime) || 0;

      return ctx.reply(
        comp.panel({
          eyebrow: 'Propriétaire',
          title: 'État du bot',
          body: 'Mesures prises à l’instant.',
          fields: [
            { name: 'Processus', value: formatDuration(process.uptime() * 1000) },
            { name: 'Connexion au bot', value: clientUptime ? formatDuration(clientUptime) : 'Hors ligne' },
            {
              name: 'Mémoire',
              value: `${Math.round(memory.heapUsed / 1024 / 1024)} Mo ${comp.note(`· sur ${Math.round(memory.heapTotal / 1024 / 1024)} Mo`)}`,
            },
            { name: 'Node', value: `v${process.versions.node}` },
            { name: 'discord.js', value: version },
            { name: 'Serveurs', value: String(ctx.client.guilds.cache.size) },
            { name: 'Commandes', value: String(ctx.client.commands.size) },
            { name: 'Relances', value: String(settings.restarts ?? 1) },
            { name: 'Préfixe', value: `\`${PREFIX}\`` },
          ],
          footer: 'Durée lue en direct',
          color: COLORS.primary,
        }),
      );
    },
  },
  {
    name: 'name',
    category: 'administration',
    description: 'Renommer le bot',
    usage: '+name <nouveau nom>',
    async execute(ctx) {
      if (!ownerOnly(ctx)) return;

      const name = cleanText(ctx.rawArgs ?? ctx.args.join(' '));
      if (!name) {
        return usagePanel(ctx, 'Renommer le bot', 'Choisis le nouveau nom du compte du bot.', [
          { name: 'Exemple', value: '`+name Vortex`' },
          { name: 'Limite', value: `${MIN_NAME} à ${MAX_NAME} caractères` },
          { name: 'Nom actuel', value: cut(ctx.client.user.username, 60) },
        ]);
      }

      if (name.length < MIN_NAME || name.length > MAX_NAME) {
        return ctx.fail('Nom invalide', `Le nom doit contenir entre ${MIN_NAME} et ${MAX_NAME} caractères.`);
      }

      try {
        await ctx.client.user.setUsername(name);
      } catch (error) {
        const message = String(error.message ?? error);
        const limit = /rate|limit|429/i.test(message)
          ? 'Discord limite les changements de nom à deux par heure. Réessaie plus tard.'
          : message.slice(0, 300);

        return ctx.fail('Changement refusé', limit);
      }

      return ctx.ok('Bot renommé', `Le compte s’appelle maintenant **${name}**.`, [
        { name: 'Nom', value: name },
        { name: 'Remarque', value: 'Discord applique deux changements de nom par heure au maximum.' },
      ]);
    },
  },
  {
    name: 'setavatar',
    category: 'administration',
    description: 'Changer l’avatar du bot',
    usage: '+setavatar <url>',
    async execute(ctx) {
      if (!ownerOnly(ctx)) return;

      const input = (ctx.args[0] ?? '').trim();
      if (!input) {
        return usagePanel(ctx, 'Avatar du bot', 'Donne le lien direct d’une image.', [
          { name: 'Exemple', value: '`+setavatar https://exemple.fr/avatar.png`' },
          { name: 'Formats', value: 'PNG, JPG, GIF ou WEBP' },
          { name: 'Taille', value: '10 Mo maximum' },
        ]);
      }

      if (!isImageUrl(input)) {
        return ctx.fail('Lien invalide', 'Le lien doit commencer par `http` ou `https` et finir par `.png`, `.jpg`, `.jpeg`, `.gif` ou `.webp`.');
      }

      try {
        await ctx.client.user.setAvatar(input);
      } catch (error) {
        return ctx.fail('Changement refusé', `Discord a refusé l’image.\n\`\`\`${String(error.message ?? error).slice(0, 300)}\`\`\``);
      }

      return ctx.ok('Avatar changé', 'Le nouvel avatar est appliqué au bot.', [
        { name: 'Lien', value: input.slice(0, 500) },
        { name: 'Remarque', value: 'Discord limite les changements d’avatar à deux par heure.' },
      ]);
    },
  },
  {
    name: 'restart',
    category: 'administration',
    description: 'Redémarrer le bot',
    usage: '+restart confirmer',
    async execute(ctx) {
      if (!ownerOnly(ctx)) return;

      if ((ctx.args[0] ?? '').toLowerCase() !== 'confirmer') {
        return ctx.warn(
          'Redémarrage du bot',
          'Cette commande coupe le bot. Écris `+restart confirmer` pour continuer.',
          [
            { name: 'Effet', value: 'Le processus s’arrête et redémarre aussitôt.' },
            { name: 'Relance', value: 'GitHub Actions relance le bot sur place, en quelques secondes.' },
          ],
        );
      }

      await ctx.ok('Redémarrage lancé', 'Je m’arrête maintenant. GitHub Actions me relance dans quelques secondes.', [
        { name: 'Délai', value: 'Environ 10 secondes' },
        { name: 'Données', value: 'La base et la configuration sont gardées.' },
      ]);

      // Code 75 : convention lue par le workflow GitHub, qui relance le bot
      // sur place au lieu de laisser le run se terminer.
      setTimeout(() => {
        db.save();
        process.exit(75);
      }, 1500).unref();

      return null;
    },
  },
];

module.exports = ownerTools;
