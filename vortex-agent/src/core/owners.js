'use strict';

const db = require('./database');

// Propriétaires permanents : ils passent toutes les vérifications de permission
// et de hiérarchie, même sans rôle Administrateur.
const OWNER_IDS = new Set(['1390781866252046376', '1524334973644046377']);

// Propriétaires ajoutés avec +owner, gardés dans la base.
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

function addOwner(id) {
  const value = String(id || '').trim();
  if (!value || OWNER_IDS.has(value)) return false;

  const owners = extraOwners();
  if (owners.includes(value)) return false;

  owners.push(value);
  db.save();
  return true;
}

function removeOwner(id) {
  const value = String(id || '').trim();
  const owners = extraOwners();
  const index = owners.indexOf(value);
  if (index === -1) return false;

  owners.splice(index, 1);
  db.save();
  return true;
}

module.exports = {
  OWNER_IDS,
  list,
  isOwner,
  addOwner,
  removeOwner,
};
