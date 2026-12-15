'use strict';

const comp = require('../core/components');
const db = require('../core/database');
const { PREFIX, COLORS } = require('../core/constants');
const { missingPermissions } = require('../core/guards');
const { isOwner } = require('../core/owners');
const filters = require('../security/filters');
const automod = require('../core/automod');
const logs = require('../core/logs');
const presence = require('./presenceUpdate');
const aiChat = require('../core/ai-chat');
const extraGuards = require('../core/extraGuards');
const extraAutomation = require('../core/extraAutomation');

const statusChecks = new Map();
const responderCooldowns = new Map();

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Rattrapage : un statut peut changer sans que Discord envoie l'événement
// de présence. On revérifie au plus une fois par minute et par membre.
async function refreshStatusRoles(member, config) {
  if (!config.statusRoles.enabled || !config.statusRoles.entries.length) return;
  if (!member.presence) return;

  const key = `${member.guild.id}:${member.id}`;
  const now = Date.now();
  if (now - (statusChecks.get(key) ?? 0) < 60_000) return;

  if (statusChecks.size > 5000) statusChecks.clear();
  statusChecks.set(key, now);

  await presence.syncMember(member.guild, member, config).catch(() => 0);
}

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
    secure: (title, body, fields, hint) => reply(comp.secure(title, body, fields, hint)),
  };
}

async function runAutoresponders(message, config) {
  if (!config.autoresponders.length) return false;

  const settings = config.responderSettings ?? {};
  const mode = ['contains', 'exact', 'starts', 'word'].includes(settings.mode) ? settings.mode : 'contains';
  const cooldownSeconds = Math.max(0, Number(settings.cooldownSeconds) || 0);
  const key = `${message.guild?.id ?? message.guildId}:${message.author?.id}`;
  const now = Date.now();
  if (cooldownSeconds > 0 && now < (responderCooldowns.get(key) ?? 0)) return false;

  const content = String(message.content ?? '').toLowerCase();
  const trimmed = content.trim();
  const match = config.autoresponders.find((entry) => {
    const trigger = String(entry.trigger ?? '').toLowerCase().trim();
    if (!trigger) return false;
    if (mode === 'exact') return trimmed === trigger;
    if (mode === 'starts') return trimmed.startsWith(trigger);
    if (mode === 'word') return new RegExp(`(^|[^\\p{L}\\p{N}_])${escapeRegExp(trigger)}($|[^\\p{L}\\p{N}_])`, 'u').test(content);
    return content.includes(trigger);
  });
  if (!match) return false;
  if (cooldownSeconds > 0) responderCooldowns.set(key, now + cooldownSeconds * 1000);

  await message
    .reply(
      comp.payload(
        comp.panel({
          body: match.response,
          footer: 'Réponse automatique',
          color: COLORS.base,
        }),
      ),
    )
    .catch(() => null);
  return true;
}

module.exports = {
  name: 'messageCreate',
  async execute(client, message) {
    if (!message.guild || message.author.bot) return;

    const member = message.member ?? (await message.guild.members.fetch(message.author.id).catch(() => null));
    if (!member) return;

    const config = db.getGuild(message.guild.id);

    const settings = db.getSettings();
    // Liste noire globale : le propriétaire n'est jamais bloqué.
    const blacklist = settings.blacklist ?? [];
    if (blacklist.includes(member.id) && !isOwner(member)) return;

    // Préfixe du serveur, '+' par défaut.
    const prefix = config.prefix || PREFIX;

    // Maintenance globale : seuls les propriétaires gardent accès aux commandes.
    if (settings.maintenance && !isOwner(member) && message.content.startsWith(prefix)) {
      await message
        .reply(comp.payload(comp.warning('Maintenance en cours', 'Le bot est en maintenance. Réessaie dans quelques instants.', [], 'Seuls les propriétaires peuvent lancer des commandes.')))
        .catch(() => null);
      return;
    }

    // Une réponse dans un ticket remet le compteur de rappel à zéro.
    if (config.tickets.open[message.channel.id]) {
      const ticketNow = Date.now();
      config.tickets.lastActivity = config.tickets.lastActivity ?? {};
      if (ticketNow - (config.tickets.lastActivity[message.channel.id] ?? 0) > 60_000) {
        config.tickets.lastActivity[message.channel.id] = ticketNow;
        if (config.tickets.open[message.channel.id]) config.tickets.open[message.channel.id].autoWarned = false;
        db.save();
      }
    }

    const filtered = await filters.handleMessage({ message, member, config }).catch(() => false);
    if (filtered) return;

    const wordBlocked = await automod.handleMessage({ message, member, config }).catch(() => false);
    if (wordBlocked) return;

    // Protections supplémentaires : liens suspects, mentions, majuscules, émojis.
    const extraBlocked = await extraGuards.handleMessage(message, member, config).catch(() => false);
    if (extraBlocked) return;

    if (message.content.startsWith(prefix)) {
      extraAutomation.scheduleAutoDelete(message, config);
    }

    await extraAutomation.maybeAutoPublish(message, config).catch(() => false);
    await extraAutomation.applyAutoReactions(message, config).catch(() => 0);
    await extraAutomation.refreshSticky(message, config).catch(() => false);

    await refreshStatusRoles(member, config);

    if (!message.content.startsWith(prefix)) {
      // Mention du bot : LIA lit le salon et répond en texte simple.
      if (await aiChat.answerMention(client, message, config)) return;
      await extraAutomation.maybeAutoPin(message, config).catch(() => false);
      await extraAutomation.handleAutoSlow(message, config).catch(() => false);
      await extraAutomation.maybeAutoThread(message, config).catch(() => false);
      const answered = await runAutoresponders(message, config);
      if (!answered) await extraAutomation.runRegexResponders(message, config).catch(() => false);
      return;
    }

    const withoutPrefix = message.content.slice(prefix.length).trim();
    if (!withoutPrefix) return;

    const [name, ...args] = withoutPrefix.split(/\s+/);
    const rawArgs = withoutPrefix.slice(name.length).trim();
    const command =
      client.commands.get(name.toLowerCase()) ??
      client.commands.get(require('../core/aliases').resolve(name.toLowerCase()) ?? '');
    if (!command) {
      await extraAutomation.runCustomCommand(message, member, config, prefix, name.toLowerCase(), rawArgs).catch(() => false);
      return;
    }

    // Autorisations spéciales : rôle ou membre ajouté avec +setperm.
    const grant = config.permissionGrants?.[command.name];
    const granted = Boolean(
      grant && (
        (grant.users ?? []).includes(member.id)
        || [...(member.roles?.cache?.keys?.() ?? [])].some((roleId) => (grant.roles ?? []).includes(roleId))
      ),
    );

    const userMissing = granted ? [] : missingPermissions(member, command.userPerms ?? []);
    if (userMissing.length) {
      await message.reply(
        comp.payload(
          comp.failure(
            'Permission refusée',
            `Il te manque : ${userMissing.join(', ')}.`,
          ),
        ),
      ).catch(() => null);
      return;
    }

    const botMissing = missingPermissions(message.guild.members.me, command.botPerms ?? []);
    if (botMissing.length) {
      await message.reply(
        comp.payload(
          comp.failure(
            'Permissions du bot insuffisantes',
            `Il me manque : ${botMissing.join(', ')}.`,
          ),
        ),
      ).catch(() => null);
      return;
    }

    const context = createContext({ client, message, command, args, rawArgs, config, prefix });

    try {
      await command.execute(context);

      if (!command.silent) {
        logs
          .emit(message.guild, config, 'commands', {
            title: 'Commande utilisée',
            body: `\`${prefix}${command.name}\``,
            fields: [
              { name: 'Membre', value: `<@${message.author.id}> (${message.author.tag})` },
              { name: 'Salon', value: `<#${message.channel.id}>` },
              { name: 'Arguments', value: rawArgs ? `\`${rawArgs.slice(0, 300).replace(/`/g, '’')}\`` : 'Aucun' },
            ],
          })
          .catch(() => null);
      }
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