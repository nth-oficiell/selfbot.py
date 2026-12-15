'use strict';

// Commandes de modération et d’administration ajoutées : softban, tempban,
// nuke, pseudos, rôles, salons, vocaux, épingles et emojis.
const comp = require('../core/components');
const db = require('../core/database');
const cases = require('../core/cases');
const { COLORS } = require('../core/constants');
const { resolveTarget, resolveRole, resolveChannel, cut, stripId, parseColor } = require('../core/helpers');
const { hierarchyProblem } = require('../core/guards');
const { parseDuration, formatTimestamp } = require('../core/duration');

const MAX_TEMPBAN = 30 * 24 * 60 * 60 * 1000;

function panel({ eyebrow = 'Modération', title, body, fields, footer, color = COLORS.base }) {
  return comp.panel({ eyebrow, title, body, fields, footer, color, humor: false });
}

async function fetchMember(ctx, target) {
  if (target.member) return target.member;
  if (!target.id) return null;
  return ctx.guild.members.fetch(target.id).catch(() => null);
}

function botBelow(ctx, member) {
  const me = ctx.guild.members.me;
  if (!me) return false;
  return member.roles.highest.position >= me.roles.highest.position;
}

const extraMod = [
  {
    name: 'softban',
    category: 'moderation',
    description: 'Bannir puis débannir un membre pour supprimer ses messages',
    usage: '+softban <membre> [raison]',
    userPerms: ['BanMembers'],
    botPerms: ['BanMembers'],
    async execute(ctx) {
      const target = resolveTarget(ctx.message, ctx.args);
      const member = await fetchMember(ctx, target);
      if (!member) return ctx.fail('Membre introuvable', 'Mentionne un membre présent sur le serveur.');

      const problem = hierarchyProblem(ctx.member ?? ctx.author, member, ctx.guild);
      if (problem) return ctx.fail('Hiérarchie insuffisante', problem);
      if (botBelow(ctx, member)) return ctx.fail('Hiérarchie insuffisante', 'Mon rôle est trop bas pour sanctionner ce membre.');

      const reason = target.reason || 'Softban (suppression des messages)';
      try {
        await ctx.guild.members.ban(member.id, { deleteMessageSeconds: 86400, reason: `Softban par ${ctx.author.tag} : ${reason}` });
        await ctx.guild.members.unban(member.id, `Fin du softban : ${reason}`);
      } catch (error) {
        return ctx.fail('Softban impossible', `Discord a refusé l’action.\n\`\`\`${String(error.message).slice(0, 250)}\`\`\``);
      }

      const entry = cases.createCase(ctx.guild, {
        type: 'ban',
        userId: member.id,
        userTag: member.user.tag,
        moderatorId: ctx.author.id,
        moderatorTag: ctx.author.tag,
        reason: `Softban : ${reason}`,
      });

      return ctx.reply(panel({
        title: 'Softban effectué',
        body: `<@${member.id}> a été banni puis débanni : ses messages récents ont été supprimés.`,
        fields: [
          { name: 'Raison', value: cut(reason, 300) },
          { name: 'Cas', value: `#${entry.id}` },
        ],
        color: COLORS.warning,
      }));
    },
  },
  {
    name: 'tempban',
    category: 'moderation',
    description: 'Bannir temporairement un membre',
    usage: '+tempban <membre> <durée> [raison]',
    userPerms: ['BanMembers'],
    botPerms: ['BanMembers'],
    async execute(ctx) {
      const target = resolveTarget(ctx.message, ctx.args);
      const member = await fetchMember(ctx, target);
      if (!member) return ctx.fail('Membre introuvable', 'Mentionne un membre présent sur le serveur.');

      const rest = ctx.args.slice(target.consumed);
      const duration = parseDuration(rest[0]);
      if (!duration) {
        return ctx.fail('Durée manquante', 'Exemple : `+tempban @membre 2h spam`. Durées : `30m`, `2h`, `3j`.');
      }
      if (duration < 60_000 || duration > MAX_TEMPBAN) {
        return ctx.fail('Durée invalide', 'La durée doit être comprise entre 1 minute et 30 jours.');
      }

      const problem = hierarchyProblem(ctx.member ?? ctx.author, member, ctx.guild);
      if (problem) return ctx.fail('Hiérarchie insuffisante', problem);
      if (botBelow(ctx, member)) return ctx.fail('Hiérarchie insuffisante', 'Mon rôle est trop bas pour bannir ce membre.');

      const reason = rest.slice(1).join(' ').trim() || 'Aucune raison fournie';
      const unbanAt = Date.now() + duration;

      try {
        await ctx.guild.members.ban(member.id, { reason: `Bannissement temporaire par ${ctx.author.tag} : ${reason}` });
      } catch (error) {
        return ctx.fail('Bannissement impossible', `Discord a refusé l’action.\n\`\`\`${String(error.message).slice(0, 250)}\`\`\``);
      }

      if (!Array.isArray(ctx.cfg.tempbans)) ctx.cfg.tempbans = [];
      ctx.cfg.tempbans.push({
        userId: member.id,
        userTag: member.user.tag,
        unbanAt,
        reason,
        moderatorId: ctx.author.id,
      });
      db.save();

      const entry = cases.createCase(ctx.guild, {
        type: 'ban',
        userId: member.id,
        userTag: member.user.tag,
        moderatorId: ctx.author.id,
        moderatorTag: ctx.author.tag,
        reason: `Bannissement temporaire : ${reason}`,
        duration,
      });

      return ctx.reply(panel({
        title: 'Bannissement temporaire',
        body: `<@${member.id}> est banni jusqu’au ${formatTimestamp(unbanAt, 'F')}.`,
        fields: [
          { name: 'Fin', value: `<t:${Math.floor(unbanAt / 1000)}:R>` },
          { name: 'Raison', value: cut(reason, 300) },
          { name: 'Cas', value: `#${entry.id}` },
        ],
        color: COLORS.warning,
      }));
    },
  },
  {
    name: 'nuke',
    category: 'moderation',
    description: 'Recréer le salon à l’identique (messages supprimés)',
    usage: '+nuke confirmer',
    userPerms: ['ManageChannels'],
    botPerms: ['ManageChannels'],
    async execute(ctx) {
      if ((ctx.args[0] ?? '').toLowerCase() !== 'confirmer') {
        return ctx.warn('Confirmation requise', 'Le salon va être supprimé puis recréé à l’identique. Tous ses messages seront perdus.', [
          { name: 'Valider', value: '`+nuke confirmer`' },
          { name: 'Salon', value: `<#${ctx.channel.id}>` },
        ]);
      }

      let cloned;
      try {
        cloned = await ctx.channel.clone({ reason: `Nuke par ${ctx.author.tag}` });
        await cloned.setPosition(ctx.channel.position).catch(() => null);
        await ctx.channel.delete(`Nuke par ${ctx.author.tag}`);
      } catch (error) {
        return ctx.fail('Nuke impossible', `Discord a refusé l’action.\n\`\`\`${String(error.message).slice(0, 250)}\`\`\``);
      }

      await cloned
        .send(comp.payload(panel({
          title: 'Salon recréé',
          body: `Ce salon a été recréé à l’identique par <@${ctx.author.id}>.`,
          fields: [{ name: 'Salon d’origine', value: cut(ctx.channel.name ?? 'inconnu', 80) }],
          footer: 'Nuke · tous les anciens messages sont perdus',
        })))
        .catch(() => null);
      return null;
    },
  },
  {
    name: 'setnick',
    category: 'moderation',
    description: 'Changer le pseudonyme d’un membre',
    usage: '+setnick <membre> <pseudo>',
    userPerms: ['ManageNicknames'],
    botPerms: ['ManageNicknames'],
    async execute(ctx) {
      const target = resolveTarget(ctx.message, ctx.args);
      const member = await fetchMember(ctx, target);
      if (!member) return ctx.fail('Membre introuvable', 'Mentionne un membre valide.');
      if (member.id === ctx.guild.members.me?.id) return ctx.fail('Action refusée', 'Je ne peux pas changer mon propre pseudo.');
      const problem = hierarchyProblem(ctx.member ?? ctx.author, member, ctx.guild);
      if (problem) return ctx.fail('Hiérarchie insuffisante', problem);
      if (botBelow(ctx, member)) return ctx.fail('Hiérarchie insuffisante', 'Mon rôle est trop bas pour renommer ce membre.');

      const nickname = ctx.args.slice(target.consumed).join(' ').trim();
      if (!nickname) return ctx.fail('Pseudo manquant', 'Exemple : `+setnick @membre NouveauPseudo`.');
      if (nickname.length > 32) return ctx.fail('Pseudo trop long', 'Discord limite les pseudos à 32 caractères.');

      try {
        await member.setNickname(nickname, `Par ${ctx.author.tag}`);
      } catch (error) {
        return ctx.fail('Renommage impossible', `Discord a refusé l’action.\n\`\`\`${String(error.message).slice(0, 250)}\`\`\``);
      }
      return ctx.reply(panel({
        title: 'Pseudo modifié',
        body: `<@${member.id}> s’appelle maintenant **${cut(nickname, 60)}**.`,
        color: COLORS.success,
      }));
    },
  },
  {
    name: 'resetnick',
    category: 'moderation',
    description: 'Retirer le pseudonyme d’un membre',
    usage: '+resetnick <membre>',
    userPerms: ['ManageNicknames'],
    botPerms: ['ManageNicknames'],
    async execute(ctx) {
      const target = resolveTarget(ctx.message, ctx.args);
      const member = await fetchMember(ctx, target);
      if (!member) return ctx.fail('Membre introuvable', 'Mentionne un membre valide.');
      const problem = hierarchyProblem(ctx.member ?? ctx.author, member, ctx.guild);
      if (problem) return ctx.fail('Hiérarchie insuffisante', problem);
      if (botBelow(ctx, member)) return ctx.fail('Hiérarchie insuffisante', 'Mon rôle est trop bas pour renommer ce membre.');

      try {
        await member.setNickname(null, `Par ${ctx.author.tag}`);
      } catch (error) {
        return ctx.fail('Réinitialisation impossible', `Discord a refusé l’action.\n\`\`\`${String(error.message).slice(0, 250)}\`\`\``);
      }
      return ctx.reply(panel({
        title: 'Pseudo réinitialisé',
        body: `<@${member.id}> retrouve son pseudo Discord d’origine.`,
        color: COLORS.success,
      }));
    },
  },
  {
    name: 'topic',
    category: 'moderation',
    description: 'Changer le sujet du salon',
    usage: '+topic <nouveau sujet>',
    userPerms: ['ManageChannels'],
    botPerms: ['ManageChannels'],
    async execute(ctx) {
      if (typeof ctx.channel.setTopic !== 'function') {
        return ctx.fail('Salon incompatible', 'Ce salon n’a pas de sujet modifiable.');
      }
      const text = ctx.rawArgs.trim();
      if (!text) {
        return ctx.info('Sujet du salon', ctx.channel.topic ? cut(ctx.channel.topic, 1000) : 'Aucun sujet défini.', [
          { name: 'Changer', value: '`+topic <nouveau sujet>`' },
        ]);
      }
      if (text.length > 1024) return ctx.fail('Sujet trop long', 'Discord limite le sujet à 1024 caractères.');
      try {
        await ctx.channel.setTopic(text, `Par ${ctx.author.tag}`);
      } catch (error) {
        return ctx.fail('Modification impossible', `Discord a refusé l’action.\n\`\`\`${String(error.message).slice(0, 250)}\`\`\``);
      }
      return ctx.reply(panel({
        title: 'Sujet modifié',
        body: cut(text, 500),
        fields: [{ name: 'Salon', value: `<#${ctx.channel.id}>` }],
        color: COLORS.success,
      }));
    },
  },
  {
    name: 'rolecolor',
    category: 'administration',
    description: 'Changer la couleur d’un rôle',
    usage: '+rolecolor <rôle> <#RRGGBB>',
    userPerms: ['ManageRoles'],
    botPerms: ['ManageRoles'],
    async execute(ctx) {
      const resolved = resolveRole(ctx.message, ctx.args);
      const role = resolved.role;
      if (!role) return ctx.fail('Rôle introuvable', 'Mentionne un rôle : `+rolecolor @Rôle #7c3aed`.');
      if (role.id === ctx.guild.id) return ctx.fail('Action refusée', 'Le rôle @everyone ne peut pas changer de couleur.');
      if (role.position >= ctx.guild.members.me.roles.highest.position) return ctx.fail('Hiérarchie insuffisante', 'Mon rôle est trop bas pour modifier ce rôle.');
      const color = parseColor(ctx.args[resolved.consumed]);
      if (color === null) return ctx.fail('Couleur invalide', 'Utilise un code hexadécimal : `+rolecolor @Rôle #7c3aed`.');
      try {
        await role.setColor(color, `Par ${ctx.author.tag}`);
      } catch (error) {
        return ctx.fail('Modification impossible', `Discord a refusé l’action.\n\`\`\`${String(error.message).slice(0, 250)}\`\`\``);
      }
      return ctx.reply(panel({
        title: 'Couleur modifiée',
        body: `Le rôle <@&${role.id}> est maintenant en \`#${color.toString(16).padStart(6, '0').toUpperCase()}\`.`,
        color: color || COLORS.base,
        footer: 'Administration',
      }));
    },
  },
  {
    name: 'rolename',
    category: 'administration',
    description: 'Renommer un rôle',
    usage: '+rolename <rôle> <nouveau nom>',
    userPerms: ['ManageRoles'],
    botPerms: ['ManageRoles'],
    async execute(ctx) {
      const resolved = resolveRole(ctx.message, ctx.args);
      const role = resolved.role;
      if (!role) return ctx.fail('Rôle introuvable', 'Mentionne un rôle : `+rolename @Rôle NouveauNom`.');
      if (role.id === ctx.guild.id) return ctx.fail('Action refusée', 'Le rôle @everyone ne peut pas être renommé.');
      if (role.position >= ctx.guild.members.me.roles.highest.position) return ctx.fail('Hiérarchie insuffisante', 'Mon rôle est trop bas pour modifier ce rôle.');
      const name = ctx.args.slice(resolved.consumed).join(' ').trim();
      if (!name) return ctx.fail('Nom manquant', 'Exemple : `+rolename @Rôle NouveauNom`.');
      if (name.length > 100) return ctx.fail('Nom trop long', 'Discord limite les noms de rôle à 100 caractères.');
      try {
        await role.setName(name, `Par ${ctx.author.tag}`);
      } catch (error) {
        return ctx.fail('Modification impossible', `Discord a refusé l’action.\n\`\`\`${String(error.message).slice(0, 250)}\`\`\``);
      }
      return ctx.reply(panel({
        title: 'Rôle renommé',
        body: `<@&${role.id}> s’appelle maintenant **${cut(name, 80)}**.`,
        color: COLORS.success,
        footer: 'Administration',
      }));
    },
  },
  {
    name: 'stealemoji',
    category: 'administration',
    description: 'Ajouter un emoji depuis un emoji Discord ou un lien',
    usage: '+stealemoji <emoji ou lien> [nom]',
    userPerms: ['ManageEmojisAndStickers'],
    botPerms: ['ManageEmojisAndStickers'],
    async execute(ctx) {
      const raw = ctx.rawArgs.trim();
      if (!raw) return ctx.fail('Emoji manquant', 'Exemple : `+stealemoji <:nom:123456789> monemoji` ou `+stealemoji https://exemple.fr/image.png monemoji`.');
      const custom = raw.match(/<(a?):([a-zA-Z0-9_]+):(\d+)>/);
      let url;
      let fallbackName;
      let explicitName = null;

      if (custom) {
        const [, animated, name, id] = custom;
        url = `https://cdn.discordapp.com/emojis/${id}.${animated ? 'gif' : 'png'}?size=128`;
        fallbackName = name;
        const after = raw.slice(raw.indexOf(custom[0]) + custom[0].length).trim().split(/\s+/)[0];
        if (after) explicitName = after;
      } else {
        const parts = raw.split(/\s+/);
        url = parts[0];
        if (parts[1]) explicitName = parts[1];
        const fileName = url.split('/').pop()?.split('?')[0]?.replace(/\.[a-z0-9]+$/i, '') ?? 'emoji';
        fallbackName = fileName;
      }

      if (!/^https?:\/\//i.test(url)) return ctx.fail('Source invalide', 'Donne un emoji Discord ou un lien direct vers une image.');
      const name = (explicitName || fallbackName || 'emoji').replace(/[^a-zA-Z0-9_]/g, '_').replace(/^_+|_+$/g, '').slice(0, 32);
      if (name.length < 2) return ctx.fail('Nom invalide', 'Le nom doit contenir au moins 2 lettres, chiffres ou underscores.');

      let created;
      try {
        created = await ctx.guild.emojis.create({ attachment: url, name, reason: `Ajouté par ${ctx.author.tag}` });
      } catch (error) {
        return ctx.fail('Ajout impossible', `Discord a refusé l’emoji.\n\`\`\`${String(error.message).slice(0, 250)}\`\`\``);
      }
      return ctx.reply(panel({
        title: 'Emoji ajouté',
        body: `${created} **${created.name}** a été ajouté au serveur.`,
        fields: [{ name: 'Identifiant', value: `\`${created.id}\`` }],
        color: COLORS.success,
        footer: 'Administration',
      }));
    },
  },
  {
    name: 'emojirename',
    category: 'administration',
    description: 'Renommer un emoji du serveur',
    usage: '+emojirename <emoji> <nouveau nom>',
    userPerms: ['ManageEmojisAndStickers'],
    botPerms: ['ManageEmojisAndStickers'],
    async execute(ctx) {
      const first = ctx.args[0] ?? '';
      let emoji = null;
      let nameIndex = 1;
      const custom = first.match(/^<(a?):([a-zA-Z0-9_]+):(\d+)>$/);
      if (custom) {
        emoji = ctx.guild.emojis.cache.get(custom[3]) ?? null;
      } else {
        const match = first.match(/^:?([a-zA-Z0-9_]+):?$/);
        if (match) emoji = ctx.guild.emojis.cache.find((entry) => entry.name === match[1]) ?? null;
      }
      if (!emoji) return ctx.fail('Emoji introuvable', 'Exemple : `+emojirename :monemoji: nouveau_nom`.');
      const name = ctx.args.slice(nameIndex).join(' ').trim();
      if (!/^[a-zA-Z0-9_]{2,32}$/.test(name)) return ctx.fail('Nom invalide', 'Utilise 2 à 32 lettres, chiffres ou underscores.');
      try {
        await emoji.setName(name, `Par ${ctx.author.tag}`);
      } catch (error) {
        return ctx.fail('Renommage impossible', `Discord a refusé l’action.\n\`\`\`${String(error.message).slice(0, 250)}\`\`\``);
      }
      return ctx.reply(panel({
        title: 'Emoji renommé',
        body: `${emoji} s’appelle maintenant **${emoji.name}**.`,
        color: COLORS.success,
        footer: 'Administration',
      }));
    },
  },
  {
    name: 'disconnect',
    category: 'moderation',
    description: 'Déconnecter un membre d’un salon vocal',
    usage: '+disconnect <membre> [raison]',
    userPerms: ['MoveMembers'],
    botPerms: ['MoveMembers'],
    async execute(ctx) {
      const target = resolveTarget(ctx.message, ctx.args);
      const member = await fetchMember(ctx, target);
      if (!member) return ctx.fail('Membre introuvable', 'Mentionne un membre valide.');
      if (member.id === ctx.guild.members.me?.id) return ctx.fail('Action refusée', 'Utilise `+stop` pour me déconnecter du vocal.');
      if (!member.voice?.channelId) return ctx.fail('Membre absent du vocal', 'Ce membre n’est pas connecté à un salon vocal.');
      const reason = target.reason || `Par ${ctx.author.tag}`;
      try {
        await member.voice.disconnect(reason);
      } catch (error) {
        return ctx.fail('Déconnexion impossible', `Discord a refusé l’action.\n\`\`\`${String(error.message).slice(0, 250)}\`\`\``);
      }
      return ctx.reply(panel({
        title: 'Membre déconnecté',
        body: `<@${member.id}> a été déconnecté de <#${member.voice.channelId ?? 'vocal'}>.`,
        color: COLORS.success,
      }));
    },
  },
  {
    name: 'deafen',
    category: 'moderation',
    description: 'Rendre un membre sourd dans le vocal',
    usage: '+deafen <membre> [raison]',
    userPerms: ['DeafenMembers'],
    botPerms: ['DeafenMembers'],
    async execute(ctx) {
      const target = resolveTarget(ctx.message, ctx.args);
      const member = await fetchMember(ctx, target);
      if (!member) return ctx.fail('Membre introuvable', 'Mentionne un membre valide.');
      if (member.id === ctx.guild.members.me?.id) return ctx.fail('Action refusée', 'Je ne peux pas m’assourdir moi-même.');
      if (!member.voice?.channelId) return ctx.fail('Membre absent du vocal', 'Ce membre n’est pas connecté à un salon vocal.');
      const reason = target.reason || `Par ${ctx.author.tag}`;
      try {
        await member.voice.setDeaf(true, reason);
      } catch (error) {
        return ctx.fail('Action impossible', `Discord a refusé l’action.\n\`\`\`${String(error.message).slice(0, 250)}\`\`\``);
      }
      return ctx.reply(panel({ title: 'Membre assourdi', body: `<@${member.id}> ne peut plus entendre le vocal.`, color: COLORS.success }));
    },
  },
  {
    name: 'undeafen',
    category: 'moderation',
    description: 'Remettre le son d’un membre dans le vocal',
    usage: '+undeafen <membre> [raison]',
    userPerms: ['DeafenMembers'],
    botPerms: ['DeafenMembers'],
    async execute(ctx) {
      const target = resolveTarget(ctx.message, ctx.args);
      const member = await fetchMember(ctx, target);
      if (!member) return ctx.fail('Membre introuvable', 'Mentionne un membre valide.');
      if (!member.voice?.channelId) return ctx.fail('Membre absent du vocal', 'Ce membre n’est pas connecté à un salon vocal.');
      const reason = target.reason || `Par ${ctx.author.tag}`;
      try {
        await member.voice.setDeaf(false, reason);
      } catch (error) {
        return ctx.fail('Action impossible', `Discord a refusé l’action.\n\`\`\`${String(error.message).slice(0, 250)}\`\`\``);
      }
      return ctx.reply(panel({ title: 'Son rétabli', body: `<@${member.id}> peut de nouveau entendre le vocal.`, color: COLORS.success }));
    },
  },
  {
    name: 'clonechannel',
    category: 'moderation',
    description: 'Cloner un salon avec ses permissions',
    usage: '+clonechannel [salon]',
    userPerms: ['ManageChannels'],
    botPerms: ['ManageChannels'],
    async execute(ctx) {
      const channel = resolveChannel(ctx.message, ctx.args[0]) ?? ctx.channel;
      if (typeof channel.clone !== 'function') return ctx.fail('Salon incompatible', 'Ce salon ne peut pas être cloné.');
      let cloned;
      try {
        cloned = await channel.clone({ reason: `Cloné par ${ctx.author.tag}` });
      } catch (error) {
        return ctx.fail('Clonage impossible', `Discord a refusé l’action.\n\`\`\`${String(error.message).slice(0, 250)}\`\`\``);
      }
      return ctx.reply(panel({
        title: 'Salon cloné',
        body: `<#${channel.id}> a été copié en <#${cloned.id}>.`,
        fields: [{ name: 'Nouveau salon', value: `<#${cloned.id}>` }],
        color: COLORS.success,
      }));
    },
  },
  {
    name: 'pin',
    category: 'moderation',
    description: 'Épingler un message',
    usage: '+pin [id du message] (ou en répondant au message)',
    userPerms: ['ManageMessages'],
    botPerms: ['ManageMessages', 'ReadMessageHistory'],
    async execute(ctx) {
      const referenceId = ctx.message.reference?.messageId;
      const id = referenceId ?? (ctx.args[0] ? stripId(ctx.args[0]) : null);
      if (!id) return ctx.fail('Message manquant', 'Réponds au message avec `+pin` ou donne son identifiant.');
      const message = await ctx.channel.messages.fetch(id).catch(() => null);
      if (!message) return ctx.fail('Message introuvable', 'Ce message n’existe pas dans ce salon.');
      if (message.pinned) return ctx.info('Déjà épinglé', 'Ce message est déjà épinglé dans le salon.');
      try {
        await message.pin(`Épinglé par ${ctx.author.tag}`);
      } catch (error) {
        return ctx.fail('Épinglage impossible', `Discord a refusé l’action.\n\`\`\`${String(error.message).slice(0, 250)}\`\`\``);
      }
      return ctx.reply(panel({
        title: 'Message épinglé',
        body: `Message de <@${message.author.id}> épinglé dans <#${ctx.channel.id}>.`,
        fields: [{ name: 'Aperçu', value: cut(message.content || '(sans texte)', 200) }],
        color: COLORS.success,
      }));
    },
  },
  {
    name: 'unpin',
    category: 'moderation',
    description: 'Désépingler un message',
    usage: '+unpin [id du message] (ou en répondant au message)',
    userPerms: ['ManageMessages'],
    botPerms: ['ManageMessages', 'ReadMessageHistory'],
    async execute(ctx) {
      const referenceId = ctx.message.reference?.messageId;
      const id = referenceId ?? (ctx.args[0] ? stripId(ctx.args[0]) : null);
      let message = null;
      if (id) {
        message = await ctx.channel.messages.fetch(id).catch(() => null);
      } else {
        const pinned = await ctx.channel.messages.fetchPinned().catch(() => null);
        message = pinned?.first?.() ?? null;
      }
      if (!message) return ctx.fail('Message introuvable', 'Aucun message épinglé à désépingler.');
      if (!message.pinned) return ctx.info('Pas épinglé', 'Ce message n’est pas épinglé.');
      try {
        await message.unpin(`Désépinglé par ${ctx.author.tag}`);
      } catch (error) {
        return ctx.fail('Désépinglage impossible', `Discord a refusé l’action.\n\`\`\`${String(error.message).slice(0, 250)}\`\`\``);
      }
      return ctx.reply(panel({
        title: 'Message désépinglé',
        body: `Message de <@${message.author.id}> retiré des épinglés.`,
        color: COLORS.success,
      }));
    },
  },
  {
    name: 'purgeuser',
    category: 'moderation',
    description: 'Supprimer les messages récents d’un membre',
    usage: '+purgeuser <membre> [nombre]',
    userPerms: ['ManageMessages'],
    botPerms: ['ManageMessages', 'ReadMessageHistory'],
    async execute(ctx) {
      const target = resolveTarget(ctx.message, ctx.args);
      if (!target.id) return ctx.fail('Membre introuvable', 'Mentionne un membre : `+purgeuser @membre 50`.');
      const rest = ctx.args.slice(target.consumed);
      const amount = Math.min(100, Math.max(1, Number.parseInt(rest[0], 10) || 50));
      const fetched = await ctx.channel.messages.fetch({ limit: amount }).catch(() => null);
      if (!fetched?.size) return ctx.fail('Aucun message', 'Aucun message récent à analyser.');
      const matches = fetched.filter((message) => message.author.id === target.id);
      if (!matches.size) return ctx.fail('Aucun message', `<@${target.id}> n’a écrit aucun des ${fetched.size} derniers messages.`);
      const deleted = await ctx.channel.bulkDelete(matches, true).catch((error) => ({ error }));
      if (deleted?.error) return ctx.fail('Suppression impossible', `Discord a refusé l’action.\n\`\`\`${String(deleted.error.message).slice(0, 250)}\`\`\``);
      return ctx.reply(panel({
        title: 'Messages supprimés',
        body: `${deleted.size} message(s) de <@${target.id}> supprimé(s) dans <#${ctx.channel.id}>.`,
        fields: [{ name: 'Analysés', value: `${fetched.size}` }],
        color: COLORS.success,
      }));
    },
  },
  {
    name: 'seticon',
    category: 'administration',
    description: 'Changer l’icône du serveur',
    usage: '+seticon <lien de l’image>',
    userPerms: ['ManageGuild'],
    botPerms: ['ManageGuild'],
    async execute(ctx) {
      const url = (ctx.args[0] ?? '').trim();
      if (!url) return ctx.info('Icône du serveur', 'Donne un lien direct vers une image : `+seticon https://exemple.fr/logo.png`.');
      if (!/^https?:\/\/\S+$/i.test(url)) return ctx.fail('Lien invalide', 'Le lien doit commencer par `http://` ou `https://`.');
      try {
        await ctx.guild.setIcon(url, `Par ${ctx.author.tag}`);
      } catch (error) {
        return ctx.fail('Modification impossible', `Discord a refusé l’image.\n\`\`\`${String(error.message).slice(0, 250)}\`\`\``);
      }
      return ctx.reply(panel({
        title: 'Icône modifiée',
        body: 'L’icône du serveur a été mise à jour.',
        color: COLORS.success,
        footer: 'Administration',
      }));
    },
  },
];

module.exports = extraMod;
