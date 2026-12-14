'use strict';

const { version } = require('discord.js');
const comp = require('../core/components');
const { buildHelp, buildAll } = require('../core/help');
const { CATEGORIES, COLORS } = require('../core/constants');
const { formatDuration, formatTimestamp } = require('../core/duration');
const { PERMISSION_LABELS } = require('../core/guards');
const { cut } = require('../core/helpers');

const MAX_RESULTS = 12;

function normalize(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

const EXAMPLE_TOKENS = {
  membre: '@membre',
  'membre|id': '@membre',
  id: '123456789012345678',
  '#salon': '#salon',
  '#salon|ici': '#salon',
  '#salon|off': '#salon',
  '@role': '@role',
  'role|nom': '@role',
  durée: '1h',
  'durée|daily hh:mm': '2h',
  nombre: '10',
  gagnants: '1',
  prix: 'Nitro',
  'seuil': '10',
  secondes: '20',
  texte: 'Votre message',
  message: 'Votre message',
  code: 'rKXyCzt9zQ',
  'on|off': 'on',
  'delete|timeout': 'delete',
  'on|off|kick on|off': 'on',
  'start <durée> <gagnants> <prix>|end <id>|reroll <id>|list': 'start 1h 1 Nitro',
};

function exampleFor(command) {
  // Certaines commandes listent plusieurs formes séparées par " | ".
  let output = (command.usage || `+${command.name}`).split(/\s+\|\s+/)[0];

  // Remplace les groupes imbriqués (<a <b>>) du plus profond au plus externe.
  for (let pass = 0; pass < 5; pass += 1) {
    const next = output.replace(/<([^<>]+)>/g, (match, inner) => {
      const key = inner.trim();
      return EXAMPLE_TOKENS[key] ?? EXAMPLE_TOKENS[key.split('|')[0]] ?? key.split('|')[0];
    });
    if (next === output) break;
    output = next;
  }

  return output.replace(/\s*\[[^\]]*\]/g, '').replace(/\s+/g, ' ').trim();
}

function commandCard(command, prefix) {
  const category = CATEGORIES.find((entry) => entry.id === command.category);
  const userPerms = (command.userPerms ?? []).map((name) => PERMISSION_LABELS[name] ?? name);
  const botPerms = (command.botPerms ?? []).map((name) => PERMISSION_LABELS[name] ?? name);

  return comp.panel({
    eyebrow: 'Aide',
    title: `${prefix}${command.name}`,
    body: command.description,
    fields: [
      { name: 'Catégorie', value: category ? `${category.label} ${comp.note(`· ${category.description}`)}` : command.category },
      { name: 'Utilisation', value: command.usage ? `\`${command.usage}\`` : `\`${prefix}${command.name}\`` },
      { name: 'Exemple', value: `\`${exampleFor(command)}\`` },
      { name: 'Permissions requises', value: userPerms.length ? userPerms.join(' · ') : 'Aucune' },
      { name: 'Permissions du bot', value: botPerms.length ? botPerms.join(' · ') : 'Aucune' },
    ],
    footer: `${prefix}help all pour la liste complète`,
    color: COLORS.primary,
  });
}

function searchResults(client, query, prefix) {
  const term = normalize(query);

  return [...client.commands.values()]
    .filter((command) => normalize(command.name).includes(term) || normalize(command.description).includes(term))
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, MAX_RESULTS);
}

const utilities = [
  {
    name: 'help',
    category: 'utilities',
    description: 'Afficher les commandes du bot',
    usage: '+help [catégorie|commande|all]',
    async execute(ctx) {
      const input = (ctx.args[0] || '').trim();

      if (!input) return ctx.reply(buildHelp(ctx.client, null, ctx.prefix, ctx.cfg.helpText));

      const normalized = normalize(input);

      if (['all', 'tout', 'toutes'].includes(normalized)) {
        return ctx.reply(buildAll(ctx.client, ctx.prefix));
      }

      const command = ctx.client.commands.get(normalized) ?? ctx.client.commands.get(input.toLowerCase());
      if (command) return ctx.reply(commandCard(command, ctx.prefix));

      const category = CATEGORIES.find(
        (entry) => normalize(entry.id) === normalized || normalize(entry.label) === normalized,
      );
      if (category) return ctx.reply(buildHelp(ctx.client, category.id, ctx.prefix));

      const matches = searchResults(ctx.client, input, ctx.prefix);
      if (matches.length) {
        const body = matches
          .map((entry) => `**${ctx.prefix}${entry.name}** ${comp.note(entry.description)}`)
          .join('\n');

        return ctx.reply(
          comp.panel({
            eyebrow: 'Aide',
            title: 'Recherche',
            subtitle: `Terme : ${cut(input, 60)}`,
            body: body.slice(0, 3600),
            fields: [{ name: 'Résultats', value: String(matches.length) }],
            footer: `${ctx.prefix}help <commande> pour le détail`,
            color: COLORS.primary,
          }),
        );
      }

      return ctx.fail(
        'Introuvable',
        `Aucune catégorie ni commande ne correspond à \`${cut(input, 60)}\`.\nUtilise \`${ctx.prefix}help\` pour les catégories ou \`${ctx.prefix}help all\` pour la liste complète.`,
      );
    },
  },
  {
    name: 'ping',
    category: 'utilities',
    description: 'Afficher la latence et l’état du bot',
    usage: '+ping',
    async execute(ctx) {
      const startedAt = Date.now();
      const message = await ctx.reply(
        comp.panel({
          eyebrow: 'Système',
          title: 'Mesure en cours',
          body: 'Je relève la latence et l’état du bot.',
          color: COLORS.primary,
        }),
      );

      const roundtrip = Math.max(0, Date.now() - startedAt);
      const memory = process.memoryUsage();

      await message.edit({
        components: [
          comp.panel({
            eyebrow: 'Système',
            title: 'État du bot',
            subtitle: `Mesure du ${formatTimestamp(Date.now())}`,
            fields: [
              {
                name: 'Latence',
                value: `${Math.round(ctx.client.ws.ping)} ms ${comp.note('· WebSocket')}\n${roundtrip} ms ${comp.note('· aller-retour')}`,
              },
              { name: 'En ligne depuis', value: formatDuration(ctx.client.uptime) },
              {
                name: 'Mémoire',
                value: `${Math.round(memory.heapUsed / 1024 / 1024)} Mo ${comp.note(`· sur ${Math.round(memory.heapTotal / 1024 / 1024)} Mo`)}`,
              },
              { name: 'Serveurs', value: String(ctx.client.guilds.cache.size) },
              { name: 'Commandes', value: String(ctx.client.commands.size) },
              {
                name: 'Version',
                value: `discord.js ${version} ${comp.note(ctx.client.isReady() ? '· opérationnel' : '· démarrage en cours')}`,
              },
            ],
            footer: 'Latence et mémoire mesurées en direct',
            color: COLORS.primary,
          }),
        ],
      });

      return null;
    },
  },
];

module.exports = utilities;
