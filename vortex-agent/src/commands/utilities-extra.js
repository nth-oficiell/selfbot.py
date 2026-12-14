'use strict';

const comp = require('../core/components');
const { COLORS } = require('../core/constants');
const { formatDuration, formatTimestamp } = require('../core/duration');
const { resolveRole, chunk, cut } = require('../core/helpers');

const MAX_MASS = 200;
const CONFIRM_TTL = 60_000;
const ROLEMENU_TIME = 5 * 60_000;

// Confirmations en attente pour massadd et massremove.
const confirmations = new Map();

function confirmationKey(ctx, action) {
  return `${ctx.guild.id}:${ctx.author.id}:${action}`;
}

function rememberConfirmation(ctx, action, payload) {
  confirmations.set(confirmationKey(ctx, action), { ...payload, at: Date.now() });
}

function readConfirmation(ctx, action) {
  const key = confirmationKey(ctx, action);
  const entry = confirmations.get(key);
  if (!entry) return null;
  confirmations.delete(key);
  if (Date.now() - entry.at > CONFIRM_TTL) return null;
  return entry;
}

function findRole(ctx, args) {
  const resolved = resolveRole(ctx.message, args);
  if (resolved.role) return resolved;

  const text = (args[0] ?? '').replace(/^@/, '').trim().toLowerCase();
  if (!text) return resolved;

  const role = ctx.guild.roles.cache.find((entry) => entry.name.toLowerCase() === text) ?? null;
  return { role, consumed: role ? 1 : 0, rest: role ? args.slice(1) : args };
}

async function humanMembers(ctx) {
  let members = ctx.guild.members.cache;
  if (members.size < ctx.guild.memberCount) {
    const fetched = await ctx.guild.members.fetch().catch(() => null);
    if (fetched) members = fetched;
  }
  return [...members.values()].filter((member) => !member.user.bot);
}

function usableRole(ctx, role) {
  if (!role) return 'Mentionne un rôle valide.';
  if (role.id === ctx.guild.id) return 'Le rôle @everyone ne peut pas être distribué.';
  if (role.managed) return 'Ce rôle est géré par une intégration.';
  const highest = ctx.guild.members.me?.roles?.highest;
  if (highest && role.position >= highest.position) return 'Mon rôle est trop bas pour distribuer ce rôle.';
  return null;
}

async function applyRole(ctx, role, mode, targets) {
  const list = targets.slice(0, MAX_MASS);
  let done = 0;
  const failed = [];

  for (const batch of chunk(list, 5)) {
    await Promise.all(
      batch.map(async (member) => {
        try {
          if (mode === 'add') await member.roles.add(role, `Distribution par ${ctx.author.tag}`);
          else await member.roles.remove(role, `Retrait par ${ctx.author.tag}`);
          done += 1;
        } catch {
          failed.push(member.id);
        }
      }),
    );
  }

  return { done, failed, total: list.length };
}

const EIGHT_BALL = [
  'Oui.',
  'Non.',
  'Probablement.',
  'Sans aucun doute.',
  'C’est mal parti.',
  'Les signes disent oui.',
  'Je ne parierais pas là-dessus.',
  'Demande plus tard.',
  'Compte là-dessus.',
  'Pas maintenant.',
  'Impossible à dire.',
  'Tout porte à croire que oui.',
  'Non, et tu le sais.',
  'Les astres ne répondent pas.',
  'Oui, mais reste prudent.',
  'Rien ne le garantit.',
];

const utilitiesExtra = [
  {
    name: '8ball',
    category: 'utilities',
    description: 'Poser une question à la boule magique',
    usage: '+8ball <question>',
    async execute(ctx) {
      const question = ctx.rawArgs.trim();
      if (!question) {
        return ctx.fail('Question vide', `Écris une question après la commande.\n\`${ctx.command.usage}\``);
      }

      const answer = EIGHT_BALL[Math.floor(Math.random() * EIGHT_BALL.length)];

      return ctx.reply(
        comp.panel({
          eyebrow: 'Boule magique',
          title: cut(question, 200),
          body: `**${answer}**`,
          footer: `${EIGHT_BALL.length} réponses possibles · aucune valeur prédictive`,
          color: COLORS.primary,
        }),
      );
    },
  },
  {
    name: 'hug',
    category: 'utilities',
    description: 'Faire un câlin à un membre',
    usage: '+hug <membre>',
    async execute(ctx) {
      const member = ctx.message.mentions.members?.first?.() ?? null;
      if (!member) return ctx.fail('Membre introuvable', `Mentionne un membre.\n\`${ctx.command.usage}\``);

      return ctx.reply(
        comp.panel({
          eyebrow: 'Câlin',
          title: 'Un câlin bien mérité',
          body: `<@${ctx.author.id}> serre <@${member.id}> dans ses bras.`,
          footer: 'Pour les jours difficiles',
          color: COLORS.primary,
        }),
      );
    },
  },
  {
    name: 'kiss',
    category: 'utilities',
    description: 'Envoyer un bisou à un membre',
    usage: '+kiss <membre>',
    async execute(ctx) {
      const member = ctx.message.mentions.members?.first?.() ?? null;
      if (!member) return ctx.fail('Membre introuvable', `Mentionne un membre.\n\`${ctx.command.usage}\``);

      return ctx.reply(
        comp.panel({
          eyebrow: 'Bisou',
          title: 'Un bisou surprise',
          body: `<@${ctx.author.id}> embrasse <@${member.id}> sur la joue.`,
          footer: 'Avec le consentement, de préférence',
          color: COLORS.primary,
        }),
      );
    },
  },
  {
    name: 'cry',
    category: 'utilities',
    description: 'Pleurer un peu, seul ou à plusieurs',
    usage: '+cry [membre]',
    async execute(ctx) {
      const member = ctx.message.mentions.members?.first?.() ?? null;
      const body = member
        ? `<@${ctx.author.id}> pleure sur l’épaule de <@${member.id}>.`
        : `<@${ctx.author.id}> pleure un peu. Ça arrive à tout le monde.`;

      return ctx.reply(
        comp.panel({
          eyebrow: 'Émotion',
          title: member ? 'Pleurs partagés' : 'Petit moment difficile',
          body,
          footer: 'Aucune larme réelle n’a été versée',
          color: COLORS.muted,
        }),
      );
    },
  },
  {
    name: 'smile',
    category: 'utilities',
    description: 'Adresser un sourire à un membre',
    usage: '+smile <membre>',
    async execute(ctx) {
      const member = ctx.message.mentions.members?.first?.() ?? null;
      if (!member) return ctx.fail('Membre introuvable', `Mentionne un membre.\n\`${ctx.command.usage}\``);

      return ctx.reply(
        comp.panel({
          eyebrow: 'Sourire',
          title: 'Un sourire suffit',
          body: `<@${ctx.author.id}> adresse un sourire à <@${member.id}>.`,
          footer: 'Ça ne coûte rien',
          color: COLORS.primary,
        }),
      );
    },
  },
  {
    name: 'ratio',
    category: 'utilities',
    description: 'Calculer un ratio et un pourcentage',
    usage: '+ratio <partie>/<total>',
    async execute(ctx) {
      if (!ctx.args.length) {
        return ctx.info('Calcul de ratio', `Écris deux nombres séparés par une barre oblique.\n\`${ctx.command.usage}\``, [
          { name: 'Exemple', value: '`+ratio 12/20` donne 0,60 · 60 %' },
          { name: 'Décimales', value: 'La virgule est acceptée : `+ratio 2,5/5`' },
        ]);
      }

      const raw = ctx.args[0].replace(',', '.');
      const match = raw.match(/^(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/);
      if (!match) {
        return ctx.fail('Format invalide', `Attendu : \`+ratio <partie>/<total>\`\nExemple : \`+ratio 12/20\``);
      }

      const part = Number(match[1]);
      const total = Number(match[2]);
      if (!Number.isFinite(part) || !Number.isFinite(total) || total === 0) {
        return ctx.fail('Calcul impossible', 'Le total doit être différent de zéro.');
      }

      const ratio = part / total;
      const percent = ratio * 100;

      return ctx.reply(
        comp.panel({
          eyebrow: 'Calcul',
          title: 'Ratio',
          subtitle: `${part} sur ${total}`,
          fields: [
            { name: 'Ratio', value: ratio.toFixed(2).replace('.', ',') },
            { name: 'Pourcentage', value: `${percent.toFixed(2).replace('.', ',')} %` },
            { name: 'Reste', value: `${Math.max(0, total - part).toFixed(2).replace('.', ',')}` },
          ],
          footer: 'Calcul local, sans service externe',
          color: COLORS.primary,
        }),
      );
    },
  },
  {
    name: 'randomuser',
    category: 'utilities',
    description: 'Tirer un membre humain au hasard',
    usage: '+randomuser',
    async execute(ctx) {
      const humans = (await humanMembers(ctx)).filter((member) => !member.user.bot);
      if (!humans.length) return ctx.fail('Aucun membre', 'Je ne vois aucun membre humain sur ce serveur.');

      const member = humans[Math.floor(Math.random() * humans.length)];

      return ctx.reply(
        comp.panel({
          eyebrow: 'Tirage',
          title: member.user.tag,
          subtitle: `<@${member.id}>`,
          fields: [
            { name: 'Compte créé', value: formatTimestamp(member.user.createdTimestamp, 'D') },
            { name: 'Arrivée', value: member.joinedTimestamp ? formatTimestamp(member.joinedTimestamp, 'D') : 'Inconnue' },
            { name: 'Membres tirés', value: `1 sur ${humans.length} humains` },
          ],
          footer: 'Tirage aléatoire local',
          color: COLORS.primary,
        }),
      );
    },
  },
  {
    name: 'soutien',
    category: 'utilities',
    description: 'Afficher les aides et contacts du bot',
    usage: '+soutien',
    async execute(ctx) {
      return ctx.reply(
        comp.panel({
          eyebrow: 'Soutien',
          title: 'Besoin d’aide ?',
          body: 'Le bot fonctionne uniquement avec le préfixe `+`. Aucune commande slash n’est installée.',
          fields: [
            { name: 'Toutes les commandes', value: '`+help all`' },
            { name: 'Fiche d’une commande', value: '`+help <commande>`' },
            { name: 'Support serveur', value: '`+ticket` ouvre un ticket privé avec le staff' },
            { name: 'Problème technique', value: '`+securitytest` vérifie les permissions du bot' },
          ],
          footer: 'Réponses courtes, support humain dans les tickets',
          color: COLORS.primary,
        }),
      );
    },
  },
  {
    name: 'ghostping',
    category: 'utilities',
    description: 'Mentionner un membre puis supprimer le message',
    usage: '+ghostping <membre>',
    userPerms: ['ManageMessages'],
    botPerms: ['ManageMessages'],
    async execute(ctx) {
      const member = ctx.message.mentions.members?.first?.() ?? null;
      if (!member) return ctx.fail('Membre introuvable', `Mentionne un membre.\n\`${ctx.command.usage}\``);

      const sent = await ctx.channel
        .send({
          content: `<@${member.id}>`,
          allowedMentions: { users: [member.id] },
        })
        .catch(() => null);

      if (!sent) return ctx.fail('Envoi impossible', 'Je ne peux pas écrire dans ce salon.');

      const timer = setTimeout(() => {
        sent.delete().catch(() => null);
      }, 3000);
      timer.unref?.();

      return ctx.ok('Ghost ping programmé', `Le message sera supprimé dans 3 secondes.`, [
        { name: 'Membre', value: `<@${member.id}>` },
        { name: 'Salon', value: `<#${ctx.channel.id}>` },
        { name: 'Suppression', value: 'Automatique après 3 secondes' },
      ]);
    },
  },
  {
    name: 'massadd',
    category: 'utilities',
    description: 'Ajouter un rôle à tous les membres humains',
    usage: '+massadd <@role> [confirmer]',
    userPerms: ['ManageRoles'],
    botPerms: ['ManageRoles'],
    async execute(ctx) {
      const { role, consumed } = findRole(ctx, ctx.args);
      const confirm = (ctx.args[consumed] ?? '').toLowerCase() === 'confirmer';

      if (!role) {
        return ctx.fail('Rôle introuvable', `Mentionne un rôle.\n\`${ctx.command.usage}\``);
      }

      const problem = usableRole(ctx, role);
      if (problem) return ctx.fail('Rôle inutilisable', problem);

      if (confirm) {
        const pending = readConfirmation(ctx, 'massadd');
        if (!pending || pending.roleId !== role.id) {
          return ctx.fail('Confirmation expirée', `Relance \`+massadd ${role.name}\` puis \`confirmer\` dans la minute.`);
        }

        const humans = await humanMembers(ctx);
        const targets = humans.filter((member) => !member.roles.cache.has(role.id));
        const result = await applyRole(ctx, role, 'add', targets);

        return ctx.ok('Rôle distribué', `${result.done} membre(s) ont reçu <@&${role.id}>.`, [
          { name: 'Rôle', value: `<@&${role.id}>` },
          { name: 'Ajouts', value: `${result.done}` },
          { name: 'Échecs', value: `${result.failed.length}` },
          { name: 'Limite', value: `${MAX_MASS} membres par commande` },
        ]);
      }

      const humans = await humanMembers(ctx);
      const targets = humans.filter((member) => !member.roles.cache.has(role.id));
      if (!targets.length) return ctx.info('Rien à faire', `Tous les membres humains ont déjà <@&${role.id}>.`);

      rememberConfirmation(ctx, 'massadd', { roleId: role.id });

      return ctx.warn('Confirmation requise', `Le rôle sera ajouté à ${Math.min(targets.length, MAX_MASS)} membre(s).\nRelance avec \`confirmer\` dans la minute.`, [
        { name: 'Rôle', value: `<@&${role.id}>` },
        { name: 'Candidats', value: `${targets.length}` },
        { name: 'Limite', value: `${MAX_MASS} membres par commande` },
        { name: 'Commande', value: `\`+massadd ${role.name} confirmer\`` },
      ]);
    },
  },
  {
    name: 'massremove',
    category: 'utilities',
    description: 'Retirer un rôle à tous les membres qui l’ont',
    usage: '+massremove <@role> [confirmer]',
    userPerms: ['ManageRoles'],
    botPerms: ['ManageRoles'],
    async execute(ctx) {
      const { role, consumed } = findRole(ctx, ctx.args);
      const confirm = (ctx.args[consumed] ?? '').toLowerCase() === 'confirmer';

      if (!role) {
        return ctx.fail('Rôle introuvable', `Mentionne un rôle.\n\`${ctx.command.usage}\``);
      }

      const problem = usableRole(ctx, role);
      if (problem) return ctx.fail('Rôle inutilisable', problem);

      if (confirm) {
        const pending = readConfirmation(ctx, 'massremove');
        if (!pending || pending.roleId !== role.id) {
          return ctx.fail('Confirmation expirée', `Relance \`+massremove ${role.name}\` puis \`confirmer\` dans la minute.`);
        }

        const humans = await humanMembers(ctx);
        const targets = humans.filter((member) => member.roles.cache.has(role.id));
        const result = await applyRole(ctx, role, 'remove', targets);

        return ctx.ok('Rôle retiré', `${result.done} membre(s) n’ont plus <@&${role.id}>.`, [
          { name: 'Rôle', value: `<@&${role.id}>` },
          { name: 'Retraits', value: `${result.done}` },
          { name: 'Échecs', value: `${result.failed.length}` },
          { name: 'Limite', value: `${MAX_MASS} membres par commande` },
        ]);
      }

      const humans = await humanMembers(ctx);
      const targets = humans.filter((member) => member.roles.cache.has(role.id));
      if (!targets.length) return ctx.info('Rien à faire', `Aucun membre humain n’a <@&${role.id}>.`);

      rememberConfirmation(ctx, 'massremove', { roleId: role.id });

      return ctx.warn('Confirmation requise', `Le rôle sera retiré à ${Math.min(targets.length, MAX_MASS)} membre(s).\nRelance avec \`confirmer\` dans la minute.`, [
        { name: 'Rôle', value: `<@&${role.id}>` },
        { name: 'Candidats', value: `${targets.length}` },
        { name: 'Limite', value: `${MAX_MASS} membres par commande` },
        { name: 'Commande', value: `\`+massremove ${role.name} confirmer\`` },
      ]);
    },
  },
  {
    name: 'emoji',
    category: 'utilities',
    description: 'Ajouter un emoji au serveur ou lister les emojis',
    usage: '+emoji add <emoji|url> [nom] | +emoji list',
    userPerms: ['ManageGuildExpressions'],
    async execute(ctx) {
      const sub = (ctx.args[0] ?? '').toLowerCase();

      if (sub === 'list') {
        const emojis = [...ctx.guild.emojis.cache.values()];
        if (!emojis.length) return ctx.info('Aucun emoji', 'Ce serveur n’a aucun emoji personnalisé.');

        const body = emojis
          .slice(0, 20)
          .map((emoji) => `${emoji} \`${emoji.name}\` · \`${emoji.id}\``)
          .join('\n');

        return ctx.reply(
          comp.panel({
            eyebrow: 'Emojis',
            title: 'Emojis du serveur',
            body,
            fields: [
              { name: 'Total', value: `${emojis.length}` },
              { name: 'Affichés', value: `${Math.min(emojis.length, 20)}` },
            ],
            footer: 'Utilise `+emoji add` pour en ajouter un',
            color: COLORS.primary,
          }),
        );
      }

      if (sub !== 'add' || ctx.args.length < 2) {
        return ctx.info('Emojis', `Ajoute un emoji depuis un emoji existant ou une image.\n\`${ctx.command.usage}\``, [
          { name: 'Depuis un emoji', value: '`+emoji add <:nom:123456789012345678>`' },
          { name: 'Depuis une image', value: '`+emoji add https://exemple.fr/image.png nom`' },
          { name: 'Lister', value: '`+emoji list`' },
          { name: 'Limite', value: 'Le nom fait 2 à 32 caractères : lettres, chiffres et tirets bas' },
        ]);
      }

      const source = ctx.args[1];
      let attachment = null;
      let derivedName = ctx.args[2] ?? null;

      const custom = source.match(/^<(a?):([a-zA-Z0-9_]+):(\d{17,20})>$/);
      if (custom) {
        const animated = custom[1] === 'a';
        attachment = `https://cdn.discordapp.com/emojis/${custom[3]}.${animated ? 'gif' : 'png'}`;
        derivedName = derivedName ?? custom[2];
      } else if (/^https?:\/\/\S+$/i.test(source)) {
        attachment = source;
        derivedName = derivedName ?? source.split('/').pop()?.split('?')[0]?.replace(/\.[a-z0-9]+$/i, '') ?? null;
      }

      if (!attachment) {
        return ctx.fail('Source invalide', 'Utilise un emoji personnalisé ou un lien d’image direct.\n`+emoji add <:nom:id>` · `+emoji add https://exemple.fr/image.png nom`');
      }

      const name = String(derivedName ?? '')
        .toLowerCase()
        .replace(/[^a-z0-9_]/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 32);

      if (name.length < 2) {
        return ctx.fail('Nom invalide', 'Donne un nom de 2 à 32 caractères avec des lettres, des chiffres ou des tirets bas.');
      }

      try {
        const emoji = await ctx.guild.emojis.create({
          attachment,
          name,
          reason: `Ajout par ${ctx.author.tag}`,
        });

        return ctx.ok('Emoji ajouté', `${emoji} est disponible sur le serveur.`, [
          { name: 'Nom', value: `\`${emoji.name}\`` },
          { name: 'Identifiant', value: `\`${emoji.id}\`` },
          { name: 'Anime', value: emoji.animated ? 'Oui' : 'Non' },
          { name: 'Emojis du serveur', value: `${ctx.guild.emojis.cache.size}` },
        ]);
      } catch (error) {
        return ctx.fail('Ajout impossible', `Discord a refusé l’emoji.\n\`\`\`${String(error.message ?? error).slice(0, 300)}\`\`\``);
      }
    },
  },
  {
    name: 'rolemenu',
    category: 'utilities',
    description: 'Publier un menu de rôle par réaction',
    usage: '+rolemenu <@role> [titre]',
    userPerms: ['ManageRoles'],
    botPerms: ['ManageRoles', 'AddReactions'],
    async execute(ctx) {
      const { role, consumed, rest } = resolveRole(ctx.message, ctx.args);

      if (!role) {
        return ctx.info('Menu de rôle', 'Publie un panneau avec une réaction ✅. Les membres ajoutent ou retirent le rôle en cliquant.', [
          { name: 'Utilisation', value: `\`${ctx.command.usage}\`` },
          { name: 'Durée', value: '5 minutes après la publication' },
          { name: 'Exemple', value: '`+rolemenu @Annonces Annonces du serveur`' },
        ]);
      }

      const problem = usableRole(ctx, role);
      if (problem) return ctx.fail('Rôle inutilisable', problem);

      const title = cut(rest.join(' ') || `Rôle ${role.name}`, 200);

      const message = await ctx.channel
        .send(
          comp.payload(
            comp.panel({
              eyebrow: 'Menu de rôle',
              title,
              body: 'Réagis avec ✅ pour recevoir le rôle. Réagis encore pour le retirer.',
              fields: [
                { name: 'Rôle', value: `<@&${role.id}>` },
                { name: 'Durée', value: '5 minutes à partir de maintenant' },
              ],
              footer: 'Un clic ajoute ou retire le rôle',
              color: COLORS.primary,
            }),
          ),
        )
        .catch(() => null);

      if (!message) return ctx.fail('Publication impossible', 'Je ne peux pas écrire dans ce salon.');

      const reacted = await message.react('✅').catch(() => null);
      if (!reacted) {
        return ctx.fail('Réaction impossible', 'Je n’ai pas la permission d’ajouter des réactions.');
      }

      const busy = new Set();
      const collector = message.createReactionCollector({
        filter: (reaction, user) => !user.bot && reaction.emoji.name === '✅',
        time: ROLEMENU_TIME,
      });

      collector.on('collect', async (reaction, user) => {
        if (busy.has(user.id)) return;
        busy.add(user.id);

        try {
          const member = await ctx.guild.members.fetch(user.id);
          if (member.roles.cache.has(role.id)) {
            await member.roles.remove(role, 'Menu de rôle');
          } else {
            await member.roles.add(role, 'Menu de rôle');
          }
        } catch {
          // Membre parti ou permissions insuffisantes : on ignore.
        } finally {
          setTimeout(() => busy.delete(user.id), 2000).unref?.();
        }
      });

      collector.on('end', () => {
        message.reactions.cache.get('✅')?.users.remove(ctx.client.user.id).catch(() => null);
      });

      return ctx.ok('Menu publié', `Le panneau est actif pendant 5 minutes.`, [
        { name: 'Salon', value: `<#${ctx.channel.id}>` },
        { name: 'Rôle', value: `<@&${role.id}>` },
        { name: 'Message', value: `[Accéder au message](https://discord.com/channels/${ctx.guild.id}/${ctx.channel.id}/${message.id})` },
        { name: 'Fin', value: formatTimestamp(Date.now() + ROLEMENU_TIME, 'R') },
      ]);
    },
  },
  {
    name: 'mybot',
    category: 'utilities',
    description: 'Afficher les informations du bot et son invitation',
    usage: '+mybot',
    async execute(ctx) {
      const application = ctx.client.application;
      let owner = application?.owner ?? null;
      if (owner?.members) owner = owner.members.first() ?? owner;

      const invite = await ctx.client
        .generateInvite({ scopes: ['bot', 'applications.commands'] })
        .catch(() => null);

      return ctx.reply(
        comp.panel({
          eyebrow: 'Mon bot',
          title: comp.BRAND,
          subtitle: `discord.js ${require('discord.js').version}`,
          fields: [
            { name: 'Propriétaire', value: owner?.tag ? `${owner.tag} (\`${owner.id}\`)` : 'Inconnu' },
            { name: 'Serveurs', value: `${ctx.client.guilds.cache.size}` },
            { name: 'Commandes', value: `${ctx.client.commands.size}` },
            { name: 'En ligne depuis', value: formatDuration(ctx.client.uptime) },
            { name: 'Invitation', value: invite ? `[Ajouter le bot](${invite})` : 'Lien indisponible, vérifie l’application' },
          ],
          footer: 'Invitation sans permission : le serveur garde le contrôle',
          color: COLORS.primary,
        }),
      );
    },
  },
  {
    name: 'defautrole',
    category: 'utilities',
    description: 'Voir le rôle automatique configuré à l’arrivée',
    usage: '+defautrole',
    async execute(ctx) {
      const autorole = ctx.cfg.autorole;
      const roles = (autorole.roles ?? []).map((id) => `<@&${id}>`).join(' · ') || 'Aucun rôle';

      return ctx.reply(
        comp.panel({
          eyebrow: 'Rôles',
          title: 'Rôle automatique',
          body: 'Le rôle par défaut est ajouté quand un membre arrive sur le serveur.',
          fields: [
            { name: 'État', value: autorole.enabled ? 'Activé' : 'Coupé' },
            { name: 'Rôles', value: roles },
            { name: 'Configurer', value: '`+autorole on|off` · `+autorole add @role` · `+autorole remove @role`' },
          ],
          footer: 'Remplace l’ancienne commande defautrole de Snoway',
          color: COLORS.primary,
        }),
      );
    },
  },
];

module.exports = utilitiesExtra;
