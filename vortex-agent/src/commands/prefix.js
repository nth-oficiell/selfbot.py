'use strict';

const comp = require('../core/components');
const db = require('../core/database');
const { COLORS, PREFIX } = require('../core/constants');

module.exports = [
  {
    name: 'prefix',
    category: 'administration',
    description: 'Changer le préfixe des commandes du serveur',
    usage: '+prefix <nouveau|reset>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const input = (ctx.args[0] || '').trim();

      if (!input) {
        return ctx.reply(
          comp.panel({
            eyebrow: 'Configuration',
            title: 'Préfixe des commandes',
            body: `Sur ce serveur, les commandes commencent par \`${ctx.prefix}\`.`,
            fields: [
              { name: 'Changer', value: `\`${ctx.prefix}prefix !\`` },
              { name: 'Revenir au défaut', value: `\`${ctx.prefix}prefix reset\`` },
              { name: 'Limite', value: '1 à 3 caractères, sans espace.' },
            ],
            footer: `Défaut : ${PREFIX}`,
            color: COLORS.base,
          }),
        );
      }

      const value = input.toLowerCase() === 'reset' || input.toLowerCase() === 'defaut' ? PREFIX : input;

      if (/\s/.test(value) || value.length < 1 || value.length > 3) {
        return ctx.fail('Préfixe invalide', 'Choisis 1 à 3 caractères, sans espace.');
      }

      const previous = ctx.prefix;
      ctx.cfg.prefix = value;
      db.save();

      return ctx.ok('Préfixe modifié', `Les commandes utilisent maintenant \`${value}\` sur ce serveur.`, [
        { name: 'Ancien', value: `\`${previous}\`` },
        { name: 'Nouveau', value: `\`${value}\`` },
        { name: 'Exemple', value: `\`${value}help\`` },
      ]);
    },
  },
];
