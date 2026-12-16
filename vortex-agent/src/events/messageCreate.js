'use strict';

const comp = require('../core/components');
const db = require('../core/database');
const { PREFIX } = require('../core/constants');
const { missingPermissions } = require('../core/guards');
const { isOwner } = require('../core/owners');
const automod = require('../core/automod');
const statusRoles = require('../core/statusRoles');

function createContext({ client, message, command, args, rawArgs, config, prefix }) {
  const reply = (container, options) => message.reply(comp.payload(container, options));

  return {
    client,
    message,
    command,
    args,
    rawArgs,
    raw: message.content,
    prefix,
    guild: message.guild,
    channel: message.channel,
    member: message.member,
    author: message.author,
    cfg: config,
    reply,
    ok: (title, body, fields, hint) => reply(comp.success(title, body, fields, hint)),
    fail: (title, body, fields, hint) => reply(comp.failure(title, body, fields, hint)),
    warn: (title, body, fields, hint) => reply(comp.warning(title, body, fields, hint)),
    info: (title, body, fields, hint) => reply(comp.info(title, body, fields, hint)),
  };
}

module.exports = {
  name: 'messageCreate',
  async execute(client, message) {
    if (!message.guild || message.author?.bot) return;

    const member = message.member ?? (await message.guild.members.fetch(message.author.id).catch(() => null));
    if (!member) return;

    const config = db.getGuild(message.guild.id);
    const prefix = config.prefix || PREFIX;

    await statusRoles.refreshMember(member, config).catch(() => 0);

    const blocked = await automod.handleMessage(message, member, config).catch(() => false);
    if (blocked) return;

    if (!message.content.startsWith(prefix)) return;
    const withoutPrefix = message.content.slice(prefix.length).trim();
    if (!withoutPrefix) return;

    const [rawName, ...args] = withoutPrefix.split(/\s+/);
    const name = rawName.toLowerCase();
    const command =
      client.commands.get(name) ??
      client.commands.find((entry) => (entry.aliases ?? []).includes(name));
    if (!command) return;

    const rawArgs = withoutPrefix.slice(rawName.length).trim();

    if (command.ownerOnly && !isOwner(member)) {
      await message
        .reply(comp.payload(comp.failure('Permission refusée', 'Cette commande est réservée aux propriétaires du bot.')))
        .catch(() => null);
      return;
    }

    const userMissing = missingPermissions(member, command.userPerms ?? []);
    if (userMissing.length) {
      await message
        .reply(comp.payload(comp.failure('Permission refusée', `Il te manque : ${userMissing.join(', ')}.`)))
        .catch(() => null);
      return;
    }

    const botMissing = missingPermissions(message.guild.members.me, command.botPerms ?? []);
    if (botMissing.length) {
      await message
        .reply(comp.payload(comp.failure('Permissions du bot insuffisantes', `Il me manque : ${botMissing.join(', ')}.`)))
        .catch(() => null);
      return;
    }

    const ctx = createContext({ client, message, command, args, rawArgs, config, prefix });

    try {
      await command.execute(ctx);
    } catch (error) {
      console.error(`[COMMANDE] ${command.name} :`, error);
      await message
        .reply(
          comp.payload(
            comp.failure(
              'Erreur interne',
              `La commande a échoué.\n\`\`\`${String(error.message ?? error).slice(0, 300)}\`\`\``,
            ),
          ),
        )
        .catch(() => null);
    }
  },
};
