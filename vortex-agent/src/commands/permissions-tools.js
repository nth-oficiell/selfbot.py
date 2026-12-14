'use strict';

const comp = require('../core/components');
const db = require('../core/database');
const { CATEGORIES, COLORS } = require('../core/constants');
const { PERMISSION_LABELS } = require('../core/guards');
const { cut, stripId } = require('../core/helpers');

function normalizeName(input) {
  return String(input ?? '').replace(/^\+/, '').trim().toLowerCase();
}

function grantsOf(config) {
  if (!config.permissionGrants || typeof config.permissionGrants !== 'object') {
    config.permissionGrants = {};
  }
  return config.permissionGrants;
}

function grantFor(config, name) {
  const grants = grantsOf(config);
  if (!grants[name] || typeof grants[name] !== 'object') {
    grants[name] = { roles: [], users: [] };
  }
  if (!Array.isArray(grants[name].roles)) grants[name].roles = [];
  if (!Array.isArray(grants[name].users)) grants[name].users = [];
  return grants[name];
}

function grantCount(config, name) {
  const grant = config.permissionGrants?.[name];
  if (!grant) return 0;
  return (grant.roles?.length ?? 0) + (grant.users?.length ?? 0);
}

function resolveGrantee(ctx, token) {
  const raw = stripId(token);

  const role =
    ctx.message.mentions.roles?.first?.() ??
    (raw ? ctx.guild.roles.cache.get(raw) ?? null : null);
  if (role) return { type: 'role', id: role.id, label: `<@&${role.id}>` };

  const member =
    ctx.message.mentions.members?.first?.() ??
    (raw ? ctx.guild.members.cache.get(raw) ?? null : null);
  if (member) return { type: 'user', id: member.id, label: `<@${member.id}>` };

  const user =
    ctx.message.mentions.users?.first?.() ??
    (raw ? ctx.client.users.cache.get(raw) ?? null : null);
  if (user) return { type: 'user', id: user.id, label: `<@${user.id}>` };

  return null;
}

function basePermissions(command) {
  const labels = (command.userPerms ?? []).map((name) => PERMISSION_LABELS[name] ?? name);
  return labels.length ? labels.join(' · ') : 'Aucune';
}

function grantsText(ctx, grant) {
  if (!grant) return 'Aucune';
  const roles = (grant.roles ?? []).map((id) => `<@&${id}>`);
  const users = (grant.users ?? []).map((id) => `<@${id}>`);
  const lines = [...roles, ...users];
  return lines.length ? lines.join(' · ') : 'Aucune';
}

function grantList(ctx, config) {
  const grants = config.permissionGrants ?? {};
  return Object.entries(grants)
    .map(([name, grant]) => ({ name, grant }))
    .filter((entry) => (entry.grant.roles?.length ?? 0) + (entry.grant.users?.length ?? 0) > 0)
    .sort((a, b) => a.name.localeCompare(b.name));
}

const commands = [
  {
    name: 'setperm',
    category: 'administration',
    description: 'Autoriser un rôle ou un membre à utiliser une commande',
    usage: '+setperm <commande> <@role|@membre> [retirer]',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const name = normalizeName(ctx.args[0]);
      const token = ctx.args[1];
      const remove = ['retirer', 'remove', 'off'].includes((ctx.args[2] ?? '').toLowerCase());

      if (!name || !token) {
        return ctx.info(
          'Autorisations spéciales',
          'Un rôle ou un membre autorisé passe la permission habituelle de la commande.',
          [
            { name: 'Ajouter', value: '`+setperm ban @Modérateur`' },
            { name: 'Retirer', value: '`+setperm ban @Modérateur retirer`' },
            { name: 'Consulter', value: '`+perms ban`' },
            { name: 'Tout retirer', value: '`+public ban`' },
          ],
        );
      }

      const command = ctx.client.commands.get(name);
      if (!command) {
        return ctx.fail('Commande introuvable', `Aucune commande ne s’appelle \`${cut(name, 40)}\`.\nConsulte \`${ctx.prefix}help all\`.`);
      }

      const grantee = resolveGrantee(ctx, token);
      if (!grantee) {
        return ctx.fail(
          'Cible introuvable',
          'Mentionne un rôle ou un membre du serveur.\n`+setperm <commande> <@role|@membre>`',
        );
      }

      const grant = grantFor(ctx.cfg, name);
      const list = grantee.type === 'role' ? grant.roles : grant.users;
      const already = list.includes(grantee.id);

      if (remove) {
        if (!already) {
          return ctx.warn('Rien à retirer', `${grantee.label} n’a pas d’autorisation spéciale pour \`${ctx.prefix}${name}\`.`);
        }
        grant[grantee.type === 'role' ? 'roles' : 'users'] = list.filter((id) => id !== grantee.id);
        db.save();

        return ctx.ok('Autorisation retirée', `${grantee.label} repasse par les permissions habituelles.`, [
          { name: 'Commande', value: `\`${ctx.prefix}${name}\`` },
          { name: 'Cible', value: grantee.label },
        ]);
      }

      if (already) {
        return ctx.warn('Déjà autorisé', `${grantee.label} peut déjà utiliser \`${ctx.prefix}${name}\`.`);
      }

      grant[grantee.type === 'role' ? 'roles' : 'users'] = [...list, grantee.id];
      require('../core/database').save();

      return ctx.ok('Autorisation ajoutée', `${grantee.label} peut maintenant utiliser \`${ctx.prefix}${name}\`, même sans sa permission habituelle.`, [
        { name: 'Commande', value: `\`${ctx.prefix}${name}\`` },
        { name: 'Cible', value: grantee.label },
        { name: 'Type', value: grantee.type === 'role' ? 'Rôle' : 'Membre' },
        { name: 'Permission habituelle', value: basePermissions(command) },
      ]);
    },
  },
  {
    name: 'perms',
    category: 'administration',
    description: 'Voir les autorisations d’une commande ou la liste des commandes spéciales',
    usage: '+perms [commande]',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const name = normalizeName(ctx.args[0]);

      if (!name) {
        const entries = grantList(ctx, ctx.cfg);
        if (!entries.length) {
          return ctx.info(
            'Aucune autorisation spéciale',
            'Toutes les commandes utilisent leurs permissions habituelles.',
            [{ name: 'Ajouter', value: '`+setperm <commande> <@role|@membre>`' }],
          );
        }

        const body = entries
          .slice(0, 30)
          .map((entry) => `**${ctx.prefix}${entry.name}** ${comp.note(`${grantCount(ctx.cfg, entry.name)} autorisation(s)`)}`)
          .join('\n');

        return ctx.reply(
          comp.panel({
            eyebrow: 'Administration',
            title: 'Autorisations spéciales',
            subtitle: `${entries.length} commande(s) concernée(s)`,
            body: body.slice(0, 3200),
            fields: [{ name: 'Détail', value: `\`${ctx.prefix}perms <commande>\`` }],
            footer: `${ctx.prefix}setperm pour modifier`,
            color: COLORS.base,
          }),
        );
      }

      const command = ctx.client.commands.get(name);
      if (!command) {
        return ctx.fail('Commande introuvable', `Aucune commande ne s’appelle \`${cut(name, 40)}\`.`);
      }

      const grant = ctx.cfg.permissionGrants?.[name];

      return ctx.reply(
        comp.panel({
          eyebrow: 'Administration',
          title: `Permissions de ${ctx.prefix}${name}`,
          body: command.description,
          fields: [
            { name: 'Permission habituelle', value: basePermissions(command) },
            { name: 'Rôles autorisés en plus', value: grantsText(ctx, grant) },
            { name: 'Membres autorisés en plus', value: (grant?.users ?? []).length ? (grant.users.map((id) => `<@${id}>`).join(' · ')) : 'Aucun' },
            { name: 'Modifier', value: `\`${ctx.prefix}setperm ${name} <@role|@membre>\`` },
          ],
          footer: `${ctx.prefix}public ${name} pour tout retirer`,
          color: COLORS.base,
        }),
      );
    },
  },
  {
    name: 'public',
    category: 'administration',
    description: 'Retirer les autorisations spéciales d’une commande',
    usage: '+public <commande>',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const name = normalizeName(ctx.args[0]);

      if (!name) {
        return ctx.info(
          'Commande publique',
          'Une commande publique ne garde que ses permissions habituelles.',
          [
            { name: 'Utilisation', value: '`+public ban`' },
            { name: 'Consulter', value: '`+perms ban`' },
          ],
        );
      }

      const command = ctx.client.commands.get(name);
      if (!command) {
        return ctx.fail('Commande introuvable', `Aucune commande ne s’appelle \`${cut(name, 40)}\`.`);
      }

      const count = grantCount(ctx.cfg, name);
      if (!count) {
        return ctx.warn('Aucune autorisation', `\`${ctx.prefix}${name}\` n’a aucune autorisation spéciale.`);
      }

      delete grantsOf(ctx.cfg)[name];
      require('../core/database').save();

      return ctx.ok('Autorisations retirées', `${count} autorisation(s) supprimée(s) pour \`${ctx.prefix}${name}\`.`, [
        { name: 'Commande', value: `\`${ctx.prefix}${name}\`` },
        { name: 'Retirées', value: String(count) },
      ]);
    },
  },
  {
    name: 'helpall',
    category: 'administration',
    description: 'Toutes les commandes avec leurs permissions',
    usage: '+helpall',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const lines = CATEGORIES.map((category) => {
        const commandsOfCategory = [...ctx.client.commands.values()]
          .filter((command) => command.category === category.id)
          .sort((a, b) => a.name.localeCompare(b.name));

        const entries = commandsOfCategory.map((command) => {
          const count = grantCount(ctx.cfg, command.name);
          return `\`${ctx.prefix}${command.name}\` ${comp.note(`· ${basePermissions(command)}${count ? ` · +${count} spécial` : ''}`)}`;
        });

        return `**${category.label}** ${comp.note(`${commandsOfCategory.length}`)}\n${entries.join('\n')}`;
      }).join('\n\n');

      return ctx.reply(
        comp.panel({
          eyebrow: 'Administration',
          title: 'Toutes les permissions',
          subtitle: `${ctx.client.commands.size} commandes`,
          body: lines.slice(0, 3300),
          footer: `${ctx.prefix}help <commande> pour le détail`,
          color: COLORS.base,
        }),
      );
    },
  },
];

module.exports = commands;
