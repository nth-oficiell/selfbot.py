'use strict';

/*--------------------------------------------------------------------------
  LIA — commande IA de VORTEX AGENT
  Utilisation : +lia <question> | +lia prompt | +lia test | +lia cle | +lia reset | +lia historique
  Aliases : +ai, +chatgpt
--------------------------------------------------------------------------*/

const comp = require('../core/components');
const db = require('../core/database');
const { COLORS } = require('../core/constants');
const { isOwner } = require('../core/owners');
const { cut } = require('../core/helpers');
const LIA = require('../core/lia');

function ownerOnly(ctx) {
  if (isOwner(ctx.author)) return true;
  ctx.fail('Réservé au propriétaire', 'Cette commande est réservée au propriétaire du bot.');
  return false;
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

module.exports = [
  {
    name: 'lia',
    aliases: ['ai', 'chatgpt'],
    category: 'utilities',
    description: 'Parler à LIA, le cerveau de VORTEX AGENT',
    usage: '+lia <question> | +lia prompt | +lia test | +lia cle | +lia reset | +lia historique',
    async execute(ctx) {
      const question = ctx.args.join(' ').trim();
      if (!question) {
        return ctx.fail('Question manquante', `Exemple : \`${ctx.prefix}lia explique les intents Discord\`.`);
      }

      const lower = question.toLowerCase();

      // +lia prompt — voir / changer la consigne système (propriétaire).
      if (/^prompt\b/i.test(lower)) {
        if (!ownerOnly(ctx)) return;
        const body = lower.replace(/^prompt\s*/i, '').trim();
        const saved = String(LIA.getSettings().prompt ?? '').trim();

        if (!body || body === '""' || body === "''") {
          return ctx.info(
            'Prompt actuel de LIA',
            cut(saved || LIA.DEFAULT_PROMPT, 1400),
            [
              { name: 'Changer', value: `\`${ctx.prefix}lia prompt <texte>\`` },
              { name: 'Défaut', value: `\`${ctx.prefix}lia prompt reset\`` },
            ],
          );
        }

        if (/^(reset|défaut|defaut)$/i.test(body)) {
          LIA.resetPrompt();
          return ctx.ok('Prompt réinitialisé', cut(LIA.DEFAULT_PROMPT, 900));
        }

        LIA.setPrompt(body.slice(0, 1200));
        return ctx.ok('Prompt de LIA enregistré', cut(body, 900));
      }

      // +lia test — essayer chaque fournisseur (propriétaire).
      if (/^(test|tester)$/i.test(lower)) {
        if (!ownerOnly(ctx)) return;
        const keys = LIA.aiKeys();
        if (!keys.length) {
          return ctx.warn('Aucune clé', 'Aucune variable IA n’est remplie. LIA utilise quand même Pollinations (gratuit).');
        }

        const lines = [];
        for (const provider of LIA.AI_PROVIDERS) {
          if (provider.keyless) continue;
          const key = keys.find((k) => {
            if (provider.prefixes?.some((p) => k.startsWith(p))) return true;
            const kind = [
              [/^xai-/, 'Grok'],
              [/^gsk_/, 'Groq'],
              [/^AIza|^AQ\./, 'Gemini'],
              [/^sk-or-/, 'OpenRouter'],
              [/^sk-proj-|^sk-/, 'OpenAI'],
              [/^[0-9a-f]{32}$/i, 'Mistral'],
            ].find(([p]) => p.test(k));
            if (!kind) return true;
            return kind[1] === provider.label;
          });
          if (!key) {
            lines.push(`⚪ **${provider.label}** : pas de clé`);
            continue;
          }

          const started = Date.now();
          const result = await LIA.askRaw('Réponds seulement : OK', LIA.getSettings().prompt || LIA.DEFAULT_PROMPT);
          const seconds = ((Date.now() - started) / 1000).toFixed(1);
          lines.push(result.answer ? `✅ **${provider.label}** : ${seconds} s` : `❌ **${provider.label}** : ${result.status}`);
        }

        return ctx.message.reply({
          content: cut(lines.join('\n'), 1900),
          allowedMentions: { parse: [], repliedUser: false },
        });
      }

      // +lia cle — afficher les clés reçues, masquées.
      if (/^(cle|clé|cles|clés|key|debug|diag)$/i.test(lower)) {
        const shown = LIA.aiKeys().map((key) => `**${keyLabel(key)}**`).join('\n');
        if (!shown) {
          return ctx.info('Aucune clé', 'Aucune variable IA n’est remplie. `+lia` marche avec le service gratuit Pollinations.');
        }
        return ctx.info('Clés reçues', shown, [], 'Seuls les 4 premiers et 4 derniers caractères sont montrés.');
      }

      // +lia reset — effacer l'historique de la conversation.
      if (/^(reset|oublie|oublier|efface|effacer)$/i.test(lower) && !/prompt/i.test(lower)) {
        LIA.clearHistory(ctx.author.id);
        return ctx.ok('Mémoire effacée', 'LIA ne se souvient plus de nos échanges précédents.');
      }

      // +lia historique — afficher les derniers échanges.
      if (/^(historique|history|mémoire|memoire)$/i.test(lower)) {
        const history = LIA.getHistory(ctx.author.id);
        if (!history.length) {
          return ctx.info('Mémoire vide', 'Aucun échange enregistré avec LIA pour le moment.');
        }
        const lines = history.map((entry) => `**${entry.role === 'user' ? 'Utilisateur' : 'LIA'}**: ${cut(entry.content, 200)}`).join('\n');
        return ctx.info('Derniers échanges', cut(lines, 1800));
      }

      // Question normale : LIA répond avec sa mémoire courte.
      const custom = String(db.getSettings().aiPrompt ?? '').trim();
      const prompt = custom || LIA.getSettings().prompt || LIA.DEFAULT_PROMPT;

      const result = await LIA.ask(ctx.author.id, question, { prompt });
      if (result.answer) {
        return ctx.message.reply({
          content: cut(result.answer, 1900),
          allowedMentions: { parse: [], repliedUser: false },
        });
      }

      const detail = (result.errors ?? [])
        .map((entry) => entry.detail ? `${entry.provider} ${entry.status} : ${entry.detail}` : `${entry.provider} ${entry.status}`)
        .join(' · ');
      const received = LIA.aiKeys().map(LIA.keyLabel).join(' · ');
      if (result.errors && result.errors.every((entry) => entry.status === 401 || entry.status === 403)) {
        return ctx.warn(
          'Clé refusée',
          `Aucun fournisseur n’accepte cette clé (${cut(received || 'aucune', 90)}). Vérifie qu’elle est complète.`,
          [],
          cut(detail, 150),
        );
      }
      return ctx.fail(
        'Réponse impossible',
        `Aucun fournisseur n’a répondu. Clé reçue : ${cut(received || 'aucune', 100)}.`,
        [],
        cut(detail, 240),
      );
    },
  },
];
