'use strict';

// Commandes fun : jeux rapides, transformations de texte, actions entre
// membres, dates et quelques API d'images gratuites.
const comp = require('../core/components');
const { COLORS } = require('../core/constants');
const { cut } = require('../core/helpers');

function panel({ eyebrow, title, body, fields, footer, color = COLORS.primary }) {
  return comp.panel({ eyebrow, title, body, fields, footer, color, humor: false });
}

function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function mentionTarget(ctx) {
  return ctx.message.mentions.members?.first?.() ?? null;
}

function requireText(ctx, usage, label = 'Texte manquant') {
  const text = ctx.rawArgs.trim();
  if (!text) {
    ctx.fail(label, `Donne un texte après la commande.\n\`${usage}\``);
    return null;
  }
  return text;
}

async function sendImage(ctx, { eyebrow, title, body, url, footer }) {
  const build = (withFile) =>
    comp.panel({
      eyebrow,
      title,
      body: withFile ? body : `${body ? `${body}\n` : ''}[Ouvrir l’image](${url})`,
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

async function fetchJson(url, ms = 8000) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(ms),
    headers: { 'User-Agent': 'VORTEX-AGENT', Accept: 'application/json' },
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

const COMPLIMENTS = [
  'Tu illumines le salon comme un projecteur dans une cave.',
  'Franchement, t’as un charme injuste.',
  'T’es la preuve qu’on peut être intelligent et stylé.',
  'Tu es le genre de personne qu’on met en favori sans le dire.',
  'Ta présence rend les autres membres presque supportables.',
  'T’as le talent d’un chef et la patience d’un saint.',
  'Même tes erreurs sont charmantes, c’est dire.',
  'Tu mérites un trophée, et une statue pendant qu’on y est.',
];

const ROASTS = [
  'Tu as la même utilité qu’un pare-feu sans mur.',
  'Ton sens de la repartie demande un congé maladie.',
  'T’es le genre de personne qui cherche le mode d’emploi d’une porte automatique.',
  'Tu parles beaucoup, c’est déjà ça de pris.',
  'Même ton reflet hésite à te reconnaître.',
  'Tu apportes tellement peu que le ventilateur du PC a plus de personnalité.',
  'T’as raté la réunion des gens utiles, et visiblement personne n’a remarqué.',
  'Ta dernière bonne idée remonte à un rêve que tu as oublié.',
];

const JOKES = [
  'Pourquoi les plongeurs plongent-ils en arrière ? Parce que sinon ils tombent dans le bateau.',
  'Que dit un ordinateur qui a froid ? Il a un peu le processeur gelé.',
  'Pourquoi le livre de maths est-il triste ? Parce qu’il a trop de problèmes.',
  'Quel est le comble pour un électricien ? Ne pas être au courant.',
  'Pourquoi les canards sont-ils toujours à l’heure ? Parce qu’ils sont dans l’étang.',
  'Que fait un crocodile quand il rencontre une gazelle ? Il la croque, évidemment.',
  'Pourquoi les poissons détestent-ils les ordinateurs ? Parce qu’ils ont peur du net.',
  'Quel est le sport préféré des serpents ? Le lancer de poids, ça les étire.',
];

const FACTS = [
  'Les pieuvres ont trois cœurs et un sang bleu.',
  'Une journée sur Vénus est plus longue qu’une année sur Vénus.',
  'Le miel ne se périme pratiquement jamais : on en a retrouvé dans des tombes égyptiennes.',
  'Les éclairs frappent la Terre environ quatre millions de fois par jour.',
  'Un calmar géant a un œil plus gros qu’une assiette.',
  'Le bruit d’un bouchon de champagne peut dépasser 150 décibels.',
  'Les flamants roses sont roses à cause des crevettes qu’ils mangent.',
  'Il y a plus d’arbres sur Terre que d’étoiles visibles à l’œil nu dans la Voie lactée.',
  'Le zèbre est noir avec des rayures blanches, pas l’inverse.',
  'Une puce peut sauter plus de 100 fois sa taille.',
];

const QUOTES = [
  '« Le succès, c’est tomber sept fois et se relever huit. » — Proverbe japonais',
  '« Fais de ton mieux jusqu’à ce que tu saches mieux. Ensuite, quand tu sais mieux, fais mieux. » — Maya Angelou',
  '« La curiosité est le moteur de l’intelligence. » — Albert Einstein (attribué)',
  '« Un jour ou l’autre, ceux qui gagnent sont ceux qui croient qu’ils peuvent. » — Richard Bach',
  '« Le seul moyen de faire du bon travail est d’aimer ce que l’on fait. » — Steve Jobs',
  '« On ne voit bien qu’avec le cœur, l’essentiel est invisible pour les yeux. » — Antoine de Saint-Exupéry',
  '« La liberté commence où l’ignorance finit. » — Victor Hugo',
  '« Rien n’est impossible, il suffit parfois de changer de chemin. »',
];

const WOULD_YOU_RATHER = [
  'ne plus jamais écouter de musique ou ne plus jamais regarder de vidéos ?',
  'avoir toujours 2 minutes de retard ou toujours 2 heures d’avance ?',
  'parler toutes les langues ou jouer de tous les instruments ?',
  'avoir un bouton pour dormir 8 heures instantanément ou un bouton pour ne plus jamais avoir faim ?',
  'vivre sans internet ou vivre sans sucre ?',
  'être célèbre pour une bêtise ou riche et inconnu ?',
  'pouvoir téléporter ton lit partout ou ne plus jamais faire tes courses ?',
  'avoir un dragon de compagnie ou une île privée ?',
  'recommencer la journée d’hier ou sauter directement à demain ?',
];

const TRUTHS = [
  'Quelle est ta plus grande peur irrationnelle ?',
  'Quel est le mensonge le plus ridicule que tu as raconté ?',
  'Quelle chanson tu écoutes en cachette ?',
  'Quelle est la dernière chose qui t’a fait pleurer ?',
  'Quel est ton pire souvenir d’école ?',
  'Qui dans ce serveur te ressemble le plus ?',
  'Quelle est la chose la plus folle que tu aies faite par ennui ?',
  'Quel talent caché as-tu honte d’avouer ?',
];

const DARES = [
  'Écris un compliment exagéré à la dernière personne qui a parlé.',
  'Envoie un seul emoji et rien d’autre pendant les 5 prochaines minutes.',
  'Invente un slogan ridicule pour ce serveur.',
  'Décris ta journée comme un commentateur sportif en 3 phrases.',
  'Écris ton pseudo à l’envers dans le prochain message.',
  'Fais une déclaration d’amour à ton objet préféré dans le salon.',
  'Raconte une blague nulle et assume.',
  'Choisis un membre au hasard et complimente-le sans ironie.',
];

const NEVER_HAVE_I_EVER = [
  'Je n’ai jamais menti sur mon réveil pour éviter un cours.',
  'Je n’ai jamais mangé quelque chose tombé par terre.',
  'Je n’ai jamais envoyé un message au mauvais destinataire.',
  'Je n’ai jamais chanté à tue-tête sous la douche.',
  'Je n’ai jamais fait semblant de ne pas voir un message.',
  'Je n’ai jamais oublié un anniversaire important.',
  'Je n’ai jamais triché à un jeu de société.',
  'Je n’ai jamais dormi plus de 14 heures d’affilée.',
];

const PICKUPLINES = [
  'Ton pseudo est-il une adresse IP ? Parce que tu m’as piraté le cœur.',
  'Tu dois être un serveur Discord, parce que je passerais bien mes journées dessus.',
  'La température a grimpé d’un coup : c’est toi qui es entré dans le salon ?',
  'T’as un permis pour transporter autant de charme ?',
  'Si tu étais une commande, tu serais `+play` : impossible de résister.',
  'Tu es la preuve que l’attente peut valoir le coup.',
  'Je parie que tu es la raison pour laquelle les autres serveurs sont jaloux.',
];

const CONSEILS = [
  'Bois de l’eau. Oui, maintenant. Le développeur que tu es te remerciera.',
  'Si tu hésites à envoyer ce message, attends dix minutes. Les choses stupides aiment les délais.',
  'Un bug non résolu est une fonctionnalité qui attend son heure.',
  'Ferme l’onglet. Celui que tu gardes « pour plus tard » depuis six mois.',
  'Dormir, c’est comme recharger un serveur : ça évite les crashs.',
  'Tu n’es pas en retard, tu es en mode cache.',
  'Avant de crier sur quelqu’un, relis son message. Souvent, tu as mal lu.',
  'Range ton bureau : ton cerveau suit le désordre.',
];

const CAT_FACTS = [
  'Un chat passe environ 70 % de sa vie à dormir.',
  'Les chats ont cinq doigts aux pattes avant et quatre aux pattes arrière.',
  'Un chat peut tourner ses oreilles à 180 degrés.',
  'Les chats ne goûtent pas le sucré.',
  'Le ronronnement d’un chat a une fréquence qui aide à calmer les humains.',
  'Un chat peut sauter jusqu’à six fois sa hauteur.',
  'Les chats ont des moustaches aussi longues que leur corps serait large.',
  'Chaque chat a une empreinte de nez unique, comme une empreinte digitale.',
];

const KAOMOJI = [
  '(｡◕‿◕｡)',
  '(ノ°Д°）ノ︵ ┻━┻',
  '(づ｡◕‿‿◕｡)づ',
  '¯\\_(ツ)_/¯',
  '(✿◠‿◠)',
  '(¬‿¬)',
  '（￣︶￣）↗',
  '(◕‿◕✿)',
  'ヽ(•‿•)ノ',
  '(ง◕o◕)ง',
  '(づ￣ ³￣)づ',
  '(；一_一)',
  'ʕ•ᴥ•ʔ',
  '(✧ω✧)',
];

const ACTIONS = {
  pat: {
    label: 'Câlin sur la tête',
    description: 'Tapoter la tête d’un membre',
    with: ['{author} tapote la tête de {target}. (づ｡◕‿‿◕｡)づ', '{author} offre une tape affectueuse à {target}.'],
    alone: ['{author} se tapote la tête tout seul. (づ｡◕‿‿◕｡)づ'],
  },
  slap: {
    label: 'Gifle',
    description: 'Gifler un membre (pour rire)',
    with: ['{author} gifle {target} avec la force d’un ventilateur en été.', '{author} envoie une gifle symbolique à {target}.'],
    alone: ['{author} gifle l’air. Il n’a rien fait, mais bon.'],
  },
  bonk: {
    label: 'Bonk',
    description: 'Donner un coup sur la tête d’un membre',
    with: ['{author} donne un BONK à {target}. Retour au coin !', 'BONK ! {author} rappelle {target} à l’ordre.'],
    alone: ['{author} se donne un BONK tout seul. Le BONK est universel.'],
  },
  highfive: {
    label: 'High-five',
    description: 'Taper dans la main d’un membre',
    with: ['{author} et {target} se font un high-five qui claque.'],
    alone: ['{author} tend la main. Personne ne répond. Ça arrive.'],
  },
  wave: {
    label: 'Salut',
    description: 'Saluer un membre de la main',
    with: ['{author} salue {target} de la main. 👋'],
    alone: ['{author} fait coucou à tout le monde. 👋'],
  },
  wink: {
    label: 'Clin d’œil',
    description: 'Faire un clin d’œil à un membre',
    with: ['{author} fait un clin d’œil à {target}.'],
    alone: ['{author} fait un clin d’œil. À personne en particulier.'],
  },
  dance: {
    label: 'Danse',
    description: 'Danser avec un membre',
    with: ['{author} entraîne {target} sur la piste de danse.'],
    alone: ['{author} lance une danse improvisée au milieu du salon.'],
  },
};

function actionCommand(key, config) {
  return {
    name: key,
    category: 'utilities',
    description: config.description,
    usage: `+${key} [membre]`,
    async execute(ctx) {
      const target = mentionTarget(ctx);
      const lines = target ? config.with : config.alone;
      const body = pick(lines)
        .replace('{author}', `<@${ctx.author.id}>`)
        .replace('{target}', `<@${target?.id ?? ''}>`);
      return ctx.reply(
        panel({
          eyebrow: config.label,
          title: config.label,
          body,
          footer: 'Action gratuite, aucun ping envoyé',
        }),
      );
    },
  };
}

function parseDateInput(input) {
  const raw = String(input ?? '').trim();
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

const ZODIAC = [
  { name: 'Capricorne', element: 'Terre', start: [12, 22], end: [1, 19], range: '22 décembre – 19 janvier' },
  { name: 'Verseau', element: 'Air', start: [1, 20], end: [2, 18], range: '20 janvier – 18 février' },
  { name: 'Poissons', element: 'Eau', start: [2, 19], end: [3, 20], range: '19 février – 20 mars' },
  { name: 'Bélier', element: 'Feu', start: [3, 21], end: [4, 19], range: '21 mars – 19 avril' },
  { name: 'Taureau', element: 'Terre', start: [4, 20], end: [5, 20], range: '20 avril – 20 mai' },
  { name: 'Gémeaux', element: 'Air', start: [5, 21], end: [6, 20], range: '21 mai – 20 juin' },
  { name: 'Cancer', element: 'Eau', start: [6, 21], end: [7, 22], range: '21 juin – 22 juillet' },
  { name: 'Lion', element: 'Feu', start: [7, 23], end: [8, 22], range: '23 juillet – 22 août' },
  { name: 'Vierge', element: 'Terre', start: [8, 23], end: [9, 22], range: '23 août – 22 septembre' },
  { name: 'Balance', element: 'Air', start: [9, 23], end: [10, 22], range: '23 septembre – 22 octobre' },
  { name: 'Scorpion', element: 'Eau', start: [10, 23], end: [11, 21], range: '23 octobre – 21 novembre' },
  { name: 'Sagittaire', element: 'Feu', start: [11, 22], end: [12, 21], range: '22 novembre – 21 décembre' },
];

function zodiacOf(day, month) {
  const value = month * 100 + day;
  for (const sign of ZODIAC) {
    const [sm, sd] = sign.start;
    const [em, ed] = sign.end;
    const start = sm * 100 + sd;
    const end = em * 100 + ed;
    if (start <= end ? value >= start && value <= end : value >= start || value <= end) return sign;
  }
  return ZODIAC[0];
}

const extraFun = [
  {
    name: 'coinflip',
    category: 'utilities',
    description: 'Lancer une pièce : pile ou face',
    usage: '+coinflip',
    async execute(ctx) {
      const result = Math.random() < 0.5 ? 'Pile' : 'Face';
      return ctx.reply(panel({ eyebrow: 'Pile ou face', title: result, body: `La pièce est tombée sur **${result}**.`, footer: '50 % de chance, 100 % de mauvaise foi' }));
    },
  },
  {
    name: 'roll',
    category: 'utilities',
    description: 'Lancer des dés (par exemple 2d20)',
    usage: '+roll [NdN]',
    async execute(ctx) {
      const raw = (ctx.args[0] ?? '1d6').toLowerCase();
      const match = raw.match(/^(\d{1,2})?d(\d{1,4})$/);
      if (!match) return ctx.fail('Format invalide', 'Utilise `+roll`, `+roll 2d6` ou `+roll 1d20`.');
      const count = Math.max(1, Math.min(20, Number(match[1]) || 1));
      const sides = Math.max(2, Math.min(1000, Number(match[2])));
      const rolls = Array.from({ length: count }, () => Math.floor(Math.random() * sides) + 1);
      const total = rolls.reduce((sum, value) => sum + value, 0);
      return ctx.reply(panel({
        eyebrow: 'Dés',
        title: `${count}d${sides}`,
        body: count > 1 ? `${rolls.join(' + ')} = **${total}**` : `Résultat : **${total}**`,
        fields: count > 1 ? [{ name: 'Total', value: String(total) }] : [],
        footer: `${count} dé(s) à ${sides} faces`,
      }));
    },
  },
  {
    name: 'pick',
    category: 'utilities',
    description: 'Choisir une option au hasard',
    usage: '+pick <option 1 | option 2 | ...>',
    async execute(ctx) {
      const options = ctx.rawArgs
        .split(/\s*\|\s*|\s*;\s*|\r?\n/)
        .map((entry) => entry.trim())
        .filter(Boolean);
      if (options.length < 2) {
        return ctx.fail('Pas assez d’options', 'Sépare au moins deux choix par `|` : `+pick pizza | sushi | tacos`.');
      }
      const chosen = pick(options);
      return ctx.reply(panel({
        eyebrow: 'Tirage au sort',
        title: cut(chosen, 80),
        body: `Je choisis : **${cut(chosen, 200)}**`,
        fields: [{ name: 'Options', value: options.length > 10 ? `${options.length} choix` : options.map((entry) => cut(entry, 60)).join(' · ') }],
      }));
    },
  },
  {
    name: 'rps',
    category: 'utilities',
    description: 'Jouer à pierre-feuille-ciseaux contre le bot',
    usage: '+rps <pierre|feuille|ciseaux>',
    async execute(ctx) {
      const aliases = {
        pierre: 'pierre', rock: 'pierre', caillou: 'pierre', p: 'pierre',
        feuille: 'feuille', paper: 'feuille', f: 'feuille',
        ciseaux: 'ciseaux', ciseau: 'ciseaux', scissors: 'ciseaux', c: 'ciseaux',
      };
      const choice = aliases[(ctx.args[0] ?? '').toLowerCase()];
      if (!choice) return ctx.fail('Choix invalide', 'Utilise `+rps pierre`, `+rps feuille` ou `+rps ciseaux`.');
      const bot = pick(['pierre', 'feuille', 'ciseaux']);
      const beats = { pierre: 'ciseaux', feuille: 'pierre', ciseaux: 'feuille' };
      const outcome = choice === bot ? 'Égalité.' : beats[choice] === bot ? 'Tu gagnes.' : 'Je gagne.';
      return ctx.reply(panel({
        eyebrow: 'Pierre-feuille-ciseaux',
        title: outcome.replace('.', ''),
        body: `Toi : **${choice}** · Moi : **${bot}**`,
        fields: [{ name: 'Résultat', value: outcome }],
        color: choice === bot ? COLORS.warning : beats[choice] === bot ? COLORS.success : COLORS.error,
      }));
    },
  },
  {
    name: 'rate',
    category: 'utilities',
    description: 'Noter quelque chose sur 10',
    usage: '+rate <chose>',
    async execute(ctx) {
      const text = requireText(ctx, '+rate <chose>');
      if (text === null) return null;
      const score = Math.floor(Math.random() * 11);
      return ctx.reply(panel({
        eyebrow: 'Note',
        title: cut(text, 80),
        body: `**${score}/10**\n${comp.bar(score, 10, 10)}`,
        fields: [{ name: 'Verdict', value: score >= 9 ? 'Excellent.' : score >= 7 ? 'Très bien.' : score >= 5 ? 'Moyen.' : score >= 3 ? 'Bof.' : 'Catastrophique.' }],
      }));
    },
  },
  {
    name: 'ship',
    category: 'utilities',
    description: 'Calculer la compatibilité entre deux membres',
    usage: '+ship @membre1 @membre2',
    async execute(ctx) {
      const members = [...(ctx.message.mentions.members?.values?.() ?? [])].slice(0, 2);
      if (members.length < 2) {
        return ctx.fail('Deux membres requis', 'Mentionne deux membres : `+ship @alice @bob`.');
      }
      const seed = [members[0].id, members[1].id].sort().join('');
      let hash = 0;
      for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) % 101;
      const score = hash;
      const label = score >= 85 ? 'Âme sœur' : score >= 65 ? 'Très compatible' : score >= 45 ? 'Ça peut marcher' : score >= 25 ? 'Compliqué' : 'Fuyez';
      return ctx.reply(panel({
        eyebrow: 'Ship',
        title: `${members[0].user.username} + ${members[1].user.username}`,
        body: `**${score} %** · ${label}\n${comp.bar(score, 100, 12)}`,
        fields: [
          { name: 'Membres', value: `<@${members[0].id}> et <@${members[1].id}>` },
        ],
        footer: 'Calcul 100 % scientifique, résultat 0 % garanti',
      }));
    },
  },
  {
    name: 'compliment',
    category: 'utilities',
    description: 'Offrir un compliment à un membre',
    usage: '+compliment [membre]',
    async execute(ctx) {
      const target = mentionTarget(ctx);
      const body = target ? `<@${target.id}> : ${pick(COMPLIMENTS)}` : `${pick(COMPLIMENTS)}`;
      return ctx.reply(panel({ eyebrow: 'Compliment', title: 'Gratuit et sincère', body, color: COLORS.success }));
    },
  },
  {
    name: 'roast',
    category: 'utilities',
    description: 'Clash amical sur un membre',
    usage: '+roast [membre]',
    async execute(ctx) {
      const target = mentionTarget(ctx);
      const line = pick(ROASTS);
      const body = target ? `<@${target.id}> : ${line}` : line;
      return ctx.reply(panel({ eyebrow: 'Roast', title: 'Sans pitié mais sans haine', body, color: COLORS.warning }));
    },
  },
  {
    name: 'joke',
    category: 'utilities',
    description: 'Raconter une blague',
    usage: '+joke',
    async execute(ctx) {
      return ctx.reply(panel({ eyebrow: 'Blague', title: 'Attention, humour', body: pick(JOKES) }));
    },
  },
  {
    name: 'fact',
    category: 'utilities',
    description: 'Afficher une anecdote aléatoire',
    usage: '+fact',
    async execute(ctx) {
      return ctx.reply(panel({ eyebrow: 'Le saviez-vous', title: 'Anecdote', body: pick(FACTS), footer: 'Source : culture générale approximative' }));
    },
  },
  {
    name: 'citation',
    category: 'utilities',
    description: 'Afficher une citation inspirante',
    usage: '+citation',
    async execute(ctx) {
      return ctx.reply(panel({ eyebrow: 'Citation', title: 'Pensée du jour', body: pick(QUOTES) }));
    },
  },
  {
    name: 'wouldyourather',
    category: 'utilities',
    description: 'Poser un dilemme impossible',
    usage: '+wouldyourather',
    async execute(ctx) {
      return ctx.reply(panel({ eyebrow: 'Dilemme', title: 'Tu préfères…', body: `Tu préfères ${pick(WOULD_YOU_RATHER)}`, footer: 'Réponds dans le chat' }));
    },
  },
  {
    name: 'truth',
    category: 'utilities',
    description: 'Poser une question « action ou vérité »',
    usage: '+truth',
    async execute(ctx) {
      return ctx.reply(panel({ eyebrow: 'Vérité', title: 'À toi de répondre', body: pick(TRUTHS) }));
    },
  },
  {
    name: 'dare',
    category: 'utilities',
    description: 'Donner un défi à réaliser',
    usage: '+dare',
    async execute(ctx) {
      return ctx.reply(panel({ eyebrow: 'Défi', title: 'À toi de jouer', body: pick(DARES) }));
    },
  },
  {
    name: 'neverhaveiever',
    category: 'utilities',
    description: 'Lancer une partie de « je n’ai jamais »',
    usage: '+neverhaveiever',
    async execute(ctx) {
      return ctx.reply(panel({ eyebrow: 'Je n’ai jamais', title: 'Qui l’a déjà fait ?', body: pick(NEVER_HAVE_I_EVER), footer: 'Réagis ou réponds dans le chat' }));
    },
  },
  {
    name: 'pickupline',
    category: 'utilities',
    description: 'Afficher une phrase de drague',
    usage: '+pickupline',
    async execute(ctx) {
      return ctx.reply(panel({ eyebrow: 'Drague', title: 'Phrase toute prête', body: pick(PICKUPLINES) }));
    },
  },
  {
    name: 'reverse',
    category: 'utilities',
    description: 'Inverser un texte',
    usage: '+reverse <texte>',
    async execute(ctx) {
      const text = requireText(ctx, '+reverse <texte>');
      if (text === null) return null;
      const reversed = [...text].reverse().join('');
      return ctx.reply(panel({ eyebrow: 'Inversion', title: 'Texte à l’envers', body: cut(reversed, 1500) }));
    },
  },
  {
    name: 'mock',
    category: 'utilities',
    description: 'Écrire un texte en alternant majuscules et minuscules',
    usage: '+mock <texte>',
    async execute(ctx) {
      const text = requireText(ctx, '+mock <texte>');
      if (text === null) return null;
      let index = 0;
      const mocked = [...text]
        .map((char) => {
          if (!/[a-zA-ZÀ-ÿ]/.test(char)) return char;
          const upper = index % 2 === 0;
          index += 1;
          return upper ? char.toUpperCase() : char.toLowerCase();
        })
        .join('');
      return ctx.reply(panel({ eyebrow: 'Moquerie', title: 'Texte moqué', body: cut(mocked, 1500) }));
    },
  },
  {
    name: 'clap',
    category: 'utilities',
    description: 'Ajouter des applaudissements entre les mots',
    usage: '+clap <texte>',
    async execute(ctx) {
      const text = requireText(ctx, '+clap <texte>');
      if (text === null) return null;
      const words = text.split(/\s+/).filter(Boolean).slice(0, 60);
      return ctx.reply(panel({ eyebrow: 'Applaudissements', title: 'Bravo', body: cut(`${words.join(' 👏 ')} 👏`, 1500) }));
    },
  },
  {
    name: 'spoiler',
    category: 'utilities',
    description: 'Cacher un texte dans un spoiler',
    usage: '+spoiler <texte>',
    async execute(ctx) {
      const text = requireText(ctx, '+spoiler <texte>');
      if (text === null) return null;
      const clean = text.replace(/\|\|/g, '|').slice(0, 1500);
      return ctx.reply(panel({ eyebrow: 'Spoiler', title: 'Texte caché', body: `||${clean}||` }));
    },
  },
  {
    name: 'binary',
    category: 'utilities',
    description: 'Convertir un texte en binaire',
    usage: '+binary <texte>',
    async execute(ctx) {
      const text = requireText(ctx, '+binary <texte>');
      if (text === null) return null;
      if (text.length > 240) return ctx.fail('Texte trop long', 'Limite : 240 caractères.');
      const output = Buffer.from(text, 'utf8').toString('binary');
      const binary = [...output].map((char) => char.charCodeAt(0).toString(2).padStart(8, '0')).join(' ');
      return ctx.reply(panel({ eyebrow: 'Binaire', title: 'Texte encodé', body: `\`\`\`\n${binary}\n\`\`\`` }));
    },
  },
  {
    name: 'unbinary',
    category: 'utilities',
    description: 'Décoder du binaire en texte',
    usage: '+unbinary <bits>',
    async execute(ctx) {
      const text = requireText(ctx, '+unbinary <bits>');
      if (text === null) return null;
      const bits = text.replace(/\s+/g, '');
      if (!bits || !/^[01]+$/.test(bits) || bits.length % 8 !== 0) {
        return ctx.fail('Binaire invalide', 'Envoie uniquement des 0 et des 1, par groupes de 8 bits.');
      }
      const bytes = [];
      for (let index = 0; index < bits.length; index += 8) bytes.push(Number.parseInt(bits.slice(index, index + 8), 2));
      const decoded = Buffer.from(bytes).toString('utf8');
      if (decoded.includes('\uFFFD')) return ctx.fail('Décodage impossible', 'Ce binaire ne correspond pas à du texte UTF-8 lisible.');
      return ctx.reply(panel({ eyebrow: 'Binaire', title: 'Texte décodé', body: cut(decoded, 1500) }));
    },
  },
  {
    name: 'morse',
    category: 'utilities',
    description: 'Convertir un texte en code Morse',
    usage: '+morse <texte>',
    async execute(ctx) {
      const text = requireText(ctx, '+morse <texte>');
      if (text === null) return null;
      const table = {
        A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....',
        I: '..', J: '.---', K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.',
        Q: '--.-', R: '.-.', S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-',
        Y: '-.--', Z: '--..', 0: '-----', 1: '.----', 2: '..---', 3: '...--', 4: '....-',
        5: '.....', 6: '-....', 7: '--...', 8: '---..', 9: '----.', '.': '.-.-.-', ',': '--..--',
        '?': '..--..', '!': '-.-.--', "'": '.----.', '/': '-..-.', '(': '-.--.', ')': '-.--.-',
      };
      const output = [...text.toUpperCase()]
        .map((char) => (char === ' ' ? '/' : table[char] ?? ''))
        .filter(Boolean)
        .join(' ')
        .slice(0, 1500);
      return ctx.reply(panel({ eyebrow: 'Morse', title: 'Message encodé', body: `\`\`\`\n${output || '—'}\n\`\`\`` }));
    },
  },
  {
    name: 'base64',
    category: 'utilities',
    description: 'Encoder un texte en base64',
    usage: '+base64 <texte>',
    async execute(ctx) {
      const text = requireText(ctx, '+base64 <texte>');
      if (text === null) return null;
      const encoded = Buffer.from(text, 'utf8').toString('base64');
      return ctx.reply(panel({ eyebrow: 'Base64', title: 'Texte encodé', body: `\`\`\`\n${cut(encoded, 1500)}\n\`\`\`` }));
    },
  },
  {
    name: 'unbase64',
    category: 'utilities',
    description: 'Décoder du base64',
    usage: '+unbase64 <base64>',
    async execute(ctx) {
      const text = requireText(ctx, '+unbase64 <base64>');
      if (text === null) return null;
      const clean = text.replace(/\s+/g, '');
      if (!clean || !/^[A-Za-z0-9+/]+={0,2}$/.test(clean) || clean.length % 4 !== 0) {
        return ctx.fail('Base64 invalide', 'Vérifie le texte encodé : lettres, chiffres, +, / et éventuellement = à la fin.');
      }
      const decoded = Buffer.from(clean, 'base64').toString('utf8');
      if (decoded.includes('\uFFFD')) return ctx.fail('Décodage impossible', 'Ce base64 ne donne pas du texte lisible.');
      return ctx.reply(panel({ eyebrow: 'Base64', title: 'Texte décodé', body: cut(decoded, 1500) }));
    },
  },
  {
    name: 'zalgo',
    category: 'utilities',
    description: 'Transformer un texte en texte glitché',
    usage: '+zalgo <texte>',
    async execute(ctx) {
      const text = requireText(ctx, '+zalgo <texte>');
      if (text === null) return null;
      if (text.length > 180) return ctx.fail('Texte trop long', 'Limite : 180 caractères.');
      const marks = ['\u0300', '\u0301', '\u0302', '\u0303', '\u0304', '\u0306', '\u0307', '\u0308', '\u030A', '\u030B', '\u0311', '\u0336', '\u0342'];
      const output = [...text]
        .map((char) => {
          if (char === ' ') return char;
          let result = char;
          for (let index = 0; index < 3; index += 1) result += pick(marks);
          return result;
        })
        .join('');
      return ctx.reply(panel({ eyebrow: 'Zalgo', title: 'Ça pique les yeux', body: cut(output, 900) }));
    },
  },
  {
    name: 'owo',
    category: 'utilities',
    description: 'Transformer un texte en langage owo',
    usage: '+owo <texte>',
    async execute(ctx) {
      const text = requireText(ctx, '+owo <texte>');
      if (text === null) return null;
      const output = text
        .replace(/[rl]/g, 'w')
        .replace(/[RL]/g, 'W')
        .replace(/n([aeiouy])/g, 'ny$1')
        .replace(/N([aeiouy])/g, 'Ny$1')
        .replace(/!+/g, '! owo')
        .slice(0, 1200);
      return ctx.reply(panel({ eyebrow: 'OwO', title: 'Texte owo', body: output === text ? `${text} owo` : output }));
    },
  },
  {
    name: 'leet',
    category: 'utilities',
    description: 'Transformer un texte en leet speak',
    usage: '+leet <texte>',
    async execute(ctx) {
      const text = requireText(ctx, '+leet <texte>');
      if (text === null) return null;
      const map = { a: '4', e: '3', i: '1', o: '0', s: '5', t: '7', g: '9', b: '8', A: '4', E: '3', I: '1', O: '0', S: '5', T: '7', G: '9', B: '8' };
      const output = [...text].map((char) => map[char] ?? char).join('');
      return ctx.reply(panel({ eyebrow: 'Leet speak', title: 'H4ck3r', body: cut(output, 1200) }));
    },
  },
  {
    name: 'vaporwave',
    category: 'utilities',
    description: 'Transformer un texte en style vaporwave',
    usage: '+vaporwave <texte>',
    async execute(ctx) {
      const text = requireText(ctx, '+vaporwave <texte>');
      if (text === null) return null;
      const output = [...text.slice(0, 400)]
        .map((char) => {
          const code = char.charCodeAt(0);
          if (code >= 0x21 && code <= 0x7e) return String.fromCharCode(code + 0xfee0);
          if (char === ' ') return '\u3000';
          return char;
        })
        .join('');
      return ctx.reply(panel({ eyebrow: 'Vaporwave', title: 'Ａｅｓｔｈｅｔｉｃ', body: output }));
    },
  },
  {
    name: 'upsidedown',
    category: 'utilities',
    description: 'Écrire un texte à l’envers',
    usage: '+upsidedown <texte>',
    async execute(ctx) {
      const text = requireText(ctx, '+upsidedown <texte>');
      if (text === null) return null;
      const map = {
        a: 'ɐ', b: 'q', c: 'ɔ', d: 'p', e: 'ǝ', f: 'ɟ', g: 'ƃ', h: 'ɥ', i: 'ᴉ', j: 'ɾ', k: 'ʞ', l: 'l',
        m: 'ɯ', n: 'u', o: 'o', p: 'd', q: 'b', r: 'ɹ', s: 's', t: 'ʇ', u: 'n', v: 'ʌ', w: 'ʍ', x: 'x',
        y: 'ʎ', z: 'z', A: '∀', B: '𐐒', C: 'Ɔ', D: '◖', E: 'Ǝ', F: 'Ⅎ', G: '⅁', H: 'H', I: 'I', J: 'ſ', K: 'ʞ',
        L: '˥', M: 'W', N: 'N', O: 'O', P: 'Ԁ', Q: 'Ό', R: 'ᴚ', S: 'S', T: '⊥', U: '∩', V: 'Λ', W: 'M',
        X: 'X', Y: '⅄', Z: 'Z', '.': '˙', ',': "'", '?': '¿', '!': '¡', "'": ',', '"': '„',
      };
      const output = [...text.slice(0, 400)].reverse().map((char) => map[char] ?? char).join('');
      return ctx.reply(panel({ eyebrow: 'Texte à l’envers', title: '¿ǝʌıʇɐƃǝN', body: output }));
    },
  },
  {
    name: 'kaomoji',
    category: 'utilities',
    description: 'Afficher un kaomoji aléatoire',
    usage: '+kaomoji',
    async execute(ctx) {
      return ctx.reply(panel({ eyebrow: 'Kaomoji', title: 'Expression faciale', body: `**${pick(KAOMOJI)}**` }));
    },
  },
  actionCommand('pat', ACTIONS.pat),
  actionCommand('slap', ACTIONS.slap),
  actionCommand('bonk', ACTIONS.bonk),
  actionCommand('highfive', ACTIONS.highfive),
  actionCommand('wave', ACTIONS.wave),
  actionCommand('wink', ACTIONS.wink),
  actionCommand('dance', ACTIONS.dance),
  {
    name: 'blush',
    category: 'utilities',
    description: 'Rougir un peu',
    usage: '+blush',
    async execute(ctx) {
      return ctx.reply(panel({ eyebrow: 'Émotion', title: 'Rougissement', body: `<@${ctx.author.id}> rougit un peu. C’est rare, profitez-en.`, footer: 'Aucune couleur réelle n’a changé' }));
    },
  },
  {
    name: 'tableflip',
    category: 'utilities',
    description: 'Renverser une table',
    usage: '+tableflip',
    async execute(ctx) {
      return ctx.reply(panel({ eyebrow: 'Colère', title: 'Table renversée', body: '(╯°□°）╯︵ ┻━┻' }));
    },
  },
  {
    name: 'shrug',
    category: 'utilities',
    description: 'Hausser les épaules',
    usage: '+shrug',
    async execute(ctx) {
      return ctx.reply(panel({ eyebrow: 'Indifférence', title: 'Bof', body: '¯\\_(ツ)_/¯' }));
    },
  },
  {
    name: 'facepalm',
    category: 'utilities',
    description: 'Faire un facepalm',
    usage: '+facepalm [membre]',
    async execute(ctx) {
      const target = mentionTarget(ctx);
      return ctx.reply(panel({
        eyebrow: 'Désespoir',
        title: 'Facepalm',
        body: target ? `<@${ctx.author.id}> se prend la tête à cause de <@${target.id}>. 🤦` : `<@${ctx.author.id}> se prend la tête. 🤦`,
      }));
    },
  },
  {
    name: 'meme',
    category: 'utilities',
    description: 'Afficher un meme aléatoire',
    usage: '+meme',
    async execute(ctx) {
      let data;
      try {
        data = await fetchJson('https://meme-api.com/gimme');
      } catch (error) {
        return ctx.fail('Meme indisponible', `Le service n’a pas répondu.\n\`\`\`${String(error.message).slice(0, 200)}\`\`\``);
      }
      if (!data?.url || data.nsfw) return ctx.fail('Meme indisponible', 'Aucun meme affichable pour le moment.');
      return sendImage(ctx, {
        eyebrow: 'Meme',
        title: cut(data.title, 90),
        url: data.url,
        footer: `r/${data.subreddit ?? 'memes'} · par ${data.author ?? 'inconnu'}`,
      });
    },
  },
  {
    name: 'cat',
    category: 'utilities',
    description: 'Afficher une photo de chat',
    usage: '+cat',
    async execute(ctx) {
      let data;
      try {
        data = await fetchJson('https://api.thecatapi.com/v1/images/search');
      } catch (error) {
        return ctx.fail('Chat introuvable', `L’API n’a pas répondu.\n\`\`\`${String(error.message).slice(0, 200)}\`\`\``);
      }
      const url = Array.isArray(data) ? data[0]?.url : null;
      if (!url) return ctx.fail('Chat introuvable', 'Aucune image reçue.');
      return sendImage(ctx, { eyebrow: 'Chat', title: 'Miaou', url, footer: 'Source : TheCatAPI' });
    },
  },
  {
    name: 'dog',
    category: 'utilities',
    description: 'Afficher une photo de chien',
    usage: '+dog',
    async execute(ctx) {
      let data;
      try {
        data = await fetchJson('https://dog.ceo/api/breeds/image/random');
      } catch (error) {
        return ctx.fail('Chien introuvable', `L’API n’a pas répondu.\n\`\`\`${String(error.message).slice(0, 200)}\`\`\``);
      }
      if (!data?.message) return ctx.fail('Chien introuvable', 'Aucune image reçue.');
      const breed = String(data.message).split('/breeds/')[1]?.split('/')[0]?.replace(/-/g, ' ') ?? '';
      return sendImage(ctx, { eyebrow: 'Chien', title: 'Wouf', url: data.message, footer: breed ? `Race : ${cut(breed, 60)}` : 'Source : Dog CEO' });
    },
  },
  {
    name: 'catfact',
    category: 'utilities',
    description: 'Afficher une anecdote sur les chats',
    usage: '+catfact',
    async execute(ctx) {
      return ctx.reply(panel({ eyebrow: 'Chat', title: 'Le saviez-vous', body: pick(CAT_FACTS), footer: 'Fait vérifié par un chat, probablement' }));
    },
  },
  {
    name: 'conseil',
    category: 'utilities',
    description: 'Recevoir un conseil aléatoire',
    usage: '+conseil',
    async execute(ctx) {
      return ctx.reply(panel({ eyebrow: 'Conseil', title: 'Sagesse du jour', body: pick(CONSEILS) }));
    },
  },
  {
    name: 'age',
    category: 'utilities',
    description: 'Calculer un âge depuis une date de naissance',
    usage: '+age <JJ/MM/AAAA>',
    async execute(ctx) {
      const parsed = parseDateInput(ctx.rawArgs.trim() || ctx.args[0]);
      if (!parsed) return ctx.fail('Date invalide', 'Utilise le format `JJ/MM/AAAA` ou `AAAA-MM-JJ`, par exemple `+age 15/08/2000`.');
      const now = new Date();
      const today = { year: now.getUTCFullYear(), month: now.getUTCMonth() + 1, day: now.getUTCDate() };
      if (parsed.date.getTime() > now.getTime()) return ctx.fail('Date dans le futur', 'Cette date n’est pas encore arrivée.');

      let years = today.year - parsed.year;
      let months = today.month - parsed.month;
      let days = today.day - parsed.day;
      if (days < 0) {
        months -= 1;
        const previousMonthDays = new Date(Date.UTC(today.year, today.month - 1, 0)).getUTCDate();
        days += previousMonthDays;
      }
      if (months < 0) {
        years -= 1;
        months += 12;
      }

      let next = Date.UTC(today.year, parsed.month - 1, parsed.day);
      if (next < Date.UTC(today.year, today.month - 1, today.day)) next = Date.UTC(today.year + 1, parsed.month - 1, parsed.day);
      const daysLeft = Math.ceil((next - Date.UTC(today.year, today.month - 1, today.day)) / 86400000);

      return ctx.reply(panel({
        eyebrow: 'Âge',
        title: `${years} an(s)`,
        body: `**${years} an(s), ${months} mois et ${days} jour(s)**`,
        fields: [
          { name: 'Date de naissance', value: `<t:${Math.floor(parsed.date.getTime() / 1000)}:D>` },
          { name: 'Prochain anniversaire', value: daysLeft === 0 ? 'Aujourd’hui !' : `Dans ${daysLeft} jour(s)` },
        ],
      }));
    },
  },
  {
    name: 'zodiaque',
    category: 'utilities',
    description: 'Trouver le signe du zodiaque d’une date',
    usage: '+zodiaque <JJ/MM> ou <JJ/MM/AAAA>',
    async execute(ctx) {
      const raw = ctx.rawArgs.trim() || ctx.args[0] || '';
      let parts = raw.match(/^(\d{1,2})[/\-.](\d{1,2})(?:[/\-.](\d{2,4}))?$/);
      if (parts) {
        const day = Number(parts[1]);
        const month = Number(parts[2]);
        if (day < 1 || day > 31 || month < 1 || month > 12) return ctx.fail('Date invalide', 'Exemple : `+zodiaque 15/08`.');
        const sign = zodiacOf(day, month);
        return ctx.reply(panel({
          eyebrow: 'Zodiaque',
          title: sign.name,
          body: `**${sign.name}** · élément ${sign.element}`,
          fields: [
            { name: 'Période', value: sign.range },
            { name: 'Date donnée', value: `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}` },
          ],
          footer: 'Astrologie : pour le fun uniquement',
        }));
      }
      if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(raw)) {
        const parsed = parseDateInput(raw);
        if (!parsed) return ctx.fail('Date invalide', 'Exemple : `+zodiaque 15/08/2000`.');
        const sign = zodiacOf(parsed.day, parsed.month);
        return ctx.reply(panel({
          eyebrow: 'Zodiaque',
          title: sign.name,
          body: `**${sign.name}** · élément ${sign.element}`,
          fields: [{ name: 'Période', value: sign.range }],
          footer: 'Astrologie : pour le fun uniquement',
        }));
      }
      return ctx.fail('Date manquante', 'Exemple : `+zodiaque 15/08` ou `+zodiaque 15/08/2000`.');
    },
  },
];

module.exports = extraFun;
