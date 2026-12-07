'use strict';

const db = require('../core/database');
const filters = require('../security/filters');

module.exports = {
  name: 'guildUpdate',
  async execute(client, oldGuild, newGuild) {
    const before = oldGuild.vanityURLCode;
    const after = newGuild.vanityURLCode;
    if (before === after) return;

    const config = db.getGuild(newGuild.id);
    config.vanity.code = config.vanity.code ?? before ?? null;
    db.save();

    await filters.logSecurity(
      newGuild,
      config,
      'Vanity du serveur modifiée',
      'Le code d’invitation personnalisé a changé.',
      [
        { name: 'Ancienne valeur', value: before ? `discord.gg/${before}` : 'Aucune' },
        { name: 'Nouvelle valeur', value: after ? `discord.gg/${after}` : 'Aucune' },
        { name: 'Verrou', value: config.vanity.lock ? 'Actif' : 'Inactif' },
      ],
    );

    if (!config.vanity.lock || !before) return;

    await filters.logSecurity(
      newGuild,
      config,
      'Action requise - vanity protégée',
      `Le verrou de vanity est actif. Restaure le code depuis les paramètres du serveur.`,
      [{ name: 'Code attendu', value: `discord.gg/${before}` }],
    );
  },
};