/**
 * VORTEX AGENT sur Freebuff Sites.
 *
 * Le Worker sert la page du site et expose POST /interactions pour les
 * commandes slash Discord (HTTP interactions, vérification Ed25519).
 * Aucune connexion gateway : pas de préfixe, pas d'événements de messages.
 */

const API = 'https://discord.com/api/v10';
const APP_ID = '1578731346598035516';
const PUBLIC_KEY = '8ad4b71c3722476af899c540a0ea865d323ee09ce06fc30a03c55ad590e9c4ca';

const V2 = 1 << 15;
const EPHEMERAL = 1 << 6;

const COLORS = {
  base: 0x5b21b6,
  primary: 0x8b5cf6,
  success: 0xa78bfa,
  error: 0x6d28d9,
  warning: 0xc4b5fd,
};

const PERMS = {
  kick: 1n << 1n,
  ban: 1n << 2n,
  manageChannels: 1n << 4n,
  manageMessages: 1n << 13n,
  moderateMembers: 1n << 40n,
};

const SEND_MESSAGES = 2048;

/* ---------- Vérification de la signature Discord ---------- */

function hexToBytes(hex) {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

let keyPromise = null;

function verificationKey() {
  if (!keyPromise) {
    keyPromise = crypto.subtle.importKey('raw', hexToBytes(PUBLIC_KEY), { name: 'Ed25519' }, false, ['verify']);
  }
  return keyPromise;
}

async function verifyRequest(request, raw) {
  const signature = request.headers.get('x-signature-ed25519');
  const timestamp = request.headers.get('x-signature-timestamp');
  if (!signature || !timestamp) return false;

  const key = await verificationKey();
  const message = new TextEncoder().encode(timestamp + raw);
  try {
    return await crypto.subtle.verify('Ed25519', key, hexToBytes(signature), message);
  } catch {
    return false;
  }
}

/* ---------- REST Discord ---------- */

async function discord(env, method, path, body, reason) {
  const headers = {
    Authorization: `Bot ${env.DISCORD_TOKEN}`,
    'User-Agent': 'DiscordBot (https://vortex-agent-0gcuw7.freebuff.site, 1.0)',
  };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (reason) headers['X-Audit-Log-Reason'] = encodeURIComponent(reason.slice(0, 400));

  const response = await fetch(API + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const error = new Error(data && data.message ? data.message : `Discord a répondu ${response.status}`);
    error.status = response.status;
    error.code = data && data.code;
    throw error;
  }

  return data;
}

/* ---------- Panneaux Components V2 ---------- */

const FLAGS = { success: COLORS.success, error: COLORS.error, warning: COLORS.warning, info: COLORS.primary };

function panel(kind, title, body, fields = []) {
  const children = [{ type: 10, content: `## ${title}` }];
  if (body) children.push({ type: 10, content: body });
  if (fields.length) {
    children.push({ type: 14, divider: true, spacing: 1 });
    for (const field of fields) {
      children.push({ type: 10, content: `**${field.name}**\n${field.value}` });
    }
  }
  return {
    flags: V2 | EPHEMERAL,
    components: [{ type: 17, accent_color: FLAGS[kind] || COLORS.primary, components: children }],
  };
}

const ok = (title, body, fields) => panel('success', title, body, fields);
const fail = (title, body, fields) => panel('error', title, body, fields);
const warn = (title, body, fields) => panel('warning', title, body, fields);
const info = (title, body, fields) => panel('info', title, body, fields);

/* ---------- Contexte d'interaction ---------- */

function context(env, interaction) {
  const options = {};
  for (const option of interaction.data.options || []) options[option.name] = option.value;

  const resolved = interaction.data.resolved || {};
  const member = interaction.member || {};

  return {
    env,
    interaction,
    guildId: interaction.guild_id,
    channelId: interaction.channel_id,
    userId: member.user ? member.user.id : interaction.user ? interaction.user.id : null,
    permissions: BigInt(member.permissions || '0'),
    opt: (name) => options[name],
    user: (name) => {
      const id = options[name];
      if (!id) return null;
      return (resolved.users && resolved.users[id]) || { id };
    },
    channel: (name) => options[name] || interaction.channel_id,
    fields: (name) => (resolved.channels && resolved.channels[options[name]]) || null,
  };
}

/* ---------- Commandes ---------- */

const COMMANDS = [
  {
    name: 'ping',
    description: 'État du bot et latence de l’API Discord',
    run: async (ctx, reply) => {
      const started = Date.now();
      const me = await discord(ctx.env, 'GET', '/users/@me');
      await reply(ok('Pong', `API Discord : **${Date.now() - started} ms**`, [
        { name: 'Bot', value: `${me.username}` },
        { name: 'Hébergement', value: 'Freebuff Sites · Worker' },
        { name: 'Transport', value: 'Interactions HTTP (sans gateway)' },
      ]));
    },
  },
  {
    name: 'help',
    description: 'Liste les commandes disponibles',
    run: async (ctx, reply) => {
      const lines = COMMANDS.map((command) => `\`/${command.name}\` — ${command.description}`).join('\n');
      await reply(info('Commandes slash', lines, [
        { name: 'Compatibilité', value: 'Version hébergée sur Freebuff Sites : les commandes slash fonctionnent, le préfixe `+` et la surveillance des messages demandent un hébergement gateway.' },
        { name: 'Préfixe historique', value: 'Les 46 commandes du bot d’origine restent dans le dépôt.' },
      ]));
    },
  },
  {
    name: 'ban',
    description: 'Bannir un membre',
    perms: PERMS.ban,
    options: [
      { name: 'membre', description: 'Membre à bannir', type: 6, required: true },
      { name: 'raison', description: 'Raison du bannissement', type: 3, required: false },
      { name: 'messages', description: 'Jours de messages à supprimer (0 à 7)', type: 4, required: false, min_value: 0, max_value: 7 },
    ],
    run: async (ctx, reply) => {
      const user = ctx.user('membre');
      if (!user) return reply(fail('Membre introuvable', 'Choisis un membre dans la liste.'));
      if (user.id === ctx.userId) return reply(fail('Action impossible', 'Tu ne peux pas te bannir toi-même.'));
      const reason = ctx.opt('raison') || 'Aucune raison fournie';
      const days = Math.min(Math.max(ctx.opt('messages') || 0, 0), 7);

      await discord(ctx.env, 'PUT', `/guilds/${ctx.guildId}/bans/${user.id}`, { delete_message_seconds: days * 86400 }, reason);
      await reply(ok('Membre banni', `<@${user.id}> a été banni.`, [
        { name: 'Raison', value: reason },
        { name: 'Messages supprimés', value: days ? `${days} jour(s)` : 'Aucun' },
      ]));
    },
  },
  {
    name: 'kick',
    description: 'Expulser un membre',
    perms: PERMS.kick,
    options: [
      { name: 'membre', description: 'Membre à expulser', type: 6, required: true },
      { name: 'raison', description: 'Raison de l’expulsion', type: 3, required: false },
    ],
    run: async (ctx, reply) => {
      const user = ctx.user('membre');
      if (!user) return reply(fail('Membre introuvable', 'Choisis un membre dans la liste.'));
      const reason = ctx.opt('raison') || 'Aucune raison fournie';
      await discord(ctx.env, 'DELETE', `/guilds/${ctx.guildId}/members/${user.id}`, undefined, reason);
      await reply(ok('Membre expulsé', `<@${user.id}> a été expulsé.`, [{ name: 'Raison', value: reason }]));
    },
  },
  {
    name: 'timeout',
    description: 'Mettre un membre en sourdine (timeout)',
    perms: PERMS.moderateMembers,
    options: [
      { name: 'membre', description: 'Membre à sanctionner', type: 6, required: true },
      { name: 'minutes', description: 'Durée en minutes (1 à 40320)', type: 4, required: true, min_value: 1, max_value: 40320 },
      { name: 'raison', description: 'Raison du timeout', type: 3, required: false },
    ],
    run: async (ctx, reply) => {
      const user = ctx.user('membre');
      const minutes = Math.min(Math.max(ctx.opt('minutes') || 10, 1), 40320);
      const until = new Date(Date.now() + minutes * 60000).toISOString();
      const reason = ctx.opt('raison') || 'Aucune raison fournie';
      await discord(ctx.env, 'PATCH', `/guilds/${ctx.guildId}/members/${user.id}`, { communication_disabled_until: until }, reason);
      await reply(ok('Timeout appliqué', `<@${user.id}> ne peut plus écrire pendant **${minutes} min**.`, [{ name: 'Raison', value: reason }]));
    },
  },
  {
    name: 'untimeout',
    description: 'Retirer le timeout d’un membre',
    perms: PERMS.moderateMembers,
    options: [
      { name: 'membre', description: 'Membre à libérer', type: 6, required: true },
      { name: 'raison', description: 'Raison', type: 3, required: false },
    ],
    run: async (ctx, reply) => {
      const user = ctx.user('membre');
      await discord(ctx.env, 'PATCH', `/guilds/${ctx.guildId}/members/${user.id}`, { communication_disabled_until: null }, ctx.opt('raison') || 'Timeout retiré');
      await reply(ok('Timeout retiré', `<@${user.id}> peut de nouveau écrire.`));
    },
  },
  {
    name: 'clear',
    description: 'Supprimer des messages récents',
    perms: PERMS.manageMessages,
    options: [
      { name: 'nombre', description: 'Nombre de messages (1 à 100)', type: 4, required: true, min_value: 1, max_value: 100 },
      { name: 'membre', description: 'Ne supprimer que les messages de ce membre', type: 6, required: false },
    ],
    run: async (ctx, reply) => {
      const amount = Math.min(Math.max(ctx.opt('nombre') || 10, 1), 100);
      const author = ctx.user('membre');
      const messages = await discord(ctx.env, 'GET', `/channels/${ctx.channelId}/messages?limit=100`);
      const fresh = (messages || []).filter((message) => Date.now() - new Date(message.timestamp).getTime() < 14 * 86400000);
      const matching = (author ? fresh.filter((message) => message.author.id === author.id) : fresh).slice(0, amount);

      if (!matching.length) return reply(warn('Rien à supprimer', 'Aucun message récent ne correspond.'));

      const ids = matching.map((message) => message.id);
      if (ids.length === 1) {
        await discord(ctx.env, 'DELETE', `/channels/${ctx.channelId}/messages/${ids[0]}`);
      } else {
        await discord(ctx.env, 'POST', `/channels/${ctx.channelId}/messages/bulk-delete`, { messages: ids });
      }

      await reply(ok('Messages supprimés', `**${ids.length}** message(s) supprimé(s)${author ? ` de <@${author.id}>` : ''}.`));
    },
  },
  {
    name: 'lock',
    description: 'Verrouiller un salon',
    perms: PERMS.manageChannels,
    options: [
      { name: 'salon', description: 'Salon à verrouiller (salon courant par défaut)', type: 7, required: false },
    ],
    run: async (ctx, reply) => {
      const channel = ctx.channel('salon');
      await discord(ctx.env, 'PATCH', `/channels/${channel}/permissions/${ctx.guildId}`, { type: 0, allow: '0', deny: String(SEND_MESSAGES) });
      await reply(ok('Salon verrouillé', `<#${channel}> est fermé à l’écriture pour **@everyone**.`));
    },
  },
  {
    name: 'unlock',
    description: 'Déverrouiller un salon',
    perms: PERMS.manageChannels,
    options: [
      { name: 'salon', description: 'Salon à déverrouiller (salon courant par défaut)', type: 7, required: false },
    ],
    run: async (ctx, reply) => {
      const channel = ctx.channel('salon');
      await discord(ctx.env, 'PATCH', `/channels/${channel}/permissions/${ctx.guildId}`, { type: 0, allow: '0', deny: '0' });
      await reply(ok('Salon déverrouillé', `<#${channel}> est de nouveau ouvert à **@everyone**.`));
    },
  },
  {
    name: 'slowmode',
    description: 'Régler le mode lent d’un salon',
    perms: PERMS.manageChannels,
    options: [
      { name: 'secondes', description: 'Délai entre deux messages (0 à 21600)', type: 4, required: true, min_value: 0, max_value: 21600 },
      { name: 'salon', description: 'Salon concerné (salon courant par défaut)', type: 7, required: false },
    ],
    run: async (ctx, reply) => {
      const channel = ctx.channel('salon');
      const seconds = Math.min(Math.max(ctx.opt('secondes') || 0, 0), 21600);
      await discord(ctx.env, 'PATCH', `/channels/${channel}`, { rate_limit_per_user: seconds });
      await reply(ok('Mode lent réglé', seconds ? `<#${channel}> : **${seconds} s** entre deux messages.` : `<#${channel}> : mode lent désactivé.`));
    },
  },
];

const BY_NAME = new Map(COMMANDS.map((command) => [command.name, command]));

function registrationPayload() {
  return COMMANDS.map((command) => {
    const data = {
      name: command.name,
      description: command.description,
      type: 1,
      dm_permission: false,
      options: command.options || [],
    };
    if (command.perms) data.default_member_permissions = command.perms.toString();
    return data;
  });
}

/* ---------- Routage des interactions ---------- */

function payloadText(payload) {
  const children = (payload.components && payload.components[0] && payload.components[0].components) || [];
  return children
    .map((child) => (child.type === 10 ? child.content.replace(/^##\s*/, '') : ''))
    .filter(Boolean)
    .join('\n\n')
    .slice(0, 1800);
}

async function respond(env, token, payload) {
  const url = `${API}/webhooks/${APP_ID}/${token}/messages/@original`;
  const headers = {
    Authorization: `Bot ${env.DISCORD_TOKEN}`,
    'Content-Type': 'application/json',
  };

  // Le flag V2 doit être posé sur l'édition, pas sur l'acquittement différé.
  const response = await fetch(url, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ components: payload.components, flags: V2 }),
  });

  if (response.ok) return;

  const detail = await response.text();
  console.error('[VORTEX] réponse V2 impossible', response.status, detail.slice(0, 300));

  // Repli sans composants, pour ne jamais laisser l'utilisateur sans réponse.
  const fallback = await fetch(url, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ content: payloadText(payload) || 'Action terminée.' }),
  });
  if (!fallback.ok) {
    console.error('[VORTEX] repli impossible', fallback.status, (await fallback.text()).slice(0, 300));
  }
}

async function handleInteraction(env, interaction, waitUntil) {
  if (interaction.type === 1) return new Response(JSON.stringify({ type: 1 }), { headers: { 'content-type': 'application/json' } });

  if (interaction.type === 2 && interaction.data && interaction.data.type === 1) {
    const name = interaction.data.name;
    const token = interaction.token;

    waitUntil((async () => {
      try {
        const command = BY_NAME.get(name);
        if (!command) return respond(env, token, fail('Commande inconnue', `\`/${name}\` n’existe plus.`));

        const ctx = context(env, interaction);
        if (command.perms && (ctx.permissions & command.perms) !== command.perms) {
          return respond(env, token, fail('Permission manquante', 'Tu n’as pas les permissions nécessaires pour cette commande.'));
        }

        await command.run(ctx, (payload) => respond(env, token, payload));
      } catch (error) {
        console.error('[VORTEX] commande en échec', name, error.status, error.message);
        const detail = error.status === 403
          ? 'Le bot n’a pas la permission d’effectuer cette action sur ce serveur.'
          : error.message;
        await respond(env, token, fail('Action impossible', detail));
      }
    })());

    return new Response(JSON.stringify({ type: 5, data: { flags: EPHEMERAL } }), {
      headers: { 'content-type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({ error: 'unsupported interaction' }), {
    status: 400,
    headers: { 'content-type': 'application/json' },
  });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === '/interactions') {
      if (request.method !== 'POST') return new Response('Method Not Allowed', { status: 405 });
      const raw = await request.text();
      if (!(await verifyRequest(request, raw))) return new Response('Invalid request signature', { status: 401 });

      let interaction;
      try {
        interaction = JSON.parse(raw);
      } catch {
        return new Response('Bad Request', { status: 400 });
      }

      return handleInteraction(env, interaction, (promise) => ctx.waitUntil(promise));
    }

    if (url.pathname === '/commands') {
      return new Response(JSON.stringify(registrationPayload(), null, 2), {
        headers: { 'content-type': 'application/json' },
      });
    }

    return env.ASSETS.fetch(request);
  },
};
