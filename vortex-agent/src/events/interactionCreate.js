'use strict';

const comp = require('../core/components');
const db = require('../core/database');
const logs = require('../core/logs');
const ticketsCore = require('../core/tickets');
const music = require('../core/music');
const automod = require('../core/automod');
const statusRoles = require('../core/statusRoles');
const configMenu = require('../core/configMenu');
const { buildHelp } = require('../core/help');
const { isOwner } = require('../core/owners');
const {
  canConfigure,
  canManageStudio,
  cut,
  timestamp,
  formatDuration,
} = require('../core/helpers');

function eph(container) {
  return comp.payload(container, { ephemeral: true });
}

function updateView(container) {
  return { components: [container] };
}

async function deny(interaction, title, body) {
  const payload = eph(comp.failure(title, body));
  if (interaction.replied || interaction.deferred) return interaction.followUp(payload).catch(() => null);
  return interaction.reply(payload).catch(() => null);
}

async function requireTicketStaff(interaction) {
  if (canManageStudio(interaction.member, interaction.memberPermissions)) return true;
  await deny(interaction, 'Permission refusée', 'Permission **Gérer les salons** requise.');
  return false;
}

async function requireConfigStaff(interaction) {
  if (canConfigure(interaction.member, interaction.memberPermissions)) return true;
  await deny(interaction, 'Permission refusée', 'Permission **Gérer le serveur** requise.');
  return false;
}

// ---------- Aide ----------

async function handleHelp(interaction) {
  const config = db.getGuild(interaction.guildId);
  const prefix = config.prefix || '+';
  const owner = isOwner(interaction.member);
  return interaction.update(updateView(buildHelp(interaction.client, interaction.values[0], prefix, owner)));
}

// ---------- Tickets (menus des panneaux et des salons de ticket) ----------

function memberHasSupport(interaction, config, ticket) {
  const panel = ticketsCore.panelById(config, ticket.panelId);
  return ticketsCore.hasSupportRole(interaction.member, config, ticket, panel, interaction.memberPermissions);
}

async function handleTicket(interaction, action, rest) {
  const config = db.getGuild(interaction.guildId);

  if (action === 'open') {
    const panel = ticketsCore.panelById(config, rest[0]);
    const existing = Object.entries(config.tickets.open ?? {}).find(([, ticket]) => ticket.userId === interaction.user.id);
    if (existing) {
      return interaction.reply(eph(comp.warning('Ticket déjà ouvert', `<#${existing[0]}>`)));
    }

    try {
      const { channel, ticket } = await ticketsCore.createTicket(interaction.guild, interaction.user, config, panel);
      return interaction.reply(
        eph(comp.success('Ticket ouvert', `<#${channel.id}>`, [{ name: 'Ticket', value: comp.code(`#${ticket.id}`) }])),
      );
    } catch (error) {
      if (['TICKET_BLACKLIST', 'TICKET_MAX_OPEN', 'TICKET_COOLDOWN', 'TICKET_NO_CATEGORY'].includes(error.code)) {
        return interaction.reply(eph(comp.warning('Ouverture impossible', error.message)));
      }
      return interaction.reply(
        eph(comp.failure('Ouverture impossible', `Discord a refusé : ${comp.code(String(error.message).slice(0, 160))}`)),
      );
    }
  }

  const ticket = ticketsCore.getTicket(interaction.guildId, interaction.channelId);
  if (!ticket) {
    return interaction.reply(eph(comp.failure('Ticket introuvable', 'Aucun ticket actif ici.')));
  }
  const panel = ticketsCore.panelById(config, ticket.panelId);

  if (action === 'claim') {
    if (!memberHasSupport(interaction, config, ticket)) {
      return interaction.reply(eph(comp.failure('Permission refusée', 'Réservé au support.')));
    }

    if (ticket.claimedBy === interaction.user.id) {
      ticket.claimedBy = null;
      db.save();
      await interaction.channel
        .setTopic(`Ticket #${ticket.id} · ${ticket.userTag}${panel ? ` · ${panel.name}` : ''}`)
        .catch(() => null);
      return interaction.reply(
        comp.payload(comp.info('Prise en charge libérée', `<@${interaction.user.id}>`), {
          mentions: { users: [interaction.user.id] },
        }),
      );
    }

    if (ticket.claimedBy) {
      return interaction.reply(eph(comp.warning('Déjà pris en charge', `<@${ticket.claimedBy}>`)));
    }

    ticket.claimedBy = interaction.user.id;
    db.save();
    await interaction.channel
      .setTopic(`Ticket #${ticket.id} · ${ticket.userTag} · pris en charge par ${interaction.user.tag}`)
      .catch(() => null);
    return interaction.reply(
      comp.payload(
        comp.success('Ticket pris en charge', `<@${interaction.user.id}> · ${comp.code(`#${ticket.id}`)}`),
        { mentions: { users: [interaction.user.id] } },
      ),
    );
  }

  if (action === 'close') {
    const ticketOwner = ticket.userId === interaction.user.id;
    if (!ticketOwner && !memberHasSupport(interaction, config, ticket)) {
      return interaction.reply(eph(comp.failure('Permission refusée', 'Réservé au membre ou au support.')));
    }

    return interaction.reply(
      eph(
        comp.panel({
          eyebrow: 'Ticket',
          title: `Fermer le ticket #${ticket.id}`,
          description: 'Salon supprimé, transcription archivée.',
          fields: [
            { name: 'Membre', value: `<@${ticket.userId}>` },
            { name: 'Support', value: ticket.claimedBy ? `<@${ticket.claimedBy}>` : 'Personne' },
            { name: 'Ouvert', value: timestamp(ticket.createdAt) },
          ],
          rows: [
            comp.select(`ticket:closedo:${interaction.channelId}`, 'Confirmer la fermeture', [
              { label: 'Confirmer', value: 'confirm' },
              { label: 'Annuler', value: 'cancel' },
            ]),
          ],
          footer: 'Ticket',
        }),
      ),
    );
  }

  if (action === 'closedo' && interaction.isStringSelectMenu()) {
    const choice = interaction.values[0] === 'confirm' ? 'close-confirm' : 'close-cancel';
    return handleTicket(interaction, choice, rest);
  }

  if (action === 'close-cancel') {
    return interaction.update(
      updateView(comp.panel({ eyebrow: 'Ticket', title: 'Fermeture annulée', description: 'Ticket toujours ouvert.', footer: 'Ticket' })),
    );
  }

  if (action === 'close-confirm') {
    if (rest[0] !== interaction.channelId) {
      return interaction.reply(eph(comp.failure('Salon invalide', 'Confirmation pour un autre salon.')));
    }

    await interaction.update(
      updateView(comp.panel({ eyebrow: 'Ticket', title: 'Fermeture', description: 'Transcription et suppression…', footer: 'Ticket' })),
    );

    await ticketsCore
      .closeTicket({
        channel: interaction.channel,
        ticket,
        config,
        closedBy: interaction.user,
        reason: `Fermeture par ${interaction.user.tag}`,
      })
      .catch(async (error) => {
        console.error('[TICKET] Fermeture :', error.message);
        await interaction
          .followUp(eph(comp.failure('Fermeture impossible', comp.code(String(error.message).slice(0, 160)))))
          .catch(() => null);
      });
    return null;
  }

  if (action === 'transcript') {
    const ticketOwner = ticket.userId === interaction.user.id;
    if (!ticketOwner && !memberHasSupport(interaction, config, ticket)) {
      return interaction.reply(eph(comp.failure('Permission refusée', 'Réservé au membre ou au support.')));
    }

    const transcript = await ticketsCore
      .sendTranscript(interaction.channel, config, { title: `Transcription du ticket #${ticket.id}` })
      .catch(() => null);
    if (!transcript) {
      return interaction.reply(eph(comp.failure('Transcription impossible', 'Lecture des messages refusée.')));
    }

    return interaction.reply({
      ...eph(
        comp.panel({
          eyebrow: 'Ticket',
          title: `Transcription du ticket #${ticket.id}`,
          description: `Conversation exportée · ${comp.code(transcript.count)} messages`,
          files: [comp.file(`attachment://${transcript.fileName}`)],
          footer: 'Transcriptions',
        }),
      ),
      files: [{ attachment: Buffer.from(transcript.html), name: transcript.fileName }],
    });
  }

  if (action === 'add') {
    if (!memberHasSupport(interaction, config, ticket)) {
      return interaction.reply(eph(comp.failure('Permission refusée', 'Réservé au support.')));
    }
    return interaction.reply(
      eph(
        comp.panel({
          eyebrow: 'Ticket',
          title: 'Ajouter un membre',
          description: `Ticket ${comp.code(`#${ticket.id}`)}`,
          rows: [comp.userSelect('ticket:addselect', 'Choisir un membre')],
          footer: 'Ticket',
        }),
      ),
    );
  }

  if (action === 'addselect') {
    if (!memberHasSupport(interaction, config, ticket)) {
      return interaction.reply(eph(comp.failure('Permission refusée', 'Réservé au support.')));
    }
    const userId = interaction.values[0];
    if (userId === ticket.userId) {
      return interaction.update(updateView(comp.info('Déjà présent', `<@${userId}> est déjà dans le ticket.`)));
    }

    try {
      await interaction.channel.permissionOverwrites.edit(
        userId,
        { ViewChannel: true, SendMessages: true, ReadMessageHistory: true, AttachFiles: true },
        { reason: `Ajouté au ticket #${ticket.id} par ${interaction.user.tag}` },
      );
    } catch {
      return interaction.update(updateView(comp.failure('Ajout impossible', 'Discord a refusé les permissions.')));
    }

    return interaction.update(
      updateView(
        comp.panel({
          eyebrow: 'Ticket',
          title: 'Membre ajouté',
          description: `<@${userId}> · ${comp.code(`#${ticket.id}`)}`,
          footer: 'Ticket',
        }),
      ),
    );
  }

  if (action === 'rename') {
    if (!memberHasSupport(interaction, config, ticket)) {
      return interaction.reply(eph(comp.failure('Permission refusée', 'Réservé au support.')));
    }
    return interaction.showModal(
      comp.modal('m:ticket:rename', `Renommer le ticket #${ticket.id}`, [
        { id: 'name', label: 'Nouveau nom du salon', placeholder: 'ex : paiement', required: true, maxLength: 60 },
      ]),
    );
  }

  return interaction.reply(eph(comp.failure('Action inconnue', 'Menu expiré.')));
}

// ---------- Studio des tickets ----------

async function handleStudio(interaction, action, rest) {
  const config = db.getGuild(interaction.guildId);
  const guild = interaction.guild;

  if (action === 'root') return interaction.update(updateView(ticketsCore.buildStudioRoot(guild, config)));

  if (action === 'do' && interaction.isStringSelectMenu()) {
    return handleStudio(interaction, interaction.values[0], rest);
  }

  if (action === 'action' && interaction.isStringSelectMenu()) {
    const panelId = rest[0];
    const value = interaction.values[0];
    return handleStudio(interaction, value, value === 'root' ? [] : [panelId]);
  }

  if (action === 'confirm' && interaction.isStringSelectMenu()) {
    return handleStudio(interaction, interaction.values[0], rest);
  }

  if (action === 'new') {
    return interaction.showModal(
      comp.modal('m:ts:new', 'Nouveau panneau de ticket', [
        { id: 'name', label: 'Nom interne', placeholder: 'ex : Support général', required: true, maxLength: 60 },
        { id: 'title', label: 'Titre affiché', placeholder: 'ex : Besoin d’aide ?', required: true, maxLength: 100 },
        { id: 'description', label: 'Description', placeholder: 'Texte affiché sous le titre', paragraph: true, required: false, maxLength: 1000 },
      ]),
    );
  }

  if (action === 'list') return interaction.update(updateView(ticketsCore.buildPanelList(guild, config)));
  if (action === 'settings') return interaction.update(updateView(ticketsCore.buildSettings(guild, config)));
  if (action === 'open') return interaction.update(updateView(ticketsCore.buildOpenList(guild, config)));

  if (action === 'pick' && interaction.isStringSelectMenu()) {
    const panel = ticketsCore.panelById(config, interaction.values[0]);
    if (!panel) return interaction.update(updateView(ticketsCore.buildPanelList(guild, config)));
    return interaction.update(updateView(ticketsCore.buildPanelEditor(guild, config, panel)));
  }

  if (action === 'view') {
    const panel = ticketsCore.panelById(config, rest[0]);
    return interaction.update(
      updateView(panel ? ticketsCore.buildPanelEditor(guild, config, panel) : ticketsCore.buildStudioRoot(guild, config)),
    );
  }

  if (action === 'edit') {
    const panel = ticketsCore.panelById(config, rest[0]);
    if (!panel) return interaction.update(updateView(ticketsCore.buildPanelList(guild, config)));
    return interaction.showModal(
      comp.modal(`m:ts:edit:${panel.id}`, 'Modifier le panneau', [
        { id: 'title', label: 'Titre affiché', value: panel.title, required: true, maxLength: 100 },
        { id: 'button', label: 'Texte du menu', value: panel.buttonLabel || 'Ouvrir un ticket', required: true, maxLength: 80 },
        { id: 'description', label: 'Description', value: panel.description || '', paragraph: true, required: false, maxLength: 1000 },
        { id: 'name', label: 'Nom interne', value: panel.name, required: true, maxLength: 60 },
      ]),
    );
  }

  if (action === 'publish') {
    const panel = ticketsCore.panelById(config, rest[0]);
    if (!panel) return interaction.update(updateView(ticketsCore.buildPanelList(guild, config)));
    if (!panel.channelId) {
      return interaction.update(
        updateView(ticketsCore.buildPanelEditor(guild, config, panel, 'Choisis un salon.'))
      );
    }
    const result = await ticketsCore.publishPanel(guild, config, panel);
    return interaction.update(updateView(ticketsCore.buildPanelEditor(guild, config, panel, result.message)));
  }

  if (action === 'reset') {
    const panel = ticketsCore.panelById(config, rest[0]);
    if (!panel) return interaction.update(updateView(ticketsCore.buildPanelList(guild, config)));
    panel.categoryId = null;
    panel.supportRoleId = null;
    db.save();
    return interaction.update(
      updateView(ticketsCore.buildPanelEditor(guild, config, panel, 'Réinitialisé.')),
    );
  }

  if (action === 'delete') {
    const panel = ticketsCore.panelById(config, rest[0]);
    if (!panel) return interaction.update(updateView(ticketsCore.buildPanelList(guild, config)));
    return interaction.update(
      updateView(
        comp.panel({
          eyebrow: 'Ticket',
          title: 'Supprimer le panneau',
          description: `**${cut(panel.title || panel.name, 80)}** et son message seront supprimés.`,
          rows: [
            comp.select(`ts:confirm:${panel.id}`, 'Supprimer le panneau', [
              { label: 'Supprimer', value: 'delete-confirm' },
              { label: 'Annuler', value: 'view' },
            ]),
          ],
          footer: 'Tickets',
        }),
      ),
    );
  }

  if (action === 'delete-confirm') {
    const panel = ticketsCore.panelById(config, rest[0]);
    if (panel) {
      await ticketsCore.deletePublishedPanel(guild, panel).catch(() => null);
      config.tickets.panels = (config.tickets.panels ?? []).filter((entry) => entry.id !== panel.id);
      db.save();
    }
    return interaction.update(updateView(ticketsCore.buildStudioRoot(guild, config)));
  }

  if (action === 'channel' && interaction.isChannelSelectMenu()) {
    const panel = ticketsCore.panelById(config, rest[0]);
    if (!panel) return interaction.update(updateView(ticketsCore.buildPanelList(guild, config)));
    const channelId = interaction.values[0];
    if (panel.channelId !== channelId) {
      panel.channelId = channelId;
      panel.messageId = null;
    }
    db.save();
    const result = await ticketsCore.publishPanel(guild, config, panel);
    return interaction.update(updateView(ticketsCore.buildPanelEditor(guild, config, panel, result.message)));
  }

  if (action === 'category' && interaction.isChannelSelectMenu()) {
    const panel = ticketsCore.panelById(config, rest[0]);
    if (!panel) return interaction.update(updateView(ticketsCore.buildPanelList(guild, config)));
    panel.categoryId = interaction.values[0];
    db.save();
    return interaction.update(updateView(ticketsCore.buildPanelEditor(guild, config, panel, 'Catégorie enregistrée.')));
  }

  if (action === 'role' && interaction.isRoleSelectMenu()) {
    const panel = ticketsCore.panelById(config, rest[0]);
    if (!panel) return interaction.update(updateView(ticketsCore.buildPanelList(guild, config)));
    panel.supportRoleId = interaction.values[0];
    db.save();
    return interaction.update(updateView(ticketsCore.buildPanelEditor(guild, config, panel, 'Rôle enregistré.')));
  }

  if (action === 'set' && (interaction.isChannelSelectMenu() || interaction.isRoleSelectMenu())) {
    const key = rest[0];
    if (key === 'category') config.tickets.categoryId = interaction.values[0];
    else if (key === 'role') config.tickets.supportRoleId = interaction.values[0];
    else if (key === 'log') config.tickets.logChannelId = interaction.values[0];
    db.save();
    return interaction.update(updateView(ticketsCore.buildSettings(guild, config, 'Réglage enregistré.')));
  }

  if (action === 'setting' && interaction.isStringSelectMenu()) {
    const key = interaction.values[0];
    if (key === 'root') {
      return interaction.update(updateView(ticketsCore.buildStudioRoot(guild, config)));
    }
    if (key === 'dm') {
      config.tickets.dmTranscript = !config.tickets.dmTranscript;
      db.save();
      return interaction.update(
        updateView(
          ticketsCore.buildSettings(
            guild,
            config,
            `Transcription en message privé ${config.tickets.dmTranscript ? 'activée' : 'désactivée'}.`,
          ),
        ),
      );
    }
    if (key === 'greeting') {
      return interaction.showModal(
        comp.modal('m:ts:greeting', 'Message d’accueil', [
          { id: 'text', label: 'Message affiché dans chaque ticket', value: config.tickets.greeting || '', paragraph: true, required: false, maxLength: 600 },
        ]),
      );
    }
    if (key === 'max') {
      return interaction.showModal(
        comp.modal('m:ts:max', 'Tickets maximum', [
          { id: 'value', label: 'Tickets ouverts max par membre (1-10)', value: String(config.tickets.maxOpen || 1), required: true, maxLength: 2 },
        ]),
      );
    }
    if (key === 'cooldown') {
      return interaction.showModal(
        comp.modal('m:ts:cooldown', 'Délai entre deux tickets', [
          { id: 'value', label: 'Délai en minutes (0 = aucun)', value: String(config.tickets.cooldownMinutes || 0), required: true, maxLength: 5 },
        ]),
      );
    }
  }

  return interaction.reply(eph(comp.failure('Action inconnue', 'Menu expiré.')));
}

// ---------- Musique ----------

async function handleMusicPick(interaction, rest) {
  const token = rest[0];
  const pending = music.getPendingSearch(token);
  if (!pending) {
    return interaction.reply(eph(comp.failure('Recherche expirée', 'Relance la commande.')));
  }
  if (pending.userId !== interaction.user.id) {
    return interaction.reply(eph(comp.failure('Permission refusée', 'Recherche d’un autre membre.')));
  }
  const track = pending.results[Number(interaction.values[0])];
  if (!track) {
    return interaction.reply(eph(comp.failure('Musique introuvable', 'Relance la recherche.')));
  }

  // Le fetch du membre, la connexion vocale et l'ouverture du flux peuvent
  // dépasser les 3 s accordées par Discord : on accuse réception tout de suite.
  await interaction.deferUpdate();

  const member = interaction.member?.voice
    ? interaction.member
    : await interaction.guild.members.fetch(interaction.user.id).catch(() => interaction.member);
  const voiceChannel = member?.voice?.channel;
  if (!voiceChannel) {
    return interaction
      .followUp(eph(comp.failure('Salon vocal requis', 'Rejoins un salon vocal.')))
      .catch(() => null);
  }

  const queue = music.getQueue(interaction.guildId);
  if (queue.connection && queue.voiceChannelId && queue.voiceChannelId !== voiceChannel.id) {
    return interaction
      .followUp(eph(comp.failure('Déjà en vocal', `Je joue déjà dans <#${queue.voiceChannelId}>.`)))
      .catch(() => null);
  }

  try {
    await music.connect({
      client: interaction.client,
      guild: interaction.guild,
      member,
      channel: interaction.channel,
    });
  } catch (error) {
    return interaction
      .followUp(eph(comp.failure('Connexion vocale impossible', comp.code(String(error.message).slice(0, 200)))))
      .catch(() => null);
  }

  music.clearPendingSearch(token);
  const chosen = { ...track, requesterId: interaction.user.id };
  queue.tracks.push(chosen);
  const started = await music.start(interaction.client, interaction.guildId).catch(() => null);
  return interaction
    .editReply(updateView(music.playbackPanel(chosen, queue, started, interaction.user.id)))
    .catch(() => null);
}

// ---------- Configuration ----------

async function handleConfig(interaction, action, rest) {
  const config = db.getGuild(interaction.guildId);
  const guild = interaction.guild;

  if (action === 'root') return interaction.update(updateView(configMenu.buildConfigRoot(guild, config)));

  if (action === 'section' && interaction.isStringSelectMenu()) {
    const target = interaction.values[0];
    if (target === 'general') return interaction.update(updateView(configMenu.buildGeneralPanel(guild, config)));
    if (target === 'welcome') return interaction.update(updateView(configMenu.buildWelcomePanel(guild, config)));
    if (target === 'autorole') return interaction.update(updateView(configMenu.buildAutorolePanel(guild, config)));
    if (target === 'statusrole') return interaction.update(updateView(statusRoles.buildPanel(guild, config)));
    if (target === 'logs') return interaction.update(updateView(logs.buildOverview(guild, config)));
    if (target === 'automod') return interaction.update(updateView(automod.buildPanel(config)));
    if (target === 'tickets') return interaction.update(updateView(ticketsCore.buildStudioRoot(guild, config)));
    return interaction.update(updateView(configMenu.buildConfigRoot(guild, config)));
  }

  if (action === 'general') {
    if (interaction.isStringSelectMenu()) {
      const value = interaction.values[0];
      if (value === 'prefix') {
        return interaction.showModal(
          comp.modal('m:cfg:prefix', 'Préfixe du serveur', [
            {
              id: 'prefix',
              label: 'Nouveau préfixe (1 à 3 caractères)',
              value: config.prefix || '+',
              required: true,
              maxLength: 3,
            },
          ]),
        );
      }
      if (value === 'prefix-reset') {
        config.prefix = '+';
        db.save();
        return interaction.update(
          updateView(configMenu.buildGeneralPanel(guild, config, 'Préfixe : `+`')),
        );
      }
    }
    return interaction.update(updateView(configMenu.buildGeneralPanel(guild, config)));
  }

  if (action === 'welcome') {
    if (interaction.isChannelSelectMenu()) {
      const channelId = interaction.values[0];
      let flash = 'Salon enregistré.';
      if (rest[0] === 'ch') {
        config.welcome.channelId = channelId;
        config.welcome.enabled = true;
        flash = 'Salon d’arrivée enregistré.';
      } else if (rest[0] === 'bye') {
        config.goodbye.channelId = channelId;
        config.goodbye.enabled = true;
        flash = 'Salon de départ enregistré.';
      }
      db.save();
      return interaction.update(updateView(configMenu.buildWelcomePanel(guild, config, flash)));
    }

    if (interaction.isStringSelectMenu()) {
      const value = interaction.values[0];
      if (value === 'toggle-welcome') {
        if (!config.welcome.channelId) {
          return interaction.update(
            updateView(configMenu.buildWelcomePanel(guild, config, 'Choisis un salon d’arrivée.')),
          );
        }
        config.welcome.enabled = !config.welcome.enabled;
        db.save();
        return interaction.update(
          updateView(
            configMenu.buildWelcomePanel(
              guild,
              config,
              config.welcome.enabled ? 'Bienvenue activée.' : 'Bienvenue désactivée.',
            ),
          ),
        );
      }
      if (value === 'toggle-goodbye') {
        if (!config.goodbye.channelId) {
          return interaction.update(
            updateView(configMenu.buildWelcomePanel(guild, config, 'Choisis un salon de départ.')),
          );
        }
        config.goodbye.enabled = !config.goodbye.enabled;
        db.save();
        return interaction.update(
          updateView(
            configMenu.buildWelcomePanel(
              guild,
              config,
              config.goodbye.enabled ? 'Départs activés.' : 'Départs désactivés.',
            ),
          ),
        );
      }
      if (value === 'reset') {
        const defaults = db.defaultGuildConfig();
        config.welcome.message = defaults.welcome.message;
        config.goodbye.message = defaults.goodbye.message;
        db.save();
        return interaction.update(
          updateView(configMenu.buildWelcomePanel(guild, config, 'Messages réinitialisés.')),
        );
      }
      if (value === 'msg') {
        return interaction.showModal(
          comp.modal('m:cfg:welcome:msg', 'Message d’arrivée', [
            { id: 'text', label: 'Message', value: config.welcome.message, paragraph: true, required: false, maxLength: 1000 },
          ]),
        );
      }
      if (value === 'byemsg') {
        return interaction.showModal(
          comp.modal('m:cfg:welcome:bye', 'Message de départ', [
            { id: 'text', label: 'Message', value: config.goodbye.message, paragraph: true, required: false, maxLength: 1000 },
          ]),
        );
      }
    }

    return interaction.update(updateView(configMenu.buildWelcomePanel(guild, config)));
  }

  if (action === 'autorole') {
    if (interaction.isRoleSelectMenu()) {
      config.autorole.roles = interaction.values.slice(0, 10);
      config.autorole.enabled = config.autorole.roles.length > 0;
      db.save();
      return interaction.update(
        updateView(configMenu.buildAutorolePanel(guild, config, 'Rôles enregistrés.')),
      );
    }
    if (interaction.isStringSelectMenu()) {
      const value = interaction.values[0];
      if (value === 'toggle') {
        if (!(config.autorole.roles ?? []).length) {
          return interaction.update(
            updateView(configMenu.buildAutorolePanel(guild, config, 'Choisis des rôles.')),
          );
        }
        config.autorole.enabled = !config.autorole.enabled;
        db.save();
        return interaction.update(
          updateView(
            configMenu.buildAutorolePanel(
              guild,
              config,
              config.autorole.enabled ? 'Autorôle activé.' : 'Autorôle désactivé.',
            ),
          ),
        );
      }
      if (value === 'clear') {
        config.autorole.roles = [];
        config.autorole.enabled = false;
        db.save();
        return interaction.update(
          updateView(configMenu.buildAutorolePanel(guild, config, 'Rôles retirés.')),
        );
      }
    }
    return interaction.update(updateView(configMenu.buildAutorolePanel(guild, config)));
  }

  if (action === 'statusrole') {
    statusRoles.entriesOf(config);

    if (interaction.isRoleSelectMenu()) {
      const role = guild.roles.cache.get(interaction.values[0]);
      const problem = statusRoles.roleProblem(guild, role);
      if (problem) {
        return interaction.update(
          updateView(statusRoles.buildPanel(guild, config, `Association impossible : ${problem}.`)),
        );
      }
      return interaction.showModal(
        comp.modal(`m:cfg:statusrole:${role.id}`, 'Rôle de statut', [
          {
            id: 'text',
            label: 'Texte à détecter dans le statut',
            placeholder: 'ex : youtube',
            required: true,
            maxLength: statusRoles.MAX_TEXT,
          },
        ]),
      );
    }

    if (interaction.isStringSelectMenu()) {
      if (rest[0] !== 'do') {
        const removed = statusRoles.removeEntry(config, interaction.values[0]);
        if (removed) db.save();
        return interaction.update(
          updateView(
            statusRoles.buildPanel(guild, config, removed ? 'Association retirée.' : 'Introuvable.'),
          ),
        );
      }

      const value = interaction.values[0];
      if (value === 'toggle') {
        config.statusRoles.enabled = !config.statusRoles.enabled;
        db.save();
        return interaction.update(
          updateView(
            statusRoles.buildPanel(
              guild,
              config,
              config.statusRoles.enabled ? 'Rôles de statut activés.' : 'Rôles de statut désactivés.',
            ),
          ),
        );
      }

      if (value === 'clear') {
        if (!statusRoles.entriesOf(config).length) {
          return interaction.update(
            updateView(statusRoles.buildPanel(guild, config, 'Aucune association.')),
          );
        }
        const total = statusRoles.clearEntries(config);
        db.save();
        return interaction.update(
          updateView(statusRoles.buildPanel(guild, config, `${total} retirées.`)),
        );
      }

      if (value === 'sync') {
        await interaction.deferUpdate();
        const result = await statusRoles.syncGuild(guild, config);
        const flash = result.ok
          ? `Synchronisation : ${result.changed} rôles · ${result.scanned} membres.`
          : result.message;
        return interaction.editReply(updateView(statusRoles.buildPanel(guild, config, flash)));
      }
    }

    return interaction.update(updateView(statusRoles.buildPanel(guild, config)));
  }

  return interaction.reply(eph(comp.failure('Action inconnue', 'Menu expiré.')));
}

// ---------- Journaux ----------

async function handleLogs(interaction, action, rest) {
  const config = db.getGuild(interaction.guildId);
  const guild = interaction.guild;

  if (action === 'overview' || action === 'back') {
    return interaction.update(updateView(logs.buildOverview(guild, config)));
  }

  if (action === 'pick' && interaction.isStringSelectMenu()) {
    return interaction.update(updateView(logs.buildTypePanel(guild, config, interaction.values[0])));
  }

  if (action === 'general' && interaction.isChannelSelectMenu()) {
    config.logs.channelId = interaction.values[0];
    db.save();
    return interaction.update(updateView(logs.buildOverview(guild, config, 'Salon général enregistré.')));
  }

  if (action === 'set' && interaction.isChannelSelectMenu()) {
    const type = rest[0];
    if (!logs.LOG_TYPES[type]) return interaction.update(updateView(logs.buildOverview(guild, config)));
    config.logs.channels[type] = interaction.values[0];
    db.save();
    return interaction.update(updateView(logs.buildTypePanel(guild, config, type, 'Salon dédié enregistré.')));
  }

  if (action === 'do' && interaction.isStringSelectMenu()) {
    const value = interaction.values[0];
    if (value === 'general-off') {
      config.logs.channelId = null;
      db.save();
      return interaction.update(updateView(logs.buildOverview(guild, config, 'Salon général retiré.')));
    }
    if (value === 'config') {
      return interaction.update(updateView(configMenu.buildConfigRoot(guild, config)));
    }
    if (value === 'back') {
      return interaction.update(updateView(logs.buildOverview(guild, config)));
    }
    const type = rest[0];
    if (value === 'off' && logs.LOG_TYPES[type]) {
      logs.clearDedicated(config, type);
      db.save();
      return interaction.update(updateView(logs.buildTypePanel(guild, config, type, 'Salon dédié retiré.')));
    }
    return interaction.update(updateView(logs.buildOverview(guild, config)));
  }

  return interaction.reply(eph(comp.failure('Action inconnue', 'Menu expiré.')));
}

// ---------- Automodérations ----------

async function handleAutomod(interaction, action, rest) {
  const config = db.getGuild(interaction.guildId);

  if (action === 'panel') return interaction.update(updateView(automod.buildPanel(config)));

  if (action === 'filters' && interaction.isStringSelectMenu()) {
    const selected = new Set(interaction.values);
    let flash = 'Filtres enregistrés.';
    for (const key of Object.keys(automod.FILTER_LABELS)) {
      const filter = config.security.automod[key];
      if (!filter) continue;
      if (key === 'words' && selected.has('words') && !(filter.entries ?? []).length) {
        filter.enabled = false;
        flash = 'Ajoute des mots avant d’activer.';
        continue;
      }
      filter.enabled = selected.has(key);
    }
    db.save();
    return interaction.update(updateView(automod.buildPanel(config, flash)));
  }

  if (action === 'do' && interaction.isStringSelectMenu()) {
    const value = interaction.values[0];
    if (value === 'words') {
      return interaction.showModal(
        comp.modal('m:automod:words', 'Mots interdits', [
          {
            id: 'words',
            label: 'Mots séparés par des virgules',
            value: (config.security.automod.words.entries ?? []).join(', '),
            paragraph: true,
            required: false,
            maxLength: 2000,
          },
        ]),
      );
    }
    if (value === 'clear') {
      config.security.automod.words.entries = [];
      config.security.automod.words.enabled = false;
      db.save();
      return interaction.update(updateView(automod.buildPanel(config, 'Liste vidée.')));
    }
    if (value === 'config') {
      return interaction.update(updateView(configMenu.buildConfigRoot(interaction.guild, config)));
    }
    return interaction.update(updateView(automod.buildPanel(config)));
  }

  return interaction.reply(eph(comp.failure('Action inconnue', 'Menu expiré.')));
}

// ---------- Embed ----------

async function handleEmbedCreate(interaction) {
  if (!isOwner(interaction.member) && !interaction.memberPermissions?.has('ManageMessages')) {
    return deny(interaction, 'Permission refusée', 'Permission **Gérer les messages** requise.');
  }
  return interaction.showModal(
    comp.modal('m:embed', 'Créer un embed', [
      { id: 'title', label: 'Titre', placeholder: 'Titre de l’embed', required: false, maxLength: 256 },
      { id: 'description', label: 'Description', placeholder: 'Texte de l’embed', paragraph: true, required: true, maxLength: 4000 },
      { id: 'image', label: 'Image (lien, optionnel)', placeholder: 'https://...', required: false, maxLength: 500 },
    ]),
  );
}

// ---------- Formulaires ----------

async function handleModal(interaction) {
  const id = interaction.customId;
  if (!interaction.guildId) return null;
  const config = db.getGuild(interaction.guildId);
  const guild = interaction.guild;

  if (id === 'm:embed') {
    if (!isOwner(interaction.member) && !interaction.memberPermissions?.has('ManageMessages')) {
      return interaction.reply(eph(comp.failure('Permission refusée', 'Permission **Gérer les messages** requise.')));
    }
    const title = interaction.fields.getTextInputValue('title').trim().slice(0, 256);
    const description = interaction.fields.getTextInputValue('description').trim().slice(0, 4000);
    const image = interaction.fields.getTextInputValue('image').trim();
    const validImage = /^https?:\/\/\S+$/i.test(image) ? image : undefined;
    return interaction.reply({
      embeds: [comp.embed({ title: title || undefined, description: description || undefined, image: validImage, footer: 'Embed' })],
      allowedMentions: { parse: [] },
    });
  }

  if (id.startsWith('m:ts:')) {
    if (!canManageStudio(interaction.member, interaction.memberPermissions)) {
      return interaction.reply(eph(comp.failure('Permission refusée', 'Réservé au staff.')));
    }

    if (id === 'm:ts:new') {
      const name = interaction.fields.getTextInputValue('name').trim().slice(0, 60) || 'Panneau';
      const title = interaction.fields.getTextInputValue('title').trim().slice(0, 100) || 'Support';
      const description = interaction.fields.getTextInputValue('description').trim().slice(0, 1000);

      config.tickets.panelCounter = (Number(config.tickets.panelCounter) || 0) + 1;
      const panel = {
        id: config.tickets.panelCounter,
        name,
        title,
        description,
        buttonLabel: 'Ouvrir un ticket',
        categoryId: null,
        supportRoleId: null,
        channelId: null,
        messageId: null,
      };
      if (!Array.isArray(config.tickets.panels)) config.tickets.panels = [];
      config.tickets.panels.push(panel);
      db.save();

      return interaction.update(
        updateView(ticketsCore.buildPanelEditor(guild, config, panel, 'Panneau créé. Choisis son salon.')),
      );
    }

    if (id.startsWith('m:ts:edit:')) {
      const panel = ticketsCore.panelById(config, id.split(':')[3]);
      if (!panel) return interaction.reply(eph(comp.failure('Panneau introuvable', 'Ce panneau a été supprimé.')));

      panel.title = interaction.fields.getTextInputValue('title').trim().slice(0, 100) || panel.title;
      panel.buttonLabel = interaction.fields.getTextInputValue('button').trim().slice(0, 80) || panel.buttonLabel;
      panel.description = interaction.fields.getTextInputValue('description').trim().slice(0, 1000);
      panel.name = interaction.fields.getTextInputValue('name').trim().slice(0, 60) || panel.name;
      db.save();

      let flash = 'Panneau mis à jour.';
      if (panel.channelId && panel.messageId) {
        const result = await ticketsCore
          .publishPanel(guild, config, panel)
          .catch(() => ({ ok: false, message: 'Mise à jour impossible.' }));
        flash = result.ok ? 'Panneau mis à jour et publié.' : result.message;
      }
      return interaction.update(updateView(ticketsCore.buildPanelEditor(guild, config, panel, flash)));
    }

    if (id === 'm:ts:greeting') {
      config.tickets.greeting = interaction.fields.getTextInputValue('text').trim().slice(0, 600) || null;
      db.save();
      return interaction.update(updateView(ticketsCore.buildSettings(guild, config, 'Accueil enregistré.')));
    }

    if (id === 'm:ts:max') {
      const value = Number.parseInt(interaction.fields.getTextInputValue('value').replace(/[^\d]/g, ''), 10);
      if (!Number.isFinite(value) || value < 1 || value > 10) {
        return interaction.update(updateView(ticketsCore.buildSettings(guild, config, 'Entre 1 et 10.')));
      }
      config.tickets.maxOpen = value;
      db.save();
      return interaction.update(updateView(ticketsCore.buildSettings(guild, config, 'Limite enregistrée.')));
    }

    if (id === 'm:ts:cooldown') {
      const value = Number.parseInt(interaction.fields.getTextInputValue('value').replace(/[^\d]/g, ''), 10);
      if (!Number.isFinite(value) || value < 0 || value > 10080) {
        return interaction.update(updateView(ticketsCore.buildSettings(guild, config, 'Entre 0 et 10080 minutes.')));
      }
      config.tickets.cooldownMinutes = value;
      db.save();
      return interaction.update(
        updateView(
          ticketsCore.buildSettings(
            guild,
            config,
            value ? `Délai réglé sur ${formatDuration(value * 60000)}.` : 'Délai désactivé.',
          ),
        ),
      );
    }
  }

  if (id === 'm:ticket:rename') {
    const ticket = ticketsCore.getTicket(interaction.guildId, interaction.channelId);
    if (!ticket) return interaction.reply(eph(comp.failure('Ticket introuvable', 'Aucun ticket actif ici.')));
    if (!ticketsCore.hasSupportRole(interaction.member, config, ticket, ticketsCore.panelById(config, ticket.panelId), interaction.memberPermissions)) {
      return interaction.reply(eph(comp.failure('Permission refusée', 'Réservé au support.')));
    }

    const name = ticketsCore.sanitize(interaction.fields.getTextInputValue('name').replace(/\s+/g, '-'));
    const next = `ticket-${ticket.id}-${name}`.slice(0, 100);
    const changed = await interaction.channel
      .setName(next, `Renommé par ${interaction.user.tag}`)
      .then(() => true)
      .catch(() => false);
    if (!changed) return interaction.reply(eph(comp.failure('Renommage impossible', 'Discord a refusé le changement de nom.')));
    return interaction.reply(eph(comp.success('Ticket renommé', comp.code(next))));
  }

  if (id.startsWith('m:cfg:')) {
    if (!canConfigure(interaction.member, interaction.memberPermissions)) {
      return interaction.reply(eph(comp.failure('Permission refusée', 'Permission **Gérer le serveur** requise.')));
    }

    if (id === 'm:cfg:prefix') {
      const result = configMenu.normalizePrefix(interaction.fields.getTextInputValue('prefix'));
      if (!result.ok) {
        return interaction.update(updateView(configMenu.buildGeneralPanel(guild, config, result.message)));
      }
      config.prefix = result.prefix;
      db.save();
      return interaction.update(
        updateView(configMenu.buildGeneralPanel(guild, config, `Préfixe : ${comp.code(result.prefix)}`)),
      );
    }

    if (id === 'm:cfg:welcome:msg') {
      const text = interaction.fields.getTextInputValue('text').trim().slice(0, 1000);
      if (!text) {
        return interaction.update(
          updateView(configMenu.buildWelcomePanel(guild, config, 'Vide : ancien message gardé.')),
        );
      }
      config.welcome.message = text;
      db.save();
      return interaction.update(updateView(configMenu.buildWelcomePanel(guild, config, 'Arrivée enregistrée.')));
    }

    if (id === 'm:cfg:welcome:bye') {
      const text = interaction.fields.getTextInputValue('text').trim().slice(0, 1000);
      if (!text) {
        return interaction.update(
          updateView(configMenu.buildWelcomePanel(guild, config, 'Vide : ancien message gardé.')),
        );
      }
      config.goodbye.message = text;
      db.save();
      return interaction.update(
        updateView(configMenu.buildWelcomePanel(guild, config, 'Départ enregistré.')),
      );
    }

    if (id.startsWith('m:cfg:statusrole:')) {
      const role = guild.roles.cache.get(id.split(':')[3]);
      const problem = statusRoles.roleProblem(guild, role);
      if (problem) {
        return interaction.update(
          updateView(statusRoles.buildPanel(guild, config, `Association impossible : ${problem}.`)),
        );
      }
      const text = statusRoles.normalizeText(interaction.fields.getTextInputValue('text'));
      if (!text) {
        return interaction.update(
          updateView(statusRoles.buildPanel(guild, config, 'Texte vide.')),
        );
      }
      const result = statusRoles.addEntry(config, role.id, text);
      if (!result.ok) {
        return interaction.update(updateView(statusRoles.buildPanel(guild, config, result.message)));
      }
      db.save();
      const label = `Ajouté : ${role.name} · ${comp.code(result.entry.text)}`;
      return interaction.update(
        updateView(
          statusRoles.buildPanel(
            guild,
            config,
            config.statusRoles.enabled ? label : `${label} · active les rôles de statut.`,
          ),
        ),
      );
    }
  }

  if (id === 'm:automod:words') {
    if (!canConfigure(interaction.member, interaction.memberPermissions)) {
      return interaction.reply(eph(comp.failure('Permission refusée', 'Permission **Gérer le serveur** requise.')));
    }
    const words = automod.parseWords(interaction.fields.getTextInputValue('words'));
    config.security.automod.words.entries = words;
    config.security.automod.words.enabled = words.length > 0;
    db.save();
    return interaction.update(
      updateView(
        automod.buildPanel(
          config,
          words.length ? `${words.length} mots enregistrés.` : 'Liste vide, filtre désactivé.',
        ),
      ),
    );
  }

  return null;
}

module.exports = {
  name: 'interactionCreate',
  async execute(client, interaction) {
    try {
      if (!interaction.guildId) return null;
      const id = interaction.customId ?? '';
      const [scope, action, ...rest] = id.split(':');

      if (interaction.isStringSelectMenu() && id === 'help:select') {
        return await handleHelp(interaction);
      }

      if (scope === 'ticket') {
        if (action === 'do' && interaction.isStringSelectMenu()) {
          return await handleTicket(interaction, interaction.values[0], rest);
        }
        return await handleTicket(interaction, action, rest);
      }

      if (scope === 'ts') {
        if (!(await requireTicketStaff(interaction))) return null;
        return await handleStudio(interaction, action, rest);
      }

      if (scope === 'music') {
        if (action === 'pick' && interaction.isStringSelectMenu()) {
          return await handleMusicPick(interaction, rest);
        }
        return null;
      }

      if (scope === 'cfg') {
        if (!(await requireConfigStaff(interaction))) return null;
        return await handleConfig(interaction, action, rest);
      }

      if (scope === 'logs') {
        if (!(await requireConfigStaff(interaction))) return null;
        return await handleLogs(interaction, action, rest);
      }

      if (scope === 'automod') {
        if (!(await requireConfigStaff(interaction))) return null;
        return await handleAutomod(interaction, action, rest);
      }

      if (scope === 'embed' && action === 'do' && interaction.isStringSelectMenu() && interaction.values[0] === 'create') {
        return await handleEmbedCreate(interaction);
      }

      if (interaction.isModalSubmit()) return await handleModal(interaction);

      return null;
    } catch (error) {
      console.error('[INTERACTION]', error);
      const container = comp.failure('Erreur interne', comp.code(String(error.message ?? error).slice(0, 200)));
      if (interaction.replied || interaction.deferred) {
        await interaction.followUp(eph(container)).catch(() => null);
      } else {
        await interaction.reply(eph(container)).catch(() => null);
      }
      return null;
    }
  },
};
