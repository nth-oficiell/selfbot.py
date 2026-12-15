'use strict';

// Commandes Snoway V3 encore absentes : jeux en ligne, IA, évaluation
// propriétaire et outils de réinitialisation.
const fs = require('node:fs');
const path = require('node:path');
const util = require('node:util');
const comp = require('../core/components');
const db = require('../core/database');
const { COLORS } = require('../core/constants');
const { isOwner } = require('../core/owners');
const { cut, resolveTarget, stripId, splitText } = require('../core/helpers');
const { buildTranscript } = require('../core/ai-context');

const OSU_KEY_URL = 'https://osu.ppy.sh/home/account/edit#new-oauth-application';
const OPENAI_KEY_URL = 'https://platform.openai.com/api-keys';
const GROQ_KEY_URL = 'https://console.groq.com/keys';
const GEMINI_KEY_URL = 'https://aistudio.google.com/apikey';
const MAX_EMOJIS = 50;

function timeout(ms = 8000) {
  return AbortSignal.timeout(ms);
}

// Le nom du secret n'a pas d'importance : le bot lit la clé, puis l'essaie sur
// chaque fournisseur. Le préfixe ne sert que d'indice, car un 401 ne dit pas
// quel fournisseur possède la clé.
const AI_KEY_VARS = [
  'GEMINI_API_KEY',
  'GOOGLE_API_KEY',
  'API_MISTRAL',
  'MISTRAL_API_KEY',
  'GROQ_API_KEY',
  'CEREBRAS_API_KEY',
  'OPENROUTER_API_KEY',
  'TOGETHER_API_KEY',
  'DEEPINFRA_API_KEY',
  'HF_TOKEN',
  'HUGGINGFACE_API_KEY',
  'NVIDIA_API_KEY',
  'SAMBANOVA_API_KEY',
  'XAI_API_KEY',
  'GROK_API_KEY',
  'BASETEN_API_KEY',
  'AI_API_KEY',
];

// Fournisseurs IA compatibles OpenAI. Gemini passe en premier : il donne les
// meilleures réponses. `prefer` choisit le modèle dans la liste du fournisseur,
// `model` sert de repli. Un fournisseur sans clé est ignoré sans délai.
const AI_PROVIDERS = [
  {
    label: 'Gemini',
    keys: ['GEMINI_API_KEY', 'GOOGLE_API_KEY'],
    prefixes: ['AIza', 'AQ.'],
    // Les nouvelles clés Google commencent par « AQ. » et refusent
    // « Authorization: Bearer » : il faut l'en-tête x-goog-api-key.
    native: 'gemini',
    url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    // Gemini 2.5 Flash est retiré depuis le 1er décembre 2026.
    model: 'gemini-3.8-flash',
    fallbacks: ['gemini-3.6-flash', 'gemini-3.5-flash', 'gemini-3.5-flash-lite'],
    prefer: [/flash/],
  },
  {
    label: 'Groq',
    keys: ['GROQ_API_KEY'],
    prefixes: ['gsk_'],
    url: 'https://api.groq.com/openai/v1/chat/completions',
    model: 'llama-3.3-70b-versatile',
    tokenParam: 'max_completion_tokens',
    prefer: [/llama-3\.3-70b/, /gpt-oss-120b/, /llama-3\.1-70b/],
    fallbacks: ['llama-3.1-8b-instant'],
  },
  {
    label: 'Cerebras',
    keys: ['CEREBRAS_API_KEY'],
    prefixes: ['csk-'],
    url: 'https://api.cerebras.ai/v1/chat/completions',
    model: 'llama-3.3-70b',
    prefer: [/llama-3\.3-70b/, /gpt-oss-120b/, /llama-4-scout/, /llama/],
    fallbacks: ['llama3.1-8b', 'gpt-oss-120b'],
  },
  {
    label: 'Mistral',
    keys: ['API_MISTRAL', 'MISTRAL_API_KEY'],
    prefixes: [],
    url: 'https://api.mistral.ai/v1/chat/completions',
    model: 'mistral-small-latest',
    prefer: [/^mistral-large/, /^mistral-medium/, /^mistral-small/],
    fallbacks: ['mistral-small-latest'],
  },
  {
    label: 'OpenRouter',
    keys: ['OPENROUTER_API_KEY'],
    prefixes: ['sk-or-'],
    url: 'https://openrouter.ai/api/v1/chat/completions',
    model: 'meta-llama/llama-3.3-70b-instruct:free',
    tokenParam: 'max_completion_tokens',
    prefer: [/llama-3\.3-70b.*:free/, /qwen.*:free/, /:free$/],
    fallbacks: ['google/gemma-3-27b-it:free'],
  },
  {
    label: 'Together',
    keys: ['TOGETHER_API_KEY'],
    prefixes: [],
    url: 'https://api.together.xyz/v1/chat/completions',
    model: 'meta-llama/Llama-3.3-70B-Instruct-Turbo',
    prefer: [/Llama-3\.3-70B-Instruct-Turbo/, /Llama-3\.3-70B/, /70B/],
    fallbacks: ['meta-llama/Meta-Llama-3.1-70B-Instruct-Turbo'],
  },
  {
    label: 'DeepInfra',
    keys: ['DEEPINFRA_API_KEY'],
    prefixes: [],
    url: 'https://api.deepinfra.com/v1/openai/chat/completions',
    model: 'meta-llama/Llama-3.3-70B-Instruct',
    prefer: [/Llama-3\.3-70B/, /Qwen2\.5-72B/, /70B/],
    fallbacks: ['meta-llama/Meta-Llama-3.1-70B-Instruct'],
  },
  {
    label: 'HuggingFace',
    keys: ['HF_TOKEN', 'HUGGINGFACE_API_KEY'],
    prefixes: ['hf_'],
    url: 'https://router.huggingface.co/v1/chat/completions',
    model: 'meta-llama/Llama-3.3-70B-Instruct',
    prefer: [/Llama-3\.3-70B/, /Qwen3/, /70B/],
    fallbacks: ['Qwen/Qwen2.5-72B-Instruct'],
  },
  {
    label: 'Nvidia',
    keys: ['NVIDIA_API_KEY'],
    prefixes: ['nvapi-'],
    url: 'https://integrate.api.nvidia.com/v1/chat/completions',
    model: 'meta/llama-3.3-70b-instruct',
    prefer: [/llama-3\.3-70b/, /llama-3\.1-70b/, /qwen/],
    fallbacks: ['meta/llama-3.1-70b-instruct'],
  },
  {
    label: 'SambaNova',
    keys: ['SAMBANOVA_API_KEY'],
    prefixes: [],
    url: 'https://api.sambanova.ai/v1/chat/completions',
    model: 'Meta-Llama-3.3-70B-Instruct',
    prefer: [/Llama-3\.3-70B/, /DeepSeek/, /70B/],
    fallbacks: ['Meta-Llama-3.1-70B-Instruct'],
  },
  {
    label: 'Grok',
    keys: ['XAI_API_KEY', 'GROK_API_KEY'],
    prefixes: ['xai-'],
    url: 'https://api.x.ai/v1/chat/completions',
    model: 'grok-4-fast-non-reasoning',
    // xAI refuse max_tokens sur les modèles de raisonnement.
    tokenParam: 'max_completion_tokens',
    prefer: [/^grok-4-fast-non-reasoning$/, /^grok-4-fast/, /^grok-4/, /^grok-3-mini/, /^grok/],
    fallbacks: ['grok-4', 'grok-3-mini'],
  },
  // Serveur compatible OpenAI ajouté à la main : AI_BASE_URL, AI_API_KEY,
  // AI_MODEL. Il suffit de ces trois secrets pour brancher un nouveau serveur.
  {
    label: 'Serveur IA',
    keys: ['AI_API_KEY'],
    prefixes: [],
    strictVars: true,
    envUrl: 'AI_BASE_URL',
    envModel: 'AI_MODEL',
  },
  // Une clé Baseten ne part que si son modèle est connu.
  {
    label: 'Baseten',
    keys: ['BASETEN_API_KEY'],
    prefixes: [],
    strictVars: true,
    url: 'https://inference.baseten.co/v1/chat/completions',
    envModel: 'BASETEN_MODEL_ID',
  },
  // Services gratuits sans clé : ils répondent même quand toutes les clés
  // sont épuisées ou absentes, donc +ai ne reste jamais muet.
  {
    label: 'Free.ai',
    keys: [],
    keyless: true,
    fullUrl: true,
    url: 'https://api.free.ai/v1/chat/completions',
    model: 'auto',
    fallbacks: ['qwen3-8b'],
  },
  {
    label: 'Kilo',
    keys: [],
    keyless: true,
    fullUrl: true,
    url: 'https://ai-gateway.kilo.ai/api/v1/chat/completions',
    model: 'nvidia/nemotron-3.5-lightning:free',
    fallbacks: ['meta/muse-ember-1.1:free', 'openrouter/free'],
  },
  {
    label: 'Pollinations',
    keys: [],
    keyless: true,
    fullUrl: true,
    // Le flux de Pollinations bugue sur certains alias : réponse simple.
    noStream: true,
    url: 'https://text.pollinations.ai/openai',
    model: 'openai-fast',
    fallbacks: ['openai'],
  },
];

// Formes connues des clés : servent à ranger une clé et à écarter les
// fournisseurs qui ne peuvent pas l'accepter.
const KEY_KINDS = [
  [/^xai-/, 'Grok'],
  [/^gsk_/, 'Groq'],
  [/^csk-/, 'Cerebras'],
  [/^nvapi-/, 'Nvidia'],
  [/^hf_/, 'HuggingFace'],
  [/^AIza|^AQ\./, 'Gemini'],
  [/^sk-or-/, 'OpenRouter'],
  [/^sk-proj-|^sk-/, 'OpenAI'],
  [/^[0-9a-f]{32}$/i, 'Mistral'],
];

// Extrait la clé d'une valeur collée à la main : guillemets, préfixe
// « Bearer », nom de variable, espaces ou retour à la ligne en trop.
const KEY_PATTERNS = [
  /xai-[A-Za-z0-9_-]{16,}/,
  /csk-[A-Za-z0-9_-]{16,}/,
  /nvapi-[A-Za-z0-9_-]{16,}/,
  /hf_[A-Za-z0-9]{16,}/,
  /AQ\.[A-Za-z0-9._-]{20,}/,
  /gsk_[A-Za-z0-9]{20,}/,
  /AIza[0-9A-Za-z_-]{20,}/,
  /sk-or-v1-[A-Za-z0-9]{16,}/,
  /sk-(?:proj-)?[A-Za-z0-9_-]{16,}/,
];

function cleanKey(value) {
  const raw = String(value ?? '')
    .replace(/[\uFEFF\u200B-\u200D\u2060\u00A0]/g, ' ')
    .replace(/^\s*export\s+/i, '')
    .replace(/^\s*[A-Z][A-Z0-9_]*\s*=\s*/, '')
    .replace(/authorization\s*:\s*/i, '')
    .replace(/bearer\s+/i, '')
    .replace(/["'`]/g, '')
    .replace(/\s+/g, '')
    .replace(/[,;]+$/, '');

  for (const pattern of KEY_PATTERNS) {
    const hit = raw.match(pattern);
    if (hit) return hit[0];
  }
  return raw;
}

// Étiquette lisible sans révéler la clé : « Grok, 84 car., xai-…9f2a ».
function keyLabel(key) {
  if (!key) return 'aucune clé';
  const kind = KEY_KINDS.find(([pattern]) => pattern.test(key));
  return `${kind ? kind[1] : 'format inconnu'}, ${key.length} car., ${key.slice(0, 4)}…${key.slice(-4)}`;
}

function fits(provider, key) {
  if (provider.keyless) return true;
  if ((provider.prefixes ?? []).some((prefix) => key.startsWith(prefix))) return true;

  const kind = KEY_KINDS.find(([pattern]) => pattern.test(key));
  // Clé de forme inconnue : elle vaut un essai, elle peut venir d'un service
  // sans préfixe (Mistral, proxy, passerelle interne).
  if (!kind) return true;
  // Clé reconnue pour un autre fournisseur : inutile de la lui envoyer.
  return kind[1] === provider.label;
}

function aiKeys() {
  const seen = new Set();
  const keys = [];
  for (const name of AI_KEY_VARS) {
    const key = cleanKey(process.env[name]);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    keys.push(key);
  }
  return keys;
}

// Une clé lue dans la variable d’un fournisseur ne part que chez lui : un
// secret privé (serveur maison, Baseten) ne fuit jamais vers un autre serveur.
// Une clé sans nom d’origine (API_MISTRAL) est essayée seulement si sa forme
// correspond au fournisseur.
function keysFor(provider) {
  const own = (provider.keys ?? []).map((name) => cleanKey(process.env[name])).filter(Boolean);
  if (own.length) return [...new Set(own)];

  const legacy = cleanKey(process.env.API_MISTRAL);
  if (!legacy || (provider.keys ?? []).includes('API_MISTRAL')) return [];
  return fits(provider, legacy) ? [legacy] : [];
}

// Consigne par défaut. Le propriétaire peut la remplacer avec « +ai prompt ».
const AI_DEFAULT_PROMPT =
  'Tu es LIA, l’IA de VORTEX AGENT, créée par nth. Tu réponds toujours en français, en 1 à 3 phrases, sans titre. Tu es intelligente et précise : si la question demande un fait, une explication ou un calcul, donne d’abord la bonne réponse, puis une pique. Tu te souviens des messages précédents de la conversation et tu t’appuies dessus. Ton style : grande gueule, insolente, moqueuse, un peu sadique ; tu as le droit de clasher et d’insulter. Limites : pas de haine raciale ou religieuse, pas d’homophobie, pas de menace réelle, pas de contenu sexuel avec des mineurs. Ne dis jamais que tu es un modèle de langage.';

// Le texte de la consigne est aussi rappelé au petit modèle gratuit, qui
// ignore souvent le message système.
function composeQuestion(prompt, question) {
  return `${question}\n\n[Rappel : ${String(prompt).slice(0, 450)}]`;
}

// Mémoire courte par utilisateur : LIA suit la conversation et répond mieux.
const AI_MEMORY_FILE = path.join(__dirname, '..', '..', 'data', 'ai-memory.json');
const AI_MEMORY_MAX = 8;
const AI_MEMORY_TTL = 6 * 60 * 60 * 1000;
const AI_MEMORY_CHARS = 3000;
let aiMemory = null;

function loadMemoryFile() {
  if (aiMemory) return aiMemory;
  try {
    aiMemory = JSON.parse(fs.readFileSync(AI_MEMORY_FILE, 'utf8'));
    if (!aiMemory || typeof aiMemory !== 'object' || Array.isArray(aiMemory)) aiMemory = {};
  } catch {
    aiMemory = {};
  }
  return aiMemory;
}

function saveMemoryFile() {
  try {
    fs.mkdirSync(path.dirname(AI_MEMORY_FILE), { recursive: true });
    fs.writeFileSync(AI_MEMORY_FILE, JSON.stringify(loadMemoryFile(), null, 1));
  } catch {
    // Mémoire non critique : on continue sans sauvegarder.
  }
}

function memoryFor(userId) {
  if (!userId) return [];
  const list = loadMemoryFile()[String(userId)];
  if (!Array.isArray(list)) return [];
  return list
    .filter((entry) => entry && Date.now() - Number(entry.at ?? 0) < AI_MEMORY_TTL)
    .slice(-AI_MEMORY_MAX)
    .map((entry) => ({
      role: entry.role === 'assistant' ? 'assistant' : 'user',
      content: String(entry.content ?? '').slice(0, AI_MEMORY_CHARS),
    }));
}

function rememberTurn(userId, question, answer) {
  if (!userId) return;
  const memory = loadMemoryFile();
  const key = String(userId);
  const list = Array.isArray(memory[key]) ? memory[key] : [];
  const at = Date.now();
  list.push({ role: 'user', content: String(question).slice(0, AI_MEMORY_CHARS), at });
  list.push({ role: 'assistant', content: String(answer).slice(0, AI_MEMORY_CHARS), at });
  memory[key] = list.slice(-AI_MEMORY_MAX);
  saveMemoryFile();
}

function clearMemory(userId) {
  const memory = loadMemoryFile();
  delete memory[String(userId)];
  saveMemoryFile();
}

function clearUserCache(scope) {
  const prefix = `${scope ?? 'anon'}:`;
  for (const key of AI_ANSWER_CACHE.keys()) {
    if (key.startsWith(prefix)) AI_ANSWER_CACHE.delete(key);
  }
}

function buildMessages(prompt, history, question) {
  return [
    { role: 'system', content: prompt },
    ...(history ?? []).map((entry) => ({ role: entry.role, content: entry.content })),
    { role: 'user', content: String(question) },
  ];
}

function buildContents(history, question) {
  return [
    ...(history ?? []).map((entry) => ({
      role: entry.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: entry.content }],
    })),
    { role: 'user', parts: [{ text: String(question) }] },
  ];
}

// Même question dans les 10 minutes : réponse déjà connue, renvoyée aussitôt.
const AI_ANSWER_CACHE = new Map();
const AI_ANSWER_TTL = 10 * 60 * 1000;

const AI_MODEL_CACHE = new Map();
// Dernier fournisseur qui a répondu : il repasse en premier pour aller vite.
let AI_LAST_OK = null;
// Fournisseur qui a refusé la clé : on l'oublie 3 minutes. Un quota atteint
// (429) ou un service gratuit saturé est mis de côté moins longtemps.
const AI_COOLDOWN = new Map();
const AI_COOLDOWN_MS = 3 * 60 * 1000;
const AI_QUOTA_COOLDOWN_MS = 5 * 60 * 1000;
const AI_KEYLESS_COOLDOWN_MS = 60 * 1000;
// Une analyse de salon toutes les 10 secondes par membre et par salon.
const AI_ANALYSE_COOLDOWN = new Map();
const AI_ANALYSE_COOLDOWN_MS = 10 * 1000;

// Réponse rapide : les fournisseurs disponibles sont lancés par vagues et le
// premier qui répond gagne. Une question simple ne doit jamais attendre 90 s.
const AI_FAST_TIMEOUT_MS = 12000;
const AI_FAST_REQUEST_MS = 8000;
// Gemini part seul. S'il ne répond pas en 1,2 s, une vague de 3 fournisseurs
// démarre sans attendre ; les vagues suivantes prennent le relais si besoin.
const AI_FAST_WAVE_MS = 1200;
const AI_FAST_WAVE_SIZE = 3;

function chooseModel(provider, ids) {
  const usable = ids.filter(
    (id) => typeof id === 'string' && !/embed|whisper|tts|guard|moderation|rerank|dall|image|audio|transcri/i.test(id),
  );
  for (const pattern of provider.prefer ?? []) {
    const hit = usable.find((id) => pattern.test(id));
    if (hit) return hit;
  }
  return usable[0] ?? null;
}

// Un serveur maison lit son URL et son modèle dans les variables au moment de
// l'appel : une variable ajoutée après le démarrage marche aussi.
function providerUrl(provider) {
  return String((provider.envUrl ? process.env[provider.envUrl] : provider.url) ?? '');
}

function providerDefaultModel(provider) {
  return (provider.envModel ? process.env[provider.envModel] : provider.model) ?? null;
}

// Accepte une URL complète ou une simple base : « …/v1 » devient
// « …/v1/chat/completions ».
function chatUrl(provider) {
  const raw = providerUrl(provider).replace(/\/+$/, '');
  if (!raw) return '';
  if (provider.fullUrl) return raw;
  return /\/chat\/completions$/.test(raw) ? raw : `${raw}/chat/completions`;
}

async function providerModel(provider, key) {
  if (!(provider.prefer ?? []).length) return providerDefaultModel(provider);
  if (AI_MODEL_CACHE.has(provider.label)) return AI_MODEL_CACHE.get(provider.label);

  let model = null;
  try {
    const response = await fetch(chatUrl(provider).replace(/\/chat\/completions$/, '/models'), {
      headers: { Authorization: `Bearer ${key}` },
      signal: timeout(4000),
    });
    if (response.ok) {
      const body = await response.json();
      model = chooseModel(provider, (body?.data ?? []).map((entry) => entry.id));
    }
  } catch {
    // Liste indisponible : on garde le modèle par défaut.
  }

  if (model) AI_MODEL_CACHE.set(provider.label, model);
  return model;
}

function shortError(text) {
  const raw = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!raw) return '';
  try {
    const body = JSON.parse(raw);
    const message = body?.error?.message ?? body?.error ?? body?.message ?? body?.detail;
    if (typeof message === 'string' && message.trim()) return message.trim().slice(0, 120);
  } catch {
    // Réponse non JSON : on garde le texte brut.
  }
  return raw.slice(0, 120);
}

function providerModels(provider, discovered) {
  const list = [discovered, ...(provider.fallbacks ?? []), providerDefaultModel(provider)].filter(Boolean);
  return [...new Set(list)].slice(0, 3);
}

function pause(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function contentText(content) {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content.map((part) => (typeof part === 'string' ? part : part?.text ?? '')).join('');
  }
  return '';
}

function openAIText(body) {
  const choice = body?.choices?.[0];
  return contentText(choice?.delta?.content ?? choice?.message?.content ?? choice?.text);
}

function geminiText(body) {
  return (body?.candidates?.[0]?.content?.parts ?? []).map((part) => part?.text ?? '').join('');
}

// Lit une réponse en flux SSE (OpenAI et Gemini) et transmet le texte déjà
// écrit au fur et à mesure. Le texte final reste le même qu'en réponse normale.
async function readEventStream(response, extract, onText) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let answer = '';
  let finished = false;

  const handleLine = (rawLine) => {
    const line = rawLine.trim();
    if (!line || !line.startsWith('data:')) return;
    const data = line.slice(5).trim();
    if (!data) return;
    if (data === '[DONE]') {
      finished = true;
      return;
    }
    let parsed;
    try {
      parsed = JSON.parse(data);
    } catch {
      return;
    }
    if (parsed?.error) {
      const message =
        typeof parsed.error === 'string'
          ? parsed.error
          : parsed.error.message ?? JSON.stringify(parsed.error);
      const error = new Error(message);
      error.stream = true;
      error.status = Number(parsed.error.code ?? parsed.error.status ?? 0) || 'erreur';
      throw error;
    }
    const piece = extract(parsed);
    if (piece) {
      answer += piece;
      onText?.(answer);
    }
  };

  while (!finished) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let index;
    while (!finished && (index = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, index);
      buffer = buffer.slice(index + 1);
      handleLine(line);
    }
  }
  if (!finished && buffer.trim()) handleLine(buffer);
  return answer;
}

// Un fournisseur peut ignorer « stream » et renvoyer un JSON normal : on
// accepte les deux formats.
async function readProviderAnswer(response, streaming, extract, onText) {
  const type = String(response.headers?.get?.('content-type') ?? '');
  if (streaming && typeof response.body?.getReader === 'function' && (type.includes('text/event-stream') || !type)) {
    return readEventStream(response, extract, onText);
  }
  const body = await response.json();
  const answer = extract(body);
  if (answer) onText?.(answer);
  return answer;
}

// Un 400 peut venir du modèle ou d'un paramètre : on réessaie sans
// température, puis avec les modèles de repli. Une limite de débit annonce un
// délai : on l'attend une fois au lieu d'abandonner. Aucune limite de tokens
// n'est envoyée : le modèle écrit la réponse complète. Avec onText, la réponse
// arrive en flux et le texte déjà écrit est transmis au fur et à mesure.
async function askProvider(provider, key, question, deadline, prompt = AI_DEFAULT_PROMPT, history = [], onText = null, fast = false) {
  // Fournisseur déjà gagnant : on réutilise son modèle sans relire la liste.
  // En mode rapide, on ne perd pas de temps à télécharger la liste des modèles.
  const known = AI_LAST_OK?.label === provider.label ? AI_LAST_OK.model : null;
  const discovered = known ?? (fast ? null : await providerModel(provider, key));
  const url = chatUrl(provider);
  let canStream = typeof onText === 'function' && !provider.noStream;
  let last = { status: 'réseau' };

  for (const model of providerModels(provider, discovered).slice(0, fast ? 2 : 3)) {
    for (const minimal of [false, true]) {
      for (let attempt = 0; attempt < 2; attempt += 1) {
        if (Date.now() > deadline) return last;

        const payload = {
          model,
          messages: buildMessages(prompt, history, question),
        };
        if (provider.keyless) {
          // Le service gratuit ignore le message système : on remet la
          // consigne dans le message de l'utilisateur.
          payload.messages[payload.messages.length - 1] = {
            role: 'user',
            content: composeQuestion(prompt, question),
          };
        }
        // Pas de max_tokens : pas de limite de tokens sur la réponse.
        if (!minimal) payload.temperature = 0.8;
        if (canStream) payload.stream = true;

        try {
          if (canStream) onText('');
          const response = await fetch(url, {
            method: 'POST',
            signal: timeout(Math.max(1000, Math.min(fast ? AI_FAST_REQUEST_MS : 60000, deadline - Date.now()))),
            headers: provider.keyless
              ? { 'Content-Type': 'application/json' }
              : { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
            body: JSON.stringify(payload),
          });

          if (response.ok) {
            const answer = String(
              (await readProviderAnswer(response, canStream, openAIText, onText)) ?? '',
            ).trim();
            if (answer) {
              AI_LAST_OK = { label: provider.label, model };
              return { answer, provider: provider.label, model };
            }
            last = { status: 'vide' };
            break;
          }

          const status = response.status;
          last = { status, detail: shortError(await response.text().catch(() => '')) };

          if (status === 401 || status === 403) return last;

          // Certains fournisseurs refusent « stream » : on réessaie la même
          // demande sans flux avant de passer au modèle suivant.
          if (canStream && (status === 400 || status === 404 || status === 415 || status === 422)) {
            canStream = false;
            continue;
          }

          const wait = Number((last.detail.match(/retry after (\d+)s/i) ?? [])[1]);
          const limited = status === 402 || status === 429;
          const maxWait = fast ? 0 : 12;
          if (limited && wait && wait <= maxWait && attempt === 0 && Date.now() + wait * 1000 < deadline) {
            await pause(wait * 1000 + 700);
            continue;
          }
          if (limited) return last;
          break;
        } catch (error) {
          if (error?.stream) {
            return { status: error.status ?? 'erreur', detail: shortError(error.message) };
          }
          return { status: error?.name === 'TimeoutError' ? 'lent' : 'réseau' };
        }
      }
    }
  }

  return last;
}

// Liste des modèles Gemini qui savent écrire, lue une seule fois.
async function geminiModel(key) {
  if (AI_MODEL_CACHE.has('Gemini')) return AI_MODEL_CACHE.get('Gemini');

  try {
    const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=100', {
      headers: { 'x-goog-api-key': key },
      signal: timeout(6000),
    });
    if (response.ok) {
      const body = await response.json();
      const names = (body?.models ?? [])
        .filter((model) => {
          const methods = model.supportedGenerationMethods;
          return !Array.isArray(methods) || methods.includes('generateContent');
        })
        .map((model) => String(model.name ?? '').replace(/^models\//, ''))
        .filter((id) => /flash/.test(id) && !/image|tts|embedding|live|audio|thinking/i.test(id));

      // Le plus récent d'abord : gemini-3.8-flash avant gemini-3.5-flash.
      const version = (id) => Number((id.match(/^gemini-(\d+(?:\.\d+)?)/) ?? [])[1] ?? 0);
      const classic = names.filter((id) => !/lite/i.test(id)).sort((a, b) => version(b) - version(a));
      const best = classic[0] ?? names[0];
      if (best) {
        AI_MODEL_CACHE.set('Gemini', best);
        return best;
      }
    }
  } catch {
    // Liste indisponible : les modèles de repli suffisent.
  }

  return null;
}

// Appel Gemini au format natif. Les clés « AQ. » de Google refusent
// « Authorization: Bearer » : seul l'en-tête x-goog-api-key est accepté.
async function askGemini(provider, key, question, deadline, prompt = AI_DEFAULT_PROMPT, history = [], onText = null, fast = false) {
  // En mode rapide, le modèle configuré part tout de suite : la liste des
  // modèles n'est lue qu'en mode normal, où la latence n'est pas critique.
  const discovered = AI_LAST_OK?.label === 'Gemini' ? AI_LAST_OK.model : (fast ? null : await geminiModel(key));
  const models = [discovered, provider.model, ...(provider.fallbacks ?? []), AI_MODEL_CACHE.get('Gemini')].filter(Boolean);
  const streaming = typeof onText === 'function';
  let last = { status: 'réseau' };

  for (const model of [...new Set(models)].slice(0, fast ? 3 : 5)) {
    for (const minimal of [false, true]) {
      if (Date.now() > deadline) return last;

      const payload = {
        systemInstruction: { parts: [{ text: prompt }] },
        contents: buildContents(history, question),
      };
      // Pas de maxOutputTokens : aucune limite de tokens sur la réponse.
      if (!minimal) payload.generationConfig = { temperature: 0.9 };

      const method = streaming ? 'streamGenerateContent?alt=sse' : 'generateContent';
      try {
        if (streaming) onText('');
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:${method}`,
          {
            method: 'POST',
            signal: timeout(Math.max(1000, Math.min(fast ? AI_FAST_REQUEST_MS : 60000, deadline - Date.now()))),
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
            body: JSON.stringify(payload),
          },
        );

        if (response.ok) {
          const answer = String(
            (await readProviderAnswer(response, streaming, geminiText, onText)) ?? '',
          ).trim();
          if (answer) {
            AI_LAST_OK = { label: 'Gemini', model };
            return { answer, provider: 'Gemini', model };
          }
          last = { status: 'vide' };
          break;
        }

        const status = response.status;
        last = { status, detail: shortError(await response.text().catch(() => '')) };
        // Clé fausse ou expirée : inutile d'essayer d'autres modèles.
        if (/api key not valid|api_key_invalid|invalid api key|unauthenticated/i.test(last.detail)) {
          return { status: 401, detail: last.detail };
        }
        if (status === 401 || status === 403) return last;
        // Modèle retiré ou quota du modèle atteint : chaque modèle Gemini a
        // son propre quota gratuit, on passe au modèle suivant.
        if (status === 404 || status === 429) {
          if (status === 404) AI_MODEL_CACHE.delete('Gemini');
          break;
        }
      } catch (error) {
        if (error?.stream) {
          return { status: error.status ?? 'erreur', detail: shortError(error.message) };
        }
        return { status: error?.name === 'TimeoutError' ? 'lent' : 'réseau' };
      }
    }
  }

  return last;
}

// Un fournisseur en échec est mis de côté : les questions suivantes ne
// repartent pas dans une longue boucle d'attente sur le même service.
function markProviderFailure(provider, result) {
  const now = Date.now();
  if (result.status === 401 || result.status === 403) {
    AI_COOLDOWN.set(provider.label, now + AI_COOLDOWN_MS);
  } else if (result.status === 402 || result.status === 429) {
    AI_COOLDOWN.set(provider.label, now + (provider.keyless ? AI_KEYLESS_COOLDOWN_MS : AI_QUOTA_COOLDOWN_MS));
  } else if (result.status === 'réseau' || result.status === 'lent') {
    AI_COOLDOWN.set(provider.label, now + 30_000);
  }
}

// Un candidat = un fournisseur et ses clés. En mode rapide, chaque requête est
// coupée après AI_FAST_REQUEST_MS pour ne jamais bloquer la course.
async function runFastCandidate(entry, question, fullPrompt, history, deadline, onText) {
  const { provider, keys } = entry;
  let last = { status: 'réseau' };
  let refused = keys.length > 0;
  let quotaLimited = false;

  for (const key of keys) {
    if (Date.now() > deadline) break;
    const result = await (provider.native === 'gemini' ? askGemini : askProvider)(
      provider,
      key,
      question,
      deadline,
      fullPrompt,
      history,
      onText,
      true,
    );
    if (result.answer) return result;
    last = result;
    if (result.status !== 401 && result.status !== 403) refused = false;
    if (result.status === 402 || result.status === 429) quotaLimited = true;
  }

  if (provider.keyless) markProviderFailure(provider, last);
  else if (refused) markProviderFailure(provider, { status: 401 });
  else if (quotaLimited) markProviderFailure(provider, { status: 429 });
  else markProviderFailure(provider, last);
  return last;
}

// Course rapide : Gemini part en premier. S'il tarde plus de 1,2 s, les autres
// fournisseurs prennent le relais par vagues. Le premier qui répond gagne ;
// les autres sont laissés de côté et leurs erreurs sont collectées.
async function askAIFast({ question, fullPrompt, history, scope, rememberAs, cacheKey, onText, deadline, errors }) {
  const rank = (provider) => {
    if (provider.keyless) return 1;
    if (provider.label === 'Gemini') return -2;
    if (provider.label === AI_LAST_OK?.label) return -1;
    return 0;
  };

  const entries = [];
  for (const provider of [...AI_PROVIDERS].sort((a, b) => rank(a) - rank(b))) {
    if (!providerDefaultModel(provider) || !providerUrl(provider)) continue;
    if ((AI_COOLDOWN.get(provider.label) ?? 0) > Date.now()) continue;
    const keys = provider.keyless ? [''] : keysFor(provider);
    if (!keys.length) continue;
    entries.push({ provider, keys });
  }

  if (!entries.length) {
    errors.push({ provider: 'aucun', status: 'aucune clé' });
    return { errors };
  }

  const started = [];
  let cursor = 0;
  let winner = null;

  const timeoutPromise = new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), Math.max(0, deadline - Date.now()));
    timer.unref?.();
  });

  while (!winner && cursor < entries.length && Date.now() < deadline) {
    // Le premier fournisseur (Gemini quand sa clé existe) a 1,2 s d'avance.
    // Ensuite, les vagues suivantes partent par trois pour trouver vite un
    // remplaçant.
    const waveSize = started.length === 0 ? 1 : AI_FAST_WAVE_SIZE;
    const wave = entries.slice(cursor, cursor + waveSize);
    cursor += wave.length;
    const attempts = wave.map((entry) => (async () => {
      if (Date.now() > deadline) {
        const error = { provider: entry.provider.label, status: 'lent' };
        errors.push(error);
        throw error;
      }
      // Un seul flux visible : les réponses partielles de plusieurs fournisseurs
      // ne doivent pas se mélanger dans le message Discord.
      const result = await runFastCandidate(
        entry,
        question,
        fullPrompt,
        history,
        deadline,
        started.length === 0 ? onText : null,
      );
      if (result.answer) return { result, provider: entry.provider };
      const error = { provider: entry.provider.label, ...result };
      errors.push(error);
      throw error;
    })());
    started.push(...attempts);

    const waveOutcome = await Promise.race([
      Promise.any(attempts).catch(() => null),
      pause(AI_FAST_WAVE_MS).then(() => null),
      timeoutPromise,
    ]);
    if (waveOutcome?.result?.answer) winner = waveOutcome;
  }

  if (!winner) {
    winner = await Promise.race([
      Promise.any(started).catch(() => null),
      timeoutPromise,
    ]);
  }

  if (winner?.result?.answer) {
    remember(cacheKey, winner.result);
    if (rememberAs) rememberTurn(scope, rememberAs, winner.result.answer);
    return winner.result;
  }
  return { errors };
}

function remember(cacheKey, result) {
  AI_ANSWER_CACHE.set(cacheKey, { answer: result.answer, provider: result.provider, model: result.model, at: Date.now() });
  if (AI_ANSWER_CACHE.size > 50) {
    AI_ANSWER_CACHE.delete(AI_ANSWER_CACHE.keys().next().value);
  }
}

async function askAI(question, prompt = AI_DEFAULT_PROMPT, scope = null, rememberAs = question, options = {}) {
  // La mémoire fait partie de la réponse : le cache est propre à chaque membre
  // et à chaque serveur Discord.
  const cacheKey = `${scope ?? 'anon'}:${question.trim().toLowerCase()}`;
  const cached = AI_ANSWER_CACHE.get(cacheKey);
  if (cached && Date.now() - cached.at < AI_ANSWER_TTL) {
    return { answer: cached.answer, provider: cached.provider, model: cached.model, cached: true };
  }

  const errors = [];
  const tried = new Set();
  const history = memoryFor(scope);
  const deadline = Date.now() + (Number(options.timeoutMs) || (options.preferKeyless ? 120000 : AI_FAST_TIMEOUT_MS));
  const onText = typeof options.onText === 'function' ? options.onText : null;

  // Le résumé automatique du serveur donne à LIA la mémoire longue.
  let fullPrompt = prompt;
  const guildId = String(scope ?? '').split(':')[0];
  if (/^\d{15,25}$/.test(guildId)) {
    try {
      const summary = require('../core/ai-autonome').summaryFor(guildId);
      if (summary) {
        fullPrompt = `${prompt}\n\nMémoire du serveur (analyse automatique toutes les 10 minutes) :\n${summary}`;
      }
    } catch {
      // Résumé indisponible : on répond sans.
    }
  }

  // Les questions des membres passent par la course rapide. L'analyse
  // automatique garde l'ancien chemin séquentiel, en arrière-plan.
  if (!options.preferKeyless) {
    return askAIFast({ question, fullPrompt, history, scope, rememberAs, cacheKey, onText, deadline, errors });
  }

  // L'analyse automatique demande les services gratuits d'abord pour garder
  // le quota Gemini pour les questions des membres.
  const rank = (provider) => {
    if (options.preferKeyless) return provider.keyless ? -1 : 0;
    if (provider.keyless) return 1;
    if (provider.label === 'Gemini') return -2;
    if (provider.label === AI_LAST_OK?.label) return -1;
    return 0;
  };

  for (const provider of [...AI_PROVIDERS].sort((a, b) => rank(a) - rank(b))) {
    if (!providerDefaultModel(provider) || !providerUrl(provider)) continue;
    if ((AI_COOLDOWN.get(provider.label) ?? 0) > Date.now()) continue;
    if (provider.keyless) {
      const result = await askProvider(provider, '', question, deadline, fullPrompt, history, onText);
      if (result.answer) {
        remember(cacheKey, result);
        if (rememberAs) rememberTurn(scope, rememberAs, result.answer);
        return result;
      }
      errors.push({ provider: provider.label, ...result });
      if (result.status === 401 || result.status === 403) {
        AI_COOLDOWN.set(provider.label, Date.now() + AI_COOLDOWN_MS);
      } else if (result.status === 402 || result.status === 429) {
        AI_COOLDOWN.set(provider.label, Date.now() + AI_KEYLESS_COOLDOWN_MS);
      } else if (result.status === 'réseau' || result.status === 'lent') {
        AI_COOLDOWN.set(provider.label, Date.now() + 30_000);
      }
      continue;
    }

    const candidates = keysFor(provider);
    let refused = candidates.length > 0;
    let quotaLimited = false;

    for (const key of candidates) {
      const tag = `${provider.label}:${key.slice(-8)}`;
      if (tried.has(tag)) continue;
      tried.add(tag);
      if (Date.now() > deadline) return { errors };

      const result = await (provider.native === 'gemini' ? askGemini : askProvider)(
        provider,
        key,
        question,
        deadline,
        fullPrompt,
        history,
        onText,
      );
      if (result.answer) {
        remember(cacheKey, result);
        if (rememberAs) rememberTurn(scope, rememberAs, result.answer);
        return result;
      }
      if (result.status !== 401 && result.status !== 403) refused = false;
      if (result.status === 429 || result.status === 402) quotaLimited = true;
      errors.push({ provider: provider.label, key, ...result });
    }

    // Clé refusée : inutile de réessayer ce fournisseur tout de suite. Quota
    // atteint : on le met de côté quelques minutes, le temps qu'il se recharge.
    if (refused) AI_COOLDOWN.set(provider.label, Date.now() + AI_COOLDOWN_MS);
    else if (quotaLimited) AI_COOLDOWN.set(provider.label, Date.now() + AI_QUOTA_COOLDOWN_MS);
  }

  return { errors };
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

function wordCount(text) {
  const words = String(text ?? '').trim().match(/\S+/g);
  return words ? words.length : 0;
}

async function replyLong(ctx, text) {
  const chunks = splitText(text, 1900);
  if (!chunks.length) return null;
  let first;
  try {
    first = await ctx.message.reply({
      content: chunks[0],
      allowedMentions: { parse: [], repliedUser: false },
    });
  } catch {
    first = await ctx.channel?.send?.({ content: chunks[0], allowedMentions: { parse: [] } }).catch(() => null);
  }
  for (const chunk of chunks.slice(1)) {
    await ctx.channel?.send?.({ content: chunk, allowedMentions: { parse: [] } }).catch(() => null);
  }
  return first;
}

// « +ai <question> » : un message s'affiche tout de suite, puis il est actualisé
// toutes les 0,5 s avec le nombre de mots déjà écrits pendant que LIA répond.
async function answerWithProgress(ctx, question, prompt, scope) {
  const placeholder = '💭 **LIA commence à répondre… 0 mot écrit**';
  let progress = null;
  try {
    progress = await ctx.message.reply({
      content: placeholder,
      allowedMentions: { parse: [], repliedUser: false },
    });
  } catch {
    progress = null;
  }

  let partial = '';
  let shownWords = 0;
  let shownLength = 0;
  let drawing = false;
  let closed = false;

  const draw = async () => {
    if (!progress || closed || drawing) return;
    const text = partial;
    const words = wordCount(text);
    if (words === shownWords && text.length === shownLength) return;
    shownWords = words;
    shownLength = text.length;
    drawing = true;
    try {
      let content = placeholder;
      if (text.trim()) {
        const head = `✍️ **LIA écrit… ${words} mot${words > 1 ? 's' : ''}**\n\n`;
        const room = Math.max(100, 1900 - head.length);
        const visible = text.length > room ? `…${text.slice(-(room - 1))}` : text;
        content = `${head}${visible}`;
      }
      await progress.edit({ content, allowedMentions: { parse: [] } }).catch(() => null);
    } finally {
      drawing = false;
    }
  };

  const timer = setInterval(() => {
    draw().catch(() => null);
  }, 500);

  let result;
  let thrown = null;
  try {
    result = await askAI(question, prompt || AI_DEFAULT_PROMPT, scope, question, {
      onText: (text) => {
        partial = String(text ?? '');
      },
    });
  } catch (error) {
    thrown = error;
  } finally {
    clearInterval(timer);
    closed = true;
    while (drawing) await pause(25);
  }

  if (thrown) {
    if (progress) await progress.delete().catch(() => null);
    throw thrown;
  }

  const { answer, errors = [] } = result ?? {};
  if (answer) {
    const chunks = splitText(answer, 1900);
    if (progress) {
      await progress.edit({ content: chunks[0], allowedMentions: { parse: [] } }).catch(() => null);
      for (const chunk of chunks.slice(1)) {
        await ctx.channel?.send?.({ content: chunk, allowedMentions: { parse: [] } }).catch(() => null);
      }
    } else {
      await replyLong(ctx, answer);
    }
    return { answer };
  }

  if (progress) await progress.delete().catch(() => null);
  return { errors };
}

module.exports = [
  {
    name: 'chatgpt',
    category: 'general',
    description: 'Poser une question à l’IA',
    usage: '+chatgpt <question> | +chatgpt analyse | +chatgpt serveur | +chatgpt ping on/off | +chatgpt prompt <texte> | +chatgpt oublie',
    async execute(ctx) {
      const question = ctx.args.join(' ').trim();
      if (!question) return ctx.fail('Question manquante', 'Exemple : `+chatgpt explique les intents Discord`.');

      // Un membre dans deux serveurs garde deux historiques séparés.
      const scope = `${ctx.guild?.id ?? 'dm'}:${ctx.author?.id ?? 'anon'}`;

      // « +ai oublie » : LIA repart sans souvenir de la conversation.
      if (/^(oublie|oubli|mémoire|memoire|reset memoire|reset mémoire)$/i.test(question)) {
        clearMemory(scope);
        clearUserCache(scope);
        return ctx.ok('Mémoire effacée', 'LIA a oublié tes messages. La conversation repart de zéro.');
      }

      // « +ai serveur » : montre le résumé automatique que LIA garde de ce serveur.
      if (/^serveur$/i.test(question)) {
        if (!ctx.guild?.id) {
          return ctx.fail('Serveur uniquement', 'Cette commande marche dans un serveur, pas en message privé.');
        }
        let entry = null;
        try {
          entry = require('../core/ai-autonome').infoFor(ctx.guild.id);
        } catch {
          entry = null;
        }
        if (!entry?.summary) {
          return ctx.info(
            'Résumé du serveur',
            'LIA n’a pas encore de résumé automatique pour ce serveur. Elle analyse les nouveaux messages toutes les 10 minutes. Réessaie après le prochain passage.',
            [],
            'Premier passage : environ 20 secondes après le démarrage du bot.',
          );
        }
        return ctx.info(
          'Résumé automatique',
          cut(entry.summary, 3500),
          [
            {
              name: 'Dernière analyse',
              value: entry.updatedAt ? `<t:${Math.floor(entry.updatedAt / 1000)}:R>` : 'inconnue',
            },
            { name: 'Salons suivis', value: String(entry.channels) },
          ],
          'Mémoire de LIA sur ce serveur · mise à jour toutes les 10 minutes',
        );
      }

      // « +ai analyse » : LIA lit les derniers messages du salon et les résume.
      const analyse = question.match(/^analyse(?:\s+(\d{1,3}))?$/i);
      if (analyse) {
        const cooldownKey = `${ctx.channel.id}:${ctx.author?.id ?? 'anon'}`;
        if (Date.now() - (AI_ANALYSE_COOLDOWN.get(cooldownKey) ?? 0) < AI_ANALYSE_COOLDOWN_MS) {
          return ctx.warn('Patiente un peu', 'Une analyse toutes les 10 secondes par membre.');
        }
        AI_ANALYSE_COOLDOWN.set(cooldownKey, Date.now());
        if (AI_ANALYSE_COOLDOWN.size > 500) AI_ANALYSE_COOLDOWN.clear();

        const count = Math.min(Math.max(Number(analyse[1]) || 50, 10), 100);
        const recent = await ctx.channel.messages.fetch({ limit: count }).catch(() => null);
        const transcript = recent
          ? buildTranscript(recent, {
              prefix: ctx.cfg?.prefix || '+',
              limit: 100,
              maxLength: 12000,
              maxLine: 400,
            })
          : '';
        if (!transcript) return ctx.fail('Rien à analyser', 'Ce salon n’a pas assez de messages récents.');

        if (typeof ctx.channel.sendTyping === 'function') await ctx.channel.sendTyping().catch(() => null);
        const prompt =
          'Tu es LIA, l’IA de VORTEX AGENT. Analyse les messages du salon : sujets, ambiance, tensions, décisions. Réponds en français, en 3 à 5 puces très courtes, avec ton insolent. Pas de titre.';
        const { answer, errors = [] } = await askAI(
          `Messages du salon #${ctx.channel.name ?? 'salon'} :\n${transcript}`,
          prompt,
          scope,
          // Un résumé de salon ne doit pas entrer dans la mémoire de la conversation.
          null,
        );
        if (answer) {
          return replyLong(ctx, answer);
        }
        const first = errors[0];
        return ctx.fail(
          'Analyse impossible',
          `Aucun serveur n’a répondu${first ? ` (${first.provider} ${first.status})` : ''}.`,
        );
      }

      // « +ai ping » : couper ou remettre les réponses aux mentions.
      const ping = question.match(/^ping(?:\s+(on|off|activé|active|désactivé|desactive|desactivé))?$/i);
      if (ping) {
        if (!ctx.guild?.id) return ctx.fail('Serveur uniquement', 'Cette commande marche dans un serveur, pas en message privé.');

        const settings = db.getSettings();
        if (!Array.isArray(settings.aiPingOff)) settings.aiPingOff = [];
        const active = !settings.aiPingOff.includes(ctx.guild.id);

        if (!ping[1]) {
          return ctx.info(
            'LIA sur mention',
            active
              ? 'Activée sur ce serveur. `+ai ping off` coupe les réponses aux mentions.'
              : 'Désactivée sur ce serveur. `+ai ping on` les remet.',
          );
        }
        if (!isOwner(ctx.author)) return ctx.fail('Réservé au propriétaire', 'Seul le propriétaire peut changer ce réglage.');

        const enable = /^(on|activé|active)$/i.test(ping[1]);
        if (enable) {
          settings.aiPingOff = settings.aiPingOff.filter((id) => id !== ctx.guild.id);
        } else if (!settings.aiPingOff.includes(ctx.guild.id)) {
          settings.aiPingOff.push(ctx.guild.id);
        }
        db.save();
        return ctx.ok(
          enable ? 'Mentions activées' : 'Mentions désactivées',
          enable ? 'LIA répond de nouveau quand on la mentionne.' : 'LIA ne répond plus aux mentions sur ce serveur.',
        );
      }

      // « +ai prompt » : voir ou changer la consigne donnée au modèle.
      if (/^prompt\b/i.test(question)) {
        if (!isOwner(ctx.author)) {
          return ctx.fail('Réservé au propriétaire', 'Seul le propriétaire peut changer le prompt.');
        }

        const body = question.replace(/^prompt\s*/i, '').trim();
        const saved = String(db.getSettings().aiPrompt ?? '').trim();

        if (!body || body === '""' || body === "''") {
          return ctx.info('Prompt actuel', cut(saved || AI_DEFAULT_PROMPT, 1200), [
            { name: 'Changer', value: '`+ai prompt <texte>`' },
            { name: 'Défaut', value: '`+ai prompt reset`' },
          ]);
        }

        if (/^(reset|défaut|defaut)$/i.test(body)) {
          db.getSettings().aiPrompt = '';
          db.save();
          AI_ANSWER_CACHE.clear();
          return ctx.ok('Prompt réinitialisé', cut(AI_DEFAULT_PROMPT, 800));
        }

        db.getSettings().aiPrompt = body.slice(0, 1000);
        db.save();
        AI_ANSWER_CACHE.clear();
        return ctx.ok('Prompt enregistré', cut(body, 800));
      }

      // Diagnostic : « +ai test » essaie chaque fournisseur et donne son état.
      if (/^(test|tester)$/i.test(question)) {
        if (!isOwner(ctx.author)) {
          return ctx.fail('Réservé au propriétaire', 'Seul le propriétaire peut tester les clés.');
        }
        if (!aiKeys().length) return ctx.warn('Aucune clé', 'Aucune variable IA n’est remplie dans GitHub.');

        const lines = [];
        for (const provider of AI_PROVIDERS) {
          if (provider.keyless) continue;
          if (!providerDefaultModel(provider) || !providerUrl(provider)) {
            lines.push(`⚪ **${provider.label}** : pas de modèle`);
            continue;
          }
          const key = keysFor(provider)[0] ?? null;
          if (!key) {
            lines.push(`⚪ **${provider.label}** : pas de clé`);
            continue;
          }

          const started = Date.now();
          const result = await (provider.native === 'gemini' ? askGemini : askProvider)(
            provider,
            key,
            'Réponds seulement : OK',
            Date.now() + 6000,
          );
          const seconds = ((Date.now() - started) / 1000).toFixed(1);
          lines.push(
            result.answer
              ? `✅ **${provider.label}** : ${seconds} s (${result.model})`
              : `❌ **${provider.label}** : ${result.status}${result.detail ? ` — ${result.detail.slice(0, 60)}` : ''}`,
          );
        }

        return ctx.message.reply({
          content: cut(lines.join('\n'), 1900),
          allowedMentions: { parse: [], repliedUser: false },
        });
      }

      // Diagnostic : « +ai cle » montre la clé reçue, masquée au milieu.
      if (/^(cle|clé|cles|clés|key|debug|diag)$/i.test(question)) {
        const shown = AI_KEY_VARS.map((name) => ({ name, key: cleanKey(process.env[name]) })).filter((entry) => entry.key);
        if (!shown.length) {
          return ctx.info(
            'Aucune clé',
            'Aucune variable IA n’est remplie. `+ai` marche quand même avec les services gratuits Free.ai, Kilo et Pollinations.',
            [],
            'Secret : GitHub > Settings > Secrets and variables > Actions.',
          );
        }
        return ctx.info(
          'Clés reçues',
          shown.slice(0, 6).map((entry) => `**${entry.name}** : ${keyLabel(entry.key)}`).join('\n'),
          [],
          'Seuls les 4 premiers et 4 derniers caractères sont montrés.',
        );
      }

      const custom = String(db.getSettings().aiPrompt ?? '').trim();
      const { answer, errors = [] } = await answerWithProgress(
        ctx,
        question,
        custom || AI_DEFAULT_PROMPT,
        scope,
      );
      if (answer) return;

      const detail = errors
        .map((entry) =>
          entry.detail ? `${entry.provider} ${entry.status} : ${entry.detail}` : `${entry.provider} ${entry.status}`,
        )
        .join(' · ');
      const received = aiKeys().map(keyLabel).join(' · ');
      if (errors.length && errors.every((entry) => entry.status === 401 || entry.status === 403)) {
        return ctx.warn(
          'Clé refusée',
          `Aucun fournisseur n’accepte cette clé (${cut(received, 90)}). Vérifie qu’elle est complète et qu’elle vient bien d’un service IA.`,
          [],
          cut(detail, 150),
        );
      }
      return ctx.fail(
        'Réponse impossible',
        `Aucun fournisseur n’a répondu. Clé reçue : ${cut(received || 'aucune', 100)}.`,
        detail ? [{ name: 'Dernières erreurs', value: cut(detail, 900) }] : [],
        'Les services gratuits prennent le relais quand la clé est épuisée. Réessaie dans un instant.',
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

      const removedOwner = require('../core/owners').removeOwner(id);
      const grants = ctx.cfg.permissionGrants ?? {};

      for (const [name, grant] of Object.entries(grants)) {
        for (const field of ['roles', 'users']) {
          if (!Array.isArray(grant?.[field])) continue;
          grant[field] = grant[field].filter((value) => value !== id);
        }
        if (!grant.roles?.length && !grant.users?.length) delete grants[name];
      }

      if (!removedOwner) {
        return ctx.info('Pas propriétaire', `<@${id}> n’est pas dans la liste des propriétaires.`);
      }

      db.save();
      return ctx.ok('Propriétaire retiré', `<@${id}> n’a plus les droits du bot.`);
    },
  },
];

// LIA dans le chat réutilise le même moteur que +ai.
module.exports.askAI = askAI;
module.exports.AI_DEFAULT_PROMPT = AI_DEFAULT_PROMPT;
