'use strict';

const { ActivityType } = require('discord.js');
const comp = require('../core/components');
const db = require('../core/database');
const suggestions = require('../core/suggestions');
const { isStaff } = require('../security/filters');
const presence = require('../events/presenceUpdate');
const {
  resolveChannel,
  resolveRole,
  replacePlaceholders,
  randomId,
  cut,
  stripId,
  chunk,
} = require('../core/helpers');
const {
  parseDuration,
  formatTimestamp,
  parseTimeOfDay,
  nextDailyRun,
} = require('../core/duration');
const { COLORS } = require('../core/constants');

const DEFAULT_WELCOME = 'Bienvenue {user} sur {server}. Nous sommes maintenant {membercount} membres.';
const DEFAULT_GOODBYE = '{user} a quitté {server}. Nous sommes maintenant {membercount} membres.';
const VARIABLES = '`{user}`, `{username}`, `{server}`, `{membercount}`';
const MAX_LIST = 20;
const MAX_CONTENT = 1500;

function state(enabled) {
  return enabled ? 'Activé' : 'Désactivé';
}

// Carte d'information : même hiérarchie pour toutes les vues de lecture.
function card(ctx, eyebrow, title, body, fields) {
  return ctx.reply(comp.panel({ eyebrow, title, body, fields, color: COLORS.primary }));
}

function toggleValue(input) {
  const value = String(input || '').toLowerCase();
  if (['on', 'activer', 'active', 'activé'].includes(value)) return true;
  if (['off', 'desactiver', 'désactiver', 'inactive', 'inactif'].includes(value)) return false;
  return null;
}

function messagePayload(member, content) {
  return comp.payload(
    comp.panel({
      eyebrow: 'Annonce',
      title: member.guild.name,
      body: content,
      footer: 'Annonce automatique',
      color: COLORS.primary,
    }),
    { mentions: { users: [member.id] } },
  );
}

function hierarchyOk(ctx, role) {
  const me = ctx.guild.members.me;
  if (!me) return false;
  return role.position < me.roles.highest.position;
}

async function fetchChannel(guild, channelId) {
  if (!channelId) return null;
  const cached = guild.channels.cache.get(channelId);
  if (cached) return cached;
  return guild.channels.fetch(channelId).catch(() => null);
}

async function fetchMessage(guild, channelId, messageId) {
  const channel = await fetchChannel(guild, channelId);
  if (!channel?.messages) return null;
  return channel.messages.fetch(messageId).catch(() => null);
}

function collectRoles(ctx, tokens) {
  const found = new Map();
  for (const role of ctx.message.mentions.roles.values()) found.set(role.id, role);

  for (const token of tokens) {
    const id = stripId(token);
    if (!/^\d{17,20}$/.test(id)) continue;
    const role = ctx.guild.roles.cache.get(id);
    if (role) found.set(role.id, role);
  }

  return [...found.values()];
}

function rolePanel(entries, title, guild) {
  const buttons = entries.map((entry) => {
    const label = entry.roleName || guild?.roles?.cache?.get(entry.roleId)?.name || 'Rôle';
    return comp.button(`rr:${entry.id}`, label, 1);
  });
  const rows = chunk(buttons, 5).map((group) => comp.row(group));

  return comp.panel({
    eyebrow: 'Rôles par bouton',
    title,
    body: 'Clique sur un bouton pour obtenir le rôle, ou de nouveau pour le retirer.',
    rows,
    footer: `${entries.length} rôle(s) disponible(s)`,
    color: COLORS.primary,
  });
}

function reactionRoleErrors(ctx, role, entries) {
  if (role.managed) return 'Ce rôle est géré par une intégration.';
  if (!hierarchyOk(ctx, role)) return 'Ce rôle est au-dessus de mon rôle le plus haut.';
  if (entries.some((entry) => entry.roleId === role.id)) return 'Ce rôle est déjà proposé sur ce panneau.';
  return null;
}

const automation = [
  {
    name: 'welcome',
    category: 'automation',
    description: 'Configurer les messages de bienvenue',
    usage: '+welcome <on|off|channel <#salon>|message <texte>|reset|test|preview>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const config = ctx.cfg.welcome;
      const sub = (ctx.args[0] || '').toLowerCase();

      if (sub === 'channel') {
        const channel = resolveChannel(ctx.message, ctx.args[1]);
        if (!channel?.isSendable?.()) return ctx.fail('Salon introuvable', 'Mentionne un salon textuel où je peux écrire.\n`+welcome channel #accueil`');
        config.channelId = channel.id;
        db.save();
        return ctx.ok('Salon de bienvenue configuré', `<#${channel.id}>`, [
          { name: 'État', value: state(config.enabled) },
          { name: 'Conseil', value: '`+welcome on` pour activer les annonces' },
        ]);
      }

      if (sub === 'message') {
        if ((ctx.args[1] || '').toLowerCase() === 'reset' && ctx.args.length === 2) {
          config.message = DEFAULT_WELCOME;
          db.save();
          return ctx.ok('Message réinitialisé', DEFAULT_WELCOME);
        }

        const text = ctx.args.slice(1).join(' ').trim();
        if (!text) return ctx.fail('Message manquant', `Utilise \`+welcome message Bienvenue {user} sur {server} !\`\nVariables : ${VARIABLES}`);
        if (text.length > MAX_CONTENT) return ctx.fail('Message trop long', `La limite est de ${MAX_CONTENT} caractères.`);

        config.message = text;
        db.save();
        return ctx.ok('Message de bienvenue enregistré', 'Le nouveau texte sera utilisé à la prochaine arrivée.', [
          { name: 'Message', value: cut(text, 800) },
          { name: 'Variables', value: VARIABLES },
          { name: 'Aperçu', value: '`+welcome preview`' },
        ]);
      }

      if (sub === 'preview') {
        return card(ctx, 'Bienvenue', 'Aperçu de l’annonce', cut(replacePlaceholders(config.message, ctx.member), 1000), [
          { name: 'Salon', value: config.channelId ? `<#${config.channelId}>` : 'Non configuré' },
          { name: 'État', value: state(config.enabled) },
        ]);
      }

      if (sub === 'test') {
        const channel = (await fetchChannel(ctx.guild, config.channelId)) ?? ctx.channel;
        if (!channel?.isSendable?.()) return ctx.fail('Salon introuvable', 'Configure un salon avec `+welcome channel #salon`.');
        await channel.send(messagePayload(ctx.member, replacePlaceholders(config.message, ctx.member))).catch(() => null);
        return ctx.ok('Message de test envoyé', `<#${channel.id}>`);
      }

      const value = toggleValue(sub);
      if (value === null) {
        return card(ctx, 'Bienvenue', 'Messages de bienvenue', `État : **${state(config.enabled)}**`, [
          { name: 'Salon', value: config.channelId ? `<#${config.channelId}>` : 'Non configuré, le salon courant sera utilisé' },
          { name: 'Message', value: cut(config.message, 500) },
          { name: 'Variables', value: VARIABLES },
          { name: 'Actions', value: '`on` · `off` · `channel` · `message` · `preview` · `test`' },
        ]);
      }

      if (value && !config.channelId) config.channelId = ctx.channel.id;
      config.enabled = value;
      db.save();

      return ctx.ok(`Bienvenue ${value ? 'activée' : 'désactivée'}`, value ? `Les nouveaux membres seront accueillis dans <#${config.channelId}>.` : 'Les annonces d’arrivée sont arrêtées.', [
        { name: 'Aperçu', value: '`+welcome preview`' },
      ]);
    },
  },
  {
    name: 'goodbye',
    category: 'automation',
    description: 'Configurer les messages de départ',
    usage: '+goodbye <on|off|channel <#salon>|message <texte>|reset|test|preview>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const config = ctx.cfg.goodbye;
      const sub = (ctx.args[0] || '').toLowerCase();

      if (sub === 'channel') {
        const channel = resolveChannel(ctx.message, ctx.args[1]);
        if (!channel?.isSendable?.()) return ctx.fail('Salon introuvable', 'Mentionne un salon textuel où je peux écrire.\n`+goodbye channel #departs`');
        config.channelId = channel.id;
        db.save();
        return ctx.ok('Salon de départ configuré', `<#${channel.id}>`, [
          { name: 'État', value: state(config.enabled) },
          { name: 'Conseil', value: '`+goodbye on` pour activer les annonces' },
        ]);
      }

      if (sub === 'message') {
        if ((ctx.args[1] || '').toLowerCase() === 'reset' && ctx.args.length === 2) {
          config.message = DEFAULT_GOODBYE;
          db.save();
          return ctx.ok('Message réinitialisé', DEFAULT_GOODBYE);
        }

        const text = ctx.args.slice(1).join(' ').trim();
        if (!text) return ctx.fail('Message manquant', `Utilise \`+goodbye message {username} a quitté {server}.\`\nVariables : ${VARIABLES}`);
        if (text.length > MAX_CONTENT) return ctx.fail('Message trop long', `La limite est de ${MAX_CONTENT} caractères.`);

        config.message = text;
        db.save();
        return ctx.ok('Message de départ enregistré', 'Le nouveau texte sera utilisé au prochain départ.', [
          { name: 'Message', value: cut(text, 800) },
          { name: 'Variables', value: VARIABLES },
          { name: 'Aperçu', value: '`+goodbye preview`' },
        ]);
      }

      if (sub === 'preview') {
        return card(ctx, 'Départs', 'Aperçu de l’annonce', cut(replacePlaceholders(config.message, ctx.member), 1000), [
          { name: 'Salon', value: config.channelId ? `<#${config.channelId}>` : 'Non configuré' },
          { name: 'État', value: state(config.enabled) },
        ]);
      }

      if (sub === 'test') {
        const channel = (await fetchChannel(ctx.guild, config.channelId)) ?? ctx.channel;
        if (!channel?.isSendable?.()) return ctx.fail('Salon introuvable', 'Configure un salon avec `+goodbye channel #salon`.');
        await channel.send(messagePayload(ctx.member, replacePlaceholders(config.message, ctx.member))).catch(() => null);
        return ctx.ok('Message de test envoyé', `<#${channel.id}>`);
      }

      const value = toggleValue(sub);
      if (value === null) {
        return card(ctx, 'Départs', 'Messages de départ', `État : **${state(config.enabled)}**`, [
          { name: 'Salon', value: config.channelId ? `<#${config.channelId}>` : 'Non configuré, le salon courant sera utilisé' },
          { name: 'Message', value: cut(config.message, 500) },
          { name: 'Variables', value: VARIABLES },
          { name: 'Actions', value: '`on` · `off` · `channel` · `message` · `preview` · `test`' },
        ]);
      }

      if (value && !config.channelId) config.channelId = ctx.channel.id;
      config.enabled = value;
      db.save();

      return ctx.ok(`Messages de départ ${value ? 'activés' : 'désactivés'}`, value ? `Les départs seront annoncés dans <#${config.channelId}>.` : 'Les annonces de départ sont arrêtées.', [
        { name: 'Aperçu', value: '`+goodbye preview`' },
      ]);
    },
  },
  {
    name: 'autorole',
    category: 'automation',
    description: 'Attribution automatique des rôles',
    usage: '+autorole <on|off|add <@role...>|remove <@role...>|list|clear>',
    userPerms: ['ManageGuild'],
    botPerms: ['ManageRoles'],
    async execute(ctx) {
      const config = ctx.cfg.autorole;
      const me = ctx.guild.members.me;
      const sub = (ctx.args[0] || '').toLowerCase();

      if (!me?.permissions.has('ManageRoles')) {
        return ctx.fail('Permission manquante', 'Je dois avoir la permission Gérer les rôles pour appliquer un autorole.');
      }

      if (sub === 'add' || sub === 'remove') {
        const tokens = ctx.args.slice(1);
        const roles = collectRoles(ctx, tokens);
        if (!roles.length) {
          return ctx.fail('Rôle introuvable', 'Mentionne au moins un rôle.\n`+autorole add @Membre @Vérifié`');
        }

        const changed = [];
        const skipped = [];

        for (const role of roles) {
          if (role.managed) {
            skipped.push(`${role.name} (géré par une intégration)`);
            continue;
          }
          if (!hierarchyOk(ctx, role)) {
            skipped.push(`${role.name} (au-dessus de mon rôle)`);
            continue;
          }

          if (sub === 'add') {
            if (!config.roles.includes(role.id)) {
              config.roles.push(role.id);
              changed.push(role.name);
            }
          } else if (config.roles.includes(role.id)) {
            config.roles = config.roles.filter((id) => id !== role.id);
            changed.push(role.name);
          }
        }

        db.save();

        const fields = [
          { name: 'Rôles configurés', value: config.roles.length ? config.roles.map((id) => `<@&${id}>`).join(', ') : 'Aucun' },
        ];
        if (skipped.length) fields.push({ name: 'Ignorés', value: skipped.join('\n') });

        if (!changed.length) {
          return ctx.warn('Aucun changement', sub === 'add' ? 'Ces rôles étaient déjà configurés ou ne peuvent pas être attribués.' : 'Ces rôles ne sont pas configurés.', fields);
        }

        return ctx.ok(sub === 'add' ? 'Rôles automatiques ajoutés' : 'Rôles automatiques retirés', changed.join(', '), fields);
      }

      if (sub === 'clear') {
        const total = config.roles.length;
        config.roles = [];
        db.save();
        return ctx.ok('Autorole vidé', total ? `${total} rôle(s) retiré(s).` : 'Aucun rôle à retirer.');
      }

      if (sub === 'list') {
        if (!config.roles.length) return card(ctx, 'Autorole', 'Aucun rôle automatique', 'Ajoute un rôle pour l’attribuer à chaque arrivée.', [{ name: 'Commande', value: '`+autorole add @role`' }]);
        const body = config.roles
          .slice(0, MAX_LIST)
          .map((id) => {
            const role = ctx.guild.roles.cache.get(id);
            return role ? `- <@&${id}> ${comp.note(role.name)}` : `- Rôle supprimé ${comp.note(id)}`;
          })
          .join('\n');
        const extra = config.roles.length > MAX_LIST ? `\n\n... et ${config.roles.length - MAX_LIST} autre(s) rôle(s).` : '';
        return card(ctx, 'Autorole', 'Rôles à l’arrivée', body + extra, [
          { name: 'Total', value: `${config.roles.length}` },
          { name: 'État', value: state(config.enabled) },
        ]);
      }

      const value = toggleValue(sub);
      if (value === null) {
        const roles = config.roles.map((id) => `<@&${id}>`).join(', ') || 'Aucun';
        return card(ctx, 'Autorole', 'Rôles automatiques', `État : **${state(config.enabled)}**`, [
          { name: 'Rôles', value: cut(roles, 500) },
          { name: 'Actions', value: '`on` · `off` · `add` · `remove` · `list` · `clear`' },
        ]);
      }

      if (value && !config.roles.length) {
        return ctx.fail('Aucun rôle configuré', 'Ajoute d’abord un rôle avec `+autorole add @role`.');
      }

      config.enabled = value;
      db.save();
      return ctx.ok(`Autorole ${value ? 'activé' : 'désactivé'}`, value ? 'Les nouveaux membres recevront les rôles configurés.' : 'Aucun rôle ne sera attribué automatiquement.', [
        { name: 'Rôles', value: config.roles.map((id) => `<@&${id}>`).join(', ') },
      ]);
    },
  },
  {
    name: 'reactionrole',
    category: 'automation',
    description: 'Créer des rôles par bouton',
    usage: '+reactionrole <create <#salon> <@role...> [titre]|add <panneau> <@role>|remove <panneau> <@role>|list|delete <panneau>>',
    userPerms: ['ManageRoles'],
    botPerms: ['ManageRoles', 'ManageMessages'],
    async execute(ctx) {
      const config = ctx.cfg;
      const me = ctx.guild.members.me;
      const sub = (ctx.args[0] || '').toLowerCase();

      if (!me?.permissions.has('ManageRoles')) {
        return ctx.fail('Permission manquante', 'Je dois avoir la permission Gérer les rôles.');
      }

      if (sub === 'create') {
        const channel = resolveChannel(ctx.message, ctx.args[1]);
        if (!channel?.isSendable?.()) return ctx.fail('Salon introuvable', 'Mentionne un salon textuel où je peux écrire.\n`+reactionrole create #roles @Membre @Notif`');

        const roles = collectRoles(ctx, ctx.args.slice(2));
        if (!roles.length) return ctx.fail('Rôle introuvable', 'Mentionne au moins un rôle à proposer.');

        const valid = roles.filter((role) => !role.managed && hierarchyOk(ctx, role)).slice(0, MAX_LIST);
        if (!valid.length) return ctx.fail('Aucun rôle valide', 'Les rôles proposés sont gérés par une intégration ou au-dessus de mon rôle.');

        const title = ctx.args
          .slice(2)
          .filter((token) => !/^<@&\d+>$/.test(token) && !/^<#\d+>$/.test(token))
          .join(' ')
          .trim() || `Rôles de ${ctx.guild.name}`;

        const entries = valid.map((role) => ({
          id: `rr${randomId()}`,
          channelId: channel.id,
          messageId: null,
          roleId: role.id,
          roleName: role.name,
          title,
        }));

        const message = await channel.send(comp.payload(rolePanel(entries, title, ctx.guild))).catch(() => null);
        if (!message) return ctx.fail('Publication impossible', 'Discord a refusé l’envoi du panneau.');

        for (const entry of entries) entry.messageId = message.id;
        config.reactionRoles.push(...entries);
        db.save();

        return ctx.ok('Panneau de rôles créé', null, [
          { name: 'Identifiant', value: entries[0].id },
          { name: 'Salon', value: `<#${channel.id}>` },
          { name: 'Rôles', value: valid.map((role) => role.name).join(', ') },
          { name: 'Titre', value: title },
          { name: 'Ajouter un rôle', value: `\`+reactionrole add ${entries[0].id} @role\`` },
        ]);
      }

      if (sub === 'add' || sub === 'remove' || sub === 'delete') {
        const panelId = (ctx.args[1] || '').trim();
        const base = config.reactionRoles.find((entry) => entry.id === panelId);
        if (!base) return ctx.fail('Panneau introuvable', 'Vérifie l’identifiant avec `+reactionrole list`.');

        const entries = config.reactionRoles.filter((entry) => entry.messageId === base.messageId);
        const title = entries[0]?.title ?? base.title;
        const message = await fetchMessage(ctx.guild, base.channelId, base.messageId);

        if (sub === 'delete') {
          if (message) await message.delete().catch(() => null);
          config.reactionRoles = config.reactionRoles.filter((entry) => entry.messageId !== base.messageId);
          db.save();
          return ctx.ok('Panneau supprimé', null, [
            { name: 'Titre', value: title },
            { name: 'Rôles retirés', value: `${entries.length}` },
          ]);
        }

        const { role } = resolveRole(ctx.message, ctx.args.slice(2));
        if (!role) return ctx.fail('Rôle introuvable', `Mentionne le rôle à ${sub === 'add' ? 'ajouter' : 'retirer'}.\n\`+reactionrole ${sub} ${panelId} @role\``);

        if (sub === 'add') {
          const problem = reactionRoleErrors(ctx, role, entries);
          if (problem) return ctx.fail('Ajout impossible', problem);
          if (entries.length >= 25) return ctx.fail('Panneau complet', 'Un panneau ne peut pas proposer plus de 25 rôles.');
          config.reactionRoles.push({
            id: `rr${randomId()}`,
            channelId: base.channelId,
            messageId: base.messageId,
            roleId: role.id,
            roleName: role.name,
            title,
          });
        } else {
          const target = entries.find((entry) => entry.roleId === role.id);
          if (!target) return ctx.fail('Rôle absent', 'Ce rôle n’est pas proposé sur ce panneau.');
          config.reactionRoles = config.reactionRoles.filter((entry) => entry.id !== target.id);
        }

        db.save();

        const updated = config.reactionRoles.filter((entry) => entry.messageId === base.messageId);
        if (!updated.length) {
          if (message) await message.delete().catch(() => null);
          return ctx.ok('Panneau retiré', 'Plus aucun rôle sur ce panneau, le message a été supprimé.');
        }

        if (message) await message.edit({ components: [rolePanel(updated, title, ctx.guild)] }).catch(() => null);

        return ctx.ok(sub === 'add' ? 'Rôle ajouté au panneau' : 'Rôle retiré du panneau', `<@&${role.id}>`, [
          { name: 'Panneau', value: title },
          { name: 'Rôles', value: updated.map((entry) => entry.roleName).join(', ') },
        ]);
      }

      if (sub === 'list' || !sub) {
        if (!config.reactionRoles.length) return card(ctx, 'Rôles par bouton', 'Aucun panneau', 'Crée un panneau pour laisser les membres choisir leurs rôles.', [{ name: 'Commande', value: '`+reactionrole create #salon @role Titre`' }]);

        const groups = new Map();
        for (const entry of config.reactionRoles) {
          const key = `${entry.channelId}:${entry.messageId}`;
          if (!groups.has(key)) groups.set(key, []);
          groups.get(key).push(entry);
        }

        const lines = [...groups.values()].slice(0, 15).map((entries) => {
          const roles = entries.map((entry) => `<@&${entry.roleId}>`).join(', ');
          return `**${entries[0].title}** ${comp.note(`· ${entries[0].id}`)}\n-# <#${entries[0].channelId}>\n${roles}`;
        });

        const extra = groups.size > 15 ? `\n\n... et ${groups.size - 15} autre(s) panneau(x).` : '';

        return card(ctx, 'Rôles par bouton', 'Panneaux actifs', lines.join('\n\n') + extra, [
          { name: 'Panneaux', value: `${groups.size}` },
          { name: 'Rôles proposés', value: `${config.reactionRoles.length}` },
        ]);
      }

      return ctx.fail('Sous-commande inconnue', 'Utilise `create`, `add`, `remove`, `delete` ou `list`.');
    },
  },
  {
    name: 'autoresponder',
    category: 'automation',
    description: 'Configurer les réponses automatiques',
    usage: '+autoresponder <add <déclencheur> | <réponse>|edit <id> | <réponse>|remove <id>|list|test <texte>>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const config = ctx.cfg;
      const sub = (ctx.args[0] || '').toLowerCase();

      if (sub === 'add') {
        const raw = ctx.args.slice(1).join(' ');
        const separator = raw.indexOf('|');
        if (separator === -1) return ctx.fail('Format invalide', 'Utilise `+autoresponder add mot-clé | Réponse automatique`.');

        const trigger = raw.slice(0, separator).trim();
        const response = raw.slice(separator + 1).trim();
        if (!trigger || !response) return ctx.fail('Format invalide', 'Le déclencheur et la réponse sont obligatoires.');
        if (trigger.length > 100) return ctx.fail('Déclencheur trop long', 'La limite est de 100 caractères.');
        if (response.length > MAX_CONTENT) return ctx.fail('Réponse trop longue', `La limite est de ${MAX_CONTENT} caractères.`);
        if (config.autoresponders.some((entry) => entry.trigger.toLowerCase() === trigger.toLowerCase())) {
          return ctx.fail('Déclencheur déjà utilisé', 'Supprime ou modifie la réponse existante avec `+autoresponder list`.');
        }

        const id = `ar${randomId()}`;
        config.autoresponders.push({ id, trigger, response });
        db.save();

        return ctx.ok('Réponse automatique créée', null, [
          { name: 'Identifiant', value: id },
          { name: 'Déclencheur', value: trigger },
          { name: 'Réponse', value: cut(response, 300) },
          { name: 'Déclenchement', value: 'Le message contient le déclencheur, sans distinction de casse' },
        ]);
      }

      if (sub === 'edit') {
        const id = (ctx.args[1] || '').trim();
        const entry = config.autoresponders.find((item) => item.id === id);
        if (!entry) return ctx.fail('Réponse introuvable', 'Vérifie l’identifiant avec `+autoresponder list`.');

        const raw = ctx.args.slice(2).join(' ');
        const separator = raw.indexOf('|');
        const response = separator === -1 ? raw.trim() : raw.slice(separator + 1).trim();
        if (!response) return ctx.fail('Réponse manquante', `Utilise \`+autoresponder edit ${id} | Nouvelle réponse\`.`);
        if (response.length > MAX_CONTENT) return ctx.fail('Réponse trop longue', `La limite est de ${MAX_CONTENT} caractères.`);

        entry.response = response;
        db.save();
        return ctx.ok('Réponse mise à jour', cut(response, 300), [
          { name: 'Identifiant', value: id },
          { name: 'Déclencheur', value: entry.trigger },
        ]);
      }

      if (sub === 'remove') {
        const id = (ctx.args[1] || '').trim();
        if (!config.autoresponders.some((entry) => entry.id === id)) {
          return ctx.fail('Réponse introuvable', 'Vérifie l’identifiant avec `+autoresponder list`.');
        }
        config.autoresponders = config.autoresponders.filter((entry) => entry.id !== id);
        db.save();
        return ctx.ok('Réponse automatique supprimée', id);
      }

      if (sub === 'test') {
        const text = ctx.args.slice(1).join(' ').trim();
        if (!text) return ctx.fail('Texte manquant', 'Utilise `+autoresponder test bonjour`.');
        const match = config.autoresponders.find((entry) => text.toLowerCase().includes(entry.trigger.toLowerCase()));
        if (!match) return card(ctx, 'Réponses automatiques', 'Aucune correspondance', `Aucun déclencheur ne correspond à « ${cut(text, 200)} ».`);
        return ctx.ok('Réponse déclenchée', cut(match.response, 500), [
          { name: 'Identifiant', value: match.id },
          { name: 'Déclencheur', value: match.trigger },
        ]);
      }

      if (sub === 'list' || !sub) {
        if (!config.autoresponders.length) return card(ctx, 'Réponses automatiques', 'Aucune réponse', 'Ajoute un déclencheur et sa réponse.', [{ name: 'Commande', value: '`+autoresponder add mot-clé | Réponse`' }]);

        const body = config.autoresponders
          .slice(0, MAX_LIST)
          .map((entry) => `**${entry.id}** - ${cut(entry.trigger, 60)}\n> ${cut(entry.response, 120)}`)
          .join('\n\n');
        const extra = config.autoresponders.length > MAX_LIST ? `\n\n... et ${config.autoresponders.length - MAX_LIST} autre(s).` : '';

        return card(ctx, 'Réponses automatiques', 'Réponses configurées', body + extra, [
          { name: 'Total', value: `${config.autoresponders.length}` },
          { name: 'Actions', value: '`add` · `edit` · `remove` · `list` · `test`' },
        ]);
      }

      return ctx.fail('Sous-commande inconnue', 'Utilise `add`, `edit`, `remove`, `list` ou `test`.');
    },
  },
  {
    name: 'schedule',
    category: 'automation',
    description: 'Programmer des messages',
    usage: '+schedule <add <#salon> <durée|daily HH:MM> <message>|list|info <id>|run <id>|remove <id>>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const config = ctx.cfg;
      const sub = (ctx.args[0] || '').toLowerCase();

      if (sub === 'add') {
        const channel = resolveChannel(ctx.message, ctx.args[1]);
        if (!channel?.isSendable?.()) return ctx.fail('Salon introuvable', 'Mentionne un salon textuel.\n`+schedule add #annonces 2h Votre message`');

        const mode = (ctx.args[2] || '').toLowerCase() === 'daily' ? 'daily' : 'once';
        let time = null;
        let nextRun = null;
        let content = '';

        if (mode === 'daily') {
          time = parseTimeOfDay(ctx.args[3]);
          if (!time) return ctx.fail('Heure invalide', 'Utilise `+schedule add #salon daily 18:30 Votre message`.');
          nextRun = nextDailyRun(time);
          content = ctx.args.slice(4).join(' ').trim();
        } else {
          const duration = parseDuration(ctx.args[2]);
          if (!duration) return ctx.fail('Durée invalide', 'Utilise `+schedule add #salon 2h Votre message` ou `daily 18:00`.');
          nextRun = Date.now() + duration;
          content = ctx.args.slice(3).join(' ').trim();
        }

        if (!content) return ctx.fail('Message manquant', 'Ajoute le texte à publier.');
        if (content.length > MAX_CONTENT) return ctx.fail('Message trop long', `La limite est de ${MAX_CONTENT} caractères.`);

        const id = `sch${randomId()}`;
        config.schedules.push({
          id,
          channelId: channel.id,
          content,
          mode,
          time,
          nextRun,
          createdAt: Date.now(),
        });
        db.save();

        return ctx.ok(mode === 'daily' ? 'Message quotidien programmé' : 'Message programmé', null, [
          { name: 'Identifiant', value: id },
          { name: 'Salon', value: `<#${channel.id}>` },
          { name: 'Heure', value: mode === 'daily' ? `${time.hours}:${String(time.minutes).padStart(2, '0')} (heure du serveur)` : 'Diffusion unique' },
          { name: 'Prochaine diffusion', value: `${formatTimestamp(nextRun, 'R')} (${formatTimestamp(nextRun)})` },
        ]);
      }

      if (sub === 'info') {
        const id = (ctx.args[1] || '').trim();
        const entry = config.schedules.find((item) => item.id === id);
        if (!entry) return ctx.fail('Programmation introuvable', 'Vérifie l’identifiant avec `+schedule list`.');

        return card(ctx, 'Planification', 'Détail du message', cut(entry.content, 800), [
          { name: 'Identifiant', value: `\`${entry.id}\`` },
          { name: 'Mode', value: entry.mode === 'daily' ? 'Quotidien' : 'Unique' },
          { name: 'Salon', value: `<#${entry.channelId}>` },
          { name: 'Prochaine diffusion', value: `${formatTimestamp(entry.nextRun, 'R')} (${formatTimestamp(entry.nextRun)})` },
        ]);
      }

      if (sub === 'run') {
        const id = (ctx.args[1] || '').trim();
        const entry = config.schedules.find((item) => item.id === id);
        if (!entry) return ctx.fail('Programmation introuvable', 'Vérifie l’identifiant avec `+schedule list`.');

        const channel = await fetchChannel(ctx.guild, entry.channelId);
        if (!channel?.isSendable?.()) return ctx.fail('Salon introuvable', 'Le salon configuré n’existe plus ou je ne peux pas y écrire.');

        await channel.send(comp.payload(comp.panel({
          eyebrow: 'Planification',
          body: entry.content,
          footer: 'Diffusion manuelle',
          color: COLORS.primary,
        }))).catch(() => null);

        return ctx.ok('Message publié', `<#${channel.id}>`, [
          { name: 'Programmation', value: entry.id },
          { name: 'Suite', value: entry.mode === 'daily' ? 'La programmation quotidienne reste active.' : 'La programmation reste planifiée.' },
        ]);
      }

      if (sub === 'remove') {
        const id = (ctx.args[1] || '').trim();
        if (!config.schedules.some((entry) => entry.id === id)) {
          return ctx.fail('Programmation introuvable', 'Vérifie l’identifiant avec `+schedule list`.');
        }
        config.schedules = config.schedules.filter((entry) => entry.id !== id);
        db.save();
        return ctx.ok('Programmation annulée', id);
      }

      if (sub === 'list' || !sub) {
        if (!config.schedules.length) return card(ctx, 'Planification', 'Aucun message programmé', 'Planifie une annonce unique ou quotidienne.', [{ name: 'Commande', value: '`+schedule add #salon 2h Votre message`' }]);

        const sorted = [...config.schedules].sort((a, b) => a.nextRun - b.nextRun);
        const body = sorted
          .slice(0, MAX_LIST)
          .map((entry) => `**${entry.id}** ${comp.note(entry.mode === 'daily' ? '· quotidien' : '· unique')}\n-# <#${entry.channelId}> ${comp.note(`· ${formatTimestamp(entry.nextRun, 'R')}`)}\n${cut(entry.content, 100)}`)
          .join('\n\n');
        const extra = sorted.length > MAX_LIST ? `\n\n... et ${sorted.length - MAX_LIST} autre(s).` : '';

        return card(ctx, 'Planification', 'Messages programmés', body + extra, [
          { name: 'Total', value: `${config.schedules.length}` },
          { name: 'Actions', value: '`add` · `info` · `run` · `remove` · `list`' },
        ]);
      }

      return ctx.fail('Sous-commande inconnue', 'Utilise `add`, `info`, `run`, `remove` ou `list`.');
    },
  },
  {
    name: 'statusrole',
    category: 'automation',
    description: 'Configurer les rôles selon le statut',
    usage: '+statusrole <add <@role> <texte>|remove <id>|list|sync|check|test|clear|on|off>',
    userPerms: ['ManageRoles'],
    botPerms: ['ManageRoles'],
    async execute(ctx) {
      const config = ctx.cfg.statusRoles;
      const sub = (ctx.args[0] || '').toLowerCase();

      if (sub === 'add') {
        const { role, rest } = resolveRole(ctx.message, ctx.args.slice(1));
        const text = rest.join(' ').trim();

        if (!role) return ctx.fail('Rôle introuvable', 'Mentionne le rôle à attribuer.\n`+statusrole add @YouTube youtube`');
        if (!text) return ctx.fail('Texte manquant', 'Indique le texte à détecter dans le statut personnalisé.');
        if (text.length > 100) return ctx.fail('Texte trop long', 'La limite est de 100 caractères.');
        if (role.managed) return ctx.fail('Rôle géré', 'Ce rôle est géré par une intégration.');
        if (!hierarchyOk(ctx, role)) return ctx.fail('Hiérarchie insuffisante', 'Ce rôle est au-dessus de mon rôle le plus haut.');
        if (config.entries.some((entry) => entry.roleId === role.id && entry.text.toLowerCase() === text.toLowerCase())) {
          return ctx.fail('Doublon', 'Cette association existe déjà.');
        }

        config.counter += 1;
        config.entries.push({ id: config.counter, roleId: role.id, text });
        db.save();

        return ctx.ok('Rôle de statut ajouté', null, [
          { name: 'Rôle', value: `<@&${role.id}>` },
          { name: 'Texte détecté', value: text },
          { name: 'Identifiant', value: `${config.counter}` },
          { name: 'État', value: state(config.enabled) },
        ]);
      }

      if (sub === 'remove') {
        const id = Number.parseInt(ctx.args[1], 10);
        if (!Number.isFinite(id)) return ctx.fail('Identifiant invalide', 'Utilise `+statusrole remove <id>`.');
        if (!config.entries.some((entry) => entry.id === id)) {
          return ctx.fail('Association introuvable', 'Vérifie l’identifiant avec `+statusrole list`.');
        }
        config.entries = config.entries.filter((entry) => entry.id !== id);
        db.save();
        return ctx.ok('Rôle de statut retiré', `#${id}`);
      }

      if (sub === 'clear') {
        const total = config.entries.length;
        config.entries = [];
        db.save();
        return ctx.ok('Associations supprimées', `${total} entrée(s) retirée(s).`);
      }

      if (sub === 'sync') {
        if (!config.enabled) return ctx.fail('Rôles de statut désactivés', 'Active-les avec `+statusrole on`.');
        if (!config.entries.length) return ctx.fail('Aucune association', 'Ajoute-en avec `+statusrole add @role texte`.');

        const members = await ctx.guild.members.fetch().catch(() => null);
        if (!members) return ctx.fail('Membres indisponibles', 'Réessaie dans un instant.');

        let changed = 0;
        let scanned = 0;
        for (const member of members.values()) {
          if (member.user.bot || !member.presence) continue;
          scanned += 1;
          changed += await presence.syncMember(ctx.guild, member, ctx.cfg).catch(() => 0);
        }

        return ctx.ok('Synchronisation terminée', `${changed} rôle(s) mis à jour sur ${scanned} membre(s) en ligne.`, [
          { name: 'Associations', value: `${config.entries.length}` },
          { name: 'Conseil', value: 'La synchronisation est aussi automatique à chaque changement de statut.' },
        ]);
      }

      if (sub === 'check' || sub === 'debug') {
        const me = ctx.guild.members.me;
        const highest = me?.roles.highest;
        const custom = ctx.member.presence?.activities?.find((activity) => activity.type === ActivityType.Custom);
        const status = custom?.state ?? '';
        const vanityRole = ctx.guild.roles.cache.get('1579184406403227769');
        const entry = config.entries.find((item) => item.roleId === '1579184406403227769') ?? config.entries[0] ?? null;
        const role = entry ? ctx.guild.roles.cache.get(entry.roleId) : null;
        const matches = entry ? status.toLowerCase().includes(entry.text.toLowerCase()) : false;
        const canAssign = Boolean(role && highest && role.position < highest.position && !role.managed);

        return card(ctx, 'Rôles de statut', 'Contrôle de la configuration', null, [
          { name: 'État', value: `${state(config.enabled)} · ${config.entries.length} association(s)` },
          { name: 'Rôle vanity', value: vanityRole ? `<@&${vanityRole.id}> ${comp.note(`position ${vanityRole.position}`)}` : 'Introuvable sur ce serveur' },
          { name: 'Rôle ciblé', value: role ? `<@&${role.id}> ${comp.note(`position ${role.position}`)}` : 'Aucun' },
          { name: 'Texte attendu', value: entry ? `\`${entry.text}\`` : 'Aucun' },
          { name: 'Détection', value: `${status ? `\`${cut(status, 100)}\`` : 'Aucun statut personnalisé'} → ${matches ? '**détecté**' : 'non détecté'}` },
          { name: 'Attribution', value: `${canAssign ? 'Possible' : 'Impossible, place mon rôle au-dessus du rôle ciblé'}\n${me?.permissions.has('ManageRoles') ? 'Permission Gérer les rôles accordée' : 'Permission Gérer les rôles manquante'}${highest ? ` · mon rôle : <@&${highest.id}>` : ''}` },
        ]);
      }

      if (sub === 'test') {
        const changed = await presence.syncMember(ctx.guild, ctx.member, ctx.cfg).catch(() => 0);
        return ctx.ok('Test du rôle de statut', changed ? `${changed} rôle(s) mis à jour.` : 'Aucun changement.', [
          { name: 'Conseil', value: 'Utilise `+statusrole check` pour voir la hiérarchie et le statut détecté.' },
        ]);
      }

      if (sub === 'list' || !sub) {
        if (!config.entries.length) {
          return card(ctx, 'Rôles de statut', 'Aucune association', `État : **${state(config.enabled)}**`, [
            { name: 'Créer', value: '`+statusrole add @role texte`' },
          ]);
        }

        const body = config.entries
          .slice(0, MAX_LIST)
          .map((entry) => `**#${entry.id}** <@&${entry.roleId}> ${comp.note(`si le statut contient « ${cut(entry.text, 60)} »`)}`)
          .join('\n');
        const extra = config.entries.length > MAX_LIST ? `\n\n... et ${config.entries.length - MAX_LIST} autre(s).` : '';

        return card(ctx, 'Rôles de statut', 'Associations actives', body + extra, [
          { name: 'Total', value: `${config.entries.length}` },
          { name: 'État', value: state(config.enabled) },
        ]);
      }

      const value = toggleValue(sub);
      if (value === null) {
        return card(ctx, 'Rôles de statut', 'Rôles selon le statut', `État : **${state(config.enabled)}**`, [
          { name: 'Associations', value: `${config.entries.length}` },
          { name: 'Actions', value: '`add` · `remove` · `list` · `sync` · `check` · `test` · `clear` · `on` · `off`' },
        ]);
      }

      config.enabled = value;
      db.save();
      return ctx.ok(`Rôles de statut ${value ? 'activés' : 'désactivés'}`, value ? 'Les rôles seront attribués selon le statut personnalisé.' : 'La synchronisation des statuts est arrêtée.');
    },
  },
  {
    name: 'suggestion',
    category: 'automation',
    description: 'Configurer et publier des suggestions',
    usage: '+suggestion <setup <#salon>|decisions <#salon>|list|stats|approve <id>|deny <id>|<texte>>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const config = ctx.cfg.suggestions;
      const sub = (ctx.args[0] || '').toLowerCase();

      if (sub === 'setup') {
        const channel = resolveChannel(ctx.message, ctx.args[1]);
        if (!channel?.isSendable?.()) return ctx.fail('Salon introuvable', 'Mentionne le salon des suggestions.\n`+suggestion setup #suggestions`');
        config.channelId = channel.id;
        db.save();
        return ctx.ok('Suggestions configurées', `Les suggestions seront publiées dans <#${channel.id}>.`, [
          { name: 'Décisions', value: config.decisionsChannelId ? `<#${config.decisionsChannelId}>` : 'Non configuré' },
        ]);
      }

      if (sub === 'decisions') {
        const channel = resolveChannel(ctx.message, ctx.args[1]);
        if (!channel?.isSendable?.()) return ctx.fail('Salon introuvable', 'Mentionne le salon de décisions.\n`+suggestion decisions #decisions`');
        config.decisionsChannelId = channel.id;
        db.save();
        return ctx.ok('Salon de décisions configuré', `Les décisions seront annoncées dans <#${channel.id}>.`);
      }

      if (sub === 'approve' || sub === 'deny') {
        if (!isStaff(ctx.member)) return ctx.fail('Permission refusée', 'Seul le staff peut statuer sur une suggestion.');

        const id = Number.parseInt(ctx.args[1], 10);
        if (!Number.isFinite(id)) return ctx.fail('Identifiant invalide', `Utilise \`+suggestion ${sub} <id>\`.`);

        const suggestion = config.items.find((item) => item.id === id);
        if (!suggestion) return ctx.fail('Suggestion introuvable', 'Vérifie le numéro avec `+suggestion list`.');

        if (suggestion.status !== 'open') {
          return ctx.warn('Déjà traitée', `Cette suggestion est ${suggestions.STATUS_LABELS[suggestion.status] ?? suggestion.status}.`);
        }

        suggestion.status = sub === 'approve' ? 'accepted' : 'denied';
        suggestion.decidedBy = ctx.author.id;
        suggestion.decidedAt = Date.now();
        db.save();

        const message = await fetchMessage(ctx.guild, suggestion.channelId, suggestion.messageId);
        if (message) await message.edit({ components: [suggestions.buildPanel(suggestion)] }).catch(() => null);

        const decisionsChannel = await fetchChannel(ctx.guild, config.decisionsChannelId);
        if (decisionsChannel?.isSendable?.()) {
          await decisionsChannel.send(comp.payload(comp.panel({
            eyebrow: 'Suggestion',
            title: `#${suggestion.id} ${sub === 'approve' ? 'acceptée' : 'refusée'}`,
            body: cut(suggestion.content, 1000),
            fields: [
              { name: 'Auteur', value: `<@${suggestion.authorId}>` },
              { name: 'Décision', value: `<@${ctx.author.id}>` },
              { name: 'Votes', value: `Pour ${suggestion.up.length} · Contre ${suggestion.down.length}` },
            ],
            footer: 'Décision du staff',
            color: sub === 'approve' ? COLORS.success : COLORS.error,
          }))).catch(() => null);
        }

        return ctx.ok(sub === 'approve' ? 'Suggestion acceptée' : 'Suggestion refusée', `Suggestion #${suggestion.id}`, [
          { name: 'Votes', value: `Pour : ${suggestion.up.length} - Contre : ${suggestion.down.length}` },
        ]);
      }

      if (sub === 'list') {
        if (!config.items.length) return card(ctx, 'Suggestions', 'Aucune suggestion', 'Publie la première idée du serveur.', [{ name: 'Commande', value: '`+suggestion Votre idée`' }]);

        const body = [...config.items]
          .sort((a, b) => b.createdAt - a.createdAt)
          .slice(0, 10)
          .map((item) => `**#${item.id}** ${comp.note(suggestions.STATUS_LABELS[item.status] ?? item.status)}\n${cut(item.content, 80)}\n-# Pour ${item.up.length} · Contre ${item.down.length}`)
          .join('\n\n');

        return card(ctx, 'Suggestions', 'Dernières suggestions', body, [
          { name: 'Total', value: `${config.items.length}` },
          { name: 'Actions', value: '`stats` · `approve <id>` · `deny <id>`' },
        ]);
      }

      if (sub === 'stats') {
        const counts = { open: 0, accepted: 0, denied: 0 };
        for (const item of config.items) {
          if (counts[item.status] !== undefined) counts[item.status] += 1;
        }

        return card(ctx, 'Suggestions', 'Statistiques', `${comp.bar(counts.accepted, Math.max(1, config.items.length), 10)} ${comp.note(`${counts.accepted} acceptée(s) sur ${config.items.length}`)}`, [
          { name: 'Total', value: `${config.items.length}` },
          { name: 'En attente', value: `${counts.open}` },
          { name: 'Acceptées', value: `${counts.accepted}` },
          { name: 'Refusées', value: `${counts.denied}` },
          { name: 'Salons', value: `Suggestions ${config.channelId ? `<#${config.channelId}>` : '—'} · Décisions ${config.decisionsChannelId ? `<#${config.decisionsChannelId}>` : '—'}` },
        ]);
      }

      const content = ctx.args.join(' ').trim();
      if (!content) {
        return card(ctx, 'Suggestions', 'Boîte à idées', 'Publie une idée, le serveur vote pour ou contre.', [
          { name: 'Salon', value: config.channelId ? `<#${config.channelId}>` : 'Non configuré' },
          { name: 'Décisions', value: config.decisionsChannelId ? `<#${config.decisionsChannelId}>` : 'Non configuré' },
          { name: 'Publier', value: '`+suggestion Votre idée`' },
          { name: 'Configuration', value: '`+suggestion setup #salon` · `+suggestion decisions #salon`' },
          { name: 'Suivi', value: '`list` · `stats` · `approve <id>` · `deny <id>`' },
        ]);
      }

      if (content.length > MAX_CONTENT) return ctx.fail('Suggestion trop longue', `La limite est de ${MAX_CONTENT} caractères.`);

      const channel = (await fetchChannel(ctx.guild, config.channelId)) ?? ctx.channel;
      if (!channel?.isSendable?.()) return ctx.fail('Salon introuvable', 'Configure un salon avec `+suggestion setup #salon`.');

      config.counter += 1;
      const id = config.counter;

      const suggestion = {
        id,
        authorId: ctx.author.id,
        authorTag: ctx.author.tag,
        content,
        channelId: channel.id,
        messageId: null,
        up: [],
        down: [],
        status: 'open',
        createdAt: Date.now(),
      };

      config.items.push(suggestion);
      if (config.items.length > 1000) config.items.splice(0, config.items.length - 1000);

      const message = await channel.send(comp.payload(suggestions.buildPanel(suggestion))).catch(() => null);
      if (!message) return ctx.fail('Publication impossible', 'Discord a refusé l’envoi de la suggestion.');

      suggestion.messageId = message.id;
      db.save();

      return ctx.ok('Suggestion publiée', null, [
        { name: 'Numéro', value: `#${id}` },
        { name: 'Salon', value: `<#${channel.id}>` },
        { name: 'Statut', value: suggestions.STATUS_LABELS.open },
      ]);
    },
  },
];

module.exports = automation;
