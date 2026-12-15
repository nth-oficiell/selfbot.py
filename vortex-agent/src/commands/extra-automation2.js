'use strict';

// Automatisations : MP de bienvenue, boosts, réactions auto, commandes
// personnalisées, fils auto, anniversaires, sticky et compteur de membres.
const db = require('../core/database');
const comp = require('../core/components');
const { COLORS } = require('../core/constants');
const { cut, resolveChannel, resolveRole, resolveTarget } = require('../core/helpers');
const aliases = require('../core/aliases');
const kit = require('../core/extraKit');

const { panel, booleanArg, state } = kit;

const NAME_PATTERN = /^[a-z0-9_-]{1,24}$/;
const MAX_CUSTOM = 50;
const MAX_REACTIONS = 25;

function ensureJoinDm(ctx) {
  if (!ctx.cfg.joinDm) ctx.cfg.joinDm = { enabled: false, message: 'Bienvenue {user} sur {server} !' };
  return ctx.cfg.joinDm;
}

function ensureBoost(ctx) {
  if (!ctx.cfg.boostMessage) ctx.cfg.boostMessage = { enabled: false, channelId: null, message: '{user} vient de booster {server} ! Merci !' };
  return ctx.cfg.boostMessage;
}

function ensureThreads(ctx) {
  if (!ctx.cfg.autoThread) ctx.cfg.autoThread = { enabled: false, channels: [] };
  if (!Array.isArray(ctx.cfg.autoThread.channels)) ctx.cfg.autoThread.channels = [];
  return ctx.cfg.autoThread;
}

function reactions(ctx) {
  if (!Array.isArray(ctx.cfg.autoReactions)) ctx.cfg.autoReactions = [];
  return ctx.cfg.autoReactions;
}

function customCommands(ctx) {
  if (!Array.isArray(ctx.cfg.customCommands)) ctx.cfg.customCommands = [];
  return ctx.cfg.customCommands;
}

function stickies(ctx) {
  if (!Array.isArray(ctx.cfg.stickies)) ctx.cfg.stickies = [];
  return ctx.cfg.stickies;
}

function birthdaySettings(ctx) {
  if (!ctx.cfg.birthdays) ctx.cfg.birthdays = { enabled: false, channelId: null, entries: [] };
  if (!Array.isArray(ctx.cfg.birthdays.entries)) ctx.cfg.birthdays.entries = [];
  return ctx.cfg.birthdays;
}

function parseBirthday(input) {
  const match = String(input ?? '').trim().match(/^(\d{1,2})[/\-.](\d{1,2})$/);
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12 || day < 1) return null;
  const maxDay = new Date(Date.UTC(2024, month, 0)).getUTCDate();
  if (day > maxDay) return null;
  return { day, month };
}

function nextBirthday(day, month) {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let next = new Date(now.getFullYear(), month - 1, day);
  if (next < start) next = new Date(now.getFullYear() + 1, month - 1, day);
  return next.getTime();
}

function messageAfter(rawArgs, commandWord) {
  return String(rawArgs ?? '').trim().replace(new RegExp(`^${commandWord}\\s+`, 'i'), '').trim();
}

const commands = [
  {
    name: 'joindm',
    category: 'automation',
    description: 'Envoyer un message privé automatique aux nouveaux membres',
    usage: '+joindm <on|off|message <texte>|reset|status>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const settings = ensureJoinDm(ctx);
      const sub = (ctx.args[0] ?? '').toLowerCase();
      if (!sub || sub === 'status') {
        return ctx.reply(panel({
          title: 'Message privé de bienvenue',
          fields: [
            { name: 'État', value: state(settings.enabled) },
            { name: 'Message', value: cut(settings.message, 800) },
            { name: 'Variables', value: '`{user}`, `{username}`, `{server}`, `{membercount}`' },
          ],
        }));
      }
      if (['on', 'off'].includes(sub)) {
        settings.enabled = sub === 'on';
        db.save();
        return ctx.ok(`Message privé ${settings.enabled ? 'activé' : 'désactivé'}`, settings.enabled ? 'Chaque nouvel arrivant recevra ce message en privé.' : 'Plus de message privé automatique.');
      }
      if (sub === 'message') {
        const text = messageAfter(ctx.rawArgs, 'message');
        if (!text) return ctx.fail('Message vide', 'Exemple : `+joindm message Bienvenue {user} sur {server} !`');
        settings.message = cut(text, 1500);
        db.save();
        return ctx.ok('Message enregistré', cut(text, 500));
      }
      if (sub === 'reset') {
        settings.message = 'Bienvenue {user} sur {server} !';
        db.save();
        return ctx.ok('Message réinitialisé', settings.message);
      }
      return ctx.fail('Action inconnue', 'Utilise `on`, `off`, `message`, `reset` ou `status`.');
    },
  },
  {
    name: 'boostmsg',
    category: 'automation',
    description: 'Annoncer automatiquement les boosts du serveur',
    usage: '+boostmsg <on|off|channel <#salon|off>|message <texte>|reset|status>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const settings = ensureBoost(ctx);
      const sub = (ctx.args[0] ?? '').toLowerCase();
      if (!sub || sub === 'status') {
        return ctx.reply(panel({
          title: 'Annonce des boosts',
          fields: [
            { name: 'État', value: state(settings.enabled) },
            { name: 'Salon', value: settings.channelId ? `<#${settings.channelId}>` : 'Salon système du serveur' },
            { name: 'Message', value: cut(settings.message, 700) },
            { name: 'Variables', value: '`{user}`, `{username}`, `{server}`, `{membercount}`' },
          ],
        }));
      }
      if (['on', 'off'].includes(sub)) {
        settings.enabled = sub === 'on';
        db.save();
        return ctx.ok(`Annonce des boosts ${settings.enabled ? 'activée' : 'désactivée'}`, settings.enabled ? 'Un message sera envoyé à chaque nouveau boost.' : 'Les boosts ne seront plus annoncés.');
      }
      if (sub === 'channel') {
        if (['off', 'aucun'].includes((ctx.args[1] ?? '').toLowerCase())) {
          settings.channelId = null;
          db.save();
          return ctx.ok('Salon retiré', 'Les annonces utiliseront le salon système du serveur.');
        }
        const channel = resolveChannel(ctx.message, ctx.args[1]);
        if (!channel) return ctx.fail('Salon introuvable', 'Mentionne un salon textuel ou écris `off`.');
        settings.channelId = channel.id;
        db.save();
        return ctx.ok('Salon défini', `Les annonces de boost iront dans <#${channel.id}>.`);
      }
      if (sub === 'message') {
        const text = messageAfter(ctx.rawArgs, 'message');
        if (!text) return ctx.fail('Message vide', 'Exemple : `+boostmsg message Merci {user} pour le boost de {server} !`');
        settings.message = cut(text, 1500);
        db.save();
        return ctx.ok('Message enregistré', cut(text, 500));
      }
      if (sub === 'reset') {
        settings.message = '{user} vient de booster {server} ! Merci !';
        db.save();
        return ctx.ok('Message réinitialisé', settings.message);
      }
      return ctx.fail('Action inconnue', 'Utilise `on`, `off`, `channel`, `message`, `reset` ou `status`.');
    },
  },
  {
    name: 'reactadd',
    category: 'automation',
    description: 'Ajouter une réaction automatique aux nouveaux messages',
    usage: '+reactadd <emoji> [#salon]',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const emoji = (ctx.args[0] ?? '').trim();
      if (!emoji) return ctx.fail('Émoji manquant', 'Exemple : `+reactadd ✅` ou `+reactadd 🔥 #annonces`.');
      let channelId = null;
      if (ctx.args[1]) {
        const channel = resolveChannel(ctx.message, ctx.args[1]);
        if (!channel) return ctx.fail('Salon introuvable', 'Mentionne un salon textuel ou ne précise rien pour tous les salons.');
        channelId = channel.id;
      }
      const list = reactions(ctx);
      if (list.length >= MAX_REACTIONS) return ctx.fail('Limite atteinte', `Maximum ${MAX_REACTIONS} réactions automatiques.`);
      if (list.some((entry) => entry.emoji === emoji && (entry.channelId ?? null) === channelId)) {
        return ctx.info('Déjà configurée', `Cette réaction automatique existe déjà pour ${channelId ? `<#${channelId}>` : 'tous les salons'}.`);
      }
      const id = (ctx.cfg.autoReactCounter ?? Math.max(0, ...list.map((entry) => entry.id ?? 0))) + 1;
      ctx.cfg.autoReactCounter = id;
      list.push({ id, emoji, channelId });
      db.save();
      return ctx.ok('Réaction automatique ajoutée', `${emoji} sera ajouté aux nouveaux messages ${channelId ? `dans <#${channelId}>` : 'de tous les salons'}.`, [
        { name: 'Identifiant', value: `#${id}` },
      ]);
    },
  },
  {
    name: 'reactremove',
    category: 'automation',
    description: 'Retirer une réaction automatique',
    usage: '+reactremove <id|emoji>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const query = (ctx.args[0] ?? '').trim();
      if (!query) return ctx.fail('Identifiant manquant', 'Donne le numéro ou l’emoji à retirer. Voir `+reactlist`.');
      const list = reactions(ctx);
      const id = Number.parseInt(query.replace('#', ''), 10);
      const entry = list.find((item) => item.id === id) ?? list.find((item) => item.emoji === query);
      if (!entry) return ctx.fail('Introuvable', `Aucune réaction automatique ne correspond à **${cut(query, 40)}**.`);
      ctx.cfg.autoReactions = list.filter((item) => item !== entry);
      db.save();
      return ctx.ok('Réaction automatique retirée', `${entry.emoji} (${entry.channelId ? `<#${entry.channelId}>` : 'tous les salons'}).`);
    },
  },
  {
    name: 'reactlist',
    category: 'automation',
    description: 'Lister les réactions automatiques du serveur',
    usage: '+reactlist',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const list = reactions(ctx);
      if (!list.length) return ctx.info('Aucune réaction automatique', 'Ajoute-en une avec `+reactadd ✅`.');
      return ctx.reply(panel({
        title: 'Réactions automatiques',
        body: list.map((entry) => `**#${entry.id}** ${entry.emoji} ${comp.note(`· ${entry.channelId ? `<#${entry.channelId}>` : 'tous les salons'}`)}`).join('\n'),
        fields: [{ name: 'Total', value: `${list.length}` }],
      }));
    },
  },
  {
    name: 'reactclear',
    category: 'automation',
    description: 'Supprimer toutes les réactions automatiques',
    usage: '+reactclear',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const list = reactions(ctx);
      if (!list.length) return ctx.info('Rien à supprimer', 'La liste est déjà vide.');
      ctx.cfg.autoReactions = [];
      db.save();
      return ctx.ok('Réactions automatiques effacées', `${list.length} entrée(s) supprimée(s).`);
    },
  },
  {
    name: 'customadd',
    category: 'automation',
    description: 'Créer une commande personnalisée en texte',
    usage: '+customadd <nom> | <réponse>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const source = String(ctx.rawArgs ?? '').trim();
      const separator = source.indexOf('|');
      if (separator < 0) return ctx.fail('Format invalide', 'Exemple : `+customadd regles | Lis les règles dans #regles.`');
      const name = source.slice(0, separator).trim().toLowerCase();
      const response = cut(source.slice(separator + 1).trim(), 1500);
      if (!NAME_PATTERN.test(name)) return ctx.fail('Nom invalide', 'Utilise 1 à 24 lettres minuscules, chiffres, tirets ou tirets bas.');
      if (!response) return ctx.fail('Réponse vide', 'Écris le texte après le `|`.');
      if (ctx.client?.commands?.has?.(name) || aliases.MAP[name]) return ctx.fail('Nom réservé', `\`${name}\` est déjà une commande du bot.`);
      const list = customCommands(ctx);
      if (list.some((entry) => entry.name === name)) return ctx.fail('Nom déjà utilisé', `La commande \`+${name}\` existe déjà. Utilise \`+customedit ${name} | <texte>\`.`);
      if (list.length >= MAX_CUSTOM) return ctx.fail('Limite atteinte', `Maximum ${MAX_CUSTOM} commandes personnalisées.`);
      list.push({ name, response, authorId: ctx.author.id, createdAt: Date.now(), updatedAt: Date.now() });
      db.save();
      return ctx.ok('Commande personnalisée créée', `\`+${name}\` est prête.`, [
        { name: 'Nom', value: `\`+${name}\`` },
        { name: 'Réponse', value: cut(response, 400) },
        { name: 'Variables', value: '`{user}`, `{username}`, `{server}`, `{membercount}`, `{args}`' },
      ]);
    },
  },
  {
    name: 'customedit',
    category: 'automation',
    description: 'Modifier la réponse d’une commande personnalisée',
    usage: '+customedit <nom> | <nouvelle réponse>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const source = String(ctx.rawArgs ?? '').trim();
      const separator = source.indexOf('|');
      if (separator < 0) return ctx.fail('Format invalide', 'Exemple : `+customedit regles | Nouveau texte.`');
      const name = source.slice(0, separator).trim().toLowerCase();
      const response = cut(source.slice(separator + 1).trim(), 1500);
      if (!response) return ctx.fail('Réponse vide', 'Écris le nouveau texte après le `|`.');
      const entry = customCommands(ctx).find((item) => item.name === name);
      if (!entry) return ctx.fail('Introuvable', `Aucune commande personnalisée nommée \`${name}\`.`);
      entry.response = response;
      entry.updatedAt = Date.now();
      db.save();
      return ctx.ok('Commande personnalisée modifiée', `\`+${name}\` a une nouvelle réponse.`, [
        { name: 'Réponse', value: cut(response, 400) },
      ]);
    },
  },
  {
    name: 'customremove',
    category: 'automation',
    description: 'Supprimer une commande personnalisée',
    usage: '+customremove <nom>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const name = (ctx.args[0] ?? '').trim().toLowerCase();
      if (!name) return ctx.fail('Nom manquant', 'Donne le nom de la commande à supprimer.');
      const list = customCommands(ctx);
      const entry = list.find((item) => item.name === name);
      if (!entry) return ctx.fail('Introuvable', `Aucune commande personnalisée nommée \`${name}\`.`);
      ctx.cfg.customCommands = list.filter((item) => item !== entry);
      db.save();
      return ctx.ok('Commande personnalisée supprimée', `\`+${name}\` a été retirée.`);
    },
  },
  {
    name: 'customlist',
    category: 'automation',
    description: 'Lister les commandes personnalisées du serveur',
    usage: '+customlist',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const list = customCommands(ctx);
      if (!list.length) return ctx.info('Aucune commande personnalisée', 'Crée-en une avec `+customadd <nom> | <réponse>`.');
      return ctx.reply(panel({
        title: 'Commandes personnalisées',
        body: list.slice(0, 30).map((entry) => `- \`+${entry.name}\` ${comp.note(`· ${cut(entry.response, 80)}`)}`).join('\n'),
        fields: [{ name: 'Total', value: `${list.length} sur ${MAX_CUSTOM}` }],
      }));
    },
  },
  {
    name: 'customshow',
    category: 'automation',
    description: 'Afficher la réponse complète d’une commande personnalisée',
    usage: '+customshow <nom>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const name = (ctx.args[0] ?? '').trim().toLowerCase();
      if (!name) return ctx.fail('Nom manquant', 'Exemple : `+customshow regles`.');
      const entry = customCommands(ctx).find((item) => item.name === name);
      if (!entry) return ctx.fail('Introuvable', `Aucune commande personnalisée nommée \`${cut(name, 30)}\`.`);
      return ctx.reply(panel({
        title: `Commande +${entry.name}`,
        body: entry.response,
        fields: [
          { name: 'Créée', value: entry.createdAt ? `<t:${Math.floor(entry.createdAt / 1000)}:R>` : 'Inconnue' },
          { name: 'Modifiée', value: entry.updatedAt ? `<t:${Math.floor(entry.updatedAt / 1000)}:R>` : 'Inconnue' },
          { name: 'Utilisation', value: `\`+${entry.name}\`` },
        ],
      }));
    },
  },
  {
    name: 'autopublish',
    category: 'automation',
    description: 'Publier automatiquement les messages des salons d’annonces',
    usage: '+autopublish <on|off|status>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const sub = (ctx.args[0] ?? '').toLowerCase();
      if (!sub || sub === 'status') return ctx.info('Publication automatique', `État : ${state(ctx.cfg.autoPublish)}.`);
      const value = booleanArg(sub);
      if (value === null) return ctx.fail('Valeur invalide', 'Utilise `on`, `off` ou `status`.');
      ctx.cfg.autoPublish = value;
      db.save();
      return ctx.ok(`Publication automatique ${value ? 'activée' : 'désactivée'}`, value ? 'Les messages des salons d’annonces seront publiés automatiquement.' : 'Les messages ne seront plus publiés automatiquement.');
    },
  },
  {
    name: 'autothread',
    category: 'automation',
    description: 'Créer automatiquement un fil pour chaque message d’un salon',
    usage: '+autothread <on|off|add <#salon>|remove <#salon>|list|clear|status>',
    userPerms: ['ManageGuild'],
    botPerms: ['CreatePublicThreads'],
    async execute(ctx) {
      const settings = ensureThreads(ctx);
      const sub = (ctx.args[0] ?? '').toLowerCase();
      if (!sub || sub === 'status') {
        return ctx.reply(panel({
          title: 'Fils automatiques',
          fields: [
            { name: 'État', value: state(settings.enabled) },
            { name: 'Salons', value: settings.channels.length ? settings.channels.map((id) => `<#${id}>`).join(', ') : 'Aucun' },
          ],
        }));
      }
      if (['on', 'off'].includes(sub)) {
        settings.enabled = sub === 'on';
        db.save();
        return ctx.ok(`Fils automatiques ${settings.enabled ? 'activés' : 'désactivés'}`);
      }
      if (sub === 'list' || sub === 'liste') {
        return ctx.reply(panel({
          title: 'Salons à fils automatiques',
          body: settings.channels.length ? settings.channels.map((id) => `- <#${id}>`).join('\n') : 'Aucun salon.',
        }));
      }
      if (sub === 'clear') {
        settings.channels = [];
        db.save();
        return ctx.ok('Liste vidée', 'Aucun salon ne crée plus de fils automatiquement.');
      }
      if (sub === 'add' || sub === 'remove' || sub === 'retirer') {
        const channel = (['ici', 'here'].includes((ctx.args[1] ?? '').toLowerCase()) ? ctx.channel : resolveChannel(ctx.message, ctx.args[1]));
        if (!channel) return ctx.fail('Salon introuvable', 'Mentionne un salon textuel ou écris `ici`.');
        if (sub === 'add') {
          if (!settings.channels.includes(channel.id)) settings.channels.push(channel.id);
          settings.enabled = true;
          db.save();
          return ctx.ok('Salon ajouté', `Chaque message dans <#${channel.id}> créera un fil.`);
        }
        if (!settings.channels.includes(channel.id)) return ctx.info('Pas dans la liste', `<#${channel.id}> ne crée pas de fils automatiques.`);
        ctx.cfg.autoThread.channels = settings.channels.filter((id) => id !== channel.id);
        db.save();
        return ctx.ok('Salon retiré', `<#${channel.id}> ne crée plus de fils automatiques.`);
      }
      return ctx.fail('Action inconnue', 'Utilise `on`, `off`, `add`, `remove`, `list`, `clear` ou `status`.');
    },
  },
  {
    name: 'botrole',
    category: 'automation',
    description: 'Attribuer automatiquement un rôle aux bots qui rejoignent le serveur',
    usage: '+botrole <rôle|off|status>',
    userPerms: ['ManageGuild'],
    botPerms: ['ManageRoles'],
    async execute(ctx) {
      if (!ctx.args.length || ctx.args[0].toLowerCase() === 'status') {
        return ctx.reply(panel({
          title: 'Rôle automatique des bots',
          fields: [{ name: 'Rôle', value: ctx.cfg.botRoleId ? `<@&${ctx.cfg.botRoleId}>` : 'Aucun' }],
        }));
      }
      if (['off', 'aucun', 'none'].includes((ctx.args[0] ?? '').toLowerCase())) {
        ctx.cfg.botRoleId = null;
        db.save();
        return ctx.ok('Rôle des bots retiré', 'Les nouveaux bots ne recevront plus de rôle automatique.');
      }
      const resolved = resolveRole(ctx.message, ctx.args);
      if (!resolved.role) return ctx.fail('Rôle introuvable', 'Mentionne un rôle ou utilise `off`.');
      if (resolved.role.managed) return ctx.fail('Rôle géré', 'Ce rôle est géré par un service externe.');
      const me = ctx.guild.members.me;
      if (me && resolved.role.position >= me.roles.highest.position) return ctx.fail('Rôle trop haut', 'Mon rôle est trop bas pour attribuer ce rôle.');
      ctx.cfg.botRoleId = resolved.role.id;
      db.save();
      return ctx.ok('Rôle des bots défini', `<@&${resolved.role.id}> sera donné à chaque bot qui rejoint.`);
    },
  },
  {
    name: 'membercount',
    category: 'automation',
    description: 'Afficher le nombre de membres dans le nom d’un salon vocal',
    usage: '+membercount <on|off|channel <#vocal>|status>',
    userPerms: ['ManageGuild'],
    botPerms: ['ManageChannels'],
    async execute(ctx) {
      if (!ctx.cfg.memberCount) ctx.cfg.memberCount = { enabled: false, channelId: null };
      const settings = ctx.cfg.memberCount;
      const sub = (ctx.args[0] ?? '').toLowerCase();
      if (!sub || sub === 'status') {
        return ctx.reply(panel({
          title: 'Compteur de membres',
          fields: [
            { name: 'État', value: state(settings.enabled) },
            { name: 'Salon', value: settings.channelId ? `<#${settings.channelId}>` : 'Non défini' },
            { name: 'Format', value: '`Membres : nombre`' },
          ],
        }));
      }
      if (sub === 'channel') {
        const channel = resolveChannel(ctx.message, ctx.args[1]);
        if (!channel) return ctx.fail('Salon introuvable', 'Mentionne un salon vocal.');
        settings.channelId = channel.id;
        settings.enabled = true;
        db.save();
        await require('../core/extraGuards').updateMemberCount(ctx.guild, ctx.cfg).catch(() => null);
        return ctx.ok('Salon du compteur défini', `Le nom de <#${channel.id}> affichera le nombre de membres.`);
      }
      if (sub === 'on' || sub === 'off') {
        if (sub === 'on' && !settings.channelId) return ctx.fail('Salon non défini', 'Choisis d’abord un salon avec `+membercount channel #vocal`.');
        settings.enabled = sub === 'on';
        db.save();
        if (settings.enabled) await require('../core/extraGuards').updateMemberCount(ctx.guild, ctx.cfg).catch(() => null);
        return ctx.ok(`Compteur de membres ${settings.enabled ? 'activé' : 'désactivé'}`);
      }
      return ctx.fail('Action inconnue', 'Utilise `on`, `off`, `channel` ou `status`.');
    },
  },
  {
    name: 'birthdayset',
    category: 'automation',
    description: 'Enregistrer ton anniversaire (ou celui d’un membre)',
    usage: '+birthdayset <JJ/MM> [membre]',
    execute(ctx) {
      const settings = birthdaySettings(ctx);
      const date = parseBirthday(ctx.args[0]);
      if (!date) return ctx.fail('Date invalide', 'Utilise le format `JJ/MM`, par exemple `+birthdayset 25/12`.');
      const mentioned = ctx.message?.mentions?.members?.first?.() ?? null;
      let member = ctx.member;
      if (mentioned && mentioned.id !== ctx.author.id) {
        if (!(ctx.member?.permissions?.has?.('ManageGuild') || ctx.member?.permissions?.has?.('Administrator'))) {
          return ctx.fail('Permission refusée', 'Tu peux seulement définir ton propre anniversaire.');
        }
        member = mentioned;
      }
      if (!member) return ctx.fail('Membre introuvable', 'Impossible de trouver le membre.');
      const existing = settings.entries.find((entry) => entry.userId === member.id);
      if (existing) {
        existing.day = date.day;
        existing.month = date.month;
        existing.updatedAt = Date.now();
      } else {
        settings.entries.push({ userId: member.id, day: date.day, month: date.month, updatedAt: Date.now() });
      }
      db.save();
      return ctx.ok('Anniversaire enregistré', `Anniversaire de <@${member.id}> : **${String(date.day).padStart(2, '0')}/${String(date.month).padStart(2, '0')}**`, [
        { name: 'Rappel', value: settings.enabled && settings.channelId ? `Annonce dans <#${settings.channelId}>` : 'Active les annonces avec `+birthdaytoggle on`' },
      ]);
    },
  },
  {
    name: 'birthdayremove',
    category: 'automation',
    description: 'Supprimer un anniversaire enregistré',
    usage: '+birthdayremove [membre]',
    execute(ctx) {
      const settings = birthdaySettings(ctx);
      const mentioned = ctx.message?.mentions?.members?.first?.() ?? null;
      let targetId = ctx.author.id;
      if (mentioned && mentioned.id !== ctx.author.id) {
        if (!(ctx.member?.permissions?.has?.('ManageGuild') || ctx.member?.permissions?.has?.('Administrator'))) {
          return ctx.fail('Permission refusée', 'Tu peux seulement supprimer ton propre anniversaire.');
        }
        targetId = mentioned.id;
      }
      const before = settings.entries.length;
      ctx.cfg.birthdays.entries = settings.entries.filter((entry) => entry.userId !== targetId);
      if (ctx.cfg.birthdays.entries.length === before) return ctx.info('Aucun anniversaire', `<@${targetId}> n’a pas d’anniversaire enregistré.`);
      db.save();
      return ctx.ok('Anniversaire supprimé', `<@${targetId}> n’a plus d’anniversaire enregistré.`);
    },
  },
  {
    name: 'birthdaylist',
    category: 'automation',
    description: 'Lister les anniversaires à venir',
    usage: '+birthdaylist',
    execute(ctx) {
      const settings = birthdaySettings(ctx);
      if (!settings.entries.length) return ctx.info('Aucun anniversaire', 'Enregistre le tien avec `+birthdayset JJ/MM`.');
      const entries = [...settings.entries].sort((a, b) => nextBirthday(a.day, a.month) - nextBirthday(b.day, b.month)).slice(0, 20);
      const lines = entries.map((entry, index) => {
        const next = nextBirthday(entry.day, entry.month);
        const days = Math.ceil((next - Date.now()) / 86400000);
        return `${index + 1}. <@${entry.userId}> ${comp.note(`· ${String(entry.day).padStart(2, '0')}/${String(entry.month).padStart(2, '0')} · dans ${days} jour(s)`)}`;
      });
      return ctx.reply(panel({
        title: 'Anniversaires à venir',
        body: lines.join('\n'),
        fields: [
          { name: 'Total', value: `${settings.entries.length}` },
          { name: 'Annonces', value: settings.enabled && settings.channelId ? `Activées dans <#${settings.channelId}>` : 'Désactivées' },
        ],
      }));
    },
  },
  {
    name: 'birthdaychannel',
    category: 'automation',
    description: 'Définir le salon des annonces d’anniversaire',
    usage: '+birthdaychannel <#salon|off>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const settings = birthdaySettings(ctx);
      if (!ctx.args.length) return ctx.info('Salon des anniversaires', `Salon actuel : ${settings.channelId ? `<#${settings.channelId}>` : 'aucun'}.`);
      if (['off', 'aucun'].includes((ctx.args[0] ?? '').toLowerCase())) {
        settings.channelId = null;
        settings.enabled = false;
        db.save();
        return ctx.ok('Annonces d’anniversaire désactivées', 'Aucun salon n’est configuré.');
      }
      const channel = resolveChannel(ctx.message, ctx.args[0]);
      if (!channel) return ctx.fail('Salon introuvable', 'Mentionne un salon textuel.');
      settings.channelId = channel.id;
      settings.enabled = true;
      db.save();
      return ctx.ok('Salon des anniversaires défini', `Les anniversaires seront annoncés dans <#${channel.id}>.`);
    },
  },
  {
    name: 'birthdaytoggle',
    category: 'automation',
    description: 'Activer ou désactiver les annonces d’anniversaire',
    usage: '+birthdaytoggle <on|off|status>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const settings = birthdaySettings(ctx);
      const sub = (ctx.args[0] ?? '').toLowerCase();
      if (!sub || sub === 'status') return ctx.info('Annonces d’anniversaire', `État : ${state(settings.enabled)} · Salon : ${settings.channelId ? `<#${settings.channelId}>` : 'non défini'}.`);
      const value = booleanArg(sub);
      if (value === null) return ctx.fail('Valeur invalide', 'Utilise `on`, `off` ou `status`.');
      if (value && !settings.channelId) return ctx.fail('Salon non défini', 'Choisis un salon avec `+birthdaychannel #salon`.');
      settings.enabled = value;
      db.save();
      return ctx.ok(`Annonces d’anniversaire ${value ? 'activées' : 'désactivées'}`, value ? `Les anniversaires seront annoncés dans <#${settings.channelId}>.` : 'Plus d’annonce automatique.');
    },
  },
  {
    name: 'sticky',
    category: 'automation',
    description: 'Maintenir un message épinglé automatiquement en bas d’un salon',
    usage: '+sticky <set <texte>|remove|list|status>',
    userPerms: ['ManageMessages'],
    botPerms: ['ManageMessages', 'SendMessages'],
    async execute(ctx) {
      const list = stickies(ctx);
      const sub = (ctx.args[0] ?? '').toLowerCase();
      if (!sub || sub === 'status') {
        const current = list.find((entry) => entry.channelId === ctx.channel.id);
        return ctx.reply(panel({
          title: 'Message sticky',
          fields: [
            { name: 'Salon', value: `<#${ctx.channel.id}>` },
            { name: 'État', value: current ? 'Actif' : 'Aucun' },
            { name: 'Contenu', value: current ? cut(current.content, 600) : '—' },
            { name: 'Commandes', value: '`+sticky set <texte>`, `+sticky remove`, `+sticky list`' },
          ],
        }));
      }
      if (sub === 'list' || sub === 'liste') {
        return ctx.reply(panel({
          title: 'Messages sticky',
          body: list.length ? list.map((entry) => `- <#${entry.channelId}> ${comp.note(`· ${cut(entry.content, 80)}`)}`).join('\n') : 'Aucun message sticky.',
        }));
      }
      if (sub === 'set') {
        const text = messageAfter(ctx.rawArgs, 'set');
        if (!text) return ctx.fail('Texte manquant', 'Exemple : `+sticky set Lis les règles avant de poster.`');
        const existing = list.find((entry) => entry.channelId === ctx.channel.id);
        if (existing) {
          existing.content = cut(text, 1500);
          existing.messageId = null;
          existing.lastPostAt = 0;
        } else {
          list.push({ channelId: ctx.channel.id, content: cut(text, 1500), messageId: null, lastPostAt: 0 });
        }
        db.save();
        return ctx.ok('Message sticky enregistré', `Il sera reposté en bas de <#${ctx.channel.id}> à chaque nouveau message.`, [
          { name: 'Aperçu', value: cut(text, 400) },
        ]);
      }
      if (sub === 'remove' || sub === 'retirer') {
        if (!list.some((entry) => entry.channelId === ctx.channel.id)) return ctx.info('Aucun sticky', `<#${ctx.channel.id}> n’a pas de message sticky.`);
        ctx.cfg.stickies = list.filter((entry) => entry.channelId !== ctx.channel.id);
        db.save();
        return ctx.ok('Message sticky retiré', `<#${ctx.channel.id}> n’a plus de message automatique.`);
      }
      return ctx.fail('Action inconnue', 'Utilise `set`, `remove`, `list` ou `status`.');
    },
  },
];

module.exports = commands;
