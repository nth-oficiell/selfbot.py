'use strict';

const { ButtonStyle } = require('discord.js');
const comp = require('../core/components');
const automod = require('../core/automod');
const db = require('../core/database');
const { COLORS } = require('../core/constants');

const MAX_WORDS = 100;
const MAX_LENGTH = 50;

function parseWords(raw) {
  return String(raw ?? '')
    .split(/[,;\n]/)
    .map((word) => word.trim().toLowerCase())
    .filter(Boolean);
}

function sanitize(word) {
  return word.replace(/\s+/g, ' ').slice(0, MAX_LENGTH);
}

const commands = [
  {
    name: 'filter',
    category: 'security',
    description: 'Filtres automatiques de mots interdits',
    userPerms: ['ManageGuild'],
    botPerms: ['ManageMessages'],
    usage: '+filter <add <mots>|remove <mots>|list|clear|on|off|action <delete|timeout|kick|ban>|timeout <secondes>|exempt <role|channel> <cible>|test <texte>|status>',
    async execute(ctx) {
      const action = (ctx.args[0] ?? '').toLowerCase();
      const config = ctx.cfg;
      const words = config.security.words;

      const save = () => db.save();

      if (!action || action === 'status' || action === 'list') {
        const panel = automod.buildPanel(config);
        panel.addActionRowComponents(
          comp.row(
            comp.button('filter:toggle', words.enabled ? 'Désactiver' : 'Activer', words.enabled ? ButtonStyle.Secondary : ButtonStyle.Primary),
            comp.button('filter:actions', 'Changer la sanction', ButtonStyle.Secondary),
          ),
        );
        return ctx.reply(panel);
      }

      if (action === 'on' || action === 'off') {
        words.enabled = action === 'on';
        save();
        return ctx.ok(
          words.enabled ? 'Filtre activé' : 'Filtre désactivé',
          words.enabled
            ? `Les messages qui contiennent un mot interdit seront sanctionnés : ${automod.actionLabel(words)}.`
            : 'Les mots interdits ne sont plus surveillés.',
        );
      }

      if (action === 'add' || action === 'remove') {
        const list = parseWords(ctx.rawArgs.slice(action.length).trim());
        if (!list.length) {
          return ctx.fail('Aucun mot', 'Sépare plusieurs mots par une virgule : `+filter add insulte, autre mot`.');
        }

        let changed = 0;
        if (action === 'add') {
          for (const word of list.map(sanitize).filter(Boolean)) {
            if (words.entries.length >= MAX_WORDS) break;
            if (words.entries.some((entry) => entry.word === word)) continue;
            words.entries.push({ word, addedBy: ctx.author.id, addedAt: Date.now() });
            changed += 1;
          }
        } else {
          for (const word of list.map(sanitize)) {
            const before = words.entries.length;
            words.entries = words.entries.filter((entry) => entry.word !== word);
            if (words.entries.length < before) changed += 1;
          }
        }

        save();
        return ctx.ok(
          action === 'add' ? `${changed} mot(s) ajouté(s)` : `${changed} mot(s) retiré(s)`,
          `La liste contient maintenant **${words.entries.length}** mot(s).`,
        );
      }

      if (action === 'clear') {
        const count = words.entries.length;
        words.entries = [];
        save();
        return ctx.ok('Liste vidée', `${count} mot(s) retiré(s) du filtre.`);
      }

      if (action === 'action' || action === 'sanction') {
        const chosen = (ctx.args[1] ?? '').toLowerCase();
        const allowed = ['delete', 'timeout', 'kick', 'ban'];
        if (!allowed.includes(chosen)) {
          return ctx.fail('Sanction inconnue', `Choix possibles : ${allowed.map((entry) => `\`${entry}\``).join(', ')}.`);
        }
        words.action = chosen;
        save();
        return ctx.ok('Sanction mise à jour', `Nouvelle sanction : ${automod.actionLabel(words)}.`);
      }

      if (action === 'timeout') {
        const seconds = Number(ctx.args[1]);
        if (!Number.isFinite(seconds) || seconds < 60) {
          return ctx.fail('Durée invalide', 'Donne une durée en secondes, au minimum 60.');
        }
        words.timeoutSeconds = Math.min(seconds, 2_419_200);
        save();
        return ctx.ok('Durée mise à jour', `Exclusion de ${Math.round(words.timeoutSeconds / 60)} minute(s) en cas de mot interdit.`);
      }

      if (action === 'exempt') {
        const kind = (ctx.args[1] ?? '').toLowerCase();
        if (kind === 'role') {
          const role = ctx.message.mentions.roles.first();
          if (!role) return ctx.fail('Rôle manquant', 'Mentionne le rôle à exempter.');
          const set = new Set(words.exemptRoles ?? []);
          set.has(role.id) ? set.delete(role.id) : set.add(role.id);
          words.exemptRoles = [...set];
          save();
          return ctx.ok('Exemptions mises à jour', `Rôle <@&${role.id}> ${set.has(role.id) ? 'exempté' : 'retiré'}.`);
        }

        if (kind === 'channel') {
          const channel = ctx.message.mentions.channels.first();
          if (!channel) return ctx.fail('Salon manquant', 'Mentionne le salon à exempter.');
          const list = new Set(words.exemptChannels ?? []);
          list.has(channel.id) ? list.delete(channel.id) : list.add(channel.id);
          words.exemptChannels = [...list];
          save();
          return ctx.ok('Exemptions mises à jour', `Salon <#${channel.id}> ${list.has(channel.id) ? 'exempté' : 'retiré'}.`);
        }

        return ctx.fail('Usage', '`+filter exempt role @role` ou `+filter exempt channel #salon`.');
      }

      if (action === 'test') {
        const text = ctx.rawArgs.slice(4).trim();
        if (!text) return ctx.fail('Texte manquant', 'Écris le texte à tester après la commande.');
        const match = automod.findMatch(text, words.entries);
        return match
          ? ctx.warn('Mot détecté', `Le texte contient \`${match.word}\`. La sanction serait : ${automod.actionLabel(words)}.`)
          : ctx.ok('Texte autorisé', 'Aucun mot interdit trouvé dans ce texte.');
      }

      return ctx.fail('Action inconnue', 'Regarde `+help filter` pour la liste des actions.');
    },
  },
];

module.exports = commands;
