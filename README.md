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

Un seul fichier fait tout : **`index.js`**. Il télécharge le bot depuis GitHub, installe les dépendances et yt-dlp (musique), prépare `.env` puis démarre le bot.

### Hébergeur

1. Envoie `index.js` sur l'hébergeur. Le fichier peut être seul dans le dossier (ajoute `package.json` si l'hébergeur le demande pour `npm start`).
2. Choisis **Node.js 24** dans le panneau (minimum 22.12 pour la voix Discord). Sur un hébergeur Linux, le script installe Node.js 24 tout seul si la version est plus ancienne.
3. Ajoute la variable `DISCORD_TOKEN` (ou `TOKEN`) dans le panneau. Tu peux aussi créer un fichier `.env` à côté de `index.js` avec `DISCORD_TOKEN=ton_token` (les clés IA comme `GEMINI_API_KEY` marchent aussi dans ce fichier).
4. Démarre avec `node index.js`.

Au premier lancement, le script lit la branche `main` du dépôt et installe tout dans `vortex-agent/`. Les relances suivantes gardent la base, `.env` et les dépendances déjà installées. `+restart confirmer` relance le bot tout seul. Si yt-dlp manque, le script le télécharge pour la musique.

### Local

```bash
node index.js
```

Le script demande le token s'il n'est pas dans l'environnement, crée `vortex-agent/.env` puis démarre le bot. `node deploy.js` reste un alias.

Options utiles :

```bash
node index.js --no-start     # installer sans démarrer
node index.js --no-update    # ne pas chercher la dernière version
node index.js --help
```

Hébergement gratuit : GitHub Actions relance le bot toutes les 6 heures et après chaque relance manuelle.

## <a id="setup"></a>📁 〢 Configuration

1. Installe [Node.js](https://nodejs.org/) 24 ou plus récent (minimum 22.12 pour la voix Discord).
2. Télécharge les [fichiers](https://github.com/nth-oficiell/selfbot.py/archive/refs/heads/main.zip) ou clone le dépôt.
3. Lance `node index.js` et colle le token du bot (ou mets `DISCORD_TOKEN` dans un fichier `.env` à la racine).
4. Le bot démarre, puis configure les tickets avec `+ticket categorie`, `+ticket salon` et `+ticket logs`.

## <a id="commandes"></a>🧩 〢 Commandes

**500 commandes utiles** à préfixe `+` (préfixe modifiable avec `+prefix`), réparties dans **7 modules** :

- **Modération (125)** : sanctions, dossiers et historique (`+caseedit`, `+casereopen`, `+caseassign`, `+casepriority`, `+caseexport`, `+banlistsearch`), purges ciblées (`+purgebetween`, `+purgeinvites`, `+purgelinks`, `+purgeimages`, `+purgewebhooks`, `+purgecommands`, `+purgepins`, `+purgeold`), fils (`+threadlist`, `+threadsarchive`, `+threadsclean`, `+threadadd`, `+threadremove`, `+threadmembers`), vocal (`+voiceblock`, `+voiceunblock`, `+deafall`, `+muteallvc`, `+lockallvc`, `+hideallvc` et leurs inverses) et rôles (`+roleall`, `+roleremoveall`, `+rolecount`, `+rolemembers`, `+modroles`).
- **Sécurité (70)** : anti-raid, anti-spam, filtres, gardes avancées (`+antizalgo`, `+antiflood`, `+antiduplicate`, `+antishortlink`, `+antifileext`, `+antieveryone`, `+antihomoglyph`, `+antiinvisible`, `+antinickname`, `+guardalerts`, `+trustcheck`, `+guardtest`, `+guardstats`), règles automatiques (`+automodcreate`, `+automoddelete`), analyse de liens (`+phishscan`, `+unshorten`, `+domainage`), audits (`+webhookaudit`, `+inviteaudit`, `+overwriteaudit`, `+securityscore`, `+raidcheck`, `+auditdanger`), confinement (`+lockdown`, `+endlockdown`, `+invitefreeze`) et signalements (`+reportlist`, `+reportview`, `+reportclear`).
- **Tickets (60)** : support, file d’attente, notes internes, historique et transcriptions, plus les réglages avancés (`+ticketautoclose`, `+ticketwarn`, `+ticketmax`, `+ticketcooldown`, `+ticketgreeting`, `+ticketdmtranscript`, `+ticketnotify`, `+ticketclaimlimit`), l’attribution (`+ticketassign`, `+ticketparticipants`, `+tickettop`, `+ticketreviews`, `+ticketoverview`, `+ticketoldest`, `+ticketrecent`, `+ticketstale`, `+ticketprofile`, `+ticketstafflist`) et les réponses rapides (`+ticketreplyadd`, `+ticketreply`, `+ticketreplyremove`, `+ticketreplylist`).
- **Administration (149)** : configuration, journaux, salons, rôles, permissions et embeds, plus les outils avancés (`+channeltopic`, `+channelinfo`, `+categoryrename`, `+categorydelete`, `+categorylist`, `+categorychannels`, `+categoryinfo`, `+channelinvites`, `+webhookcreate`, `+webhooklist`, `+webhookdelete`, `+webhooksend`, `+webhookinfo`, `+channelallow`, `+channeldeny`, `+channelreset`, `+rolepermissions`, `+rolelist`, `+roleicon`, `+roleiconclear`, `+rolecolorreset`, `+rolebulkcreate`, `+rolecompare`, `+auditby`, `+auditstats`, `+securityscore`, `+maintenance`, `+templatecreate`, `+templatelist`, `+templatedelete`, `+serverdescription`, `+integrationslist`).
- **Automatisation (80)** : bienvenue, commandes personnalisées, réactions auto, sticky, fils auto, anniversaires et planning, plus les automatisations avancées (`+autodelete`, `+autopin`, `+autoslow`, `+autothreadarchive`, `+autonick`, `+temprole`, `+temproles`, `+temprolecancel`, `+stickyroles`, `+stickyrolesexempt`, `+stickyrolesclean`, `+voicemaster`, `+voicemasterhub`, `+voicemastername`, `+voicemasterlimit`, `+voicemastercategory`, `+recurringadd`, `+recurringremove`, `+recurringlist`, `+countdownchannel`, `+countdownremove`, `+countdownlist`, `+boostrole`, `+reactkeyword`, `+statscounteradd`, `+statscounterlist`, `+tempaccess`, `+regexadd`, `+regexlist`, `+scheduleedit`, `+scheduletoggle`, `+inviteroleadd`, `+respondercooldown`, `+customcooldown`, `+birthdayupcoming`, `+birthdayrole`, `+autopublishchannels`, `+variables`, `+automationcheck`, `+automationlist`, `+automationstats`, `+respondermode`).
- **Général (3)** : `+help`, `+ping` et `+chatgpt` (alias `+ai`, `+lia`, `+ia`).
- **Musique (13)** : `+play`, `+queue`, `+skip`, `+pause`, `+resume`, `+np`, `+volume`, `+loop`, `+shuffle`, `+lyrics`, `+playlist`, `+stop` et les commandes associées.

La catégorie **Utilitaires** a été supprimée : les commandes de jeux, blagues, conversions, dés, citations, fiches d’informations et outils réseau qui la composaient ne sont plus là. Les 210 nouvelles commandes ajoutées en remplacement sont toutes utiles à la gestion d’un serveur, dans les modules Modération, Administration, Sécurité, Automatisation et Tickets.

Tous les panneaux et embeds utilisent un seul gris classique Discord (`#99AAB5`). La commande `+setup` est supprimée : `+checkup` vérifie la configuration sans créer de salon, et `+ticketpanel` publie le panneau de support.

La configuration se fait aussi par menus de sélection : `+config` ouvre les sections, puis un menu pour le réglage et un menu pour la valeur (salon, rôle, on/off, nombre). `+captcha`, `+logs` et `+ticket` utilisent des sélecteurs.

Raccourcis : `+h` pour `+help`, `+p` pour `+ping`, `+b` pour `+ban`, `+k` pour `+kick`, `+m` pour `+mute`, `+w` pour `+warn`, `+c` pour `+clear`, `+t` pour `+ticket`, `+cfg` pour `+config`, `+ai` pour `+chatgpt`, et d’autres dans `src/core/aliases.js`.

`+chatgpt` (ou `+ai`, `+lia`, `+ia`) est **LIA**, l’IA du bot. Elle garde les 8 derniers messages de chaque membre pendant 6 heures : une question de suivi marche donc. `+ai oublie` efface la mémoire du membre.

Quand on mentionne le bot (`@VORTEX`) ou qu’on répond à un de ses messages, LIA lit les 40 derniers messages du salon et répond en texte simple, avec le contexte. Elle ne répond qu’une fois toutes les 6 secondes par membre, et un appel toutes les 4 secondes par salon. La consigne de `+ai prompt` s’applique aussi aux mentions.

Toutes les 10 minutes, LIA lit toute seule les nouveaux messages de **tous les serveurs** (salons où le bot peut voir l’historique) et met à jour un résumé par serveur dans `data/ai-serveurs.json`. Ce résumé lui sert de mémoire longue pour les mentions et `+ai`. Au premier passage, elle regarde les 10 dernières minutes ; ensuite, seuls les nouveaux messages sont lus.

Quand on écrit `+ai <question>`, le bot poste tout de suite un message « LIA commence à répondre… ». LIA lance les fournisseurs disponibles en parallèle : Gemini part en premier ; s’il ne répond pas en 1,2 seconde, les autres prennent le relais, et le premier qui répond gagne. Une question simple répond en général en 1 à 3 secondes, avec un plafond de 12 secondes. Le message s’actualise pendant que le premier fournisseur écrit ; la réponse finale remplace ce message (plusieurs messages si elle dépasse 2 000 caractères).

`+ai analyse` (ou `+ai analyse 100`) résume les derniers messages du salon (jusqu’à 100) : sujets, ambiance, tensions, décisions. Une analyse toutes les 10 secondes par membre.

`+ai serveur` affiche le résumé automatique que LIA garde de ce serveur, avec la date de la dernière analyse et le nombre de salons suivis.

`+ai ping` affiche l’état des réponses aux mentions sur le serveur. `+ai ping off` les coupe et `+ai ping on` les remet (propriétaire seulement).

LIA lance les serveurs par vagues : **Gemini** (le plus intelligent) part seul en premier, puis Groq, Cerebras, Mistral, OpenRouter, Together, DeepInfra, HuggingFace, Nvidia, SambaNova, Grok, serveur maison, Baseten, et enfin les services gratuits sans clé **Free.ai**, **Kilo** et **Pollinations**. Le premier qui répond gagne ; les autres sont abandonnés. Une seule clé valide suffit.

Si la clé Gemini atteint son quota (erreur `429`), LIA essaie rapidement les autres modèles Gemini (chacun a son propre quota gratuit), met Gemini de côté 5 minutes, et les autres fournisseurs déjà lancés prennent le relais : `+ai` répond quand même. L’analyse automatique toutes les 10 minutes utilise d’abord les services gratuits pour garder le quota Gemini pour les questions des membres. En cas d’échec total, le panneau affiche les dernières erreurs de chaque serveur.

| Secret (exemple) | Serveur |
| --- | --- |
| `GEMINI_API_KEY` | Gemini |
| `GROQ_API_KEY` | Groq |
| `CEREBRAS_API_KEY` | Cerebras |
| `API_MISTRAL` | Mistral |
| `OPENROUTER_API_KEY` | OpenRouter |
| `TOGETHER_API_KEY` | Together |
| `DEEPINFRA_API_KEY` | DeepInfra |
| `HF_TOKEN` | HuggingFace |
| `NVIDIA_API_KEY` | Nvidia |
| `SAMBANOVA_API_KEY` | SambaNova |
| `XAI_API_KEY` | Grok (xAI) |
| `AI_BASE_URL` + `AI_API_KEY` + `AI_MODEL` | serveur maison compatible OpenAI |

Le nom du secret importe peu : le bot lit la clé, puis l’essaie sur chaque serveur jusqu’à ce qu’un l’accepte. Une clé sans préfixe connu marche donc aussi.

Le prompt système demande une réponse en français, juste et courte (1 à 3 phrases), et indique que le créateur du bot est **nth**. LIA donne d’abord la bonne réponse, puis une pique. Le ton est volontairement grande gueule : elle a le droit d’insulter, de clasher et d’être sadique, sans haine raciale ou religieuse, sans homophobie et sans menace réelle.

La réponse part en **texte simple**, sans embed, sans limite de tokens : elle n’est pas coupée à 400 tokens ni à 1 900 caractères, et part en plusieurs messages si besoin. Les erreurs gardent leur panneau.

`+ai test` (propriétaire) essaie chaque serveur et affiche son état : ✅ avec le temps et le modèle, ou ❌ avec le code et le message.

Vitesse : Gemini passe en premier, le dernier serveur qui a répondu repasse avant les autres, son modèle est gardé en mémoire et un serveur qui refuse la clé est ignoré 3 minutes. Le bot abandonne après 90 secondes au total et répond en texte simple, sans embed.

`+ai prompt` affiche la consigne envoyée au modèle. `+ai prompt <texte>` la remplace et `+ai prompt reset` remet celle d’origine (propriétaire seulement). Une même question reposée dans les 10 minutes par le même membre reçoit la réponse du cache, sans nouvel appel.

Le modèle est lu dans la liste du fournisseur, donc un nouveau nom de modèle ne casse rien. La limite de tokens n’est plus envoyée : le modèle écrit la réponse complète. Après une erreur `400`, le bot réessaie sans température, puis avec un autre modèle. Une clé est nettoyée avant usage : guillemets, `Bearer`, nom de variable et espaces en trop sont retirés.

`+restart confirmer` (propriétaire) coupe le bot et le relance sur place en une dizaine de secondes : le processus sort avec le code 75, et le workflow GitHub le relance dans la même tâche.

Gemini utilise `gemini-3.8-flash` (Gemini 2.5 Flash est retiré depuis le 1er décembre 2026), avec des modèles de repli 3.6, 3.5 et 3.5 Flash-Lite. Le bot lit aussi la liste des modèles pour prendre le plus récent.

Gemini est appelé au format natif avec l’en-tête `x-goog-api-key` : les nouvelles clés Google (`AQ.…`, créées dans AI Studio) refusent `Authorization: Bearer`.

`+ai cle` montre la clé reçue, masquée au milieu (`xai-…9f2a`), avec sa longueur et son fournisseur probable : c’est le moyen de voir si GitHub a stocké la bonne valeur. En cas d’échec, le panneau affiche le message exact du fournisseur.

### Musique

`+play <titre ou lien>` cherche et joue une piste ; `+queue`, `+skip`, `+pause`, `+resume`, `+np`, `+volume`, `+loop`, `+shuffle`, `+lyrics`, `+playlist` et `+stop` gèrent la suite.

- Le son passe par **yt-dlp** (dernière version) et **ffmpeg**, installés par le workflow GitHub Actions. `play-dl` sert de secours.
- YouTube bloque souvent les serveurs (« Sign in to confirm you’re not a bot ») : la recherche passe alors par **SoundCloud**, qui fournit des pistes complètes.
- La voix utilise **`@discordjs/voice` 0.19** avec le chiffrement **DAVE** (`@snazzah/davey`), obligatoire depuis mars 2026, et **Node.js 24** dans le workflow.
- Le bot reste dans le vocal quand la file se termine (5 minutes avant de quitter tout seul), se reconnecte après une déconnexion inattendue et ne part qu’avec `+stop`.

```text
+help            liste des catégories
+help all        liste complète
+help <commande> détail d'une commande
```

Catégories :

- **Modération** : sanctions, dossiers, purges, fils, vocal et rôles.
- **Sécurité** : anti-raid, anti-spam, filtres, gardes avancées, analyse de liens et signalements.
- **Tickets** : support, file d’attente, attribution, réponses rapides, fermeture automatique et historique.
- **Administration** : configuration, journaux, salons, catégories, rôles, webhooks, journal d’audit et modèles.
- **Automatisation** : bienvenue, rôles temporaires, vocaux temporaires, messages récurrents, compteurs, anniversaires et planning.
- **Général** : aide, ping et LIA.
- **Musique** : lecture vocale et file d’attente.

Tous les panneaux utilisent le même gris classique Discord `#99AAB5`.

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
