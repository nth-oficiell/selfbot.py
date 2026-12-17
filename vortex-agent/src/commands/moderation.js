'use strict';

const comp = require('../core/components');
const db = require('../core/database');
const logs = require('../core/logs');
const { isOwner } = require('../core/owners');
const { SANCTION_LABELS } = require('../core/constants');
const {
  resolveMember,
  resolveChannel,
  stripId,
  cut,
  parseDuration,
  formatDuration,
  timestamp,
} = require('../core/helpers');

function recordCase(config, entry) {
  config.cases.counter = (Number(config.cases.counter) || 0) + 1;
  if (!Array.isArray(config.cases.entries)) config.cases.entries = [];
  config.cases.entries.unshift({
    id: config.cases.counter,
    createdAt: Date.now(),
    ...entry,
  });
  if (config.cases.entries.length > 500) config.cases.entries.length = 500;
  db.save();
  return config.cases.counter;
}

function logSanction(guild, config, title, fields) {
  logs.emit(guild, config, 'moderation', { title, fields }).catch(() => null);
}

function refused(error) {
  return `Discord a refusé : ${comp.code(String(error?.message ?? error).slice(0, 160))}`;
}

async function requireMember(ctx, customUsage) {
  const { member, consumed, reason } = await resolveMember(ctx.guild, ctx.message, ctx.args);
  if (!member) {
    await ctx.fail(
      'Membre introuvable',
      `Mentionne un membre.\n${comp.code(customUsage ?? `${ctx.prefix}${ctx.command.name} <membre>`)}`,
    );
    return null;
  }
  return { member, consumed, reason };
}

async function checkTarget(ctx, target) {
  if (target.id === ctx.member.id) {
    await ctx.fail('Action impossible', 'Impossible sur toi-même.');
    return false;
  }
  if (target.id === ctx.guild.ownerId) {
    await ctx.fail('Action impossible', 'Impossible sur le propriétaire.');
    return false;
  }

  const me = ctx.guild.members.me;
  const targetTop = target.roles?.highest?.position ?? 0;
  if (me && targetTop >= me.roles.highest.position) {
    await ctx.fail('Hiérarchie insuffisante', 'Mon rôle est trop bas face à ce membre.');
    return false;
  }

  if (!isOwner(ctx.member) && ctx.guild.ownerId !== ctx.member.id) {
    const authorTop = ctx.member.roles.highest.position;
    if (targetTop >= authorTop) {
      await ctx.fail('Hiérarchie insuffisante', 'Ce membre a un rôle égal ou supérieur au tien.');
      return false;
    }
  }

  return true;
}

const commands = [
  {
    name: 'ban',
    category: 'moderation',
    description: 'Bannir un membre',
    usage: '+ban <membre> [raison]',
    userPerms: ['BanMembers'],
    botPerms: ['BanMembers'],
    async execute(ctx) {
      const found = await requireMember(ctx, '+ban <membre> [raison]');
      if (!found) return null;
      const { member, reason } = found;
      const why = reason || 'Aucune raison';
      if (!(await checkTarget(ctx, member))) return null;

      try {
        await member.ban({ reason: `${ctx.author.tag} : ${why}` });
      } catch (error) {
        return ctx.fail('Bannissement impossible', refused(error));
      }

      const id = recordCase(ctx.cfg, {
        type: 'ban',
        userId: member.id,
        userTag: member.user.tag,
        moderatorId: ctx.author.id,
        moderatorTag: ctx.author.tag,
        reason: why,
      });
      logSanction(ctx.guild, ctx.cfg, 'Membre banni', [
        { name: 'Membre', value: `<@${member.id}>` },
        { name: 'Modérateur', value: `<@${ctx.author.id}>` },
        { name: 'Raison', value: why },
        { name: 'Dossier', value: comp.code(`#${id}`) },
      ]);
      return ctx.ok('Membre banni', `<@${member.id}>`, [
        { name: 'Raison', value: why },
        { name: 'Dossier', value: comp.code(`#${id}`) },
      ]);
    },
  },
  {
    name: 'unban',
    category: 'moderation',
    description: 'Débannir un membre par son identifiant',
    usage: '+unban <identifiant> [raison]',
    userPerms: ['BanMembers'],
    botPerms: ['BanMembers'],
    async execute(ctx) {
      const id = stripId(ctx.args[0]);
      if (!/^\d{17,20}$/.test(id)) {
        return ctx.fail('Identifiant invalide', comp.code(`${ctx.prefix}unban <identifiant> [raison]`));
      }

      const ban = await ctx.guild.bans.fetch(id).catch(() => null);
      if (!ban) return ctx.fail('Membre non banni', 'Aucun bannissement pour cet identifiant.');

      const why = ctx.args.slice(1).join(' ').trim() || 'Aucune raison';
      try {
        await ctx.guild.members.unban(id, `${ctx.author.tag} : ${why}`);
      } catch (error) {
        return ctx.fail('Débannissement impossible', refused(error));
      }

      const caseId = recordCase(ctx.cfg, {
        type: 'unban',
        userId: id,
        userTag: ban.user.tag,
        moderatorId: ctx.author.id,
        moderatorTag: ctx.author.tag,
        reason: why,
      });
      logSanction(ctx.guild, ctx.cfg, 'Membre débanni', [
        { name: 'Membre', value: `<@${id}>` },
        { name: 'Modérateur', value: `<@${ctx.author.id}>` },
        { name: 'Raison', value: why },
        { name: 'Dossier', value: comp.code(`#${caseId}`) },
      ]);
      return ctx.ok('Membre débanni', `<@${id}>`, [
        { name: 'Raison', value: why },
        { name: 'Dossier', value: comp.code(`#${caseId}`) },
      ]);
    },
  },
  {
    name: 'kick',
    category: 'moderation',
    description: 'Expulser un membre',
    usage: '+kick <membre> [raison]',
    userPerms: ['KickMembers'],
    botPerms: ['KickMembers'],
    async execute(ctx) {
      const found = await requireMember(ctx, '+kick <membre> [raison]');
      if (!found) return null;
      const { member, reason } = found;
      const why = reason || 'Aucune raison';
      if (!(await checkTarget(ctx, member))) return null;

      try {
        await member.kick(`${ctx.author.tag} : ${why}`);
      } catch (error) {
        return ctx.fail('Expulsion impossible', refused(error));
      }

      const id = recordCase(ctx.cfg, {
        type: 'kick',
        userId: member.id,
        userTag: member.user.tag,
        moderatorId: ctx.author.id,
        moderatorTag: ctx.author.tag,
        reason: why,
      });
      logSanction(ctx.guild, ctx.cfg, 'Membre expulsé', [
        { name: 'Membre', value: `<@${member.id}>` },
        { name: 'Modérateur', value: `<@${ctx.author.id}>` },
        { name: 'Raison', value: why },
        { name: 'Dossier', value: comp.code(`#${id}`) },
      ]);
      return ctx.ok('Membre expulsé', `<@${member.id}>`, [
        { name: 'Raison', value: why },
        { name: 'Dossier', value: comp.code(`#${id}`) },
      ]);
    },
  },
  {
    name: 'timeout',
    category: 'moderation',
    description: 'Exclure temporairement un membre',
    usage: '+timeout <membre> <durée> [raison]',
    userPerms: ['ModerateMembers'],
    botPerms: ['ModerateMembers'],
    async execute(ctx) {
      const found = await requireMember(ctx, '+timeout <membre> <durée> [raison]');
      if (!found) return null;
      const { member, consumed } = found;
      const durationText = ctx.args[consumed];
      const duration = parseDuration(durationText);

      if (!durationText || !duration) {
        return ctx.fail('Durée invalide', `${comp.code(`${ctx.prefix}timeout @membre 10m raison`)} · \`10s\` \`5m\` \`2h\` \`1j\``);
      }
      if (duration < 5000) return ctx.fail('Durée trop courte', '5 secondes minimum.');
      if (duration > 28 * 86400000) return ctx.fail('Durée trop longue', '28 jours maximum.');

      const why = ctx.args.slice(consumed + 1).join(' ').trim() || 'Aucune raison';
      if (!(await checkTarget(ctx, member))) return null;

      try {
        await member.timeout(duration, `${ctx.author.tag} : ${why}`);
      } catch (error) {
        return ctx.fail('Exclusion impossible', refused(error));
      }

      const id = recordCase(ctx.cfg, {
        type: 'timeout',
        userId: member.id,
        userTag: member.user.tag,
        moderatorId: ctx.author.id,
        moderatorTag: ctx.author.tag,
        reason: why,
        durationMs: duration,
      });
      const end = Date.now() + duration;
      logSanction(ctx.guild, ctx.cfg, 'Exclusion temporaire', [
        { name: 'Membre', value: `<@${member.id}>` },
        { name: 'Durée', value: comp.code(formatDuration(duration)) },
        { name: 'Fin', value: timestamp(end, 'f') },
        { name: 'Modérateur', value: `<@${ctx.author.id}>` },
        { name: 'Raison', value: why },
        { name: 'Dossier', value: comp.code(`#${id}`) },
      ]);
      return ctx.ok('Membre exclu', `<@${member.id}> · ${comp.code(formatDuration(duration))}`, [
        { name: 'Fin', value: timestamp(end, 'R') },
        { name: 'Raison', value: why },
        { name: 'Dossier', value: comp.code(`#${id}`) },
      ]);
    },
  },
  {
    name: 'untimeout',
    category: 'moderation',
    description: 'Retirer l’exclusion temporaire d’un membre',
    usage: '+untimeout <membre> [raison]',
    userPerms: ['ModerateMembers'],
    botPerms: ['ModerateMembers'],
    async execute(ctx) {
      const found = await requireMember(ctx, '+untimeout <membre> [raison]');
      if (!found) return null;
      const { member, reason } = found;
      const why = reason || 'Aucune raison';

      if (!member.isCommunicationDisabled?.()) {
        return ctx.info('Aucune exclusion', `<@${member.id}> n’est pas exclu.`);
      }
      if (!(await checkTarget(ctx, member))) return null;

      try {
        await member.timeout(null, `${ctx.author.tag} : ${why}`);
      } catch (error) {
        return ctx.fail('Action impossible', refused(error));
      }

      const id = recordCase(ctx.cfg, {
        type: 'untimeout',
        userId: member.id,
        userTag: member.user.tag,
        moderatorId: ctx.author.id,
        moderatorTag: ctx.author.tag,
        reason: why,
      });
      logSanction(ctx.guild, ctx.cfg, 'Fin d’exclusion', [
        { name: 'Membre', value: `<@${member.id}>` },
        { name: 'Modérateur', value: `<@${ctx.author.id}>` },
        { name: 'Raison', value: why },
        { name: 'Dossier', value: comp.code(`#${id}`) },
      ]);
      return ctx.ok('Exclusion retirée', `<@${member.id}>`);
    },
  },
  {
    name: 'warn',
    category: 'moderation',
    description: 'Avertir un membre',
    usage: '+warn <membre> <raison>',
    userPerms: ['ModerateMembers'],
    async execute(ctx) {
      const found = await requireMember(ctx, '+warn <membre> <raison>');
      if (!found) return null;
      const { member, reason } = found;
      if (!reason) return ctx.fail('Raison manquante', comp.code(`${ctx.prefix}warn @membre <raison>`));
      if (!(await checkTarget(ctx, member))) return null;

      const id = recordCase(ctx.cfg, {
        type: 'warn',
        userId: member.id,
        userTag: member.user.tag,
        moderatorId: ctx.author.id,
        moderatorTag: ctx.author.tag,
        reason,
      });

      await member
        .send(
          comp.payload(
            comp.warning('Avertissement', `Serveur **${ctx.guild.name}**`, [
              { name: 'Raison', value: reason },
              { name: 'Modérateur', value: ctx.author.tag },
            ]),
          ),
        )
        .catch(() => null);

      logSanction(ctx.guild, ctx.cfg, 'Avertissement', [
        { name: 'Membre', value: `<@${member.id}>` },
        { name: 'Modérateur', value: `<@${ctx.author.id}>` },
        { name: 'Raison', value: reason },
        { name: 'Dossier', value: comp.code(`#${id}`) },
      ]);
      return ctx.ok('Avertissement envoyé', `<@${member.id}>`, [
        { name: 'Raison', value: reason },
        { name: 'Dossier', value: comp.code(`#${id}`) },
      ]);
    },
  },
  {
    name: 'warnings',
    category: 'moderation',
    description: 'Afficher les avertissements d’un membre',
    usage: '+warnings [membre]',
    async execute(ctx) {
      const { member } = await resolveMember(ctx.guild, ctx.message, ctx.args);
      if (ctx.args.length && !member) return ctx.fail('Membre introuvable', comp.code(`${ctx.prefix}warnings @membre`));
      const target = member ?? ctx.member;
      const entries = (ctx.cfg.cases.entries ?? [])
        .filter((entry) => entry.type === 'warn' && entry.userId === target.id)
        .slice(0, 10);

      if (!entries.length) {
        return ctx.info('Avertissements', `Aucun pour <@${target.id}>.`);
      }

      const lines = entries
        .map((entry) => `**#${entry.id}** ${comp.note(`· ${timestamp(entry.createdAt)} · <@${entry.moderatorId}>`)} · ${cut(entry.reason, 200)}`)
        .join('\n');

      return ctx.reply(
        comp.panel({
          eyebrow: 'Modération',
          title: 'Avertissements',
          fields: [
            { name: 'Membre', value: `<@${target.id}>` },
            { name: 'Total', value: comp.code(entries.length) },
            { name: 'Liste', value: lines },
          ],
          footer: 'Modération',
        }),
      );
    },
  },
  {
    name: 'clear',
    category: 'moderation',
    description: 'Supprimer des messages récents',
    usage: '+clear <nombre> [membre]',
    userPerms: ['ManageMessages'],
    botPerms: ['ManageMessages', 'ReadMessageHistory'],
    async execute(ctx) {
      let amount = null;
      let target = ctx.message.mentions.members?.first?.() ?? null;

      for (const token of ctx.args) {
        const clean = stripId(token);
        if (/^\d{17,20}$/.test(clean)) {
          if (!target) target = ctx.guild.members.cache.get(clean) ?? null;
          continue;
        }
        if (/^\d{1,3}$/.test(token) && amount === null) amount = Number(token);
      }

      if (!amount || amount < 1) {
        return ctx.fail('Nombre manquant', `${comp.code(`${ctx.prefix}clear 50`)} ou ${comp.code(`${ctx.prefix}clear 50 @membre`)}`);
      }

      const fetched = await ctx.channel.messages.fetch({ limit: Math.min(100, amount) }).catch(() => null);
      if (!fetched) return ctx.fail('Lecture impossible', 'Accès au salon refusé.');

      const recent = Date.now() - 14 * 86400000;
      const messages = fetched.filter(
        (message) => !message.pinned && message.createdTimestamp > recent && (!target || message.author.id === target.id),
      );

      if (!messages.size) return ctx.info('Aucun message', 'Rien à supprimer.');

      const deleted = await ctx.channel.bulkDelete(messages, true).catch(() => null);
      if (!deleted) return ctx.fail('Suppression impossible', 'Discord a refusé.');

      return ctx.ok('Messages supprimés', comp.code(deleted.size), [
        { name: 'Salon', value: `<#${ctx.channel.id}>` },
        ...(target ? [{ name: 'Membre', value: `<@${target.id}>` }] : []),
      ]);
    },
  },
  {
    name: 'lock',
    category: 'moderation',
    description: 'Empêcher les membres d’écrire dans un salon',
    usage: '+lock [salon]',
    userPerms: ['ManageChannels'],
    botPerms: ['ManageChannels'],
    async execute(ctx) {
      const channel = resolveChannel(ctx.message, ctx.args[0]) ?? ctx.channel;
      try {
        await channel.permissionOverwrites.edit(ctx.guild.roles.everyone.id, { SendMessages: false }, { reason: `Salon verrouillé par ${ctx.author.tag}` });
      } catch (error) {
        return ctx.fail('Verrouillage impossible', refused(error));
      }
      return ctx.ok('Salon verrouillé', `<#${channel.id}>`);
    },
  },
  {
    name: 'unlock',
    category: 'moderation',
    description: 'Autoriser de nouveau les messages dans un salon',
    usage: '+unlock [salon]',
    userPerms: ['ManageChannels'],
    botPerms: ['ManageChannels'],
    async execute(ctx) {
      const channel = resolveChannel(ctx.message, ctx.args[0]) ?? ctx.channel;
      try {
        await channel.permissionOverwrites.edit(ctx.guild.roles.everyone.id, { SendMessages: null }, { reason: `Salon déverrouillé par ${ctx.author.tag}` });
      } catch (error) {
        return ctx.fail('Déverrouillage impossible', refused(error));
      }
      return ctx.ok('Salon déverrouillé', `<#${channel.id}>`);
    },
  },
  {
    name: 'slowmode',
    category: 'moderation',
    description: 'Régler le mode lent du salon',
    usage: '+slowmode <durée|off>',
    userPerms: ['ManageChannels'],
    botPerms: ['ManageChannels'],
    async execute(ctx) {
      const arg = (ctx.args[0] || '').toLowerCase();
      if (!arg) {
        return ctx.info(
          'Mode lent',
          ctx.channel.rateLimitPerUser ? `Actuel : ${comp.code(formatDuration(ctx.channel.rateLimitPerUser * 1000))}` : 'Désactivé.',
          [{ name: 'Changer', value: `${comp.code(`${ctx.prefix}slowmode 10s`)} ou ${comp.code(`${ctx.prefix}slowmode off`)}` }],
        );
      }

      let seconds = 0;
      if (!['off', '0', 'non'].includes(arg)) {
        const duration = parseDuration(arg);
        if (!duration) return ctx.fail('Durée invalide', `Exemple : ${comp.code(`${ctx.prefix}slowmode 10s`)}`);
        seconds = Math.max(1, Math.round(duration / 1000));
        if (seconds > 21600) return ctx.fail('Durée trop longue', '6 heures maximum.');
      }

      try {
        await ctx.channel.setRateLimitPerUser(seconds, `Mode lent par ${ctx.author.tag}`);
      } catch (error) {
        return ctx.fail('Réglage impossible', refused(error));
      }

      return ctx.ok(
        'Mode lent',
        seconds ? `Un message toutes les ${comp.code(formatDuration(seconds * 1000))}.` : 'Désactivé.',
      );
    },
  },
  {
    name: 'sanctions',
    category: 'moderation',
    description: 'Afficher l’historique des sanctions',
    usage: '+sanctions [membre]',
    async execute(ctx) {
      const { member } = await resolveMember(ctx.guild, ctx.message, ctx.args);
      if (ctx.args.length && !member) return ctx.fail('Membre introuvable', comp.code(`${ctx.prefix}sanctions @membre`));

      const entries = (ctx.cfg.cases.entries ?? [])
        .filter((entry) => !member || entry.userId === member.id)
        .slice(0, 10);

      if (!entries.length) {
        return ctx.info('Sanctions', member ? `Aucune pour <@${member.id}>.` : 'Aucune sur ce serveur.');
      }

      const lines = entries
        .map(
          (entry) =>
            `**#${entry.id} · ${SANCTION_LABELS[entry.type] ?? entry.type}** ${comp.note(`· ${timestamp(entry.createdAt)}`)}\n<@${entry.userId}> · <@${entry.moderatorId}> · ${cut(entry.reason, 120)}`,
        )
        .join('\n');

      return ctx.reply(
        comp.panel({
          eyebrow: 'Modération',
          title: 'Sanctions',
          fields: [
            ...(member ? [{ name: 'Membre', value: `<@${member.id}>` }] : []),
            { name: 'Historique', value: lines },
          ],
          footer: 'Modération',
        }),
      );
    },
  },
];

module.exports = commands;
