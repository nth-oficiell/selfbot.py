'use strict';

const comp = require('../core/components');
const db = require('../core/database');
const { COLORS } = require('../core/constants');

const commands = [
  {
    name: 'humour',
    category: 'administration',
    description: 'Active ou coupe les petites phrases d’humour noir',
    userPerms: ['Administrator'],
    usage: '+humour <on|off>',
    async execute(ctx) {
      const settings = db.getSettings();
      const action = (ctx.args[0] ?? '').toLowerCase();

      if (action === 'on' || action === 'off') {
        settings.humor = action === 'on';
        db.save();

        return ctx.reply(
          comp.panel({
            eyebrow: 'Réglage',
            title: settings.humor ? 'Humour activé' : 'Humour coupé',
            body: settings.humor
              ? 'Une petite phrase revient au bas de chaque panneau.'
              : 'Plus aucune phrase d’humour. Les journaux et les messages privés de sanction restent sobres dans tous les cas.',
            fields: [{ name: 'Portée', value: 'Tous les serveurs du bot' }],
            footer: '+humour on|off',
            color: settings.humor ? COLORS.success : COLORS.muted,
            humor: false,
          }),
        );
      }

      return ctx.reply(
        comp.panel({
          eyebrow: 'Réglage',
          title: 'Humour noir',
          body: settings.humor
            ? 'Une phrase moqueuse s’affiche en petit sous chaque panneau.'
            : 'Les phrases sont coupées pour le moment.',
          fields: [
            { name: 'État', value: settings.humor ? 'Activé' : 'Coupé' },
            { name: 'Jamais affiché', value: 'Journaux · messages privés de sanction' },
          ],
          footer: 'Active ou coupe avec +humour on|off',
          color: COLORS.base,
          humor: false,
        }),
      );
    },
  },
];

module.exports = commands;
