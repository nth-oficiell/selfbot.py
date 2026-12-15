'use strict';

// Commandes d’administration : réglages du serveur, salons, rôles, emojis et audit.
const { ChannelType } = require('discord.js');
const { cut, resolveChannel, resolveRole, parseColor } = require('../core/helpers');
const { formatTimestamp } = require('../core/duration');
const kit = require('../core/extraKit');

const { panel } = kit;

const VERIFICATION_LEVELS = { aucune: 0, faible: 1, moyenne: 2, haute: 3, tres_haute: 4, 'très haute': 4 };
const EXPLICIT_FILTERS = { desactive: 0, 'désactivé': 0, aucun: 0, roles: 1, 'rôles': 1, tous: 2 };

async function saveGuild(ctx, action, label) {
  try {
    const result = await action();
    return result;
  } catch (error) {
    await ctx.fail(label, `Discord a refusé l’action.\n\`\`\`${String(error.message ?? error).slice(0, 250)}\`\`\``);
    return null;
  }
}

function note(text) {
  return `-# ${text}`;
}

module.exports = [
  {
    name: 'roleduplicate',
    category: 'administration',
    description: 'Dupliquer un rôle avec ses permissions',
    usage: '+roleduplicate <rôle> [nouveau nom]',
    userPerms: ['ManageRoles'],
    botPerms: ['ManageRoles'],
    async execute(ctx) {
      const resolved = resolveRole(ctx.message, ctx.args);
      if (!resolved.role) return ctx.fail('Rôle introuvable', 'Mentionne le rôle à dupliquer.');
      const me = ctx.guild.members.me;
      if (me && resolved.role.position >= me.roles.highest.position) return ctx.fail('Rôle trop haut', 'Je ne peux pas dupliquer un rôle placé au-dessus du mien.');
      if (ctx.guild.roles.cache.size >= 250) return ctx.fail('Limite atteinte', 'Le serveur a déjà 250 rôles.');
      const name = cut(ctx.args.slice(resolved.consumed).join(' ') || `${resolved.role.name} copie`, 100);
      try {
        const role = await ctx.guild.roles.create({
          name,
          color: resolved.role.color,
          hoist: resolved.role.hoist,
          mentionable: resolved.role.mentionable,
          permissions: resolved.role.permissions.bitfield,
          reason: `Copie de ${resolved.role.name} par ${ctx.author.tag}`,
        });
        return ctx.ok('Rôle dupliqué', `<@&${role.id}> reprend les permissions de <@&${resolved.role.id}>.`);
      } catch (error) {
        return ctx.fail('Duplication impossible', `Discord a refusé l’action.\n\`\`\`${String(error.message ?? error).slice(0, 250)}\`\`\``);
      }
    },
  },
  {
    name: 'servername',
    category: 'administration',
    description: 'Changer le nom du serveur',
    usage: '+servername <nouveau nom>',
    userPerms: ['ManageGuild'],
    botPerms: ['ManageGuild'],
    async execute(ctx) {
      const name = cut(ctx.rawArgs ?? '', 100);
      if (!name || name === 'Aucun') return ctx.fail('Nom manquant', 'Écris le nouveau nom du serveur.');
      if (await saveGuild(ctx, () => ctx.guild.setName(name, `Par ${ctx.author.tag}`), 'Modification impossible') === null) return;
      return ctx.ok('Serveur renommé', `Le serveur s’appelle maintenant **${name}**.`);
    },
  },
  {
    name: 'serverbanner',
    category: 'administration',
    description: 'Changer la bannière du serveur',
    usage: '+serverbanner <lien de l’image>',
    userPerms: ['ManageGuild'],
    botPerms: ['ManageGuild'],
    async execute(ctx) {
      const url = (ctx.args[0] ?? '').trim();
      if (!/^https?:\/\//i.test(url)) return ctx.fail('Lien manquant', 'Donne un lien direct vers une image.');
      if (await saveGuild(ctx, () => ctx.guild.setBanner(url, `Par ${ctx.author.tag}`), 'Modification impossible') === null) return;
      return ctx.ok('Bannière modifiée', 'La nouvelle bannière du serveur est en place.');
    },
  },
  {
    name: 'bannerreset',
    category: 'administration',
    description: 'Retirer la bannière du serveur',
    usage: '+bannerreset',
    userPerms: ['ManageGuild'],
    botPerms: ['ManageGuild'],
    async execute(ctx) {
      if (await saveGuild(ctx, () => ctx.guild.setBanner(null, `Par ${ctx.author.tag}`), 'Modification impossible') === null) return;
      return ctx.ok('Bannière retirée', 'Le serveur n’a plus de bannière.');
    },
  },
  {
    name: 'servericonreset',
    category: 'administration',
    description: 'Retirer l’icône du serveur',
    usage: '+servericonreset',
    userPerms: ['ManageGuild'],
    botPerms: ['ManageGuild'],
    async execute(ctx) {
      if (await saveGuild(ctx, () => ctx.guild.setIcon(null, `Par ${ctx.author.tag}`), 'Modification impossible') === null) return;
      return ctx.ok('Icône retirée', 'Le serveur n’a plus d’icône personnalisée.');
    },
  },
  {
    name: 'verificationlevel',
    category: 'administration',
    description: 'Changer le niveau de vérification du serveur',
    usage: '+verificationlevel <aucune|faible|moyenne|haute|très haute>',
    userPerms: ['ManageGuild'],
    botPerms: ['ManageGuild'],
    async execute(ctx) {
      const key = (ctx.args.join(' ') ?? '').toLowerCase().trim();
      const level = VERIFICATION_LEVELS[key];
      if (level === undefined) return ctx.fail('Niveau invalide', 'Choix : `aucune`, `faible`, `moyenne`, `haute` ou `très haute`.');
      if (await saveGuild(ctx, () => ctx.guild.setVerificationLevel(level, `Par ${ctx.author.tag}`), 'Modification impossible') === null) return;
      return ctx.ok('Niveau de vérification modifié', `Nouveau niveau : **${key}**.`);
    },
  },
  {
    name: 'explicitfilter',
    category: 'administration',
    description: 'Régler le filtre de contenu explicite',
    usage: '+explicitfilter <desactive|roles|tous>',
    userPerms: ['ManageGuild'],
    botPerms: ['ManageGuild'],
    async execute(ctx) {
      const key = (ctx.args[0] ?? '').toLowerCase();
      const value = EXPLICIT_FILTERS[key];
      if (value === undefined) return ctx.fail('Valeur invalide', 'Choix : `desactive`, `roles` ou `tous`.');
      if (await saveGuild(ctx, () => ctx.guild.setExplicitContentFilter(value, `Par ${ctx.author.tag}`), 'Modification impossible') === null) return;
      return ctx.ok('Filtre modifié', `Filtre de contenu explicite : **${key}**.`);
    },
  },
  {
    name: 'systemchannel',
    category: 'administration',
    description: 'Définir le salon des messages système du serveur',
    usage: '+systemchannel <#salon|off>',
    userPerms: ['ManageGuild'],
    botPerms: ['ManageGuild'],
    async execute(ctx) {
      if (!ctx.args.length) return ctx.info('Salon système', `Salon actuel : ${ctx.guild.systemChannelId ? `<#${ctx.guild.systemChannelId}>` : 'Aucun'}.`);
      const off = ['off', 'aucun', 'non'].includes((ctx.args[0] ?? '').toLowerCase());
      const channel = off ? null : resolveChannel(ctx.message, ctx.args[0]);
      if (!off && !channel) return ctx.fail('Salon introuvable', 'Mentionne un salon ou écris `off`.');
      if (await saveGuild(ctx, () => ctx.guild.setSystemChannel(channel, `Par ${ctx.author.tag}`), 'Modification impossible') === null) return;
      return ctx.ok('Salon système modifié', channel ? `Les messages système iront dans <#${channel.id}>.` : 'Les messages système sont désactivés.');
    },
  },
  {
    name: 'afkchannel',
    category: 'administration',
    description: 'Définir le salon AFK du serveur',
    usage: '+afkchannel <#vocal|off>',
    userPerms: ['ManageGuild'],
    botPerms: ['ManageGuild'],
    async execute(ctx) {
      if (!ctx.args.length) return ctx.info('Salon AFK', `Salon actuel : ${ctx.guild.afkChannelId ? `<#${ctx.guild.afkChannelId}>` : 'Aucun'}.`);
      const off = ['off', 'aucun', 'non'].includes((ctx.args[0] ?? '').toLowerCase());
      const channel = off ? null : resolveChannel(ctx.message, ctx.args[0]);
      if (!off && !channel) return ctx.fail('Salon introuvable', 'Mentionne un salon vocal ou écris `off`.');
      if (await saveGuild(ctx, () => ctx.guild.setAFKChannel(channel, `Par ${ctx.author.tag}`), 'Modification impossible') === null) return;
      return ctx.ok('Salon AFK modifié', channel ? `<#${channel.id}> est le nouveau salon AFK.` : 'Le salon AFK est désactivé.');
    },
  },
  {
    name: 'afktimeout',
    category: 'administration',
    description: 'Définir le délai avant qu’un membre inactif passe en AFK',
    usage: '+afktimeout <60|300|900|1800|3600>',
    userPerms: ['ManageGuild'],
    botPerms: ['ManageGuild'],
    async execute(ctx) {
      const seconds = Number.parseInt(ctx.args[0], 10);
      if (![60, 300, 900, 1800, 3600].includes(seconds)) return ctx.fail('Durée invalide', 'Valeurs acceptées : 60, 300, 900, 1800 ou 3600 secondes.');
      if (await saveGuild(ctx, () => ctx.guild.setAFKTimeout(seconds, `Par ${ctx.author.tag}`), 'Modification impossible') === null) return;
      return ctx.ok('Délai AFK modifié', `Un membre inactif passe en AFK après **${Math.round(seconds / 60)} minute(s)**.`);
    },
  },
  {
    name: 'locale',
    category: 'administration',
    description: 'Définir la langue préférée du serveur',
    usage: '+locale <fr|en-US|es-ES|de|it|pt-BR|ja|ko>',
    userPerms: ['ManageGuild'],
    botPerms: ['ManageGuild'],
    async execute(ctx) {
      const locales = ['fr', 'en-US', 'en-GB', 'es-ES', 'de', 'it', 'pt-BR', 'nl', 'pl', 'ru', 'ja', 'ko', 'zh-CN', 'tr'];
      const locale = locales.find((entry) => entry.toLowerCase() === (ctx.args[0] ?? '').toLowerCase());
      if (!locale) return ctx.fail('Langue invalide', `Langues disponibles : ${locales.map((entry) => `\`${entry}\``).join(', ')}.`);
      if (await saveGuild(ctx, () => ctx.guild.setPreferredLocale(locale, `Par ${ctx.author.tag}`), 'Modification impossible') === null) return;
      return ctx.ok('Langue du serveur modifiée', `Langue préférée : **${locale}**.`);
    },
  },
  {
    name: 'inviteslist',
    category: 'administration',
    description: 'Lister les invitations actives du serveur',
    usage: '+inviteslist',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const invites = await ctx.guild.invites?.fetch?.().catch(() => null);
      if (!invites) return ctx.fail('Lecture impossible', 'Je n’ai pas accès aux invitations.');
      if (!invites.size) return ctx.info('Aucune invitation', 'Aucune invitation active sur le serveur.');
      const lines = [...invites.values()].slice(0, 20).map((invite) => `- \`${invite.code}\` ${note(`· ${invite.uses ?? 0} utilisation(s) · <#${invite.channelId}> · par ${invite.inviter?.tag ?? invite.inviterId ?? 'inconnu'}`)}`);
      return ctx.reply(panel({ title: 'Invitations actives', body: lines.join('\n'), fields: [{ name: 'Total', value: `${invites.size}` }] }));
    },
  },
  {
    name: 'invitesdelete',
    category: 'administration',
    description: 'Supprimer toutes les invitations actives du serveur',
    usage: '+invitesdelete confirmer',
    userPerms: ['ManageGuild'],
    botPerms: ['ManageGuild'],
    async execute(ctx) {
      if ((ctx.args[0] ?? '').toLowerCase() !== 'confirmer') {
        return ctx.warn('Confirmation requise', 'Écris `+invitesdelete confirmer` pour supprimer toutes les invitations actives.');
      }
      const invites = await ctx.guild.invites?.fetch?.().catch(() => null);
      if (!invites) return ctx.fail('Lecture impossible', 'Je n’ai pas accès aux invitations.');
      if (!invites.size) return ctx.info('Aucune invitation', 'Rien à supprimer.');
      let count = 0;
      for (const invite of invites.values()) {
        if (await invite.delete?.(`Suppression par ${ctx.author.tag}`).then(() => true).catch(() => false)) count += 1;
      }
      return ctx.ok('Invitations supprimées', `${count} invitation(s) supprimée(s).`);
    },
  },
  {
    name: 'invitecreate',
    category: 'administration',
    description: 'Créer une invitation dans le salon courant',
    usage: '+invitecreate [durée] [utilisations max]',
    userPerms: ['CreateInstantInvite'],
    botPerms: ['CreateInstantInvite'],
    async execute(ctx) {
      const duration = ctx.args[0] ? require('../core/duration').parseDuration(ctx.args[0]) : 24 * 60 * 60 * 1000;
      if (!duration) return ctx.fail('Durée invalide', 'Exemple : `+invitecreate 1h 10` (1 heure, 10 utilisations).');
      const maxUses = ctx.args[1] ? Number.parseInt(ctx.args[1], 10) : 0;
      if (!Number.isFinite(maxUses) || maxUses < 0 || maxUses > 100) return ctx.fail('Limite invalide', 'Donne un nombre entre 0 et 100.');
      try {
        const invite = await ctx.channel.createInvite({
          maxAge: Math.min(Math.round(duration / 1000), 7 * 24 * 3600),
          maxUses,
          reason: `Créée par ${ctx.author.tag}`,
          unique: true,
        });
        return ctx.ok('Invitation créée', `Lien : https://discord.gg/${invite.code}`, [
          { name: 'Durée', value: `${Math.round(duration / 60000)} minute(s)` },
          { name: 'Utilisations max', value: maxUses ? `${maxUses}` : 'Illimitées' },
        ]);
      } catch (error) {
        return ctx.fail('Création impossible', `Discord a refusé l’invitation.\n\`\`\`${String(error.message ?? error).slice(0, 250)}\`\`\``);
      }
    },
  },
  {
    name: 'channelnsfw',
    category: 'administration',
    description: 'Activer ou désactiver le salon réservé aux adultes',
    usage: '+channelnsfw <on|off> [#salon]',
    userPerms: ['ManageChannels'],
    botPerms: ['ManageChannels'],
    async execute(ctx) {
      const value = kit.booleanArg(ctx.args[0]);
      if (value === null) return ctx.fail('Valeur manquante', 'Utilise `on` ou `off`.');
      const channel = (ctx.args[1] && resolveChannel(ctx.message, ctx.args[1])) || ctx.channel;
      if (typeof channel?.setNSFW !== 'function') return ctx.fail('Salon incompatible', 'Cette option existe seulement pour les salons textuels ou vocaux.');
      if (await saveGuild(ctx, () => channel.setNSFW(value, `Par ${ctx.author.tag}`), 'Modification impossible') === null) return;
      return ctx.ok('Salon mis à jour', `<#${channel.id}> est maintenant ${value ? 'réservé aux adultes' : 'tout public'}.`);
    },
  },
  {
    name: 'channelrename',
    category: 'administration',
    description: 'Renommer un salon',
    usage: '+channelrename <#salon> <nouveau nom>',
    userPerms: ['ManageChannels'],
    botPerms: ['ManageChannels'],
    async execute(ctx) {
      const resolved = resolveChannel(ctx.message, ctx.args[0]);
      const channel = resolved ?? (ctx.message?.mentions?.channels?.first?.() ?? ctx.channel);
      const name = resolved ? cut(ctx.args.slice(1).join(' '), 90) : cut(ctx.rawArgs ?? '', 90);
      if (!name || name === 'Aucun') return ctx.fail('Nom manquant', 'Exemple : `+channelrename #general discussions`.');
      if (await saveGuild(ctx, () => channel.setName(name, `Par ${ctx.author.tag}`), 'Modification impossible') === null) return;
      return ctx.ok('Salon renommé', `<#${channel.id}> s’appelle maintenant **${name}**.`);
    },
  },
  {
    name: 'channelperms',
    category: 'administration',
    description: 'Afficher les permissions spéciales d’un salon',
    usage: '+channelperms [#salon]',
    userPerms: ['ManageChannels'],
    async execute(ctx) {
      const channel = (ctx.args[0] && resolveChannel(ctx.message, ctx.args[0])) || ctx.channel;
      const overwrites = [...(channel.permissionOverwrites?.cache?.values?.() ?? [])];
      if (!overwrites.length) return ctx.info('Aucune permission spéciale', `<#${channel.id}> utilise les permissions par défaut.`);
      const lines = overwrites.slice(0, 20).map((overwrite) => {
        const target = overwrite.type === 1 ? `<@&${overwrite.id}>` : `<@${overwrite.id}>`;
        const allow = overwrite.allow?.toArray?.() ?? [];
        const deny = overwrite.deny?.toArray?.() ?? [];
        return `- ${target} ${note(`· autorisé : ${allow.length} · refusé : ${deny.length}`)}`;
      });
      return ctx.reply(panel({ title: 'Permissions du salon', body: lines.join('\n'), fields: [{ name: 'Salon', value: `<#${channel.id}>` }, { name: 'Exceptions', value: `${overwrites.length}` }] }));
    },
  },
  {
    name: 'channelsync',
    category: 'administration',
    description: 'Synchroniser les permissions d’un salon avec sa catégorie',
    usage: '+channelsync [#salon]',
    userPerms: ['ManageChannels'],
    botPerms: ['ManageChannels'],
    async execute(ctx) {
      const channel = (ctx.args[0] && resolveChannel(ctx.message, ctx.args[0])) || ctx.channel;
      if (!channel.parentId) return ctx.fail('Pas de catégorie', `<#${channel.id}> n’est pas dans une catégorie.`);
      if (await saveGuild(ctx, () => channel.lockPermissions(), 'Synchronisation impossible') === null) return;
      return ctx.ok('Permissions synchronisées', `<#${channel.id}> utilise maintenant les permissions de sa catégorie.`);
    },
  },
  {
    name: 'categorycreate',
    category: 'administration',
    description: 'Créer une catégorie de salons',
    usage: '+categorycreate <nom>',
    userPerms: ['ManageChannels'],
    botPerms: ['ManageChannels'],
    async execute(ctx) {
      const name = cut(ctx.rawArgs ?? '', 100);
      if (!name || name === 'Aucun') return ctx.fail('Nom manquant', 'Exemple : `+categorycreate Salon vocal`.');
      try {
        const category = await ctx.guild.channels.create({ name, type: ChannelType.GuildCategory, reason: `Créée par ${ctx.author.tag}` });
        return ctx.ok('Catégorie créée', `La catégorie **${name}** a été créée.`, [{ name: 'Catégorie', value: `<#${category.id}>` }]);
      } catch (error) {
        return ctx.fail('Création impossible', `Discord a refusé la création.\n\`\`\`${String(error.message ?? error).slice(0, 250)}\`\`\``);
      }
    },
  },
  {
    name: 'channelcreate',
    category: 'administration',
    description: 'Créer un salon textuel ou vocal',
    usage: '+channelcreate <texte|vocal> <nom>',
    userPerms: ['ManageChannels'],
    botPerms: ['ManageChannels'],
    async execute(ctx) {
      const kind = (ctx.args[0] ?? '').toLowerCase();
      const voice = ['vocal', 'voice'].includes(kind);
      const text = ['texte', 'text', 'textuel'].includes(kind);
      if (!voice && !text) return ctx.fail('Type manquant', 'Utilise `+channelcreate texte <nom>` ou `+channelcreate vocal <nom>`.');
      const name = cut(ctx.args.slice(1).join(' '), 100);
      if (!name) return ctx.fail('Nom manquant', 'Donne un nom au salon.');
      try {
        const channel = await ctx.guild.channels.create({
          name,
          type: voice ? ChannelType.GuildVoice : ChannelType.GuildText,
          parent: ctx.channel?.parentId ?? undefined,
          reason: `Créé par ${ctx.author.tag}`,
        });
        return ctx.ok('Salon créé', `<#${channel.id}> est prêt.`);
      } catch (error) {
        return ctx.fail('Création impossible', `Discord a refusé la création.\n\`\`\`${String(error.message ?? error).slice(0, 250)}\`\`\``);
      }
    },
  },
  {
    name: 'channeldelete',
    category: 'administration',
    description: 'Supprimer un salon',
    usage: '+channeldelete <#salon> confirmer',
    userPerms: ['ManageChannels'],
    botPerms: ['ManageChannels'],
    async execute(ctx) {
      const channel = resolveChannel(ctx.message, ctx.args[0]);
      if (!channel) return ctx.fail('Salon introuvable', 'Mentionne le salon à supprimer.');
      if ((ctx.args[1] ?? '').toLowerCase() !== 'confirmer') {
        return ctx.warn('Confirmation requise', `Écris \`+channeldelete <#${channel.id}> confirmer\` pour supprimer ce salon.`);
      }
      if (await saveGuild(ctx, () => channel.delete(`Supprimé par ${ctx.author.tag}`), 'Suppression impossible') === null) return;
      return ctx.ok('Salon supprimé', `Le salon **${channel.name ?? channel.id}** a été supprimé.`);
    },
  },
  {
    name: 'channelmove',
    category: 'administration',
    description: 'Déplacer un salon dans une catégorie',
    usage: '+channelmove <#salon> <#catégorie|aucune>',
    userPerms: ['ManageChannels'],
    botPerms: ['ManageChannels'],
    async execute(ctx) {
      const channel = resolveChannel(ctx.message, ctx.args[0]);
      if (!channel) return ctx.fail('Salon introuvable', 'Mentionne le salon à déplacer.');
      const target = (ctx.args[1] ?? '').toLowerCase();
      const category = ['aucune', 'none', 'off'].includes(target) ? null : resolveChannel(ctx.message, ctx.args[1]);
      if (target && !category && !['aucune', 'none', 'off'].includes(target)) return ctx.fail('Catégorie introuvable', 'Mentionne une catégorie ou écris `aucune`.');
      if (await saveGuild(ctx, () => channel.setParent(category?.id ?? null, { lockPermissions: false, reason: `Déplacé par ${ctx.author.tag}` }), 'Déplacement impossible') === null) return;
      return ctx.ok('Salon déplacé', category ? `<#${channel.id}> est maintenant dans <#${category.id}>.` : `<#${channel.id}> n’est plus dans une catégorie.`);
    },
  },
  {
    name: 'rolecreate',
    category: 'administration',
    description: 'Créer un rôle',
    usage: '+rolecreate <nom> [#couleur]',
    userPerms: ['ManageRoles'],
    botPerms: ['ManageRoles'],
    async execute(ctx) {
      const rest = [...ctx.args];
      let color = null;
      if (rest.length > 1 && /^#?[0-9a-f]{6}$/i.test(rest[rest.length - 1])) color = parseColor(rest.pop());
      const name = cut(rest.join(' '), 100);
      if (!name) return ctx.fail('Nom manquant', 'Exemple : `+rolecreate Membre #99aab5`.');
      try {
        const role = await ctx.guild.roles.create({ name, color: color ?? undefined, reason: `Créé par ${ctx.author.tag}` });
        return ctx.ok('Rôle créé', `<@&${role.id}> est prêt.`);
      } catch (error) {
        return ctx.fail('Création impossible', `Discord a refusé la création.\n\`\`\`${String(error.message ?? error).slice(0, 250)}\`\`\``);
      }
    },
  },
  {
    name: 'roledelete',
    category: 'administration',
    description: 'Supprimer un rôle',
    usage: '+roledelete <rôle> confirmer',
    userPerms: ['ManageRoles'],
    botPerms: ['ManageRoles'],
    async execute(ctx) {
      const resolved = resolveRole(ctx.message, ctx.args);
      if (!resolved.role) return ctx.fail('Rôle introuvable', 'Mentionne le rôle à supprimer.');
      if ((ctx.args[resolved.consumed] ?? '').toLowerCase() !== 'confirmer') {
        return ctx.warn('Confirmation requise', `Écris \`+roledelete <@&${resolved.role.id}> confirmer\`.`);
      }
      if (await saveGuild(ctx, () => resolved.role.delete(`Supprimé par ${ctx.author.tag}`), 'Suppression impossible') === null) return;
      return ctx.ok('Rôle supprimé', `Le rôle **${resolved.role.name ?? resolved.role.id}** a été supprimé.`);
    },
  },
  {
    name: 'roleposition',
    category: 'administration',
    description: 'Changer la position d’un rôle dans la hiérarchie',
    usage: '+roleposition <rôle> <position>',
    userPerms: ['ManageRoles'],
    botPerms: ['ManageRoles'],
    async execute(ctx) {
      const resolved = resolveRole(ctx.message, ctx.args);
      if (!resolved.role) return ctx.fail('Rôle introuvable', 'Mentionne un rôle.');
      const position = Number.parseInt(ctx.args[resolved.consumed], 10);
      if (!Number.isFinite(position) || position < 0 || position > 250) return ctx.fail('Position invalide', 'Donne un nombre entre 0 et 250.');
      if (await saveGuild(ctx, () => resolved.role.setPosition(position, { relative: false, reason: `Par ${ctx.author.tag}` }), 'Déplacement impossible') === null) return;
      return ctx.ok('Position modifiée', `<@&${resolved.role.id}> est placé à la position **${position}**.`);
    },
  },
  {
    name: 'roleorder',
    category: 'administration',
    description: 'Afficher les rôles du serveur par ordre de hiérarchie',
    usage: '+roleorder',
    async execute(ctx) {
      const roles = [...ctx.guild.roles.cache.values()].sort((a, b) => b.position - a.position);
      return ctx.reply(panel({
        title: 'Hiérarchie des rôles',
        body: roles.slice(0, 25).map((role) => `**${role.position}** · <@&${role.id}> ${note(`· ${role.members?.size ?? 0} membre(s)`)}`).join('\n'),
        fields: [{ name: 'Total', value: `${roles.length}` }],
      }));
    },
  },
  {
    name: 'emojidelete',
    category: 'administration',
    description: 'Supprimer un emoji du serveur',
    usage: '+emojidelete <emoji|nom|id>',
    userPerms: ['ManageEmojisAndStickers'],
    botPerms: ['ManageEmojisAndStickers'],
    async execute(ctx) {
      const raw = (ctx.args[0] ?? '').trim();
      const idMatch = raw.match(/:(\d{17,20})>?$/);
      const id = idMatch ? idMatch[1] : /^\d{17,20}$/.test(raw) ? raw : null;
      const name = raw.replace(/^<a?:|:\d+>?$/g, '').replace(/:/g, '');
      const emoji = (id ? ctx.guild.emojis.cache.get(id) : null) ?? ctx.guild.emojis.cache.find((item) => item.name === name) ?? null;
      if (!emoji) return ctx.fail('Emoji introuvable', 'Donne le nom ou l’identifiant d’un emoji du serveur.');
      if (await saveGuild(ctx, () => emoji.delete(`Supprimé par ${ctx.author.tag}`), 'Suppression impossible') === null) return;
      return ctx.ok('Emoji supprimé', `L’emoji **${emoji.name}** a été supprimé.`);
    },
  },
  {
    name: 'emojiinfo',
    category: 'administration',
    description: 'Afficher les informations d’un emoji du serveur',
    usage: '+emojiinfo <emoji|nom|id>',
    async execute(ctx) {
      const raw = (ctx.args[0] ?? '').trim();
      const idMatch = raw.match(/:(\d{17,20})>?$/);
      const id = idMatch ? idMatch[1] : /^\d{17,20}$/.test(raw) ? raw : null;
      const name = raw.replace(/^<a?:|:\d+>?$/g, '').replace(/:/g, '');
      const emoji = (id ? ctx.guild.emojis.cache.get(id) : null) ?? ctx.guild.emojis.cache.find((item) => item.name === name) ?? null;
      if (!emoji) return ctx.fail('Emoji introuvable', 'Donne le nom ou l’identifiant d’un emoji du serveur.');
      return ctx.reply(panel({
        title: `Emoji ${emoji.name}`,
        body: `Identifiant : \`${emoji.id}\``,
        fields: [
          { name: 'Animé', value: emoji.animated ? 'Oui' : 'Non' },
          { name: 'Créé', value: emoji.createdTimestamp ? formatTimestamp(emoji.createdTimestamp) : 'Inconnu' },
          { name: 'Auteur', value: emoji.author?.tag ?? emoji.author?.id ?? 'Inconnu' },
          { name: 'Lien', value: emoji.url ? `[Ouvrir](${emoji.url})` : 'Indisponible' },
        ],
      }));
    },
  },
  {
    name: 'stickerdelete',
    category: 'administration',
    description: 'Supprimer un sticker du serveur',
    usage: '+stickerdelete <nom|id>',
    userPerms: ['ManageEmojisAndStickers'],
    botPerms: ['ManageEmojisAndStickers'],
    async execute(ctx) {
      const query = (ctx.rawArgs ?? '').trim();
      if (!query) return ctx.fail('Sticker manquant', 'Donne le nom ou l’identifiant du sticker.');
      const stickers = await ctx.guild.stickers?.fetch?.().catch(() => null);
      if (!stickers) return ctx.fail('Lecture impossible', 'Impossible de lire les stickers.');
      const sticker = stickers.find((item) => item.id === query || item.name?.toLowerCase() === query.toLowerCase());
      if (!sticker) return ctx.fail('Sticker introuvable', `Aucun sticker nommé **${cut(query, 50)}**.`);
      if (await saveGuild(ctx, () => sticker.delete(`Supprimé par ${ctx.author.tag}`), 'Suppression impossible') === null) return;
      return ctx.ok('Sticker supprimé', `Le sticker **${sticker.name}** a été supprimé.`);
    },
  },
  {
    name: 'stickerrename',
    category: 'administration',
    description: 'Renommer un sticker du serveur',
    usage: '+stickerrename <nom|id> <nouveau nom>',
    userPerms: ['ManageEmojisAndStickers'],
    botPerms: ['ManageEmojisAndStickers'],
    async execute(ctx) {
      const query = (ctx.args[0] ?? '').trim();
      const name = cut(ctx.args.slice(1).join(' '), 30);
      if (!query || !name) return ctx.fail('Arguments manquants', 'Exemple : `+stickerrename ancien nouveau`.');
      const stickers = await ctx.guild.stickers?.fetch?.().catch(() => null);
      if (!stickers) return ctx.fail('Lecture impossible', 'Impossible de lire les stickers.');
      const sticker = stickers.find((item) => item.id === query || item.name?.toLowerCase() === query.toLowerCase());
      if (!sticker) return ctx.fail('Sticker introuvable', `Aucun sticker nommé **${cut(query, 50)}**.`);
      if (await saveGuild(ctx, () => sticker.edit({ name }), 'Modification impossible') === null) return;
      return ctx.ok('Sticker renommé', `Le sticker s’appelle maintenant **${name}**.`);
    },
  },
  {
    name: 'stickerinfo',
    category: 'administration',
    description: 'Afficher les informations d’un sticker du serveur',
    usage: '+stickerinfo <nom|id>',
    async execute(ctx) {
      const query = (ctx.rawArgs ?? '').trim();
      if (!query) return ctx.fail('Sticker manquant', 'Donne le nom ou l’identifiant du sticker.');
      const stickers = await ctx.guild.stickers?.fetch?.().catch(() => null);
      if (!stickers) return ctx.fail('Lecture impossible', 'Impossible de lire les stickers.');
      const sticker = stickers.find((item) => item.id === query || item.name?.toLowerCase() === query.toLowerCase());
      if (!sticker) return ctx.fail('Sticker introuvable', `Aucun sticker nommé **${cut(query, 50)}**.`);
      return ctx.reply(panel({
        title: `Sticker ${sticker.name}`,
        fields: [
          { name: 'Identifiant', value: `\`${sticker.id}\`` },
          { name: 'Format', value: `${sticker.format ?? 'Inconnu'}` },
          { name: 'Description', value: cut(sticker.description ?? 'Aucune', 300) },
          { name: 'Lien', value: sticker.url ? `[Ouvrir](${sticker.url})` : 'Indisponible' },
        ],
      }));
    },
  },
  {
    name: 'auditlog',
    category: 'administration',
    description: 'Afficher les dernières entrées du journal d’audit',
    usage: '+auditlog [nombre]',
    userPerms: ['ViewAuditLog'],
    botPerms: ['ViewAuditLog'],
    async execute(ctx) {
      const limit = Math.min(Math.max(Number.parseInt(ctx.args[0], 10) || 10, 1), 25);
      const logs = await ctx.guild.fetchAuditLogs?.({ limit }).catch(() => null);
      if (!logs) return ctx.fail('Lecture impossible', 'Je n’ai pas accès au journal d’audit.');
      const entries = [...(logs.entries?.values?.() ?? [])];
      if (!entries.length) return ctx.info('Journal vide', 'Aucune action récente dans le journal d’audit.');
      return ctx.reply(panel({
        title: 'Journal d’audit',
        body: entries.map((entry) => `- **${entry.action ?? entry.actionType ?? 'Action'}** ${note(`· ${entry.executor?.tag ?? entry.executorId ?? 'inconnu'} · ${entry.createdTimestamp ? formatTimestamp(entry.createdTimestamp, 'R') : 'date inconnue'}`)}`).join('\n'),
      }));
    },
  },
  {
    name: 'auditsearch',
    category: 'administration',
    description: 'Rechercher dans le journal d’audit',
    usage: '+auditsearch <texte>',
    userPerms: ['ViewAuditLog'],
    botPerms: ['ViewAuditLog'],
    async execute(ctx) {
      const query = (ctx.rawArgs ?? '').trim().toLowerCase();
      if (!query) return ctx.fail('Recherche vide', 'Donne un nom, une action ou un identifiant.');
      const logs = await ctx.guild.fetchAuditLogs?.({ limit: 50 }).catch(() => null);
      if (!logs) return ctx.fail('Lecture impossible', 'Je n’ai pas accès au journal d’audit.');
      const entries = [...(logs.entries?.values?.() ?? [])].filter((entry) => JSON.stringify({ action: entry.action, executor: entry.executor?.tag, target: entry.targetId, reason: entry.reason }).toLowerCase().includes(query)).slice(0, 20);
      if (!entries.length) return ctx.info('Aucun résultat', `Aucune entrée ne correspond à **${cut(query, 60)}**.`);
      return ctx.reply(panel({
        title: 'Résultats du journal d’audit',
        body: entries.map((entry) => `- **${entry.action ?? entry.actionType ?? 'Action'}** ${note(`· ${entry.executor?.tag ?? 'inconnu'} · ${entry.reason ? cut(entry.reason, 80) : 'sans raison'}`)}`).join('\n'),
      }));
    },
  },
  {
    name: 'eventslist',
    category: 'administration',
    description: 'Lister les événements programmés du serveur',
    usage: '+eventslist',
    async execute(ctx) {
      const fetched = await ctx.guild.scheduledEvents?.fetch?.().catch(() => null);
      const events = [...((fetched ?? ctx.guild.scheduledEvents?.cache)?.values?.() ?? [])];
      if (!events.length) return ctx.info('Aucun événement', 'Aucun événement programmé sur le serveur.');
      return ctx.reply(panel({
        title: 'Événements programmés',
        body: events.slice(0, 15).map((event) => `- **${cut(event.name ?? 'Événement', 70)}** ${note(`· ${event.status ?? '?'} · ${event.scheduledStartTimestamp ? formatTimestamp(event.scheduledStartTimestamp, 'R') : 'date inconnue'}`)}`).join('\n'),
      }));
    },
  },
  {
    name: 'botperms',
    category: 'administration',
    description: 'Afficher les permissions du bot dans le salon courant',
    usage: '+botperms',
    async execute(ctx) {
      const me = ctx.guild.members.me;
      if (!me) return ctx.fail('Membre introuvable', 'Impossible de trouver mon membre sur le serveur.');
      const perms = typeof me.permissionsIn === 'function' ? me.permissionsIn(ctx.channel).toArray() : me.permissions.toArray();
      return ctx.reply(panel({
        title: 'Permissions du bot ici',
        body: perms.length ? perms.map((perm) => `- \`${perm}\``).join('\n') : 'Aucune permission.',
        fields: [{ name: 'Salon', value: `<#${ctx.channel.id}>` }, { name: 'Total', value: `${perms.length}` }],
      }));
    },
  },
  {
    name: 'serverfeatures',
    category: 'administration',
    description: 'Afficher les fonctionnalités et boosts du serveur',
    usage: '+serverfeatures',
    async execute(ctx) {
      const features = [...(ctx.guild.features ?? [])];
      return ctx.reply(panel({
        title: 'Fonctionnalités du serveur',
        fields: [
          { name: 'Niveau de boost', value: `${ctx.guild.premiumTier ?? 0} (${ctx.guild.premiumSubscriptionCount ?? 0} boost(s))` },
          { name: 'Fonctionnalités', value: features.length ? features.map((feature) => `\`${feature}\``).join(', ') : 'Aucune' },
          { name: 'Créé', value: ctx.guild.createdTimestamp ? formatTimestamp(ctx.guild.createdTimestamp) : 'Inconnu' },
          { name: 'Propriétaire', value: ctx.guild.ownerId ? `<@${ctx.guild.ownerId}>` : 'Inconnu' },
        ],
      }));
    },
  },
  {
    name: 'systemchanneloff',
    category: 'administration',
    description: 'Désactiver les messages système du serveur',
    usage: '+systemchanneloff',
    userPerms: ['ManageGuild'],
    botPerms: ['ManageGuild'],
    async execute(ctx) {
      if (await saveGuild(ctx, () => ctx.guild.setSystemChannel(null, `Par ${ctx.author.tag}`), 'Modification impossible') === null) return;
      return ctx.ok('Messages système désactivés', 'Le serveur n’envoie plus de messages système dans un salon.');
    },
  },
];
