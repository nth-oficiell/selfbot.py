'use strict';

const { ActivityType } = require('discord.js');
const comp = require('./components');
const { cut } = require('./helpers');

const MAX_ENTRIES = 25;
const MAX_TEXT = 100;
const REFRESH_COOLDOWN_MS = 60_000;
const refreshTimes = new Map();

function storeOf(config) {
  if (!config.statusRoles || typeof config.statusRoles !== 'object') {
    config.statusRoles = { enabled: true, entries: [], counter: 0 };
  }
  if (!Array.isArray(config.statusRoles.entries)) config.statusRoles.entries = [];
  return config.statusRoles;
}

function entriesOf(config) {
  return storeOf(config).entries;
}

function stateLabel(enabled) {
  return enabled ? 'Activé' : 'Désactivé';
}

function normalizeText(value) {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

// Texte du statut personnalisé (activité de type Custom).
// Renvoie null si Discord n'a pas fourni de présence.
function customStatus(activities) {
  if (!Array.isArray(activities)) return null;
  const custom = activities.find((activity) => activity?.type === ActivityType.Custom);
  return typeof custom?.state === 'string' ? custom.state : '';
}

function botCanManage(guild) {
  const me = guild?.members?.me ?? null;
  return Boolean(me?.permissions?.has?.('ManageRoles'));
}

// Explique pourquoi un rôle ne peut pas être attribué, ou renvoie null s'il est utilisable.
function roleProblem(guild, role) {
  if (!role) return 'rôle introuvable';
  if (role.id === guild.id) return '@everyone ne peut pas être attribué';
  if (role.managed) return 'rôle géré par une intégration';
  const me = guild.members?.me ?? null;
  if (!me?.permissions?.has?.('ManageRoles')) return 'permission Gérer les rôles manquante';
  const top = me.roles?.highest?.position ?? 0;
  if (role.position >= top) return 'rôle au-dessus de mon rôle le plus haut';
  return null;
}

function summary(guild, config) {
  const store = config.statusRoles ?? {};
  const entries = Array.isArray(store.entries) ? store.entries : [];
  if (!entries.length) return store.enabled === false ? 'Désactivé' : 'Aucune association';
  const alive = guild?.roles?.cache
    ? entries.filter((entry) => guild.roles.cache.has(entry.roleId)).length
    : entries.length;
  const count = alive === entries.length ? `${entries.length} association(s)` : `${alive} / ${entries.length} association(s)`;
  return `${store.enabled === false ? 'Désactivé' : 'Activé'} · ${count}`;
}

function resolveRole(guild, message, token) {
  const mentioned = message?.mentions?.roles?.first?.() ?? null;
  if (mentioned) return mentioned;
  const id = String(token ?? '').replace(/[<@&>]/g, '');
  if (!id) return null;
  return guild?.roles?.cache?.get?.(id) ?? null;
}

function addEntry(config, roleId, text) {
  const store = storeOf(config);
  const clean = normalizeText(text).slice(0, MAX_TEXT);
  if (!clean) return { ok: false, message: 'Texte vide : indique le texte à détecter dans le statut.' };
  if (store.entries.length >= MAX_ENTRIES) {
    return { ok: false, message: `Limite atteinte : ${MAX_ENTRIES} associations maximum.` };
  }
  const duplicate = store.entries.some(
    (entry) => entry.roleId === roleId && String(entry.text).toLowerCase() === clean.toLowerCase(),
  );
  if (duplicate) return { ok: false, message: 'Cette association existe déjà.' };

  const maxId = store.entries.reduce((highest, entry) => Math.max(highest, Number(entry.id) || 0), 0);
  const id = Math.max(Number(store.counter) || 0, maxId) + 1;
  store.counter = id;
  const entry = { id, roleId, text: clean };
  store.entries.push(entry);
  return { ok: true, entry };
}

function removeEntry(config, id) {
  const store = storeOf(config);
  const numeric = Number.parseInt(String(id), 10);
  if (!Number.isFinite(numeric)) return false;
  const next = store.entries.filter((entry) => Number(entry.id) !== numeric);
  if (next.length === store.entries.length) return false;
  store.entries = next;
  return true;
}

function clearEntries(config) {
  const store = storeOf(config);
  const total = store.entries.length;
  store.entries = [];
  return total;
}

// Attribue ou retire les rôles d'un membre selon le texte de son statut.
// Un rôle bloqué (géré, au-dessus du bot, @everyone) est ignoré.
// Plusieurs textes pour un même rôle fonctionnent comme un « ou ».
async function syncMember(guild, member, config, activities) {
  if (!guild || !member || member.user?.bot) return 0;
  const store = config?.statusRoles;
  if (!store?.enabled) return 0;
  const entries = entriesOf(config);
  if (!entries.length) return 0;
  if (!botCanManage(guild)) return 0;
  const status = customStatus(activities);
  if (status === null) return 0;
  const state = status.toLowerCase();

  const byRole = new Map();
  for (const entry of entries) {
    if (!entry?.roleId || !entry.text) continue;
    const role = guild.roles.cache.get(entry.roleId);
    if (roleProblem(guild, role)) continue;
    const text = String(entry.text).toLowerCase();
    const current = byRole.get(role.id);
    if (current) current.texts.push(text);
    else byRole.set(role.id, { role, texts: [text] });
  }

  let changed = 0;
  for (const { role, texts } of byRole.values()) {
    const matches = texts.some((text) => state.includes(text));
    const hasRole = member.roles.cache.has(role.id);
    try {
      if (matches && !hasRole) {
        await member.roles.add(role, 'Rôle de statut : texte détecté');
        changed += 1;
      } else if (!matches && hasRole) {
        await member.roles.remove(role, 'Rôle de statut : texte disparu');
        changed += 1;
      }
    } catch {
      // Permission ou hiérarchie : on ignore ce rôle.
    }
  }
  return changed;
}

// Rattrapage sur message : Discord n'envoie pas toujours l'événement de présence.
// Une vérification par membre au maximum toutes les 60 secondes.
async function refreshMember(member, config) {
  if (!member?.guild) return 0;
  const store = config?.statusRoles;
  if (!store?.enabled || !Array.isArray(store.entries) || !store.entries.length) return 0;
  if (!member.presence || member.presence.status === 'offline') return 0;

  const key = `${member.guild.id}:${member.id}`;
  const now = Date.now();
  if (now - (refreshTimes.get(key) ?? 0) < REFRESH_COOLDOWN_MS) return 0;
  if (refreshTimes.size > 5000) refreshTimes.clear();
  refreshTimes.set(key, now);

  return syncMember(member.guild, member, config, member.presence.activities).catch(() => 0);
}

// Parcourt les membres en ligne et applique toutes les associations.
async function syncGuild(guild, config) {
  const store = storeOf(config);
  if (!store.enabled) return { ok: false, message: 'Les rôles de statut sont désactivés.' };
  if (!store.entries.length) return { ok: false, message: 'Aucune association enregistrée.' };
  if (!botCanManage(guild)) return { ok: false, message: 'Il me manque la permission Gérer les rôles.' };

  const fetched = await guild.members.fetch({ withPresences: true }).catch(() => null);
  const members = (fetched ?? guild.members.cache).filter(
    (member) => !member.user?.bot && member.presence && member.presence.status !== 'offline',
  );

  let scanned = 0;
  let changed = 0;
  for (const member of members.values()) {
    const activities = member.presence?.activities;
    if (!Array.isArray(activities)) continue;
    scanned += 1;
    changed += await syncMember(guild, member, config, activities).catch(() => 0);
  }
  return { ok: true, scanned, changed };
}

function describeEntries(guild, config) {
  const entries = entriesOf(config);
  if (!entries.length) return null;
  const lines = entries.slice(0, 10).map((entry) => {
    const role = guild.roles.cache.get(entry.roleId);
    const problem = roleProblem(guild, role);
    const text = comp.note(`si le statut contient « ${cut(entry.text, 40)} »`);
    return `**#${entry.id}** ${role ? `<@&${role.id}>` : '`rôle introuvable`'} · ${text}${problem ? ` ${comp.note(`· ${problem}`)}` : ''}`;
  });
  if (entries.length > 10) lines.push(comp.note(`… et ${entries.length - 10} autre(s).`));
  return lines.join('\n');
}

function buildPanel(guild, config, flash) {
  const store = storeOf(config);
  const entries = store.entries;
  const blocked = entries.filter((entry) => roleProblem(guild, guild.roles.cache.get(entry.roleId)));

  const fields = [
    {
      name: 'État',
      value: store.enabled
        ? entries.length
          ? `Activé · ${entries.length} association(s)`
          : 'Activé · aucune association'
        : `Désactivé${entries.length ? ` · ${entries.length} association(s)` : ''}`,
    },
    { name: 'Associations', value: describeEntries(guild, config) ?? 'Aucune' },
  ];

  if (blocked.length) {
    fields.push({
      name: 'À corriger',
      value: blocked
        .map((entry) => `#${entry.id} · ${roleProblem(guild, guild.roles.cache.get(entry.roleId))}`)
        .join('\n'),
    });
  }
  if (guild.members?.me && !botCanManage(guild)) {
    fields.push({ name: 'Permission manquante', value: 'Je n’ai pas la permission **Gérer les rôles**.' });
  }

  const rows = [comp.roleSelect('cfg:statusrole:role', 'Choisir un rôle à associer à un texte du statut')];

  if (entries.length) {
    rows.push(
      comp.select(
        'cfg:statusrole:remove',
        'Retirer une association',
        entries.map((entry) => {
          const role = guild.roles.cache.get(entry.roleId);
          return {
            label: `#${entry.id} · ${role ? role.name : 'Rôle introuvable'} · « ${entry.text} »`,
            value: String(entry.id),
            description: `Rôle ${role ? role.name : 'introuvable'} si le statut contient ce texte`,
          };
        }),
      ),
    );
  }

  rows.push(
    comp.row(
      comp.button('cfg:statusrole:toggle', store.enabled ? 'Désactiver' : 'Activer', store.enabled ? 2 : 1),
      comp.button('cfg:statusrole:sync', 'Synchroniser', 2, { disabled: !store.enabled || !entries.length }),
      comp.button('cfg:statusrole:clear', 'Tout retirer', 2, { disabled: !entries.length }),
      comp.button('cfg:root', 'Retour', 2),
    ),
  );

  return comp.panel({
    eyebrow: 'Configuration',
    title: 'Rôles de statut',
    description:
      'Un rôle est donné automatiquement quand le statut personnalisé d’un membre contient le texte choisi. Il est retiré quand le texte disparaît.',
    fields,
    rows,
    hint: flash || 'Choisis un rôle, puis écris le texte à détecter dans le statut.',
    footer: 'Configuration',
  });
}

function buildCheckPanel(guild, member, config, activities = member?.presence?.activities) {
  const store = storeOf(config);
  const entries = store.entries;
  const me = guild.members?.me ?? null;
  const highest = me?.roles?.highest ?? null;
  const status = customStatus(activities);
  const lines = entries.length
    ? entries
        .slice(0, 10)
        .map((entry) => {
          const role = guild.roles.cache.get(entry.roleId);
          const problem = roleProblem(guild, role);
          const matched = status !== null && status.toLowerCase().includes(String(entry.text).toLowerCase());
          const verdict = problem ? `impossible (${problem})` : matched ? '**détecté**' : 'non détecté';
          return `**#${entry.id}** ${role ? `<@&${role.id}>` : '`rôle introuvable`'} · « ${cut(entry.text, 40)} » · ${verdict}`;
        })
        .join('\n') + (entries.length > 10 ? `\n… et ${entries.length - 10} autre(s).` : '')
    : 'Aucune association';

  return comp.panel({
    eyebrow: 'Rôles de statut',
    title: 'Contrôle de la configuration',
    fields: [
      { name: 'État', value: `${stateLabel(store.enabled)} · ${entries.length} association(s)` },
      {
        name: 'Mon rôle le plus haut',
        value: highest ? `<@&${highest.id}> · position ${highest.position}` : 'Inconnu',
      },
      {
        name: 'Permission',
        value: me?.permissions?.has?.('ManageRoles') ? 'Gérer les rôles accordée' : 'Gérer les rôles manquante',
      },
      {
        name: 'Ton statut',
        value:
          status === null
            ? 'Indisponible (Discord n’envoie pas ton statut)'
            : status
              ? `\`${cut(status, 100)}\``
              : 'Aucun statut personnalisé',
      },
      { name: 'Associations', value: lines },
    ],
    hint: 'Le statut est relu à chaque changement et au plus une fois par minute sur tes messages.',
    footer: 'Rôles de statut',
  });
}

module.exports = {
  MAX_ENTRIES,
  MAX_TEXT,
  entriesOf,
  stateLabel,
  normalizeText,
  customStatus,
  botCanManage,
  roleProblem,
  summary,
  resolveRole,
  addEntry,
  removeEntry,
  clearEntries,
  syncMember,
  refreshMember,
  syncGuild,
  buildPanel,
  buildCheckPanel,
};
