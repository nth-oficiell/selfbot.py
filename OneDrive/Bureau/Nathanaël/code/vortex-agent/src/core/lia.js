'use strict';

/*--------------------------------------------------------------------------
  LIA — cerveau de VORTEX AGENT
  Mémoire courte par utilisateur, consigne système améliorée, fallback
  Pollinations toujours disponible. Aucune clé n'est obligatoire.
--------------------------------------------------------------------------*/

const fs = require('node:fs');
const path = require('node:path');

const DATA_DIR = path.join(__dirname, '..', '..', 'data');
const MEMORY_FILE = path.join(DATA_DIR, 'lia-memory.json');

const DEFAULT_PROMPT = `Tu es LIA, l'intelligence embarquée de VORTEX AGENT.
Tu réponds en français, de manière directe, un peu impertinente et sans langue de bois.
Sois drôle, insolent, moqueur si besoin, mais sans haine raciale ou religieuse, sans homophobie et sans menace réelle.
Garde les réponses courtes (1 à 3 phrases). Ne te présente pas comme un modèle de langage.
Ton créateur est nth.`;

const MAX_HISTORY = 8; // derniers échanges conservés par utilisateur
let memory = {};

function loadMemory() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(MEMORY_FILE)) {
      memory = JSON.parse(fs.readFileSync(MEMORY_FILE, 'utf8'));
      if (!memory || typeof memory !== 'object') memory = {};
    }
  } catch {
    memory = {};
  }
}

function saveMemory() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${MEMORY_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(memory, null, 2));
    fs.renameSync(tmp, MEMORY_FILE);
  } catch {
    // Écriture non critique : on continue sans sauvegarder.
  }
}

function getHistory(userId) {
  const key = String(userId);
  return memory[key] || [];
}

function pushHistory(userId, role, content) {
  const key = String(userId);
  const list = memory[key] || [];
  list.push({ role, content, at: Date.now() });
  memory[key] = list.slice(-MAX_HISTORY * 2);
}

function clearHistory(userId) {
  delete memory[String(userId)];
  saveMemory();
}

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

  const patterns = [
    /xai-[A-Za-z0-9_-]{16,}/,
    /AQ\.[A-Za-z0-9._-]{20,}/,
    /gsk_[A-Za-z0-9]{20,}/,
    /AIza[0-9A-Za-z_-]{20,}/,
    /sk-or-v1-[A-Za-z0-9]{16,}/,
    /sk-(?:proj-)?[A-Za-z0-9_-]{16,}/,
    /[0-9a-f]{32}/i,
  ];
  for (const pattern of patterns) {
    const hit = raw.match(pattern);
    if (hit) return hit[0];
  }
  return raw;
}

function aiKeys() {
  const seen = new Set();
  const keys = [];
  const names = [
    'API_MISTRAL', 'MISTRAL_API_KEY', 'GROQ_API_KEY', 'XAI_API_KEY',
    'GROK_API_KEY', 'GEMINI_API_KEY', 'GOOGLE_API_KEY', 'OPENROUTER_API_KEY',
    'BASETEN_API_KEY',
  ];
  for (const name of names) {
    const key = cleanKey(process.env[name]);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    keys.push(key);
  }
  return keys;
}

function keyLabel(key) {
  if (!key) return 'aucune clé';
  const kind = [
    [/^xai-/, 'Grok'],
    [/^gsk_/, 'Groq'],
    [/^AIza|^AQ\./, 'Gemini'],
    [/^sk-or-/, 'OpenRouter'],
    [/^sk-proj-|^sk-/, 'OpenAI'],
    [/^[0-9a-f]{32}$/i, 'Mistral'],
  ].find(([pattern]) => pattern.test(key));
  return `${kind ? kind[1] : 'format inconnu'}, ${key.length} car., ${key.slice(0, 4)}…${key.slice(-4)}`;
}

function timeout(ms = 8000) {
  return AbortSignal.timeout(ms);
}

function shortError(text) {
  const raw = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!raw) return '';
  try {
    const body = JSON.parse(raw);
    const message =
      body?.error?.message ?? body?.error ?? body?.message ?? body?.detail;
    if (typeof message === 'string' && message.trim()) return message.trim().slice(0, 120);
  } catch {
    // Réponse non JSON : texte brut.
  }
  return raw.slice(0, 120);
}

const AI_PROVIDERS = [
  {
    label: 'Gemini',
    keys: ['GEMINI_API_KEY', 'GOOGLE_API_KEY'],
    prefixes: ['AIza', 'AQ.'],
    native: 'gemini',
    url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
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
    prefer: [/llama-3\.3-70b/, /llama-3\.1-70b/],
    fallbacks: ['llama-3.1-8b-instant'],
  },
  {
    label: 'Grok',
    keys: ['XAI_API_KEY', 'GROK_API_KEY'],
    prefixes: ['xai-'],
    url: 'https://api.x.ai/v1/chat/completions',
    model: 'grok-4-fast-non-reasoning',
    tokenParam: 'max_completion_tokens',
    prefer: [/^grok-4-fast-non-reasoning$/, /^grok-4-fast/, /^grok-4/, /^grok-3-mini/, /^grok/],
    fallbacks: ['grok-4', 'grok-3-mini'],
  },
  {
    label: 'OpenRouter',
    keys: ['OPENROUTER_API_KEY'],
    prefixes: ['sk-or-'],
    url: 'https://openrouter.ai/api/v1/chat/completions',
    model: 'meta-llama/llama-3.3-70b-instruct:free',
    tokenParam: 'max_completion_tokens',
    prefer: [/llama-3\.3-70b.*:free/, /:free$/],
    fallbacks: ['google/gemma-3-27b-it:free'],
  },
  {
    label: 'Mistral',
    keys: ['API_MISTRAL', 'MISTRAL_API_KEY'],
    prefixes: [],
    url: 'https://api.mistral.ai/v1/chat/completions',
    model: 'mistral-small-latest',
    prefer: [/^mistral-small/, /^mistral-medium/],
  },
  {
    label: 'Pollinations',
    keys: [],
    keyless: true,
    url: 'https://text.pollinations.ai/openai',
    model: 'openai',
  },
];

let AI_LAST_OK = null;
const AI_COOLDOWN = new Map();
const AI_COOLDOWN_MS = 3 * 60 * 1000;
const AI_MODEL_CACHE = new Map();

function chooseModel(provider, ids) {
  const usable = ids.filter(
    (id) =>
      typeof id === 'string' &&
      !/embed|whisper|tts|guard|moderation|rerank|dall|image|audio|transcri/i.test(id),
  );
  for (const pattern of provider.prefer ?? []) {
    const hit = usable.find((id) => pattern.test(id));
    if (hit) return hit;
  }
  return usable[0] ?? null;
}

async function providerModel(provider, key) {
  if (!(provider.prefer ?? []).length) return provider.model || null;
  if (AI_MODEL_CACHE.has(provider.label)) return AI_MODEL_CACHE.get(provider.label);

  let model = null;
  try {
    const response = await fetch(provider.url.replace(/\/chat\/completions$/, '/models'), {
      headers: { Authorization: `Bearer ${key}` },
      signal: timeout(4000),
    });
    if (response.ok) {
      const body = await response.json();
      model = chooseModel(provider, (body?.data ?? []).map((entry) => entry.id));
    }
  } catch {
    // Liste indisponible : modèle par défaut.
  }
  if (model) AI_MODEL_CACHE.set(provider.label, model);
  return model;
}

function pause(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function providerModels(provider, discovered) {
  const list = [discovered, ...(provider.fallbacks ?? []), provider.model].filter(Boolean);
  return [...new Set(list)].slice(0, 2);
}

async function askProvider(provider, key, question, deadline, prompt = DEFAULT_PROMPT) {
  const known = AI_LAST_OK?.label === provider.label ? AI_LAST_OK.model : null;
  const discovered = known ?? (await providerModel(provider, key));
  let last = { status: 'réseau' };

  for (const model of providerModels(provider, discovered)) {
    for (const minimal of [false, true]) {
      for (let attempt = 0; attempt < 2; attempt += 1) {
        if (Date.now() > deadline) return last;

        const payload = {
          model,
          messages: [
            { role: 'system', content: prompt },
            { role: 'user', content: `${prompt}\n\nQuestion de l'utilisateur : ${question.slice(0, 2000)}` },
          ],
        };
        if (!minimal) payload[provider.tokenParam || 'max_tokens'] = 200;

        try {
          const response = await fetch(provider.url, {
            method: 'POST',
            signal: timeout(10000),
            headers: provider.keyless
              ? { 'Content-Type': 'application/json' }
              : { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
            body: JSON.stringify(payload),
          });

          if (response.ok) {
            const body = await response.json();
            const answer = body?.choices?.[0]?.message?.content;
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

          const wait = Number((last.detail.match(/retry after (\d+)s/i) ?? [])[1]);
          const limited = status === 402 || status === 429;
          if (limited && wait && wait <= 12 && attempt === 0 && Date.now() + wait * 1000 < deadline) {
            await pause(wait * 1000 + 700);
            continue;
          }
          if (limited) return last;
          break;
        } catch (error) {
          return { status: error?.name === 'TimeoutError' ? 'lent' : 'réseau' };
        }
      }
    }
  }

  return last;
}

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
      const version = (id) => Number((id.match(/^gemini-(\d+(?:\.\d+)?)/) ?? [])[1] ?? 0);
      const classic = names.filter((id) => !/lite/i.test(id)).sort((a, b) => version(b) - version(a));
      const best = classic[0] ?? names[0];
      if (best) {
        AI_MODEL_CACHE.set('Gemini', best);
        return best;
      }
    }
  } catch {
    // Liste indisponible.
  }
  return null;
}

async function askGemini(provider, key, question, deadline, prompt = DEFAULT_PROMPT) {
  const discovered = AI_LAST_OK?.label === 'Gemini' ? AI_LAST_OK.model : await geminiModel(key);
  const models = [discovered, provider.model, ...(provider.fallbacks ?? []), AI_MODEL_CACHE.get('Gemini')].filter(Boolean);
  let last = { status: 'réseau' };

  for (const model of [...new Set(models)].slice(0, 5)) {
    for (const minimal of [false, true]) {
      if (Date.now() > deadline) return last;

      const payload = {
        systemInstruction: { parts: [{ text: prompt }] },
        contents: [{ role: 'user', parts: [{ text: `${prompt}\n\nQuestion de l'utilisateur : ${question.slice(0, 2000)}` }] }],
      };
      if (!minimal) payload.generationConfig = { maxOutputTokens: 200 };

      try {
        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
          {
            method: 'POST',
            signal: timeout(10000),
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
            body: JSON.stringify(payload),
          },
        );

        if (response.ok) {
          const body = await response.json();
          const answer = (body?.candidates?.[0]?.content?.parts ?? [])
            .map((part) => part?.text ?? '')
            .join('')
            .trim();
          if (answer) {
            AI_LAST_OK = { label: 'Gemini', model };
            return { answer, provider: 'Gemini', model };
          }
          last = { status: 'vide' };
          break;
        }

        const status = response.status;
        last = { status, detail: shortError(await response.text().catch(() => '')) };
        if (/api key not valid|api_key_invalid|invalid api key|unauthenticated/i.test(last.detail)) {
          return { status: 401, detail: last.detail };
        }
        if (status === 404) AI_MODEL_CACHE.delete('Gemini');
        if (status === 401 || status === 403 || status === 429) return last;
      } catch (error) {
        return { status: error?.name === 'TimeoutError' ? 'lent' : 'réseau' };
      }
    }
  }

  return last;
}

async function askRaw(question, prompt = DEFAULT_PROMPT) {
  const errors = [];
  const keys = aiKeys();
  const tried = new Set();
  const deadline = Date.now() + 25000;

  const rank = (provider) =>
    provider.label === AI_LAST_OK?.label ? -1 : provider.keyless ? 1 : 0;

  for (const provider of [...AI_PROVIDERS].sort((a, b) => rank(a) - rank(b))) {
    if (!provider.model) continue;
    if ((AI_COOLDOWN.get(provider.label) ?? 0) > Date.now()) continue;

    if (provider.keyless) {
      const result = await askProvider(provider, '', question, deadline, prompt);
      if (result.answer) return result;
      errors.push({ provider: provider.label, ...result });
      continue;
    }

    const own = provider.keys.map((name) => cleanKey(process.env[name])).filter(Boolean);
    const candidates = (own.length ? own : keys).filter((key) => {
      if (provider.prefixes?.some((prefix) => key.startsWith(prefix))) return true;
      const kind = [
        [/^xai-/, 'Grok'],
        [/^gsk_/, 'Groq'],
        [/^AIza|^AQ\./, 'Gemini'],
        [/^sk-or-/, 'OpenRouter'],
        [/^sk-proj-|^sk-/, 'OpenAI'],
        [/^[0-9a-f]{32}$/i, 'Mistral'],
      ].find(([pattern]) => pattern.test(key));
      if (!kind) return true;
      return kind[1] === provider.label;
    });
    let refused = candidates.length > 0;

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
        prompt,
      );
      if (result.answer) return result;
      if (result.status !== 401 && result.status !== 403) refused = false;
      errors.push({ provider: provider.label, key, ...result });
    }

    if (refused) AI_COOLDOWN.set(provider.label, Date.now() + AI_COOLDOWN_MS);
  }

  return { errors };
}

/*--------------------------------------------------------------------------
  API publique : LIA.ask(userId, question, options)
  - question : texte de l'utilisateur
  - options.prompt : consigne personnalisée (propriétaire)
  - options.forget : effacer l'historique de cet utilisateur avant de répondre
  Retourne { answer, provider, model, cached }
--------------------------------------------------------------------------*/
async function ask(userId, question, options = {}) {
  if (options.forget) clearHistory(userId);

  const customPrompt = String(options.prompt ?? '').trim() || DEFAULT_PROMPT;
  const cachedHistory = getHistory(userId);

  // Contexte : on injecte les derniers échanges pour que LIA se souvienne.
  const contextQuestion = cachedHistory.length
    ? cachedHistory.map((entry) => `${entry.role === 'user' ? 'Utilisateur' : 'LIA'}: ${entry.content}`).join('\n') + `\nUtilisateur: ${question}`
    : question;

  const result = await askRaw(contextQuestion, customPrompt);

  if (result.answer) {
    pushHistory(userId, 'user', question);
    pushHistory(userId, 'assistant', result.answer);
    saveMemory();
  }

  return result;
}

function getSettings() {
  try {
    const settingsPath = path.join(DATA_DIR, 'lia-settings.json');
    if (fs.existsSync(settingsPath)) return JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
  } catch {
    // fichier absent
  }
  return { prompt: DEFAULT_PROMPT };
}

function setPrompt(newPrompt) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(
      path.join(DATA_DIR, 'lia-settings.json'),
      JSON.stringify({ prompt: newPrompt }, null, 2),
    );
  } catch {
    // non critique
  }
}

function resetPrompt() {
  try {
    fs.unlinkSync(path.join(DATA_DIR, 'lia-settings.json'));
  } catch {
    // déjà absent
  }
}

loadMemory();

module.exports = {
  ask,
  clearHistory,
  getHistory,
  getSettings,
  setPrompt,
  resetPrompt,
  DEFAULT_PROMPT,
  aiKeys,
  keyLabel,
  AI_PROVIDERS,
  askRaw,
};
