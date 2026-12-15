'use strict';

const { ChannelType } = require('discord.js');
const comp = require('../core/components');
const db = require('../core/database');
const cases = require('../core/cases');
const { COLORS } = require('../core/constants');
const { resolveTarget, resolveChannel, cut, stripId } = require('../core/helpers');
const { hierarchyProblem } = require('../core/guards');
const { parseDuration, formatDuration, formatTimestamp } = require('../core/duration');

const MAX_TIMEOUT = 28 * 24 * 60 * 60 * 1000;
const MAX_CLEAR = 100;
const PAGE_SIZE = 5;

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
    const problem = hierarchyProblem(ctx.member ?? ctx.author, target.member, ctx.guild);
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

// Panneau d'information uniforme : même en-tête pour tous les messages.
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

function parseOptions(text) {
  const tokens = String(text || '').split(/\s+/).filter(Boolean);
  const words = [];
  let deleteDays = 0;
  let silent = false;

  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index].toLowerCase();

    if (['--supprimer', '-s'].includes(token)) {
      const value = Number.parseInt(tokens[index + 1], 10);
      if (Number.isFinite(value) && value >= 0 && value <= 7) {
        deleteDays = value;
        index += 1;
        continue;
      }
    }

    if (['--silencieux', '--sans-dm', '-q'].includes(token)) {
      silent = true;
      continue;
    }

    words.push(tokens[index]);
  }

  return { reason: words.join(' ').trim(), deleteDays, silent };
}

async function notifyUser(ctx, userId, { title, body, fields = [] }) {
  const user = await ctx.client.users.fetch(userId).catch(() => null);
  if (!user) return false;

  const container = comp.panel({
    eyebrow: 'Sanction',
    title,
    body,
    fields,
    footer: ctx.guild.name,
    color: COLORS.primary,
    humor: false,
  });

  const sent = await user.send(comp.payload(container)).catch(() => null);
  return Boolean(sent);
}

function shortCase(entry) {
  return [
    `**Cas #${entry.id}** ${cases.labelFor(entry.type)} ${comp.note(formatTimestamp(entry.createdAt, 'R'))}`,
    `-# ${entry.userId ? `<@${entry.userId}>` : 'Inconnu'} ${comp.note('·')} ${cut(entry.reason, 100)}`,
  ].join('\n');
}

function caseFields(entry) {
  const fields = [
    { name: 'Membre', value: entry.userId ? `<@${entry.userId}> (${entry.userTag ?? entry.userId})` : 'Inconnu' },
    { name: 'Type', value: cases.labelFor(entry.type) },
    { name: 'Modérateur', value: entry.moderatorId ? `<@${entry.moderatorId}>` : 'Automatique' },
    { name: 'Date', value: formatTimestamp(entry.createdAt) },
    { name: 'Raison', value: cut(entry.reason, 300) },
    { name: 'Statut', value: entry.active ? 'Active' : 'Clôturée' },
  ];

  if (entry.duration) fields.splice(5, 0, { name: 'Durée', value: formatDuration(entry.duration) });
  return fields;
}

function warnEntries(ctx, userId) {
  return ctx.cfg.cases.entries
    .filter((entry) => entry.type === 'warn' && entry.userId === userId)
    .sort((a, b) => b.id - a.id);
}

async function setChannelLock(ctx, channel, locked, reason) {
  if (!channel || typeof channel.permissionOverwrites?.edit !== 'function') {
    return { ok: false, channel, error: 'Salon incompatible' };
  }

  try {
    await channel.permissionOverwrites.edit(
      ctx.guild.roles.everyone.id,
      { SendMessages: locked ? false : null },
      { reason },
    );
    return { ok: true, channel };
  } catch (error) {
    return { ok: false, channel, error: error.message };
  }
}

const moderation = [
  {
    name: 'ban',
    category: 'moderation',
    description: 'Bannir un membre du serveur',
    usage: '+ban <membre|id> [--supprimer 0-7] [--silencieux] [raison]',
    userPerms: ['BanMembers'],
    botPerms: ['BanMembers'],
    async execute(ctx) {
      if (!ctx.args.length) {
        return infoPanel(ctx, 'Bannissement', `Bannis un membre et enregistre un cas.\n\`${ctx.command.usage}\``, [
          { name: 'Options', value: '`--supprimer 0-7` : jours de messages à effacer\n`--silencieux` : aucune notification privée' },
          { name: 'Exemple', value: '`+ban @membre --supprimer 1 Publicité répétée`' },
        ]);
      }

      const target = resolveTarget(ctx.message, ctx.args);
      if (!target.id) {
        return ctx.fail('Membre introuvable', `Mentionne un membre ou fournis son identifiant.\n\`${ctx.command.usage}\``);
      }
      if (!(await protectTarget(ctx, target))) return;

      const options = parseOptions(target.reason);
      const reason = options.reason || 'Aucune raison fournie';
      const notified = options.silent
        ? false
        : await notifyUser(ctx, target.id, {
          title: `Bannissement - ${ctx.guild.name}`,
          body: 'Un modérateur t’a banni de ce serveur.',
          fields: [{ name: 'Raison', value: cut(reason, 300) }],
        });

      try {
        await ctx.guild.bans.create(target.id, {
          deleteMessageSeconds: options.deleteDays * 86400,
          reason: `${ctx.author.tag} - ${reason}`,
        });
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

      return ctx.ok('Membre banni', `${target.user?.tag ?? `<@${target.id}>`} ne peut plus rejoindre le serveur. Cas #${entry.id}.`, [
        { name: 'Membre', value: `<@${target.id}>${target.user?.tag ? ` (${target.user.tag})` : ''}` },
        { name: 'Modérateur', value: `<@${ctx.author.id}>` },
        { name: 'Raison', value: cut(reason, 300) },
        { name: 'Messages effacés', value: options.deleteDays ? `${options.deleteDays} jour(s)` : 'Aucun' },
        { name: 'Notification privée', value: notified ? 'Envoyée' : 'Non envoyée' },
        { name: 'Sanction', value: `Cas #${entry.id}` },
      ]);
    },
  },
  {
    name: 'unban',
    category: 'moderation',
    description: 'Débannir un utilisateur',
    usage: '+unban [id|tag] [raison]',
    userPerms: ['BanMembers'],
    botPerms: ['BanMembers'],
    async execute(ctx) {
      if (!ctx.args.length) {
        const bans = await ctx.guild.bans.fetch().catch(() => null);
        if (!bans) {
          return ctx.fail('Liste indisponible', 'Je n’ai pas pu récupérer les bannissements. Vérifie ma permission Bannir des membres.');
        }
        if (!bans.size) {
          return infoPanel(ctx, 'Aucun bannissement', 'Personne n’est actuellement banni de ce serveur.');
        }

        const list = [...bans.values()]
          .slice(0, 20)
          .map((ban) => `**${ban.user.tag}** - \`${ban.user.id}\`\n${cut(ban.reason ?? 'Aucune raison fournie', 120)}`)
          .join('\n\n');

        return infoPanel(ctx, 'Bannis du serveur', list, [
          { name: 'Total', value: `${bans.size}` },
          { name: 'Affichés', value: `${Math.min(20, bans.size)}` },
          { name: 'Débannir', value: '`+unban <id|tag> [raison]`' },
        ]);
      }

      const query = ctx.args[0].replace(/^@/, '').toLowerCase();
      const target = resolveTarget(ctx.message, ctx.args);
      let ban = target.id ? await ctx.guild.bans.fetch(target.id).catch(() => null) : null;

      if (!ban) {
        const bans = await ctx.guild.bans.fetch().catch(() => null);
        ban = bans
          ? [...bans.values()].find((entry) => (
            entry.user.tag.toLowerCase() === query
            || entry.user.username.toLowerCase() === query
            || entry.user.id === query
          )) ?? null
          : null;
      }

      if (!ban) {
        return ctx.fail('Aucun bannissement', `Aucun utilisateur banni ne correspond à \`${ctx.args[0]}\`.\nUtilise \`+unban\` seul pour lister les bannis.`);
      }

      const userId = ban.user.id;
      const reason = ctx.args.slice(1).join(' ').trim() || 'Aucune raison fournie';

      try {
        await ctx.guild.bans.remove(userId, `${ctx.author.tag} - ${reason}`);
      } catch (error) {
        return ctx.fail('Débannissement impossible', `Discord a refusé l’action.\n\`\`\`${error.message.slice(0, 300)}\`\`\``);
      }

      const entry = cases.createCase(ctx.guild, {
        type: 'unban',
        userId,
        userTag: ban.user.tag,
        moderatorId: ctx.author.id,
        moderatorTag: ctx.author.tag,
        reason,
      });

      return ctx.ok('Utilisateur débanni', `${ban.user.tag} peut de nouveau rejoindre le serveur. Cas #${entry.id}.`, [
        { name: 'Utilisateur', value: `<@${userId}> (${ban.user.tag})` },
        { name: 'Modérateur', value: `<@${ctx.author.id}>` },
        { name: 'Raison', value: cut(reason, 300) },
        { name: 'Sanction', value: `Cas #${entry.id}` },
      ]);
    },
  },
  {
    name: 'kick',
    category: 'moderation',
    description: 'Expulser un membre du serveur',
    usage: '+kick <membre> [--silencieux] [raison]',
    userPerms: ['KickMembers'],
    botPerms: ['KickMembers'],
    async execute(ctx) {
      if (!ctx.args.length) {
        return infoPanel(ctx, 'Expulsion', `Expulse un membre et enregistre un cas.\n\`${ctx.command.usage}\``, [
          { name: 'Option', value: '`--silencieux` : aucune notification privée' },
          { name: 'Exemple', value: '`+kick @membre Comportement irrespectueux`' },
        ]);
      }

      const target = resolveTarget(ctx.message, ctx.args);
      if (!target.member) return ctx.fail('Membre introuvable', 'Mentionne un membre présent sur le serveur.');
      if (!(await protectTarget(ctx, target))) return;

      const options = parseOptions(target.reason);
      const reason = options.reason || 'Aucune raison fournie';
      const notified = options.silent
        ? false
        : await notifyUser(ctx, target.id, {
          title: `Expulsion - ${ctx.guild.name}`,
          body: 'Un modérateur t’a expulsé de ce serveur.',
          fields: [{ name: 'Raison', value: cut(reason, 300) }],
        });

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

      return ctx.ok('Membre expulsé', `${target.member.user.tag} a été retiré du serveur. Cas #${entry.id}.`, [
        { name: 'Membre', value: `<@${target.id}> (${target.member.user.tag})` },
        { name: 'Modérateur', value: `<@${ctx.author.id}>` },
        { name: 'Raison', value: cut(reason, 300) },
        { name: 'Notification privée', value: notified ? 'Envoyée' : 'Non envoyée' },
        { name: 'Sanction', value: `Cas #${entry.id}` },
      ]);
    },
  },
  {
    name: 'timeout',
    category: 'moderation',
    description: 'Exclure temporairement un membre',
    usage: '+timeout <membre> <durée> [raison] | +timeout list',
    userPerms: ['ModerateMembers'],
    botPerms: ['ModerateMembers'],
    async execute(ctx) {
      const sub = (ctx.args[0] || '').toLowerCase();

      if (!ctx.args.length) {
        return infoPanel(ctx, 'Exclusion temporaire', `\`${ctx.command.usage}\``, [
          { name: 'Durées', value: '`10m`, `1h30m`, `2j` - maximum 28 jours' },
          { name: 'Lister', value: '`+timeout list` affiche les membres actuellement exclus' },
          { name: 'Exemple', value: '`+timeout @membre 1h Flood`' },
        ]);
      }

      if (sub === 'list') {
        const members = [...ctx.guild.members.cache.values()]
          .filter((member) => typeof member.isCommunicationDisabled === 'function' && member.isCommunicationDisabled())
          .sort((a, b) => (b.communicationDisabledUntilTimestamp ?? 0) - (a.communicationDisabledUntilTimestamp ?? 0));

        if (!members.length) {
          return infoPanel(ctx, 'Aucune exclusion active', 'Aucun membre n’est actuellement exclu temporairement.');
        }

        const list = members
          .slice(0, 20)
          .map((member) => `<@${member.id}> - fin ${formatTimestamp(member.communicationDisabledUntilTimestamp, 'R')}`)
          .join('\n');

        return infoPanel(ctx, 'Membres exclus temporairement', list, [
          { name: 'Total', value: `${members.length}` },
          { name: 'Affichés', value: `${Math.min(20, members.length)}` },
        ]);
      }

      const target = resolveTarget(ctx.message, ctx.args);
      if (!target.member) return ctx.fail('Membre introuvable', 'Mentionne un membre présent sur le serveur.');
      if (!(await protectTarget(ctx, target))) return;

      if (target.member.isCommunicationDisabled()) {
        return ctx.warn('Membre déjà exclu', `L’exclusion actuelle se termine ${formatTimestamp(target.member.communicationDisabledUntilTimestamp, 'R')}.\nRetire-la avec \`+untimeout\` avant de la remplacer.`);
      }

      const rawDuration = ctx.args[target.consumed];
      const duration = parseDuration(rawDuration);
      if (!duration) {
        return ctx.fail('Durée invalide', 'Utilise une durée comme `10m`, `2h`, `1j` ou `30s`.\nExemple : `+timeout @membre 1h30m Flood`');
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

      return ctx.ok('Membre exclu temporairement', `${target.member.user.tag} ne peut plus écrire pendant ${formatDuration(duration)}. Cas #${entry.id}.`, [
        { name: 'Membre', value: `<@${target.id}>` },
        { name: 'Durée', value: formatDuration(duration) },
        { name: 'Fin', value: formatTimestamp(Date.now() + duration, 'R') },
        { name: 'Raison', value: cut(reason, 300) },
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
      if (!ctx.args.length) {
        return infoPanel(ctx, 'Retrait d’exclusion', `Retire l’exclusion temporaire d’un membre.\n\`${ctx.command.usage}\``);
      }

      const target = resolveTarget(ctx.message, ctx.args);
      if (!target.member) return ctx.fail('Membre introuvable', 'Mentionne un membre présent sur le serveur.');

      if (!target.member.isCommunicationDisabled()) {
        return infoPanel(ctx, 'Aucune exclusion active', 'Ce membre n’est pas actuellement exclu temporairement.');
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

      return ctx.ok('Exclusion retirée', `<@${target.id}> peut de nouveau écrire. Cas #${entry.id}.`, [
        { name: 'Membre', value: `<@${target.id}>` },
        { name: 'Raison', value: cut(reason, 300) },
        { name: 'Sanction', value: `Cas #${entry.id}` },
      ]);
    },
  },
  {
    name: 'warn',
    category: 'moderation',
    description: 'Avertir un membre',
    usage: '+warn <membre> [raison] | +warn list|remove|clear ...',
    userPerms: ['ManageMessages'],
    async execute(ctx) {
      const sub = (ctx.args[0] || '').toLowerCase();
      const total = ctx.cfg.cases.entries.filter((entry) => entry.type === 'warn').length;

      if (!ctx.args.length) {
        return infoPanel(ctx, 'Avertissements', `\`${ctx.prefix}warn <membre> [raison]\``, [
          { name: 'Sous-commandes', value: '`list <membre> [page]`, `remove <cas>`, `clear <membre>`' },
          { name: 'Total serveur', value: `${total}` },
          { name: 'Exemple', value: '`+warn @membre Langage irrespectueux`' },
        ]);
      }

      if (sub === 'list') {
        const target = resolveTarget(ctx.message, ctx.args.slice(1));
        if (!target.id) return ctx.fail('Membre introuvable', 'Mentionne un membre ou fournis son identifiant.');

        const entries = warnEntries(ctx, target.id);
        if (!entries.length) {
          return infoPanel(ctx, 'Aucun avertissement', `Aucun avertissement enregistré pour <@${target.id}>.`);
        }

        const page = paginate(entries, pageFrom(ctx.args[1 + target.consumed]));
        return ctx.warn(`Avertissements de ${target.user?.tag ?? target.id}`, page.items.map(shortCase).join('\n\n'), [
          { name: 'Total', value: `${entries.length}` },
          { name: 'Page', value: `${page.page}/${page.totalPages}` },
        ]);
      }

      if (sub === 'remove') {
        const id = Number.parseInt(ctx.args[1], 10);
        if (!Number.isFinite(id)) return ctx.fail('Numéro invalide', 'Utilise `+warn remove <cas>`.');

        const entry = cases.findCase(ctx.guild.id, id);
        if (!entry || entry.type !== 'warn') {
          return ctx.fail('Avertissement introuvable', `Aucun avertissement avec le numéro ${id}.\nConsulte la liste avec \`+warnings <membre>\`.`);
        }

        ctx.cfg.cases.entries = ctx.cfg.cases.entries.filter((item) => item.id !== id);
        db.save();

        return ctx.ok('Avertissement retiré', `Le cas #${id} a été supprimé de l’historique.`, [
          { name: 'Cas', value: `#${id}` },
          { name: 'Membre', value: entry.userId ? `<@${entry.userId}>` : 'Inconnu' },
          { name: 'Restants', value: `${warnEntries(ctx, entry.userId ?? '').length}` },
        ]);
      }

      if (sub === 'clear') {
        const target = resolveTarget(ctx.message, ctx.args.slice(1));
        if (!target.id) return ctx.fail('Membre introuvable', 'Mentionne un membre ou fournis son identifiant.');

        const entries = warnEntries(ctx, target.id);
        if (!entries.length)         return infoPanel(ctx, 'Aucun avertissement', `Rien à effacer pour <@${target.id}>.`);

        ctx.cfg.cases.entries = ctx.cfg.cases.entries.filter((entry) => !(entry.type === 'warn' && entry.userId === target.id));
        db.save();

        return ctx.ok('Avertissements effacés', `${entries.length} avertissement(s) retiré(s) pour <@${target.id}>.`, [
          { name: 'Membre', value: `<@${target.id}>` },
          { name: 'Effacés', value: `${entries.length}` },
        ]);
      }

      const args = sub === 'add' ? ctx.args.slice(1) : ctx.args;
      const target = resolveTarget(ctx.message, args);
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

      const entries = warnEntries(ctx, target.id);

      return ctx.warn('Avertissement enregistré', `<@${target.id}> totalise maintenant ${entries.length} avertissement(s).`, [
        { name: 'Membre', value: `<@${target.id}>` },
        { name: 'Modérateur', value: `<@${ctx.author.id}>` },
        { name: 'Raison', value: cut(reason, 300) },
        { name: 'Avertissements', value: `${entries.length} au total` },
        { name: 'Cas', value: `#${entry.id}` },
      ]);
    },
  },
  {
    name: 'warnings',
    category: 'moderation',
    description: 'Consulter les avertissements d’un membre',
    usage: '+warnings <membre> [page]',
    userPerms: ['ManageMessages'],
    async execute(ctx) {
      if (!ctx.args.length) {
        return infoPanel(ctx, 'Avertissements d’un membre', `Consulte les avertissements avec pagination.\n\`${ctx.command.usage}\``, [
          { name: 'Exemple', value: '`+warnings @membre 2`' },
          { name: 'Retirer', value: '`+warn remove <cas>`' },
        ]);
      }

      const target = resolveTarget(ctx.message, ctx.args);
      if (!target.id) return ctx.fail('Membre introuvable', 'Mentionne un membre ou fournis son identifiant.');

      const entries = warnEntries(ctx, target.id);
      if (!entries.length) {
        return infoPanel(ctx, 'Aucun avertissement', `Aucun avertissement enregistré pour <@${target.id}>.`);
      }

      const page = paginate(entries, pageFrom(ctx.args[target.consumed]));

      return ctx.warn(`Avertissements de ${target.user?.tag ?? target.id}`, page.items.map(shortCase).join('\n\n'), [
        { name: 'Total', value: `${entries.length}` },
        { name: 'Page', value: `${page.page}/${page.totalPages}` },
        { name: 'Retirer', value: '`+warn remove <cas>`' },
      ]);
    },
  },
  {
    name: 'clear',
    category: 'moderation',
    description: 'Supprimer des messages du salon',
    usage: '+clear [nombre] [membre|bots|humains|liens|fichiers|embeds] [--simuler]',
    userPerms: ['ManageMessages'],
    botPerms: ['ManageMessages'],
    async execute(ctx) {
      if (!ctx.args.length) {
        return infoPanel(ctx, 'Nettoyage', `Supprime jusqu’à ${MAX_CLEAR} messages récents.\n\`${ctx.command.usage}\``, [
          { name: 'Filtres', value: '`membre`, `bots`, `humains`, `liens`, `fichiers`, `embeds`' },
          { name: 'Simulation', value: '`--simuler` compte les messages sans les supprimer' },
        ]);
      }

      const dryRun = ctx.args.some((token) => ['--simuler', 'simuler'].includes(token.toLowerCase()));
      const tokens = ctx.args.filter((token) => !token.toLowerCase().startsWith('--'));
      const mentionId = ctx.message.mentions.members?.first?.()?.id ?? null;
      const amount = Math.min(MAX_CLEAR, Math.max(1, Number.parseInt(tokens[0], 10) || 50));
      const filterKey = mentionId ? 'membre' : (tokens[1] || 'tous').toLowerCase();

      const filters = {
        tous: () => true,
        membre: (message) => message.author.id === mentionId,
        humains: (message) => !message.author.bot,
        bots: (message) => message.author.bot,
        liens: (message) => /https?:\/\/|www\./i.test(message.content),
        fichiers: (message) => message.attachments.size > 0,
        embeds: (message) => message.embeds.length > 0,
      };

      if (!filters[filterKey]) {
        return ctx.fail('Filtre inconnu', 'Filtres disponibles : `tous`, `membre`, `humains`, `bots`, `liens`, `fichiers`, `embeds`.');
      }

      const fetched = await ctx.channel.messages.fetch({ limit: amount }).catch(() => null);
      if (!fetched?.size) return ctx.fail('Aucun message', 'Je n’ai trouvé aucun message récent à supprimer.');

      const messages = fetched.filter(filters[filterKey]);
      if (!messages.size) return ctx.fail('Aucun message', 'Aucun message ne correspond à ce filtre.');

      if (dryRun) {
        return infoPanel(ctx, 'Simulation de nettoyage', `Aucun message n’a été supprimé.`, [
          { name: 'Salon', value: `<#${ctx.channel.id}>` },
          { name: 'Filtre', value: filterKey },
          { name: 'Correspondants', value: `${messages.size} sur ${fetched.size} analysés` },
          { name: 'Réel', value: `\`+clear ${amount} ${filterKey}\`` },
        ]);
      }

      const deleted = await ctx.channel.bulkDelete(messages, true).catch((error) => ({ error }));

      if (deleted?.error) {
        return ctx.fail('Suppression impossible', `Discord a refusé l’action.\n\`\`\`${deleted.error.message.slice(0, 300)}\`\`\``);
      }

      return ctx.ok('Messages supprimés', `${deleted.size} message(s) retiré(s) de <#${ctx.channel.id}>.`, [
        { name: 'Salon', value: `<#${ctx.channel.id}>` },
        { name: 'Supprimés', value: `${deleted.size}` },
        { name: 'Filtre', value: filterKey === 'membre' ? `<@${mentionId}>` : filterKey },
        { name: 'Analysés', value: `${fetched.size}` },
      ]);
    },
  },
  {
    name: 'lock',
    category: 'moderation',
    description: 'Verrouiller un salon',
    usage: '+lock [#salon|all] [raison]',
    userPerms: ['ManageChannels'],
    botPerms: ['ManageChannels'],
    async execute(ctx) {
      const token = (ctx.args[0] || '').toLowerCase();
      const all = ['all', 'tous', '*'].includes(token);
      const reason = ctx.args.slice(all ? 1 : 0).join(' ').trim() || `Verrouillage par ${ctx.author.tag}`;

      const targets = all
        ? [...ctx.guild.channels.cache.values()].filter((channel) => (
          channel.type === ChannelType.GuildText
          && (ctx.channel.parentId ? channel.parentId === ctx.channel.parentId : true)
        ))
        : [resolveChannel(ctx.message, ctx.args[0]) ?? ctx.channel];

      if (!targets.length) return ctx.fail('Salon introuvable', 'Mentionne un salon textuel ou utilise `all`.');

      const results = [];
      for (const channel of targets) {
        results.push(await setChannelLock(ctx, channel, true, reason));
      }

      const succeeded = results.filter((result) => result.ok);
      const failed = results.filter((result) => !result.ok);

      if (!succeeded.length) {
        const details = failed.slice(0, 3).map((result) => `${result.channel?.name ?? 'salon'} : ${cut(result.error, 80)}`).join('\n');
        return ctx.fail('Verrouillage impossible', `Aucun salon n’a pu être verrouillé.\n${details}`);
      }

      return ctx.ok(
        all ? 'Salons verrouillés' : 'Salon verrouillé',
        all ? `${succeeded.length} salon(s) verrouillé(s) dans cette catégorie.` : `Les membres ne peuvent plus écrire dans <#${succeeded[0].channel.id}>.`,
        [
          { name: 'Salons', value: all ? `${succeeded.length}/${targets.length}` : `<#${succeeded[0].channel.id}>` },
          { name: 'Raison', value: cut(reason, 200) },
          { name: 'Modérateur', value: `<@${ctx.author.id}>` },
          ...(failed.length ? [{ name: 'Échecs', value: `${failed.length}` }] : []),
        ],
      );
    },
  },
  {
    name: 'unlock',
    category: 'moderation',
    description: 'Déverrouiller un salon',
    usage: '+unlock [#salon|all] [raison]',
    userPerms: ['ManageChannels'],
    botPerms: ['ManageChannels'],
    async execute(ctx) {
      const token = (ctx.args[0] || '').toLowerCase();
      const all = ['all', 'tous', '*'].includes(token);
      const reason = ctx.args.slice(all ? 1 : 0).join(' ').trim() || `Déverrouillage par ${ctx.author.tag}`;

      const targets = all
        ? [...ctx.guild.channels.cache.values()].filter((channel) => (
          channel.type === ChannelType.GuildText
          && (ctx.channel.parentId ? channel.parentId === ctx.channel.parentId : true)
        ))
        : [resolveChannel(ctx.message, ctx.args[0]) ?? ctx.channel];

      if (!targets.length) return ctx.fail('Salon introuvable', 'Mentionne un salon textuel ou utilise `all`.');

      const results = [];
      for (const channel of targets) {
        results.push(await setChannelLock(ctx, channel, false, reason));
      }

      const succeeded = results.filter((result) => result.ok);
      const failed = results.filter((result) => !result.ok);

      if (!succeeded.length) {
        const details = failed.slice(0, 3).map((result) => `${result.channel?.name ?? 'salon'} : ${cut(result.error, 80)}`).join('\n');
        return ctx.fail('Déverrouillage impossible', `Aucun salon n’a pu être déverrouillé.\n${details}`);
      }

      return ctx.ok(
        all ? 'Salons déverrouillés' : 'Salon déverrouillé',
        all ? `${succeeded.length} salon(s) déverrouillé(s) dans cette catégorie.` : `Les membres peuvent de nouveau écrire dans <#${succeeded[0].channel.id}>.`,
        [
          { name: 'Salons', value: all ? `${succeeded.length}/${targets.length}` : `<#${succeeded[0].channel.id}>` },
          { name: 'Raison', value: cut(reason, 200) },
          { name: 'Modérateur', value: `<@${ctx.author.id}>` },
          ...(failed.length ? [{ name: 'Échecs', value: `${failed.length}` }] : []),
        ],
      );
    },
  },
  {
    name: 'slowmode',
    category: 'moderation',
    description: 'Configurer le mode lent du salon',
    usage: '+slowmode <durée|secondes|off> [#salon]',
    userPerms: ['ManageChannels'],
    botPerms: ['ManageChannels'],
    async execute(ctx) {
      if (!ctx.args.length) {
        const current = ctx.channel.rateLimitPerUser ?? 0;
        return infoPanel(ctx, 'Mode lent', `\`${ctx.command.usage}\``, [
          { name: 'Salon', value: `<#${ctx.channel.id}>` },
          { name: 'Délai actuel', value: current ? formatDuration(current * 1000) : 'Désactivé' },
          { name: 'Exemples', value: '`+slowmode 10s`, `+slowmode 2m #salon`, `+slowmode off`' },
        ]);
      }

      const input = (ctx.args[0] || '').toLowerCase();
      const off = ['off', '0', 'non', 'désactivé', 'desactive', 'disable'].includes(input);
      let seconds = 0;

      if (!off) {
        const parsed = parseDuration(ctx.args[0]);
        seconds = parsed ? Math.round(parsed / 1000) : Number.parseInt(ctx.args[0], 10);

        if (!Number.isFinite(seconds) || seconds <= 0 || seconds > 21600) {
          return ctx.fail('Valeur invalide', 'Indique une durée entre `5s` et `6h` (`10s`, `1m`, `2h`), un nombre de secondes, ou `off`.');
        }
      }

      const channel = resolveChannel(ctx.message, ctx.args[1]) ?? ctx.channel;
      if (typeof channel.setRateLimitPerUser !== 'function') {
        return ctx.fail('Salon incompatible', 'Le mode lent est disponible uniquement sur les salons textuels.');
      }

      try {
        await channel.setRateLimitPerUser(seconds, `Mode lent par ${ctx.author.tag}`);
      } catch (error) {
        return ctx.fail('Configuration impossible', `Discord a refusé l’action.\n\`\`\`${error.message.slice(0, 300)}\`\`\``);
      }

      return ctx.ok('Mode lent configuré', seconds ? `Un délai de ${formatDuration(seconds * 1000)} s’applique dans <#${channel.id}>.` : `Le mode lent est désactivé dans <#${channel.id}>.`, [
        { name: 'Salon', value: `<#${channel.id}>` },
        { name: 'Délai', value: seconds ? formatDuration(seconds * 1000) : 'Désactivé' },
        { name: 'Modérateur', value: `<@${ctx.author.id}>` },
      ]);
    },
  },
  {
    name: 'history',
    category: 'moderation',
    description: 'Consulter l’historique des sanctions',
    usage: '+history [membre] [--type <type>] [--periode <durée>] [page]',
    userPerms: ['ManageMessages'],
    async execute(ctx) {
      let userId = null;
      let pageNumber = 1;
      let type = null;
      let since = null;

      for (let index = 0; index < ctx.args.length; index += 1) {
        const token = ctx.args[index];
        const lower = token.toLowerCase();

        if (lower === '--type' || lower === '-t') {
          type = (ctx.args[index + 1] || '').toLowerCase() || null;
          index += 1;
          continue;
        }

        if (lower === '--periode' || lower === '--period' || lower === '-p') {
          const duration = parseDuration(ctx.args[index + 1]);
          if (duration) since = Date.now() - duration;
          index += 1;
          continue;
        }

        if (lower === '--membre' || lower === '-m') {
          const raw = stripId(ctx.args[index + 1] || '');
          if (/^\d{17,20}$/.test(raw)) userId = raw;
          index += 1;
          continue;
        }

        if (/^\d{17,20}$/.test(stripId(token))) {
          userId = stripId(token);
          continue;
        }

        if (/^\d+$/.test(token)) pageNumber = pageFrom(token);
      }

      const mentioned = ctx.message.mentions.members?.first?.()?.id ?? ctx.message.mentions.users?.first?.()?.id ?? null;
      if (mentioned) userId = mentioned;

      const entries = ctx.cfg.cases.entries
        .filter((entry) => (userId ? entry.userId === userId : true))
        .filter((entry) => (type ? entry.type === type : true))
        .filter((entry) => (since ? entry.createdAt >= since : true))
        .sort((a, b) => b.id - a.id);

      if (!entries.length) {
        return infoPanel(ctx, 'Historique vide', userId ? `Aucune sanction pour <@${userId}>.` : 'Aucune sanction enregistrée pour ces filtres.');
      }

      const counts = entries.reduce((accumulator, entry) => {
        accumulator[entry.type] = (accumulator[entry.type] ?? 0) + 1;
        return accumulator;
      }, {});

      const summary = Object.entries(counts)
        .map(([entryType, count]) => `${cases.labelFor(entryType)} : ${count}`)
        .join(' - ');

      const page = paginate(entries, pageNumber);

      return infoPanel(ctx, 'Historique des sanctions', page.items.map(shortCase).join('\n\n'), [
        { name: 'Total', value: `${entries.length}` },
        { name: 'Page', value: `${page.page}/${page.totalPages}` },
        { name: 'Répartition', value: cut(summary, 300) },
        {
          name: 'Filtres',
          value: [
            userId ? `<@${userId}>` : 'Tous les membres',
            type ? cases.labelFor(type) : 'Tous les types',
            since ? `depuis ${formatTimestamp(since, 'R')}` : 'toute la période',
          ].join(' - '),
        },
      ]);
    },
  },
  {
    name: 'case',
    category: 'moderation',
    description: 'Consulter et gérer une sanction',
    usage: '+case [numéro] | view|delete|reason|search|user ...',
    userPerms: ['ManageMessages'],
    async execute(ctx) {
      const sub = (ctx.args[0] || '').toLowerCase();
      const total = ctx.cfg.cases.entries.length;

      if (!ctx.args.length) {
        const recent = cases.listCases(ctx.guild.id, { limit: 5 });
        return infoPanel(ctx, 'Sanctions enregistrées', recent.length ? recent.map(shortCase).join('\n\n') : 'Aucune sanction enregistrée.', [
          { name: 'Total', value: `${total}` },
          { name: 'Commandes', value: '`+case <id>`, `+case delete <id>`, `+case reason <id> <texte>`, `+case search <texte>`, `+case user <membre>`' },
        ]);
      }

      if (['delete', 'reason', 'search', 'user'].includes(sub)) {
        if (sub === 'delete') {
          const id = Number.parseInt(ctx.args[1], 10);
          if (!Number.isFinite(id)) return ctx.fail('Numéro invalide', 'Utilise `+case delete <id>`.');

          const entry = cases.findCase(ctx.guild.id, id);
          if (!entry) return ctx.fail('Sanction introuvable', `Aucune sanction portant le numéro ${id}.`);

          ctx.cfg.cases.entries = ctx.cfg.cases.entries.filter((item) => item.id !== id);
          db.save();

          return ctx.ok('Sanction supprimée', `Le cas #${id} a été retiré de l’historique.`, [
            { name: 'Cas', value: `#${id}` },
            { name: 'Type', value: cases.labelFor(entry.type) },
            { name: 'Restantes', value: `${ctx.cfg.cases.entries.length}` },
          ]);
        }

        if (sub === 'reason') {
          const id = Number.parseInt(ctx.args[1], 10);
          const text = ctx.args.slice(2).join(' ').trim();
          if (!Number.isFinite(id)) return ctx.fail('Numéro invalide', 'Utilise `+case reason <id> <nouvelle raison>`.');
          if (!text) return ctx.fail('Raison manquante', 'Ajoute le nouveau texte après le numéro.\n`+case reason 12 Insultes envers un membre`');

          const entry = cases.findCase(ctx.guild.id, id);
          if (!entry) return ctx.fail('Sanction introuvable', `Aucune sanction portant le numéro ${id}.`);

          const previous = entry.reason;
          entry.reason = text;
          db.save();

          return ctx.ok('Raison modifiée', `Le cas #${id} garde la même sanction, seule la raison change.`, [
            { name: 'Cas', value: `#${id}` },
            { name: 'Ancienne raison', value: cut(previous, 300) },
            { name: 'Nouvelle raison', value: cut(text, 300) },
          ]);
        }

        if (sub === 'search') {
          const query = ctx.args.slice(1).join(' ').trim().toLowerCase();
          if (!query) return ctx.fail('Recherche vide', 'Utilise `+case search <texte>` pour chercher dans les raisons et pseudos.');

          const found = ctx.cfg.cases.entries
            .filter((entry) => `${entry.reason ?? ''} ${entry.userTag ?? ''}`.toLowerCase().includes(query))
            .slice(-10)
            .reverse();

          if (!found.length)         return infoPanel(ctx, 'Aucun résultat', `Aucune sanction ne contient « ${cut(query, 100)} ».`);

          return infoPanel(ctx, 'Résultats de recherche', found.map(shortCase).join('\n\n'), [
            { name: 'Recherche', value: cut(query, 100) },
            { name: 'Affichées', value: `${found.length}` },
            { name: 'Total', value: `${total}` },
          ]);
        }

        const target = resolveTarget(ctx.message, ctx.args.slice(1));
        if (!target.id) return ctx.fail('Membre introuvable', 'Utilise `+case user <membre>`.');

        const entries = ctx.cfg.cases.entries
          .filter((entry) => entry.userId === target.id)
          .sort((a, b) => b.id - a.id)
          .slice(0, 10);

        if (!entries.length)         return infoPanel(ctx, 'Aucune sanction', `Aucune sanction pour <@${target.id}>.`);

        return infoPanel(ctx, `Sanctions de ${target.user?.tag ?? target.id}`, entries.map(shortCase).join('\n\n'), [
          { name: 'Affichées', value: `${entries.length}` },
          { name: 'Détail', value: '`+case <id>`' },
        ]);
      }

      const id = Number.parseInt(sub, 10);
      if (!Number.isFinite(id)) {
        return ctx.fail('Numéro invalide', `Indique un numéro de sanction valide.\n\`+case <numéro>\``);
      }

      const entry = cases.findCase(ctx.guild.id, id);
      if (!entry) return ctx.fail('Sanction introuvable', `Aucune sanction portant le numéro ${id}.`);

      return infoPanel(
        ctx,
        `Sanction #${entry.id}`,
        `${cases.labelFor(entry.type)} ${comp.note(formatTimestamp(entry.createdAt, 'R'))}`,
        caseFields(entry),
      );
    },
  },
  {
    name: 'purge',
    category: 'moderation',
    description: 'Nettoyer un salon avec un filtre',
    usage: '+purge <nombre> [membre|humains|bots|liens|fichiers|embeds] [--simuler] [confirmer]',
    userPerms: ['ManageMessages'],
    botPerms: ['ManageMessages'],
    async execute(ctx) {
      if (!ctx.args.length) {
        return infoPanel(ctx, 'Nettoyage filtré', `Supprime des messages selon un filtre, avec aperçu obligatoire.\n\`${ctx.command.usage}\``, [
          { name: 'Filtres', value: '`membre`, `humains`, `bots`, `liens`, `fichiers`, `embeds`, `tous`' },
          { name: 'Aperçu', value: 'Sans `confirmer`, la commande affiche seulement le nombre de messages concernés' },
          { name: 'Exemple', value: '`+purge 50 bots confirmer`' },
        ]);
      }

      const confirmed = ctx.args.some((token) => token.toLowerCase() === 'confirmer');
      const dryRun = !confirmed || ctx.args.some((token) => ['--simuler', 'simuler'].includes(token.toLowerCase()));
      const tokens = ctx.args.filter((token) => !token.toLowerCase().startsWith('--') && token.toLowerCase() !== 'confirmer');
      const amount = Math.min(MAX_CLEAR, Math.max(1, Number.parseInt(tokens[0], 10) || 25));
      const mentionId = ctx.message.mentions.members?.first?.()?.id ?? null;
      const filterKey = mentionId ? 'membre' : (tokens[1] || 'tous').toLowerCase();

      const filters = {
        tous: () => true,
        membre: (message) => message.author.id === mentionId,
        humains: (message) => !message.author.bot,
        bots: (message) => message.author.bot,
        liens: (message) => /https?:\/\/|www\./i.test(message.content),
        fichiers: (message) => message.attachments.size > 0,
        embeds: (message) => message.embeds.length > 0,
      };

      if (!filters[filterKey]) {
        return ctx.fail('Filtre inconnu', 'Filtres disponibles : `tous`, `membre`, `humains`, `bots`, `liens`, `fichiers`, `embeds`.');
      }

      const fetched = await ctx.channel.messages.fetch({ limit: amount }).catch(() => null);
      if (!fetched?.size) return ctx.fail('Aucun message', 'Aucun message récent à analyser.');

      const messages = fetched.filter(filters[filterKey]);
      if (!messages.size) return ctx.fail('Aucun message', 'Aucun message ne correspond à ce filtre.');

      if (dryRun) {
        return infoPanel(ctx, 'Aperçu du nettoyage', 'Aucun message n’a été supprimé.', [
          { name: 'Salon', value: `<#${ctx.channel.id}>` },
          { name: 'Filtre', value: filterKey === 'membre' ? `<@${mentionId}>` : filterKey },
          { name: 'Concernés', value: `${messages.size} sur ${fetched.size} analysés` },
          { name: 'Confirmer', value: `\`+purge ${amount} ${filterKey} confirmer\`` },
        ]);
      }

      const deleted = await ctx.channel.bulkDelete(messages, true).catch((error) => ({ error }));
      if (deleted?.error) {
        return ctx.fail('Suppression impossible', `Discord a refusé l’action.\n\`\`\`${deleted.error.message.slice(0, 300)}\`\`\``);
      }

      return ctx.ok('Salon nettoyé', `${deleted.size} message(s) supprimé(s) dans <#${ctx.channel.id}>.`, [
        { name: 'Salon', value: `<#${ctx.channel.id}>` },
        { name: 'Filtre', value: filterKey === 'membre' ? `<@${mentionId}>` : filterKey },
        { name: 'Supprimés', value: `${deleted.size}` },
        { name: 'Analysés', value: `${fetched.size}` },
      ]);
    },
  },
];

module.exports = moderation;
