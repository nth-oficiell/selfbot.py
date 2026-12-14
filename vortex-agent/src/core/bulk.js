'use strict';

// État des actions longues, pour pouvoir les arrêter depuis une autre commande.
const unbanAll = { running: false, cancelled: false, startedAt: null };

module.exports = {
  unbanAll,
};
