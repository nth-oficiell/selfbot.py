'use strict';

// Outils pratiques : calculs, conversions, réseau, web et informations.
const crypto = require('node:crypto');
const comp = require('../core/components');
const music = require('../core/music');
const { COLORS } = require('../core/constants');
const { cut, resolveRole } = require('../core/helpers');

function panel({ eyebrow, title, body, fields, footer, color = COLORS.primary }) {
  return comp.panel({ eyebrow, title, body, fields, footer, color, humor: false });
}

async function fetchWithTimeout(url, options = {}, ms = 9000) {
  return fetch(url, {
    ...options,
    signal: AbortSignal.timeout(ms),
    headers: {
      'User-Agent': 'VORTEX-AGENT (+https://github.com/nth-oficiell/selfbot.py)',
      ...(options.headers ?? {}),
    },
  });
}

async function fetchJson(url, ms = 9000) {
  const response = await fetchWithTimeout(url, { headers: { Accept: 'application/json' } }, ms);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

async function sendImage(ctx, { eyebrow, title, body, url, footer, fields = [] }) {
  const build = (withFile) =>
    comp.panel({
      eyebrow,
      title,
      body: withFile ? body : `${body ? `${body}\n` : ''}[Ouvrir l’image](${url})`,
      fields,
      files: withFile ? [comp.file(url)] : [],
      footer,
      color: COLORS.primary,
      humor: false,
    });

  try {
    return await ctx.reply(build(true));
  } catch {
    return ctx.reply(build(false));
  }
}

function parseDateInput(input) {
  const raw = String(input ?? '').trim();
  if (!raw) return null;
  let match = raw.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/);
  let day;
  let month;
  let year;
  if (match) {
    [, day, month, year] = match;
  } else {
    match = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (!match) return null;
    [, year, month, day] = match;
  }
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (
    date.getUTCFullYear() !== Number(year)
    || date.getUTCMonth() !== Number(month) - 1
    || date.getUTCDate() !== Number(day)
  ) {
    return null;
  }
  return { date, day: Number(day), month: Number(month), year: Number(year) };
}

function safeInteger(value) {
  const number = Number(value);
  return Number.isInteger(number) && Number.isSafeInteger(number);
}

const WEATHER_CODES = {
  0: 'Ciel dégagé',
  1: 'Plutôt dégagé',
  2: 'Partiellement nuageux',
  3: 'Couvert',
  45: 'Brouillard',
  48: 'Brouillard givrant',
  51: 'Bruine légère',
  53: 'Bruine',
  55: 'Forte bruine',
  56: 'Bruine verglaçante',
  57: 'Forte bruine verglaçante',
  61: 'Pluie faible',
  63: 'Pluie',
  65: 'Forte pluie',
  66: 'Pluie verglaçante',
  67: 'Forte pluie verglaçante',
  71: 'Neige faible',
  73: 'Neige',
  75: 'Forte neige',
  77: 'Grains de neige',
  80: 'Averses faibles',
  81: 'Averses',
  82: 'Fortes averses',
  85: 'Averses de neige',
  86: 'Fortes averses de neige',
  95: 'Orage',
  96: 'Orage avec grêle',
  99: 'Fort orage avec grêle',
};

function weatherLabel(code) {
  return WEATHER_CODES[Number(code)] ?? 'Conditions inconnues';
}

const TIMEZONES = {
  paris: 'Europe/Paris',
  londres: 'Europe/London',
  london: 'Europe/London',
  'new york': 'America/New_York',
  newyork: 'America/New_York',
  montreal: 'America/Toronto',
  'montréal': 'America/Toronto',
  'los angeles': 'America/Los_Angeles',
  berlin: 'Europe/Berlin',
  madrid: 'Europe/Madrid',
  rome: 'Europe/Rome',
  bruxelles: 'Europe/Brussels',
  brussels: 'Europe/Brussels',
  geneve: 'Europe/Zurich',
  'genève': 'Europe/Zurich',
  moscou: 'Europe/Moscow',
  moscow: 'Europe/Moscow',
  dubai: 'Asia/Dubai',
  mumbai: 'Asia/Kolkata',
  'new delhi': 'Asia/Kolkata',
  singapour: 'Asia/Singapore',
  tokyo: 'Asia/Tokyo',
  pekin: 'Asia/Shanghai',
  'pékin': 'Asia/Shanghai',
  shanghai: 'Asia/Shanghai',
  seoul: 'Asia/Seoul',
  sydney: 'Australia/Sydney',
  bresil: 'America/Sao_Paulo',
  'brésil': 'America/Sao_Paulo',
  'sao paulo': 'America/Sao_Paulo',
  mexico: 'America/Mexico_City',
  'le caire': 'Africa/Cairo',
  lagos: 'Africa/Lagos',
  johannesburg: 'Africa/Johannesburg',
  reykjavik: 'Atlantic/Reykjavik',
  honolulu: 'Pacific/Honolulu',
};

const ROMAN_TABLE = [
  [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'],
  [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
];

const LANG_CHOICES = '`en`, `fr`, `es`, `de`, `it`, `pt`, `nl`, `ar`, `ru`, `ja`, `zh`, `tr`, `pl`';

const extraTools = [
  {
    name: 'calc',
    category: 'utilities',
    description: 'Calculer une expression mathématique',
    usage: '+calc <expression>',
    async execute(ctx) {
      const raw = ctx.rawArgs.trim().replace(/,/g, '.').replace(/×/g, '*').replace(/÷/g, '/');
      if (!raw) return ctx.fail('Expression manquante', 'Exemple : `+calc (12 + 8) * 3 / 4`.');
      if (raw.length > 200 || !/^[0-9+\-*/().\s^]+$/.test(raw)) {
        return ctx.fail('Expression invalide', 'Utilise seulement des nombres et les opérateurs `+ - * / ( ) ^`.');
      }
      try {
        const expression = raw.replace(/\^/g, '**');
        const result = Function(`"use strict"; return (${expression});`)();
        if (typeof result !== 'number' || !Number.isFinite(result)) throw new Error('Résultat non numérique');
        const formatted = Number.isInteger(result) ? String(result) : String(Number(result.toPrecision(12)));
        return ctx.reply(panel({
          eyebrow: 'Calculatrice',
          title: formatted,
          body: `\`${cut(raw, 150)}\` = **${formatted}**`,
          footer: 'Calcul local, aucune donnée envoyée',
        }));
      } catch (error) {
        return ctx.fail('Calcul impossible', `L’expression n’a pas pu être calculée.\n\`\`\`${String(error.message).slice(0, 200)}\`\`\``);
      }
    },
  },
  {
    name: 'temp',
    category: 'utilities',
    description: 'Convertir une température entre °C et °F',
    usage: '+temp <valeur> [c|f]',
    async execute(ctx) {
      const raw = (ctx.args[0] ?? '').replace(',', '.');
      const value = Number(raw);
      if (!raw || !Number.isFinite(value)) {
        return ctx.fail('Valeur invalide', 'Exemple : `+temp 25 c` ou `+temp 77 f`.');
      }
      const unit = (ctx.args[1] ?? '').toLowerCase().replace('°', '');
      const from = unit === 'f' || (!unit && value > 50) ? 'f' : 'c';
      if (from === 'c') {
        const f = value * 9 / 5 + 32;
        return ctx.reply(panel({
          eyebrow: 'Température',
          title: `${value} °C`,
          fields: [{ name: 'En Fahrenheit', value: `${f.toFixed(1)} °F` }, { name: 'En Kelvin', value: `${(value + 273.15).toFixed(2)} K` }],
        }));
      }
      const c = (value - 32) * 5 / 9;
      return ctx.reply(panel({
        eyebrow: 'Température',
        title: `${value} °F`,
        fields: [{ name: 'En Celsius', value: `${c.toFixed(1)} °C` }, { name: 'En Kelvin', value: `${(c + 273.15).toFixed(2)} K` }],
      }));
    },
  },
  {
    name: 'percent',
    category: 'utilities',
    description: 'Calculer un pourcentage d’une valeur',
    usage: '+percent <pourcentage> <valeur>',
    async execute(ctx) {
      const rate = Number((ctx.args[0] ?? '').replace('%', '').replace(',', '.'));
      const value = Number((ctx.args[1] ?? '').replace(',', '.'));
      if (!Number.isFinite(rate) || !Number.isFinite(value) || ctx.args.length < 2) {
        return ctx.fail('Valeurs manquantes', 'Exemple : `+percent 20 150` pour 20 % de 150.');
      }
      const result = rate / 100 * value;
      return ctx.reply(panel({
        eyebrow: 'Pourcentage',
        title: `${Number(result.toFixed(4))}`,
        body: `**${rate} %** de **${value}** = **${Number(result.toFixed(4))}**`,
      }));
    },
  },
  {
    name: 'prime',
    category: 'utilities',
    description: 'Vérifier si un nombre est premier',
    usage: '+prime <nombre>',
    async execute(ctx) {
      const raw = (ctx.args[0] ?? '').replace(/[ _]/g, '');
      if (!/^\d{1,13}$/.test(raw)) return ctx.fail('Nombre invalide', 'Donne un entier positif jusqu’à 1 000 000 000 000.');
      const value = Number(raw);
      if (value < 2) return ctx.reply(panel({ eyebrow: 'Nombre premier', title: `${value}`, body: `**${value}** n’est pas premier.`, color: COLORS.warning }));
      if (value % 2 === 0 && value !== 2) return ctx.reply(panel({ eyebrow: 'Nombre premier', title: `${value}`, body: `**${value}** n’est pas premier (divisible par 2).`, color: COLORS.warning }));
      let prime = true;
      let divisor = 0;
      for (let candidate = 3; candidate * candidate <= value; candidate += 2) {
        if (value % candidate === 0) {
          prime = false;
          divisor = candidate;
          break;
        }
      }
      return ctx.reply(panel({
        eyebrow: 'Nombre premier',
        title: prime ? 'Oui' : 'Non',
        body: prime ? `**Oui.** ${value} est premier.` : `**Non.** ${value} n’est pas premier (divisible par ${divisor}).`,
        color: prime ? COLORS.success : COLORS.warning,
      }));
    },
  },
  {
    name: 'pgcd',
    category: 'utilities',
    description: 'Calculer le PGCD de deux nombres',
    usage: '+pgcd <a> <b>',
    async execute(ctx) {
      let a = Math.abs(Number.parseInt(ctx.args[0], 10));
      let b = Math.abs(Number.parseInt(ctx.args[1], 10));
      if (!Number.isFinite(a) || !Number.isFinite(b) || !safeInteger(a) || !safeInteger(b)) {
        return ctx.fail('Nombres invalides', 'Exemple : `+pgcd 42 56`.');
      }
      const originA = a;
      const originB = b;
      while (b) {
        [a, b] = [b, a % b];
      }
      return ctx.reply(panel({
        eyebrow: 'PGCD',
        title: String(a),
        body: `PGCD(${originA}, ${originB}) = **${a}**`,
      }));
    },
  },
  {
    name: 'fib',
    category: 'utilities',
    description: 'Calculer un nombre de la suite de Fibonacci',
    usage: '+fib <n>',
    async execute(ctx) {
      const index = Number.parseInt(ctx.args[0], 10);
      if (!Number.isInteger(index) || index < 1 || index > 100) {
        return ctx.fail('Indice invalide', 'Choisis un entier entre 1 et 100 : `+fib 20`.');
      }
      let previous = 0n;
      let current = 1n;
      for (let step = 1; step < index; step += 1) {
        [previous, current] = [current, previous + current];
      }
      return ctx.reply(panel({
        eyebrow: 'Fibonacci',
        title: `F(${index})`,
        body: `**${current.toString()}**`,
        footer: index > 50 ? 'Grand nombre calculé avec BigInt' : 'Suite de Fibonacci',
      }));
    },
  },
  {
    name: 'roman',
    category: 'utilities',
    description: 'Convertir un nombre en chiffres romains',
    usage: '+roman <1-3999>',
    async execute(ctx) {
      const value = Number.parseInt(ctx.args[0], 10);
      if (!Number.isInteger(value) || value < 1 || value > 3999) {
        return ctx.fail('Nombre invalide', 'Choisis un entier entre 1 et 3999 : `+roman 2026`.');
      }
      let rest = value;
      let output = '';
      for (const [amount, symbol] of ROMAN_TABLE) {
        while (rest >= amount) {
          output += symbol;
          rest -= amount;
        }
      }
      return ctx.reply(panel({ eyebrow: 'Chiffres romains', title: output, body: `**${value}** = **${output}**` }));
    },
  },
  {
    name: 'password',
    category: 'utilities',
    description: 'Générer un mot de passe sécurisé',
    usage: '+password [longueur]',
    async execute(ctx) {
      const length = ctx.args[0] ? Number.parseInt(ctx.args[0], 10) : 16;
      if (!Number.isInteger(length) || length < 8 || length > 64) {
        return ctx.fail('Longueur invalide', 'Choisis une longueur entre 8 et 64 : `+password 24`.');
      }
      const sets = ['abcdefghijkmnopqrstuvwxyz', 'ABCDEFGHJKLMNPQRSTUVWXYZ', '23456789', '!@#$%^&*()-_=+[]{}:,.?'];
      const all = sets.join('');
      const chars = sets.map((set) => set[crypto.randomInt(set.length)]);
      while (chars.length < length) chars.push(all[crypto.randomInt(all.length)]);
      for (let index = chars.length - 1; index > 0; index -= 1) {
        const swap = crypto.randomInt(index + 1);
        [chars[index], chars[swap]] = [chars[swap], chars[index]];
      }
      return ctx.reply(panel({
        eyebrow: 'Mot de passe',
        title: 'Généré localement',
        body: `\`\`\`\n${chars.join('')}\n\`\`\``,
        fields: [{ name: 'Longueur', value: String(length) }, { name: 'Sécurité', value: 'Aléatoire cryptographique' }],
        footer: 'Le bot ne l’enregistre pas · ne le partage pas ici',
        color: COLORS.security,
      }));
    },
  },
  {
    name: 'uuid',
    category: 'utilities',
    description: 'Générer un identifiant UUID v4',
    usage: '+uuid',
    async execute(ctx) {
      const value = crypto.randomUUID();
      return ctx.reply(panel({ eyebrow: 'UUID', title: 'UUID v4', body: `\`\`\`\n${value}\n\`\`\``, footer: 'Généré localement' }));
    },
  },
  {
    name: 'hash',
    category: 'utilities',
    description: 'Calculer l’empreinte SHA-256 (ou SHA-512, SHA-1, MD5)',
    usage: '+hash [sha256|sha512|sha1|md5] <texte>',
    async execute(ctx) {
      const algorithm = (ctx.args[0] ?? '').toLowerCase();
      const hasAlgo = ['sha256', 'sha512', 'sha1', 'md5'].includes(algorithm);
      const text = hasAlgo ? ctx.args.slice(1).join(' ').trim() : ctx.rawArgs.trim();
      if (!text) return ctx.fail('Texte manquant', 'Exemple : `+hash bonjour` ou `+hash sha512 bonjour`.');
      if (text.length > 4000) return ctx.fail('Texte trop long', 'Limite : 4000 caractères.');
      const digest = crypto.createHash(hasAlgo ? algorithm : 'sha256').update(text, 'utf8').digest('hex');
      return ctx.reply(panel({
        eyebrow: 'Empreinte',
        title: (hasAlgo ? algorithm : 'sha256').toUpperCase(),
        body: `\`\`\`\n${digest}\n\`\`\``,
        footer: `${text.length} caractère(s) haché(s)`,
      }));
    },
  },
  {
    name: 'random',
    category: 'utilities',
    description: 'Tirer un nombre au hasard entre deux bornes',
    usage: '+random [min] [max]',
    async execute(ctx) {
      let min = ctx.args[0] !== undefined ? Number.parseInt(ctx.args[0], 10) : 1;
      let max = ctx.args[1] !== undefined ? Number.parseInt(ctx.args[1], 10) : (ctx.args[0] !== undefined ? 100 : 100);
      if (ctx.args.length === 1) {
        min = 1;
        max = Number.parseInt(ctx.args[0], 10);
      }
      if (!safeInteger(min) || !safeInteger(max)) return ctx.fail('Bornes invalides', 'Exemple : `+random 1 6` ou `+random 100`.');
      if (min > max) [min, max] = [max, min];
      const span = max - min + 1;
      const value = span > 1_000_000_000_000
        ? Math.floor(Math.random() * span) + min
        : crypto.randomInt(span) + min;
      return ctx.reply(panel({ eyebrow: 'Hasard', title: String(value), body: `Nombre tiré entre **${min}** et **${max}**.` }));
    },
  },
  {
    name: 'timestamp',
    category: 'utilities',
    description: 'Créer un timestamp Discord depuis une date',
    usage: '+timestamp [AAAA-MM-JJ HH:MM | JJ/MM/AAAA HH:MM]',
    async execute(ctx) {
      const raw = ctx.rawArgs.trim();
      let date;
      if (!raw) {
        date = new Date();
      } else {
        let match = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:\s+(\d{1,2}):(\d{2}))?$/);
        if (match) {
          date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), Number(match[4] ?? 0), Number(match[5] ?? 0)));
        } else {
          match = raw.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})(?:\s+(\d{1,2}):(\d{2}))?$/);
          if (!match) return ctx.fail('Date invalide', 'Exemples : `+timestamp 2026-12-25 18:00` ou `+timestamp 25/12/2026 18:00`. Heure en UTC.');
          date = new Date(Date.UTC(Number(match[3]), Number(match[2]) - 1, Number(match[1]), Number(match[4] ?? 0), Number(match[5] ?? 0)));
        }
        if (Number.isNaN(date.getTime())) return ctx.fail('Date invalide', 'Vérifie le jour, le mois et l’année.');
      }
      const seconds = Math.floor(date.getTime() / 1000);
      return ctx.reply(panel({
        eyebrow: 'Timestamp Discord',
        title: `<t:${seconds}:F>`,
        fields: [
          { name: 'Complet', value: `\`<t:${seconds}:F>\`` },
          { name: 'Relatif', value: `\`<t:${seconds}:R>\`` },
          { name: 'Date courte', value: `\`<t:${seconds}:d>\`` },
          { name: 'Heure', value: `\`<t:${seconds}:t>\`` },
          { name: 'Unix', value: `\`${seconds}\`` },
        ],
        footer: raw ? 'Date lue en UTC' : 'Date et heure actuelles',
      }));
    },
  },
  {
    name: 'snowflake',
    category: 'utilities',
    description: 'Connaître la date de création d’un identifiant Discord',
    usage: '+snowflake <identifiant>',
    async execute(ctx) {
      const raw = (ctx.args[0] ?? '').replace(/[<@!&>]/g, '');
      if (!/^\d{15,25}$/.test(raw)) return ctx.fail('Identifiant invalide', 'Donne un identifiant Discord de 15 à 25 chiffres.');
      try {
        const id = BigInt(raw);
        const timestamp = Number((id >> 22n) + 1420070400000n);
        const worker = Number((id >> 17n) & 0x1fn);
        const processId = Number((id >> 12n) & 0x1fn);
        const increment = Number(id & 0xfffn);
        return ctx.reply(panel({
          eyebrow: 'Snowflake',
          title: `Créé <t:${Math.floor(timestamp / 1000)}:R>`,
          fields: [
            { name: 'Date', value: `<t:${Math.floor(timestamp / 1000)}:F>` },
            { name: 'Identifiant', value: `\`${raw}\`` },
            { name: 'Worker / Processus', value: `${worker} / ${processId}` },
            { name: 'Incrément', value: String(increment) },
          ],
          footer: 'Epoch Discord : 1er janvier 2015',
        }));
      } catch {
        return ctx.fail('Identifiant invalide', 'Impossible de lire cet identifiant.');
      }
    },
  },
  {
    name: 'mots',
    category: 'utilities',
    description: 'Compter les mots et caractères d’un texte',
    usage: '+mots <texte>',
    async execute(ctx) {
      const text = ctx.rawArgs.trim();
      if (!text) return ctx.fail('Texte manquant', 'Exemple : `+mots Bonjour tout le monde`.');
      const words = text.match(/\S+/g) ?? [];
      return ctx.reply(panel({
        eyebrow: 'Compteur',
        title: `${words.length} mot(s)`,
        fields: [
          { name: 'Mots', value: String(words.length) },
          { name: 'Caractères', value: String(text.length) },
          { name: 'Sans espaces', value: String(text.replace(/\s/g, '').length) },
          { name: 'Lignes', value: String(text.split(/\r?\n/).length) },
        ],
      }));
    },
  },
  {
    name: 'couleur',
    category: 'utilities',
    description: 'Aperçu d’une couleur hexadécimale',
    usage: '+couleur [#RRGGBB]',
    async execute(ctx) {
      let hex = (ctx.args[0] ?? '').replace(/^#/, '').trim();
      if (!hex) hex = crypto.randomBytes(3).toString('hex');
      if (!/^[0-9a-f]{6}$/i.test(hex)) return ctx.fail('Couleur invalide', 'Format attendu : `#7c3aed` ou `+couleur` pour une couleur au hasard.');
      const value = Number.parseInt(hex, 16);
      const red = (value >> 16) & 255;
      const green = (value >> 8) & 255;
      const blue = value & 255;
      return ctx.reply(comp.panel({
        eyebrow: 'Couleur',
        title: `#${hex.toUpperCase()}`,
        body: 'Valeurs de la couleur demandée. Les panneaux du bot restent gris classique.',
        fields: [
          { name: 'HEX', value: `\`#${hex.toUpperCase()}\`` },
          { name: 'RGB', value: `\`rgb(${red}, ${green}, ${blue})\`` },
          { name: 'Décimal', value: `\`${value}\`` },
        ],
        color: COLORS.base,
        humor: false,
      }));
    },
  },
  {
    name: 'qr',
    category: 'utilities',
    description: 'Générer un QR code pour un texte ou un lien',
    usage: '+qr <texte ou lien>',
    async execute(ctx) {
      const text = ctx.rawArgs.trim();
      if (!text) return ctx.fail('Texte manquant', 'Exemple : `+qr https://github.com/nth-oficiell/selfbot.py`.');
      if (text.length > 700) return ctx.fail('Texte trop long', 'Limite : 700 caractères.');
      const url = `https://api.qrserver.com/v1/create-qr-code/?size=500x500&data=${encodeURIComponent(text)}`;
      return sendImage(ctx, {
        eyebrow: 'QR Code',
        title: 'QR code généré',
        body: `Contenu : ${cut(text, 200)}`,
        fields: [{ name: 'Lien direct', value: `[Télécharger l’image](${url})` }],
        url,
        footer: 'Source : goQR.me',
      });
    },
  },
  {
    name: 'shorturl',
    category: 'utilities',
    description: 'Raccourcir un lien',
    usage: '+shorturl <lien>',
    async execute(ctx) {
      const url = (ctx.args[0] ?? '').trim();
      if (!/^https?:\/\/\S+$/i.test(url)) return ctx.fail('Lien invalide', 'Exemple : `+shorturl https://github.com/nth-oficiell/selfbot.py`.');
      try {
        const response = await fetchWithTimeout(`https://tinyurl.com/api-create.php?url=${encodeURIComponent(url)}`, {}, 8000);
        const short = (await response.text()).trim();
        if (!response.ok || !/^https?:\/\//i.test(short)) throw new Error(`HTTP ${response.status}`);
        return ctx.reply(panel({
          eyebrow: 'Lien raccourci',
          title: 'TinyURL',
          body: `**${short}**`,
          fields: [{ name: 'Lien d’origine', value: cut(url, 200) }],
        }));
      } catch (error) {
        return ctx.fail('Raccourcissement impossible', `Le service n’a pas répondu.\n\`\`\`${String(error.message).slice(0, 200)}\`\`\``);
      }
    },
  },
  {
    name: 'github',
    category: 'utilities',
    description: 'Afficher les informations d’un dépôt GitHub',
    usage: '+github <owner/repo>',
    async execute(ctx) {
      const input = (ctx.args[0] ?? '').trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '');
      const repo = input.split('/').slice(0, 2).join('/');
      if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) {
        return ctx.fail('Dépôt invalide', 'Exemple : `+github nth-oficiell/selfbot.py`.');
      }
      let data;
      try {
        data = await fetchJson(`https://api.github.com/repos/${repo}`, 9000);
      } catch (error) {
        return ctx.fail('Dépôt introuvable', `GitHub n’a pas répondu pour \`${cut(repo, 80)}\`.\n\`\`\`${String(error.message).slice(0, 160)}\`\`\``);
      }
      const created = Date.parse(data.created_at);
      return ctx.reply(panel({
        eyebrow: 'GitHub',
        title: data.full_name ?? repo,
        body: data.description ? cut(data.description, 200) : undefined,
        fields: [
          { name: 'Étoiles', value: `${data.stargazers_count ?? 0}` },
          { name: 'Forks', value: `${data.forks_count ?? 0}` },
          { name: 'Langage', value: data.language ?? 'Inconnu' },
          { name: 'Issues ouvertes', value: `${data.open_issues_count ?? 0}` },
          { name: 'Licence', value: data.license?.spdx_id ?? 'Aucune' },
          ...(Number.isFinite(created) ? [{ name: 'Créé', value: `<t:${Math.floor(created / 1000)}:R>` }] : []),
          { name: 'Lien', value: `[Ouvrir le dépôt](${data.html_url ?? `https://github.com/${repo}`})` },
        ],
        footer: 'Source : API GitHub',
      }));
    },
  },
  {
    name: 'npm',
    category: 'utilities',
    description: 'Afficher les informations d’un paquet npm',
    usage: '+npm <paquet>',
    async execute(ctx) {
      const name = (ctx.args[0] ?? '').trim();
      if (!/^(@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/i.test(name)) {
        return ctx.fail('Paquet invalide', 'Exemple : `+npm discord.js`.');
      }
      const encoded = encodeURIComponent(name).replace(/%40/g, '@');
      let data;
      try {
        data = await fetchJson(`https://registry.npmjs.org/${encoded}/latest`, 9000);
      } catch (error) {
        return ctx.fail('Paquet introuvable', `npm n’a pas trouvé \`${cut(name, 80)}\`.\n\`\`\`${String(error.message).slice(0, 160)}\`\`\``);
      }
      const repoUrl = typeof data.repository === 'string' ? data.repository : data.repository?.url;
      const fields = [
        { name: 'Version', value: data.version ?? 'Inconnue' },
        { name: 'Licence', value: data.license ?? 'Aucune' },
        { name: 'Lien npm', value: `[npmjs.com/package/${cut(name, 60)}](https://www.npmjs.com/package/${encodeURIComponent(name).replace(/%40/g, '@').replace(/%2F/g, '/')})` },
      ];
      if (repoUrl) fields.push({ name: 'Dépôt', value: cut(String(repoUrl).replace(/^git\+/, ''), 150) });
      return ctx.reply(panel({
        eyebrow: 'npm',
        title: data.name ?? name,
        body: data.description ? cut(data.description, 220) : undefined,
        fields,
        footer: 'Source : registre npm',
      }));
    },
  },
  {
    name: 'wikipedia',
    category: 'utilities',
    description: 'Chercher un résumé sur Wikipédia en français',
    usage: '+wikipedia <recherche>',
    async execute(ctx) {
      const query = ctx.rawArgs.trim();
      if (!query) return ctx.fail('Recherche manquante', 'Exemple : `+wikipedia Discord`.');
      let title;
      try {
        const search = await fetchJson(`https://fr.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&format=json&srlimit=1`);
        title = search?.query?.search?.[0]?.title;
      } catch (error) {
        return ctx.fail('Recherche impossible', `Wikipédia n’a pas répondu.\n\`\`\`${String(error.message).slice(0, 160)}\`\`\``);
      }
      if (!title) return ctx.fail('Aucun résultat', `Aucune page Wikipédia trouvée pour **${cut(query, 80)}**.`);
      try {
        const summary = await fetchJson(`https://fr.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`);
        const extract = summary?.extract || summary?.description || 'Aucun résumé disponible.';
        const url = summary?.content_urls?.desktop?.page ?? `https://fr.wikipedia.org/wiki/${encodeURIComponent(title)}`;
        return ctx.reply(panel({
          eyebrow: 'Wikipédia',
          title: cut(summary?.title ?? title, 90),
          body: cut(extract, 1500),
          fields: [{ name: 'Lien', value: `[Lire la page](${url})` }],
          footer: 'Source : Wikipédia en français',
        }));
      } catch (error) {
        return ctx.fail('Résumé impossible', `La page « ${cut(title, 80)} » n’a pas pu être lue.\n\`\`\`${String(error.message).slice(0, 160)}\`\`\``);
      }
    },
  },
  {
    name: 'meteo',
    category: 'utilities',
    description: 'Afficher la météo d’une ville',
    usage: '+meteo <ville>',
    async execute(ctx) {
      const city = ctx.rawArgs.trim();
      if (!city) return ctx.fail('Ville manquante', 'Exemple : `+meteo Paris`.');
      let place;
      try {
        const geo = await fetchJson(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=fr&format=json`);
        place = geo?.results?.[0];
      } catch (error) {
        return ctx.fail('Recherche impossible', `Le service météo n’a pas répondu.\n\`\`\`${String(error.message).slice(0, 160)}\`\`\``);
      }
      if (!place) return ctx.fail('Ville introuvable', `Aucune ville trouvée pour **${cut(city, 60)}**.`);

      let forecast;
      try {
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}`
          + '&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m'
          + '&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=3';
        forecast = await fetchJson(url);
      } catch (error) {
        return ctx.fail('Météo indisponible', `Impossible de récupérer la météo.\n\`\`\`${String(error.message).slice(0, 160)}\`\`\``);
      }

      const current = forecast?.current ?? {};
      const daily = forecast?.daily ?? {};
      const days = (daily.time ?? []).slice(0, 3).map((day, index) => {
        const [, month, dayNumber] = String(day).split('-');
        const rain = daily.precipitation_probability_max?.[index];
        return `- **${dayNumber}/${month}** · ${Math.round(daily.temperature_2m_min?.[index] ?? 0)} / ${Math.round(daily.temperature_2m_max?.[index] ?? 0)} °C${rain !== undefined ? ` · pluie ${rain} %` : ''}`;
      });

      return ctx.reply(panel({
        eyebrow: 'Météo',
        title: `${place.name}${place.country_code ? `, ${place.country_code}` : ''}`,
        body: `**${Math.round(current.temperature_2m ?? 0)} °C** · ${weatherLabel(current.weather_code)}`,
        fields: [
          { name: 'Ressenti', value: `${Math.round(current.apparent_temperature ?? 0)} °C` },
          { name: 'Humidité', value: `${current.relative_humidity_2m ?? '?'} %` },
          { name: 'Vent', value: `${current.wind_speed_10m ?? '?'} km/h` },
          { name: 'Prochains jours', value: days.length ? days.join('\n') : 'Indisponible' },
        ],
        footer: 'Source : Open-Meteo',
      }));
    },
  },
  {
    name: 'ipinfo',
    category: 'utilities',
    description: 'Afficher les informations d’une adresse IP',
    usage: '+ipinfo <adresse IP>',
    async execute(ctx) {
      const ip = (ctx.args[0] ?? '').trim();
      if (!ip || !/^[0-9a-fA-F:.]{3,45}$/.test(ip)) {
        return ctx.fail('Adresse invalide', 'Exemple : `+ipinfo 8.8.8.8`.');
      }
      let data;
      try {
        data = await fetchJson(`https://ipwho.is/${encodeURIComponent(ip)}`, 9000);
      } catch (error) {
        return ctx.fail('Recherche impossible', `Le service n’a pas répondu.\n\`\`\`${String(error.message).slice(0, 160)}\`\`\``);
      }
      if (!data?.success) return ctx.fail('Adresse introuvable', data?.message ? cut(data.message, 200) : 'Aucune information pour cette adresse.');
      return ctx.reply(panel({
        eyebrow: 'Adresse IP',
        title: data.ip ?? ip,
        fields: [
          { name: 'Pays', value: `${data.country ?? 'Inconnu'}${data.country_code ? ` (${data.country_code})` : ''}` },
          { name: 'Région', value: data.region ?? 'Inconnue' },
          { name: 'Ville', value: data.city ?? 'Inconnue' },
          { name: 'Fournisseur', value: cut(data.connection?.isp ?? data.connection?.org ?? 'Inconnu', 100) },
          { name: 'Fuseau', value: data.timezone?.id ?? 'Inconnu' },
          { name: 'Type', value: data.type ?? 'Inconnu' },
        ],
        footer: 'Source : ipwho.is',
      }));
    },
  },
  {
    name: 'isitup',
    category: 'utilities',
    description: 'Vérifier si un site répond',
    usage: '+isitup <site>',
    async execute(ctx) {
      const input = (ctx.args[0] ?? '').trim();
      if (!input) return ctx.fail('Site manquant', 'Exemple : `+isitup github.com`.');
      const target = /^https?:\/\//i.test(input) ? input : `https://${input}`;
      let url;
      try {
        url = new URL(target);
      } catch {
        return ctx.fail('Adresse invalide', 'Exemple : `+isitup github.com`.');
      }
      if (!/^https?:$/.test(url.protocol)) return ctx.fail('Adresse invalide', 'Seuls les sites http et https sont acceptés.');
      if (/^(localhost|127\.|10\.|192\.168\.|0\.|169\.254\.|\[?::1\]?)/i.test(url.hostname) || /^172\.(1[6-9]|2\d|3[01])\./.test(url.hostname) || /\.local$/i.test(url.hostname) || !url.hostname.includes('.')) {
        return ctx.fail('Adresse refusée', 'Les adresses locales ou privées ne sont pas autorisées.');
      }
      const started = Date.now();
      try {
        const response = await fetchWithTimeout(url.href, { redirect: 'follow' }, 9000);
        const ms = Date.now() - started;
        response.body?.cancel?.().catch(() => null);
        return ctx.reply(panel({
          eyebrow: 'Test de site',
          title: response.ok ? 'En ligne' : 'Réponse en erreur',
          body: `**${url.hostname}** répond avec le code HTTP **${response.status}**.`,
          fields: [{ name: 'Latence', value: `${ms} ms` }, { name: 'Code HTTP', value: String(response.status) }],
          color: response.ok ? COLORS.success : COLORS.warning,
          footer: 'Test effectué depuis le serveur du bot',
        }));
      } catch (error) {
        return ctx.reply(panel({
          eyebrow: 'Test de site',
          title: 'Hors ligne',
          body: `**${url.hostname}** n’a pas répondu en 9 secondes.`,
          fields: [{ name: 'Erreur', value: cut(error?.message ?? 'Inconnue', 150) }],
          color: COLORS.error,
        }));
      }
    },
  },
  {
    name: 'translate',
    category: 'utilities',
    description: 'Traduire un texte vers une autre langue',
    usage: '+translate <langue> <texte>',
    async execute(ctx) {
      const target = (ctx.args[0] ?? '').toLowerCase();
      const text = ctx.args.slice(1).join(' ').trim();
      if (!/^[a-z]{2,3}$/.test(target) || !text) {
        return ctx.fail('Traduction incomplète', `Exemple : \`+translate en bonjour tout le monde\`.\nLangues : ${LANG_CHOICES}.`);
      }
      const chunk = text.slice(0, 450);
      try {
        const response = await fetchWithTimeout(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(chunk)}&langpair=autodetect|${encodeURIComponent(target)}`);
        const data = await response.json();
        const translated = data?.responseData?.translatedText;
        if (!response.ok || !translated) throw new Error(data?.responseDetails || `HTTP ${response.status}`);
        const detected = data?.responseData?.detectedLanguage;
        return ctx.reply(panel({
          eyebrow: 'Traduction',
          title: `Vers ${target}`,
          body: cut(String(translated), 1500),
          fields: [
            { name: 'Texte d’origine', value: cut(chunk, 300) },
            ...(detected ? [{ name: 'Langue détectée', value: detected }] : []),
          ],
          footer: 'Source : MyMemory · 450 caractères maximum',
        }));
      } catch (error) {
        return ctx.fail('Traduction impossible', `Le service n’a pas répondu.\n\`\`\`${String(error.message).slice(0, 200)}\`\`\``);
      }
    },
  },
  {
    name: 'heure',
    category: 'utilities',
    description: 'Afficher l’heure dans un fuseau horaire',
    usage: '+heure [ville ou fuseau]',
    async execute(ctx) {
      const raw = ctx.rawArgs.trim();
      const key = raw.toLowerCase();
      const timeZone = raw && raw.includes('/') ? raw : TIMEZONES[key] ?? (key || 'paris');
      let formatted;
      try {
        formatted = new Intl.DateTimeFormat('fr-FR', {
          dateStyle: 'full',
          timeStyle: 'medium',
          timeZone,
        }).format(new Date());
      } catch {
        return ctx.fail('Fuseau inconnu', 'Exemples : `+heure paris`, `+heure tokyo`, `+heure Europe/Paris`, `+heure America/New_York`.');
      }
      const now = new Date();
      const local = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone }).format(now);
      return ctx.reply(panel({
        eyebrow: 'Heure',
        title: timeZone,
        body: `**${local}** · ${formatted}`,
        footer: 'Heure calculée avec le fuseau IANA',
      }));
    },
  },
  {
    name: 'roles',
    category: 'utilities',
    description: 'Lister les rôles du serveur',
    usage: '+roles',
    async execute(ctx) {
      const roles = [...ctx.guild.roles.cache.values()]
        .filter((role) => role.id !== ctx.guild.id)
        .sort((a, b) => b.position - a.position);
      if (!roles.length) return ctx.fail('Aucun rôle', 'Ce serveur n’a pas de rôle à lister.');
      const lines = roles.slice(0, 30).map((role) => `- <@&${role.id}> ${comp.note(`· position ${role.position} · ${role.members.size} membre(s)`)}`);
      if (roles.length > 30) lines.push(comp.note(`et ${roles.length - 30} autre(s) rôle(s)`));
      return ctx.reply(panel({
        eyebrow: 'Rôles',
        title: `${roles.length} rôle(s)`,
        body: lines.join('\n'),
        footer: 'Les rôles gérés par des intégrations sont inclus',
      }));
    },
  },
  {
    name: 'roleinfo',
    category: 'utilities',
    description: 'Afficher les informations d’un rôle',
    usage: '+roleinfo <rôle>',
    async execute(ctx) {
      const resolved = resolveRole(ctx.message, ctx.args);
      let role = resolved.role;
      if (!role) {
        const name = ctx.args.join(' ').trim().toLowerCase();
        role = name ? ctx.guild.roles.cache.find((entry) => entry.name.toLowerCase() === name) ?? null : null;
      }
      if (!role) return ctx.fail('Rôle introuvable', 'Mentionne un rôle ou donne son nom : `+roleinfo @Modérateur`.');
      return ctx.reply(panel({
        eyebrow: 'Rôle',
        title: role.name,
        fields: [
          { name: 'Mention', value: `<@&${role.id}>` },
          { name: 'Couleur', value: role.hexColor === '#000000' ? 'Aucune' : `\`${role.hexColor}\`` },
          { name: 'Position', value: String(role.position) },
          { name: 'Membres', value: `${role.members.size}` },
          { name: 'Affiché à part', value: role.hoist ? 'Oui' : 'Non' },
          { name: 'Mentionnable', value: role.mentionable ? 'Oui' : 'Non' },
          { name: 'Créé', value: `<t:${Math.floor(role.createdTimestamp / 1000)}:R>` },
          { name: 'Permissions', value: role.permissions.toArray().length ? cut(role.permissions.toArray().join(', '), 400) : 'Aucune' },
        ],
        footer: `Identifiant : ${role.id}`,
      }));
    },
  },
  {
    name: 'inrole',
    category: 'utilities',
    description: 'Lister les membres qui ont un rôle',
    usage: '+inrole <rôle>',
    async execute(ctx) {
      const resolved = resolveRole(ctx.message, ctx.args);
      let role = resolved.role;
      if (!role) {
        const name = ctx.args.join(' ').trim().toLowerCase();
        role = name ? ctx.guild.roles.cache.find((entry) => entry.name.toLowerCase() === name) ?? null : null;
      }
      if (!role) return ctx.fail('Rôle introuvable', 'Mentionne un rôle ou donne son nom : `+inrole @Membre`.');
      const members = ctx.guild.members.cache.size < ctx.guild.memberCount
        ? await ctx.guild.members.fetch().catch(() => ctx.guild.members.cache)
        : ctx.guild.members.cache;
      const list = [...members.values()].filter((member) => member.roles.cache.has(role.id));
      if (!list.length) return ctx.info('Aucun membre', `Personne n’a le rôle **${cut(role.name, 60)}**.`);
      const shown = list.slice(0, 30).map((member) => `<@${member.id}>`).join(' · ');
      return ctx.reply(panel({
        eyebrow: 'Membres du rôle',
        title: `${role.name} · ${list.length}`,
        body: shown + (list.length > 30 ? `\n${comp.note(`+ ${list.length - 30} autre(s)`)}` : ''),
        footer: 'Membres récupérés depuis le serveur',
      }));
    },
  },
  {
    name: 'stickers',
    category: 'utilities',
    description: 'Lister les stickers du serveur',
    usage: '+stickers',
    async execute(ctx) {
      const stickers = [...ctx.guild.stickers.cache.values()];
      if (!stickers.length) return ctx.info('Aucun sticker', 'Ce serveur n’a pas de sticker.');
      const lines = stickers.slice(0, 25).map((sticker) => `- **${cut(sticker.name, 50)}** ${comp.note(`· ${sticker.format ?? 'PNG'} · ${sticker.id}`)}`);
      if (stickers.length > 25) lines.push(comp.note(`et ${stickers.length - 25} autre(s) sticker(s)`));
      return ctx.reply(panel({ eyebrow: 'Stickers', title: `${stickers.length} sticker(s)`, body: lines.join('\n') }));
    },
  },
  {
    name: 'servericon',
    category: 'utilities',
    description: 'Afficher l’icône du serveur',
    usage: '+servericon',
    async execute(ctx) {
      const url = ctx.guild.iconURL({ size: 4096, extension: 'png' });
      if (!url) return ctx.fail('Aucune icône', 'Ce serveur n’a pas d’icône.');
      return sendImage(ctx, {
        eyebrow: 'Serveur',
        title: ctx.guild.name,
        fields: [{ name: 'Lien direct', value: `[image](${url})` }],
        url,
        footer: 'Icône du serveur',
      });
    },
  },
  {
    name: 'sondage',
    category: 'utilities',
    description: 'Créer un sondage avec des réactions numérotées',
    usage: '+sondage <question | option 1 | option 2 | ...>',
    async execute(ctx) {
      const raw = ctx.rawArgs.trim();
      if (!raw) return ctx.fail('Sondage vide', 'Exemple : `+sondage Meilleur plat ? | Pizza | Tacos | Sushi`.');
      const parts = raw.split(/\s*\|\s*/).map((entry) => entry.trim()).filter(Boolean);
      const question = parts.shift() || 'Sondage';
      const options = parts.slice(0, 10);
      const withOptions = options.length >= 2;
      const numbers = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣', '🔟'];
      const body = withOptions
        ? options.map((option, index) => `${numbers[index]} ${cut(option, 100)}`).join('\n')
        : `✅ Oui\n❌ Non`;
      const sent = await ctx.reply(panel({
        eyebrow: 'Sondage',
        title: cut(question, 100),
        body,
        footer: withOptions ? 'Réagis avec le numéro de ton choix' : 'Réagis avec ✅ ou ❌',
        color: COLORS.ticket,
      }));
      const emojis = withOptions ? numbers.slice(0, options.length) : ['✅', '❌'];
      for (const emoji of emojis) {
        await sent?.react?.(emoji).catch(() => null);
      }
      return null;
    },
  },
  {
    name: 'urban',
    category: 'utilities',
    description: 'Chercher une définition sur Urban Dictionary',
    usage: '+urban <terme>',
    async execute(ctx) {
      const term = ctx.rawArgs.trim();
      if (!term) return ctx.fail('Terme manquant', 'Exemple : `+urban discord`.');
      let data;
      try {
        data = await fetchJson(`https://api.urbandictionary.com/v0/define?term=${encodeURIComponent(term)}`, 9000);
      } catch (error) {
        return ctx.fail('Recherche impossible', `Urban Dictionary n’a pas répondu.\n\`\`\`${String(error.message).slice(0, 160)}\`\`\``);
      }
      const entry = data?.list?.[0];
      if (!entry) return ctx.fail('Aucune définition', `Rien trouvé pour **${cut(term, 60)}**.`);
      const clean = (value) => String(value ?? '').replace(/\[|\]/g, '').replace(/\r/g, '').trim();
      return ctx.reply(panel({
        eyebrow: 'Urban Dictionary',
        title: cut(entry.word ?? term, 90),
        body: cut(clean(entry.definition), 1000),
        fields: [
          ...(entry.example ? [{ name: 'Exemple', value: cut(clean(entry.example), 400) }] : []),
          { name: 'Votes', value: `👍 ${entry.thumbs_up ?? 0} · 👎 ${entry.thumbs_down ?? 0}` },
        ],
        footer: 'Source : Urban Dictionary · contenu communautaire',
      }));
    },
  },
  {
    name: 'quote',
    category: 'utilities',
    description: 'Citer un message du salon',
    usage: '+quote [réponse à un message]',
    async execute(ctx) {
      let target = null;
      const referenceId = ctx.message.reference?.messageId;
      if (referenceId) {
        target = await ctx.channel.messages.fetch(referenceId).catch(() => null);
      } else {
        const recent = await ctx.channel.messages.fetch({ limit: 15 }).catch(() => null);
        if (recent) {
          target = [...recent.values()].find(
            (message) => message.id !== ctx.message.id && !message.author.bot && message.content.trim(),
          ) ?? null;
        }
      }
      if (!target) return ctx.fail('Aucun message à citer', 'Réponds à un message avec `+quote`, ou écris-le après une commande dans un salon actif.');
      return ctx.reply(panel({
        eyebrow: 'Citation',
        title: `Message de ${target.author.username}`,
        body: cut(target.content, 1500),
        fields: [
          { name: 'Auteur', value: `<@${target.author.id}>` },
          { name: 'Envoyé', value: `<t:${Math.floor(target.createdTimestamp / 1000)}:R>` },
          ...(target.url ? [{ name: 'Lien', value: `[Voir le message](${target.url})` }] : []),
        ],
        footer: 'Citation du salon',
      }));
    },
  },
  {
    name: 'youtube',
    category: 'utilities',
    description: 'Chercher une vidéo sur YouTube',
    usage: '+youtube <recherche>',
    async execute(ctx) {
      const query = ctx.rawArgs.trim();
      if (!query) return ctx.fail('Recherche manquante', 'Exemple : `+youtube lofi hip hop`.');
      if (!music.ytdlpBin()) return ctx.fail('yt-dlp absent', 'La recherche YouTube a besoin de yt-dlp sur le serveur du bot.');
      let output;
      try {
        output = await music.runYtDlp([
          '--no-playlist',
          '--flat-playlist',
          '--print',
          '%(title)s|||%(duration)s|||%(webpage_url)s|||%(id)s',
          `ytsearch3:${query}`,
        ]);
      } catch (error) {
        return ctx.fail('YouTube indisponible', `YouTube a refusé la recherche.\n\`\`\`${String(error.message).slice(0, 220)}\`\`\``);
      }
      const entries = String(output)
        .split(/\r?\n/)
        .map((line) => {
          const [title, duration, url, id] = line.split('|||');
          if (!title) return null;
          const link = /^https?:\/\//i.test(url ?? '') ? url : `https://www.youtube.com/watch?v=${id ?? ''}`;
          const seconds = Number(duration);
          const time = Number.isFinite(seconds) ? `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}` : '?';
          return `- **[${cut(title, 70)}](${link})** ${comp.note(`· ${time}`)}`;
        })
        .filter(Boolean)
        .slice(0, 3);
      if (!entries.length) return ctx.fail('Aucun résultat', `Rien trouvé pour **${cut(query, 60)}**.`);
      return ctx.reply(panel({
        eyebrow: 'YouTube',
        title: `Résultats pour « ${cut(query, 60)} »`,
        body: entries.join('\n'),
        footer: 'Source : yt-dlp · +play passe par SoundCloud si YouTube bloque',
      }));
    },
  },
  {
    name: 'staff',
    category: 'utilities',
    description: 'Lister les membres du staff du serveur',
    usage: '+staff',
    async execute(ctx) {
      const members = ctx.guild.members.cache.size < ctx.guild.memberCount
        ? await ctx.guild.members.fetch().catch(() => ctx.guild.members.cache)
        : ctx.guild.members.cache;
      const staff = [...members.values()].filter((member) => {
        if (member.user.bot) return false;
        if (ctx.guild.ownerId === member.id) return true;
        return member.permissions.has('Administrator')
          || member.permissions.has('ManageGuild')
          || member.permissions.has('ManageMessages')
          || member.permissions.has('KickMembers')
          || member.permissions.has('BanMembers');
      });
      if (!staff.length) return ctx.info('Aucun staff', 'Aucun membre ne possède de permission de modération.');
      const shown = staff.slice(0, 30).map((member) => `<@${member.id}>`).join(' · ');
      return ctx.reply(panel({
        eyebrow: 'Staff',
        title: `${staff.length} membre(s)`,
        body: shown + (staff.length > 30 ? `\n${comp.note(`+ ${staff.length - 30} autre(s)`)}` : ''),
        footer: 'Membres avec permissions de modération',
      }));
    },
  },
  {
    name: 'pins',
    category: 'utilities',
    description: 'Lister les messages épinglés du salon',
    usage: '+pins',
    async execute(ctx) {
      if (typeof ctx.channel.messages?.fetchPinned !== 'function') {
        return ctx.fail('Salon incompatible', 'Ce salon ne permet pas de lire les messages épinglés.');
      }
      const pinned = await ctx.channel.messages.fetchPinned().catch(() => null);
      if (!pinned) return ctx.fail('Lecture impossible', 'Je n’ai pas accès aux messages épinglés.');
      if (!pinned.size) return ctx.info('Aucun message épinglé', 'Ce salon n’a aucun message épinglé.');
      const lines = [...pinned.values()].slice(0, 20).map((message) => {
        const text = message.content ? cut(message.content, 70) : comp.note('(sans texte)');
        return `- ${text} ${comp.note(`· <@${message.author.id}>${message.url ? ` · [lien](${message.url})` : ''}`)}`;
      });
      return ctx.reply(panel({
        eyebrow: 'Messages épinglés',
        title: `${pinned.size} épinglé(s)`,
        body: lines.join('\n') + (pinned.size > 20 ? `\n${comp.note(`+ ${pinned.size - 20} autre(s)`)}` : ''),
        footer: 'Salon actuel',
      }));
    },
  },
];

module.exports = extraTools;
