# 🤡 〢 VORTEX AGENT

Le bot Discord tout-en-un pour gérer ton serveur : modération, sécurité, tickets, journaux, automatisations et bien plus. Toutes les commandes utilisent le préfixe `+`, sans slash command.

---

## 🍃 〢 Menu

- [📩・Installer](#deploys)
- [⚙️・Configuration](#setup)
- [🧩・Commandes](#commandes)
- [💼・Conditions](#terms)
- [🕵️‍♂️・Auteurs](#authors)

## <a id="deploys"></a>📩 〢 Installer

Un seul fichier fait tout : `deploy.js`.

```bash
node deploy.js
```

Le script vérifie Node.js, télécharge le code depuis GitHub, installe les dépendances, demande le token, crée le fichier `.env` puis démarre le bot.

Options utiles :

```bash
node deploy.js --no-start     # installer sans démarrer
node deploy.js --no-update    # ne pas chercher la dernière version
node deploy.js --help
```

Hébergement gratuit : GitHub Actions relance le bot toutes les 6 heures et après chaque relance manuelle.

## <a id="setup"></a>📁 〢 Configuration

1. Installe [Node.js](https://nodejs.org/) 20 ou plus récent.
2. Télécharge les [fichiers](https://github.com/nth-oficiell/selfbot.py/archive/refs/heads/main.zip) ou clone le dépôt.
3. Lance `node deploy.js` et colle le token du bot.
4. Le bot démarre, puis configure les tickets avec `+ticket categorie`, `+ticket salon` et `+ticket logs`.

## <a id="commandes"></a>🧩 〢 Commandes

172 commandes à préfixe `+` (préfixe modifiable avec `+prefix`), dont les fonctionnalités de **Snoway Bot** et **Snoway V3** : informations membres et serveur, modération avancée (hide, lockall, mute, banlist, derank, clearallwars), journaux dédiés, snipe et snipedit, musique (play, queue, skip, volume, loop, lyrics), captcha à boutons, modèles de messages, outils propriétaire, utilitaires et commandes amusantes.

La configuration se fait par menus de sélection : `+config` ouvre les sections, puis un menu pour le réglage et un menu pour la valeur (salon, rôle, on/off, nombre). `+captcha`, `+logs` et `+ticket` utilisent aussi des sélecteurs.

Raccourcis : `+h` pour `+help`, `+p` pour `+ping`, `+b` pour `+ban`, `+k` pour `+kick`, `+m` pour `+mute`, `+w` pour `+warn`, `+c` pour `+clear`, `+t` pour `+ticket`, `+cfg` pour `+config`, `+av` pour `+avatar`, `+si` pour `+serverinfo`, `+ui` pour `+userinfo`, `+ai` pour `+chatgpt`, et d'autres dans `src/core/aliases.js`.

`+chatgpt` (ou `+ai`) essaie plusieurs fournisseurs dans l’ordre : Groq, Grok, Gemini, OpenRouter, Baseten, Mistral, puis **Pollinations**, qui marche sans clé. Une seule clé valide suffit.

Le nom du secret importe peu : le bot lit la clé, puis l’essaie sur chaque fournisseur jusqu’à ce qu’un l’accepte. Une clé sans préfixe connu marche donc aussi.

| Préfixe (indice) | Fournisseur |
| --- | --- |
| `gsk_` | Groq |
| `AIza` ou `AQ.` | Gemini |
| `xai-` | Grok (xAI) |
| `sk-or-` | OpenRouter |

Le prompt système impose une réponse en français, courte, et indique que le créateur du bot est **nth**. Le ton est volontairement grande gueule : l’IA a le droit d’insulter, de clasher et d’être sadique, sans haine raciale ou religieuse, sans homophobie et sans menace réelle.

La réponse part en **texte simple**, sans embed. Les erreurs gardent leur panneau.

`+ai test` (propriétaire) essaie chaque fournisseur et affiche son état : ✅ avec le temps, ou ❌ avec le code et le message.

Vitesse : le dernier fournisseur qui a répondu repasse en premier, son modèle est gardé en mémoire, et un fournisseur qui a refusé la clé est ignoré 3 minutes. Le bot abandonne après 25 secondes au total. Le pied du panneau affiche le temps de réponse.

`+ai prompt` affiche la consigne envoyée au modèle. `+ai prompt <texte>` la remplace et `+ai prompt reset` remet celle d’origine (propriétaire seulement). Une même question reposée dans les 10 minutes reçoit la réponse du cache, sans nouvel appel.

Le modèle est lu dans la liste du fournisseur, donc un nouveau nom de modèle ne casse rien. Après une erreur `400`, le bot réessaie sans limite de tokens, puis avec un autre modèle. Une clé est nettoyée avant usage : guillemets, `Bearer`, nom de variable et espaces en trop sont retirés.

`+restart confirmer` (propriétaire) coupe le bot et le relance sur place en une dizaine de secondes : le processus sort avec le code 75, et le workflow GitHub le relance dans la même tâche.

Gemini utilise `gemini-3.8-flash` (Gemini 2.5 Flash est retiré depuis le 1er décembre 2026), avec des modèles de repli 3.6, 3.5 et 3.5 Flash-Lite. Le bot lit aussi la liste des modèles pour prendre le plus récent.

Gemini est appelé au format natif avec l’en-tête `x-goog-api-key` : les nouvelles clés Google (`AQ.…`, créées dans AI Studio) refusent `Authorization: Bearer`.

`+ai cle` montre la clé reçue, masquée au milieu (`xai-…9f2a`), avec sa longueur et son fournisseur probable : c’est le moyen de voir si GitHub a stocké la bonne valeur. En cas d’échec, le panneau affiche le message exact du fournisseur. `+osu` attend `OSU_API_KEY`.

```text
+help            liste des catégories
+help all        liste complète
+help <commande> détail d'une commande
```

Catégories :

- **Modération** : sanctions, salons, avertissements, historique.
- **Sécurité** : anti-raid, anti-spam, filtres, auto-modération.
- **Tickets** : support, notes, réclamations, transcriptions, notes.
- **Administration** : configuration, journaux, sauvegardes, embeds, giveaways.
- **Automatisation** : bienvenue, départ, rôles automatiques, réponses, planning.
- **Utilitaires** : aide, informations, avatar, serveur, fun, rôle-menu.

## <a id="terms"></a>💼 〢 Conditions

- [x] Usage éducatif uniquement.
- [x] Le code source peut être réutilisé si les crédits restent (dans le bot + dans ce fichier) et si le projet reste open-source.
- [x] Nous ne sommes pas responsables de ce que tu fais avec ce logiciel.

## <a id="authors"></a>🕵️‍♂️ 〢 Auteurs

- [Nth](https://github.com/nth-oficiell) — VORTEX AGENT

Fonctionnalités reprises de Snoway Bot :

- [Nekros](https://github.com/Nekros-dsc)
- [K4rm1](https://github.com/k4rm1)
- [1Tsubasa](https://github.com/1Tsubasa)
- [Senju](https://github.com/senju-sh)

---
