'use strict';

const { ChannelType, PermissionFlagsBits, ButtonStyle } = require('discord.js');
const db = require('./database');
const comp = require('./components');
const logs = require('./logs');
const { canManageTickets, cut, timestamp, formatDuration } = require('./helpers');
const { buildTranscript } = require('../utils/transcript');

// Salons de ticket en cours de suppression : le journal serveur les ignore.
const closing = new Set();

function sanitize(value) {
  return (
    String(value || 'membre')
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '')
      .slice(0, 20) || 'membre'
  );
}

function getTicket(guildId, channelId) {
  const config = db.getGuild(guildId);
  return config.tickets.open?.[channelId] ?? null;
}

function panelById(config, id) {
  if (id === null || id === undefined) return null;
  return (config.tickets.panels ?? []).find((panel) => String(panel.id) === String(id)) ?? null;
}

function supportRoleFor(config, panel) {
  return panel?.supportRoleId || config.tickets.supportRoleId || null;
}

function categoryFor(config, panel) {
  return panel?.categoryId || config.tickets.categoryId || null;
}

function hasSupportRole(member, config, ticket, panel, permissions = null) {
  if (!member) return false;
  if (canManageTickets(member, permissions)) return true;
  const roleId = supportRoleFor(config, panel);
  if (!roleId) return false;
  if (member.roles?.cache?.has?.(roleId)) return true;
  if (Array.isArray(member.roles) && member.roles.includes(roleId)) return true;
  return false;
}

function ticketActionsRows() {
  return [
    comp.row(
      comp.button('ticket:claim', 'Prendre en charge', 1),
      comp.button('ticket:transcript', 'Transcription', 2),
      comp.button('ticket:close', 'Fermer', 4),
    ),
    comp.row(
      comp.button('ticket:add', 'Ajouter un membre', 2),
      comp.button('ticket:rename', 'Renommer', 2),
    ),
  ];
}

// Panneau public publié dans un salon : un clic ouvre un ticket.
function buildPublicPanel(config, panel) {
  const supportId = supportRoleFor(config, panel);
  return comp.panel({
    eyebrow: 'Support',
    title: panel?.title || 'Support',
    description:
      panel?.description ||
      'Une question, un problème ou une suggestion ? Ouvre un ticket privé : l’équipe te répond dans un salon dédié.',
    fields: [
      { name: 'Ouverture', value: 'Clique sur le bouton ci-dessous. Un salon privé est créé pour toi et le support.' },
      {
        name: 'Réponse',
        value: supportId
          ? `Un membre du support (<@&${supportId}>) prendra ta demande en charge.`
          : 'Un membre de l’équipe prendra ta demande en charge.',
      },
      { name: 'À savoir', value: 'Explique clairement ta demande dès le premier message.' },
    ],
    rows: [
      comp.row(
        comp.button(
          panel ? `ticket:open:${panel.id}` : 'ticket:open',
          panel?.buttonLabel || 'Ouvrir un ticket',
          ButtonStyle.Primary,
        ),
      ),
    ],
    footer: panel?.name ? `Support · ${cut(panel.name, 40)}` : 'Support',
  });
}

// Message d'accueil dans le salon privé du ticket.
function buildTicketWelcome(ticket, config, panel) {
  const greeting = String(config.tickets.greeting || '').trim().slice(0, 600);
  const supportId = supportRoleFor(config, panel);
  const description = [
    `Merci <@${ticket.userId}>. Décris ta demande et joins les éléments utiles.`,
    greeting ? `\n${greeting}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return comp.panel({
    eyebrow: 'Ticket',
    title: `Ticket #${ticket.id}`,
    description,
    fields: [
      { name: 'Ouvert', value: `${timestamp(ticket.createdAt, 'f')} (${timestamp(ticket.createdAt)})` },
      { name: 'Support', value: supportId ? `<@&${supportId}>` : 'Équipe du serveur' },
      { name: 'Panneau', value: panel?.name ? cut(panel.name, 60) : 'Ticket direct' },
    ],
    rows: ticketActionsRows(),
    hint: 'Le support prend le ticket en charge avec le premier bouton.',
    footer: 'Ticket',
  });
}

function buildTicketActions(ticket) {
  return comp.panel({
    eyebrow: 'Ticket',
    title: `Ticket #${ticket.id}`,
    description: 'Gère ce ticket avec les boutons ci-dessous.',
    fields: [
      { name: 'Membre', value: `<@${ticket.userId}>` },
      { name: 'Prise en charge', value: ticket.claimedBy ? `<@${ticket.claimedBy}>` : 'Libre' },
      { name: 'Ouvert', value: timestamp(ticket.createdAt) },
    ],
    rows: ticketActionsRows(),
    footer: 'Ticket',
  });
}

// ---------- Studio des tickets (+ticket pour le staff) ----------

function buildStudioRoot(guild, config) {
  const t = config.tickets;
  const panels = t.panels ?? [];
  const open = Object.entries(t.open ?? {});

  return comp.panel({
    eyebrow: 'Support',
    title: 'Studio des tickets',
    description:
      'Crée des panneaux de tickets, choisis leur salon, leur catégorie et leur rôle de support, puis publie-les en un clic.',
    fields: [
      { name: 'Panneaux', value: `${panels.length}` },
      { name: 'Tickets ouverts', value: `${open.length}` },
      {
        name: 'Catégorie par défaut',
        value: t.categoryId && guild.channels.cache.has(t.categoryId) ? `<#${t.categoryId}>` : 'Non définie',
      },
      {
        name: 'Support par défaut',
        value: t.supportRoleId && guild.roles.cache.has(t.supportRoleId) ? `<@&${t.supportRoleId}>` : 'Non défini',
      },
      {
        name: 'Journal',
        value: t.logChannelId && guild.channels.cache.has(t.logChannelId) ? `<#${t.logChannelId}>` : 'Non défini',
      },
    ],
    rows: [
      comp.row(
        comp.button('ts:new', 'Nouveau panneau', ButtonStyle.Primary),
        comp.button('ts:list', 'Panneaux', ButtonStyle.Secondary),
        comp.button('ts:settings', 'Réglages', ButtonStyle.Secondary),
        comp.button('ts:open', 'Tickets ouverts', ButtonStyle.Secondary),
      ),
    ],
    footer: 'Studio des tickets',
  });
}

function buildPanelList(guild, config) {
  const panels = config.tickets.panels ?? [];

  if (!panels.length) {
    return comp.panel({
      eyebrow: 'Support',
      title: 'Panneaux de tickets',
      description: 'Aucun panneau pour le moment. Crée ton premier panneau pour permettre aux membres d’ouvrir un ticket.',
      rows: [
        comp.row(
          comp.button('ts:new', 'Nouveau panneau', ButtonStyle.Primary),
          comp.button('ts:root', 'Retour', ButtonStyle.Secondary),
        ),
      ],
      footer: 'Studio des tickets',
    });
  }

  const lines = panels
    .map(
      (panel) =>
        `**${cut(panel.title || panel.name, 50)}** ${comp.note(
          panel.channelId && guild.channels.cache.has(panel.channelId)
            ? `· publié dans <#${panel.channelId}>`
            : '· non publié',
        )}`,
    )
    .join('\n');

  return comp.panel({
    eyebrow: 'Support',
    title: 'Panneaux de tickets',
    fields: [{ name: 'Panneaux', value: lines }],
    rows: [
      comp.select(
        'ts:pick',
        'Choisir un panneau à modifier',
        panels.slice(0, 25).map((panel) => ({
          label: cut(panel.title || panel.name, 100),
          value: String(panel.id),
          description:
            panel.channelId && guild.channels.cache.has(panel.channelId) ? 'Publié' : 'Non publié',
        })),
      ),
      comp.row(
        comp.button('ts:new', 'Nouveau panneau', ButtonStyle.Primary),
        comp.button('ts:root', 'Retour', ButtonStyle.Secondary),
      ),
    ],
    hint: 'Sélectionne un panneau dans le menu pour l’éditer.',
    footer: 'Studio des tickets',
  });
}

function buildPanelEditor(guild, config, panel, flash) {
  const t = config.tickets;
  const channel = panel.channelId ? guild.channels.cache.get(panel.channelId) : null;
  const category = panel.categoryId ? guild.channels.cache.get(panel.categoryId) : null;
  const role = panel.supportRoleId ? guild.roles.cache.get(panel.supportRoleId) : null;
  const published =
    channel && panel.messageId
      ? `Publié dans <#${panel.channelId}> · [voir le panneau](https://discord.com/channels/${guild.id}/${panel.channelId}/${panel.messageId})`
      : 'Pas encore publié';

  return comp.panel({
    eyebrow: 'Panneau de ticket',
    title: panel.title || panel.name || 'Panneau',
    description: panel.description || 'Aucune description.',
    fields: [
      { name: 'Nom interne', value: cut(panel.name, 80) },
      { name: 'Bouton', value: cut(panel.buttonLabel || 'Ouvrir un ticket', 80) },
      {
        name: 'Catégorie',
        value: category
          ? `<#${category.id}>`
          : t.categoryId && guild.channels.cache.has(t.categoryId)
            ? `${comp.note('Par défaut')} <#${t.categoryId}>`
            : 'Non définie',
      },
      {
        name: 'Rôle support',
        value: role
          ? `<@&${role.id}>`
          : t.supportRoleId && guild.roles.cache.has(t.supportRoleId)
            ? `${comp.note('Par défaut')} <@&${t.supportRoleId}>`
            : 'Non défini',
      },
      { name: 'Publication', value: published },
    ],
    rows: [
      comp.channelSelect(
        `ts:channel:${panel.id}`,
        'Salon où publier le panneau',
        [ChannelType.GuildText, ChannelType.GuildAnnouncement],
        { defaults: channel ? [channel.id] : [] },
      ),
      comp.channelSelect(
        `ts:category:${panel.id}`,
        'Catégorie des tickets de ce panneau',
        [ChannelType.GuildCategory],
        { defaults: category ? [category.id] : [] },
      ),
      comp.roleSelect(`ts:role:${panel.id}`, 'Rôle du support pour ce panneau', {
        defaults: role ? [role.id] : [],
      }),
      comp.row(
        comp.button(`ts:edit:${panel.id}`, 'Modifier le texte', ButtonStyle.Primary),
        comp.button(`ts:publish:${panel.id}`, 'Publier', ButtonStyle.Secondary),
        comp.button(`ts:reset:${panel.id}`, 'Réinitialiser', ButtonStyle.Secondary),
        comp.button(`ts:delete:${panel.id}`, 'Supprimer', ButtonStyle.Danger),
        comp.button('ts:root', 'Retour', ButtonStyle.Secondary),
      ),
    ],
    hint: flash || 'Choisis un salon pour publier le panneau. Chaque réglage s’enregistre automatiquement.',
    footer: 'Studio des tickets',
  });
}

function buildSettings(guild, config, flash) {
  const t = config.tickets;
  const categoryId = t.categoryId && guild.channels.cache.has(t.categoryId) ? t.categoryId : null;
  const roleId = t.supportRoleId && guild.roles.cache.has(t.supportRoleId) ? t.supportRoleId : null;
  const logId = t.logChannelId && guild.channels.cache.has(t.logChannelId) ? t.logChannelId : null;

  return comp.panel({
    eyebrow: 'Support',
    title: 'Réglages des tickets',
    description: 'Ces valeurs s’appliquent aux panneaux qui n’ont pas leur propre catégorie ou rôle de support.',
    fields: [
      {
        name: 'Catégorie par défaut',
        value: t.categoryId && guild.channels.cache.has(t.categoryId) ? `<#${t.categoryId}>` : 'Non définie',
      },
      {
        name: 'Rôle du support',
        value: t.supportRoleId && guild.roles.cache.has(t.supportRoleId) ? `<@&${t.supportRoleId}>` : 'Non défini',
      },
      {
        name: 'Journal des transcriptions',
        value: t.logChannelId && guild.channels.cache.has(t.logChannelId) ? `<#${t.logChannelId}>` : 'Non défini',
      },
      { name: 'Tickets max par membre', value: `${t.maxOpen || 1}` },
      {
        name: 'Délai entre deux tickets',
        value: t.cooldownMinutes ? formatDuration(t.cooldownMinutes * 60000) : 'Aucun',
      },
      { name: 'Message d’accueil', value: t.greeting ? cut(t.greeting, 120) : 'Par défaut' },
      { name: 'Transcription en message privé', value: t.dmTranscript ? 'Activée' : 'Désactivée' },
    ],
    rows: [
      comp.channelSelect('ts:set:category', 'Catégorie par défaut des tickets', [ChannelType.GuildCategory], {
        defaults: categoryId ? [categoryId] : [],
      }),
      comp.roleSelect('ts:set:role', 'Rôle du support par défaut', {
        defaults: roleId ? [roleId] : [],
      }),
      comp.channelSelect('ts:set:log', 'Salon du journal des transcriptions', [ChannelType.GuildText], {
        defaults: logId ? [logId] : [],
      }),
      comp.row(
        comp.button('ts:setting:greeting', 'Message d’accueil', ButtonStyle.Secondary),
        comp.button('ts:setting:max', 'Tickets max', ButtonStyle.Secondary),
        comp.button('ts:setting:cooldown', 'Délai', ButtonStyle.Secondary),
        comp.button('ts:setting:dm', t.dmTranscript ? 'MP : activé' : 'MP : désactivé', ButtonStyle.Secondary),
        comp.button('ts:root', 'Retour', ButtonStyle.Secondary),
      ),
    ],
    hint: flash || 'Chaque réglage s’enregistre automatiquement.',
    footer: 'Studio des tickets',
  });
}

function buildOpenList(guild, config) {
  const entries = Object.entries(config.tickets.open ?? {});

  if (!entries.length) {
    return comp.panel({
      eyebrow: 'Support',
      title: 'Tickets ouverts',
      description: 'Aucun ticket n’est ouvert pour le moment.',
      rows: [comp.row(comp.button('ts:root', 'Retour', ButtonStyle.Secondary))],
      footer: 'Studio des tickets',
    });
  }

  const shown = entries.slice(0, 20);
  const extra = entries.length - shown.length;
  const lines = shown
    .map(([channelId, ticket]) => {
      const claimed = ticket.claimedBy ? `<@${ticket.claimedBy}>` : 'Libre';
      return `**#${ticket.id}** · <#${channelId}>\n<@${ticket.userId}> · ${claimed} · ${timestamp(ticket.createdAt)}`;
    })
    .join('\n');

  const claimedCount = entries.filter(([, ticket]) => ticket.claimedBy).length;

  return comp.panel({
    eyebrow: 'Support',
    title: 'Tickets ouverts',
    fields: [
      { name: 'Ouverts', value: `${entries.length}` },
      { name: 'Pris en charge', value: `${claimedCount}` },
      { name: 'Libres', value: `${entries.length - claimedCount}` },
      { name: 'Liste', value: extra > 0 ? `${lines}\n\nEt ${extra} autre(s) ticket(s).` : lines },
    ],
    rows: [comp.row(comp.button('ts:root', 'Retour', ButtonStyle.Secondary))],
    footer: 'Studio des tickets',
  });
}

async function publishPanel(guild, config, panel) {
  if (!panel.channelId) return { ok: false, message: 'Choisis d’abord un salon de publication.' };

  const channel =
    guild.channels.cache.get(panel.channelId) ??
    (await guild.channels.fetch(panel.channelId).catch(() => null));

  if (!channel?.isSendable?.()) {
    panel.channelId = null;
    panel.messageId = null;
    db.save();
    return { ok: false, message: 'Le salon choisi est introuvable ou je ne peux pas y écrire.' };
  }

  const container = buildPublicPanel(config, panel);

  if (panel.messageId) {
    const existing = await channel.messages.fetch(panel.messageId).catch(() => null);
    if (existing) {
      try {
        await existing.edit({ components: [container] });
        return { ok: true, message: `Panneau publié dans <#${channel.id}>.` };
      } catch (error) {
        return { ok: false, message: `Discord a refusé la mise à jour : ${String(error.message).slice(0, 200)}` };
      }
    }
  }

  try {
    const sent = await channel.send(comp.payload(container));
    panel.messageId = sent.id;
    db.save();
    return { ok: true, message: `Panneau publié dans <#${channel.id}>.` };
  } catch (error) {
    return { ok: false, message: `Discord a refusé l’envoi : ${String(error.message).slice(0, 200)}` };
  }
}

async function deletePublishedPanel(guild, panel) {
  if (!panel.channelId || !panel.messageId) return;
  const channel = guild.channels.cache.get(panel.channelId) ?? (await guild.channels.fetch(panel.channelId).catch(() => null));
  if (!channel) return;
  const message = await channel.messages.fetch(panel.messageId).catch(() => null);
  if (message) await message.delete().catch(() => null);
}

// ---------- Cycle de vie d'un ticket ----------

async function createTicket(guild, user, config, panel = null) {
  const t = config.tickets;

  if (Array.isArray(t.blacklist) && t.blacklist.includes(user.id)) {
    const error = new Error('Tu es bloqué pour les tickets.');
    error.code = 'TICKET_BLACKLIST';
    throw error;
  }

  const maxOpen = Math.max(0, Number(t.maxOpen) || 0);
  if (maxOpen > 0) {
    const count = Object.values(t.open ?? {}).filter((ticket) => ticket.userId === user.id).length;
    if (count >= maxOpen) {
      const error = new Error(`Tu as déjà ${count} ticket(s) ouvert(s) sur ${maxOpen} autorisé(s).`);
      error.code = 'TICKET_MAX_OPEN';
      throw error;
    }
  }

  const cooldownMinutes = Math.max(0, Number(t.cooldownMinutes) || 0);
  if (cooldownMinutes > 0) {
    const last = (t.history ?? []).find((entry) => entry.userId === user.id);
    if (last?.closedAt) {
      const elapsed = Date.now() - Number(last.closedAt);
      const wait = cooldownMinutes * 60_000;
      if (elapsed < wait) {
        const minutes = Math.ceil((wait - elapsed) / 60_000);
        const error = new Error(`Tu dois attendre encore ${minutes} minute(s) avant de rouvrir un ticket.`);
        error.code = 'TICKET_COOLDOWN';
        throw error;
      }
    }
  }

  const categoryId = categoryFor(config, panel);
  const category = categoryId ? guild.channels.cache.get(categoryId) : null;
  if (!category) {
    const error = new Error('Aucune catégorie de tickets configurée. Le staff doit ouvrir `+ticket` puis « Réglages ».');
    error.code = 'TICKET_NO_CATEGORY';
    throw error;
  }

  const supportRoleId = supportRoleFor(config, panel);
  const me = guild.members.me ?? (await guild.members.fetchMe().catch(() => null));

  const overwrites = [
    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
    {
      id: user.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.AttachFiles,
      ],
    },
  ];

  if (me) {
    overwrites.push({
      id: me.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.AttachFiles,
        PermissionFlagsBits.ManageChannels,
      ],
    });
  }

  if (supportRoleId && guild.roles.cache.has(supportRoleId)) {
    overwrites.push({
      id: supportRoleId,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.AttachFiles,
      ],
    });
  }

  t.counter = (Number(t.counter) || 0) + 1;
  const number = t.counter;

  const channel = await guild.channels.create({
    name: `ticket-${sanitize(user.username)}-${number}`,
    type: ChannelType.GuildText,
    parent: category.id,
    topic: `Ticket #${number} · ${user.tag}${panel ? ` · ${panel.name}` : ''}`,
    permissionOverwrites: overwrites,
    reason: `Ticket ouvert par ${user.tag}`,
  });

  const ticket = {
    id: number,
    panelId: panel?.id ?? null,
    userId: user.id,
    userTag: user.tag,
    claimedBy: null,
    createdAt: Date.now(),
  };

  t.open[channel.id] = ticket;
  db.save();

  await channel
    .send(comp.payload(buildTicketWelcome(ticket, config, panel), { mentions: { users: [user.id] } }))
    .catch(() => null);

  await logs
    .emit(
      guild,
      config,
      'tickets',
      {
        title: 'Ticket ouvert',
        description: `Un ticket vient d’être ouvert par <@${user.id}>.`,
        fields: [
          { name: 'Ticket', value: `#${ticket.id}` },
          { name: 'Salon', value: `<#${channel.id}>` },
          { name: 'Panneau', value: panel?.name ? cut(panel.name, 60) : 'Ticket direct' },
        ],
      },
      { channelId: config.tickets.logChannelId },
    )
    .catch(() => null);

  return { channel, ticket };
}

async function sendTranscript(channel, config, { title = 'Transcription du ticket' } = {}) {
  const transcript = await buildTranscript(channel);
  const ticketLogId =
    config.tickets.logChannelId && channel.guild.channels.cache.has(config.tickets.logChannelId)
      ? config.tickets.logChannelId
      : null;
  const targetId = ticketLogId || logs.currentChannelId(channel.guild, config, 'tickets');

  if (targetId) {
    const target =
      channel.guild.channels.cache.get(targetId) ??
      (await channel.guild.channels.fetch(targetId).catch(() => null));

    if (target?.isSendable?.()) {
      await target
        .send({
          ...comp.payload(
            comp.panel({
              eyebrow: 'Ticket',
              title,
              description: `Salon : **#${transcript.channelName}**\nMessages : **${transcript.count}**`,
              files: [comp.file(`attachment://${transcript.fileName}`)],
              footer: 'Transcriptions',
            }),
          ),
          files: [{ attachment: Buffer.from(transcript.html), name: transcript.fileName }],
        })
        .catch(() => null);
    }
  }

  return transcript;
}

async function closeTicket({ channel, ticket, config, closedBy, reason }) {
  const transcript = await sendTranscript(channel, config, { title: 'Ticket fermé' }).catch(() => null);

  if (config.tickets.dmTranscript) {
    const user = await channel.client?.users?.fetch?.(ticket.userId).catch(() => null);
    if (user) {
      const container = comp.panel({
        eyebrow: 'Support',
        title: `Ticket #${ticket.id} fermé`,
        description: [
          'Ton ticket a été fermé. Merci d’avoir contacté le support.',
          reason ? `**Raison** · ${cut(reason, 200)}` : '',
        ]
          .filter(Boolean)
          .join('\n\n'),
        files: transcript ? [comp.file(`attachment://${transcript.fileName}`)] : [],
        footer: 'Tickets',
      });
      await user
        .send({
          ...comp.payload(container),
          ...(transcript
            ? { files: [{ attachment: Buffer.from(transcript.html), name: transcript.fileName }] }
            : {}),
        })
        .catch(() => null);
    }
  }

  const t = config.tickets;
  if (!Array.isArray(t.history)) t.history = [];
  t.history.unshift({
    id: ticket.id,
    userId: ticket.userId,
    userTag: ticket.userTag,
    claimedBy: ticket.claimedBy ?? null,
    closedBy: closedBy?.id ?? null,
    closedByTag: closedBy?.tag ?? null,
    closedAt: Date.now(),
    reason: reason || 'Aucune raison fournie',
  });
  if (t.history.length > 200) t.history.length = 200;

  delete t.open[channel.id];
  db.save();

  await logs
    .emit(
      channel.guild,
      config,
      'tickets',
      {
        title: 'Ticket fermé',
        description: `Le ticket **#${ticket.id}** a été fermé.`,
        fields: [
          { name: 'Membre', value: `<@${ticket.userId}>` },
          { name: 'Fermé par', value: closedBy ? `<@${closedBy.id}>` : 'Automatique' },
          { name: 'Raison', value: reason || 'Aucune raison fournie' },
        ],
      },
      { channelId: config.tickets.logChannelId },
    )
    .catch(() => null);

  closing.add(channel.id);
  await channel.delete(`Ticket fermé par ${closedBy?.tag ?? 'système'}${reason ? ` · ${reason}` : ''}`).catch(() => null);
  const timer = setTimeout(() => closing.delete(channel.id), 15000);
  timer.unref?.();

  return transcript;
}

module.exports = {
  closing,
  sanitize,
  getTicket,
  panelById,
  supportRoleFor,
  categoryFor,
  hasSupportRole,
  buildPublicPanel,
  buildTicketWelcome,
  buildTicketActions,
  buildStudioRoot,
  buildPanelList,
  buildPanelEditor,
  buildSettings,
  buildOpenList,
  publishPanel,
  deletePublishedPanel,
  createTicket,
  sendTranscript,
  closeTicket,
};
