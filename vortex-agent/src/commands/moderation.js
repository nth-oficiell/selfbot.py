'use strict';

const cases = require('../core/cases');
const { resolveTarget } = require('../core/helpers');
const { hierarchyProblem } = require('../core/guards');
const { parseDuration, formatDuration, formatTimestamp } = require('../core/duration');

const MAX_TIMEOUT = 28 * 24 * 60 * 60 * 1000;

async function protectTarget(ctx, target, { allowSelf = false } = {}) {
  if (!target.id) {
    await ctx.fail(
      'Membre introuvable',
      `Mentionne un membre valide ou fournis son identifiant.\n\`${ctx.command.usage}\``,
    );
    return false;
  }

  if (!allowSelf && target.id === ctx.author.id) {
    await ctx.fail('Action impossible', 'Tu ne peux pas t’appliquer cette action à toi-même.');
    return false;
  }

  if (target.member) {
    const problem = hierarchyProblem(ctx.author, target.member, ctx.guild);
    if (problem) {
      await ctx.fail('Hiérarchie insuffisante', problem);
      return false;
    }

    if (!target.member.manageable) {
      await ctx.fail('Hiérarchie insuffisante', 'Ce membre possède un rôle égal ou supérieur au mien.');
      return false;
    }
  }

  return true;
}

const moderation = [
  {
    name: 'ban',
    category: 'moderation',
    description: 'Bannir un membre du serveur',
    usage: '+ban <membre|id> [raison]',
    userPerms: ['BanMembers'],
    botPerms: ['BanMembers'],
    async execute(ctx) {
      const target = resolveTarget(ctx.message, ctx.args);
      if (!(await protectTarget(ctx, target))) return;

      const reason = target.reason || 'Aucune raison fournie';

      try {
        await ctx.guild.bans.create(target.id, { reason: `${ctx.author.tag} - ${reason}` });
      } catch (error) {
        return ctx.fail('Bannissement impossible', `Discord a refusé l’action.\n\`\`\`${error.message.slice(0, 300)}\`\`\``);
      }

      const entry = cases.createCase(ctx.guild, {
        type: 'ban',
        userId: target.id,
        userTag: target.user?.tag ?? target.member?.user?.tag ?? null,
        moderatorId: ctx.author.id,
        moderatorTag: ctx.author.tag,
        reason,
      });

      return ctx.ok('Membre banni', null, [
        { name: 'Membre', value: `<@${target.id}>${target.user?.tag ? ` (${target.user.tag})` : ''}` },
        { name: 'Modérateur', value: `<@${ctx.author.id}>` },
        { name: 'Raison', value: reason },
        { name: 'Sanction', value: `Cas #${entry.id}` },
      ]);
    },
  },
  {
    name: 'unban',
    category: 'moderation',
    description: 'Débannir un utilisateur',
    usage: '+unban <id> [raison]',
    userPerms: ['BanMembers'],
    botPerms: ['BanMembers'],
    async execute(ctx) {
      const target = resolveTarget(ctx.message, ctx.args);
      if (!target.id) {
        return ctx.fail('Utilisateur introuvable', 'Fournis l’identifiant de l’utilisateur banni.\n`+unban <id> [raison]`');
      }

      const ban = await ctx.guild.bans.fetch(target.id).catch(() => null);
      if (!ban) return ctx.fail('Aucun bannissement', 'Cet utilisateur n’est pas banni de ce serveur.');

      const reason = target.reason || 'Aucune raison fournie';
      try {
        await ctx.guild.bans.remove(target.id, `${ctx.author.tag} - ${reason}`);
      } catch (error) {
        return ctx.fail('Débannissement impossible', `Discord a refusé l’action.\n\`\`\`${error.message.slice(0, 300)}\`\`\``);
      }

      const entry = cases.createCase(ctx.guild, {
        type: 'unban',
        userId: target.id,
        userTag: ban.user.tag,
        moderatorId: ctx.author.id,
        moderatorTag: ctx.author.tag,
        reason,
      });

      return ctx.ok('Utilisateur débanni', null, [
        { name: 'Utilisateur', value: `<@${target.id}> (${ban.user.tag})` },
        { name: 'Modérateur', value: `<@${ctx.author.id}>` },
        { name: 'Raison', value: reason },
        { name: 'Sanction', value: `Cas #${entry.id}` },
      ]);
    },
  },
  {
    name: 'kick',
    category: 'moderation',
    description: 'Expulser un membre du serveur',
    usage: '+kick <membre> [raison]',
    userPerms: ['KickMembers'],
    botPerms: ['KickMembers'],
    async execute(ctx) {
      const target = resolveTarget(ctx.message, ctx.args);
      if (!target.member) return ctx.fail('Membre introuvable', 'Mentionne un membre présent sur le serveur.');
      if (!(await protectTarget(ctx, target))) return;

      const reason = target.reason || 'Aucune raison fournie';

      try {
        await target.member.kick(`${ctx.author.tag} - ${reason}`);
      } catch (error) {
        return ctx.fail('Expulsion impossible', `Discord a refusé l’action.\n\`\`\`${error.message.slice(0, 300)}\`\`\``);
      }

      const entry = cases.createCase(ctx.guild, {
        type: 'kick',
        userId: target.id,
        userTag: target.member.user.tag,
        moderatorId: ctx.author.id,
        moderatorTag: ctx.author.tag,
        reason,
      });

      return ctx.ok('Membre expulsé', null, [
        { name: 'Membre', value: `<@${target.id}> (${target.member.user.tag})` },
        { name: 'Modérateur', value: `<@${ctx.author.id}>` },
        { name: 'Raison', value: reason },
        { name: 'Sanction', value: `Cas #${entry.id}` },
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
      const target = resolveTarget(ctx.message, ctx.args);
      if (!target.member) return ctx.fail('Membre introuvable', 'Mentionne un membre présent sur le serveur.');
      if (!(await protectTarget(ctx, target))) return;

      const rawDuration = ctx.args[target.consumed];
      const duration = parseDuration(rawDuration);
      if (!duration) {
        return ctx.fail('Durée invalide', 'Utilise une durée comme `10m`, `2h`, `1j` ou `30s`.');
      }
      if (duration > MAX_TIMEOUT) {
        return ctx.fail('Durée trop longue', 'Discord limite les exclusions temporaires à 28 jours.');
      }

      const reason = ctx.args.slice(target.consumed + 1).join(' ').trim() || 'Aucune raison fournie';

      try {
        await target.member.timeout(duration, `${ctx.author.tag} - ${reason}`);
      } catch (error) {
        return ctx.fail('Exclusion impossible', `Discord a refusé l’action.\n\`\`\`${error.message.slice(0, 300)}\`\`\``);
      }

      const entry = cases.createCase(ctx.guild, {
        type: 'timeout',
        userId: target.id,
        userTag: target.member.user.tag,
        moderatorId: ctx.author.id,
        moderatorTag: ctx.author.tag,
        reason,
        duration,
      });

      return ctx.ok('Membre exclu temporairement', null, [
        { name: 'Membre', value: `<@${target.id}>` },
        { name: 'Durée', value: formatDuration(duration) },
        { name: 'Fin', value: formatTimestamp(Date.now() + duration, 'R') },
        { name: 'Raison', value: reason },
        { name: 'Sanction', value: `Cas #${entry.id}` },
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
      const target = resolveTarget(ctx.message, ctx.args);
      if (!target.member) return ctx.fail('Membre introuvable', 'Mentionne un membre présent sur le serveur.');

      if (!target.member.isCommunicationDisabled()) {
        return ctx.info('Aucune exclusion active', 'Ce membre n’est pas actuellement exclu temporairement.');
      }

      const reason = target.reason || 'Aucune raison fournie';
      try {
        await target.member.timeout(null, `${ctx.author.tag} - ${reason}`);
      } catch (error) {
        return ctx.fail('Retrait impossible', `Discord a refusé l’action.\n\`\`\`${error.message.slice(0, 300)}\`\`\``);
      }

      const entry = cases.createCase(ctx.guild, {
        type: 'untimeout',
        userId: target.id,
        userTag: target.member.user.tag,
        moderatorId: ctx.author.id,
        moderatorTag: ctx.author.tag,
        reason,
      });

      return ctx.ok('Exclusion retirée', null, [
        { name: 'Membre', value: `<@${target.id}>` },
        { name: 'Raison', value: reason },
        { name: 'Sanction', value: `Cas #${entry.id}` },
      ]);
    },
  },
  {
    name: 'warn',
    category: 'moderation',
    description: 'Avertir un membre',
    usage: '+warn <membre> [raison]',
    userPerms: ['ManageMessages'],
    async execute(ctx) {
      const target = resolveTarget(ctx.message, ctx.args);
      if (!target.id) return ctx.fail('Membre introuvable', 'Mentionne un membre valide ou fournis son identifiant.');
      if (!(await protectTarget(ctx, target))) return;

      const reason = target.reason || 'Aucune raison fournie';

      const entry = cases.createCase(ctx.guild, {
        type: 'warn',
        userId: target.id,
        userTag: target.user?.tag ?? target.member?.user?.tag ?? null,
        moderatorId: ctx.author.id,
        moderatorTag: ctx.author.tag,
        reason,
      });

      const total = ctx.cfg.cases.entries.filter((item) => item.type === 'warn' && item.userId === target.id).length;

      return ctx.warning('Avertissement enregistré', null, [
        { name: 'Membre', value: `<@${target.id}>` },
        { name: 'Modérateur', value: `<@${ctx.author.id}>` },
        { name: 'Raison', value: reason },
        { name: 'Avertissements', value: `${total} au total` },
        { name: 'Cas', value: `#${entry.id}` },
      ]);
    },
  },
  {
    name: 'warnings',
    category: 'moderation',
    description: 'Consulter les avertissements d’un membre',
    usage: '+warnings <membre>',
    userPerms: ['ManageMessages'],
    async execute(ctx) {
      const target = resolveTarget(ctx.message, ctx.args);
      if (!target.id) return ctx.fail('Membre introuvable', 'Mentionne un membre ou fournis son identifiant.');

      const warnings = cases.listCases(ctx.guild.id, { userId: target.id, type: 'warn', limit: 20 });

      if (!warnings.length) {
        return ctx.info('Aucun avertissement', `Aucun avertissement enregistré pour <@${target.id}>.`);
      }

      const body = warnings.map((entry) => cases.describeCase(entry)).join('\n\n');

      return ctx.info(`Avertissements de ${target.user?.tag ?? target.id}`, body, [
        { name: 'Total affiché', value: `${warnings.length}` },
      ]);
    },
  },
  {
    name: 'clear',
    category: 'moderation',
    description: 'Supprimer des messages du salon',
    usage: '+clear [nombre] [membre]',
    userPerms: ['ManageMessages'],
    botPerms: ['ManageMessages'],
    async execute(ctx) {
      const amount = Math.min(100, Math.max(1, Number.parseInt(ctx.args[0], 10) || 50));
      const target = ctx.message.mentions.members?.first?.() ?? null;

      const fetched = await ctx.channel.messages.fetch({ limit: amount }).catch(() => null);
      if (!fetched?.size) return ctx.fail('Aucun message', 'Je n’ai trouvé aucun message récent à supprimer.');

      const messages = target ? fetched.filter((message) => message.author.id === target.id) : fetched;
      if (!messages.size) return ctx.fail('Aucun message', 'Aucun message ne correspond à ce filtre.');

      const deleted = await ctx.channel.bulkDelete(messages, true).catch((error) => {
        return { error };
      });

      if (deleted?.error) {
        return ctx.fail('Suppression impossible', `Discord a refusé l’action.\n\`\`\`${deleted.error.message.slice(0, 300)}\`\`\``);
      }

      return ctx.ok('Messages supprimés', null, [
        { name: 'Salon', value: `<#${ctx.channel.id}>` },
        { name: 'Supprimés', value: `${deleted.size}` },
        { name: 'Filtre', value: target ? `<@${target.id}>` : 'Tous les membres' },
      ]);
    },
  },
  {
    name: 'lock',
    category: 'moderation',
    description: 'Verrouiller un salon',
    usage: '+lock',
    userPerms: ['ManageChannels'],
    botPerms: ['ManageChannels'],
    async execute(ctx) {
      const channel = ctx.channel.isTextBased?.() ? ctx.channel : ctx.channel;
      if (!channel.permissionOverwrites) return ctx.fail('Salon incompatible', 'Verrouillage disponible uniquement sur les salons textuels.');

      await channel.permissionOverwrites
        .edit(ctx.guild.roles.everyone.id, { SendMessages: false }, { reason: `Verrouillage par ${ctx.author.tag}` })
        .catch(() => null);

      return ctx.ok('Salon verrouillé', `Les membres ne peuvent plus écrire dans <#${channel.id}>.`, [
        { name: 'Modérateur', value: `<@${ctx.author.id}>` },
      ]);
    },
  },
  {
    name: 'unlock',
    category: 'moderation',
    description: 'Déverrouiller un salon',
    usage: '+unlock',
    userPerms: ['ManageChannels'],
    botPerms: ['ManageChannels'],
    async execute(ctx) {
      const channel = ctx.channel;
      if (!channel.permissionOverwrites) return ctx.fail('Salon incompatible', 'Déverrouillage disponible uniquement sur les salons textuels.');

      await channel.permissionOverwrites
        .edit(ctx.guild.roles.everyone.id, { SendMessages: null }, { reason: `Déverrouillage par ${ctx.author.tag}` })
        .catch(() => null);

      return ctx.ok('Salon déverrouillé', `Les membres peuvent de nouveau écrire dans <#${channel.id}>.`, [
        { name: 'Modérateur', value: `<@${ctx.author.id}>` },
      ]);
    },
  },
  {
    name: 'slowmode',
    category: 'moderation',
    description: 'Configurer le mode lent du salon',
    usage: '+slowmode <secondes|off>',
    userPerms: ['ManageChannels'],
    botPerms: ['ManageChannels'],
    async execute(ctx) {
      const input = (ctx.args[0] || '').toLowerCase();
      const seconds = ['off', '0', 'non', 'désactivé'].includes(input) ? 0 : Number.parseInt(input, 10);

      if (!Number.isFinite(seconds) || seconds < 0 || seconds > 21600) {
        return ctx.fail('Valeur invalide', 'Indique un nombre de secondes entre 0 et 21600, ou `off`.');
      }

      if (!ctx.channel.setRateLimitPerUser) {
        return ctx.fail('Salon incompatible', 'Le mode lent est disponible uniquement sur les salons textuels.');
      }

      await ctx.channel.setRateLimitPerUser(seconds, `Mode lent par ${ctx.author.tag}`).catch(() => null);

      return ctx.ok('Mode lent configuré', null, [
        { name: 'Salon', value: `<#${ctx.channel.id}>` },
        { name: 'Délai', value: seconds ? formatDuration(seconds * 1000) : 'Désactivé' },
      ]);
    },
  },
  {
    name: 'history',
    category: 'moderation',
    description: 'Consulter l’historique des sanctions',
    usage: '+history [membre]',
    userPerms: ['ManageMessages'],
    async execute(ctx) {
      const target = resolveTarget(ctx.message, ctx.args);
      const entries = cases.listCases(ctx.guild.id, { userId: target.id ?? undefined, limit: 15 });

      if (!entries.length) {
        return ctx.info('Historique vide', target.id ? `Aucune sanction pour <@${target.id}>.` : 'Aucune sanction enregistrée.');
      }

      const body = entries
        .map((entry) => {
          const author = entry.moderatorId ? `<@${entry.moderatorId}>` : 'Automatique';
          return `**#${entry.id}** ${cases.labelFor(entry.type)} - <@${entry.userId ?? '0'}> - ${formatTimestamp(entry.createdAt)}\nPar ${author} - ${entry.reason.slice(0, 120)}`;
        })
        .join('\n\n');

      return ctx.info('Historique des sanctions', body, [
        { name: 'Filtre', value: target.id ? `<@${target.id}>` : 'Serveur entier' },
        { name: 'Total', value: `${entries.length}` },
      ]);
    },
  },
  {
    name: 'case',
    category: 'moderation',
    description: 'Consulter une sanction par son numéro',
    usage: '+case <numéro>',
    userPerms: ['ManageMessages'],
    async execute(ctx) {
      const id = Number.parseInt(ctx.args[0], 10);
      if (!Number.isFinite(id)) return ctx.fail('Numéro invalide', 'Indique un numéro de sanction valide.\n`+case <numéro>`');

      const entry = cases.findCase(ctx.guild.id, id);
      if (!entry) return ctx.fail('Sanction introuvable', `Aucune sanction portant le numéro ${id}.`);

      return ctx.info(`Sanction #${entry.id}`, cases.describeCase(entry), [
        { name: 'Type', value: cases.labelFor(entry.type) },
        { name: 'Active', value: entry.active ? 'Oui' : 'Non' },
      ]);
    },
  },
  {
    name: 'purge',
    category: 'moderation',
    description: 'Nettoyer un salon avec un filtre',
    usage: '+purge <nombre> [humains|bots|liens|fichiers]',
    userPerms: ['ManageMessages'],
    botPerms: ['ManageMessages'],
    async execute(ctx) {
      const amount = Math.min(100, Math.max(1, Number.parseInt(ctx.args[0], 10) || 0));
      if (!amount) return ctx.fail('Nombre invalide', 'Indique un nombre de messages entre 1 et 100.');

      const filter = (ctx.args[1] || 'tous').toLowerCase();
      const filters = {
        tous: () => true,
        humains: (message) => !message.author.bot,
        bots: (message) => message.author.bot,
        liens: (message) => /https?:\/\/|www\./i.test(message.content),
        fichiers: (message) => message.attachments.size > 0 || message.embeds.length > 0,
      };

      if (!filters[filter]) {
        return ctx.fail('Filtre inconnu', 'Filtres disponibles : `tous`, `humains`, `bots`, `liens`, `fichiers`.');
      }

      const fetched = await ctx.channel.messages.fetch({ limit: amount }).catch(() => null);
      if (!fetched?.size) return ctx.fail('Aucun message', 'Aucun message récent à supprimer.');

      const messages = fetched.filter(filters[filter]);
      if (!messages.size) return ctx.fail('Aucun message', 'Aucun message ne correspond à ce filtre.');

      const deleted = await ctx.channel.bulkDelete(messages, true).catch((error) => ({ error }));
      if (deleted?.error) {
        return ctx.fail('Suppression impossible', `Discord a refusé l’action.\n\`\`\`${deleted.error.message.slice(0, 300)}\`\`\``);
      }

      return ctx.ok('Salon nettoyé', null, [
        { name: 'Salon', value: `<#${ctx.channel.id}>` },
        { name: 'Filtre', value: filter },
        { name: 'Supprimés', value: `${deleted.size}` },
      ]);
    },
  },
];

module.exports = moderation;