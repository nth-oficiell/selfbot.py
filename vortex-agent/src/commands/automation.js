'use strict';

const comp = require('../core/components');
const db = require('../core/database');
const suggestions = require('../core/suggestions');
const { resolveChannel, resolveRole, replacePlaceholders, randomId } = require('../core/helpers');
const { parseDuration, formatTimestamp, formatDuration, parseTimeOfDay, nextDailyRun } = require('../core/duration');

function toggleValue(input) {
  const value = String(input || '').toLowerCase();
  if (['on', 'activer', 'active', 'activé'].includes(value)) return true;
  if (['off', 'desactiver', 'désactiver', 'inactive', 'inactif'].includes(value)) return false;
  return null;
}

function messagePayload(member, content) {
  return comp.payload(
    comp.panel({
      title: member.guild.name,
      body: content,
      footer: 'VORTEX AGENT',
      color: 0x57f287,
    }),
    { mentions: { users: [member.id] } },
  );
}

const automation = [
  {
    name: 'welcome',
    category: 'automation',
    description: 'Configurer les messages de bienvenue',
    usage: '+welcome <on|off|channel <#salon>|message <texte>|test>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const config = ctx.cfg.welcome;
      const sub = (ctx.args[0] || '').toLowerCase();

      if (sub === 'channel') {
        const channel = resolveChannel(ctx.message, ctx.args[1]);
        if (!channel?.isSendable?.()) return ctx.fail('Salon introuvable', 'Mentionne un salon textuel.');
        config.channelId = channel.id;
        db.save();
        return ctx.ok('Salon de bienvenue configuré', `<#${channel.id}>`);
      }

      if (sub === 'message') {
        const text = ctx.args.slice(1).join(' ').trim();
        if (!text) return ctx.fail('Message manquant', 'Utilise `+welcome message Bienvenue {user} sur {server} !`');
        config.message = text;
        db.save();
        return ctx.ok('Message de bienvenue enregistré', text, [
          { name: 'Variables', value: '`{user}`, `{username}`, `{server}`, `{membercount}`' },
        ]);
      }

      if (sub === 'test') {
        const channel = ctx.guild.channels.cache.get(config.channelId) ?? ctx.channel;
        if (!channel?.isSendable?.()) return ctx.fail('Salon introuvable', 'Configure un salon avec `+welcome channel #salon`.');
        await channel.send(messagePayload(ctx.member, replacePlaceholders(config.message, ctx.member)));
        return ctx.ok('Message de test envoyé', `<#${channel.id}>`);
      }

      const value = toggleValue(sub);
      if (value === null) {
        return ctx.info('Messages de bienvenue', `État : ${config.enabled ? 'ACTIF' : 'INACTIF'}`, [
          { name: 'Salon', value: config.channelId ? `<#${config.channelId}>` : 'Non configuré' },
          { name: 'Message', value: config.message },
          { name: 'Commandes', value: '`+welcome on|off|channel|message|test`' },
        ]);
      }

      config.enabled = value;
      if (!config.channelId) config.channelId = ctx.channel.id;
      db.save();

      return ctx.ok(`Bienvenue ${value ? 'activée' : 'désactivée'}`, value ? `Les nouveaux membres seront accueillis dans <#${config.channelId}>.` : null);
    },
  },
  {
    name: 'goodbye',
    category: 'automation',
    description: 'Configurer les messages de départ',
    usage: '+goodbye <on|off|channel <#salon>|message <texte>|test>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const config = ctx.cfg.goodbye;
      const sub = (ctx.args[0] || '').toLowerCase();

      if (sub === 'channel') {
        const channel = resolveChannel(ctx.message, ctx.args[1]);
        if (!channel?.isSendable?.()) return ctx.fail('Salon introuvable', 'Mentionne un salon textuel.');
        config.channelId = channel.id;
        db.save();
        return ctx.ok('Salon de départ configuré', `<#${channel.id}>`);
      }

      if (sub === 'message') {
        const text = ctx.args.slice(1).join(' ').trim();
        if (!text) return ctx.fail('Message manquant', 'Utilise `+goodbye message {username} a quitté {server}.`');
        config.message = text;
        db.save();
        return ctx.ok('Message de départ enregistré', text, [
          { name: 'Variables', value: '`{user}`, `{username}`, `{server}`, `{membercount}`' },
        ]);
      }

      if (sub === 'test') {
        const channel = ctx.guild.channels.cache.get(config.channelId) ?? ctx.channel;
        if (!channel?.isSendable?.()) return ctx.fail('Salon introuvable', 'Configure un salon avec `+goodbye channel #salon`.');
        await channel.send(messagePayload(ctx.member, replacePlaceholders(config.message, ctx.member)));
        return ctx.ok('Message de test envoyé', `<#${channel.id}>`);
      }

      const value = toggleValue(sub);
      if (value === null) {
        return ctx.info('Messages de départ', `État : ${config.enabled ? 'ACTIF' : 'INACTIF'}`, [
          { name: 'Salon', value: config.channelId ? `<#${config.channelId}>` : 'Non configuré' },
          { name: 'Message', value: config.message },
          { name: 'Commandes', value: '`+goodbye on|off|channel|message|test`' },
        ]);
      }

      config.enabled = value;
      if (!config.channelId) config.channelId = ctx.channel.id;
      db.save();

      return ctx.ok(`Messages de départ ${value ? 'activés' : 'désactivés'}`, value ? `Les départs seront annoncés dans <#${config.channelId}>.` : null);
    },
  },
  {
    name: 'autorole',
    category: 'automation',
    description: 'Attribution automatique des rôles',
    usage: '+autorole <on|off|add <@role>|remove <@role>|list>',
    userPerms: ['ManageGuild'],
    botPerms: ['ManageRoles'],
    async execute(ctx) {
      const config = ctx.cfg.autorole;
      const sub = (ctx.args[0] || '').toLowerCase();

      if (sub === 'add') {
        const { role } = resolveRole(ctx.message, ctx.args.slice(1));
        if (!role) return ctx.fail('Rôle introuvable', 'Mentionne un rôle valide.');
        if (role.managed) return ctx.fail('Rôle géré', 'Ce rôle est géré par une intégration.');
        if (role.position >= ctx.guild.members.me.roles.highest.position) {
          return ctx.fail('Hiérarchie insuffisante', 'Ce rôle est au-dessus de mon rôle le plus haut.');
        }
        if (!config.roles.includes(role.id)) config.roles.push(role.id);
        db.save();
        return ctx.ok('Rôle automatique ajouté', `<@&${role.id}>`, [{ name: 'Rôles', value: config.roles.map((id) => `<@&${id}>`).join(', ') }]);
      }

      if (sub === 'remove') {
        const { role } = resolveRole(ctx.message, ctx.args.slice(1));
        if (!role) return ctx.fail('Rôle introuvable', 'Mentionne un rôle valide.');
        config.roles = config.roles.filter((id) => id !== role.id);
        db.save();
        return ctx.ok('Rôle automatique retiré', `<@&${role.id}>`);
      }

      if (sub === 'list') {
        return ctx.info('Rôles automatiques', config.roles.length ? config.roles.map((id) => `<@&${id}>`).join('\n') : 'Aucun rôle configuré.');
      }

      const value = toggleValue(sub);
      if (value === null) {
        return ctx.info('Autorole', `État : ${config.enabled ? 'ACTIF' : 'INACTIF'}`, [
          { name: 'Rôles', value: config.roles.map((id) => `<@&${id}>`).join(', ') || 'Aucun' },
          { name: 'Commandes', value: '`+autorole on|off|add|remove|list`' },
        ]);
      }

      config.enabled = value;
      db.save();
      return ctx.ok(`Autorole ${value ? 'activé' : 'désactivé'}`, value ? 'Les nouveaux membres recevront les rôles configurés.' : null);
    },
  },
  {
    name: 'reactionrole',
    category: 'automation',
    description: 'Créer des rôles par bouton',
    usage: '+reactionrole <create <#salon> <@role> [titre]|remove <id>|list>',
    userPerms: ['ManageRoles'],
    botPerms: ['ManageRoles'],
    async execute(ctx) {
      const config = ctx.cfg;
      const sub = (ctx.args[0] || '').toLowerCase();

      if (sub === 'create') {
        const channel = resolveChannel(ctx.message, ctx.args[1]);
        if (!channel?.isSendable?.()) return ctx.fail('Salon introuvable', 'Mentionne un salon textuel.');

        const { role } = resolveRole(ctx.message, ctx.args.slice(2));
        if (!role) return ctx.fail('Rôle introuvable', 'Mentionne le rôle à attribuer.');
        if (role.position >= ctx.guild.members.me.roles.highest.position) {
          return ctx.fail('Hiérarchie insuffisante', 'Ce rôle est au-dessus de mon rôle le plus haut.');
        }

        const title = ctx.args.slice(3).join(' ').trim() || `Rôle ${role.name}`;
        const id = `rr${randomId()}`;

        const message = await channel.send(
          comp.payload(
            comp.panel({
              title,
              body: `Clique sur le bouton pour obtenir le rôle <@&${role.id}>.`,
              rows: [comp.row(comp.button(`rr:${id}`, role.name, 1))],
              footer: 'VORTEX AGENT - Rôles par bouton',
              color: 0x5865f2,
            }),
          ),
        );

        config.reactionRoles.push({
          id,
          channelId: channel.id,
          messageId: message.id,
          roleId: role.id,
          title,
        });
        db.save();

        return ctx.ok('Panneau de rôle créé', null, [
          { name: 'Identifiant', value: id },
          { name: 'Salon', value: `<#${channel.id}>` },
          { name: 'Rôle', value: `<@&${role.id}>` },
        ]);
      }

      if (sub === 'remove') {
        const id = (ctx.args[1] || '').trim();
        const panel = config.reactionRoles.find((entry) => entry.id === id);
        if (!panel) return ctx.fail('Panneau introuvable', 'Vérifie l’identifiant avec `+reactionrole list`.');

        const channel = ctx.guild.channels.cache.get(panel.channelId);
        if (channel) {
          const message = await channel.messages.fetch(panel.messageId).catch(() => null);
          if (message) await message.delete().catch(() => null);
        }

        config.reactionRoles = config.reactionRoles.filter((entry) => entry.id !== id);
        db.save();
        return ctx.ok('Panneau supprimé', id);
      }

      if (sub === 'list' || !sub) {
        if (!config.reactionRoles.length) return ctx.info('Aucun panneau', 'Utilise `+reactionrole create #salon @role Titre`.');
        const body = config.reactionRoles
          .map((entry) => `**${entry.id}** - ${entry.title}\n<@&${entry.roleId}> dans <#${entry.channelId}>`)
          .join('\n\n');
        return ctx.info('Panneaux de rôles', body);
      }

      return ctx.fail('Sous-commande inconnue', 'Utilise `create`, `remove` ou `list`.');
    },
  },
  {
    name: 'autoresponder',
    category: 'automation',
    description: 'Configurer les réponses automatiques',
    usage: '+autoresponder <add <déclencheur> | <réponse>|remove <id>|list>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const config = ctx.cfg;
      const sub = (ctx.args[0] || '').toLowerCase();

      if (sub === 'add') {
        const raw = ctx.args.slice(1).join(' ');
        const separator = raw.indexOf('|');
        if (separator === -1) {
          return ctx.fail('Format invalide', 'Utilise `+autoresponder add mot-clé | Réponse automatique`.');
        }

        const trigger = raw.slice(0, separator).trim();
        const response = raw.slice(separator + 1).trim();
        if (!trigger || !response) return ctx.fail('Format invalide', 'Le déclencheur et la réponse sont obligatoires.');

        const id = `ar${randomId()}`;
        config.autoresponders.push({ id, trigger, response });
        db.save();

        return ctx.ok('Réponse automatique créée', null, [
          { name: 'Identifiant', value: id },
          { name: 'Déclencheur', value: trigger },
          { name: 'Réponse', value: response },
          { name: 'Déclenchement', value: 'Le message contient le déclencheur, sans distinction de casse' },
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

      if (sub === 'list' || !sub) {
        if (!config.autoresponders.length) return ctx.info('Aucune réponse automatique', 'Utilise `+autoresponder add mot-clé | Réponse`.');
        const body = config.autoresponders
          .map((entry) => `**${entry.id}** - ${entry.trigger}\n> ${entry.response}`)
          .join('\n\n');
        return ctx.info('Réponses automatiques', body);
      }

      return ctx.fail('Sous-commande inconnue', 'Utilise `add`, `remove` ou `list`.');
    },
  },
  {
    name: 'schedule',
    category: 'automation',
    description: 'Programmer des messages',
    usage: '+schedule <add <#salon> <durée|daily HH:MM> <message>|remove <id>|list>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const config = ctx.cfg;
      const sub = (ctx.args[0] || '').toLowerCase();

      if (sub === 'add') {
        const channel = resolveChannel(ctx.message, ctx.args[1]);
        if (!channel?.isSendable?.()) return ctx.fail('Salon introuvable', 'Mentionne un salon textuel.');

        let mode = 'once';
        let nextRun = null;
        let content = '';

        if ((ctx.args[2] || '').toLowerCase() === 'daily') {
          const time = parseTimeOfDay(ctx.args[3]);
          if (!time) return ctx.fail('Heure invalide', 'Utilise `+schedule add #salon daily 18:30 Message`.');
          mode = 'daily';
          nextRun = nextDailyRun(time);
          content = ctx.args.slice(4).join(' ').trim();
          const id = `sch${randomId()}`;
          if (!content) return ctx.fail('Message manquant', 'Ajoute le texte à publier après l’heure.');

          config.schedules.push({ id, channelId: channel.id, content, mode, time, nextRun, createdAt: Date.now() });
          db.save();

          return ctx.ok('Message quotidien programmé', null, [
            { name: 'Identifiant', value: id },
            { name: 'Salon', value: `<#${channel.id}>` },
            { name: 'Heure', value: `${ctx.args[3]} (heure du serveur)` },
            { name: 'Prochaine diffusion', value: formatTimestamp(nextRun) },
          ]);
        }

        const duration = parseDuration(ctx.args[2]);
        if (!duration) return ctx.fail('Durée invalide', 'Utilise `+schedule add #salon 2h Message` ou `daily 18:00 Message`.');
        content = ctx.args.slice(3).join(' ').trim();
        if (!content) return ctx.fail('Message manquant', 'Ajoute le texte à publier après la durée.');
        nextRun = Date.now() + duration;

        const id = `sch${randomId()}`;
        config.schedules.push({ id, channelId: channel.id, content, mode, time: null, nextRun, createdAt: Date.now() });
        db.save();

        return ctx.ok('Message programmé', null, [
          { name: 'Identifiant', value: id },
          { name: 'Salon', value: `<#${channel.id}>` },
          { name: 'Dans', value: formatDuration(duration) },
          { name: 'Diffusion', value: formatTimestamp(nextRun, 'R') },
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
        if (!config.schedules.length) return ctx.info('Aucune programmation', 'Utilise `+schedule add #salon 2h Votre message`.');
        const body = config.schedules
          .map((entry) => `**${entry.id}** - ${entry.mode === 'daily' ? 'quotidien' : 'unique'}\n<#${entry.channelId}> - ${formatTimestamp(entry.nextRun, 'R')}\n> ${entry.content.slice(0, 120)}`)
          .join('\n\n');
        return ctx.info('Messages programmés', body);
      }

      return ctx.fail('Sous-commande inconnue', 'Utilise `add`, `remove` ou `list`.');
    },
  },
  {
    name: 'statusrole',
    category: 'automation',
    description: 'Configurer les rôles selon le statut',
    usage: '+statusrole <add <@role> <texte>|remove <id>|list|on|off>',
    userPerms: ['ManageRoles'],
    botPerms: ['ManageRoles'],
    async execute(ctx) {
      const config = ctx.cfg.statusRoles;
      const sub = (ctx.args[0] || '').toLowerCase();

      if (sub === 'add') {
        const { role, rest } = resolveRole(ctx.message, ctx.args.slice(1));
        const text = rest.join(' ').trim();

        if (!role) return ctx.fail('Rôle introuvable', 'Mentionne le rôle à attribuer.');
        if (!text) return ctx.fail('Texte manquant', 'Indique le texte à détecter dans le statut personnalisé.\n`+statusrole add @role youtube`');
        if (role.position >= ctx.guild.members.me.roles.highest.position) {
          return ctx.fail('Hiérarchie insuffisante', 'Ce rôle est au-dessus de mon rôle le plus haut.');
        }

        config.counter += 1;
        config.entries.push({ id: config.counter, roleId: role.id, text });
        db.save();

        return ctx.ok('Rôle de statut ajouté', null, [
          { name: 'Rôle', value: `<@&${role.id}>` },
          { name: 'Texte détecté', value: text },
          { name: 'Identifiant', value: `${config.counter}` },
        ]);
      }

      if (sub === 'remove') {
        const id = Number.parseInt(ctx.args[1], 10);
        if (!Number.isFinite(id)) return ctx.fail('Identifiant invalide', 'Utilise `+statusrole remove <id>`.');
        config.entries = config.entries.filter((entry) => entry.id !== id);
        db.save();
        return ctx.ok('Rôle de statut retiré', `#${id}`);
      }

      if (sub === 'list') {
        if (!config.entries.length) return ctx.info('Aucun rôle de statut', 'Utilise `+statusrole add @role texte`.');
        const body = config.entries.map((entry) => `**#${entry.id}** - <@&${entry.roleId}> si le statut contient « ${entry.text} »`).join('\n');
        return ctx.info('Rôles de statut', body);
      }

      const value = toggleValue(sub);
      if (value === null) {
        return ctx.info('Rôles de statut', `État : ${config.enabled ? 'ACTIF' : 'INACTIF'}`, [
          { name: 'Configurations', value: `${config.entries.length}` },
          { name: 'Commandes', value: '`+statusrole add|remove|list|on|off`' },
        ]);
      }

      config.enabled = value;
      db.save();
      return ctx.ok(`Rôles de statut ${value ? 'activés' : 'désactivés'}`, null);
    },
  },
  {
    name: 'suggestion',
    category: 'automation',
    description: 'Configurer et publier des suggestions',
    usage: '+suggestion <setup <#salon>|decisions <#salon>|texte>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const config = ctx.cfg.suggestions;
      const sub = (ctx.args[0] || '').toLowerCase();

      if (sub === 'setup') {
        const channel = resolveChannel(ctx.message, ctx.args[1]);
        if (!channel?.isSendable?.()) return ctx.fail('Salon introuvable', 'Mentionne le salon des suggestions.');
        config.channelId = channel.id;
        db.save();
        return ctx.ok('Suggestions configurées', `Les suggestions seront publiées dans <#${channel.id}>.`);
      }

      if (sub === 'decisions') {
        const channel = resolveChannel(ctx.message, ctx.args[1]);
        if (!channel?.isSendable?.()) return ctx.fail('Salon introuvable', 'Mentionne le salon de décisions.');
        config.decisionsChannelId = channel.id;
        db.save();
        return ctx.ok('Salon de décisions configuré', `Les suggestions acceptées ou refusées seront annoncées dans <#${channel.id}>.`);
      }

      const content = ctx.args.join(' ').trim();
      if (!content) {
        return ctx.info('Suggestions', null, [
          { name: 'Salon', value: config.channelId ? `<#${config.channelId}>` : 'Non configuré' },
          { name: 'Décisions', value: config.decisionsChannelId ? `<#${config.decisionsChannelId}>` : 'Non configuré' },
          { name: 'Publier', value: '`+suggestion Votre idée`' },
          { name: 'Configuration', value: '`+suggestion setup #salon` et `+suggestion decisions #salon`' },
        ]);
      }

      const channel = ctx.guild.channels.cache.get(config.channelId) ?? ctx.channel;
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

      const message = await channel.send(comp.payload(suggestions.buildPanel(suggestion)));
      suggestion.messageId = message.id;
      db.save();

      return ctx.ok('Suggestion publiée', null, [
        { name: 'Numéro', value: `#${id}` },
        { name: 'Salon', value: `<#${channel.id}>` },
      ]);
    },
  },
];

module.exports = automation;