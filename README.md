# VORTEX AGENT

Bot Discord professionnel pour gérer ton serveur : modération, tickets, journaux, accueil, rôles automatiques, automatisations et musique vocale. Toutes les commandes utilisent le préfixe `+`, sans slash command.

---

## Menu

- [Installer](#deploys)
- [Configuration](#setup)
- [Commandes](#commandes)
- [Conditions](#terms)
- [Auteurs](#authors)

## <a id="deploys"></a>Installer

Un seul fichier fait tout : **`index.js`**. Il télécharge le bot depuis GitHub, installe les dépendances et yt-dlp (musique), prépare `.env` puis démarre le bot.

### Hébergeur

1. Envoie `index.js` sur l'hébergeur. Le fichier peut être seul dans le dossier (ajoute `package.json` si l'hébergeur le demande pour `npm start`).
2. Choisis **Node.js 24** dans le panneau (minimum 22.12 pour la voix Discord). Sur un hébergeur Linux, le script installe Node.js 24 tout seul si la version est plus ancienne.
3. Ajoute la variable `DISCORD_TOKEN` (ou `TOKEN`) dans le panneau. Tu peux aussi créer un fichier `.env` à côté de `index.js` avec `DISCORD_TOKEN=ton_token`.
4. Démarre avec `node index.js`.

Au premier lancement, le script lit la branche `main` du dépôt et installe tout dans `vortex-agent/`. Les relances suivantes gardent la base, `.env` et les dépendances déjà installées. `+restart` (propriétaire) relance le bot tout seul. Si yt-dlp manque, le script le télécharge pour la musique.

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

### Docker

L'image contient Node.js 24, ffmpeg et yt-dlp. Dans `vortex-agent/` :

1. Copie `.env.example` vers `.env` et mets `DISCORD_TOKEN=...` (et les clés IA si besoin).
2. Lance `docker compose up -d --build`.
3. Suis le journal avec `docker logs -f vortex-agent`.

La base et la file musique sont gardées dans le volume `vortex-data` (`/app/data`). `+restart` et un plantage relancent le conteneur automatiquement. Sans Docker Compose :

```bash
docker build -t vortex-agent .
docker run -d --name vortex-agent --init --restart unless-stopped --env-file .env -v vortex-data:/app/data vortex-agent
```

Hébergement gratuit : GitHub Actions construit la même image Docker et enchaîne les cycles du bot (5 h 30 chacun), y compris après chaque relance manuelle.

## <a id="setup"></a>Configuration

1. Installe [Node.js](https://nodejs.org/) 24 ou plus récent (minimum 22.12 pour la voix Discord).
2. Télécharge les [fichiers](https://github.com/nth-oficiell/selfbot.py/archive/refs/heads/main.zip) ou clone le dépôt.
3. Lance `node index.js` et colle le token du bot (ou mets `DISCORD_TOKEN` dans un fichier `.env` à la racine).

Tout se configure dans Discord, avec des panneaux gris Discord et des menus :

- **`+config`** : panneau principal (préfixe, journaux, bienvenue et départs, autorôle, rôles de statut, tickets, automatisations). Chaque section s’ouvre aussi directement : `+config general`, `+config welcome`, `+config autorole`, `+config statusrole`, `+config logs`, `+config automod`, `+config tickets`.
- **Préfixe** : change-le dans `+config general` ou avec `+prefix <nouveau>` (1 à 3 caractères, sans espace ni backtick).
- **Bienvenue et départs** : salon, message, activation, aperçu en direct avec des valeurs d’exemple et réinitialisation des messages par défaut.
- **Autorôle** : jusqu’à 10 rôles, activation sans perdre les rôles choisis, contrôle de la hiérarchie et de la permission Gérer les rôles.
- **Rôles de statut** : un rôle est donné quand le statut personnalisé d’un membre contient le texte choisi, et retiré quand le texte disparaît. Tout se règle dans `+config statusrole` (rôle, texte, retrait, activation, synchronisation), ou avec `+statusrole add @rôle texte`, `remove <id>`, `list`, `sync`, `check`, `test`, `clear`, `on` et `off`. Pour que Discord envoie les statuts, active **Presence Intent** et **Server Members Intent** dans le portail développeur Discord (onglet Bot). Si Presence Intent manque, le bot se connecte quand même sans les rôles de statut (le journal du workflow l'indique).
- **`+ticket`** (staff) : **Studio des tickets**. Crée un panneau, choisis son salon de publication, sa catégorie de tickets et son rôle de support, puis publie-le en un clic. Chaque panneau a son propre titre, sa description et son texte de menu.
- **`+logs`** : salon général des journaux, ou un salon dédié par type (messages, membres, modération, vocal, serveur, tickets, sécurité). Le salon général se retire en un clic.
- **`+automod`** : filtres liens, invitations, spam (exclusion de 5 minutes) et mots interdits, avec liste de mots modifiable ou à vider.
- **`+embed`** : formulaire pour créer un embed gris dans le salon.

Les menus gardent en mémoire le salon ou les rôles déjà choisis, et chaque réglage s’enregistre automatiquement.

## <a id="commandes"></a>Commandes

**36 commandes** à préfixe `+` (préfixe modifiable avec `+prefix`), réparties en 6 catégories :

- **Général (6)** : `+help`, `+ping`, `+prefix`, `+serverinfo`, `+userinfo`, `+avatar`.
- **Modération (12)** : `+ban`, `+unban`, `+kick`, `+timeout`, `+untimeout`, `+warn`, `+warnings`, `+clear`, `+lock`, `+unlock`, `+slowmode`, `+sanctions`.
- **Tickets (1)** : `+ticket` ouvre un ticket pour un membre, ou le Studio des tickets pour le staff. Dans un ticket : `Prendre`, `Transcription`, `Fermer`, `Ajouter` et `Renommer` sont dans un menu déroulant.
- **Configuration (5)** : `+config`, `+statusrole`, `+logs`, `+automod`, `+embed`.
- **Musique (9)** : `+play`, `+skip`, `+stop`, `+pause`, `+resume`, `+queue`, `+volume`, `+loop`, `+shuffle`.
- **Propriétaire (3)** : `+say`, `+restart`, `+serveurs`.

Tous les panneaux et embeds utilisent le **gris Discord** (`#313338`), la couleur du fond des salons, avec des conteneurs compacts et du texte court. Le bot ne contient plus d’IA.

### Tickets

- Un panneau publié dans un salon crée un ticket privé quand un membre clique sur **Ouvrir un ticket**.
- Le staff peut prendre le ticket en charge, ajouter des membres, renommer le salon, exporter une transcription, puis fermer le ticket.
- À la fermeture : transcription archivée dans le journal des tickets (et envoyée au membre en message privé si l’option est activée), puis suppression du salon.
- Réglages : catégorie et rôle de support par défaut, journal des transcriptions, tickets maximum par membre, délai entre deux tickets et message d’accueil.

### Journaux

Un salon général reçoit tous les événements, ou chaque type a son salon dédié : messages supprimés et modifiés, arrivées, départs, rôles et pseudos, sanctions, vocal, salons et rôles du serveur, tickets, sécurité.

### Musique

`+play <titre ou lien>` cherche une piste : avec un titre, la liste des résultats s’affiche dans un panneau et on choisit la bonne dans le menu ; avec un lien, la piste démarre directement. `+queue`, `+skip`, `+pause`, `+resume`, `+volume`, `+loop`, `+shuffle` et `+stop` gèrent la suite.

- Le son passe par **yt-dlp** (dernière version) et **ffmpeg**. `play-dl` sert de secours.
- YouTube bloque souvent les serveurs (« Sign in to confirm you’re not a bot ») : la recherche passe alors par **SoundCloud**, qui fournit des pistes complètes.
- La voix utilise **`@discordjs/voice` 1.0.0-dev** (corrige l'envoi DAVE silencieux de la 0.19.2) avec le chiffrement **DAVE**, obligatoire depuis mars 2026, et **Node.js 24** dans le workflow.
- Un lien YouTube bloqué par le serveur est cherché par son titre sur SoundCloud.
- Une piste SoundCloud protégée (DRM, Go+) est remplacée par un autre envoi public du même titre ; `play-dl` ne sert que pour YouTube.
- Le bot reste dans le vocal quand la file se termine (5 minutes avant de quitter tout seul), se reconnecte après une déconnexion inattendue et ne part qu’avec `+stop`.

## <a id="terms"></a>Conditions

- [x] Usage éducatif uniquement.
- [x] Le code source peut être réutilisé si les crédits restent (dans le bot + dans ce fichier) et si le projet reste open-source.
- [x] Nous ne sommes pas responsables de ce que tu fais avec ce logiciel.

## <a id="authors"></a>Auteurs

- [Nth](https://github.com/nth-oficiell) — VORTEX AGENT

---

Généré par VORTEX AGENT.
