'use strict';

const { Events } = require('discord.js');
const db = require('../core/database');
const logs = require('../core/logs');
const antiraid = require('../core/antiraid');
const { COLORS } = require('../core/constants');

module.exports = {
  name: Events.GuildUpdate ?? 'guildUpdate',
  async execute(client, oldGuild, newGuild) {
    const config = db.getGuild(newGuild.id);
    await antiraid.guard(newGuild, 'guildUpdate', newGuild);

    if (oldGuild.name !== newGuild.name) {
      await logs
        .emit(newGuild, config, 'server', {
          title: 'Nom du serveur modifié',
          fields: [
            { name: 'Avant', value: oldGuild.name },
            { name: 'Après', value: newGuild.name },
          ],
          color: COLORS.primary,
        })
        .catch(() => null);
    }

    if ((oldGuild.icon ?? null) !== (newGuild.icon ?? null)) {
      await logs
        .emit(newGuild, config, 'server', {
          title: 'Icône du serveur modifiée',
          body: newGuild.icon ? 'Une nouvelle icône est en place.' : 'L’icône a été retirée.',
          color: COLORS.primary,
        })
        .catch(() => null);
    }

    const before = oldGuild.vanityURLCode;
    const after = newGuild.vanityURLCode;
    if (before === after) return;

    const filters = require('../security/filters');
    config.vanity.code = config.vanity.code ?? before ?? null;
    db.save();

    await logs
      .emit(newGuild, config, 'server', {
        title: 'Invitation personnalisée modifiée',
        fields: [
          { name: 'Avant', value: before ? `discord.gg/${before}` : 'Aucune' },
          { name: 'Après', value: after ? `discord.gg/${after}` : 'Aucune' },
          { name: 'Verrou', value: config.vanity.lock ? 'Actif' : 'Inactif' },
        ],
        color: COLORS.security,
      })
      .catch(() => null);

    if (!config.vanity.lock || !before) return;

    await filters.logSecurity(
      newGuild,
      config,
      'Action requise - vanity protégée',
      'Le verrou de vanity est actif. Restaure le code depuis les paramètres du serveur.',
      [{ name: 'Code attendu', value: `discord.gg/${before}` }],
    );
  },
};
