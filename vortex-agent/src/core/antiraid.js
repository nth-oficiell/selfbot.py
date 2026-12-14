'use strict';

// Anti-raid modulaire : un module par type d'action sensible.
// Chaque module compte les événements d'une fenêtre et applique sa sanction.
const { AuditLogEvent } = require('discord.js');
const comp = require('./components');
const db = require('./database');
const filters = require('../security/filters');
const { COLORS } = require('./constants');
const { isOwner } = require('./owners');

const MODULES = {
  channelCreate: { label: 'Salon créé', description: 'Créations de salons en rafale', event: AuditLogEvent.ChannelCreate },
  channelDelete: { label: 'Salon supprimé', description: 'Suppressions de salons en rafale', event: AuditLogEvent.ChannelDelete },
  roleCreate: { label: 'Rôle créé', description: 'Créations de rôles en rafale', event: AuditLogEvent.RoleCreate },
  roleDelete: { label: 'Rôle supprimé', description: 'Suppressions de rôles en rafale', event: AuditLogEvent.RoleDelete },
  guildUpdate: { label: 'Serveur modifié', description: 'Nom, icône ou réglages changés', event: AuditLogEvent.GuildUpdate },
  inviteCreate: { label: 'Invitation créée', description: 'Invitations créées en rafale', event: AuditLogEvent.InviteCreate },
  botAdd: { label: 'Bot ajouté', description: 'Ajout de bots sur le serveur', event: AuditLogEvent.BotAdd },
};

const ACTIONS = {
  log: 'Journal seul',
  delete: 'Supprimer',
  lockdown: 'Mode raid',
  kick: 'Expulser l’auteur',
  ban: 'Bannir l’auteur',
};

const DEFAULTS = { enabled: false, action: 'log', threshold: 3, windowSeconds: 20 };

// Compteurs : guildId -> typeId -> [horodatages]
const counters = new Map();

function label(id) {
  return MODULES[id]?.label ?? id;
}

function settings(config) {
  const raid = config.security.antiraid;
  if (!raid.modules || typeof raid.modules !== 'object') raid.modules = {};

  for (const id of Object.keys(MODULES)) {
    const current = raid.modules[id];
    raid.modules[id] = {
      enabled: current?.enabled ?? DEFAULTS.enabled,
      action: ACTIONS[current?.action] ? current.action : DEFAULTS.action,
      threshold: current?.threshold ?? DEFAULTS.threshold,
      windowSeconds: current?.windowSeconds ?? DEFAULTS.windowSeconds,
    };
  }

  return raid;
}

function track(guildId, typeId, windowSeconds) {
  const now = Date.now();
  const perGuild = counters.get(guildId) ?? new Map();
  counters.set(guildId, perGuild);

  const window = Math.max(1, Number(windowSeconds) || DEFAULTS.windowSeconds) * 1000;
  const list = (perGuild.get(typeId) ?? []).filter((time) => now - time < window);
  list.push(now);
  perGuild.set(typeId, list);

  return list.length;
}

function reset(guildId, typeId) {
  counters.get(guildId)?.delete(typeId);
}

async function findExecutor(guild, typeId) {
  const definition = MODULES[typeId];
  if (!definition) return null;

  const audit = await guild.fetchAuditLogs({ type: definition.event, limit: 6 }).catch(() => null);
  if (!audit) return null;

  const now = Date.now();
  const me = guild.client?.user?.id ?? null;
  const entry = [...audit.entries.values()].find(
    (item) => now - item.createdTimestamp < 20000 && item.executorId && item.executorId !== me,
  );

  if (!entry) return null;
  return { id: entry.executorId, tag: entry.executor?.tag ?? entry.executorId };
}

async function applySanction(guild, executorId, action) {
  const member = await guild.members.fetch(executorId).catch(() => null);
  if (!member) return 'Auteur introuvable';

  if (member.id === guild.ownerId) return 'Propriétaire du serveur protégé';
  if (member.id === guild.client?.user?.id) return 'Bot protégé';
  if (isOwner(member)) return 'Propriétaire du bot protégé';

  if (action === 'kick') {
    if (!member.kickable) return 'Expulsion refusée';
    const done = await member.kick('Anti-raid VORTEX').then(() => true).catch(() => false);
    return done ? `<@${member.id}> expulsé` : 'Expulsion refusée';
  }

  if (!member.bannable) return 'Bannissement refusé';
  const done = await member.ban({ reason: 'Anti-raid VORTEX' }).then(() => true).catch(() => false);
  return done ? `<@${member.id}> banni` : 'Bannissement refusé';
}

async function punish(guild, config, typeId, module, target) {
  // Supprimer un élément déjà supprimé n'a pas de sens : on bascule en mode raid.
  const action = module.action === 'delete' && typeId.endsWith('Delete') ? 'lockdown' : module.action;
  const details = [];

  if (action === 'delete' && typeof target?.delete === 'function') {
    const done = await target.delete('Anti-raid VORTEX').then(() => true).catch(() => false);
    details.push(done ? 'Élément supprimé' : 'Suppression refusée');
  }

  if (action === 'lockdown') {
    config.security.raidmode.enabled = true;
    db.save();
    details.push('Mode raid activé');
  }

  if (action === 'kick' || action === 'ban') {
    const executor = await findExecutor(guild, typeId);
    details.push(executor ? await applySanction(guild, executor.id, action) : 'Auteur introuvable');
  }

  await filters
    .logSecurity(guild, config, `Anti-raid · ${label(typeId)}`, null, [
      { name: 'Action', value: ACTIONS[module.action] ?? module.action },
      { name: 'Détail', value: details.join(' · ') || 'Aucune action' },
      { name: 'Règle', value: `${module.threshold} événements en ${module.windowSeconds} s` },
    ])
    .catch(() => null);
}

async function guard(guild, typeId, target) {
  try {
    if (!guild || !MODULES[typeId]) return false;

    const config = db.getGuild(guild.id);
    const raid = settings(config);
    const module = raid.modules[typeId];
    if (!module.enabled) return false;

    const count = track(guild.id, typeId, module.windowSeconds);
    if (count < module.threshold) return false;

    reset(guild.id, typeId);
    await punish(guild, config, typeId, module, target);
    return true;
  } catch (error) {
    console.error('[ANTIRAID]', error.message);
    return false;
  }
}

function moduleSelect() {
  return comp.select(
    'raid:module',
    'Choisir un module',
    Object.entries(MODULES).map(([id, definition]) => ({
      label: definition.label,
      value: id,
      description: definition.description,
    })),
  );
}

function statusPanel(config) {
  const raid = settings(config);
  const active = Object.values(raid.modules).filter((module) => module.enabled).length;

  return comp.panel({
    body: `**Anti-raid** · ${active}/${Object.keys(MODULES).length} modules actifs`,
    fields: Object.entries(MODULES).map(([id, definition]) => ({
      name: definition.label,
      value: `${raid.modules[id].enabled ? 'actif' : 'inactif'} · ${ACTIONS[raid.modules[id].action]}`,
    })),
    rows: [moduleSelect()],
    color: COLORS.security,
    humor: false,
  });
}

function modulePanel(config, id) {
  const raid = settings(config);
  const module = raid.modules[id];

  if (!module) return statusPanel(config);

  return comp.panel({
    body: `**${label(id)}** · ${module.enabled ? 'actif' : 'inactif'}`,
    fields: [
      { name: 'Sanction', value: ACTIONS[module.action] ?? module.action },
      { name: 'Règle', value: `${module.threshold} événements en ${module.windowSeconds} s` },
    ],
    rows: [
      comp.select(`raid:toggle:${id}`, 'Activer ou désactiver', [
        { label: 'Activer', value: 'on' },
        { label: 'Désactiver', value: 'off' },
      ]),
      comp.select(
        `raid:action:${id}`,
        'Choisir la sanction',
        Object.entries(ACTIONS).map(([value, text]) => ({ label: text, value })),
      ),
      moduleSelect(),
    ],
    color: COLORS.security,
    humor: false,
  });
}

async function handleInteraction(interaction) {
  const [scope, action, id] = interaction.customId.split(':');
  if (scope !== 'raid') return null;

  const allowed = isOwner(interaction.member) || interaction.member?.permissions?.has('ManageGuild');
  if (!allowed) {
    return interaction.reply(
      comp.payload(comp.failure('Permission refusée', 'Il faut **Gérer le serveur**.'), { ephemeral: true }),
    );
  }

  const config = db.getGuild(interaction.guildId);
  const raid = settings(config);
  const value = interaction.values[0];

  if (action === 'module') {
    return interaction.update({ components: [modulePanel(config, value)] });
  }

  if (action === 'toggle' && raid.modules[id]) {
    raid.modules[id].enabled = value === 'on';
    db.save();
    return interaction.update({ components: [modulePanel(config, id)] });
  }

  if (action === 'action' && raid.modules[id] && ACTIONS[value]) {
    raid.modules[id].action = value;
    db.save();
    return interaction.update({ components: [modulePanel(config, id)] });
  }

  return null;
}

module.exports = {
  MODULES,
  ACTIONS,
  settings,
  track,
  guard,
  statusPanel,
  modulePanel,
  handleInteraction,
};
