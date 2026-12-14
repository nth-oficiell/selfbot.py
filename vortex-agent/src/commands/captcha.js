'use strict';

const comp = require('../core/components');
const db = require('../core/database');
const captcha = require('../core/captcha');

const commands = [
  {
    name: 'captcha',
    category: 'security',
    description: 'Vérifier les nouveaux membres avec un captcha à boutons',
    usage: '+captcha | +captcha on|off',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const cfg = captcha.settings(ctx.cfg);
      const action = (ctx.args[0] ?? '').toLowerCase();

      if (action === 'on' || action === 'off') {
        cfg.enabled = action === 'on';
        db.save();

        return ctx.ok(
          action === 'on' ? 'Captcha activé' : 'Captcha désactivé',
          action === 'on'
            ? 'Chaque nouvel arrivant devra cliquer sur le bon nombre.'
            : 'Les nouveaux arrivants entrent sans vérification.',
          [{ name: 'Salon', value: cfg.channelId ? `<#${cfg.channelId}>` : 'Non défini' }],
        );
      }

      return ctx.reply(captcha.statusPanel(ctx.cfg));
    },
  },
];

module.exports = commands;
