'use strict';

const { ChannelType } = require('discord.js');
const comp = require('../core/components');
const logs = require('../core/logs');
const db = require('../core/database');
const { COLORS, LOG_TYPES, LOG_TYPE_LIST } = require('../core/constants');
const { resolveChannel } = require('../core/helpers');

function findType(input) {
  const value = String(input ?? '').toLowerCase();
  return LOG_TYPE_LIST.find((type) => type.id === value || type.label.toLowerCase() === value) ?? null;
}

const commands = [
  {
    name: 'logs',
    category: 'administration',
    description: 'Un salon de journal par type d’événement',
    userPerms: ['ManageGuild'],
    botPerms: ['ManageChannels', 'SendMessages'],
    usage: '+logs | +logs setup | +logs <type> <#salon|ici|off> | +logs on|off <type|tout> | +logs test',
    async execute(ctx) {
      const action = (ctx.args[0] ?? '').toLowerCase();
      const config = ctx.cfg;

      if (action === 'setup' || action === 'create') {
        const created = await logs.ensureChannels(ctx.guild, config);
        const missing = LOG_TYPE_LIST.filter((type) => !config.logs.channels?.[type.id]).length;

        if (!created.length && missing) {
          return ctx.fail(
            'Création impossible',
            'Discord a refusé la création. Vérifie que j’ai la permission **Gérer les salons**.',
          );
        }

        return ctx.ok(
          created.length ? 'Salons de journal créés' : 'Journaux déjà prêts',
          created.length
            ? `${created.length} salon(s) ajouté(s) dans la catégorie des journaux.`
            : 'Tous les salons de journal existent déjà.',
          created.length ? [{ name: 'Salons', value: created.map((channel) => `<#${channel.id}>`).join(' · ') }] : [],
        );
      }

      if (action === 'test') {
        let sent = 0;
        for (const type of LOG_TYPE_LIST) {
          const channel = await logs.resolveChannel(ctx.guild, config, type.id);
          if (!channel) continue;
          const ok = await channel
            .send(
              comp.payload(
                comp.panel({
                  eyebrow: `Journal ${type.label}`,
                  title: 'Test du journal',
                  body: `Ce salon reçoit les événements du type **${type.label}**.`,
                  footer: `Test demandé par ${ctx.author.tag}`,
                  color: COLORS.base,
                }),
              ),
            )
            .then(() => true)
            .catch(() => false);
          if (ok) sent += 1;
        }

        if (!sent) {
          return ctx.warn('Aucun salon configuré', 'Lance `+logs setup` pour créer les salons de journal.');
        }
        return ctx.ok('Test envoyé', `Un message de test est parti dans ${sent} salon(s).`);
      }

      if (action === 'on' || action === 'off') {
        const target = (ctx.args[1] ?? '').toLowerCase();
        const enable = action === 'on';

        if (!target || target === 'tout' || target === 'all') {
          config.logs.disabled = enable ? [] : LOG_TYPE_LIST.map((type) => type.id);
          db.save();
          return ctx.ok(
            enable ? 'Journaux activés' : 'Journaux désactivés',
            enable ? 'Tous les types de journal sont actifs.' : 'Aucun journal ne sera envoyé.',
          );
        }

        const type = findType(target);
        if (!type) return ctx.fail('Type inconnu', 'Utilise `+logs` pour voir la liste des types.');

        const disabled = new Set(config.logs.disabled ?? []);
        if (enable) disabled.delete(type.id);
        else disabled.add(type.id);
        config.logs.disabled = [...disabled];
        db.save();

        return ctx.ok(`Journal ${type.label} ${enable ? 'activé' : 'désactivé'}`, null);
      }

      const type = findType(action);
      if (type) {
        const target = ctx.args[1];
        if (!target) {
          return ctx.reply(logs.buildTypePanel(ctx.guild, config, type.id));
        }

        if (target.toLowerCase() === 'off' || target.toLowerCase() === 'none') {
          delete config.logs.channels[type.id];
          db.save();
          return ctx.ok(`Journal ${type.label} retiré`, 'Les événements de ce type iront dans le journal général.');
        }

        const channel = resolveChannel(ctx.message, target);
        if (!channel) return ctx.fail('Salon introuvable', 'Mentionne un salon du serveur ou écris `ici`.');

        config.logs.channels = config.logs.channels ?? {};
        config.logs.channels[type.id] = channel.id;
        db.save();

        return ctx.ok(`Journal ${type.label} configuré`, `Les événements de ce type vont dans <#${channel.id}>.`);
      }

      return ctx.reply(logs.buildOverview(ctx.guild, config));
    },
  },
  {
    name: 'logsalle',
    category: 'administration',
    description: 'Créer le salon de journal d’un type précis',
    userPerms: ['ManageGuild'],
    botPerms: ['ManageChannels'],
    usage: '+logsalle <type>',
    async execute(ctx) {
      const type = findType(ctx.args[0]);
      if (!type) {
        return ctx.fail(
          'Type inconnu',
          LOG_TYPE_LIST.map((entry) => `\`${entry.id}\``).join(' · '),
        );
      }

      const created = await logs.ensureChannels(ctx.guild, ctx.cfg, { only: [type.id] });
      if (!created.length) return ctx.info(`Journal ${type.label}`, 'Le salon existe déjà ou Discord a refusé la création.');

      return ctx.ok(`Journal ${type.label} créé`, `Salon : <#${created[0].id}>`);
    },
  },
];

module.exports = commands;

// Exporté pour les menus d'interaction.
module.exports.findType = findType;
