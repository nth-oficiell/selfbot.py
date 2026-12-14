'use strict';

// Commandes reprises de Snoway V3 qui manquaient encore :
// contact du propriétaire, raccourcis et outils de modération.
const { AuditLogEvent } = require('discord.js');
const comp = require('../core/components');
const db = require('../core/database');
const bulk = require('../core/bulk');
const snipes = require('../core/snipes');
const { COLORS } = require('../core/constants');
const owners = require('../core/owners');
const { cut, resolveTarget } = require('../core/helpers');
const { formatTimestamp } = require('../core/duration');

const REPO_URL = 'https://github.com/nth-oficiell/selfbot.py';

function aliasOf(name, { description, category = 'utilities', usage, userPerms } = {}) {
  return {
    name,
    category,
    description: description ?? `Raccourci de +${name}`,
    usage: usage ?? `+${name}`,
    ...(userPerms ? { userPerms } : {}),
    async execute(ctx) {
      const target = ctx.client.commands.get(name === 'tickets' ? 'ticket' : name === 'serverinfos' ? 'serverinfo' : name === 'change' ? 'prefix' : name);
      if (!target) return ctx.fail('Commande absente', 'La commande d’origine n’est pas chargée.');
      return target.execute({ ...ctx, command: target });
    },
  };
}

function nicknameHistory(entries, userId) {
  const lines = [];
  for (const entry of entries) {
    if (entry.targetId !== userId) continue;
    for (const change of entry.changes) {
      if (change.key !== 'nick') continue;
      const before = change.old ?? 'Aucun';
      const after = change.new ?? 'Aucun';
      lines.push(
        `- **${cut(before, 60)}** ${comp.note('→')} **${cut(after, 60)}** ${comp.note(
          `par <@${entry.executorId}> · <t:${Math.floor(entry.createdTimestamp / 1000)}:R>`,
        )}`,
      );
    }
  }
  return lines;
}

module.exports = [
  {
    name: 'owner',
    category: 'administration',
    description: 'Ajouter un membre aux propriétaires du bot',
    usage: '+owner [@membre]',
    async execute(ctx) {
      if (!owners.isOwner(ctx.member)) {
        return ctx.fail('Réservé au propriétaire', 'Seul un propriétaire peut nommer un autre propriétaire.');
      }

      const target = resolveTarget(ctx.message, ctx.args);

      if (!target.id) {
        return ctx.info('Propriétaires', null, [
          { name: 'Membres', value: owners.list().map((id) => `<@${id}>`).join(' · ') },
        ]);
      }

      const added = owners.addOwner(target.id);

      return ctx.ok(
        added ? 'Propriétaire ajouté' : 'Déjà propriétaire',
        `<@${target.id}> a toutes les permissions du bot.`,
      );
    },
  },
  aliasOf('tickets', { category: 'tickets', description: 'Ouvrir un ticket, comme +ticket' }),
  aliasOf('serverinfos', { category: 'utilities', description: 'Infos du serveur, comme +serverinfo' }),
  aliasOf('change', {
    category: 'administration',
    description: 'Changer le préfixe, comme +prefix',
    userPerms: ['ManageGuild'],
  }),
  {
    name: 'prevname',
    category: 'utilities',
    description: 'Voir les anciens pseudonymes d’un membre',
    usage: '+prevname <membre>',
    userPerms: ['ViewAuditLog'],
    botPerms: ['ViewAuditLog'],
    async execute(ctx) {
      const target = resolveTarget(ctx.message, ctx.args);
      if (!target.id) {
        return ctx.fail('Membre manquant', 'Mentionne un membre : `+prevname @membre`.');
      }

      const audit = await ctx.guild
        .fetchAuditLogs({ type: AuditLogEvent.MemberUpdate, limit: 100 })
        .catch(() => null);

      if (!audit) {
        return ctx.fail('Journal inaccessible', 'Discord a refusé la lecture du journal d’audit.');
      }

      const lines = nicknameHistory([...audit.entries.values()], target.id);
      const unique = [...new Set(lines)].slice(0, 12);

      return ctx.reply(
        comp.panel({
          eyebrow: 'Pseudonymes',
          title: `<@${target.id}>`,
          subtitle: `${unique.length} changement(s) trouvé(s)`,
          body: unique.length ? unique.join('\n') : 'Aucun changement de pseudonyme dans le journal d’audit.',
          footer: 'Source : journal d’audit · 100 dernières entrées',
          color: COLORS.primary,
        }),
      );
    },
  },
  {
    name: 'snipedit',
    category: 'utilities',
    description: 'Afficher le dernier message modifié du salon',
    usage: '+snipedit',
    async execute(ctx) {
      const entry = snipes.last(ctx.channel.id, 'edit');

      if (!entry) {
        return ctx.info('Rien à afficher', 'Aucune modification vue dans ce salon depuis que le bot est en ligne.');
      }

      return ctx.reply(
        comp.panel({
          eyebrow: 'Dernière modification',
          title: entry.authorTag ? `Message de ${entry.authorTag}` : 'Message modifié',
          subtitle: formatTimestamp(entry.at),
          fields: [
            { name: 'Avant', value: cut(entry.before, 500) },
            { name: 'Après', value: cut(entry.after, 500) },
          ],
          footer: 'Mémoire du bot · effacée au redémarrage',
          color: COLORS.warning,
        }),
      );
    },
  },
  {
    name: 'cancelunbanall',
    category: 'moderation',
    description: 'Arrêter un +unbanall en cours',
    usage: '+cancelunbanall',
    userPerms: ['BanMembers'],
    async execute(ctx) {
      if (!bulk.unbanAll.running) {
        return ctx.info('Aucun débannissement global', 'La commande `+unbanall` ne tourne pas en ce moment.');
      }

      bulk.unbanAll.cancelled = true;
      return ctx.ok('Arrêt demandé', 'Le `+unbanall` en cours s’arrête après le membre en cours.');
    },
  },
  {
    name: 'clearallwars',
    category: 'moderation',
    description: 'Effacer tous les avertissements d’un membre',
    usage: '+clearallwars <membre>',
    userPerms: ['ModerateMembers'],
    async execute(ctx) {
      const target = resolveTarget(ctx.message, ctx.args);
      if (!target.id) {
        return ctx.fail('Membre manquant', 'Mentionne un membre : `+clearallwars @membre`.');
      }

      const entries = ctx.cfg.cases.entries.filter(
        (entry) => entry.userId === target.id && entry.type === 'warn' && entry.active,
      );

      if (!entries.length) {
        return ctx.info('Aucun avertissement', `<@${target.id}> n’a pas d’avertissement actif.`);
      }

      for (const entry of entries) entry.active = false;
      db.save();

      return ctx.ok(
        'Avertissements effacés',
        `${entries.length} avertissement(s) retiré(s) à <@${target.id}>.`,
        [
          { name: 'Modérateur', value: `<@${ctx.author.id}>` },
          { name: 'Cas', value: entries.map((entry) => `#${entry.id}`).join(' · ') },
        ],
      );
    },
  },
];
