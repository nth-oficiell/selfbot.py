'use strict';

// Jeux et divertissement : devinettes, tirages, cartes, texte décalé, images.
const comp = require('../core/components');
const { COLORS } = require('../core/constants');
const { cut } = require('../core/helpers');
const kit = require('../core/extraKit');

const { panel } = kit;

function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function shuffle(list) {
  const copy = [...list];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const target = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[target]] = [copy[target], copy[index]];
  }
  return copy;
}

async function fetchJson(url, ms = 8000) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(ms),
    headers: { 'User-Agent': 'VORTEX-AGENT', Accept: 'application/json' },
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

async function sendImage(ctx, { title, body, url }) {
  return kit.replyImage(ctx, { title, body, url, footer: 'Image aléatoire' });
}

const TRIVIA = [
  { q: 'Quelle est la capitale de l’Australie ?', options: ['Sydney', 'Melbourne', 'Canberra', 'Perth'], answer: 2 },
  { q: 'Combien de joueurs compte une équipe de football sur le terrain ?', options: ['9', '10', '11', '12'], answer: 2 },
  { q: 'Quel est le plus grand océan du monde ?', options: ['Atlantique', 'Indien', 'Arctique', 'Pacifique'], answer: 3 },
  { q: 'Qui a peint La Joconde ?', options: ['Michel-Ange', 'Léonard de Vinci', 'Raphaël', 'Van Gogh'], answer: 1 },
  { q: 'Quelle planète est surnommée la planète rouge ?', options: ['Vénus', 'Mars', 'Jupiter', 'Mercure'], answer: 1 },
  { q: 'Combien de côtés a un hexagone ?', options: ['5', '6', '7', '8'], answer: 1 },
  { q: 'Quel est le symbole chimique de l’or ?', options: ['Ag', 'Au', 'Or', 'Fe'], answer: 1 },
  { q: 'En quelle année l’homme a-t-il marché sur la Lune pour la première fois ?', options: ['1965', '1969', '1972', '1961'], answer: 1 },
  { q: 'Quel animal est le plus rapide du monde terrestre ?', options: ['Lion', 'Guépard', 'Cheval', 'Autruche'], answer: 1 },
  { q: 'Combien de minutes compte une journée ?', options: ['1200', '1440', '1600', '1480'], answer: 1 },
];

const RIDDLES = [
  ['Plus j’en prends, plus j’en laisse. Qui suis-je ?', 'Les pas'],
  ['J’ai des villes, mais pas de maisons ; des forêts, mais pas d’arbres ; des rivières, mais pas d’eau. Qui suis-je ?', 'Une carte'],
  ['Plus tu me Prends, plus tu me laisses derrière toi. Qui suis-je ?', 'Les empreintes de pas'],
  ['Je parle sans bouche et j’entends sans oreilles. Qui suis-je ?', 'Un écho'],
  ['Je vole sans ailes et je pleure sans yeux. Qui suis-je ?', 'Un nuage'],
  ['Qu’est-ce qui vient de nuit sans être appelé et repart de jour sans être volé ?', 'Le sommeil'],
];

const WORDS = [
  ['abyssale', 'Qui est très profond, sans fond.'],
  ['acolyte', 'Compagnon fidèle dans une tâche.'],
  ['alacrité', 'Empressement joyeux à agir.'],
  ['amalgame', 'Mélange de choses différentes.'],
  ['badin', 'Léger, enjoué, peu sérieux.'],
  ['candide', 'Pur, naïf, sans détour.'],
  ['diaphane', 'Qui laisse passer la lumière.'],
  ['éphémère', 'Qui ne dure qu’un court moment.'],
  ['faste', 'Qui manifeste la richesse et le luxe.'],
  ['florilège', 'Recueil de morceaux choisis.'],
  ['gambade', 'Saut joyeux et léger.'],
  ['hétaïre', 'Courtisane de la Grèce antique.'],
  ['ineffable', 'Qui ne peut pas être exprimé.'],
  ['limpide', 'Clair et facile à comprendre.'],
  ['mélopée', 'Chant mélodieux et monotone.'],
  ['nébuleux', 'Vague, incertain, difficile à saisir.'],
  ['obsidienne', 'Roche volcanique noire et vitreuse.'],
  ['pérenne', 'Qui dure toujours ou très longtemps.'],
  ['quintessence', 'Le meilleur, l’essence d’une chose.'],
  ['sibyllin', 'Obscur, énigmatique.'],
  ['taciturne', 'Qui parle très peu.'],
  ['ubiquité', 'Capacité d’être partout à la fois.'],
  ['vaticiner', 'Prédire l’avenir de façon confuse.'],
  ['zénith', 'Point le plus haut dans le ciel.'],
];

const HOROSCOPE = {
  belier: ['Bélier', 'Osiris fait souffler un vent de courage : lance ton projet ce matin.', 'Mercure bouscule ta patience : respire avant de répondre.', 'Une opportunité frappe à ta porte. Réponds avant le troisième café.'],
  taureau: ['Taureau', 'L’argent vague et la gourmandise te guettent : choisis le plat du jour.', 'Un vieux projet revient. Cette fois, termine-le.', 'La Lune calme les esprits : parfait pour une discussion calme.'],
  gemeaux: ['Gémeaux', 'Ta langue fourchera moins vite que les idées des autres.', 'Un message oublié réapparaît. Lis-le avant de cliquer.', 'Les étoiles aiment bavarder : écoute autant que tu parles.'],
  cancer: ['Cancer', 'Ton intuition est au top : fais confiance à ton premier choix.', 'Un proche aura besoin de toi. Sois présent sans trop en faire.', 'La journée est parfaite pour ranger ce que tu repousses.'],
  lion: ['Lion', 'Le charisme est de sortie : utilise-le pour de bon.', 'Un détail échappe à ta vue. Relis une fois de plus.', 'Les applaudissements arrivent, mais garde la tête froide.'],
  vierge: ['Vierge', 'Ton sens du détail sauve la journée. Encore une fois.', 'Trop de perfection tue le temps. Accepte le “assez bien”.', 'Une liste de tâches rapetisse plus vite que prévu.'],
  balance: ['Balance', 'Un choix difficile se simplifie si tu arrêtes d’hésiter.', 'L’harmonie revient dans le salon : profites-en.', 'Évite de vouloir plaire à tout le monde aujourd’hui.'],
  scorpion: ['Scorpion', 'Ton regard perçant repère le mensonge avant le mot suivant.', 'Un secret pourrait s’échapper. Sois prudent.', 'La détermination est là : canalise-la sans blesser.'],
  sagittaire: ['Sagittaire', 'L’envie d’ailleurs est forte : prévois un petit voyage ou une nouvelle activité.', 'Une blague de trop ? Vérifie que tout le monde rit.', 'La chance sourira à qui ose cliquer en premier.'],
  capricorne: ['Capricorne', 'Le travail paie aujourd’hui, mais pas au point de tout oublier.', 'Une responsabilité en plus arrive : négocie ton temps.', 'Les étoiles récompensent la régularité.'],
  verseau: ['Verseau', 'Une idée étrange devient brillante : note-la avant de l’oublier.', 'Ton originalité pourrait surprendre même toi.', 'Le réseau sourit : un contact utile se présente.'],
  poissons: ['Poissons', 'Ton imagination déborde : canalise-la dans un projet concret.', 'Un rêve étrange cache peut-être une solution.', 'La sensibilité est une force, pas un défaut.'],
};

const LUCK_COLORS = ['rouge', 'orange', 'jaune', 'vert', 'bleu', 'violet', 'rose', 'gris'];
const MOTIVATION = [
  'Le seul mauvais essai est celui que tu ne fais pas.',
  'Commence petit, finis grand.',
  'La discipline bat le talent quand le talent ne travaille pas.',
  'Un pas par jour vaut mieux qu’un sprint oublié.',
  'Tu n’as pas besoin d’être parfait pour être utile.',
  'Les excuses sont confortables, les résultats aussi.',
  'Tombe sept fois, relève-toi huit.',
  'Fais-le même si personne ne regarde.',
];
const PARANOIA = [
  'Qui est le plus susceptible de lire les messages en douce ?',
  'Qui est le plus susceptible de se perdre dans son propre quartier ?',
  'Qui est le plus susceptible de parler à un inconnu pendant une heure ?',
  'Qui est le plus susceptible d’oublier son téléphone dans le frigo ?',
  'Qui est le plus susceptible de dormir devant un film qu’il a choisi ?',
  'Qui est le plus susceptible de devenir célèbre pour une raison absurde ?',
  'Qui est le plus susceptible de manger les dernières frites ?',
];
const CONVERSATION = [
  'Quel est le meilleur conseil qu’on ne t’a jamais donné ?',
  'Si tu pouvais dîner avec n’importe qui, ce serait qui et pourquoi ?',
  'Quelle est la chose la plus étrange que tu aies vue en public ?',
  'Quel film tu peux revoir dix fois sans te lasser ?',
  'Si tu avais une journée entière sans obligations, tu ferais quoi ?',
];
const DEBATE = [
  'Faut-il supprimer les notes à l’école ?',
  'Le télétravail est-il meilleur que le bureau ?',
  'Les jeux vidéo sont-ils un art ?',
  'Faut-il interdire le téléphone avant 16 ans ?',
  'Les chats sont-ils plus intelligents que les chiens ?',
];
const CHALLENGES = [
  'Écris un poème de quatre lignes sur le dernier message du salon.',
  'Parle sans utiliser la lettre « e » pendant cinq minutes.',
  'Envoie un compliment sincère à trois membres différents.',
  'Décris ta journée comme une bande-annonce de film.',
  'Raconte une blague sans rire avant la fin.',
  'Invite quelqu’un à jouer à ton jeu préféré.',
];
const TRUTHS = [
  'Quelle est ta plus grande peur irrationnelle ?',
  'Quel est le mensonge le plus inoffensif que tu aies raconté ?',
  'Quelle est la dernière chose qui t’a fait pleurer de rire ?',
  'Quel est ton pire souvenir de cantine ?',
  'Qui dans ce serveur te ressemble le plus ?',
];
const DARES = [
  'Change ton pseudo en un mot ridicule pendant une heure.',
  'Envoie un emoji aléatoire sans explication.',
  'Fais un compliment exagéré à la prochaine personne qui parle.',
  'Écris le prochain message entièrement en majuscules.',
  'Raconte une anecdote gênante mais légère.',
];
const TAROT = [
  ['Le Mat', 'Nouveau départ, spontanéité, prise de risque.'],
  ['Le Bateleur', 'Créativité, talent, début prometteur.'],
  ['La Papesse', 'Intuition, savoir caché, patience.'],
  ["L'Impératrice", 'Abondance, créativité, confort.'],
  ["L'Empereur", 'Structure, autorité, stabilité.'],
  ['Le Pape', 'Conseil, tradition, transmission.'],
  ["L'Amoureux", 'Choix, union, harmonie.'],
  ['Le Chariot', 'Victoire, maîtrise, avancée.'],
  ['La Justice', 'Équilibre, vérité, responsabilité.'],
  ["L'Hermite", 'Introspection, sagesse, retrait.'],
  ['La Roue', 'Changement, cycle, opportunité.'],
  ['La Force', 'Courage, maîtrise, douceur.'],
  ['Le Pendu', 'Pause, lâcher-prise, nouveau regard.'],
  ['La Mort', 'Fin et renaissance, transformation.'],
  ['La Tempérance', 'Équilibre, mesure, guérison.'],
  ['Le Diable', 'Tentation, attachement, excès.'],
  ['La Tour', 'Rupture, vérité soudaine, libération.'],
  ['Les Étoiles', 'Espoir, inspiration, succès.'],
  ['La Lune', 'Illusion, rêve, incertitude.'],
  ['Le Soleil', 'Joie, clarté, réussite.'],
  ['Le Jugement', 'Réveil, bilan, renaissance.'],
  ['Le Monde', 'Accomplissement, voyage, plénitude.'],
];

const SMALL = { a: 'ᴀ', b: 'ʙ', c: 'ᴄ', d: 'ᴅ', e: 'ᴇ', f: 'ғ', g: 'ɢ', h: 'ʜ', i: 'ɪ', j: 'ᴊ', k: 'ᴋ', l: 'ʟ', m: 'ᴍ', n: 'ɴ', o: 'ᴏ', p: 'ᴘ', q: 'ǫ', r: 'ʀ', s: 's', t: 'ᴛ', u: 'ᴜ', v: 'ᴠ', w: 'ᴡ', x: 'x', y: 'ʏ', z: 'ᴢ' };
const BUBBLE_LOWER = 'ⓐⓑⓒⓓⓔⓕⓖⓗⓘⓙⓚⓛⓜⓝⓞⓟⓠⓡⓢⓣⓤⓥⓦⓧⓨⓩ';
const BUBBLE_UPPER = 'ⒶⒷⒸⒹⒺⒻⒼⒽⒾⒿⓀⓁⓂⓃⓄⓅⓆⓇⓈⓉⓊⓋⓌⓍⓎⓏ';
const BUBBLE_DIGIT = '⓪①②③④⑤⑥⑦⑧⑨';
const EMOJI_WORDS = [
  ['bonjour', '👋'], ['salut', '👋'], ['amour', '❤️'], ['coeur', '❤️'], ['cœur', '❤️'], ['feu', '🔥'],
  ['cool', '😎'], ['rire', '😂'], ['mdr', '😂'], ['lol', '😂'], ['triste', '😢'], ['pizza', '🍕'],
  ['chat', '🐱'], ['chien', '🐶'], ['soleil', '☀️'], ['pluie', '🌧️'], ['nuit', '🌙'], ['musique', '🎵'],
  ['jeu', '🎮'], ['argent', '💰'], ['gagne', '🏆'], ['merci', '🙏'], ['bravo', '👏'], ['oui', '👍'],
  ['non', '👎'], ['cafe', '☕'], ['café', '☕'], ['fete', '🎉'], ['fête', '🎉'],
];
const PIRATE_WORDS = [
  ['bonjour', 'ahoy'], ['salut', 'ahoy moussaillon'], ['oui', 'ouais'], ['non', 'nenni'], ['moi', 'moué'],
  ['toi', 'toué'], ['ami', 'compagnon de bord'], ['amis', 'compagnons de bord'], ['argent', 'butin'],
  ['bateau', 'navire'], ['mer', 'océan'], ['taverne', 'taverne du port'], ['trésor', 'butin caché'], ['tresor', 'butin caché'],
];

const games = new Map();

function caesar(text, shift) {
  const amount = ((shift % 26) + 26) % 26;
  return [...text].map((char) => {
    const code = char.charCodeAt(0);
    if (code >= 65 && code <= 90) return String.fromCharCode(((code - 65 + amount) % 26) + 65);
    if (code >= 97 && code <= 122) return String.fromCharCode(((code - 97 + amount) % 26) + 97);
    return char;
  }).join('');
}

function rot13(text) {
  return caesar(text, 13);
}

function bubble(text) {
  return [...text].map((char) => {
    const code = char.charCodeAt(0);
    if (code >= 97 && code <= 122) return BUBBLE_LOWER[code - 97];
    if (code >= 65 && code <= 90) return BUBBLE_UPPER[code - 65];
    if (code >= 48 && code <= 57) return BUBBLE_DIGIT[code - 48];
    return char;
  }).join('');
}

function fullwidth(text) {
  return [...text].map((char) => {
    const code = char.charCodeAt(0);
    return code >= 0x21 && code <= 0x7e ? String.fromCharCode(code + 0xfee0) : char === ' ' ? '\u3000' : char;
  }).join('');
}

function bigtext(text) {
  return [...text.toUpperCase()].map((char) => {
    const code = char.charCodeAt(0);
    if (code >= 65 && code <= 90) return String.fromCodePoint(0x1f1e6 + code - 65);
    if (code >= 48 && code <= 57) return `${char}\u20e3`;
    return char;
  }).join('');
}

function drawCard() {
  const ranks = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'V', 'D', 'R'];
  const suits = ['♠', '♥', '♦', '♣'];
  return { rank: pick(ranks), suit: pick(suits) };
}

function cardValue(rank) {
  if (['V', 'D', 'R'].includes(rank)) return 10;
  if (rank === 'A') return 11;
  return Number(rank);
}

function handTotal(cards) {
  let total = cards.reduce((sum, card) => sum + cardValue(card.rank), 0);
  let aces = cards.filter((card) => card.rank === 'A').length;
  while (total > 21 && aces > 0) {
    total -= 10;
    aces -= 1;
  }
  return total;
}

const cardText = (cards) => cards.map((card) => `${card.rank}${card.suit}`).join(' ');

const FOX_API = 'https://randomfox.ca/floof/';
const DUCK_API = 'https://random-d.uk/api/random';
const SHIBE_API = 'https://shibe.online/api/shibes?count=1&urls=true&httpsUrls=true';
const PANDA_API = 'https://some-random-api.com/animal/panda';

module.exports = [
  {
    name: 'trivia',
    category: 'utilities',
    description: 'Poser une question de culture générale',
    usage: '+trivia',
    async execute(ctx) {
      const item = pick(TRIVIA);
      return ctx.reply(panel({
        title: 'Question trivia',
        body: `**${item.q}**`,
        fields: item.options.map((option, index) => ({ name: `${index + 1}. ${option}`, value: index === item.answer ? '||Bonne réponse||' : '||Mauvaise réponse||' })),
        footer: 'Clique sur les spoilers pour voir la réponse',
      }));
    },
  },
  {
    name: 'riddle',
    category: 'utilities',
    description: 'Proposer une devinette avec sa réponse cachée',
    usage: '+riddle',
    async execute(ctx) {
      const [question, answer] = pick(RIDDLES);
      return ctx.reply(panel({
        title: 'Devinette',
        body: `**${question}**`,
        fields: [{ name: 'Réponse', value: `||${answer}||` }],
      }));
    },
  },
  {
    name: 'guessnumber',
    category: 'utilities',
    description: 'Lancer un jeu de devinette de nombre dans le salon',
    usage: '+guessnumber [maximum]',
    async execute(ctx) {
      const max = Math.min(Math.max(Number.parseInt(ctx.args[0], 10) || 100, 10), 10000);
      const number = 1 + Math.floor(Math.random() * max);
      games.set(ctx.channel.id, { number, max, attempts: 0, userId: ctx.author.id });
      return ctx.ok('Jeu lancé', `J’ai choisi un nombre entre **1 et ${max}**. Devine-le avec \`+guess <nombre>\`.`, [
        { name: 'Salon', value: `<#${ctx.channel.id}>` },
        { name: 'Maximum', value: `${max}` },
      ]);
    },
  },
  {
    name: 'guess',
    category: 'utilities',
    description: 'Proposer un nombre dans la partie de devinette en cours',
    usage: '+guess <nombre>',
    async execute(ctx) {
      const game = games.get(ctx.channel.id);
      if (!game) return ctx.fail('Aucune partie', 'Lance une partie avec `+guessnumber`.');
      const value = Number.parseInt(ctx.args[0], 10);
      if (!Number.isFinite(value)) return ctx.fail('Nombre invalide', `Donne un nombre entre 1 et ${game.max}.`);
      game.attempts += 1;
      if (value === game.number) {
        games.delete(ctx.channel.id);
        return ctx.ok('Trouvé !', `<@${ctx.author.id}> a trouvé **${game.number}** en **${game.attempts}** essai(s).`);
      }
      if (game.attempts >= 20) {
        games.delete(ctx.channel.id);
        return ctx.warn('Partie terminée', `Trop d’essais ! Le nombre était **${game.number}**. Relance avec \`+guessnumber\`.`);
      }
      return ctx.info(value < game.number ? 'C’est plus grand' : 'C’est plus petit', `Essai n°${game.attempts}. Il te reste ${20 - game.attempts} essai(s).`, [
        { name: 'Nombre proposé', value: `${value}` },
      ]);
    },
  },
  {
    name: 'randomword',
    category: 'utilities',
    description: 'Afficher un mot français rare et sa définition',
    usage: '+randomword',
    async execute(ctx) {
      const [word, definition] = pick(WORDS);
      return ctx.reply(panel({ title: `Mot du jour · ${word}`, body: definition }));
    },
  },
  {
    name: 'horoscope',
    category: 'utilities',
    description: 'Afficher l’horoscope du jour pour un signe',
    usage: '+horoscope <signe>',
    async execute(ctx) {
      const key = (ctx.args[0] ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      if (!HOROSCOPE[key]) {
        return ctx.fail('Signe inconnu', `Signes : ${Object.keys(HOROSCOPE).join(', ')}.`);
      }
      const [label, ...lines] = HOROSCOPE[key];
      const day = Math.floor(Date.now() / 86400000);
      const line = lines[day % lines.length];
      return ctx.reply(panel({
        title: `Horoscope · ${label}`,
        body: line,
        fields: [{ name: 'Date', value: new Date().toLocaleDateString('fr-FR') }],
      }));
    },
  },
  {
    name: 'luck',
    category: 'utilities',
    description: 'Tirer sa chance du jour',
    usage: '+luck',
    async execute(ctx) {
      const date = new Date().toISOString().slice(0, 10);
      let hash = 0;
      const seed = `${ctx.author.id}:${date}`;
      for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) % 100000;
      const score = (hash % 100) + 1;
      return ctx.reply(panel({
        title: 'Chance du jour',
        body: score >= 80 ? 'Journée en or : tente ta chance !' : score >= 50 ? 'Chance correcte : reste attentif.' : 'Journée discrète : évite les paris risqués.',
        fields: [
          { name: 'Score', value: `${score}/100` },
          { name: 'Couleur porte-bonheur', value: LUCK_COLORS[hash % LUCK_COLORS.length] },
          { name: 'Nombre porte-bonheur', value: `${(hash % 49) + 1}` },
        ],
      }));
    },
  },
  {
    name: 'motivate',
    category: 'utilities',
    description: 'Recevoir une phrase de motivation',
    usage: '+motivate',
    async execute(ctx) {
      return ctx.reply(panel({ title: 'Motivation', body: pick(MOTIVATION) }));
    },
  },
  {
    name: 'paranoia',
    category: 'utilities',
    description: 'Poser une question « qui est le plus susceptible de… »',
    usage: '+paranoia',
    async execute(ctx) {
      return ctx.reply(panel({ title: 'Paranoïa', body: pick(PARANOIA) }));
    },
  },
  {
    name: 'emojify',
    category: 'utilities',
    description: 'Remplacer certains mots par des émojis',
    usage: '+emojify <texte>',
    async execute(ctx) {
      let text = ctx.rawArgs?.trim();
      if (!text) return ctx.fail('Texte manquant', 'Exemple : `+emojify bonjour les amis`');
      for (const [word, emoji] of EMOJI_WORDS) {
        text = text.replace(new RegExp(`\\b${word}\\b`, 'gi'), emoji);
      }
      return ctx.reply(panel({ title: 'Texte émojifié', body: `${text} ✨` }));
    },
  },
  {
    name: 'pirate',
    category: 'utilities',
    description: 'Traduire un texte en langage pirate',
    usage: '+pirate <texte>',
    async execute(ctx) {
      let text = ctx.rawArgs?.trim();
      if (!text) return ctx.fail('Texte manquant', 'Exemple : `+pirate bonjour mon ami`');
      for (const [word, replacement] of PIRATE_WORDS) {
        text = text.replace(new RegExp(`\\b${word}\\b`, 'gi'), replacement);
      }
      return ctx.reply(panel({ title: 'Langage pirate', body: `🏴‍☠️ ${text}` }));
    },
  },
  {
    name: 'shout',
    category: 'utilities',
    description: 'Écrire un texte en criant',
    usage: '+shout <texte>',
    async execute(ctx) {
      const text = ctx.rawArgs?.trim();
      if (!text) return ctx.fail('Texte manquant', 'Donne un texte à crier.');
      return ctx.reply(panel({ title: 'CRI', body: `📢 ${text.toUpperCase().split(/\s+/).join(' ❗ ')} ❗` }));
    },
  },
  {
    name: 'smallcaps',
    category: 'utilities',
    description: 'Écrire un texte en petites capitales',
    usage: '+smallcaps <texte>',
    async execute(ctx) {
      const text = ctx.rawArgs?.trim();
      if (!text) return ctx.fail('Texte manquant', 'Donne un texte à convertir.');
      return ctx.reply(panel({ title: 'Petites capitales', body: [...text.toLowerCase()].map((char) => SMALL[char] ?? char).join('') }));
    },
  },
  {
    name: 'bubble',
    category: 'utilities',
    description: 'Écrire un texte en lettres bulles',
    usage: '+bubble <texte>',
    async execute(ctx) {
      const text = ctx.rawArgs?.trim();
      if (!text) return ctx.fail('Texte manquant', 'Donne un texte à convertir.');
      return ctx.reply(panel({ title: 'Lettres bulles', body: bubble(text) }));
    },
  },
  {
    name: 'fullwidth',
    category: 'utilities',
    description: 'Écrire un texte en largeur complète',
    usage: '+fullwidth <texte>',
    async execute(ctx) {
      const text = ctx.rawArgs?.trim();
      if (!text) return ctx.fail('Texte manquant', 'Donne un texte à convertir.');
      return ctx.reply(panel({ title: 'Largeur complète', body: fullwidth(text) }));
    },
  },
  {
    name: 'rot13',
    category: 'utilities',
    description: 'Encoder ou décoder un texte en ROT13',
    usage: '+rot13 <texte>',
    async execute(ctx) {
      const text = ctx.rawArgs?.trim();
      if (!text) return ctx.fail('Texte manquant', 'Donne un texte à décaler.');
      return ctx.reply(panel({ title: 'ROT13', body: `\`${cut(rot13(text), 1500)}\`` }));
    },
  },
  {
    name: 'caesar',
    category: 'utilities',
    description: 'Décaler un texte avec le chiffre de César',
    usage: '+caesar <décalage> <texte>',
    async execute(ctx) {
      const shift = Number.parseInt(ctx.args[0], 10);
      if (!Number.isFinite(shift)) return ctx.fail('Décalage invalide', 'Exemple : `+caesar 3 bonjour` (donne ohqmrxu).');
      const text = ctx.args.slice(1).join(' ');
      if (!text) return ctx.fail('Texte manquant', 'Exemple : `+caesar 3 bonjour`.');
      return ctx.reply(panel({ title: `César +${shift}`, body: `\`${cut(caesar(text, shift), 1500)}\`` }));
    },
  },
  {
    name: 'hexencode',
    category: 'utilities',
    description: 'Convertir un texte en hexadécimal',
    usage: '+hexencode <texte>',
    async execute(ctx) {
      const text = ctx.rawArgs?.trim();
      if (!text) return ctx.fail('Texte manquant', 'Donne un texte à encoder.');
      return ctx.reply(panel({ title: 'Encodage hexadécimal', body: `\`${Buffer.from(text, 'utf8').toString('hex')}\`` }));
    },
  },
  {
    name: 'hexdecode',
    category: 'utilities',
    description: 'Décoder un texte hexadécimal',
    usage: '+hexdecode <hexadécimal>',
    async execute(ctx) {
      const hex = (ctx.args[0] ?? '').replace(/\s+/g, '');
      if (!hex || !/^[0-9a-f]+$/i.test(hex) || hex.length % 2 !== 0) return ctx.fail('Hexadécimal invalide', 'Le texte doit contenir un nombre pair de caractères 0-9 et a-f.');
      return ctx.reply(panel({ title: 'Décodage hexadécimal', body: `\`${Buffer.from(hex, 'hex').toString('utf8')}\`` }));
    },
  },
  {
    name: 'urlencode',
    category: 'utilities',
    description: 'Encoder un texte pour une URL',
    usage: '+urlencode <texte>',
    async execute(ctx) {
      const text = ctx.rawArgs?.trim();
      if (!text) return ctx.fail('Texte manquant', 'Donne un texte à encoder.');
      return ctx.reply(panel({ title: 'Encodage URL', body: `\`${encodeURIComponent(text)}\`` }));
    },
  },
  {
    name: 'urldecode',
    category: 'utilities',
    description: 'Décoder un texte encodé pour une URL',
    usage: '+urldecode <texte>',
    async execute(ctx) {
      const text = ctx.rawArgs?.trim();
      if (!text) return ctx.fail('Texte manquant', 'Donne un texte à décoder.');
      try {
        return ctx.reply(panel({ title: 'Décodage URL', body: `\`${decodeURIComponent(text)}\`` }));
      } catch {
        return ctx.fail('Décodage impossible', 'Ce texte n’est pas un encodage URL valide.');
      }
    },
  },
  {
    name: 'bigtext',
    category: 'utilities',
    description: 'Écrire un texte en grosses lettres',
    usage: '+bigtext <texte>',
    async execute(ctx) {
      const text = ctx.rawArgs?.trim();
      if (!text) return ctx.fail('Texte manquant', 'Donne un texte à convertir (20 caractères maximum).');
      if (text.length > 20) return ctx.fail('Texte trop long', 'Limite : 20 caractères.');
      return ctx.reply(panel({ title: 'Grand texte', body: bigtext(text) }));
    },
  },
  {
    name: 'slots',
    category: 'utilities',
    description: 'Jouer à la machine à sous',
    usage: '+slots',
    async execute(ctx) {
      const symbols = ['🍒', '🍋', '🔔', '💎', '7️⃣'];
      const reels = [pick(symbols), pick(symbols), pick(symbols)];
      const win = reels.every((symbol) => symbol === reels[0]);
      const two = !win && reels.filter((symbol) => symbol === reels[0]).length === 2;
      return ctx.reply(panel({
        title: 'Machine à sous',
        body: `# ${reels.join(' │ ')}`,
        fields: [{ name: 'Résultat', value: win ? 'JACKPOT ! Trois symboles identiques.' : two ? 'Deux symboles identiques : presque gagné.' : 'Perdu, retente ta chance.' }],
      }));
    },
  },
  {
    name: 'blackjack',
    category: 'utilities',
    description: 'Jouer une main de blackjack contre le croupier',
    usage: '+blackjack',
    async execute(ctx) {
      const player = [drawCard(), drawCard()];
      const dealer = [drawCard(), drawCard()];
      while (handTotal(dealer) < 17) dealer.push(drawCard());
      const playerTotal = handTotal(player);
      const dealerTotal = handTotal(dealer);
      let result = 'Égalité.';
      if (playerTotal > 21) result = 'Perdu : tu dépasses 21.';
      else if (dealerTotal > 21) result = 'Gagné : le croupier dépasse 21.';
      else if (playerTotal > dealerTotal) result = 'Gagné !';
      else if (playerTotal < dealerTotal) result = 'Perdu.';
      return ctx.reply(panel({
        title: 'Blackjack',
        body: result,
        fields: [
          { name: `Toi (${playerTotal})`, value: cardText(player) },
          { name: `Croupier (${dealerTotal})`, value: cardText(dealer) },
        ],
      }));
    },
  },
  {
    name: 'card',
    category: 'utilities',
    description: 'Tirer une carte à jouer au hasard',
    usage: '+card',
    async execute(ctx) {
      const card = drawCard();
      return ctx.reply(panel({ title: 'Carte tirée', body: `# ${card.rank}${card.suit}`, fields: [{ name: 'Valeur au blackjack', value: `${cardValue(card.rank)}` }] }));
    },
  },
  {
    name: 'tarot',
    category: 'utilities',
    description: 'Tirer une carte de tarot avec sa signification',
    usage: '+tarot',
    async execute(ctx) {
      const [name, meaning] = pick(TAROT);
      return ctx.reply(panel({ title: `Tarot · ${name}`, body: meaning, footer: 'Tirage ludique, pas une prédiction' }));
    },
  },
  {
    name: 'conversation',
    category: 'utilities',
    description: 'Lancer une conversation avec une question',
    usage: '+conversation',
    async execute(ctx) {
      return ctx.reply(panel({ title: 'Discussion', body: pick(CONVERSATION) }));
    },
  },
  {
    name: 'debate',
    category: 'utilities',
    description: 'Lancer un débat sur un sujet aléatoire',
    usage: '+debate',
    async execute(ctx) {
      return ctx.reply(panel({ title: 'Débat', body: `**${pick(DEBATE)}**`, footer: 'Donne ton avis, reste respectueux' }));
    },
  },
  {
    name: 'truthordare',
    category: 'utilities',
    description: 'Tirer au sort une action ou une vérité',
    usage: '+truthordare',
    async execute(ctx) {
      const truth = Math.random() < 0.5;
      return ctx.reply(panel({
        title: truth ? 'Vérité' : 'Action',
        body: truth ? pick(TRUTHS) : pick(DARES),
      }));
    },
  },
  {
    name: 'challenge',
    category: 'utilities',
    description: 'Recevoir un défi léger à réaliser',
    usage: '+challenge',
    async execute(ctx) {
      return ctx.reply(panel({ title: 'Défi', body: pick(CHALLENGES) }));
    },
  },
  {
    name: 'iq',
    category: 'utilities',
    description: 'Calculer un QI totalement fantaisiste',
    usage: '+iq [membre]',
    async execute(ctx) {
      const member = ctx.message?.mentions?.members?.first?.() ?? ctx.member ?? ctx.author;
      let hash = 0;
      for (const char of `${member.id}:${new Date().toISOString().slice(0, 10)}`) hash = (hash * 33 + char.charCodeAt(0)) % 10000;
      const score = 75 + (hash % 86);
      const comment = score >= 140 ? 'Membre du club des génies (selon ce test très officiel).' : score >= 110 ? 'Plutôt bien, garde ce rythme.' : score >= 90 ? 'Dans la moyenne, comme presque tout le monde.' : 'Il y a de la marge, mais on croit en toi.';
      return ctx.reply(panel({ title: 'Test de QI', body: `<@${member.id}> obtient **${score}** de QI (humour).`, fields: [{ name: 'Verdict', value: comment }] }));
    },
  },
  {
    name: 'asciiart',
    category: 'utilities',
    description: 'Afficher une petite œuvre en art ASCII',
    usage: '+asciiart',
    async execute(ctx) {
      const arts = [
        ['Chat', ' /\\_/\\\n( o.o )\n > ^ <'],
        ['Canard', '  __\n<(o )___\n ( ._> /\n  `---\''],
        ['Robot', '  [^_^]\n  /|_|\\\n   | |'],
        ['Poisson', '  ><(((°>\n   ><(((°>'],
        ['Étoile', '    *\n   ***\n  *****\n   ***\n    *'],
      ];
      const [name, art] = pick(arts);
      return ctx.reply(panel({ title: `Art ASCII · ${name}`, body: `\`\`\`\n${art}\n\`\`\`` }));
    },
  },
  {
    name: 'dadjoke',
    category: 'utilities',
    description: 'Afficher une blague de papa',
    usage: '+dadjoke',
    async execute(ctx) {
      try {
        const data = await fetchJson('https://icanhazdadjoke.com/');
        return ctx.reply(panel({ title: 'Blague de papa', body: String(data.joke ?? '').slice(0, 1500) || 'Blague introuvable.' }));
      } catch {
        return ctx.reply(panel({ title: 'Blague de papa', body: 'Pourquoi le père Noël est-il toujours joyeux ? Parce qu’il a un sac plein de cadeaux et zéro réunion.' }));
      }
    },
  },
  {
    name: 'chucknorris',
    category: 'utilities',
    description: 'Afficher une blague Chuck Norris',
    usage: '+chucknorris',
    async execute(ctx) {
      try {
        const data = await fetchJson('https://api.chucknorris.io/jokes/random');
        return ctx.reply(panel({ title: 'Chuck Norris', body: String(data.value ?? '').slice(0, 1500) || 'Blague introuvable.' }));
      } catch {
        return ctx.reply(panel({ title: 'Chuck Norris', body: 'Chuck Norris n’écrit pas de bugs. Les bugs sont écrits par peur de lui.' }));
      }
    },
  },
  {
    name: 'advice',
    category: 'utilities',
    description: 'Recevoir un conseil aléatoire',
    usage: '+advice',
    async execute(ctx) {
      try {
        const data = await fetchJson('https://api.adviceslip.com/advice');
        return ctx.reply(panel({ title: 'Conseil du jour', body: String(data.slip?.advice ?? '').slice(0, 1500) || 'Conseil introuvable.' }));
      } catch {
        return ctx.reply(panel({ title: 'Conseil du jour', body: 'Ne remets pas à demain ce que tu peux faire maintenant, surtout si c’est dormir.' }));
      }
    },
  },
  {
    name: 'yesno',
    category: 'utilities',
    description: 'Poser une question fermée à l’oracle oui/non',
    usage: '+yesno <question>',
    async execute(ctx) {
      const question = ctx.rawArgs?.trim();
      if (!question) return ctx.fail('Question manquante', 'Exemple : `+yesno Est-ce que je vais réussir ?`');
      try {
        const data = await fetchJson('https://yesno.wtf/api');
        return ctx.reply(panel({
          title: 'Oracle Oui/Non',
          body: `**${cut(question, 200)}**`,
          fields: [
            { name: 'Réponse', value: String(data.answer ?? 'maybe').toUpperCase() },
            { name: 'Image', value: data.image ? `[Voir l’image](${data.image})` : 'Indisponible' },
          ],
        }));
      } catch {
        const answers = ['OUI', 'NON', 'PEUT-ÊTRE'];
        return ctx.reply(panel({ title: 'Oracle Oui/Non', body: `**${cut(question, 200)}**`, fields: [{ name: 'Réponse', value: pick(answers) }] }));
      }
    },
  },
  {
    name: 'fight',
    category: 'utilities',
    description: 'Simuler un duel amical entre deux membres',
    usage: '+fight <membre> [adversaire]',
    async execute(ctx) {
      const mentions = [...(ctx.message?.mentions?.members?.values?.() ?? [])];
      if (!mentions.length) return ctx.fail('Adversaire manquant', 'Mentionne au moins un membre : `+fight @membre`.');
      const first = mentions[0];
      const second = mentions[1] ?? ctx.member ?? ctx.author;
      if (first.id === second.id) return ctx.fail('Même membre', 'Choisis deux membres différents.');
      let hpFirst = 100;
      let hpSecond = 100;
      const rounds = [];
      for (let round = 1; round <= 5 && hpFirst > 0 && hpSecond > 0; round += 1) {
        const damage = 15 + Math.floor(Math.random() * 25);
        if (Math.random() < 0.5) {
          hpSecond = Math.max(0, hpSecond - damage);
          rounds.push(`Tour ${round} : <@${first.id}> frappe et inflige ${damage} dégâts.`);
        } else {
          hpFirst = Math.max(0, hpFirst - damage);
          rounds.push(`Tour ${round} : <@${second.id}> frappe et inflige ${damage} dégâts.`);
        }
      }
      const winner = hpFirst <= 0 ? second : hpSecond <= 0 ? first : hpFirst > hpSecond ? first : hpSecond > hpFirst ? second : null;
      return ctx.reply(panel({
        title: 'Duel amical',
        body: rounds.join('\n'),
        fields: [
          { name: 'Résultat', value: winner ? `<@${winner.id}> remporte le duel !` : 'Égalité parfaite.' },
          { name: 'Points de vie', value: `<@${first.id}> : ${hpFirst} · <@${second.id}> : ${hpSecond}` },
        ],
        footer: 'Combat simulé, aucune vrai bagarre',
      }));
    },
  },
  {
    name: 'teams',
    category: 'utilities',
    description: 'Répartir des membres en équipes aléatoires',
    usage: '+teams <nombre d’équipes> @membre1 @membre2 ...',
    async execute(ctx) {
      const mentions = [...(ctx.message?.mentions?.members?.values?.() ?? [])];
      if (mentions.length < 2) return ctx.fail('Membres manquants', 'Mentionne au moins deux membres : `+teams 2 @A @B @C`.');
      const count = Math.min(Math.max(Number.parseInt(ctx.args.find((arg) => /^\d+$/.test(arg)), 10) || 2, 2), mentions.length);
      const teams = Array.from({ length: count }, () => []);
      shuffle(mentions).forEach((member, index) => teams[index % count].push(member));
      return ctx.reply(panel({
        title: 'Équipes aléatoires',
        fields: teams.map((team, index) => ({ name: `Équipe ${index + 1}`, value: team.map((member) => `<@${member.id}>`).join(' · ') })),
        footer: `${mentions.length} membre(s) réparti(s) en ${count} équipe(s)`,
      }));
    },
  },
  {
    name: 'order',
    category: 'utilities',
    description: 'Mettre des éléments dans un ordre aléatoire',
    usage: '+order <élément 1 | élément 2 | ...>',
    async execute(ctx) {
      const items = String(ctx.rawArgs ?? '').split('|').map((item) => item.trim()).filter(Boolean);
      if (items.length < 2) return ctx.fail('Éléments manquants', 'Sépare au moins deux éléments par `|` : `+order pizza | sushi | tacos`.');
      return ctx.reply(panel({
        title: 'Ordre aléatoire',
        body: shuffle(items).map((item, index) => `${index + 1}. ${cut(item, 80)}`).join('\n'),
      }));
    },
  },
  {
    name: 'fox',
    category: 'utilities',
    description: 'Afficher une photo de renard aléatoire',
    usage: '+fox',
    async execute(ctx) {
      try {
        const data = await fetchJson(FOX_API);
        if (!data.image) throw new Error('Image absente');
        return sendImage(ctx, { title: 'Renard', body: 'Un renard au hasard pour égayer le salon.', url: data.image });
      } catch {
        return ctx.fail('Image indisponible', 'Le service d’images de renards ne répond pas.');
      }
    },
  },
  {
    name: 'duck',
    category: 'utilities',
    description: 'Afficher une photo de canard aléatoire',
    usage: '+duck',
    async execute(ctx) {
      try {
        const data = await fetchJson(DUCK_API);
        if (!data.url) throw new Error('Image absente');
        return sendImage(ctx, { title: 'Canard', body: 'Coin coin !', url: data.url });
      } catch {
        return ctx.fail('Image indisponible', 'Le service d’images de canards ne répond pas.');
      }
    },
  },
  {
    name: 'shibe',
    category: 'utilities',
    description: 'Afficher une photo de Shiba Inu aléatoire',
    usage: '+shibe',
    async execute(ctx) {
      try {
        const data = await fetchJson(SHIBE_API);
        const url = Array.isArray(data) ? data[0] : null;
        if (!url) throw new Error('Image absente');
        return sendImage(ctx, { title: 'Shiba Inu', body: 'Un shiba au hasard.', url });
      } catch {
        try {
          const fallback = await fetchJson('https://dog.ceo/api/breed/shiba/images/random');
          if (!fallback.message) throw new Error('Image absente');
          return sendImage(ctx, { title: 'Shiba Inu', body: 'Un shiba au hasard.', url: fallback.message });
        } catch {
          return ctx.fail('Image indisponible', 'Le service d’images de shibas ne répond pas.');
        }
      }
    },
  },
  {
    name: 'panda',
    category: 'utilities',
    description: 'Afficher une photo de panda aléatoire',
    usage: '+panda',
    async execute(ctx) {
      try {
        const data = await fetchJson(PANDA_API);
        if (!data.image) throw new Error('Image absente');
        return sendImage(ctx, { title: 'Panda', body: 'Un panda au hasard.', url: data.image });
      } catch {
        return ctx.fail('Image indisponible', 'Le service d’images de pandas ne répond pas.');
      }
    },
  },
  {
    name: 'affirmation',
    category: 'utilities',
    description: 'Recevoir une affirmation positive',
    usage: '+affirmation',
    async execute(ctx) {
      const list = [
        'Tu fais de ton mieux, et c’est déjà beaucoup.',
        'Tu as le droit de prendre ton temps.',
        'Tes efforts comptent, même s’ils restent invisibles.',
        'Tu peux être fier de ce que tu as déjà accompli.',
        'Repose-toi : tu n’es pas une machine.',
      ];
      return ctx.reply(panel({ title: 'Affirmation', body: pick(list) }));
    },
  },
];
