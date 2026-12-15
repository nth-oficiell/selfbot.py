'use strict';

// Outils utiles : conversions, dates, réseau, APIs publiques et texte.
const crypto = require('node:crypto');
const comp = require('../core/components');
const { COLORS } = require('../core/constants');
const { cut } = require('../core/helpers');
const { parseDuration, formatDuration, formatTimestamp } = require('../core/duration');
const kit = require('../core/extraKit');

const { panel } = kit;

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

const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz';

function parseDateInput(input) {
  const raw = String(input ?? '').trim();
  let match = raw.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/);
  let day;
  let month;
  let year;
  if (match) {
    [, day, month, year] = match;
  } else {
    match = raw.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
    if (!match) return null;
    [, year, month, day] = match;
  }
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (date.getUTCFullYear() !== Number(year) || date.getUTCMonth() !== Number(month) - 1 || date.getUTCDate() !== Number(day)) return null;
  return { date, day: Number(day), month: Number(month), year: Number(year) };
}

function cleanNumber(value) {
  return String(Number(value.toFixed(4))).replace('.', ',');
}

const UNITS = {
  km: ['longueur', 1000], m: ['longueur', 1], cm: ['longueur', 0.01], mm: ['longueur', 0.001],
  mi: ['longueur', 1609.344], mile: ['longueur', 1609.344], ft: ['longueur', 0.3048], in: ['longueur', 0.0254], pouce: ['longueur', 0.0254],
  kg: ['masse', 1], g: ['masse', 0.001], mg: ['masse', 0.000001], lb: ['masse', 0.45359237], oz: ['masse', 0.0283495],
  l: ['volume', 1], ml: ['volume', 0.001], cl: ['volume', 0.01], gal: ['volume', 3.78541],
  c: ['temperature', 0], f: ['temperature', 0], k: ['temperature', 0],
};

const WEATHER = {
  0: 'Ciel dégagé', 1: 'Plutôt dégagé', 2: 'Partiellement nuageux', 3: 'Couvert',
  45: 'Brouillard', 48: 'Brouillard givrant', 51: 'Bruine légère', 53: 'Bruine', 55: 'Forte bruine',
  61: 'Pluie faible', 63: 'Pluie', 65: 'Forte pluie', 71: 'Neige faible', 73: 'Neige', 75: 'Forte neige',
  80: 'Averses faibles', 81: 'Averses', 82: 'Fortes averses', 95: 'Orage', 96: 'Orage avec grêle', 99: 'Fort orage',
};

const CRYPTO_IDS = {
  btc: 'bitcoin', bitcoin: 'bitcoin', eth: 'ethereum', ethereum: 'ethereum', sol: 'solana', solana: 'solana',
  doge: 'dogecoin', dogecoin: 'dogecoin', xrp: 'ripple', ripple: 'ripple', bnb: 'binancecoin', binancecoin: 'binancecoin',
  ada: 'cardano', cardano: 'cardano', dot: 'polkadot', polkadot: 'polkadot', ltc: 'litecoin', litecoin: 'litecoin',
};

const HTTP_CODES = {
  200: ['OK', 'La requête a réussi.'], 201: ['Created', 'Une ressource a été créée.'], 204: ['No Content', 'Succès sans contenu renvoyé.'],
  301: ['Moved Permanently', 'La ressource a changé d’adresse définitivement.'], 302: ['Found', 'Redirection temporaire.'],
  304: ['Not Modified', 'La ressource n’a pas changé.'], 400: ['Bad Request', 'Requête mal formée.'], 401: ['Unauthorized', 'Authentification requise.'],
  403: ['Forbidden', 'Accès refusé.'], 404: ['Not Found', 'Ressource introuvable.'], 405: ['Method Not Allowed', 'Méthode HTTP non autorisée.'],
  408: ['Request Timeout', 'Le serveur a arrêté d’attendre.'], 409: ['Conflict', 'Conflit avec l’état actuel.'], 410: ['Gone', 'La ressource n’existe plus.'],
  418: ['I’m a teapot', 'Le serveur est une théière (blague HTTP).'], 429: ['Too Many Requests', 'Trop de requêtes : ralentis.'],
  500: ['Internal Server Error', 'Erreur interne du serveur.'], 501: ['Not Implemented', 'Fonction non prise en charge.'],
  502: ['Bad Gateway', 'Mauvaise passerelle.'], 503: ['Service Unavailable', 'Service indisponible.'], 504: ['Gateway Timeout', 'La passerelle a expiré.'],
};

const MORSE = {
  '.-': 'A', '-...': 'B', '-.-.': 'C', '-..': 'D', '.': 'E', '..-.': 'F', '--.': 'G', '....': 'H', '..': 'I', '.---': 'J',
  '-.-': 'K', '.-..': 'L', '--': 'M', '-.': 'N', '---': 'O', '.--.': 'P', '--.-': 'Q', '.-.': 'R', '...': 'S', '-': 'T',
  '..-': 'U', '...-': 'V', '.--': 'W', '-..-': 'X', '-.--': 'Y', '--..': 'Z', '-----': '0', '.----': '1', '..---': '2',
  '...--': '3', '....-': '4', '.....': '5', '-....': '6', '--...': '7', '---..': '8', '----.': '9', '.-.-.-': '.', '--..--': ',', '..--..': '?', '-.-.--': '!', '.----.': "'", '-..-.': '/', '-.--.': '(', '-.--.-': ')',
};

const WORDS_FOR_PASSPHRASE = ['abricot', 'avion', 'banane', 'bateau', 'bonbon', 'boussole', 'cactus', 'canard', 'cerise', 'chalet', 'citron', 'coquelicot', 'dauphin', 'dragon', 'étoile', 'fenêtre', 'flamant', 'fromage', 'girafe', 'guitare', 'hérisson', 'horloge', 'île', 'jardin', 'jungle', 'koala', 'lanterne', 'licorne', 'maison', 'mandarine', 'météore', 'montagne', 'nuage', 'océan', 'orange', 'pamplemousse', 'panda', 'parapluie', 'pingouin', 'planète', 'poisson', 'pyramide', 'renard', 'rivière', 'robot', 'sapin', 'soleil', 'tempête', 'tortue', 'train', 'tulipe', 'valise', 'volcan', 'voyage', 'zèbre'];
const PSEUDO_ADJ = ['sombre', 'rapide', 'lunaire', 'solaire', 'givré', 'rouge', 'sauvage', 'discret', 'cosmique', 'électrique', 'silencieux', 'vorace', 'magique', 'nocturne'];
const PSEUDO_NOUN = ['renard', 'loup', 'corbeau', 'dragon', 'faucon', 'lynx', 'orque', 'phénix', 'tigre', 'vipère', 'hibou', 'requin', 'panda', 'kraken'];
const LOREM = 'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in reprehenderit voluptate velit esse cillum fugiat nulla pariatur'.split(' ');

function weatherLabel(code) {
  return WEATHER[Number(code)] ?? 'Conditions inconnues';
}

async function geocode(city) {
  const data = await fetchJson(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=fr&format=json`);
  const result = data.results?.[0];
  if (!result) throw new Error('Ville introuvable');
  return { name: result.name, country: result.country, latitude: result.latitude, longitude: result.longitude };
}

function banner(ctx, title, body, fields) {
  return ctx.reply(panel({ title, body, fields }));
}

module.exports = [
  {
    name: 'baseconvert',
    category: 'utilities',
    description: 'Convertir un nombre entre bases (2 à 36)',
    usage: '+baseconvert <nombre> <base source> <base cible>',
    async execute(ctx) {
      const [raw, fromRaw, toRaw] = ctx.args;
      const from = Number.parseInt(fromRaw, 10);
      const to = Number.parseInt(toRaw, 10);
      if (!raw || !Number.isInteger(from) || !Number.isInteger(to) || from < 2 || from > 36 || to < 2 || to > 36) {
        return ctx.fail('Paramètres invalides', 'Exemple : `+baseconvert 255 10 16` (renvoie ff).');
      }
      let negative = false;
      let digits = raw.toLowerCase();
      if (digits.startsWith('-')) { negative = true; digits = digits.slice(1); }
      if (!digits || digits.length > 64) return ctx.fail('Nombre invalide', 'Le nombre doit contenir au maximum 64 chiffres.');
      let value = 0n;
      for (const char of digits) {
        const digit = DIGITS.indexOf(char);
        if (digit < 0 || digit >= from) return ctx.fail('Chiffre invalide', `Le chiffre \`${char}\` n’existe pas en base ${from}.`);
        value = value * BigInt(from) + BigInt(digit);
      }
      let output = '';
      if (value === 0n) output = '0';
      else {
        let current = value;
        while (current > 0n) {
          output = DIGITS[Number(current % BigInt(to))] + output;
          current /= BigInt(to);
        }
      }
      return banner(ctx, 'Conversion de base', `\`${negative ? '-' : ''}${raw}\` (base ${from}) = **${negative ? '-' : ''}${output}** (base ${to})`, [
        { name: 'Base source', value: `${from}` },
        { name: 'Base cible', value: `${to}` },
        { name: 'Décimal', value: `${negative ? '-' : ''}${value.toString(10)}` },
      ]);
    },
  },
  {
    name: 'rgb',
    category: 'utilities',
    description: 'Convertir une couleur entre hexadécimal et RGB',
    usage: '+rgb <#hex | r g b>',
    async execute(ctx) {
      const raw = String(ctx.rawArgs ?? '').trim();
      if (!raw) return ctx.fail('Couleur manquante', 'Exemples : `+rgb #99aab5` ou `+rgb 153 170 181`.');
      const hexMatch = raw.match(/^#?([0-9a-f]{6})$/i);
      if (hexMatch) {
        const hex = hexMatch[1];
        const value = Number.parseInt(hex, 16);
        const red = (value >> 16) & 255;
        const green = (value >> 8) & 255;
        const blue = value & 255;
        return banner(ctx, 'Conversion couleur', `\`#${hex.toUpperCase()}\` = **rgb(${red}, ${green}, ${blue})**`, [
          { name: 'Hexadécimal', value: `#${hex.toUpperCase()}` },
          { name: 'Rouge', value: `${red}` },
          { name: 'Vert', value: `${green}` },
          { name: 'Bleu', value: `${blue}` },
        ]);
      }
      const parts = raw.replace(/^rgba?\(|\)$/gi, '').split(/[\s,;/]+/).filter(Boolean).map(Number);
      if (parts.length < 3 || parts.slice(0, 3).some((value) => !Number.isInteger(value) || value < 0 || value > 255)) {
        return ctx.fail('Couleur invalide', 'Utilise `#RRGGBB` ou trois nombres entre 0 et 255.');
      }
      const [red, green, blue] = parts;
      const hex = [red, green, blue].map((value) => value.toString(16).padStart(2, '0')).join('').toUpperCase();
      return banner(ctx, 'Conversion couleur', `**rgb(${red}, ${green}, ${blue})** = \`#${hex}\``, [
        { name: 'Hexadécimal', value: `#${hex}` },
      ]);
    },
  },
  {
    name: 'unit',
    category: 'utilities',
    description: 'Convertir des unités courantes',
    usage: '+unit <valeur> <unité source> <unité cible>',
    async execute(ctx) {
      const value = Number(String(ctx.args[0] ?? '').replace(',', '.'));
      const from = (ctx.args[1] ?? '').toLowerCase();
      const to = (ctx.args[2] ?? '').toLowerCase();
      if (!Number.isFinite(value) || !UNITS[from] || !UNITS[to]) {
        return ctx.fail('Conversion invalide', 'Exemple : `+unit 10 km mi`, `+unit 70 kg lb`, `+unit 25 c f`.');
      }
      if (UNITS[from][0] !== UNITS[to][0]) return ctx.fail('Unités incompatibles', 'Les deux unités ne mesurent pas la même chose.');
      let result;
      if (UNITS[from][0] === 'temperature') {
        const celsius = from === 'c' ? value : from === 'f' ? (value - 32) * 5 / 9 : value - 273.15;
        result = to === 'c' ? celsius : to === 'f' ? celsius * 9 / 5 + 32 : celsius + 273.15;
      } else {
        result = value * UNITS[from][1] / UNITS[to][1];
      }
      return banner(ctx, 'Conversion d’unité', `**${cleanNumber(value)} ${from}** = **${cleanNumber(result)} ${to}**`);
    },
  },
  {
    name: 'duree',
    category: 'utilities',
    description: 'Convertir une durée en secondes et en texte lisible',
    usage: '+duree <durée>',
    async execute(ctx) {
      const raw = (ctx.args[0] ?? '').toLowerCase();
      if (!raw) return ctx.fail('Durée manquante', 'Exemples : `+duree 1h30m`, `+duree 2j`, `+duree 90s`.');
      const seconds = /^\d+$/.test(raw) ? Number(raw) : null;
      const ms = seconds !== null ? seconds * 1000 : parseDuration(raw);
      if (!ms || !Number.isFinite(ms) || ms < 0) return ctx.fail('Durée invalide', 'Utilise `30s`, `15m`, `2h`, `3j` ou un nombre de secondes.');
      return banner(ctx, 'Conversion de durée', `**${raw}** = ${formatDuration(ms)}`, [
        { name: 'Millisecondes', value: `${Math.round(ms)}` },
        { name: 'Secondes', value: `${Math.round(ms / 1000)}` },
        { name: 'Minutes', value: `${cleanNumber(ms / 60000)}` },
        { name: 'Heures', value: `${cleanNumber(ms / 3600000)}` },
      ]);
    },
  },
  {
    name: 'dateinfo',
    category: 'utilities',
    description: 'Afficher le jour, la semaine et le timestamp d’une date',
    usage: '+dateinfo <JJ/MM/AAAA>',
    async execute(ctx) {
      const parsed = parseDateInput(ctx.args[0]);
      if (!parsed) return ctx.fail('Date invalide', 'Format attendu : `JJ/MM/AAAA`, par exemple `+dateinfo 25/12/2026`.');
      const { date } = parsed;
      const weekday = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', timeZone: 'UTC' }).format(date);
      const start = Date.UTC(date.getUTCFullYear(), 0, 1);
      const week = Math.ceil((((date.getTime() - start) / 86400000) + new Date(start).getUTCDay() + 1) / 7);
      const days = Math.ceil((date.getTime() - Date.now()) / 86400000);
      return banner(ctx, 'Informations sur la date', `**${String(parsed.day).padStart(2, '0')}/${String(parsed.month).padStart(2, '0')}/${parsed.year}** est un **${weekday}**.`, [
        { name: 'Jour', value: weekday },
        { name: 'Semaine', value: `${week} de ${parsed.year}` },
        { name: 'Jours depuis aujourd’hui', value: `${days} jour(s)` },
        { name: 'Timestamp Discord', value: formatTimestamp(date.getTime(), 'D') },
      ]);
    },
  },
  {
    name: 'countdown',
    category: 'utilities',
    description: 'Créer un compte à rebours depuis une durée',
    usage: '+countdown <durée>',
    async execute(ctx) {
      const ms = parseDuration(ctx.args[0]);
      if (!ms || ms <= 0) return ctx.fail('Durée invalide', 'Exemples : `+countdown 1h`, `+countdown 2j 12h`.');
      const target = Date.now() + ms;
      return banner(ctx, 'Compte à rebours', `Fin dans ${formatTimestamp(target, 'R')}`, [
        { name: 'Fin', value: formatTimestamp(target, 'F') },
        { name: 'Timestamp', value: `<t:${Math.floor(target / 1000)}:R>` },
        { name: 'Copier', value: `\`<t:${Math.floor(target / 1000)}:R>\`` },
      ]);
    },
  },
  {
    name: 'caseconvert',
    category: 'utilities',
    description: 'Changer la casse et le style d’un texte',
    usage: '+caseconvert <upper|lower|title|snake|kebab|camel|pascal> <texte>',
    async execute(ctx) {
      const mode = (ctx.args[0] ?? '').toLowerCase();
      const text = ctx.args.slice(1).join(' ');
      if (!text || !mode) {
        return ctx.fail('Paramètres manquants', 'Exemple : `+caseconvert snake Mon Texte Ici` → `mon_texte_ici`.');
      }
      const words = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^A-Za-z0-9]+/).filter(Boolean);
      let result;
      if (mode === 'upper') result = text.toUpperCase();
      else if (mode === 'lower') result = text.toLowerCase();
      else if (mode === 'title') result = text.toLowerCase().replace(/(^|\s)\S/g, (char) => char.toUpperCase());
      else if (mode === 'snake') result = words.map((word) => word.toLowerCase()).join('_');
      else if (mode === 'kebab') result = words.map((word) => word.toLowerCase()).join('-');
      else if (mode === 'camel') result = words.map((word, index) => index === 0 ? word.toLowerCase() : word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()).join('');
      else if (mode === 'pascal') result = words.map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()).join('');
      else return ctx.fail('Mode inconnu', 'Modes : `upper`, `lower`, `title`, `snake`, `kebab`, `camel`, `pascal`.');
      return banner(ctx, 'Texte converti', `\`\`\`\n${cut(result, 1800)}\n\`\`\``, [{ name: 'Mode', value: mode }]);
    },
  },
  {
    name: 'slugify',
    category: 'utilities',
    description: 'Transformer un texte en slug pour URL',
    usage: '+slugify <texte>',
    async execute(ctx) {
      const text = ctx.rawArgs?.trim();
      if (!text) return ctx.fail('Texte manquant', 'Exemple : `+slugify Mon Super Article !`');
      const slug = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
      if (!slug) return ctx.fail('Slug vide', 'Le texte ne contient aucun caractère utilisable.');
      return banner(ctx, 'Slug généré', `\`${cut(slug, 1800)}\``);
    },
  },
  {
    name: 'palindrome',
    category: 'utilities',
    description: 'Vérifier si un texte est un palindrome',
    usage: '+palindrome <texte>',
    async execute(ctx) {
      const text = ctx.rawArgs?.trim();
      if (!text) return ctx.fail('Texte manquant', 'Exemple : `+palindrome Ésope reste ici, parole.`');
      const clean = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
      if (!clean) return ctx.fail('Texte invalide', 'Ajoute des lettres ou des chiffres.');
      const reversed = [...clean].reverse().join('');
      const ok = clean === reversed;
      return banner(ctx, ok ? 'Oui, c’est un palindrome' : 'Non, ce n’est pas un palindrome', `\`${cut(clean, 200)}\`${ok ? '' : `\nÀ l’envers : \`${cut(reversed, 200)}\``}`);
    },
  },
  {
    name: 'anagram',
    category: 'utilities',
    description: 'Vérifier si deux mots sont des anagrammes',
    usage: '+anagram <mot 1> <mot 2>',
    async execute(ctx) {
      const first = (ctx.args[0] ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]/g, '');
      const second = (ctx.args[1] ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]/g, '');
      if (!first || !second) return ctx.fail('Mots manquants', 'Exemple : `+anagram chien niche`.');
      const ok = [...first].sort().join('') === [...second].sort().join('');
      return banner(ctx, ok ? 'Anagrammes' : 'Pas des anagrammes', `**${ctx.args[0]}** et **${ctx.args[1]}** ${ok ? 'utilisent exactement les mêmes lettres.' : 'n’ont pas les mêmes lettres.'}`);
    },
  },
  {
    name: 'passstrength',
    category: 'utilities',
    description: 'Estimer la solidité d’un mot de passe',
    usage: '+passstrength <mot de passe>',
    async execute(ctx) {
      const password = ctx.rawArgs ?? '';
      if (!password) return ctx.fail('Mot de passe manquant', 'Exemple : `+passstrength MonMotDePasse123!` (le mot de passe n’est pas enregistré).');
      let score = Math.min(40, password.length * 3);
      if (/[a-z]/.test(password)) score += 10;
      if (/[A-Z]/.test(password)) score += 10;
      if (/\d/.test(password)) score += 10;
      if (/[^A-Za-z0-9]/.test(password)) score += 15;
      if (/(.)\1{2,}/.test(password) || /^(?:1234|azerty|qwerty|password|motdepasse|admin)/i.test(password)) score -= 20;
      score = Math.max(0, Math.min(100, score));
      const level = score >= 80 ? 'Très solide' : score >= 60 ? 'Solide' : score >= 40 ? 'Moyen' : 'Faible';
      return banner(ctx, 'Solidité du mot de passe', `Niveau : **${level}** (${score}/100)`, [
        { name: 'Longueur', value: `${password.length} caractère(s)` },
        { name: 'Majuscules', value: /[A-Z]/.test(password) ? 'Oui' : 'Non' },
        { name: 'Chiffres', value: /\d/.test(password) ? 'Oui' : 'Non' },
        { name: 'Symboles', value: /[^A-Za-z0-9]/.test(password) ? 'Oui' : 'Non' },
        { name: 'Conseil', value: score >= 80 ? 'Bon mot de passe, garde-le secret.' : 'Ajoute de la longueur, des majuscules et des symboles.' },
      ]);
    },
  },
  {
    name: 'lorem',
    category: 'utilities',
    description: 'Générer du faux texte lorem ipsum',
    usage: '+lorem [nombre de phrases]',
    async execute(ctx) {
      const count = Math.min(Math.max(Number.parseInt(ctx.args[0], 10) || 3, 1), 10);
      const sentences = [];
      for (let index = 0; index < count; index += 1) {
        const words = Array.from({ length: 8 + Math.floor(Math.random() * 8) }, () => LOREM[crypto.randomInt(LOREM.length)]);
        sentences.push(`${words[0].charAt(0).toUpperCase()}${words[0].slice(1)} ${words.slice(1).join(' ')}.`);
      }
      return banner(ctx, 'Lorem ipsum', cut(sentences.join(' '), 1800));
    },
  },
  {
    name: 'imc',
    category: 'utilities',
    description: 'Calculer l’indice de masse corporelle',
    usage: '+imc <poids en kg> <taille en cm>',
    async execute(ctx) {
      const weight = Number(String(ctx.args[0] ?? '').replace(',', '.'));
      const height = Number(String(ctx.args[1] ?? '').replace(',', '.'));
      if (!Number.isFinite(weight) || !Number.isFinite(height) || weight <= 0 || height <= 0 || height > 300) {
        return ctx.fail('Valeurs invalides', 'Exemple : `+imc 70 175`.');
      }
      const value = weight / ((height / 100) ** 2);
      const label = value < 18.5 ? 'Insuffisance pondérale' : value < 25 ? 'Corpulence normale' : value < 30 ? 'Surpoids' : 'Obésité';
      return banner(ctx, 'Indice de masse corporelle', `IMC : **${cleanNumber(value)}** · ${label}`, [
        { name: 'Poids', value: `${cleanNumber(weight)} kg` },
        { name: 'Taille', value: `${cleanNumber(height)} cm` },
        { name: 'Interprétation', value: label },
        { name: 'Note', value: 'Indice indicatif, pas un avis médical.' },
      ]);
    },
  },
  {
    name: 'moyenne',
    category: 'utilities',
    description: 'Calculer la moyenne d’une liste de nombres',
    usage: '+moyenne <nombres séparés par des espaces>',
    async execute(ctx) {
      const numbers = String(ctx.rawArgs ?? '').replace(/,/g, ' ').split(/\s+/).filter(Boolean).map(Number);
      if (!numbers.length || numbers.some((value) => !Number.isFinite(value))) return ctx.fail('Nombres invalides', 'Exemple : `+moyenne 12 15 18 9`.');
      const total = numbers.reduce((sum, value) => sum + value, 0);
      return banner(ctx, 'Moyenne', `**${cleanNumber(total / numbers.length)}**`, [
        { name: 'Somme', value: cleanNumber(total) },
        { name: 'Valeurs', value: `${numbers.length}` },
      ]);
    },
  },
  {
    name: 'somme',
    category: 'utilities',
    description: 'Additionner une liste de nombres',
    usage: '+somme <nombres séparés par des espaces>',
    async execute(ctx) {
      const numbers = String(ctx.rawArgs ?? '').replace(/,/g, ' ').split(/\s+/).filter(Boolean).map(Number);
      if (!numbers.length || numbers.some((value) => !Number.isFinite(value))) return ctx.fail('Nombres invalides', 'Exemple : `+somme 12 15 18 9`.');
      const total = numbers.reduce((sum, value) => sum + value, 0);
      return banner(ctx, 'Somme', `**${cleanNumber(total)}**`, [
        { name: 'Valeurs', value: `${numbers.length}` },
        { name: 'Détail', value: numbers.map((value) => cleanNumber(value)).join(' + ') },
      ]);
    },
  },
  {
    name: 'tri',
    category: 'utilities',
    description: 'Trier des nombres ou des mots',
    usage: '+tri <éléments séparés par des virgules>',
    async execute(ctx) {
      const items = String(ctx.rawArgs ?? '').split(/[,;|]/).map((item) => item.trim()).filter(Boolean);
      if (items.length < 2) return ctx.fail('Éléments manquants', 'Exemple : `+tri 9, 3, 1, 5` ou `+tri pomme, banane, cerise`.');
      const numbers = items.map(Number);
      const sorted = numbers.every((value) => Number.isFinite(value)) ? [...numbers].sort((a, b) => a - b) : [...items].sort((a, b) => a.localeCompare(b, 'fr'));
      return banner(ctx, 'Liste triée', `\`${cut(sorted.join(', '), 1500)}\``);
    },
  },
  {
    name: 'factorielle',
    category: 'utilities',
    description: 'Calculer la factorielle d’un nombre',
    usage: '+factorielle <nombre>',
    async execute(ctx) {
      const value = Number.parseInt(ctx.args[0], 10);
      if (!Number.isInteger(value) || value < 0 || value > 100) return ctx.fail('Nombre invalide', 'Choisis un entier entre 0 et 100.');
      let result = 1n;
      for (let index = 2n; index <= BigInt(value); index += 1n) result *= index;
      const text = result.toString(10);
      return banner(ctx, `Factorielle ${value}`, `\`\`\`\n${cut(text, 1800)}\n\`\`\``, [{ name: 'Chiffres', value: `${text.length}` }]);
    },
  },
  {
    name: 'passphrase',
    category: 'utilities',
    description: 'Générer une phrase de passe avec des mots',
    usage: '+passphrase [nombre de mots]',
    async execute(ctx) {
      const count = Math.min(Math.max(Number.parseInt(ctx.args[0], 10) || 4, 3), 10);
      const words = Array.from({ length: count }, () => WORDS_FOR_PASSPHRASE[crypto.randomInt(WORDS_FOR_PASSPHRASE.length)]);
      const number = crypto.randomInt(10, 100);
      return banner(ctx, 'Phrase de passe', `\`${words.join('-')}-${number}\``, [
        { name: 'Mots', value: `${count}` },
        { name: 'Conseil', value: 'Utilise un gestionnaire de mots de passe.' },
      ]);
    },
  },
  {
    name: 'pseudo',
    category: 'utilities',
    description: 'Générer des idées de pseudonymes',
    usage: '+pseudo',
    async execute(ctx) {
      const ideas = Array.from({ length: 5 }, () => `${PSEUDO_ADJ[crypto.randomInt(PSEUDO_ADJ.length)]}${PSEUDO_NOUN[crypto.randomInt(PSEUDO_NOUN.length)]}${crypto.randomInt(1, 1000)}`);
      return banner(ctx, 'Idées de pseudo', ideas.map((idea, index) => `**${index + 1}.** \`${idea}\``).join('\n'));
    },
  },
  {
    name: 'dns',
    category: 'utilities',
    description: 'Consulter les enregistrements DNS d’un domaine',
    usage: '+dns <domaine> [A|AAAA|MX|TXT|CNAME|NS]',
    async execute(ctx) {
      const domain = (ctx.args[0] ?? '').toLowerCase().replace(/^https?:\/\//, '').split('/')[0];
      const type = (ctx.args[1] ?? 'A').toUpperCase();
      if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(domain)) return ctx.fail('Domaine invalide', 'Exemple : `+dns example.com MX`.');
      if (!['A', 'AAAA', 'MX', 'TXT', 'CNAME', 'NS'].includes(type)) return ctx.fail('Type invalide', 'Types : `A`, `AAAA`, `MX`, `TXT`, `CNAME`, `NS`.');
      try {
        const data = await fetchJson(`https://dns.google/resolve?name=${encodeURIComponent(domain)}&type=${type}`);
        const answers = Array.isArray(data.Answer) ? data.Answer : [];
        if (!answers.length) return ctx.info('Aucun enregistrement', `Aucun enregistrement ${type} trouvé pour **${domain}**.`);
        return banner(ctx, `DNS · ${domain} (${type})`, answers.slice(0, 12).map((answer) => `- \`${cut(answer.data, 140)}\` ${comp.note(`· TTL ${answer.TTL}s`)}`).join('\n'));
      } catch (error) {
        return ctx.fail('Requête DNS impossible', `Le service DNS n’a pas répondu (${error.message}).`);
      }
    },
  },
  {
    name: 'whois',
    category: 'utilities',
    description: 'Afficher les informations d’un nom de domaine',
    usage: '+whois <domaine>',
    async execute(ctx) {
      const domain = (ctx.args[0] ?? '').toLowerCase().replace(/^https?:\/\//, '').split('/')[0];
      if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(domain)) return ctx.fail('Domaine invalide', 'Exemple : `+whois example.com`.');
      try {
        const data = await fetchJson(`https://rdap.org/domain/${encodeURIComponent(domain)}`, 12000);
        const events = Object.fromEntries((data.events ?? []).map((event) => [event.eventAction, event.eventDate]));
        const registrar = (data.entities ?? []).find((entity) => (entity.roles ?? []).includes('registrar'));
        const name = registrar?.vcardArray?.[1]?.find?.((entry) => entry[0] === 'fn')?.[3] ?? 'Inconnu';
        return banner(ctx, `WHOIS · ${data.ldhName ?? domain}`, 'Informations d’enregistrement du domaine', [
          { name: 'Registraire', value: cut(name, 200) },
          { name: 'Créé', value: events.registration ? formatTimestamp(Date.parse(events.registration), 'D') : 'Inconnu' },
          { name: 'Expire', value: events.expiration ? formatTimestamp(Date.parse(events.expiration), 'D') : 'Inconnu' },
          { name: 'Statuts', value: cut((data.status ?? []).join(', ') || 'Inconnu', 400) },
        ]);
      } catch (error) {
        return ctx.fail('Recherche WHOIS impossible', `Aucune information trouvée pour **${domain}** (${error.message}).`);
      }
    },
  },
  {
    name: 'http',
    category: 'utilities',
    description: 'Expliquer un code de statut HTTP',
    usage: '+http <code>',
    async execute(ctx) {
      const code = Number.parseInt(ctx.args[0], 10);
      if (!Number.isInteger(code) || code < 100 || code > 599) return ctx.fail('Code invalide', 'Donne un code HTTP entre 100 et 599, par exemple `+http 404`.');
      const entry = HTTP_CODES[code];
      const range = code < 200 ? 'Information' : code < 300 ? 'Succès' : code < 400 ? 'Redirection' : code < 500 ? 'Erreur client' : 'Erreur serveur';
      return banner(ctx, `HTTP ${code}`, entry ? `**${entry[0]}** — ${entry[1]}` : `Code de la famille **${range}**.`, [
        { name: 'Famille', value: range },
        { name: 'Signification', value: entry ? entry[0] : 'Code non détaillé' },
      ]);
    },
  },
  {
    name: 'urlinfo',
    category: 'utilities',
    description: 'Vérifier le statut et les en-têtes d’une URL',
    usage: '+urlinfo <lien>',
    async execute(ctx) {
      const url = (ctx.args[0] ?? '').trim();
      if (!/^https?:\/\//i.test(url)) return ctx.fail('Lien invalide', 'Donne un lien complet commençant par `http://` ou `https://`.');
      try {
        const response = await fetchWithTimeout(url, { method: 'GET', redirect: 'follow' }, 10000);
        await response.body?.cancel?.().catch(() => null);
        return banner(ctx, 'Informations sur le lien', `Statut : **${response.status} ${response.statusText ?? ''}**`, [
          { name: 'URL finale', value: cut(response.url || url, 300) },
          { name: 'Type', value: cut(response.headers.get('content-type') ?? 'Inconnu', 120) },
          { name: 'Serveur', value: cut(response.headers.get('server') ?? 'Inconnu', 120) },
          { name: 'Taille', value: response.headers.get('content-length') ? `${response.headers.get('content-length')} octets` : 'Inconnue' },
        ]);
      } catch (error) {
        return ctx.fail('Lien injoignable', `Impossible de contacter ce lien (${error.message}).`);
      }
    },
  },
  {
    name: 'favicon',
    category: 'utilities',
    description: 'Afficher le favicon d’un site web',
    usage: '+favicon <domaine>',
    async execute(ctx) {
      const domain = (ctx.args[0] ?? '').trim().replace(/^https?:\/\//i, '').split('/')[0];
      if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(domain)) return ctx.fail('Domaine invalide', 'Exemple : `+favicon github.com`.');
      const url = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`;
      return kit.replyImage(ctx, {
        title: `Favicon · ${domain}`,
        body: `Icône du site **${domain}**.`,
        url,
        footer: 'Service de favicons Google',
      });
    },
  },
  {
    name: 'forecast',
    category: 'utilities',
    description: 'Afficher la météo prévue sur trois jours',
    usage: '+forecast <ville>',
    async execute(ctx) {
      const city = ctx.rawArgs?.trim();
      if (!city) return ctx.fail('Ville manquante', 'Exemple : `+forecast Paris`.');
      try {
        const place = await geocode(city);
        const data = await fetchJson(`https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=3`);
        const daily = data.daily;
        const fields = daily.time.slice(0, 3).map((date, index) => ({
          name: date,
          value: `${weatherLabel(daily.weather_code[index])} · min ${Math.round(daily.temperature_2m_min[index])}°C · max ${Math.round(daily.temperature_2m_max[index])}°C · pluie ${daily.precipitation_probability_max?.[index] ?? 0}%`,
        }));
        return banner(ctx, `Prévisions · ${place.name}`, `${place.country ?? ''}`, fields);
      } catch (error) {
        return ctx.fail('Prévisions indisponibles', `Impossible de charger la météo de **${cut(city, 60)}** (${error.message}).`);
      }
    },
  },
  {
    name: 'sun',
    category: 'utilities',
    description: 'Afficher l’heure du lever et du coucher du soleil',
    usage: '+sun <ville>',
    async execute(ctx) {
      const city = ctx.rawArgs?.trim();
      if (!city) return ctx.fail('Ville manquante', 'Exemple : `+sun Lyon`.');
      try {
        const place = await geocode(city);
        const data = await fetchJson(`https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&daily=sunrise,sunset&timezone=auto&forecast_days=1`);
        const sunrise = String(data.daily?.sunrise?.[0] ?? '').slice(11, 16) || 'Inconnu';
        const sunset = String(data.daily?.sunset?.[0] ?? '').slice(11, 16) || 'Inconnu';
        return banner(ctx, `Soleil · ${place.name}`, `Lever : **${sunrise}** · Coucher : **${sunset}**`, [
          { name: 'Levé', value: sunrise },
          { name: 'Couché', value: sunset },
          { name: 'Fuseau', value: data.timezone ?? 'Local' },
        ]);
      } catch (error) {
        return ctx.fail('Soleil indisponible', `Impossible de trouver **${cut(city, 60)}** (${error.message}).`);
      }
    },
  },
  {
    name: 'airquality',
    category: 'utilities',
    description: 'Afficher la qualité de l’air d’une ville',
    usage: '+airquality <ville>',
    async execute(ctx) {
      const city = ctx.rawArgs?.trim();
      if (!city) return ctx.fail('Ville manquante', 'Exemple : `+airquality Paris`.');
      try {
        const place = await geocode(city);
        const data = await fetchJson(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${place.latitude}&longitude=${place.longitude}&current=pm10,pm2_5,european_aqi&timezone=auto`);
        const current = data.current ?? {};
        const aqi = Number(current.european_aqi);
        const label = !Number.isFinite(aqi) ? 'Inconnue' : aqi <= 20 ? 'Bonne' : aqi <= 40 ? 'Moyenne' : aqi <= 60 ? 'Dégradée' : aqi <= 80 ? 'Mauvaise' : 'Très mauvaise';
        return banner(ctx, `Qualité de l’air · ${place.name}`, `Indice européen : **${Number.isFinite(aqi) ? Math.round(aqi) : '—'}** · ${label}`, [
          { name: 'PM2.5', value: `${current.pm2_5 ?? '—'} µg/m³` },
          { name: 'PM10', value: `${current.pm10 ?? '—'} µg/m³` },
        ]);
      } catch (error) {
        return ctx.fail('Qualité de l’air indisponible', `Impossible de charger les données de **${cut(city, 60)}** (${error.message}).`);
      }
    },
  },
  {
    name: 'crypto',
    category: 'utilities',
    description: 'Afficher le prix d’une cryptomonnaie',
    usage: '+crypto <btc|eth|sol|doge|xrp|bnb|ada|dot|ltc>',
    async execute(ctx) {
      const key = (ctx.args[0] ?? '').toLowerCase();
      const id = CRYPTO_IDS[key];
      if (!id) return ctx.fail('Crypto inconnue', `Choix : ${[...new Set(Object.keys(CRYPTO_IDS))].slice(0, 8).join(', ')}.`);
      try {
        const data = await fetchJson(`https://api.coingecko.com/api/v3/simple/price?ids=${id}&vs_currencies=eur,usd`);
        const price = data[id];
        if (!price) return ctx.fail('Prix introuvable', 'Aucune donnée pour cette cryptomonnaie.');
        return banner(ctx, `Cours · ${id}`, `**${key.toUpperCase()}**`, [
          { name: 'Euro', value: `${price.eur ?? '—'} €` },
          { name: 'Dollar', value: `${price.usd ?? '—'} $` },
        ]);
      } catch (error) {
        return ctx.fail('Cours indisponible', `Le service de cours n’a pas répondu (${error.message}).`);
      }
    },
  },
  {
    name: 'taux',
    category: 'utilities',
    description: 'Convertir un montant entre deux devises',
    usage: '+taux <montant> <devise source> <devise cible>',
    async execute(ctx) {
      const amount = Number(String(ctx.args[0] ?? '1').replace(',', '.'));
      const from = (ctx.args[1] ?? 'EUR').toUpperCase();
      const to = (ctx.args[2] ?? 'USD').toUpperCase();
      if (!Number.isFinite(amount) || amount < 0 || !/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to)) {
        return ctx.fail('Paramètres invalides', 'Exemple : `+taux 100 EUR USD`.');
      }
      if (from === to) return ctx.fail('Devises identiques', 'Choisis deux devises différentes.');
      try {
        const data = await fetchJson(`https://api.frankfurter.app/latest?amount=${amount}&from=${from}&to=${to}`);
        const result = data.rates?.[to];
        if (!result) return ctx.fail('Taux introuvable', `Impossible de convertir ${from} vers ${to}.`);
        return banner(ctx, 'Conversion de devises', `**${cleanNumber(amount)} ${from}** = **${cleanNumber(result)} ${to}**`, [
          { name: 'Date', value: data.date ?? 'Aujourd’hui' },
          { name: 'Source', value: 'Banque centrale européenne' },
        ]);
      } catch (error) {
        return ctx.fail('Taux indisponible', `Le service de change n’a pas répondu (${error.message}).`);
      }
    },
  },
  {
    name: 'minecraft',
    category: 'utilities',
    description: 'Afficher l’état d’un serveur Minecraft',
    usage: '+minecraft <adresse du serveur>',
    async execute(ctx) {
      const host = (ctx.args[0] ?? '').trim().replace(/^https?:\/\//i, '').split('/')[0];
      if (!host || !/^[a-z0-9._:-]+$/i.test(host)) return ctx.fail('Adresse invalide', 'Exemple : `+minecraft play.hypixel.net`.');
      try {
        const data = await fetchJson(`https://api.mcsrvstat.us/3/${encodeURIComponent(host)}`, 10000);
        if (!data.online) return ctx.info('Serveur hors ligne', `**${host}** ne répond pas.`);
        return banner(ctx, `Minecraft · ${host}`, `Le serveur est **en ligne**.`, [
          { name: 'Version', value: cut(data.version ?? 'Inconnue', 80) },
          { name: 'Joueurs', value: `${data.players?.online ?? 0} / ${data.players?.max ?? '?'}` },
          { name: 'Description', value: cut((data.motd?.clean ?? []).join(' '), 300) || 'Aucune' },
        ]);
      } catch (error) {
        return ctx.fail('Serveur introuvable', `Impossible d’interroger **${host}** (${error.message}).`);
      }
    },
  },
  {
    name: 'githubuser',
    category: 'utilities',
    description: 'Afficher le profil GitHub d’un utilisateur',
    usage: '+githubuser <pseudo>',
    async execute(ctx) {
      const username = (ctx.args[0] ?? '').trim();
      if (!/^[a-z0-9-]{1,39}$/i.test(username)) return ctx.fail('Pseudo invalide', 'Exemple : `+githubuser octocat`.');
      try {
        const data = await fetchJson(`https://api.github.com/users/${encodeURIComponent(username)}`);
        return banner(ctx, `GitHub · ${data.login}`, cut(data.name ?? data.login, 100), [
          { name: 'Dépôts publics', value: `${data.public_repos ?? 0}` },
          { name: 'Abonnés', value: `${data.followers ?? 0}` },
          { name: 'Bio', value: cut(data.bio ?? 'Aucune biographie', 300) },
          { name: 'Lien', value: data.html_url ? `[Ouvrir le profil](${data.html_url})` : 'Indisponible' },
        ]);
      } catch {
        return ctx.fail('Profil introuvable', `Aucun utilisateur GitHub nommé **${cut(username, 40)}**.`);
      }
    },
  },
  {
    name: 'githubsearch',
    category: 'utilities',
    description: 'Rechercher les dépôts GitHub les plus étoilés',
    usage: '+githubsearch <recherche>',
    async execute(ctx) {
      const query = ctx.rawArgs?.trim();
      if (!query) return ctx.fail('Recherche vide', 'Exemple : `+githubsearch discord bot`.');
      try {
        const data = await fetchJson(`https://api.github.com/search/repositories?q=${encodeURIComponent(query)}&sort=stars&order=desc&per_page=5`, 10000);
        const items = data.items ?? [];
        if (!items.length) return ctx.info('Aucun dépôt', `Aucun résultat pour **${cut(query, 60)}**.`);
        return banner(ctx, 'Recherche GitHub', items.map((repo, index) => `**${index + 1}. [${cut(repo.full_name, 70)}](${repo.html_url})** ${comp.note(`· ${repo.stargazers_count ?? 0} étoile(s)${repo.language ? ` · ${repo.language}` : ''}`)}${repo.description ? `\n${cut(repo.description, 120)}` : ''}`).join('\n'));
      } catch (error) {
        return ctx.fail('Recherche impossible', `GitHub n’a pas répondu (${error.message}).`);
      }
    },
  },
  {
    name: 'npmsearch',
    category: 'utilities',
    description: 'Rechercher des paquets npm',
    usage: '+npmsearch <recherche>',
    async execute(ctx) {
      const query = ctx.rawArgs?.trim();
      if (!query) return ctx.fail('Recherche vide', 'Exemple : `+npmsearch discord.js`.');
      try {
        const data = await fetchJson(`https://registry.npmjs.org/-/v1/search?text=${encodeURIComponent(query)}&size=5`);
        const objects = data.objects ?? [];
        if (!objects.length) return ctx.info('Aucun paquet', `Aucun résultat pour **${cut(query, 60)}**.`);
        return banner(ctx, 'Recherche npm', objects.map((item, index) => `**${index + 1}. ${item.package?.name}** ${comp.note(`· v${item.package?.version ?? '?'}`)}\n${cut(item.package?.description ?? 'Sans description', 140)}`).join('\n'));
      } catch (error) {
        return ctx.fail('Recherche impossible', `Le registre npm n’a pas répondu (${error.message}).`);
      }
    },
  },
  {
    name: 'pypi',
    category: 'utilities',
    description: 'Afficher les informations d’un paquet Python',
    usage: '+pypi <paquet>',
    async execute(ctx) {
      const name = (ctx.args[0] ?? '').trim();
      if (!name) return ctx.fail('Nom manquant', 'Exemple : `+pypi requests`.');
      try {
        const data = await fetchJson(`https://pypi.org/pypi/${encodeURIComponent(name)}/json`);
        const info = data.info ?? {};
        return banner(ctx, `PyPI · ${info.name ?? name}`, cut(info.summary ?? 'Sans description', 400), [
          { name: 'Version', value: `${info.version ?? '?'}` },
          { name: 'Auteur', value: cut(info.author ?? 'Inconnu', 100) },
          { name: 'Licence', value: cut(info.license ?? 'Inconnue', 100) },
          { name: 'Lien', value: info.package_url ? `[Ouvrir sur PyPI](${info.package_url})` : 'Indisponible' },
        ]);
      } catch {
        return ctx.fail('Paquet introuvable', `Aucun paquet PyPI nommé **${cut(name, 50)}**.`);
      }
    },
  },
  {
    name: 'unicode',
    category: 'utilities',
    description: 'Afficher les codes Unicode d’un texte',
    usage: '+unicode <texte>',
    async execute(ctx) {
      const text = [...(ctx.rawArgs?.trim() ?? '')].slice(0, 8);
      if (!text.length) return ctx.fail('Texte manquant', 'Exemple : `+unicode été`.');
      const lines = text.map((char) => {
        const code = char.codePointAt(0);
        const bytes = Buffer.from(char, 'utf8').toString('hex').toUpperCase().match(/../g).join(' ');
        return `- \`${char}\` : **U+${code.toString(16).toUpperCase().padStart(4, '0')}** (${code}) ${comp.note(`· UTF-8 ${bytes}`)}`;
      });
      return banner(ctx, 'Codes Unicode', lines.join('\n'));
    },
  },
  {
    name: 'unmorse',
    category: 'utilities',
    description: 'Décoder un message en code Morse',
    usage: '+unmorse <code Morse>',
    async execute(ctx) {
      const raw = ctx.rawArgs?.trim();
      if (!raw) return ctx.fail('Code manquant', 'Exemple : `+unmorse ... --- ...` (SOS).');
      const tokens = raw.split(/\s+/).filter(Boolean);
      let output = '';
      for (const token of tokens) {
        if (token === '/' || token === '|') { output += ' '; continue; }
        const letter = MORSE[token];
        if (!letter) return ctx.fail('Code Morse invalide', `Le groupe \`${cut(token, 20)}\` n’est pas reconnu.`);
        output += letter;
      }
      return banner(ctx, 'Morse décodé', `\`\`\`\n${cut(output.trim(), 1500)}\n\`\`\``);
    },
  },
  {
    name: 'topmots',
    category: 'utilities',
    description: 'Compter les mots les plus fréquents d’un texte',
    usage: '+topmots <texte>',
    async execute(ctx) {
      const text = ctx.rawArgs?.trim();
      if (!text) return ctx.fail('Texte manquant', 'Donne un texte à analyser.');
      const words = text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/[a-z0-9]{3,}/g) ?? [];
      if (!words.length) return ctx.fail('Aucun mot', 'Le texte doit contenir des mots de trois lettres ou plus.');
      const counts = {};
      for (const word of words) counts[word] = (counts[word] ?? 0) + 1;
      const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 10);
      return banner(ctx, 'Mots les plus fréquents', top.map(([word, count], index) => `**${index + 1}.** \`${word}\` — ${count} fois`).join('\n'), [
        { name: 'Total de mots', value: `${words.length}` },
        { name: 'Mots différents', value: `${Object.keys(counts).length}` },
      ]);
    },
  },
  {
    name: 'cidr',
    category: 'utilities',
    description: 'Calculer les informations d’un réseau IPv4 CIDR',
    usage: '+cidr <adresse/prefixe>',
    async execute(ctx) {
      const match = String(ctx.args[0] ?? '').match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\/(\d{1,2})$/);
      if (!match) return ctx.fail('Format invalide', 'Exemple : `+cidr 192.168.1.10/24`.');
      const octets = match.slice(1, 5).map(Number);
      const prefix = Number(match[5]);
      if (octets.some((value) => value > 255) || prefix > 32) return ctx.fail('Adresse invalide', 'Chaque octet doit être entre 0 et 255, le préfixe entre 0 et 32.');
      const ip = ((octets[0] << 24) | (octets[1] << 16) | (octets[2] << 8) | octets[3]) >>> 0;
      const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
      const network = (ip & mask) >>> 0;
      const broadcast = (network | (~mask >>> 0)) >>> 0;
      const toIp = (value) => [24, 16, 8, 0].map((shift) => (value >>> shift) & 255).join('.');
      const hosts = prefix >= 31 ? (prefix === 32 ? 1 : 2) : Math.max(0, (2 ** (32 - prefix)) - 2);
      return banner(ctx, 'Réseau IPv4', `**${toIp(network)}/${prefix}**`, [
        { name: 'Adresse', value: toIp(ip) },
        { name: 'Masque', value: toIp(mask) },
        { name: 'Réseau', value: toIp(network) },
        { name: 'Diffusion', value: toIp(broadcast) },
        { name: 'Hôtes utilisables', value: `${hosts}` },
      ]);
    },
  },
  {
    name: 'palette',
    category: 'utilities',
    description: 'Générer une palette de couleurs harmonieuses',
    usage: '+palette <#RRGGBB>',
    async execute(ctx) {
      const match = String(ctx.args[0] ?? '').match(/^#?([0-9a-f]{6})$/i);
      if (!match) return ctx.fail('Couleur invalide', 'Exemple : `+palette #7c3aed`.');
      const value = Number.parseInt(match[1], 16);
      const r = (value >> 16) & 255;
      const g = (value >> 8) & 255;
      const b = value & 255;
      const shift = (amount) => {
        const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
        const rr = clamp(r + amount).toString(16).padStart(2, '0');
        const gg = clamp(g + amount).toString(16).padStart(2, '0');
        const bb = clamp(b + amount).toString(16).padStart(2, '0');
        return `#${rr}${gg}${bb}`.toUpperCase();
      };
      const hex = (rr, gg, bb) => `#${[rr, gg, bb].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
      return banner(ctx, 'Palette de couleurs', `Base : \`#${match[1].toUpperCase()}\``, [
        { name: 'Base', value: `\`#${match[1].toUpperCase()}\`` },
        { name: 'Plus clair', value: `\`${shift(40)}\`` },
        { name: 'Plus foncé', value: `\`${shift(-40)}\`` },
        { name: 'Complémentaire', value: `\`${hex(255 - r, 255 - g, 255 - b)}\`` },
        { name: 'Gris équivalent', value: `\`${hex((r + g + b) / 3, (r + g + b) / 3, (r + g + b) / 3)}\`` },
      ]);
    },
  },
  {
    name: 'json',
    category: 'utilities',
    description: 'Valider et formater un texte JSON',
    usage: '+json <texte JSON>',
    async execute(ctx) {
      const raw = ctx.rawArgs?.trim();
      if (!raw) return ctx.fail('JSON manquant', 'Exemple : `+json {"nom":"Vortex","actif":true}`');
      if (raw.length > 10000) return ctx.fail('JSON trop long', 'Limite : 10 000 caractères.');
      try {
        const parsed = JSON.parse(raw);
        const formatted = JSON.stringify(parsed, null, 2);
        return banner(ctx, 'JSON valide', `\`\`\`json\n${cut(formatted, 1800)}\n\`\`\``, [
          { name: 'Type', value: Array.isArray(parsed) ? 'Tableau' : typeof parsed },
          { name: 'Taille formatée', value: `${formatted.length} caractère(s)` },
        ]);
      } catch (error) {
        return ctx.fail('JSON invalide', `Erreur de lecture : ${cut(error.message, 300)}`);
      }
    },
  },
  {
    name: 'regex',
    category: 'utilities',
    description: 'Tester une expression régulière sur un texte',
    usage: '+regex <expression> | <texte>',
    async execute(ctx) {
      const raw = String(ctx.rawArgs ?? '');
      const separator = raw.indexOf('|');
      if (separator < 0) return ctx.fail('Format invalide', 'Exemple : `+regex \\d+ | J’ai 42 pommes`.');
      const pattern = raw.slice(0, separator).trim();
      const text = raw.slice(separator + 1).trim();
      if (!pattern || !text) return ctx.fail('Paramètres manquants', 'Donne une expression puis le texte après `|`.');
      if (pattern.length > 200) return ctx.fail('Expression trop longue', 'Limite : 200 caractères.');
      try {
        const regex = new RegExp(pattern, 'g');
        const matches = [...text.matchAll(regex)].slice(0, 20);
        if (!matches.length) return ctx.info('Aucune correspondance', `L’expression \`${cut(pattern, 120)}\` ne correspond pas au texte.`);
        return banner(ctx, 'Résultat regex', matches.map((match, index) => `${index + 1}. \`${cut(match[0], 100)}\` ${comp.note(`· position ${match.index}`)}`).join('\n'), [
          { name: 'Correspondances', value: `${matches.length}` },
        ]);
      } catch (error) {
        return ctx.fail('Expression invalide', `Erreur de syntaxe : ${cut(error.message, 300)}`);
      }
    },
  },
];
