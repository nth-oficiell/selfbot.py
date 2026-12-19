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
        comp.panel({ eyebrow: 'Général', title: 'Latence', description: 'Mesure…', footer: 'Général' }),
      );
      const fields = [
        { name: 'API Discord', value: comp.code(`${Math.max(0, Math.round(ctx.client.ws.ping))} ms`) },
        { name: 'Réponse', value: comp.code(`${Date.now() - started} ms`) },
        { name: 'En ligne', value: comp.code(formatDuration(ctx.client.uptime ?? 0)) },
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
            title: 'Préfixe',
            description: `Actuel : ${comp.code(ctx.prefix)}`,
            fields: [
              { name: 'Changer', value: comp.code(`${ctx.prefix}prefix !`) },
              { name: 'Config', value: comp.code(`${ctx.prefix}config general`) },
            ],
            footer: 'Général',
          }),
        );
      }

      if (!canConfigure(ctx.member)) {
        return ctx.fail('Permission refusée', 'Permission **Gérer le serveur** requise.');
      }

      const result = normalizePrefix(ctx.args.join(' '));
      if (!result.ok) return ctx.fail('Préfixe invalide', result.message);

      ctx.cfg.prefix = result.prefix;
      db.save();
      return ctx.ok('Préfixe mis à jour', comp.code(result.prefix));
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

      return ctx.reply(
        comp.panel({
          eyebrow: 'Général',
          title: guild.name,
          description: guild.description ? String(guild.description).slice(0, 300) : undefined,
          fields: [
            { name: 'Propriétaire', value: owner ? `<@${owner.id}>` : 'Inconnu' },
            { name: 'Membres', value: comp.code(guild.memberCount) },
            { name: 'Salons', value: `${comp.code(text)} textuels · ${comp.code(voice)} vocaux` },
            { name: 'Rôles', value: comp.code(guild.roles.cache.size) },
            { name: 'Boosts', value: `${comp.code(guild.premiumSubscriptionCount ?? 0)} · niveau ${guild.premiumTier}` },
            { name: 'Vérification', value: VERIFICATION_LABELS[guild.verificationLevel] ?? 'Inconnue' },
            { name: 'Créé', value: timestamp(guild.createdTimestamp, 'f') },
            { name: 'ID', value: comp.code(guild.id) },
          ],
          footer: 'Général',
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
            { name: 'ID', value: comp.code(target.id) },
            { name: 'Compte', value: timestamp(target.user.createdTimestamp, 'f') },
            { name: 'Arrivée', value: target.joinedTimestamp ? timestamp(target.joinedTimestamp, 'f') : 'Inconnue' },
            {
              name: 'Rôles',
              value: roles.length ? roles.slice(0, 15).join(' ') + (roles.length > 15 ? ` +${roles.length - 15}` : '') : 'Aucun',
            },
            { name: 'Sanctions', value: comp.code(cases) },
            { name: 'Bot', value: target.user.bot ? 'Oui' : 'Non' },
          ],
          footer: 'Général',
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
            title: `Avatar · ${target.user.username}`,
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
