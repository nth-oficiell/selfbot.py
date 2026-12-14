'use strict';

// Captcha par boutons : pas d'image à générer, tout passe par des composants.
const { randomInt } = require('node:crypto');
const comp = require('./components');
const db = require('./database');
const { COLORS } = require('./constants');

const MAX_AGE = 5 * 60 * 1000;
const pending = new Map();

function settings(config) {
  if (!config.captcha || typeof config.captcha !== 'object') {
    config.captcha = { enabled: false, channelId: null, roleId: null, unverifiedRoleId: null };
  }
  return config.captcha;
}

function roleText(roleId) {
  return roleId ? `<@&${roleId}>` : 'Non défini';
}

function statusPanel(config) {
  const cfg = settings(config);

  return comp.panel({
    eyebrow: 'Sécurité',
    title: 'Captcha des nouveaux membres',
    subtitle: cfg.enabled ? 'Actif' : 'Inactif',
    body: 'Chaque nouvel arrivant clique sur le bon nombre. Le rôle vérifié est ajouté seulement après le bon clic.',
    fields: [
      { name: 'Salon', value: cfg.channelId ? `<#${cfg.channelId}>` : 'Non défini' },
      { name: 'Rôle vérifié', value: roleText(cfg.roleId) },
      { name: 'Rôle non vérifié', value: roleText(cfg.unverifiedRoleId) },
    ],
    rows: [
      comp.select('captcha:enable', 'Activer ou désactiver', [
        { label: 'Activer', value: 'on' },
        { label: 'Désactiver', value: 'off' },
      ]),
      comp.channelSelect('captcha:channel', 'Salon du captcha'),
      comp.roleSelect('captcha:verified', 'Rôle vérifié'),
      comp.roleSelect('captcha:unverified', 'Rôle non vérifié'),
    ],
    footer: 'Boutons valables 5 minutes',
    color: COLORS.security,
    humor: false,
  });
}

function cleanup() {
  const now = Date.now();
  for (const [key, challenge] of pending) {
    if (now - challenge.at > MAX_AGE) pending.delete(key);
  }
}

function drawCode() {
  const code = randomInt(1000, 9999);
  const options = [code];
  let guard = 0;

  while (options.length < 4 && guard < 50) {
    guard += 1;
    const value = randomInt(1000, 9999);
    if (!options.includes(value)) options.push(value);
  }

  options.sort((a, b) => a - b);
  return { code, options, answer: options.indexOf(code) };
}

async function start(member, config) {
  const cfg = settings(config);
  if (!cfg.enabled || !cfg.channelId) return false;

  const channel =
    member.guild.channels.cache.get(cfg.channelId) ??
    (await member.guild.channels.fetch(cfg.channelId).catch(() => null));

  if (!channel?.isSendable?.()) return false;

  if (cfg.unverifiedRoleId) {
    await member.roles.add(cfg.unverifiedRoleId, 'Captcha en attente').catch(() => null);
  }

  cleanup();

  const { code, options, answer } = drawCode();
  pending.set(`${member.guild.id}:${member.id}`, { code, answer, at: Date.now() });

  await channel
    .send(
      comp.payload(
        comp.panel({
          eyebrow: 'Vérification',
          title: 'Prouve que tu es humain',
          body: `Clique sur le nombre **${code}** pour entrer.`,
          rows: [
            comp.row(options.map((value, index) => comp.button(`captcha:answer:${index}`, String(value), 2))),
          ],
          footer: 'Boutons valables 5 minutes',
          color: COLORS.security,
          humor: false,
        }),
      ),
    )
    .catch(() => null);

  return true;
}

function refuse(interaction, title, body) {
  return interaction.reply(comp.payload(comp.failure(title, body), { ephemeral: true }));
}

async function handleInteraction(interaction) {
  const [scope, action, extra] = interaction.customId.split(':');
  if (scope !== 'captcha') return null;

  const config = db.getGuild(interaction.guildId);
  const cfg = settings(config);

  if (interaction.isButton()) {
    if (action !== 'answer') return null;

    const challenge = pending.get(`${interaction.guildId}:${interaction.user.id}`);
    if (!challenge) {
      return refuse(interaction, 'Captcha expiré', 'Relance `+captcha` ou demande au staff de renvoyer un captcha.');
    }

    if (Date.now() - challenge.at > MAX_AGE) {
      pending.delete(`${interaction.guildId}:${interaction.user.id}`);
      return refuse(interaction, 'Captcha expiré', 'Le délai de 5 minutes est passé. Demande au staff de renvoyer un captcha.');
    }

    const index = Number(extra);
    if (index !== challenge.answer) {
      return refuse(interaction, 'Mauvais nombre', 'Regarde le nombre affiché et clique sur le même nombre.');
    }

    pending.delete(`${interaction.guildId}:${interaction.user.id}`);

    if (cfg.roleId) await interaction.member.roles.add(cfg.roleId, 'Captcha réussi').catch(() => null);
    if (cfg.unverifiedRoleId) await interaction.member.roles.remove(cfg.unverifiedRoleId, 'Captcha réussi').catch(() => null);

    return interaction.reply(
      comp.payload(
        comp.success('Vérification réussie', 'Tu as accès au serveur.', [
          { name: 'Rôle', value: roleText(cfg.roleId) },
        ]),
        { ephemeral: true },
      ),
    );
  }

  // Réglages : réservés aux gestionnaires.
  const allowed = interaction.member?.permissions?.has('ManageGuild');
  if (!allowed) return refuse(interaction, 'Permission refusée', 'Il faut la permission **Gérer le serveur**.');

  if (action === 'enable') cfg.enabled = interaction.values[0] === 'on';
  else if (action === 'channel') cfg.channelId = interaction.values[0];
  else if (action === 'verified') cfg.roleId = interaction.values[0];
  else if (action === 'unverified') cfg.unverifiedRoleId = interaction.values[0];
  else return null;

  db.save();

  return interaction.update({ components: [statusPanel(config)] });
}

module.exports = {
  settings,
  statusPanel,
  start,
  handleInteraction,
  pending,
};
