'use strict';

const { version } = require('discord.js');
const comp = require('../core/components');
const db = require('../core/database');
const { isOwner } = require('../core/owners');
const { COLORS } = require('../core/constants');
const { cut } = require('../core/helpers');
const { formatDuration } = require('../core/duration');

const DEFAULT_PREVCLEAR = 20;
const MAX_PREVCLEAR = 100;
const DEV_ROLE_NAME = 'Vortex Dev';

function ownerOnly(ctx) {
  if (isOwner(ctx.author)) return true;
  ctx.fail('Réservé au propriétaire', 'Cette commande est réservée au propriétaire du bot.');
  return false;
}

function usagePanel(ctx, title, body, lines) {
  return ctx.reply(
    comp.panel({
      eyebrow: 'Développement',
      title,
      body,
      fields: lines,
      footer: ctx.command.usage,
      color: COLORS.base,
      humor: false,
    }),
  );
}

const devTools = [
  {
    name: 'pstats',
    category: 'administration',
    description: 'Afficher les statistiques techniques du bot',
    usage: '+pstats',
    async execute(ctx) {
      if (!ownerOnly(ctx)) return;

      const memory = process.memoryUsage();
      const cachedUsers = ctx.client.users?.cache?.size ?? 0;

      return ctx.reply(
        comp.panel({
          eyebrow: 'Développement',
          title: 'Statistiques techniques',
          subtitle: 'Mesures prises à l’instant',
          fields: [
            { name: 'Latence', value: `${Math.round(ctx.client.ws.ping)} ms ${comp.note('· WebSocket')}` },
            { name: 'Processus', value: formatDuration(process.uptime() * 1000) },
            {
              name: 'Connexion au bot',
              value: ctx.client.uptime ? formatDuration(ctx.client.uptime) : 'Hors ligne',
            },
            {
              name: 'Mémoire',
              value: [
                `${Math.round(memory.heapUsed / 1024 / 1024)} Mo ${comp.note('· tas utilisé')}`,
                `${Math.round(memory.heapTotal / 1024 / 1024)} Mo ${comp.note('· tas réservé')}`,
                `${Math.round(memory.rss / 1024 / 1024)} Mo ${comp.note('· total du processus')}`,
              ].join('\n'),
            },
            { name: 'Node', value: `v${process.versions.node}` },
            { name: 'discord.js', value: version },
            { name: 'Serveurs', value: String(ctx.client.guilds.cache.size) },
            { name: 'Commandes', value: String(ctx.client.commands.size) },
            { name: 'Utilisateurs en cache', value: String(cachedUsers) },
          ],
          footer: 'Statistiques du processus en cours',
          color: COLORS.primary,
        }),
      );
    },
  },
  {
    name: 'prevclear',
    category: 'administration',
    description: 'Supprimer les derniers messages du bot',
    usage: '+prevclear [nombre]',
    botPerms: ['ManageMessages'],
    async execute(ctx) {
      if (!ownerOnly(ctx)) return;

      const parsed = Number.parseInt(ctx.args[0], 10);
      const amount = Math.min(MAX_PREVCLEAR, Math.max(1, Number.isFinite(parsed) ? parsed : DEFAULT_PREVCLEAR));

      const fetched = await ctx.channel.messages.fetch({ limit: amount }).catch(() => null);
      if (!fetched?.size) {
        return ctx.fail('Aucun message', 'Je n’ai trouvé aucun message récent dans ce salon.');
      }

      const mine = fetched.filter((message) => message.author?.id === ctx.client.user.id);
      if (!mine.size) {
        return ctx.info(
          'Rien à supprimer',
          `Aucun message du bot dans les ${fetched.size} derniers messages de <#${ctx.channel.id}>.`,
        );
      }

      const deleted = await ctx.channel.bulkDelete(mine, true).catch((error) => ({ error }));
      if (deleted?.error) {
        return ctx.fail(
          'Suppression impossible',
          `Discord a refusé l’action.\n\`\`\`${String(deleted.error.message ?? deleted.error).slice(0, 300)}\`\`\``,
        );
      }

      return ctx.ok(
        'Messages du bot supprimés',
        `${deleted.size} message(s) retiré(s) de <#${ctx.channel.id}>.`,
        [
          { name: 'Analysés', value: `${fetched.size}` },
          { name: 'Supprimés', value: `${deleted.size}` },
        ],
      );
    },
  },
  {
    name: 'refreshconfig',
    category: 'administration',
    description: 'Relire la base de données depuis le disque',
    usage: '+refreshconfig',
    async execute(ctx) {
      if (!ownerOnly(ctx)) return;

      db.reload();
      const snapshot = db.getSnapshot();
      const guildCount = Object.keys(snapshot.guilds ?? {}).length;
      const config = db.getGuild(ctx.guild.id);

      return ctx.ok('Configuration rechargée', null, [
        { name: 'Serveurs relus', value: String(guildCount) },
        { name: 'Serveur courant', value: cut(ctx.guild.name, 100) },
        { name: 'Journaux', value: config.logs?.channelId ? `<#${config.logs.channelId}>` : 'Aucun salon général' },
        { name: 'Tickets', value: config.tickets?.categoryId ? 'Catégorie configurée' : 'Aucune catégorie' },
        { name: 'Remarque', value: 'La base en mémoire est remplacée par la version du disque.' },
      ]);
    },
  },
  {
    name: 'devrole',
    category: 'administration',
    description: 'Créer le rôle développeur et l’attribuer',
    usage: '+devrole',
    botPerms: ['ManageRoles'],
    async execute(ctx) {
      if (!ownerOnly(ctx)) return;

      const me = ctx.guild.members.me;
      if (!me?.permissions.has('ManageRoles')) {
        return ctx.fail('Permission manquante', 'Il me manque la permission **Gérer les rôles**.');
      }

      let role = ctx.guild.roles.cache.find((entry) => entry.name === DEV_ROLE_NAME) ?? null;

      if (!role) {
        role = await ctx.guild.roles
          .create({
            name: DEV_ROLE_NAME,
            color: COLORS.base,
            permissions: ['Administrator'],
            reason: `Rôle développeur demandé par ${ctx.author.tag}`,
          })
          .catch((error) => ({ error }));
      }

      if (!role || role.error) {
        return ctx.fail(
          'Création impossible',
          `Discord a refusé la création du rôle.\n\`\`\`${String(role?.error?.message ?? 'Erreur inconnue').slice(0, 300)}\`\`\``,
        );
      }

      const added = await ctx.member.roles.add(role, `Rôle développeur par ${ctx.author.tag}`).catch((error) => ({ error }));
      if (added?.error) {
        return ctx.fail(
          'Attribution impossible',
          `Le rôle existe mais Discord a refusé de te l’attribuer.\n\`\`\`${String(added.error.message ?? added.error).slice(0, 300)}\`\`\``,
        );
      }

      return ctx.ok('Rôle développeur attribué', null, [
        { name: 'Rôle', value: `<@&${role.id}>` },
        { name: 'Membre', value: `<@${ctx.author.id}>` },
        { name: 'Permission', value: 'Administrateur' },
      ]);
    },
  },
];

module.exports = devTools;
