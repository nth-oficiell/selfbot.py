'use strict';

const db = require('./database');

// Propriétaires permanents : ils passent toutes les vérifications de permission.
const OWNER_IDS = new Set(['1390781866252046376', '1524334973644046377']);

function extraOwners() {
  try {
    const settings = db.getSettings();
    if (!Array.isArray(settings.owners)) settings.owners = [];
    return settings.owners;
  } catch {
    return [];
  }
}

function list() {
  return [...new Set([...OWNER_IDS, ...extraOwners()])];
}

function isOwner(userOrMember) {
  const id = userOrMember?.id ?? userOrMember?.user?.id ?? null;
  if (!id) return false;
  return OWNER_IDS.has(id) || extraOwners().includes(id);
}

module.exports = {
  OWNER_IDS,
  list,
  isOwner,
};
