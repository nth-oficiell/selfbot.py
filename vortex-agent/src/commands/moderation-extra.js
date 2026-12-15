'use strict';

// Commandes de modération reprises du bot Snoway : masquage, verrouillage
// global, recréation de salon, retrait de rôles et gestion des exclusions.

const { ChannelType } = require('discord.js');
const comp = require('../core/components');
const db = require('../core/database');
const cases = require('../core/cases');
const bulk = require('../core/bulk');
const { COLORS } = require('../core/constants');
const { resolveTarget, resolveChannel, cut } = require('../core/helpers');
const { hierarchyProblem } = require('../core/guards');
const { parseDuration, formatDuration, formatTimestamp } = require('../core/duration');

const MAX_TIMEOUT = 28 * 24 * 60 * 60 * 1000;
const MAX_BANS = 200;
const PAGE_SIZE = 6;
const DEFAULT_MUTE = 60 * 60 * 1000;

function infoPanel(ctx, title, body, fields) {
  return ctx.reply(
    comp.panel({
      eyebrow: 'Modération',
      title,
      body: body || undefined,
      fields,
      color: COLORS.base,
    }),
  );
}

function pageFrom(value) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
}

function paginate(list, page, perPage = PAGE_SIZE) {
  const totalPages = Math.max(1, Math.ceil(list.length / perPage));
  const current = Math.min(Math.max(1, page), totalPages);
  const start = (current - 1) * perPage;
  return { items: list.slice(start, start + perPage), page: current, totalPages };
}

function confirmed(ctx) {
  return ctx.args.some((token) => token.toLowerCase() === 'confirmer');
}

function scopeChannels(ctx) {
  const parentId = ctx.channel.parentId ?? null;
  return [...ctx.guild.channels.cache.values()].filter(
    (channel) => channel.type === ChannelType.GuildText && (parentId ? channel.parentId === parentId : true),
  );
}

async function setEveryonePermission(ctx, channel, flag, value, reason) {
  if (!channel || typeof channel.permissionOverwrites?.edit !== 'function') {
    return { ok: false, channel, error: 'Salon incompatible' };
  }

  try {
    await channel.permissionOverwrites.edit(ctx.guild.roles.everyone.id, { [flag]: value }, { reason });
    return { ok: true, channel };
  } catch (error) {
    return { ok: false, channel, error: error.message };
  }
}

async function fetchTargetMember(ctx, target) {
  if (target.member) return target.member;
  if (!target.id) return null;
  return ctx.guild.members.fetch(target.id).catch(() => null);
}

async function protectTarget(ctx, target) {
  if (!target.id) {
    await ctx.fail('Membre introuvable', 'Mentionne un membre valide ou fournis son identifiant.');
    return null;
  }

  const member = await fetchTargetMember(ctx, target);
  if (!member) {
    await ctx.fail('Membre introuvable', 'Ce membre n’est pas présent sur le serveur.');
    return null;
  }

  const problem = hierarchyProblem(ctx.member ?? ctx.author, member, ctx.guild);
  if (problem) {
    await ctx.fail('Hiérarchie insuffisante', problem);
    return null;
  }

  return member;
}

function shortCase(entry) {
  return [
    `**Cas #${entry.id}** ${cases.labelFor(entry.type)} ${comp.note(formatTimestamp(entry.createdAt, 'R'))}`,
    `-# ${entry.userId ? `<@${entry.userId}>` : 'Inconnu'} ${comp.note('·')} ${cut(entry.reason, 120)}`,
  ].join('\n');
}

function timeoutEnd(entry) {
  if (!entry.duration) return null;
  return entry.createdAt + entry.duration;
}

async function executeTimeout(ctx, { durationRequired = false } = {}) {
  const target = resolveTarget(ctx.message, ctx.args);
  if (!target.id) {
    return ctx.fail('Membre introuvable', 'Mentionne un membre valide ou fournis son identifiant.');
  }

  const rest = ctx.args.slice(target.consumed);
  const parsed = parseDuration(rest[0]);
  let duration = parsed;
  let reasonTokens = rest;

  if (parsed) reasonTokens = rest.slice(1);

  if (!duration) {
    if (durationRequired) {
      return ctx.fail('Durée manquante', `Indique une durée valide.\n\`${ctx.command.usage}\``);
    }
    duration = DEFAULT_MUTE;
  }

  if (duration > MAX_TIMEOUT) {
    return ctx.fail('Durée trop longue', 'Discord limite l’exclusion temporaire à 28 jours.');
  }

  const member = await protectTarget(ctx, target);
  if (!member) return null;

  if (member.moderatable === false) {
    return ctx.fail('Hiérarchie insuffisante', 'Mon rôle est trop bas pour exclure ce membre.');
  }

  const reason = reasonTokens.join(' ').trim() || 'Aucune raison fournie';
  const until = Date.now() + duration;

  try {
    await member.timeout(duration, reason);
  } catch (error) {
    return ctx.fail('Exclusion impossible', `Discord a refusé l’action.\n\`\`\`${String(error.message).slice(0, 300)}\`\`\``);
  }

  const entry = cases.createCase(ctx.guild, {
    type: 'timeout',
    userId: member.id,
    userTag: member.user.tag,
    moderatorId: ctx.author.id,
    moderatorTag: ctx.author.tag,
    reason,
    duration,
  });

  return ctx.warn('Membre exclu temporairement', `<@${member.id}> ne peut plus écrire jusqu’à ${formatTimestamp(until, 'R')}.`, [
    { name: 'Membre', value: `<@${member.id}>` },
    { name: 'Durée', value: formatDuration(duration) },
    { name: 'Fin', value: formatTimestamp(until) },
    { name: 'Raison', value: cut(reason, 300) },
    { name: 'Cas', value: `#${entry.id}` },
  ]);
}

async function executeBulk(ctx, { flag, value, verb }) {
  const targets = scopeChannels(ctx);
  if (!targets.length) {
    return ctx.fail('Aucun salon', 'Aucun salon textuel à modifier dans cette portée.');
  }

  const reason = `Action de masse par ${ctx.author.tag}`;
  const results = [];
  for (const channel of targets) {
    results.push(await setEveryonePermission(ctx, channel, flag, value, reason));
  }

  const succeeded = results.filter((result) => result.ok);
  const failed = results.filter((result) => !result.ok);

  if (!succeeded.length) {
    const details = failed
      .slice(0, 3)
      .map((result) => `${result.channel?.name ?? 'salon'} : ${cut(result.error, 80)}`)
      .join('\n');
    return ctx.fail(`${verb} impossible`, `Aucun salon n’a pu être modifié.\n${details}`);
  }

  return ctx.ok(
    `${succeeded.length} salon(s) modifié(s)`,
    `Le réglage « ${flag} » a été ${value === false ? 'retiré' : 'rétabli'} pour @everyone.`,
    [
      { name: 'Salons', value: `${succeeded.length}/${targets.length}` },
      { name: 'Portée', value: ctx.channel.parentId ? `<#${ctx.channel.parentId}>` : 'Tout le serveur' },
      ...(failed.length ? [{ name: 'Échecs', value: `${failed.length}` }] : []),
    ],
  );
}

const moderationExtra = [
  {
    name: 'hide',
    category: 'moderation',
    description: 'Masquer un salon pour @everyone',
    usage: '+hide [#salon]',
    userPerms: ['ManageChannels'],
    botPerms: ['ManageChannels'],
    async execute(ctx) {
      const channel = resolveChannel(ctx.message, ctx.args[0]) ?? ctx.channel;
      const result = await setEveryonePermission(ctx, channel, 'ViewChannel', false, `Salon masqué par ${ctx.author.tag}`);

      if (!result.ok) {
        return ctx.fail('Masquage impossible', `Discord a refusé l’action.\n\`\`\`${String(result.error).slice(0, 300)}\`\`\``);
      }

      return ctx.ok('Salon masqué', `@everyone ne voit plus <#${channel.id}>.`, [
        { name: 'Salon', value: `<#${channel.id}>` },
        { name: 'Modérateur', value: `<@${ctx.author.id}>` },
      ]);
    },
  },
  {
    name: 'unhide',
    category: 'moderation',
    description: 'Rendre un salon visible pour @everyone',
    usage: '+unhide [#salon]',
    userPerms: ['ManageChannels'],
    botPerms: ['ManageChannels'],
    async execute(ctx) {
      const channel = resolveChannel(ctx.message, ctx.args[0]) ?? ctx.channel;
      const result = await setEveryonePermission(ctx, channel, 'ViewChannel', null, `Salon rendu visible par ${ctx.author.tag}`);

      if (!result.ok) {
        return ctx.fail('Action impossible', `Discord a refusé l’action.\n\`\`\`${String(result.error).slice(0, 300)}\`\`\``);
      }

      return ctx.ok('Salon visible', `@everyone voit de nouveau <#${channel.id}>.`, [
        { name: 'Salon', value: `<#${channel.id}>` },
        { name: 'Modérateur', value: `<@${ctx.author.id}>` },
      ]);
    },
  },
  {
    name: 'hideall',
    category: 'moderation',
    description: 'Masquer tous les salons textuels de la catégorie',
    usage: '+hideall',
    userPerms: ['ManageChannels'],
    botPerms: ['ManageChannels'],
    async execute(ctx) {
      return executeBulk(ctx, { flag: 'ViewChannel', value: false, verb: 'Masquage' });
    },
  },
  {
    name: 'unhideall',
    category: 'moderation',
    description: 'Rendre visibles tous les salons textuels de la catégorie',
    usage: '+unhideall',
    userPerms: ['ManageChannels'],
    botPerms: ['ManageChannels'],
    async execute(ctx) {
      return executeBulk(ctx, { flag: 'ViewChannel', value: null, verb: 'Affichage' });
    },
  },
  {
    name: 'lockall',
    category: 'moderation',
    description: 'Verrouiller tous les salons textuels de la catégorie',
    usage: '+lockall',
    userPerms: ['ManageChannels'],
    botPerms: ['ManageChannels'],
    async execute(ctx) {
      return executeBulk(ctx, { flag: 'SendMessages', value: false, verb: 'Verrouillage' });
    },
  },
  {
    name: 'unlockall',
    category: 'moderation',
    description: 'Déverrouiller tous les salons textuels de la catégorie',
    usage: '+unlockall',
    userPerms: ['ManageChannels'],
    botPerms: ['ManageChannels'],
    async execute(ctx) {
      return executeBulk(ctx, { flag: 'SendMessages', value: null, verb: 'Déverrouillage' });
    },
  },
  {
    name: 'renew',
    category: 'moderation',
    description: 'Recréer un salon à l’identique',
    usage: '+renew [#salon] confirmer',
    userPerms: ['ManageChannels'],
    botPerms: ['ManageChannels'],
    async execute(ctx) {
      const token = ctx.args.find((entry) => entry.toLowerCase() !== 'confirmer');
      const channel = resolveChannel(ctx.message, token) ?? ctx.channel;

      if (channel.type !== ChannelType.GuildText && channel.type !== ChannelType.GuildVoice) {
        return ctx.fail('Salon incompatible', 'Choisis un salon textuel ou vocal.');
      }

      if (!confirmed(ctx)) {
        return ctx.warn('Confirmation requise', 'Le salon sera recréé et tous ses messages seront perdus.', [
          { name: 'Salon', value: `<#${channel.id}>` },
          { name: 'Valider', value: `\`+renew ${channel} confirmer\`` },
        ]);
      }

      let clone;
      try {
        clone = await channel.clone({ reason: `Salon recréé par ${ctx.author.tag}`, position: channel.position });
      } catch (error) {
        return ctx.fail('Recréation impossible', `Discord a refusé l’action.\n\`\`\`${String(error.message).slice(0, 300)}\`\`\``);
      }

      const deleted = await channel.delete(`Salon recréé par ${ctx.author.tag}`).then(() => true).catch(() => false);
      if (!deleted) {
        return ctx.warn('Salon copié, ancien conservé', `Le nouveau salon est <#${clone.id}>, mais je n’ai pas pu supprimer l’ancien.`);
      }

      return ctx.ok('Salon recréé', `<#${clone.id}> remplace l’ancien salon.`, [
        { name: 'Nouveau salon', value: `<#${clone.id}>` },
        { name: 'Modérateur', value: `<@${ctx.author.id}>` },
      ]);
    },
  },
  {
    name: 'derank',
    category: 'moderation',
    description: 'Retirer tous les rôles d’un membre',
    usage: '+derank <membre> confirmer',
    userPerms: ['ManageRoles'],
    botPerms: ['ManageRoles'],
    async execute(ctx) {
      const target = resolveTarget(ctx.message, ctx.args);
      if (!target.id) {
        return ctx.fail('Membre introuvable', 'Mentionne un membre valide ou fournis son identifiant.');
      }

      const member = await protectTarget(ctx, target);
      if (!member) return null;

      const me = ctx.guild.members.me;
      const removable = member.roles.cache.filter(
        (role) => role.id !== ctx.guild.id && !role.managed && role.position < me.roles.highest.position,
      );

      if (!removable.size) {
        return ctx.fail('Aucun rôle retirable', 'Ce membre n’a aucun rôle que je peux retirer.');
      }

      if (!confirmed(ctx)) {
        return ctx.warn('Confirmation requise', `Je vais retirer ${removable.size} rôle(s) à <@${member.id}>.`, [
          { name: 'Membre', value: `<@${member.id}>` },
          { name: 'Rôles', value: removable.map((role) => `<@&${role.id}>`).slice(0, 20).join(' ') },
          { name: 'Valider', value: `\`+derank <@${member.id}> confirmer\`` },
        ]);
      }

      try {
        await member.roles.set([], `Retrait de rôles par ${ctx.author.tag}`);
      } catch (error) {
        return ctx.fail('Retrait impossible', `Discord a refusé l’action.\n\`\`\`${String(error.message).slice(0, 300)}\`\`\``);
      }

      return ctx.ok('Membre dégradé', `<@${member.id}> n’a plus que le rôle @everyone.`, [
        { name: 'Membre', value: `<@${member.id}>` },
        { name: 'Rôles retirés', value: `${removable.size}` },
        { name: 'Modérateur', value: `<@${ctx.author.id}>` },
      ]);
    },
  },
  {
    name: 'banlist',
    category: 'moderation',
    description: 'Liste des membres bannis',
    usage: '+banlist [page]',
    userPerms: ['BanMembers'],
    botPerms: ['BanMembers'],
    async execute(ctx) {
      let bans;
      try {
        bans = await ctx.guild.bans.fetch();
      } catch (error) {
        return ctx.fail('Liste indisponible', `Discord a refusé la lecture.\n\`\`\`${String(error.message).slice(0, 300)}\`\`\``);
      }

      const entries = [...bans.values()].sort((a, b) => a.user.username.localeCompare(b.user.username));
      if (!entries.length) {
        return infoPanel(ctx, 'Aucun bannissement', 'Ce serveur n’a aucun membre banni.');
      }

      const page = paginate(entries, pageFrom(ctx.args[0]));

      return infoPanel(
        ctx,
        'Membres bannis',
        page.items
          .map((ban) => `**${ban.user.tag}** ${comp.note(ban.user.id)}\n-# ${cut(ban.reason ?? 'Aucune raison', 120)}`)
          .join('\n\n'),
        [
          { name: 'Total', value: `${entries.length}` },
          { name: 'Page', value: `${page.page}/${page.totalPages}` },
          { name: 'Retirer', value: '`+unban <membre>` ou `+unbanall confirmer`' },
        ],
      );
    },
  },
  {
    name: 'unbanall',
    category: 'moderation',
    description: 'Débannir tous les membres bannis',
    usage: '+unbanall confirmer',
    userPerms: ['BanMembers'],
    botPerms: ['BanMembers'],
    async execute(ctx) {
      if (!confirmed(ctx)) {
        return ctx.warn('Confirmation requise', 'Tous les membres bannis seront débannis, sans exception.', [
          { name: 'Limite', value: `${MAX_BANS} membres par commande` },
          { name: 'Valider', value: '`+unbanall confirmer`' },
        ]);
      }

      let bans;
      try {
        bans = await ctx.guild.bans.fetch();
      } catch (error) {
        return ctx.fail('Action impossible', `Discord a refusé la lecture.\n\`\`\`${String(error.message).slice(0, 300)}\`\`\``);
      }

      const entries = [...bans.values()].slice(0, MAX_BANS);
      if (!entries.length) return infoPanel(ctx, 'Aucun bannissement', 'Il n’y a rien à débannir.');

      let done = 0;
      bulk.unbanAll.running = true;
      bulk.unbanAll.cancelled = false;
      bulk.unbanAll.startedAt = Date.now();

      for (const ban of entries) {
        if (bulk.unbanAll.cancelled) break;
        const success = await ctx.guild.members
          .unban(ban.user.id, `Débannissement global par ${ctx.author.tag}`)
          .then(() => true)
          .catch(() => false);
        if (success) done += 1;
      }

      bulk.unbanAll.running = false;

      const stopped = bulk.unbanAll.cancelled;
      bulk.unbanAll.cancelled = false;

      return ctx.ok(stopped ? 'Débannissement global arrêté' : 'Débannissement global terminé', `${done} membre(s) débanni(s) sur ${entries.length}.`, [
        { name: 'Débannis', value: `${done}` },
        { name: 'Échecs', value: `${entries.length - done}` },
        { name: 'Modérateur', value: `<@${ctx.author.id}>` },
      ]);
    },
  },
  {
    name: 'mute',
    category: 'moderation',
    description: 'Exclure temporairement un membre',
    usage: '+mute <membre> [durée] [raison]',
    userPerms: ['ModerateMembers'],
    botPerms: ['ModerateMembers'],
    async execute(ctx) {
      return executeTimeout(ctx);
    },
  },
  {
    name: 'tempmute',
    category: 'moderation',
    description: 'Exclure un membre pour une durée précise',
    usage: '+tempmute <membre> <durée> [raison]',
    userPerms: ['ModerateMembers'],
    botPerms: ['ModerateMembers'],
    async execute(ctx) {
      return executeTimeout(ctx, { durationRequired: true });
    },
  },
  {
    name: 'unmute',
    category: 'moderation',
    description: 'Retirer l’exclusion temporaire d’un membre',
    usage: '+unmute <membre> [raison]',
    userPerms: ['ModerateMembers'],
    botPerms: ['ModerateMembers'],
    async execute(ctx) {
      const target = resolveTarget(ctx.message, ctx.args);
      if (!target.id) {
        return ctx.fail('Membre introuvable', 'Mentionne un membre valide ou fournis son identifiant.');
      }

      const member = await protectTarget(ctx, target);
      if (!member) return null;

      const reason = target.reason || 'Aucune raison fournie';

      try {
        await member.timeout(null, reason);
      } catch (error) {
        return ctx.fail('Retrait impossible', `Discord a refusé l’action.\n\`\`\`${String(error.message).slice(0, 300)}\`\`\``);
      }

      const entry = cases.createCase(ctx.guild, {
        type: 'untimeout',
        userId: member.id,
        userTag: member.user.tag,
        moderatorId: ctx.author.id,
        moderatorTag: ctx.author.tag,
        reason,
      });

      return ctx.ok('Exclusion retirée', `<@${member.id}> peut de nouveau écrire. Cas #${entry.id}.`, [
        { name: 'Membre', value: `<@${member.id}>` },
        { name: 'Raison', value: cut(reason, 300) },
        { name: 'Cas', value: `#${entry.id}` },
      ]);
    },
  },
  {
    name: 'mutelist',
    category: 'moderation',
    description: 'Liste des membres actuellement exclus',
    usage: '+mutelist [page]',
    userPerms: ['ModerateMembers'],
    async execute(ctx) {
      const now = Date.now();
      const entries = ctx.cfg.cases.entries
        .filter((entry) => entry.type === 'timeout' && entry.active)
        .filter((entry) => {
          const end = timeoutEnd(entry);
          return end ? end > now : true;
        })
        .sort((a, b) => b.id - a.id);

      if (!entries.length) {
        return infoPanel(ctx, 'Aucune exclusion active', 'Personne n’est exclu temporairement en ce moment.');
      }

      const page = paginate(entries, pageFrom(ctx.args[0]));

      return infoPanel(
        ctx,
        'Exclusions temporaires',
        page.items
          .map((entry) => {
            const end = timeoutEnd(entry);
            return [
              `**Cas #${entry.id}** <@${entry.userId}> ${comp.note('·')} ${cut(entry.reason, 100)}`,
              `-# ${end ? `Fin ${formatTimestamp(end, 'R')}` : 'Sans fin'} ${comp.note('·')} par <@${entry.moderatorId ?? ctx.client.user.id}>`,
            ].join('\n');
          })
          .join('\n\n'),
        [
          { name: 'Total', value: `${entries.length}` },
          { name: 'Page', value: `${page.page}/${page.totalPages}` },
          { name: 'Retirer', value: '`+unmute <membre>`' },
        ],
      );
    },
  },
  {
    name: 'unwarn',
    category: 'moderation',
    description: 'Retirer un avertissement par son numéro',
    usage: '+unwarn <cas>',
    userPerms: ['ManageMessages'],
    async execute(ctx) {
      const id = Number.parseInt(ctx.args[0], 10);
      if (!Number.isFinite(id)) {
        return ctx.fail('Numéro invalide', `Utilise \`${ctx.command.usage}\`.\nConsulte les numéros avec \`+warnings <membre>\`.`);
      }

      const entry = cases.findCase(ctx.guild.id, id);
      if (!entry || entry.type !== 'warn') {
        return ctx.fail('Avertissement introuvable', `Aucun avertissement avec le numéro ${id}.`);
      }

      ctx.cfg.cases.entries = ctx.cfg.cases.entries.filter((item) => item.id !== id);
      db.save();

      return ctx.ok('Avertissement retiré', `Le cas #${id} a été supprimé de l’historique.`, [
        { name: 'Cas', value: `#${id}` },
        { name: 'Membre', value: entry.userId ? `<@${entry.userId}>` : 'Inconnu' },
        { name: 'Raison', value: cut(entry.reason, 300) },
      ]);
    },
  },
  {
    name: 'sanctions',
    category: 'moderation',
    description: 'Historique complet des sanctions d’un membre',
    usage: '+sanctions <membre> [page]',
    userPerms: ['ManageMessages'],
    async execute(ctx) {
      if (!ctx.args.length) {
        return infoPanel(ctx, 'Sanctions d’un membre', `Affiche tous les cas enregistrés pour un membre.\n\`${ctx.command.usage}\``, [
          { name: 'Exemple', value: '`+sanctions @membre 2`' },
          { name: 'Détail', value: '`+case <numéro>`' },
        ]);
      }

      const target = resolveTarget(ctx.message, ctx.args);
      if (!target.id) {
        return ctx.fail('Membre introuvable', 'Mentionne un membre ou fournis son identifiant.');
      }

      const entries = ctx.cfg.cases.entries
        .filter((entry) => entry.userId === target.id)
        .sort((a, b) => b.id - a.id);

      if (!entries.length) {
        return infoPanel(ctx, 'Aucune sanction', `Aucun cas enregistré pour <@${target.id}>.`);
      }

      const counts = entries.reduce((accumulator, entry) => {
        accumulator[entry.type] = (accumulator[entry.type] ?? 0) + 1;
        return accumulator;
      }, {});

      const page = paginate(entries, pageFrom(ctx.args[target.consumed]));

      return infoPanel(ctx, `Sanctions de ${target.user?.tag ?? target.id}`, page.items.map(shortCase).join('\n\n'), [
        { name: 'Total', value: `${entries.length}` },
        { name: 'Page', value: `${page.page}/${page.totalPages}` },
        {
          name: 'Répartition',
          value: Object.entries(counts)
            .map(([type, count]) => `${cases.labelFor(type)} : ${count}`)
            .join(' · '),
        },
      ]);
    },
  },
];

module.exports = moderationExtra;
