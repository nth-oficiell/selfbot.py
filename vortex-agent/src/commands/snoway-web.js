'use strict';

// Commandes Snoway V3 encore absentes : jeux en ligne, IA, évaluation
// propriétaire et outils de réinitialisation.
const util = require('node:util');
const comp = require('../core/components');
const db = require('../core/database');
const { COLORS } = require('../core/constants');
const { isOwner } = require('../core/owners');
const { cut, resolveTarget, stripId } = require('../core/helpers');

const OSU_KEY_URL = 'https://osu.ppy.sh/home/account/edit#new-oauth-application';
const OPENAI_KEY_URL = 'https://platform.openai.com/api-keys';
const MAX_EMOJIS = 50;

function timeout(ms = 8000) {
  return AbortSignal.timeout(ms);
}

// ---------------------------------------------------------------------------
// ZIP sans dépendance : format « store », CRC32 calculé à la main.
// ---------------------------------------------------------------------------
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index += 1) {
    let value = index;
    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    table[index] = value >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function u16(value) {
  const buffer = Buffer.alloc(2);
  buffer.writeUInt16LE(value >>> 0);
  return buffer;
}

function u32(value) {
  const buffer = Buffer.alloc(4);
  buffer.writeUInt32LE(value >>> 0);
  return buffer;
}

function buildZip(files) {
  const now = new Date();
  const dosTime = ((now.getHours() & 0x1f) << 11) | ((now.getMinutes() & 0x3f) << 5) | (Math.floor(now.getSeconds() / 2) & 0x1f);
  const dosDate = (((now.getFullYear() - 1980) & 0x7f) << 9) | (((now.getMonth() + 1) & 0x0f) << 5) | (now.getDate() & 0x1f);

  const locals = [];
  const centrals = [];
  let offset = 0;

  for (const file of files) {
    const name = Buffer.from(file.name, 'utf8');
    const data = file.data;
    const crc = crc32(data);

    const local = Buffer.concat([
      u32(0x04034b50), u16(20), u16(0x0800), u16(0), u16(dosTime), u16(dosDate),
      u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0), name, data,
    ]);

    const central = Buffer.concat([
      u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0), u16(dosTime), u16(dosDate),
      u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0), u16(0),
      u16(0), u16(0), u32(0), u32(offset), name,
    ]);

    locals.push(local);
    centrals.push(central);
    offset += local.length;
  }

  const centralBuffer = Buffer.concat(centrals);
  const end = Buffer.concat([
    u32(0x06054b50), u16(0), u16(0), u16(files.length), u16(files.length),
    u32(centralBuffer.length), u32(offset), u16(0),
  ]);

  return Buffer.concat([...locals, centralBuffer, end]);
}

function safeName(input, fallback) {
  const cleaned = String(input ?? '')
    .replace(/[^\w.-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || fallback;
}

function ownerOnly(ctx) {
  if (isOwner(ctx.member)) return false;
  ctx.fail('Réservé au propriétaire', 'Seul le propriétaire du bot peut utiliser cette commande.');
  return true;
}

module.exports = [
  {
    name: 'fivem',
    category: 'utilities',
    description: 'Voir l’état d’un serveur FiveM',
    usage: '+fivem <code ou lien cfx.re/join/…>',
    async execute(ctx) {
      const raw = (ctx.args[0] ?? '').trim();
      if (!raw) return ctx.fail('Code manquant', 'Donne un code de serveur : `+fivem abcd12`.');

      const code = (raw.match(/join\/([a-z0-9]+)/i)?.[1] ?? raw).toLowerCase();
      if (!/^[a-z0-9]{2,10}$/.test(code)) {
        return ctx.fail('Code invalide', 'Le code doit contenir 2 à 10 lettres ou chiffres.');
      }

      let data;
      try {
        const response = await fetch(`https://servers-frontend.fivem.net/api/servers/single/${code}`, {
          signal: timeout(),
          headers: { 'User-Agent': 'VORTEX-AGENT' },
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const body = await response.json();
        data = body?.Data ?? null;
      } catch (error) {
        return ctx.fail('Serveur introuvable', `Aucune réponse pour \`${code}\`.\n\`\`\`${String(error.message).slice(0, 200)}\`\`\``);
      }

      if (!data) return ctx.fail('Serveur introuvable', `Aucun serveur FiveM ne répond pour \`${code}\`.`);

      const players = `${data.clients ?? 0}/${data.sv_maxclients ?? '?'}`;
      const fields = [
        { name: 'Joueurs', value: players },
        { name: 'Mode', value: cut(data.gametype, 80) },
        { name: 'Carte', value: cut(data.mapname, 80) },
      ];

      if (data.EndPoint) fields.push({ name: 'Adresse', value: `\`${cut(data.EndPoint, 60)}\`` });
      if (data.vars?.sv_projectName) fields.push({ name: 'Projet', value: cut(data.vars.sv_projectName, 100) });

      return ctx.reply(
        comp.panel({
          eyebrow: 'FiveM',
          title: cut(data.hostname, 90) || `Serveur ${code}`,
          fields,
          footer: `Code ${code}`,
          color: COLORS.primary,
        }),
      );
    },
  },
  {
    name: 'osu',
    category: 'utilities',
    description: 'Statistiques osu! d’un joueur',
    usage: '+osu <pseudo>',
    async execute(ctx) {
      const player = ctx.args.join(' ').trim();
      if (!player) return ctx.fail('Pseudo manquant', 'Exemple : `+osu Cookiezi`.');

      const key = process.env.OSU_API_KEY;
      if (!key) {
        return ctx.info(
          'Clé osu! manquante',
          'La commande a besoin d’une clé API osu!.',
          [
            { name: 'Créer la clé', value: `[Portail osu!](${OSU_KEY_URL})` },
            { name: 'Ensuite', value: 'Ajoute le secret `OSU_API_KEY` dans GitHub, puis relance le bot.' },
          ],
        );
      }

      let user;
      try {
        const response = await fetch(
          `https://osu.ppy.sh/api/get_user?k=${encodeURIComponent(key)}&u=${encodeURIComponent(player)}&m=0`,
          { signal: timeout() },
        );
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const body = await response.json();
        user = Array.isArray(body) ? body[0] : null;
      } catch (error) {
        return ctx.fail('Recherche impossible', `osu! a refusé la demande.\n\`\`\`${String(error.message).slice(0, 200)}\`\`\``);
      }

      if (!user) return ctx.fail('Joueur introuvable', `Aucun compte osu! pour \`${cut(player, 60)}\`.`);

      return ctx.reply(
        comp.panel({
          eyebrow: 'osu!',
          title: user.username ?? player,
          subtitle: user.country ? `Pays ${user.country}` : null,
          fields: [
            { name: 'Rang', value: user.pp_rank ? `#${user.pp_rank}` : 'Non classé' },
            { name: 'PP', value: `${Math.round(Number(user.pp_raw) || 0)}` },
            { name: 'Précision', value: `${(Number(user.accuracy) || 0).toFixed(2)} %` },
            { name: 'Niveau', value: `${Number(user.level) || 0}` },
            { name: 'Parties', value: `${user.playcount ?? 0}` },
          ],
          footer: 'Source : API osu! · mode standard',
          color: COLORS.primary,
        }),
      );
    },
  },
  {
    name: 'chatgpt',
    category: 'utilities',
    description: 'Poser une question à une IA OpenAI',
    usage: '+chatgpt <question>',
    async execute(ctx) {
      const question = ctx.args.join(' ').trim();
      if (!question) return ctx.fail('Question manquante', 'Exemple : `+chatgpt explique les intents Discord`.');

      const key = process.env.OPENAI_API_KEY;
      if (!key) {
        return ctx.info(
          'Clé OpenAI manquante',
          'La commande a besoin d’une clé API OpenAI.',
          [
            { name: 'Créer la clé', value: `[Portail OpenAI](${OPENAI_KEY_URL})` },
            { name: 'Ensuite', value: 'Ajoute le secret `OPENAI_API_KEY` dans GitHub, puis relance le bot.' },
          ],
        );
      }

      let answer;
      try {
        const response = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          signal: timeout(30000),
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${key}`,
          },
          body: JSON.stringify({
            model: 'gpt-4o-mini',
            max_tokens: 400,
            messages: [
              { role: 'system', content: 'Tu réponds en français, de façon courte et claire.' },
              { role: 'user', content: question.slice(0, 2000) },
            ],
          }),
        });

        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const body = await response.json();
        answer = body?.choices?.[0]?.message?.content ?? null;
      } catch (error) {
        return ctx.fail('Réponse impossible', `OpenAI a refusé la demande.\n\`\`\`${String(error.message).slice(0, 200)}\`\`\``);
      }

      if (!answer) return ctx.fail('Réponse vide', 'L’IA n’a rien renvoyé.');

      return ctx.reply(
        comp.panel({
          eyebrow: 'IA',
          title: cut(question, 80),
          body: cut(answer, 1500),
          footer: 'Réponse automatique · vérifie les informations',
          color: COLORS.primary,
        }),
      );
    },
  },
  {
    name: 'eval',
    category: 'administration',
    description: 'Exécuter du code JavaScript (propriétaire)',
    usage: '+eval <code>',
    silent: true,
    async execute(ctx) {
      if (ownerOnly(ctx)) return null;

      const code = ctx.rawArgs || ctx.args.join(' ');
      if (!code) return ctx.fail('Code manquant', 'Exemple : `+eval ctx.client.commands.size`.');
      if (code.length > 3000) return ctx.fail('Code trop long', 'Limite : 3000 caractères.');

      let output;
      let failed = false;
      try {
        const run = new Function('ctx', `return (async () => { ${code} })()`);
        output = await run(ctx);
        if (typeof output !== 'string') output = util.inspect(output, { depth: 2, breakLength: 120 });
      } catch (error) {
        failed = true;
        output = `${error.name}: ${error.message}`;
      }

      const text = String(output ?? 'undefined').slice(0, 1800);
      return ctx.reply(
        comp.panel({
          eyebrow: failed ? 'Erreur' : 'Résultat',
          title: 'Évaluation',
          body: `\`\`\`js\n${text}\n\`\`\``,
          footer: `${text.length} caractère(s)`,
          color: failed ? COLORS.error : COLORS.success,
        }),
      );
    },
  },
  {
    name: 'zipemoji',
    category: 'utilities',
    description: 'Télécharger les emojis du serveur en ZIP',
    usage: '+zipemoji',
    async execute(ctx) {
      const emojis = [...ctx.guild.emojis.cache.values()].slice(0, MAX_EMOJIS);
      if (!emojis.length) return ctx.fail('Aucun emoji', 'Ce serveur n’a pas d’emoji à exporter.');

      const files = [];
      let failed = 0;

      for (const [index, emoji] of emojis.entries()) {
        const url = emoji.imageURL({ extension: 'png', size: 44 });
        if (!url) {
          failed += 1;
          continue;
        }

        try {
          const response = await fetch(url, { signal: timeout() });
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          const data = Buffer.from(await response.arrayBuffer());
          files.push({
            name: `${safeName(emoji.name, `emoji-${index}`)}-${index}.png`,
            data,
          });
        } catch {
          failed += 1;
        }
      }

      if (!files.length) return ctx.fail('Téléchargement impossible', 'Aucune image n’a pu être récupérée.');

      const zip = buildZip(files);
      const panel = comp.panel({
        eyebrow: 'Emojis',
        title: 'Archive prête',
        fields: [
          { name: 'Emojis', value: `${files.length}` },
          { name: 'Échecs', value: `${failed}` },
          { name: 'Archive', value: `emojis.zip · ${Math.round(zip.length / 1024)} Ko` },
        ],
        footer: files.length < emojis.length ? `Limite : ${MAX_EMOJIS} emojis` : 'Tous les emojis du serveur',
        color: COLORS.success,
      });

      return ctx.message.reply({
        ...comp.payload(panel),
        files: [{ attachment: zip, name: 'emojis.zip' }],
      });
    },
  },
  {
    name: 'panel',
    category: 'security',
    description: 'Ouvrir le panneau anti-raid, comme +antiraid',
    usage: '+panel',
    userPerms: ['ManageGuild'],
    async execute(ctx) {
      const target = ctx.client.commands.get('antiraid');
      if (!target) return ctx.fail('Commande absente', 'La commande `antiraid` n’est pas chargée.');
      return target.execute({ ...ctx, command: target });
    },
  },
  {
    name: 'resetbot',
    category: 'administration',
    description: 'Réinitialiser la configuration du serveur (propriétaire)',
    usage: '+resetbot confirmer',
    silent: true,
    async execute(ctx) {
      if (ownerOnly(ctx)) return null;

      if ((ctx.args[0] ?? '').toLowerCase() !== 'confirmer') {
        return ctx.warn('Confirmation requise', 'Toute la configuration de ce serveur revient aux valeurs par défaut : préfixe, journaux, tickets, sécurité, automatisations.', [
          { name: 'Valider', value: '`+resetbot confirmer`' },
          { name: 'Conservé', value: 'Membres, salons et rôles du serveur ne changent pas.' },
        ]);
      }

      const defaults = db.defaultGuildConfig();
      for (const key of Object.keys(defaults)) ctx.cfg[key] = defaults[key];
      db.save();

      return ctx.ok('Configuration réinitialisée', 'Le serveur repart de la configuration par défaut.', [
        { name: 'Préfixe', value: `\`${ctx.cfg.prefix}\`` },
      ]);
    },
  },
  {
    name: 'unowner',
    category: 'administration',
    description: 'Retirer les droits spéciaux d’un membre (propriétaire)',
    usage: '+unowner <membre>',
    silent: true,
    async execute(ctx) {
      if (ownerOnly(ctx)) return null;

      const target = resolveTarget(ctx.message, ctx.args);
      const id = target.id ?? (ctx.args[0] ? stripId(ctx.args[0]) : null);
      if (!id) return ctx.fail('Membre manquant', 'Mentionne un membre : `+unowner @membre`.');

      const grants = ctx.cfg.permissionGrants ?? {};
      let removed = 0;

      for (const [name, grant] of Object.entries(grants)) {
        for (const field of ['roles', 'users']) {
          if (!Array.isArray(grant?.[field])) continue;
          const before = grant[field].length;
          grant[field] = grant[field].filter((value) => value !== id);
          removed += before - grant[field].length;
        }
        if (!grant.roles?.length && !grant.users?.length) delete grants[name];
      }

      if (!removed) {
        return ctx.info('Aucun droit spécial', `<@${id}> n’a aucun droit accordé par \`+setperm\`.`);
      }

      db.save();
      return ctx.ok('Droits retirés', `${removed} autorisation(s) retirée(s) à <@${id}>.`, [
        { name: 'Commande', value: 'Vérifie avec `+perms`' },
      ]);
    },
  },
];
