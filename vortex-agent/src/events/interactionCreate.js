'use strict';

const comp = require('../core/components');
const db = require('../core/database');
const tickets = require('../core/tickets');
const giveaways = require('../core/giveaways');
const suggestions = require('../core/suggestions');
const logs = require('../core/logs');
const ratings = require('../core/ratings');
const { buildHelp } = require('../core/help');
const configMenu = require('../core/configMenu');
const captcha = require('../core/captcha');
const { PREFIX, COLORS } = require('../core/constants');
const { isStaff } = require('../security/filters');
const { isOwner } = require('../core/owners');

function ephemeral(container) {
  return comp.payload(container, { ephemeral: true });
}

async function handleTicket(interaction, action, extra) {
  const config = db.getGuild(interaction.guildId);

  if (action === 'open') {
    const existing = Object.entries(config.tickets.open).find(([, ticket]) => ticket.userId === interaction.user.id);
    if (existing) {
      return interaction.reply(ephemeral(comp.warn('Ticket déjà ouvert', `Tu as déjà un ticket : <#${existing[0]}>.`)));
    }

    if (!config.tickets.categoryId) {
      return interaction.reply(ephemeral(comp.fail('Configuration manquante', 'Configure les tickets avec `+ticketpanel`.')));
    }

    try {
      const { channel, ticket } = await tickets.createTicket(interaction.guild, interaction.user, config);
      return interaction.reply(ephemeral(comp.ok('Ticket ouvert', `Ton salon privé : <#${channel.id}>`, [
        { name: 'Numéro', value: `#${ticket.id}` },
      ])));
    } catch (error) {
      if (error.code === 'TICKET_BLACKLIST' || error.code === 'TICKET_MAX_OPEN' || error.code === 'TICKET_COOLDOWN') {
        return interaction.reply(ephemeral(comp.warn('Ouverture refusée', error.message)));
      }
      return interaction.reply(ephemeral(comp.fail('Ouverture impossible', `Discord a refusé la création.\n\`\`\`${error.message.slice(0, 300)}\`\`\``)));
    }
  }

  const ticket = tickets.getTicket(interaction.guildId, interaction.channelId);
  if (!ticket) {
    return interaction.reply(ephemeral(comp.fail('Ticket introuvable', 'Ce salon n’est pas un ticket actif.')));
  }

  if (action === 'claim') {
    if (ticket.claimedBy && ticket.claimedBy !== interaction.user.id) {
      return interaction.reply(ephemeral(comp.warn('Déjà pris en charge', `Ce ticket est suivi par <@${ticket.claimedBy}>.`)));
    }

    if (ticket.claimedBy !== interaction.user.id && tickets.claimLimitReached(config, interaction.user.id, interaction.channelId)) {
      return interaction.reply(ephemeral(comp.warn('Limite atteinte', 'Tu as atteint la limite de tickets pris en charge simultanément.')));
    }

    ticket.claimedBy = interaction.user.id;
    db.save();
    await interaction.channel.setTopic(`Ticket ${ticket.id} - ${ticket.userTag} - pris en charge par ${interaction.user.tag}`).catch(() => null);

    return interaction.reply(comp.payload(comp.ok('Ticket pris en charge', `<@${interaction.user.id}> suit maintenant ce ticket.`, [
      { name: 'Ticket', value: `#${ticket.id}` },
    ]), { mentions: { users: [interaction.user.id] } }));
  }

  if (action === 'close') {
    const isTicketOwner = ticket.userId === interaction.user.id;
    if (!isTicketOwner && !isOwner(interaction.member) && !interaction.member.permissions.has('ManageChannels')) {
      return interaction.reply(ephemeral(comp.fail('Permission refusée', 'Seul le membre concerné ou le support peut fermer ce ticket.')));
    }

    return interaction.reply(ephemeral(comp.panel({
      title: 'Confirmer la fermeture',
      body: `Le ticket **#${ticket.id}** va être fermé et ce salon supprimé. Une transcription sera archivée.`,
      rows: [comp.row(
        comp.button(`ticket:close-confirm:${interaction.channelId}`, 'Confirmer', 4),
        comp.button('ticket:close-cancel', 'Annuler', 2),
      )],
      color: COLORS.base,
      footer: 'VORTEX AGENT - Ticket',
    })));
  }

  if (action === 'close-cancel') {
    return interaction.update({ components: [comp.panel({ title: 'Fermeture annulée', body: 'Le ticket reste ouvert.', color: COLORS.base, footer: 'VORTEX AGENT - Ticket' })] });
  }

  if (action === 'close-confirm') {
    if (extra !== interaction.channelId) {
      return interaction.reply(ephemeral(comp.fail('Salon invalide', 'Cette confirmation ne concerne pas ce salon.')));
    }

    await interaction.update({ components: [comp.panel({ title: 'Fermeture en cours', body: 'Transcription puis suppression du salon.', color: COLORS.base, footer: 'VORTEX AGENT - Ticket' })] });

    const reason = `Fermeture par ${interaction.user.tag}`;
    await tickets.closeTicket({
      channel: interaction.channel,
      ticket,
      config,
      closedBy: interaction.user,
      reason,
    }).catch(async (error) => {
      console.error('[TICKET] Fermeture :', error.message);
      await interaction.followUp(ephemeral(comp.fail('Fermeture impossible', error.message.slice(0, 300)))).catch(() => null);
    });

    return null;
  }

  if (action === 'transcript') {
    const isTicketOwner = ticket.userId === interaction.user.id;
    if (!isTicketOwner && !isOwner(interaction.member) && !interaction.member.permissions.has('ManageChannels')) {
      return interaction.reply(ephemeral(comp.fail('Permission refusée', 'Seul le membre concerné ou le support peut exporter la conversation.')));
    }

    const transcript = await tickets.sendTranscript(interaction.channel, config);

    return interaction.reply({
      ...ephemeral(comp.panel({
        title: 'Transcription',
        body: `Conversation exportée.\nMessages : ${transcript.count}`,
        files: [comp.file(`attachment://${transcript.fileName}`)],
        footer: 'VORTEX AGENT - Transcriptions',
        color: COLORS.base,
      })),
      files: [{ attachment: Buffer.from(transcript.html), name: transcript.fileName }],
    });
  }

  return interaction.reply(ephemeral(comp.fail('Action inconnue', 'Ce bouton n’est plus valide.')));
}

async function handleRating(interaction, ticketId, stars) {
  const snapshot = db.getSnapshot();
  const guildId = Object.keys(snapshot.guilds).find(
    (id) => snapshot.guilds[id].tickets?.ratings?.pending?.[String(ticketId)]?.userId === interaction.user.id,
  );

  if (!guildId) {
    return interaction.reply(ephemeral(comp.warn('Note déjà envoyée', 'Cette demande de note n’est plus valide.')));
  }

  const config = db.getGuild(guildId);
  const guild = interaction.client.guilds.cache.get(guildId) ?? null;
  const value = Math.max(1, Math.min(5, Number(stars) || 0));
  const entry = ratings.record(guild, config, ticketId, value, interaction.user.id);

  if (!entry) {
    return interaction.reply(ephemeral(comp.warn('Note déjà envoyée', 'Cette demande de note n’est plus valide.')));
  }

  return interaction.update({
    components: [
      comp.panel({
        eyebrow: 'Merci',
        title: 'Avis enregistré',
        body: `${comp.stars(value)}  ${comp.bar(value, 5, 5)}`,
        fields: [
          { name: 'Ticket', value: `#${ticketId}` },
          { name: 'Note', value: `${value}/5` },
        ],
        footer: 'Ton avis a été transmis au support',
        color: COLORS.success,
      }),
    ],
  });
}

async function handleFilter(interaction, action, extra) {
  const config = db.getGuild(interaction.guildId);
  const words = config.security.words;

  if (action === 'toggle') {
    words.enabled = !words.enabled;
    db.save();
    return interaction.reply(
      ephemeral(comp.ok(words.enabled ? 'Filtre activé' : 'Filtre désactivé', words.enabled ? 'Les mots interdits sont surveillés.' : 'Les mots interdits ne sont plus surveillés.')),
    );
  }

  if (action === 'actions') {
    return interaction.reply(
      ephemeral(
        comp.panel({
          eyebrow: 'Filtres automatiques',
          title: 'Choisir la sanction',
          body: 'La sanction s’applique quand un message contient un mot interdit.',
          fields: [{ name: 'Sanction actuelle', value: require('../core/automod').actionLabel(words) }],
          rows: [
            comp.row(
              comp.button('filter:set:delete', 'Supprimer', 2),
              comp.button('filter:set:timeout', 'Exclure', 1),
              comp.button('filter:set:kick', 'Expulser', 3),
              comp.button('filter:set:ban', 'Bannir', 4),
            ),
          ],
          footer: 'Choisis une sanction',
          color: COLORS.security,
        }),
      ),
    );
  }

  if (action === 'set') {
    const allowed = ['delete', 'timeout', 'kick', 'ban'];
    if (!allowed.includes(extra)) return interaction.reply(ephemeral(comp.fail('Sanction inconnue', 'Bouton invalide.')));
    words.action = extra;
    db.save();
    return interaction.update({
      components: [comp.ok('Sanction mise à jour', `Nouvelle sanction : ${require('../core/automod').actionLabel(words)}.`)],
    });
  }

  return interaction.reply(ephemeral(comp.fail('Action inconnue', 'Ce bouton n’est plus valide.')));
}

async function handleGiveaway(interaction, action, id) {
  if (action !== 'enter') return interaction.reply(ephemeral(comp.fail('Action inconnue', 'Bouton invalide.')));

  const config = db.getGuild(interaction.guildId);
  const giveaway = giveaways.getGiveaway(interaction.guildId, id);
  if (!giveaway) return interaction.reply(ephemeral(comp.fail('Concours introuvable', 'Ce concours n’existe plus.')));
  if (giveaway.ended) return interaction.reply(ephemeral(comp.fail('Concours terminé', 'Les participations sont fermées.')));

  const participants = new Set(giveaway.participants ?? []);
  const alreadyIn = participants.has(interaction.user.id);

  if (alreadyIn) participants.delete(interaction.user.id);
  else participants.add(interaction.user.id);

  giveaway.participants = [...participants];
  db.save();

  await interaction.reply(ephemeral(comp.ok(
    alreadyIn ? 'Participation retirée' : 'Participation enregistrée',
    alreadyIn ? 'Tu ne participes plus à ce concours.' : 'Bonne chance.',
    [{ name: 'Participants', value: `${participants.size}` }],
  )));

  const message = await interaction.channel.messages.fetch(giveaway.messageId).catch(() => null);
  if (message) {
    await message.edit({ components: [giveaways.buildPanel(giveaway)] }).catch(() => null);
  }

  return null;
}

async function handleReactionRole(interaction, id) {
  const config = db.getGuild(interaction.guildId);
  const panel = config.reactionRoles.find((entry) => entry.id === id);
  if (!panel) return interaction.reply(ephemeral(comp.fail('Panneau introuvable', 'Ce panneau a été supprimé.')));

  const role = interaction.guild.roles.cache.get(panel.roleId);
  if (!role) return interaction.reply(ephemeral(comp.fail('Rôle introuvable', 'Le rôle associé n’existe plus.')));

  if (role.position >= interaction.guild.members.me.roles.highest.position) {
    return interaction.reply(ephemeral(comp.fail('Hiérarchie insuffisante', 'Ce rôle est au-dessus de mon rôle le plus haut.')));
  }

  const member = interaction.member;
  const hasRole = member.roles.cache.has(role.id);

  try {
    if (hasRole) await member.roles.remove(role, 'Rôle par bouton');
    else await member.roles.add(role, 'Rôle par bouton');
  } catch (error) {
    return interaction.reply(ephemeral(comp.fail('Action impossible', error.message.slice(0, 300))));
  }

  return interaction.reply(ephemeral(comp.ok(
    hasRole ? 'Rôle retiré' : 'Rôle attribué',
    `<@&${role.id}>`,
  )));
}

async function handleSuggestion(interaction, action, id) {
  const config = db.getGuild(interaction.guildId);
  const suggestion = suggestions.getSuggestion(interaction.guildId, Number(id));
  if (!suggestion) return interaction.reply(ephemeral(comp.fail('Suggestion introuvable', 'Cette suggestion n’existe plus.')));

  if (action === 'up' || action === 'down') {
    const target = action === 'up' ? suggestion.up : suggestion.down;
    const opposite = action === 'up' ? suggestion.down : suggestion.up;
    const index = target.indexOf(interaction.user.id);

    if (index === -1) {
      target.push(interaction.user.id);
      const oppositeIndex = opposite.indexOf(interaction.user.id);
      if (oppositeIndex !== -1) opposite.splice(oppositeIndex, 1);
    } else {
      target.splice(index, 1);
    }

    db.save();

    await interaction.message.edit({ components: [suggestions.buildPanel(suggestion)] }).catch(() => null);
    return interaction.reply(ephemeral(comp.ok('Vote enregistré', `Pour : ${suggestion.up.length} - Contre : ${suggestion.down.length}`)));
  }

  if (action === 'accept' || action === 'deny') {
    if (!isStaff(interaction.member)) {
      return interaction.reply(ephemeral(comp.fail('Permission refusée', 'Seul le staff peut statuer sur une suggestion.')));
    }

    if (suggestion.status !== 'open') {
      return interaction.reply(ephemeral(comp.warn('Déjà traitée', `Cette suggestion est ${suggestions.STATUS_LABELS[suggestion.status] ?? suggestion.status}.`)));
    }

    suggestion.status = action === 'accept' ? 'accepted' : 'denied';
    suggestion.decidedBy = interaction.user.id;
    suggestion.decidedAt = Date.now();
    db.save();

    await interaction.message.edit({ components: [suggestions.buildPanel(suggestion)] }).catch(() => null);

    const decisionsChannel = config.suggestions.decisionsChannelId
      ? interaction.guild.channels.cache.get(config.suggestions.decisionsChannelId)
      : null;

    if (decisionsChannel?.isSendable?.()) {
      await decisionsChannel.send(comp.payload(comp.panel({
        title: `Suggestion #${suggestion.id} ${action === 'accept' ? 'acceptée' : 'refusée'}`,
        body: suggestion.content,
        fields: [
          { name: 'Auteur', value: `<@${suggestion.authorId}>` },
          { name: 'Décision', value: `<@${interaction.user.id}>` },
          { name: 'Votes', value: `Pour : ${suggestion.up.length} - Contre : ${suggestion.down.length}` },
        ],
        footer: 'VORTEX AGENT - Suggestions',
        color: COLORS.base,
      }))).catch(() => null);
    }

    return interaction.reply(ephemeral(comp.ok(
      action === 'accept' ? 'Suggestion acceptée' : 'Suggestion refusée',
      `Suggestion #${suggestion.id}`,
    )));
  }

  return interaction.reply(ephemeral(comp.fail('Action inconnue', 'Bouton invalide.')));
}

module.exports = {
  name: 'interactionCreate',
  async execute(client, interaction) {
    try {
      if (interaction.isStringSelectMenu() && interaction.customId === 'help:select') {
        return interaction.update({
          components: [buildHelp(client, interaction.values[0], require('../core/database').getGuild(interaction.guildId)?.prefix || PREFIX)],
        });
      }

      if (interaction.isStringSelectMenu() && interaction.customId === 'logs:menu') {
        const config = db.getGuild(interaction.guildId);
        return interaction.update({ components: [logs.buildTypePanel(interaction.guild, config, interaction.values[0])] });
      }

      if (interaction.isChannelSelectMenu?.() && interaction.customId.startsWith('logs:set:')) {
        const type = interaction.customId.split(':')[2];
        const config = db.getGuild(interaction.guildId);
        const meta = logs.LOG_TYPES[type];
        config.logs.channels = config.logs.channels ?? {};
        config.logs.channels[type] = interaction.values[0];
        db.save();
        return interaction.update({
          components: [comp.ok(`Journal ${meta?.label ?? type} configuré`, `Les événements vont maintenant dans <#${interaction.values[0]}>.`)],
        });
      }

      // Configuration par sélecteurs : sections, réglages puis valeurs.
      const isConfigSelect =
        interaction.isStringSelectMenu() || interaction.isChannelSelectMenu?.() || interaction.isRoleSelectMenu?.();

      if (isConfigSelect && interaction.customId.startsWith('cfg:')) {
        const canConfigure =
          isOwner(interaction.member) || interaction.member?.permissions?.has('ManageGuild');

        if (!canConfigure) {
          return interaction.reply(
            ephemeral(comp.fail('Permission refusée', 'Il faut la permission **Gérer le serveur** pour changer la configuration.')),
          );
        }

        const [, action, key] = interaction.customId.split(':');
        const config = db.getGuild(interaction.guildId);

        if (action === 'section') {
          return interaction.update({ components: [configMenu.buildSection(config, interaction.values[0])] });
        }

        if (action === 'key') {
          return interaction.update({ components: [configMenu.editorPanel(config, interaction.values[0])] });
        }

        if (action === 'value') {
          const result = configMenu.applyValue(config, key, interaction.values[0]);
          if (result.ok) db.save();
          return interaction.update({ components: [result.panel] });
        }
      }

      if (interaction.customId?.startsWith('raid:')) {
        return await require('../core/antiraid').handleInteraction(interaction);
      }

      if (interaction.customId?.startsWith('captcha:')) {
        return await captcha.handleInteraction(interaction);
      }

      if (!interaction.isButton()) return;
      const [scope, action, extra] = interaction.customId.split(':');

      if (scope === 'ticket') return await handleTicket(interaction, action, extra);
      if (scope === 'rate') return await handleRating(interaction, action, extra);
      if (scope === 'filter') return await handleFilter(interaction, action, extra);
      if (scope === 'gw') return await handleGiveaway(interaction, action, extra);
      if (scope === 'rr') return await handleReactionRole(interaction, action);
      if (scope === 'sug') return await handleSuggestion(interaction, action, extra);

      return null;
    } catch (error) {
      console.error('[INTERACTION]', error);
      const container = comp.fail('Erreur interne', String(error.message ?? error).slice(0, 300));
      if (interaction.replied || interaction.deferred) {
        await interaction.followUp(comp.payload(container, { ephemeral: true })).catch(() => null);
      } else {
        await interaction.reply(comp.payload(container, { ephemeral: true })).catch(() => null);
      }
      return null;
    }
  },
};