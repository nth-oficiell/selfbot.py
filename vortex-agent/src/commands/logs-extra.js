'use strict';

const comp = require('../core/components');
const db = require('../core/database');
const logs = require('../core/logs');
const { COLORS, LOG_TYPES, LOG_TYPE_LIST } = require('../core/constants');
const { resolveChannel } = require('../core/helpers');

// Alias courts de Snoway : un salon dédié par type de journal.
const ALIASES = [
  { name: 'modlog', type: 'moderation', description: 'Salon du journal de modération' },
  { name: 'msglog', type: 'messages', description: 'Salon du journal des messages' },
  { name: 'voicelog', type: 'voice', description: 'Salon du journal vocal' },
  { name: 'rolelog', type: 'roles', description: 'Salon du journal des rôles' },
  { name: 'channellog', type: 'channels', description: 'Salon du journal des salons' },
  { name: 'boostlogs', type: 'server', description: 'Salon du journal du serveur et des boosts' },
  { name: 'raidlogs', type: 'security', description: 'Salon du journal de sécurité' },
  { name: 'fluxlog', type: 'members', description: 'Salon des arrivées et des départs' },
];

function currentChannel(ctx, typeId) {
  const id = ctx.cfg.logs.channels?.[typeId] ?? null;
  return id ? ctx.guild.channels.cache.get(id) ?? null : null;
}

function aliasCommand({ name, type, description }) {
  const meta = LOG_TYPES[type] ?? { label: type, description: 'Journal' };

  return {
    name,
    category: 'administration',
    description,
    userPerms: ['ManageGuild'],
    botPerms: ['ManageChannels'],
    usage: `+${name} <#salon|ici|off>`,
    async execute(ctx) {
      const target = ctx.args[0];
      const channel = currentChannel(ctx, type);

      if (!target) {
        return ctx.reply(
          comp.panel({
            eyebrow: 'Journaux',
            title: meta.label,
            body: meta.description,
            fields: [
              { name: 'Salon actuel', value: channel ? `<#${channel.id}>` : 'Non configuré' },
              { name: 'État', value: (ctx.cfg.logs.disabled ?? []).includes(type) ? 'Désactivé' : 'Activé' },
              { name: 'Changer', value: `\`${ctx.command.usage}\`` },
              { name: 'Retirer', value: `\`+${name} off\`` },
            ],
            footer: '+logs pour tous les types',
            color: COLORS.base,
            humor: false,
          }),
        );
      }

      if (['off', 'none', 'aucun'].includes(target.toLowerCase())) {
        if (!channel && !ctx.cfg.logs.channels?.[type]) {
          return ctx.warn('Déjà retiré', `Aucun salon n’est configuré pour **${meta.label}**.`);
        }

        delete ctx.cfg.logs.channels[type];
        db.save();
        return ctx.ok(`Journal ${meta.label} retiré`, 'Les événements de ce type iront dans le journal général.');
      }

      const resolved = resolveChannel(ctx.message, target);
      if (!resolved) {
        return ctx.fail('Salon introuvable', 'Mentionne un salon du serveur, ou écris `ici` ou `off`.');
      }

      ctx.cfg.logs.channels = ctx.cfg.logs.channels ?? {};
      ctx.cfg.logs.channels[type] = resolved.id;
      db.save();

      return ctx.ok(`Journal ${meta.label} configuré`, `Les événements de ce type vont dans <#${resolved.id}>.`, [
        { name: 'Type', value: meta.label },
        { name: 'Salon', value: `<#${resolved.id}>` },
      ]);
    },
  };
}

const commands = [
  {
    name: 'presetlogs',
    category: 'administration',
    description: 'Créer tous les salons de journal d’un coup',
    userPerms: ['ManageGuild'],
    botPerms: ['ManageChannels', 'SendMessages'],
    usage: '+presetlogs',
    async execute(ctx) {
      const created = await logs.ensureChannels(ctx.guild, ctx.cfg);
      const missing = LOG_TYPE_LIST.filter((type) => !ctx.cfg.logs.channels?.[type.id]).length;

      if (!created.length && missing) {
        return ctx.fail(
          'Création impossible',
          'Discord a refusé la création. Vérifie que j’ai la permission **Gérer les salons**.',
        );
      }

      if (!created.length) {
        return ctx.ok('Journaux déjà prêts', 'Tous les salons de journal existent déjà.', [
          { name: 'Types', value: `${LOG_TYPE_LIST.length}` },
          { name: 'À configurer', value: missing ? `${missing}` : 'Aucun' },
        ]);
      }

      return ctx.ok('Salons de journal créés', `${created.length} salon(s) ajouté(s) dans la catégorie des journaux.`, [
        { name: 'Salons', value: created.map((channel) => `<#${channel.id}>`).join(' · ') },
        { name: 'Types', value: `${LOG_TYPE_LIST.length}` },
      ]);
    },
  },
  ...ALIASES.map(aliasCommand),
];

module.exports = commands;
