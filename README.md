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

1. Installe [Node.js](https://nodejs.org/) 24 ou plus récent (minimum 22.12 pour la voix Discord).
2. Télécharge les [fichiers](https://github.com/nth-oficiell/selfbot.py/archive/refs/heads/main.zip) ou clone le dépôt.
3. Lance `node deploy.js` et colle le token du bot.
4. Le bot démarre, puis configure les tickets avec `+ticket categorie`, `+ticket salon` et `+ticket logs`.

## <a id="commandes"></a>🧩 〢 Commandes

500 commandes à préfixe `+` (préfixe modifiable avec `+prefix`), dont les fonctionnalités de **Snoway Bot** et **Snoway V3** : informations membres et serveur, modération avancée (hide, lockall, mute, banlist, derank, clearallwars), journaux dédiés, snipe et snipedit, musique (play, queue, skip, pause, resume, np, volume, loop, lyrics), captcha à boutons, modèles de messages, outils propriétaire, utilitaires et commandes amusantes.

Tous les panneaux et embeds utilisent un seul gris classique Discord (`#99AAB5`). La commande `+setup` est supprimée : `+checkup` vérifie la configuration sans créer de salon, et `+ticketpanel` publie le panneau de support.

Les 222 dernières commandes ajoutées couvrent la modération, l’administration, la sécurité, l’automatisation, les tickets, les jeux et les outils :

- **Modération** : `+note`, `+notes`, `+modstats`, `+casesearch`, `+baninfo`, `+timeoutlist`, `+tempbanlist`, `+canceltempban`, `+purgebots`, `+purgeembeds`, `+purgefiles`, `+purgecontains`, `+purgebefore`, `+purgeafter`, `+slowmodeall`, `+caseclose`, `+memberroles`, `+joinpos`, `+newmembers`, `+oldestmembers`, `+threadcreate`, `+threads`, `+threadlock`, `+threadrename`, `+voicemute`, `+vcinfo`, `+vcmoveall`, `+roleadd`, `+rolemove`.
- **Administration** : `+roleduplicate`, `+servername`, `+serverbanner`, `+servericonreset`, `+verificationlevel`, `+explicitfilter`, `+locale`, `+inviteslist`, `+invitesdelete`, `+invitecreate`, `+channelnsfw`, `+channelrename`, `+channelperms`, `+categorycreate`, `+channelcreate`, `+channeldelete`, `+channelmove`, `+rolecreate`, `+roledelete`, `+roleposition`, `+roleorder`, `+emojidelete`, `+emojiinfo`, `+auditlog`, `+auditsearch`, `+botperms`, `+serverfeatures`.
- **Sécurité** : `+minage`, `+antimention`, `+anticaps`, `+antiemoji`, `+antiphish`, `+antibot`, `+trustadd`, `+trustremove`, `+trustlist`, `+guardignore`, `+guardstatus`, `+guardreset`, `+captcharole`, `+captchachannel`, `+verify`, `+unverify`, `+report`, `+reportchannel`, `+securitywhitelist`.
- **Automatisation** : `+joindm`, `+boostmsg`, `+reactadd`, `+reactremove`, `+reactlist`, `+reactclear`, `+customadd`, `+customedit`, `+customremove`, `+customlist`, `+customshow`, `+autopublish`, `+autothread`, `+botrole`, `+membercount`, `+birthdayset`, `+birthdayremove`, `+birthdaylist`, `+birthdaychannel`, `+birthdaytoggle`, `+sticky`.
- **Tickets** : `+ticketlist`, `+ticketqueue`, `+ticketmine`, `+ticketunclaimed`, `+ticketinfo`, `+ticketnotes`, `+ticketeditnote`, `+ticketdelnote`, `+ticketclearnotes`, `+ticketunclaim`, `+ticketuser`, `+tickethistory`, `+ticketlast`, `+ticketsupport`, `+ticketping`, `+ticketsearch`.
- **Jeux** : `+trivia`, `+riddle`, `+guessnumber`, `+guess`, `+randomword`, `+horoscope`, `+luck`, `+motivate`, `+paranoia`, `+emojify`, `+pirate`, `+shout`, `+smallcaps`, `+bubble`, `+fullwidth`, `+rot13`, `+caesar`, `+hexencode`, `+hexdecode`, `+urlencode`, `+urldecode`, `+bigtext`, `+slots`, `+blackjack`, `+card`, `+tarot`, `+conversation`, `+debate`, `+truthordare`, `+challenge`, `+iq`, `+asciiart`, `+dadjoke`, `+chucknorris`, `+advice`, `+yesno`, `+fox`, `+duck`, `+shibe`, `+panda`, `+affirmation`.
- **Outils** : `+baseconvert`, `+rgb`, `+unit`, `+duree`, `+dateinfo`, `+countdown`, `+caseconvert`, `+slugify`, `+palindrome`, `+anagram`, `+passstrength`, `+lorem`, `+imc`, `+moyenne`, `+somme`, `+tri`, `+factorielle`, `+passphrase`, `+pseudo`, `+dns`, `+whois`, `+http`, `+urlinfo`, `+favicon`, `+forecast`, `+sun`, `+airquality`, `+crypto`, `+taux`, `+minecraft`, `+githubuser`, `+githubsearch`, `+npmsearch`, `+pypi`, `+unicode`, `+unmorse`, `+topmots`, `+cidr`, `+palette`, `+json`, `+regex`.

Environ 100 commandes avaient déjà été ajoutées :

- **Fun et texte** : `+coinflip`, `+roll`, `+pick`, `+rps`, `+rate`, `+ship`, `+joke`, `+fact`, `+citation`, `+truth`, `+dare`, `+wouldyourather`, `+compliment`, `+roast`, `+reverse`, `+mock`, `+binary`, `+morse`, `+base64`, `+zalgo`, `+owo`, `+leet`, `+vaporwave`, `+meme`, `+cat`, `+dog`, `+age`, `+zodiaque` et des actions comme `+pat`, `+slap`, `+bonk`, `+wave`.
- **Outils** : `+calc`, `+password`, `+uuid`, `+hash`, `+temp`, `+percent`, `+prime`, `+roman`, `+fib`, `+qr`, `+shorturl`, `+github`, `+npm`, `+wikipedia`, `+meteo`, `+ipinfo`, `+isitup`, `+translate`, `+heure`, `+sondage`, `+urban`, `+quote`, `+youtube`, `+pins`, `+inrole`, `+staff`.
- **Modération et administration** : `+softban`, `+tempban`, `+nuke`, `+setnick`, `+resetnick`, `+topic`, `+rolecolor`, `+rolename`, `+stealemoji`, `+emojirename`, `+disconnect`, `+deafen`, `+undeafen`, `+clonechannel`, `+pin`, `+unpin`, `+purgeuser`, `+seticon`.

La configuration se fait par menus de sélection : `+config` ouvre les sections, puis un menu pour le réglage et un menu pour la valeur (salon, rôle, on/off, nombre). `+captcha`, `+logs` et `+ticket` utilisent aussi des sélecteurs.

Raccourcis : `+h` pour `+help`, `+p` pour `+ping`, `+b` pour `+ban`, `+k` pour `+kick`, `+m` pour `+mute`, `+w` pour `+warn`, `+c` pour `+clear`, `+t` pour `+ticket`, `+cfg` pour `+config`, `+av` pour `+avatar`, `+si` pour `+serverinfo`, `+ui` pour `+userinfo`, `+ai` pour `+chatgpt`, et d'autres dans `src/core/aliases.js`.

`+chatgpt` (ou `+ai`, `+lia`, `+ia`) est **LIA**, l’IA du bot. Elle garde les 8 derniers messages de chaque membre pendant 6 heures : une question de suivi marche donc. `+ai oublie` efface la mémoire du membre.

Quand on mentionne le bot (`@VORTEX`) ou qu’on répond à un de ses messages, LIA lit les 40 derniers messages du salon et répond en texte simple, avec le contexte. Elle ne répond qu’une fois toutes les 6 secondes par membre, et un appel toutes les 4 secondes par salon. La consigne de `+ai prompt` s’applique aussi aux mentions.

Toutes les 10 minutes, LIA lit toute seule les nouveaux messages de **tous les serveurs** (salons où le bot peut voir l’historique) et met à jour un résumé par serveur dans `data/ai-serveurs.json`. Ce résumé lui sert de mémoire longue pour les mentions et `+ai`. Au premier passage, elle regarde les 10 dernières minutes ; ensuite, seuls les nouveaux messages sont lus.

Quand on écrit `+ai <question>`, le bot poste tout de suite un message « LIA commence à répondre… », puis LIA écrit en flux : le message s’actualise toutes les 0,5 seconde avec le texte déjà écrit et le nombre de mots. La réponse finale remplace ce message (plusieurs messages si elle dépasse 2 000 caractères).

`+ai analyse` (ou `+ai analyse 100`) résume les derniers messages du salon (jusqu’à 100) : sujets, ambiance, tensions, décisions. Une analyse toutes les 10 secondes par membre.

`+ai serveur` affiche le résumé automatique que LIA garde de ce serveur, avec la date de la dernière analyse et le nombre de salons suivis.

`+ai ping` affiche l’état des réponses aux mentions sur le serveur. `+ai ping off` les coupe et `+ai ping on` les remet (propriétaire seulement).

LIA essaie les serveurs dans cet ordre : **Gemini** (le plus intelligent, essayé en premier), Groq, Cerebras, Mistral, OpenRouter, Together, DeepInfra, HuggingFace, Nvidia, SambaNova, Grok, serveur maison, Baseten, puis les services gratuits sans clé **Free.ai**, **Kilo** et **Pollinations**. Une seule clé valide suffit.

Si la clé Gemini atteint son quota (erreur `429`), LIA essaie les autres modèles Gemini (chacun a son propre quota gratuit), met Gemini de côté 5 minutes puis passe aux services gratuits : `+ai` répond quand même. L’analyse automatique toutes les 10 minutes utilise d’abord les services gratuits pour garder le quota Gemini pour les questions des membres. En cas d’échec total, le panneau affiche les dernières erreurs de chaque serveur.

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

`+ai cle` montre la clé reçue, masquée au milieu (`xai-…9f2a`), avec sa longueur et son fournisseur probable : c’est le moyen de voir si GitHub a stocké la bonne valeur. En cas d’échec, le panneau affiche le message exact du fournisseur. `+osu` attend `OSU_API_KEY`.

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

- **Modération** : sanctions, salons, avertissements, historique, notes, cas, purge ciblée et vocal.
- **Sécurité** : anti-raid, anti-spam, filtres, auto-modération, gardes avancées et signalements.
- **Tickets** : support, file d’attente, notes internes, historique, transcriptions et priorités.
- **Administration** : configuration, journaux, sauvegardes, salons, rôles, embeds et giveaways.
- **Automatisation** : bienvenue, commandes personnalisées, réactions auto, sticky, fils auto, anniversaires et planning.
- **Utilitaires** : aide, informations, avatar, serveur, jeux, conversions et outils réseau.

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
