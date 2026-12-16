'use strict';

const { ChannelType } = require('discord.js');
const comp = require('../core/components');
const db = require('../core/database');
const { CATEGORIES } = require('../core/constants');
const { buildHelp } = require('../core/help');
const { isOwner } = require('../core/owners');
const { canConfigure, resolveMember, formatDuration, timestamp } = require('../core/helpers');
const { normalizePrefix } = require('../core/configMenu');

const VERIFICATION_LABELS = ['Aucune', 'Faible', 'Moyenne', 'Élevée', 'Très élevée'];

const commands = [
  {
    name: 'help',
    category: 'general',
    description: 'Afficher la liste des commandes',
    usage: '+help [catégorie]',
    async execute(ctx) {
      const query = (ctx.args[0] || '').toLowerCase();
      const category = CATEGORIES.find(
        (entry) => entry.id === query || entry.label.toLowerCase() === query,
      );
      return ctx.reply(buildHelp(ctx.client, category?.id, ctx.prefix, isOwner(ctx.member)));
    },
  },
  {
    name: 'ping',
    category: 'general',
    description: 'Afficher la latence du bot',
    usage: '+ping',
    async execute(ctx) {
      const started = Date.now();
      const message = await ctx.reply(
        comp.panel({ eyebrow: 'Général', title: 'Latence', description: 'Mesure en cours…', footer: 'Général' }),
      );
      const fields = [
        { name: 'API Discord', value: `${Math.max(0, Math.round(ctx.client.ws.ping))} ms` },
        { name: 'Réponse', value: `${Date.now() - started} ms` },
        { name: 'En ligne depuis', value: formatDuration(ctx.client.uptime ?? 0) },
      ];
      if (message?.edit) {
        await message
          .edit(comp.payload(comp.panel({ eyebrow: 'Général', title: 'Latence', fields, footer: 'Général' })))
          .catch(() => null);
      }
      return null;
    },
  },
  {
    name: 'prefix',
    category: 'general',
    description: 'Afficher ou changer le préfixe du serveur',
    usage: '+prefix [nouveau]',
    async execute(ctx) {
      if (!ctx.args[0]) {
        return ctx.reply(
          comp.panel({
            eyebrow: 'Général',
            title: 'Préfixe du serveur',
            description: `Le préfixe actuel est \`${ctx.prefix}\`.`,
            fields: [
              { name: 'Changer', value: `\`${ctx.prefix}prefix !\`` },
              { name: 'Configuration', value: `\`${ctx.prefix}config general\`` },
              { name: 'Règles', value: '1 à 3 caractères, sans espace ni backtick.' },
            ],
            footer: 'Général',
          }),
        );
      }

      if (!canConfigure(ctx.member)) {
        return ctx.fail('Permission refusée', 'Il faut la permission **Gérer le serveur** pour changer le préfixe.');
      }

      const result = normalizePrefix(ctx.args.join(' '));
      if (!result.ok) return ctx.fail('Préfixe invalide', result.message);

      ctx.cfg.prefix = result.prefix;
      db.save();
      return ctx.ok('Préfixe mis à jour', `Le préfixe est maintenant \`${result.prefix}\`.`);
    },
  },
  {
    name: 'serverinfo',
    category: 'general',
    description: 'Afficher les informations du serveur',
    usage: '+serverinfo',
    async execute(ctx) {
      const guild = ctx.guild;
      const owner = await guild.fetchOwner().catch(() => null);
      const channels = guild.channels.cache;
      const text = channels.filter((channel) => channel.type === ChannelType.GuildText).size;
      const voice = channels.filter((channel) => channel.type === ChannelType.GuildVoice).size;
      const categories = channels.filter((channel) => channel.type === ChannelType.GuildCategory).size;

      return ctx.reply(
        comp.panel({
          eyebrow: 'Général',
          title: guild.name,
          description: guild.description ? String(guild.description).slice(0, 300) : undefined,
          fields: [
            { name: 'Propriétaire', value: owner ? `<@${owner.id}>` : 'Inconnu' },
            { name: 'Créé', value: `${timestamp(guild.createdTimestamp, 'f')} (${timestamp(guild.createdTimestamp)})` },
            { name: 'Membres', value: `${guild.memberCount}` },
            { name: 'Salons', value: `${text} textuels · ${voice} vocaux · ${categories} catégories` },
            { name: 'Rôles', value: `${guild.roles.cache.size}` },
            { name: 'Boosts', value: `${guild.premiumSubscriptionCount ?? 0} · niveau ${guild.premiumTier}` },
            { name: 'Vérification', value: VERIFICATION_LABELS[guild.verificationLevel] ?? 'Inconnue' },
            { name: 'Identifiant', value: `\`${guild.id}\`` },
          ],
          footer: 'Général · Informations',
        }),
      );
    },
  },
  {
    name: 'userinfo',
    category: 'general',
    description: 'Afficher les informations d’un membre',
    usage: '+userinfo [membre]',
    async execute(ctx) {
      const { member } = await resolveMember(ctx.guild, ctx.message, ctx.args);
      const target = member ?? ctx.member;
      const roles = target.roles.cache
        .filter((role) => role.id !== ctx.guild.id)
        .sort((a, b) => b.position - a.position)
        .map((role) => `<@&${role.id}>`);
      const cases = (ctx.cfg.cases.entries ?? []).filter((entry) => entry.userId === target.id).length;

      return ctx.reply(
        comp.panel({
          eyebrow: 'Général',
          title: target.user.username,
          fields: [
            { name: 'Membre', value: `<@${target.id}>` },
            { name: 'Identifiant', value: `\`${target.id}\`` },
            { name: 'Compte créé', value: `${timestamp(target.user.createdTimestamp, 'f')} (${timestamp(target.user.createdTimestamp)})` },
            { name: 'Arrivée', value: target.joinedTimestamp ? `${timestamp(target.joinedTimestamp, 'f')} (${timestamp(target.joinedTimestamp)})` : 'Inconnue' },
            { name: 'Rôles', value: roles.length ? roles.slice(0, 15).join(' ') + (roles.length > 15 ? ` +${roles.length - 15}` : '') : 'Aucun' },
            { name: 'Sanctions', value: `${cases}` },
            { name: 'Bot', value: target.user.bot ? 'Oui' : 'Non' },
          ],
          footer: 'Général · Informations',
        }),
      );
    },
  },
  {
    name: 'avatar',
    category: 'general',
    description: 'Afficher l’avatar d’un membre',
    usage: '+avatar [membre]',
    async execute(ctx) {
      const { member } = await resolveMember(ctx.guild, ctx.message, ctx.args);
      const target = member ?? ctx.member;
      return ctx.message.reply({
        embeds: [
          comp.embed({
            title: `Avatar de ${target.user.username}`,
            image: target.displayAvatarURL({ size: 1024, extension: 'png' }),
            footer: 'Général',
          }),
        ],
        allowedMentions: { parse: [] },
      });
    },
  },
];

module.exports = commands;
