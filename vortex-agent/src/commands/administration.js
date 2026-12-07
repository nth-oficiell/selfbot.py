'use strict';

const { ChannelType } = require('discord.js');
const comp = require('../core/components');
const db = require('../core/database');
const giveaways = require('../core/giveaways');
const tickets = require('../core/tickets');
const { resolveChannel, parseColor } = require('../core/helpers');
const { parseDuration, formatTimestamp, formatDuration } = require('../core/duration');

const MAX_GIVEAWAY = 7 * 24 * 60 * 60 * 1000;

async function findOrCreateChannel(guild, name, options = {}) {
  const existing = guild.channels.cache.find(
    (channel) => channel.name === name && channel.type === (options.type ?? ChannelType.GuildText),
  );
  if (existing) return { channel: existing, created: false };

  const channel = await guild.channels.create({ name, ...options });
  return { channel, created: true };
}

const administration = [
  {
    name: 'setup',
    category: 'administration',
    description: 'Configuration initiale du serveur',
    usage: '+setup',
    userPerms: ['ManageGuild', 'ManageChannels'],
    botPerms: ['ManageChannels', 'ManageGuild'],
    async execute(ctx) {
      const created = [];
      const steps = [];

      try {
        await ctx.guild.channels.fetch();

        const logs = await findOrCreateChannel(ctx.guild, 'vortex-logs', {
          type: ChannelType.GuildText,
          topic: 'Journal des sanctions et événements VORTEX AGENT',
          reason: 'Configuration VORTEX AGENT',
        });
        if (logs.created) created.push('Salon vortex-logs');
        ctx.cfg.logs.channelId = logs.channel.id;

        const category = await findOrCreateChannel(ctx.guild, 'TICKETS', {
          type: ChannelType.GuildCategory,
          reason: 'Configuration VORTEX AGENT',
        });
        if (category.created) created.push('Catégorie TICKETS');
        ctx.cfg.tickets.categoryId = category.channel.id;

        const panel = await findOrCreateChannel(ctx.guild, 'tickets', {
          type: ChannelType.GuildText,
          parent: category.channel.id,
          topic: 'Ouvre un ticket avec le panneau ci-dessous',
          reason: 'Configuration VORTEX AGENT',
        });
        if (panel.created) created.push('Salon tickets');
        ctx.cfg.tickets.panelChannelId = panel.channel.id;
        ctx.cfg.tickets.logChannelId = logs.channel.id;

        const message = await panel.channel.send(comp.payload(tickets.buildPanel()));
        ctx.cfg.tickets.panelMessageId = message.id;

        ctx.cfg.security.antispam.enabled = true;
        ctx.cfg.security.antiinvite.enabled = true;
        ctx.cfg.welcome.channelId = ctx.cfg.welcome.channelId ?? logs.channel.id;

        db.save();

        steps.push(`Journal : <#${logs.channel.id}>`);
        steps.push(`Catégorie tickets : ${category.channel.name}`);
        steps.push(`Panneau : <#${panel.channel.id}>`);
        steps.push('Anti-spam et anti-invitation activés');
      } catch (error) {
        return ctx.fail('Configuration impossible', `Discord a refusé une étape.\n\`\`\`${error.message.slice(0, 300)}\`\`\`\``);
      }

      return ctx.ok('Configuration terminée', steps.map((step) => `- ${step}`).join('\n'), [
        { name: 'Éléments créés', value: created.length ? created.join(', ') : 'Aucun, tout existait déjà' },
        { name: 'Étape suivante', value: '`+config` pour vérifier, `+setlogs` pour changer le journal' },
      ]);
    },
  },
  {
    name: 'config',
    category: 'administration',
    description: 'Afficher la configuration générale',
    usage: '+config',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const config = ctx.cfg;
      const openTickets = Object.keys(config.tickets.open).length;

      return ctx.info('Configuration du serveur', null, [
        { name: 'Préfixe', value: `\`${ctx.prefix}\`` },
        { name: 'Journal', value: config.logs.channelId ? `<#${config.logs.channelId}>` : 'Non configuré' },
        { name: 'Tickets', value: `Catégorie ${config.tickets.categoryId ? 'configurée' : 'absente'} - ${openTickets} ouvert(s)` },
        { name: 'Bienvenue', value: config.welcome.enabled ? `Activée vers <#${config.welcome.channelId}>` : 'Désactivée' },
        { name: 'Départ', value: config.goodbye.enabled ? `Activé vers <#${config.goodbye.channelId}>` : 'Désactivé' },
        { name: 'Autorole', value: config.autorole.enabled ? `${config.autorole.roles.length} rôle(s)` : 'Désactivé' },
        { name: 'Rôles par bouton', value: `${config.reactionRoles.length} panneau(x)` },
        { name: 'Réponses automatiques', value: `${config.autoresponders.length}` },
        { name: 'Messages programmés', value: `${config.schedules.length}` },
        { name: 'Rôles de statut', value: `${config.statusRoles.entries.length}` },
        { name: 'Suggestions', value: config.suggestions.channelId ? `<#${config.suggestions.channelId}>` : 'Non configurées' },
        { name: 'Vanity', value: config.vanity.code ? `discord.gg/${config.vanity.code} (verrou ${config.vanity.lock ? 'actif' : 'inactif'})` : 'Non enregistrée' },
        { name: 'Sanctions enregistrées', value: `${config.cases.entries.length}` },
      ]);
    },
  },
  {
    name: 'setlogs',
    category: 'administration',
    description: 'Configurer le salon de logs',
    usage: '+setlogs <#salon|off>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const input = (ctx.args[0] || '').toLowerCase();

      if (['off', 'aucun', 'none', 'disable'].includes(input)) {
        ctx.cfg.logs.channelId = null;
        db.save();
        return ctx.ok('Journal désactivé', 'Aucune sanction ni alerte ne sera envoyée dans un salon.');
      }

      const channel = resolveChannel(ctx.message, ctx.args[0]);
      if (!channel?.isSendable?.()) {
        return ctx.fail('Salon introuvable', 'Mentionne un salon textuel où j’ai la permission d’écrire.\n`+setlogs #journal`');
      }

      ctx.cfg.logs.channelId = channel.id;
      db.save();

      return ctx.ok('Journal configuré', null, [
        { name: 'Salon', value: `<#${channel.id}>` },
        { name: 'Contenu', value: 'Sanctions, alertes de sécurité et tickets fermés' },
      ]);
    },
  },
  {
    name: 'backup',
    category: 'administration',
    description: 'Sauvegarder la configuration du serveur',
    usage: '+backup',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const snapshot = {
        guildId: ctx.guild.id,
        guildName: ctx.guild.name,
        exportedAt: new Date().toISOString(),
        version: 1,
        config: ctx.cfg,
      };

      const fileName = `vortex-config-${ctx.guild.id}.json`;
      const buffer = Buffer.from(JSON.stringify(snapshot, null, 2), 'utf8');

      const container = comp.panel({
        title: 'Sauvegarde de configuration',
        body: 'Le fichier contient l’intégralité de la configuration VORTEX de ce serveur : modules, tickets, sanctions, planifications et protections.',
        fields: [
          { name: 'Serveur', value: ctx.guild.name },
          { name: 'Sanctions', value: `${ctx.cfg.cases.entries.length}` },
          { name: 'Fichier', value: fileName },
        ],
        files: [comp.file(`attachment://${fileName}`)],
        footer: 'VORTEX AGENT - Sauvegarde',
        color: 0x5865f2,
      });

      await ctx.channel.send({
        ...comp.payload(container),
        files: [{ attachment: buffer, name: fileName }],
      });

      return null;
    },
  },
  {
    name: 'embed',
    category: 'administration',
    description: 'Créer un message mis en forme dans un salon',
    usage: '+embed <#salon|ici> <titre> | <description> | [#couleur]',
    userPerms: ['ManageMessages'],
    botPerms: ['SendMessages'],
    async execute(ctx) {
      const channel = resolveChannel(ctx.message, ctx.args[0]);
      if (!channel?.isSendable?.()) {
        return ctx.fail('Salon introuvable', 'Mentionne un salon textuel ou écris `ici`.\n`+embed #annonces Titre | Description | #5865f2`');
      }

      const rest = ctx.args.slice(1).join(' ');
      const [title, description, colorInput] = rest.split('|').map((part) => (part ?? '').trim());

      if (!title || !description) {
        return ctx.fail('Contenu incomplet', 'Format attendu :\n`+embed #salon Titre | Description | #5865f2`');
      }

      const color = parseColor(colorInput) ?? 0x5865f2;

      await channel.send(
        comp.payload(
          comp.panel({
            title,
            body: description,
            footer: `Publié par ${ctx.author.username}`,
            color,
          }),
        ),
      );

      return ctx.ok('Message publié', null, [
        { name: 'Salon', value: `<#${channel.id}>` },
        { name: 'Titre', value: title },
        { name: 'Couleur', value: `#${color.toString(16).padStart(6, '0')}` },
      ]);
    },
  },
  {
    name: 'giveaway',
    category: 'administration',
    description: 'Organiser un concours',
    usage: '+giveaway <start <durée> <gagnants> <prix>|end <id>|reroll <id>|list>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const config = ctx.cfg.giveaways;
      const sub = (ctx.args[0] || '').toLowerCase();

      if (sub === 'start') {
        const duration = parseDuration(ctx.args[1]);
        const winnerCount = Math.max(1, Math.min(20, Number.parseInt(ctx.args[2], 10) || 1));
        const prize = ctx.args.slice(3).join(' ').trim();

        if (!duration || !prize) {
          return ctx.fail('Paramètres invalides', 'Format : `+giveaway start 1h 1 Nitro Classic`');
        }
        if (duration > MAX_GIVEAWAY) {
          return ctx.fail('Durée trop longue', 'La durée maximale d’un concours est de 7 jours.');
        }

        config.counter += 1;
        const id = `gw${config.counter}`;

        const giveaway = {
          id,
          channelId: ctx.channel.id,
          messageId: null,
          prize,
          winnerCount,
          hostId: ctx.author.id,
          hostTag: ctx.author.tag,
          participants: [],
          winners: [],
          ended: false,
          createdAt: Date.now(),
          endsAt: Date.now() + duration,
        };

        const message = await ctx.channel.send(comp.payload(giveaways.buildPanel(giveaway)));
        giveaway.messageId = message.id;
        config.entries.push(giveaway);
        db.save();
        giveaways.schedule(ctx.client, ctx.guild.id, giveaway);

        return ctx.ok('Concours lancé', null, [
          { name: 'Identifiant', value: id },
          { name: 'Prix', value: prize },
          { name: 'Gagnants', value: `${winnerCount}` },
          { name: 'Fin', value: `${formatTimestamp(giveaway.endsAt, 'R')} (${formatDuration(duration)})` },
        ]);
      }

      if (sub === 'end' || sub === 'reroll') {
        const id = (ctx.args[1] || '').trim();
        if (!id) return ctx.fail('Identifiant manquant', `Utilise \`+giveaway ${sub} <id>\`.`);

        const result = await giveaways.endGiveaway(ctx.client, ctx.guild.id, id, { reroll: sub === 'reroll' });
        if (!result.ok) return ctx.fail('Action impossible', result.message);

        return ctx.ok(sub === 'end' ? 'Concours terminé' : 'Tirage relancé', null, [
          { name: 'Identifiant', value: id },
          { name: 'Gagnant(s)', value: result.winners?.length ? result.winners.map((winner) => `<@${winner}>`).join(', ') : 'Aucun' },
        ]);
      }

      if (sub === 'list' || !sub) {
        const active = config.entries.filter((entry) => !entry.ended);
        if (!active.length) return ctx.info('Aucun concours actif', 'Utilise `+giveaway start 1h 1 Prix` pour en lancer un.');

        const body = active
          .map((entry) => `**${entry.id}** - ${entry.prize}\nFin ${formatTimestamp(entry.endsAt, 'R')} - ${new Set(entry.participants).size} participant(s)`)
          .join('\n\n');

        return ctx.info('Concours actifs', body);
      }

      return ctx.fail('Sous-commande inconnue', 'Utilise `start`, `end`, `reroll` ou `list`.');
    },
  },
  {
    name: 'vanity',
    category: 'administration',
    description: 'Suivre et protéger la vanity du serveur',
    usage: '+vanity [lock on|off] | +vanity code <code>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const config = ctx.cfg.vanity;
      const sub = (ctx.args[0] || '').toLowerCase();

      if (sub === 'lock') {
        const value = (ctx.args[1] || '').toLowerCase();
        if (!['on', 'off'].includes(value)) return ctx.fail('Valeur invalide', 'Utilise `+vanity lock on` ou `+vanity lock off`.');

        config.lock = value === 'on';
        if (config.lock && !config.code) config.code = ctx.guild.vanityURLCode ?? null;
        db.save();

        return ctx.ok(`Verrou ${config.lock ? 'activé' : 'désactivé'}`, config.lock
          ? 'Tout changement de vanity déclenche une alerte dans le journal avec le code attendu. La restauration se fait depuis les paramètres du serveur.'
          : 'Les changements de vanity sont seulement journalisés.', [
          { name: 'Vanity actuelle', value: ctx.guild.vanityURLCode ? `discord.gg/${ctx.guild.vanityURLCode}` : 'Aucune' },
        ]);
      }

      if (sub === 'code') {
        const code = (ctx.args[1] || '').trim().replace(/^(https?:\/\/)?(discord\.gg|discord\.me|discordapp\.com\/invite)\//i, '');
        if (!code) return ctx.fail('Code manquant', 'Exemple : `+vanity code rKXyCzt9zQ`.');

        config.code = code;
        db.save();

        return ctx.ok('Vanity enregistrée', `discord.gg/${code}`, [
          { name: 'Verrou', value: config.lock ? 'Actif' : 'Inactif' },
          { name: 'Anti-invitation', value: 'Cette invitation est automatiquement autorisée' },
        ]);
      }

      return ctx.info('Vanity du serveur', null, [
        { name: 'Vanity Discord', value: ctx.guild.vanityURLCode ? `discord.gg/${ctx.guild.vanityURLCode}` : 'Aucune vanity active sur ce serveur' },
        { name: 'Code enregistré', value: config.code ? `discord.gg/${config.code}` : 'Non enregistré' },
        { name: 'Verrou', value: config.lock ? 'Actif - alerte en cas de changement' : 'Inactif' },
        { name: 'Commandes', value: '`+vanity lock on|off` et `+vanity code <code>`' },
      ]);
    },
  },
];

module.exports = administration;