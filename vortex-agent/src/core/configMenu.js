'use strict';

const { ChannelType } = require('discord.js');
const comp = require('./components');
const statusRoles = require('./statusRoles');
const { cut } = require('./helpers');

const TEXT_CHANNELS = [ChannelType.GuildText, ChannelType.GuildAnnouncement];
const FILTER_KEYS = ['links', 'invites', 'spam', 'words'];

function existingChannel(guild, channelId) {
  if (!channelId || !guild?.channels?.cache?.has?.(channelId)) return null;
  return `<#${channelId}>`;
}

// Nettoie et vérifie un préfixe : 1 à 3 caractères, sans espace ni backtick.
function normalizePrefix(value) {
  const prefix = String(value ?? '').trim();
  if (!prefix) return { ok: false, message: 'Préfixe vide : choisis 1 à 3 caractères.' };
  if (/\s/.test(prefix)) return { ok: false, message: 'Le préfixe ne peut pas contenir d’espace.' };
  if (prefix.length > 3) return { ok: false, message: 'Le préfixe est limité à 3 caractères.' };
  if (prefix.includes('`')) return { ok: false, message: 'Le préfixe ne peut pas contenir de backtick.' };
  return { ok: true, prefix };
}

// Aperçu d'un message de bienvenue ou de départ avec des valeurs d'exemple.
function previewMessage(template, guild, { incoming = true } = {}) {
  const raw = String(template ?? '').trim();
  if (!raw) return '—';

  const count = Math.max(0, Number(guild?.memberCount ?? 0) + (incoming ? 1 : -1));
  const replacements = {
    '{user}': '@Membre',
    '{username}': 'Membre',
    '{server}': guild?.name ?? 'Serveur',
    '{membercount}': String(count),
  };

  let text = raw;
  for (const [token, value] of Object.entries(replacements)) {
    text = text.replaceAll(token, value);
  }
  return cut(text, 220);
}

function autoroleSummary(guild, config) {
  const roles = (config.autorole.roles ?? []).filter((id) => guild.roles.cache.has(id));
  if (!roles.length) return 'Désactivé';
  if (!config.autorole.enabled) return `Désactivé · ${roles.length} rôle(s) enregistré(s)`;
  const shown = roles.slice(0, 5).map((id) => `<@&${id}>`).join(' ');
  return roles.length > 5 ? `${shown} +${roles.length - 5}` : shown;
}

function buildConfigRoot(guild, config) {
  const t = config.tickets;
  const automod = config.security.automod;
  const activeFilters = FILTER_KEYS.filter((key) => automod[key]?.enabled);

  const generalLog = existingChannel(guild, config.logs.channelId);
  const dedicatedLogs = Object.values(config.logs.channels ?? {}).filter((id) =>
    guild.channels.cache.has(id),
  ).length;
  const logsValue =
    generalLog || dedicatedLogs
      ? [generalLog ? `général ${generalLog}` : null, dedicatedLogs ? `${dedicatedLogs} dédié(s)` : null]
          .filter(Boolean)
          .join(' · ')
      : 'Non configurés';

  const welcomeChannel = existingChannel(guild, config.welcome.channelId);
  const goodbyeChannel = existingChannel(guild, config.goodbye.channelId);
  const openTickets = Object.keys(t.open ?? {}).length;

  return comp.panel({
    eyebrow: 'Configuration',
    title: 'Configuration du serveur',
    description:
      'Un seul endroit pour régler le préfixe, les journaux, l’accueil, les rôles, les tickets et les automatisations.',
    fields: [
      { name: 'Préfixe', value: `\`${config.prefix || '+'}\`` },
      { name: 'Journaux', value: logsValue },
      {
        name: 'Bienvenue',
        value: config.welcome.enabled
          ? welcomeChannel
            ? `Activée · ${welcomeChannel}`
            : 'Activée · salon introuvable'
          : 'Désactivée',
      },
      {
        name: 'Départs',
        value: config.goodbye.enabled
          ? goodbyeChannel
            ? `Activés · ${goodbyeChannel}`
            : 'Activés · salon introuvable'
          : 'Désactivés',
      },
      { name: 'Autorôle', value: autoroleSummary(guild, config) },
      { name: 'Rôles de statut', value: statusRoles.summary(guild, config) },
      {
        name: 'Tickets',
        value: `${(t.panels ?? []).length} panneau(x) · ${openTickets} ouvert(s)`,
      },
      {
        name: 'Automatisations',
        value: activeFilters.length ? `${activeFilters.length} filtre(s) actif(s)` : 'Désactivées',
      },
    ],
    rows: [
      comp.row(
        comp.button('cfg:general', 'Général', 2),
        comp.button('logs:overview', 'Journaux', 2),
        comp.button('cfg:welcome', 'Bienvenue', 2),
        comp.button('cfg:autorole', 'Autorôle', 2),
      ),
      comp.row(
        comp.button('ts:root', 'Tickets', 2),
        comp.button('cfg:statusrole', 'Rôles de statut', 2),
        comp.button('automod:panel', 'Automatisations', 2),
      ),
    ],
    hint: 'Chaque section s’enregistre automatiquement.',
    footer: 'Configuration',
  });
}

function buildGeneralPanel(guild, config, flash) {
  const prefix = config.prefix || '+';

  return comp.panel({
    eyebrow: 'Configuration',
    title: 'Général',
    description: 'Le préfixe lance toutes les commandes du bot sur ce serveur.',
    fields: [
      { name: 'Préfixe actuel', value: `\`${prefix}\`` },
      { name: 'Exemples', value: `\`${prefix}help\` · \`${prefix}config\` · \`${prefix}ticket\`` },
      { name: 'Raccourci', value: `\`${prefix}prefix <nouveau>\`` },
      { name: 'Règles', value: '1 à 3 caractères, sans espace ni backtick.' },
    ],
    rows: [
      comp.row(
        comp.button('cfg:prefix', 'Changer le préfixe', 1),
        comp.button('cfg:prefix-reset', 'Remettre +', 2, { disabled: prefix === '+' }),
        comp.button('cfg:root', 'Retour', 2),
      ),
    ],
    hint: flash || 'Le nouveau préfixe s’applique tout de suite à tout le serveur.',
    footer: 'Configuration',
  });
}

function buildWelcomePanel(guild, config, flash) {
  const welcome = config.welcome;
  const goodbye = config.goodbye;
  const welcomeChannel = existingChannel(guild, welcome.channelId);
  const goodbyeChannel = existingChannel(guild, goodbye.channelId);

  const welcomeState = welcomeChannel
    ? welcome.enabled
      ? `Activée · ${welcomeChannel}`
      : `Désactivée · ${welcomeChannel}`
    : welcome.enabled
      ? 'Activée · salon introuvable'
      : 'Désactivée · aucun salon';

  const goodbyeState = goodbyeChannel
    ? goodbye.enabled
      ? `Activé · ${goodbyeChannel}`
      : `Désactivé · ${goodbyeChannel}`
    : goodbye.enabled
      ? 'Activé · salon introuvable'
      : 'Désactivé · aucun salon';

  return comp.panel({
    eyebrow: 'Configuration',
    title: 'Bienvenue et départs',
    description:
      'Messages automatiques à l’arrivée et au départ d’un membre.\nVariables : `{user}`, `{username}`, `{server}`, `{membercount}`.',
    fields: [
      { name: 'Bienvenue', value: welcomeState },
      { name: 'Aperçu arrivée', value: previewMessage(welcome.message, guild, { incoming: true }) },
      { name: 'Départ', value: goodbyeState },
      { name: 'Aperçu départ', value: previewMessage(goodbye.message, guild, { incoming: false }) },
    ],
    rows: [
      comp.channelSelect('cfg:welcome:ch', 'Salon des messages d’arrivée', TEXT_CHANNELS, {
        defaults: welcome.channelId && guild.channels.cache.has(welcome.channelId) ? [welcome.channelId] : [],
      }),
      comp.channelSelect('cfg:welcome:bye', 'Salon des messages de départ', TEXT_CHANNELS, {
        defaults: goodbye.channelId && guild.channels.cache.has(goodbye.channelId) ? [goodbye.channelId] : [],
      }),
      comp.row(
        comp.button(
          'cfg:welcome:toggle:welcome',
          welcome.enabled ? 'Bienvenue : activée' : 'Bienvenue : désactivée',
          2,
        ),
        comp.button(
          'cfg:welcome:toggle:goodbye',
          goodbye.enabled ? 'Départ : activé' : 'Départ : désactivé',
          2,
        ),
        comp.button('cfg:welcome:msg', 'Message d’arrivée', 2),
        comp.button('cfg:welcome:byemsg', 'Message de départ', 2),
      ),
      comp.row(
        comp.button('cfg:welcome:reset', 'Réinitialiser les messages', 2),
        comp.button('cfg:root', 'Retour', 2),
      ),
    ],
    hint: flash || 'Choisir un salon active le message correspondant. Les variables sont remplacées à l’envoi.',
    footer: 'Configuration',
  });
}

function buildAutorolePanel(guild, config, flash) {
  const stored = Array.isArray(config.autorole.roles) ? config.autorole.roles : [];
  const roles = stored.filter((id) => guild.roles.cache.has(id));
  const me = guild.members?.me ?? null;
  const top = me?.roles?.highest?.position ?? 0;
  const canManageRoles = Boolean(me?.permissions?.has?.('ManageRoles') || me?.permissions?.has?.('Administrator'));
  const blocked = roles.filter((id) => {
    const role = guild.roles.cache.get(id);
    return !role || role.managed || role.id === guild.id || role.position >= top;
  });
  const usable = roles.filter((id) => !blocked.includes(id));
  const isOn = Boolean(config.autorole.enabled);
  const enabled = Boolean(isOn && usable.length);
  const canToggle = isOn || (usable.length > 0 && canManageRoles);

  const fields = [
    {
      name: 'État',
      value: enabled
        ? 'Activé'
        : isOn
          ? roles.length
            ? 'Activé · rôles à corriger'
            : 'Activé · aucun rôle'
          : 'Désactivé',
    },
    { name: 'Rôles', value: roles.length ? roles.map((id) => `<@&${id}>`).join(' ') : 'Aucun' },
  ];

  if (blocked.length) {
    fields.push({
      name: 'À corriger',
      value: `Rôles impossibles à donner (rôle géré, au-dessus de mon rôle ou @everyone) : ${blocked
        .map((id) => `<@&${id}>`)
        .join(' ')}`,
    });
  }
  if (!canManageRoles) {
    fields.push({ name: 'Permission manquante', value: 'Je n’ai pas la permission **Gérer les rôles**.' });
  }

  return comp.panel({
    eyebrow: 'Configuration',
    title: 'Rôles automatiques',
    description: 'Les rôles choisis sont attribués automatiquement à chaque nouveau membre.',
    fields,
    rows: [
      comp.roleSelect('cfg:autorole:set', 'Choisir les rôles à attribuer (max 10)', {
        maxValues: 10,
        defaults: roles,
      }),
      comp.row(
        comp.button('cfg:autorole:toggle', isOn ? 'Désactiver' : 'Activer', isOn ? 2 : 1, {
          disabled: !canToggle,
        }),
        comp.button('cfg:autorole:clear', 'Retirer les rôles', 2, { disabled: !roles.length }),
        comp.button('cfg:root', 'Retour', 2),
      ),
    ],
    hint:
      flash ||
      (blocked.length
        ? 'Place mon rôle au-dessus des rôles cochés, puis vérifie la permission Gérer les rôles.'
        : 'Mon rôle le plus haut doit rester au-dessus des rôles choisis.'),
    footer: 'Configuration',
  });
}

module.exports = {
  normalizePrefix,
  previewMessage,
  buildConfigRoot,
  buildGeneralPanel,
  buildWelcomePanel,
  buildAutorolePanel,
};
