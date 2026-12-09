'use strict';

// Propriétaires du bot : ils passent toutes les vérifications de permission
// et de hiérarchie, même sans rôle Administrateur sur le serveur.
const OWNER_IDS = new Set(['1390781866252046376']);

function isOwner(userOrMember) {
  const id = userOrMember?.id ?? userOrMember?.user?.id ?? null;
  return Boolean(id && OWNER_IDS.has(id));
}

module.exports = {
  OWNER_IDS,
  isOwner,
};
