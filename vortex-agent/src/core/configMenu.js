'use strict';

const { ChannelType } = require('discord.js');
const comp = require('./components');

function buildConfigRoot(guild, config) {
  const t = config.tickets;
  const logsConfigured = Boolean(config.logs.channelId || Object.keys(config.logs.channels ?? {}).length);
  const welcomeChannel = config.welcome.channelId && guild.channels.cache.has(config.welcome.channelId);
  const goodbyeChannel = config.goodbye.channelId && guild.channels.cache.has(config.goodbye.channelId);
  const roles = (config.autorole.roles ?? []).filter((id) => guild.roles.cache.has(id));
  const automod = config.security.automod;
  const activeFilters = ['links', 'invites', 'spam', 'words'].filter((key) => automod[key]?.enabled).length;

  return comp.panel({
    eyebrow: 'Configuration',
    title: 'Configuration du serveur',
    description: 'Gère les journaux, l’accueil, les rôles automatiques, les tickets et les automatisations.',
    fields: [
      { name: 'Préfixe', value: `\`${config.prefix || '+'}\`` },
      { name: 'Journaux', value: logsConfigured ? 'Configurés' : 'Non configurés' },
      {
        name: 'Bienvenue',
        value: config.welcome.enabled && welcomeChannel ? `Activée · <#${config.welcome.channelId}>` : 'Désactivée',
      },
      {
        name: 'Départ',
        value: config.goodbye.enabled && goodbyeChannel ? `Activé · <#${config.goodbye.channelId}>` : 'Désactivé',
      },
      { name: 'Autorôle', value: roles.length ? roles.map((id) => `<@&${id}>`).join(' ') : 'Désactivé' },
      {
        name: 'Tickets',
        value: `${(t.panels ?? []).length} panneau(x) · ${Object.keys(t.open ?? {}).length} ouvert(s)`,
      },
      { name: 'Automatisations', value: activeFilters ? `${activeFilters} filtre(s) actif(s)` : 'Désactivées' },
    ],
    rows: [
      comp.row(
        comp.button('logs:overview', 'Journaux', 2),
        comp.button('cfg:welcome', 'Bienvenue', 2),
        comp.button('cfg:autorole', 'Autorôle', 2),
        comp.button('ts:root', 'Tickets', 2),
        comp.button('automod:panel', 'Automatisations', 2),
      ),
    ],
    footer: 'Configuration',
  });
}

function buildWelcomePanel(guild, config) {
  const welcome = config.welcome;
  const goodbye = config.goodbye;

  return comp.panel({
    eyebrow: 'Configuration',
    title: 'Bienvenue et départs',
    description:
      'Messages envoyés à l’arrivée et au départ d’un membre.\nVariables : {user}, {username}, {server}, {membercount}.',
    fields: [
      {
        name: 'Bienvenue',
        value: `${welcome.enabled ? 'Activée' : 'Désactivée'} · ${
          welcome.channelId && guild.channels.cache.has(welcome.channelId)
            ? `<#${welcome.channelId}>`
            : 'aucun salon'
        }`,
      },
      { name: 'Message d’arrivée', value: welcome.message || '—' },
      {
        name: 'Départ',
        value: `${goodbye.enabled ? 'Activé' : 'Désactivé'} · ${
          goodbye.channelId && guild.channels.cache.has(goodbye.channelId)
            ? `<#${goodbye.channelId}>`
            : 'aucun salon'
        }`,
      },
      { name: 'Message de départ', value: goodbye.message || '—' },
    ],
    rows: [
      comp.channelSelect('cfg:welcome:ch', 'Salon des messages d’arrivée', [ChannelType.GuildText]),
      comp.channelSelect('cfg:welcome:bye', 'Salon des messages de départ', [ChannelType.GuildText]),
      comp.row(
        comp.button('cfg:welcome:toggle:welcome', welcome.enabled ? 'Bienvenue : activée' : 'Bienvenue : désactivée', 2),
        comp.button('cfg:welcome:toggle:goodbye', goodbye.enabled ? 'Départ : activé' : 'Départ : désactivé', 2),
        comp.button('cfg:welcome:msg', 'Message d’arrivée', 2),
        comp.button('cfg:welcome:byemsg', 'Message de départ', 2),
        comp.button('cfg:root', 'Retour', 2),
      ),
    ],
    hint: 'Choisir un salon active automatiquement le message correspondant.',
    footer: 'Configuration',
  });
}

function buildAutorolePanel(guild, config) {
  const roles = (config.autorole.roles ?? []).filter((id) => guild.roles.cache.has(id));

  return comp.panel({
    eyebrow: 'Configuration',
    title: 'Rôles automatiques',
    description: 'Les rôles choisis sont donnés automatiquement à chaque nouveau membre.',
    fields: [
      { name: 'État', value: config.autorole.enabled && roles.length ? 'Activé' : 'Désactivé' },
      { name: 'Rôles', value: roles.length ? roles.map((id) => `<@&${id}>`).join(' ') : 'Aucun' },
    ],
    rows: [
      comp.roleSelect('cfg:autorole:set', 'Choisir les rôles à attribuer (max 10)', { maxValues: 10 }),
      comp.row(comp.button('cfg:autorole:off', 'Désactiver', 2), comp.button('cfg:root', 'Retour', 2)),
    ],
    hint: 'Le rôle le plus haut du bot doit être au-dessus des rôles choisis.',
    footer: 'Configuration',
  });
}

module.exports = {
  buildConfigRoot,
  buildWelcomePanel,
  buildAutorolePanel,
};
