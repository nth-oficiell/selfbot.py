/* Fichier genere par vortex-site/generate-commands.js — ne pas editer a la main. */
window.MODULES = [
  {
    "id": "moderation",
    "label": "Modération",
    "blurb": "Sanctions, historique paginé, notes, verrous de salon et purge ciblée.",
    "icon": "<path d=\"M3 21h10\"/><path d=\"M8.5 17.5L15 11\"/><path d=\"M13 4.5l6.5 6.5\"/><path d=\"M15.5 3l5.5 5.5-2.5 2.5L13 5.5z\"/>"
  },
  {
    "id": "security",
    "label": "Sécurité",
    "blurb": "Anti-raid, anti-spam, filtres, gardes avancées et contrôles vérifiables.",
    "icon": "<path d=\"M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z\"/><path d=\"M8.5 12l2.5 2.5 4.5-4.5\"/>"
  },
  {
    "id": "tickets",
    "label": "Tickets",
    "blurb": "File d’attente, notes internes, historique, transcription HTML et statistiques de support.",
    "icon": "<path d=\"M4 9V7h16v2a3 3 0 000 6v2H4v-2a3 3 0 000-6z\"/><path d=\"M12 7.5v1.5M12 11v2M12 15v1.5\"/>"
  },
  {
    "id": "administration",
    "label": "Administration",
    "blurb": "Salons, catégories, rôles, webhooks, invitations, journal d’audit et modèles de configuration.",
    "icon": "<path d=\"M4 7h16M4 12h16M4 17h16\"/><circle cx=\"9\" cy=\"7\" r=\"2\"/><circle cx=\"15\" cy=\"12\" r=\"2\"/><circle cx=\"7\" cy=\"17\" r=\"2\"/>"
  },
  {
    "id": "automation",
    "label": "Automatisation",
    "blurb": "Bienvenue, commandes personnalisées, réactions auto, sticky, fils auto et planifications.",
    "icon": "<path d=\"M13 2L4 13h6l-1 9 9-11h-6z\"/>"
  },
  {
    "id": "general",
    "label": "Général",
    "blurb": "Aide filtrable, diagnostic du bot et LIA, l’IA intégrée.",
    "icon": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M9.5 9.5a2.5 2.5 0 113.5 2.3c-.7.4-1 .9-1 1.7\"/><circle cx=\"12\" cy=\"17\" r=\"0.7\" fill=\"currentColor\" stroke=\"none\"/>"
  },
  {
    "id": "music",
    "label": "Musique",
    "blurb": "Lecture vocale, file d’attente, paroles et playlists.",
    "icon": "<path d=\"M9 18V6l10-2v12\"/><circle cx=\"6.5\" cy=\"18\" r=\"2.5\"/><circle cx=\"16.5\" cy=\"16\" r=\"2.5\"/>"
  }
];
window.COMMANDS = [
  {
    "name": "ban",
    "description": "Bannir un membre du serveur",
    "usage": "+ban <membre|id> [--supprimer 0-7] [--silencieux] [raison]",
    "category": "moderation"
  },
  {
    "name": "baninfo",
    "description": "Afficher les informations d’un bannissement",
    "usage": "+baninfo <membre|id>",
    "category": "moderation"
  },
  {
    "name": "banlist",
    "description": "Liste des membres bannis",
    "usage": "+banlist [page]",
    "category": "moderation"
  },
  {
    "name": "banlistsearch",
    "description": "Rechercher dans les bannis par pseudo ou raison",
    "usage": "+banlistsearch <texte>",
    "category": "moderation"
  },
  {
    "name": "canceltempban",
    "description": "Annuler un bannissement temporaire et débannir le membre",
    "usage": "+canceltempban <membre|id>",
    "category": "moderation"
  },
  {
    "name": "cancelunbanall",
    "description": "Arrêter un +unbanall en cours",
    "usage": "+cancelunbanall",
    "category": "moderation"
  },
  {
    "name": "case",
    "description": "Consulter et gérer une sanction",
    "usage": "+case [numéro] | view|delete|reason|search|user ...",
    "category": "moderation"
  },
  {
    "name": "caseassign",
    "description": "Assigner un dossier à un membre du staff",
    "usage": "+caseassign <numéro> <membre>",
    "category": "moderation"
  },
  {
    "name": "caseclose",
    "description": "Clôturer un cas de modération",
    "usage": "+caseclose <numéro>",
    "category": "moderation"
  },
  {
    "name": "caseedit",
    "description": "Modifier la raison d’un dossier de sanction",
    "usage": "+caseedit <numéro> <nouvelle raison>",
    "category": "moderation"
  },
  {
    "name": "caseexport",
    "description": "Exporter les dossiers d’un membre en JSON",
    "usage": "+caseexport [membre]",
    "category": "moderation"
  },
  {
    "name": "casepriority",
    "description": "Définir la priorité d’un dossier",
    "usage": "+casepriority <numéro> <basse|normale|haute|urgente>",
    "category": "moderation"
  },
  {
    "name": "casereopen",
    "description": "Réouvrir un dossier de sanction clôturé",
    "usage": "+casereopen <numéro>",
    "category": "moderation"
  },
  {
    "name": "casesearch",
    "description": "Rechercher dans les cas de modération",
    "usage": "+casesearch <texte, membre ou type>",
    "category": "moderation"
  },
  {
    "name": "clear",
    "description": "Supprimer des messages du salon",
    "usage": "+clear [nombre] [membre|bots|humains|liens|fichiers|embeds] [--simuler]",
    "category": "moderation"
  },
  {
    "name": "clearallwars",
    "description": "Effacer tous les avertissements d’un membre",
    "usage": "+clearallwars <membre>",
    "category": "moderation"
  },
  {
    "name": "clearnotes",
    "description": "Effacer toutes les notes d’un membre",
    "usage": "+clearnotes <membre>",
    "category": "moderation"
  },
  {
    "name": "clearreactions",
    "description": "Retirer toutes les réactions d’un message",
    "usage": "+clearreactions [id du message]",
    "category": "moderation"
  },
  {
    "name": "clonechannel",
    "description": "Cloner un salon avec ses permissions",
    "usage": "+clonechannel [salon]",
    "category": "moderation"
  },
  {
    "name": "deafall",
    "description": "Rendre sourds tous les membres en vocal",
    "usage": "+deafall",
    "category": "moderation"
  },
  {
    "name": "deafen",
    "description": "Rendre un membre sourd dans le vocal",
    "usage": "+deafen <membre> [raison]",
    "category": "moderation"
  },
  {
    "name": "delnote",
    "description": "Supprimer une note interne par son numéro",
    "usage": "+delnote <numéro>",
    "category": "moderation"
  },
  {
    "name": "derank",
    "description": "Retirer tous les rôles d’un membre",
    "usage": "+derank <membre> confirmer",
    "category": "moderation"
  },
  {
    "name": "disconnect",
    "description": "Déconnecter un membre d’un salon vocal",
    "usage": "+disconnect <membre> [raison]",
    "category": "moderation"
  },
  {
    "name": "hide",
    "description": "Masquer un salon pour @everyone",
    "usage": "+hide [#salon]",
    "category": "moderation"
  },
  {
    "name": "hideall",
    "description": "Masquer tous les salons textuels de la catégorie",
    "usage": "+hideall",
    "category": "moderation"
  },
  {
    "name": "hideallvc",
    "description": "Masquer tous les salons vocaux",
    "usage": "+hideallvc",
    "category": "moderation"
  },
  {
    "name": "history",
    "description": "Consulter l’historique des sanctions",
    "usage": "+history [membre] [--type <type>] [--periode <durée>] [page]",
    "category": "moderation"
  },
  {
    "name": "joinpos",
    "description": "Afficher la position d’arrivée d’un membre sur le serveur",
    "usage": "+joinpos <membre>",
    "category": "moderation"
  },
  {
    "name": "kick",
    "description": "Expulser un membre du serveur",
    "usage": "+kick <membre> [--silencieux] [raison]",
    "category": "moderation"
  },
  {
    "name": "lock",
    "description": "Verrouiller un salon",
    "usage": "+lock [#salon|all] [raison]",
    "category": "moderation"
  },
  {
    "name": "lockall",
    "description": "Verrouiller tous les salons textuels de la catégorie",
    "usage": "+lockall",
    "category": "moderation"
  },
  {
    "name": "lockallvc",
    "description": "Verrouiller tous les salons vocaux",
    "usage": "+lockallvc",
    "category": "moderation"
  },
  {
    "name": "memberroles",
    "description": "Lister les rôles d’un membre",
    "usage": "+memberroles <membre>",
    "category": "moderation"
  },
  {
    "name": "modroles",
    "description": "Lister les rôles disposant de permissions de modération",
    "usage": "+modroles",
    "category": "moderation"
  },
  {
    "name": "modstats",
    "description": "Afficher les statistiques des sanctions du serveur",
    "usage": "+modstats",
    "category": "moderation"
  },
  {
    "name": "mute",
    "description": "Exclure temporairement un membre",
    "usage": "+mute <membre> [durée] [raison]",
    "category": "moderation"
  },
  {
    "name": "muteallvc",
    "description": "Rendre muets tous les membres en vocal",
    "usage": "+muteallvc",
    "category": "moderation"
  },
  {
    "name": "mutelist",
    "description": "Liste des membres actuellement exclus",
    "usage": "+mutelist [page]",
    "category": "moderation"
  },
  {
    "name": "newmembers",
    "description": "Lister les derniers membres arrivés sur le serveur",
    "usage": "+newmembers",
    "category": "moderation"
  },
  {
    "name": "nickhistory",
    "description": "Voir l’historique des pseudos d’un membre",
    "usage": "+nickhistory <membre>",
    "category": "moderation"
  },
  {
    "name": "note",
    "description": "Ajouter une note interne sur un membre",
    "usage": "+note <membre> <texte>",
    "category": "moderation"
  },
  {
    "name": "notes",
    "description": "Consulter les notes internes d’un membre",
    "usage": "+notes <membre>",
    "category": "moderation"
  },
  {
    "name": "nuke",
    "description": "Recréer le salon à l’identique (messages supprimés)",
    "usage": "+nuke confirmer",
    "category": "moderation"
  },
  {
    "name": "oldestmembers",
    "description": "Lister les plus anciens comptes du serveur",
    "usage": "+oldestmembers",
    "category": "moderation"
  },
  {
    "name": "pin",
    "description": "Épingler un message",
    "usage": "+pin [id du message] (ou en répondant au message)",
    "category": "moderation"
  },
  {
    "name": "purge",
    "description": "Nettoyer un salon avec un filtre",
    "usage": "+purge <nombre> [membre|humains|bots|liens|fichiers|embeds] [--simuler] [confirmer]",
    "category": "moderation"
  },
  {
    "name": "purgeafter",
    "description": "Supprimer les messages récents plus nouveaux qu’un identifiant",
    "usage": "+purgeafter <id du message>",
    "category": "moderation"
  },
  {
    "name": "purgebefore",
    "description": "Supprimer les messages récents plus anciens qu’un identifiant",
    "usage": "+purgebefore <id du message>",
    "category": "moderation"
  },
  {
    "name": "purgebetween",
    "description": "Supprimer les messages entre deux identifiants dans un salon",
    "usage": "+purgebetween <#salon> <id-début> <id-fin>",
    "category": "moderation"
  },
  {
    "name": "purgebots",
    "description": "Supprimer les messages récents des bots dans le salon",
    "usage": "+purgebots",
    "category": "moderation"
  },
  {
    "name": "purgecommands",
    "description": "Supprimer les messages qui ressemblent à des commandes",
    "usage": "+purgecommands [#salon]",
    "category": "moderation"
  },
  {
    "name": "purgecontains",
    "description": "Supprimer les messages récents qui contiennent un texte",
    "usage": "+purgecontains <texte>",
    "category": "moderation"
  },
  {
    "name": "purgeembeds",
    "description": "Supprimer les messages récents contenant un embed",
    "usage": "+purgeembeds",
    "category": "moderation"
  },
  {
    "name": "purgefiles",
    "description": "Supprimer les messages récents contenant une pièce jointe",
    "usage": "+purgefiles",
    "category": "moderation"
  },
  {
    "name": "purgeimages",
    "description": "Supprimer les messages contenant des images",
    "usage": "+purgeimages [#salon]",
    "category": "moderation"
  },
  {
    "name": "purgeinvites",
    "description": "Supprimer les messages contenant une invitation Discord",
    "usage": "+purgeinvites [#salon]",
    "category": "moderation"
  },
  {
    "name": "purgelinks",
    "description": "Supprimer les messages contenant des liens",
    "usage": "+purgelinks [#salon]",
    "category": "moderation"
  },
  {
    "name": "purgeold",
    "description": "Supprimer les messages plus anciens qu’un nombre de jours",
    "usage": "+purgeold <jours> [#salon]",
    "category": "moderation"
  },
  {
    "name": "purgepins",
    "description": "Dépinner et supprimer les messages épinglés d’un salon",
    "usage": "+purgepins [#salon] confirmer",
    "category": "moderation"
  },
  {
    "name": "purgeuser",
    "description": "Supprimer les messages récents d’un membre",
    "usage": "+purgeuser <membre> [nombre]",
    "category": "moderation"
  },
  {
    "name": "purgewebhooks",
    "description": "Supprimer les messages envoyés par des webhooks",
    "usage": "+purgewebhooks [#salon]",
    "category": "moderation"
  },
  {
    "name": "recentcases",
    "description": "Lister les derniers cas de modération",
    "usage": "+recentcases",
    "category": "moderation"
  },
  {
    "name": "renew",
    "description": "Recréer un salon à l’identique",
    "usage": "+renew [#salon] confirmer",
    "category": "moderation"
  },
  {
    "name": "resetnick",
    "description": "Retirer le pseudonyme d’un membre",
    "usage": "+resetnick <membre>",
    "category": "moderation"
  },
  {
    "name": "roleadd",
    "description": "Ajouter un rôle à un membre",
    "usage": "+roleadd <membre> <rôle>",
    "category": "moderation"
  },
  {
    "name": "roleall",
    "description": "Ajouter un rôle à tous les membres du serveur",
    "usage": "+roleall <rôle>",
    "category": "moderation"
  },
  {
    "name": "rolecount",
    "description": "Compter les membres qui possèdent un rôle",
    "usage": "+rolecount <rôle>",
    "category": "moderation"
  },
  {
    "name": "rolehoist",
    "description": "Afficher ou masquer un rôle séparément dans la liste des membres",
    "usage": "+rolehoist <rôle> <on|off>",
    "category": "moderation"
  },
  {
    "name": "rolemembers",
    "description": "Lister les membres qui possèdent un rôle",
    "usage": "+rolemembers <rôle>",
    "category": "moderation"
  },
  {
    "name": "rolemention",
    "description": "Rendre un rôle mentionnable ou non",
    "usage": "+rolemention <rôle> <on|off>",
    "category": "moderation"
  },
  {
    "name": "roleremove",
    "description": "Retirer un rôle à un membre",
    "usage": "+roleremove <membre> <rôle>",
    "category": "moderation"
  },
  {
    "name": "roleremoveall",
    "description": "Retirer un rôle à tous les membres du serveur",
    "usage": "+roleremoveall <rôle>",
    "category": "moderation"
  },
  {
    "name": "sanctions",
    "description": "Historique complet des sanctions d’un membre",
    "usage": "+sanctions <membre> [page]",
    "category": "moderation"
  },
  {
    "name": "setnick",
    "description": "Changer le pseudonyme d’un membre",
    "usage": "+setnick <membre> <pseudo>",
    "category": "moderation"
  },
  {
    "name": "showallvc",
    "description": "Rendre visibles tous les salons vocaux",
    "usage": "+showallvc",
    "category": "moderation"
  },
  {
    "name": "slowmode",
    "description": "Configurer le mode lent du salon",
    "usage": "+slowmode <durée|secondes|off> [#salon]",
    "category": "moderation"
  },
  {
    "name": "slowmodeall",
    "description": "Appliquer le mode lent à tous les salons textuels d’une catégorie",
    "usage": "+slowmodeall <durée|off> [tout]",
    "category": "moderation"
  },
  {
    "name": "slowmodeoff",
    "description": "Désactiver le mode lent d’un salon",
    "usage": "+slowmodeoff [#salon]",
    "category": "moderation"
  },
  {
    "name": "slowmodeview",
    "description": "Afficher le mode lent actuel d’un salon",
    "usage": "+slowmodeview [#salon]",
    "category": "moderation"
  },
  {
    "name": "softban",
    "description": "Bannir puis débannir un membre pour supprimer ses messages",
    "usage": "+softban <membre> [raison]",
    "category": "moderation"
  },
  {
    "name": "tempban",
    "description": "Bannir temporairement un membre",
    "usage": "+tempban <membre> <durée> [raison]",
    "category": "moderation"
  },
  {
    "name": "tempbanlist",
    "description": "Lister les bannissements temporaires programmés",
    "usage": "+tempbanlist",
    "category": "moderation"
  },
  {
    "name": "tempmute",
    "description": "Exclure un membre pour une durée précise",
    "usage": "+tempmute <membre> <durée> [raison]",
    "category": "moderation"
  },
  {
    "name": "threadadd",
    "description": "Ajouter un membre à un fil",
    "usage": "+threadadd <#fil> <membre>",
    "category": "moderation"
  },
  {
    "name": "threadarchive",
    "description": "Archiver le fil courant",
    "usage": "+threadarchive",
    "category": "moderation"
  },
  {
    "name": "threadcreate",
    "description": "Créer un fil public dans le salon courant",
    "usage": "+threadcreate <nom>",
    "category": "moderation"
  },
  {
    "name": "threadlist",
    "description": "Lister les fils actifs du serveur",
    "usage": "+threadlist",
    "category": "moderation"
  },
  {
    "name": "threadlock",
    "description": "Verrouiller le fil courant",
    "usage": "+threadlock",
    "category": "moderation"
  },
  {
    "name": "threadmembers",
    "description": "Lister les membres d’un fil",
    "usage": "+threadmembers [#fil]",
    "category": "moderation"
  },
  {
    "name": "threadremove",
    "description": "Retirer un membre d’un fil",
    "usage": "+threadremove <#fil> <membre>",
    "category": "moderation"
  },
  {
    "name": "threadrename",
    "description": "Renommer le fil courant",
    "usage": "+threadrename <nom>",
    "category": "moderation"
  },
  {
    "name": "threads",
    "description": "Lister les fils actifs du serveur",
    "usage": "+threads",
    "category": "moderation"
  },
  {
    "name": "threadsarchive",
    "description": "Archiver tous les fils actifs du serveur",
    "usage": "+threadsarchive",
    "category": "moderation"
  },
  {
    "name": "threadsclean",
    "description": "Archiver les fils actifs inactifs depuis un nombre de jours",
    "usage": "+threadsclean [jours]",
    "category": "moderation"
  },
  {
    "name": "threadunlock",
    "description": "Déverrouiller le fil courant",
    "usage": "+threadunlock",
    "category": "moderation"
  },
  {
    "name": "timeout",
    "description": "Exclure temporairement un membre",
    "usage": "+timeout <membre> <durée> [raison] | +timeout list",
    "category": "moderation"
  },
  {
    "name": "timeoutlist",
    "description": "Lister les membres actuellement en exclusion temporaire",
    "usage": "+timeoutlist",
    "category": "moderation"
  },
  {
    "name": "topic",
    "description": "Changer le sujet du salon",
    "usage": "+topic <nouveau sujet>",
    "category": "moderation"
  },
  {
    "name": "unban",
    "description": "Débannir un utilisateur",
    "usage": "+unban [id|tag] [raison]",
    "category": "moderation"
  },
  {
    "name": "unbanall",
    "description": "Débannir tous les membres bannis",
    "usage": "+unbanall confirmer",
    "category": "moderation"
  },
  {
    "name": "undeafall",
    "description": "Rendre l’ouïe à tous les membres en vocal",
    "usage": "+undeafall",
    "category": "moderation"
  },
  {
    "name": "undeafen",
    "description": "Remettre le son d’un membre dans le vocal",
    "usage": "+undeafen <membre> [raison]",
    "category": "moderation"
  },
  {
    "name": "unhide",
    "description": "Rendre un salon visible pour @everyone",
    "usage": "+unhide [#salon]",
    "category": "moderation"
  },
  {
    "name": "unhideall",
    "description": "Rendre visibles tous les salons textuels de la catégorie",
    "usage": "+unhideall",
    "category": "moderation"
  },
  {
    "name": "unlock",
    "description": "Déverrouiller un salon",
    "usage": "+unlock [#salon|all] [raison]",
    "category": "moderation"
  },
  {
    "name": "unlockall",
    "description": "Déverrouiller tous les salons textuels de la catégorie",
    "usage": "+unlockall",
    "category": "moderation"
  },
  {
    "name": "unlockallvc",
    "description": "Déverrouiller tous les salons vocaux",
    "usage": "+unlockallvc",
    "category": "moderation"
  },
  {
    "name": "unmute",
    "description": "Retirer l’exclusion temporaire d’un membre",
    "usage": "+unmute <membre> [raison]",
    "category": "moderation"
  },
  {
    "name": "unmuteallvc",
    "description": "Rendre la parole à tous les membres en vocal",
    "usage": "+unmuteallvc",
    "category": "moderation"
  },
  {
    "name": "unpin",
    "description": "Désépingler un message",
    "usage": "+unpin [id du message] (ou en répondant au message)",
    "category": "moderation"
  },
  {
    "name": "unpinall",
    "description": "Désépingler tous les messages épinglés du salon",
    "usage": "+unpinall [confirmer]",
    "category": "moderation"
  },
  {
    "name": "untimeout",
    "description": "Retirer l’exclusion temporaire d’un membre",
    "usage": "+untimeout <membre> [raison]",
    "category": "moderation"
  },
  {
    "name": "unwarn",
    "description": "Retirer un avertissement par son numéro",
    "usage": "+unwarn <cas>",
    "category": "moderation"
  },
  {
    "name": "vcinfo",
    "description": "Afficher les membres connectés dans un salon vocal",
    "usage": "+vcinfo [#salon]",
    "category": "moderation"
  },
  {
    "name": "vckickall",
    "description": "Déconnecter tous les membres de ton salon vocal",
    "usage": "+vckickall confirmer",
    "category": "moderation"
  },
  {
    "name": "vclimit",
    "description": "Définir la limite de places d’un salon vocal",
    "usage": "+vclimit <0-99> [#salon]",
    "category": "moderation"
  },
  {
    "name": "vcmoveall",
    "description": "Déplacer tous les membres de ton vocal vers un autre salon",
    "usage": "+vcmoveall <#salon>",
    "category": "moderation"
  },
  {
    "name": "voiceblock",
    "description": "Bloquer un membre des salons vocaux",
    "usage": "+voiceblock <membre>",
    "category": "moderation"
  },
  {
    "name": "voicemove",
    "description": "Déplacer un membre dans un autre salon vocal",
    "usage": "+voicemove <membre> <#salon>",
    "category": "moderation"
  },
  {
    "name": "voicemute",
    "description": "Rendre un membre muet dans le vocal",
    "usage": "+voicemute <membre> [raison]",
    "category": "moderation"
  },
  {
    "name": "voiceunblock",
    "description": "Débloquer un membre des salons vocaux",
    "usage": "+voiceunblock <membre>",
    "category": "moderation"
  },
  {
    "name": "voiceunmute",
    "description": "Rendre la parole à un membre dans le vocal",
    "usage": "+voiceunmute <membre>",
    "category": "moderation"
  },
  {
    "name": "warn",
    "description": "Avertir un membre",
    "usage": "+warn <membre> [raison] | +warn list|remove|clear ...",
    "category": "moderation"
  },
  {
    "name": "warnings",
    "description": "Consulter les avertissements d’un membre",
    "usage": "+warnings <membre> [page]",
    "category": "moderation"
  },
  {
    "name": "accountcheck",
    "description": "Analyser le compte d’un membre",
    "usage": "+accountcheck <membre>",
    "category": "security"
  },
  {
    "name": "antibot",
    "description": "Expulser les bots ajoutés sans autorisation",
    "usage": "+antibot <on|off|allow <id>|remove <id>|list|status>",
    "category": "security"
  },
  {
    "name": "anticaps",
    "description": "Supprimer les messages écrits en majuscules",
    "usage": "+anticaps <on|off|percent <pourcentage>|min <longueur>|action <delete|timeout>|status>",
    "category": "security"
  },
  {
    "name": "antiduplicate",
    "description": "Bloquer les messages répétés à l’identique",
    "usage": "+antiduplicate <on|off|status> [répétitions] [action]",
    "category": "security"
  },
  {
    "name": "antiemoji",
    "description": "Limiter les rafales d’émojis dans un message",
    "usage": "+antiemoji <on|off|max <nombre>|action <delete|timeout>|status>",
    "category": "security"
  },
  {
    "name": "antieveryone",
    "description": "Bloquer les mentions @everyone et @here",
    "usage": "+antieveryone <on|off|status> [action]",
    "category": "security"
  },
  {
    "name": "antifileext",
    "description": "Gérer les extensions de fichiers bloquées",
    "usage": "+antifileext <on|off|status|ajouter <ext>|retirer <ext>|reset>",
    "category": "security"
  },
  {
    "name": "antiflood",
    "description": "Bloquer les rafales de messages",
    "usage": "+antiflood <on|off|status> [messages] [secondes] [action]",
    "category": "security"
  },
  {
    "name": "antihomoglyph",
    "description": "Bloquer les messages mélangeant plusieurs alphabets",
    "usage": "+antihomoglyph <on|off|status> [action]",
    "category": "security"
  },
  {
    "name": "antiinvisible",
    "description": "Bloquer les caractères invisibles",
    "usage": "+antiinvisible <on|off|status> [action]",
    "category": "security"
  },
  {
    "name": "antiinvite",
    "description": "Bloquer les invitations Discord",
    "usage": "+antiinvite <on|off|action <delete|timeout>|whitelist add|remove|list <code>|test <lien>|status>",
    "category": "security"
  },
  {
    "name": "antilink",
    "description": "Filtrage des liens",
    "usage": "+antilink <on|off|action <delete|timeout>|whitelist add|remove|list <domaine>|test <lien>|status>",
    "category": "security"
  },
  {
    "name": "antimention",
    "description": "Limiter les mentions massives dans un message",
    "usage": "+antimention <on|off|max <nombre>|action <delete|timeout>|status>",
    "category": "security"
  },
  {
    "name": "antinickname",
    "description": "Retirer les pseudos contenant liens ou mentions interdites",
    "usage": "+antinickname <on|off|status> [action]",
    "category": "security"
  },
  {
    "name": "antiphish",
    "description": "Bloquer les liens de phishing connus",
    "usage": "+antiphish <on|off|action <delete|timeout>|status>",
    "category": "security"
  },
  {
    "name": "antiraid",
    "description": "Protection contre les raids",
    "usage": "+antiraid <on|off|config <seuil> <secondes>|reset|status>",
    "category": "security"
  },
  {
    "name": "antishortlink",
    "description": "Bloquer les liens raccourcis",
    "usage": "+antishortlink <on|off|status> [action]",
    "category": "security"
  },
  {
    "name": "antispam",
    "description": "Protection contre le spam",
    "usage": "+antispam <on|off|config <messages> <secondes> <timeout>|reset|status>",
    "category": "security"
  },
  {
    "name": "antizalgo",
    "description": "Bloquer les textes zalgo",
    "usage": "+antizalgo <on|off|status> [action]",
    "category": "security"
  },
  {
    "name": "auditdanger",
    "description": "Repérer les actions dangereuses récentes dans le journal d’audit",
    "usage": "+auditdanger",
    "category": "security"
  },
  {
    "name": "automod",
    "description": "Modération automatique native Discord",
    "usage": "+automod <on|off|status|list|sync>",
    "category": "security"
  },
  {
    "name": "automodcreate",
    "description": "Créer une règle de filtrage automatique personnalisée",
    "usage": "+automodcreate <motif|regex:motif> [supprimer|timeout|kick|alert]",
    "category": "security"
  },
  {
    "name": "automoddelete",
    "description": "Supprimer une règle de filtrage automatique personnalisée",
    "usage": "+automoddelete <numéro>",
    "category": "security"
  },
  {
    "name": "botaccounts",
    "description": "Lister les bots présents sur le serveur",
    "usage": "+botaccounts",
    "category": "security"
  },
  {
    "name": "captcha",
    "description": "Vérifier les nouveaux membres avec un captcha à boutons",
    "usage": "+captcha | +captcha on|off",
    "category": "security"
  },
  {
    "name": "captchachannel",
    "description": "Définir le salon où le captcha est envoyé",
    "usage": "+captchachannel <#salon|off>",
    "category": "security"
  },
  {
    "name": "captcharole",
    "description": "Définir le rôle donné après le captcha",
    "usage": "+captcharole <rôle|off>",
    "category": "security"
  },
  {
    "name": "domainage",
    "description": "Vérifier l’âge d’un nom de domaine via RDAP",
    "usage": "+domainage <domaine ou url>",
    "category": "security"
  },
  {
    "name": "endlockdown",
    "description": "Lever le confinement du serveur",
    "usage": "+endlockdown",
    "category": "security"
  },
  {
    "name": "filter",
    "description": "Filtres automatiques de mots interdits",
    "usage": "+filter <add <mots>|remove <mots>|list|clear|on|off|action <delete|timeout|kick|ban>|timeout <secondes>|exempt <role|channel> <cible>|test <texte>|status>",
    "category": "security"
  },
  {
    "name": "guardalerts",
    "description": "Définir le salon qui reçoit les alertes des gardes",
    "usage": "+guardalerts [#salon|off|status]",
    "category": "security"
  },
  {
    "name": "guardignore",
    "description": "Ignorer les protections supplémentaires dans certains salons",
    "usage": "+guardignore <add|remove|list> [#salon]",
    "category": "security"
  },
  {
    "name": "guardreset",
    "description": "Réinitialiser les protections supplémentaires",
    "usage": "+guardreset confirmer",
    "category": "security"
  },
  {
    "name": "guardstats",
    "description": "Afficher les statistiques des protections déclenchées",
    "usage": "+guardstats",
    "category": "security"
  },
  {
    "name": "guardstatus",
    "description": "Afficher l’état des protections supplémentaires",
    "usage": "+guardstatus",
    "category": "security"
  },
  {
    "name": "guardtest",
    "description": "Tester les protections sur un texte sans rien envoyer",
    "usage": "+guardtest <texte>",
    "category": "security"
  },
  {
    "name": "honeypot",
    "description": "Piéger les membres qui écrivent dans un salon leurre",
    "usage": "+honeypot <setup [#salon]|on|off|action <timeout|kick|ban> [durée]|status>",
    "category": "security"
  },
  {
    "name": "inviteaudit",
    "description": "Auditer les invitations actives du serveur",
    "usage": "+inviteaudit",
    "category": "security"
  },
  {
    "name": "invitefreeze",
    "description": "Geler les invitations du serveur et bloquer leur création",
    "usage": "+invitefreeze <on|off|status>",
    "category": "security"
  },
  {
    "name": "lockdown",
    "description": "Confiner le serveur en bloquant l’écriture pour @everyone",
    "usage": "+lockdown [raison]",
    "category": "security"
  },
  {
    "name": "lockedchannels",
    "description": "Lister les salons verrouillés pour @everyone",
    "usage": "+lockedchannels",
    "category": "security"
  },
  {
    "name": "minage",
    "description": "Bloquer ou signaler les comptes trop récents à l’arrivée",
    "usage": "+minage <on|off|days <jours>|action <alert|kick>|status>",
    "category": "security"
  },
  {
    "name": "newaccounts",
    "description": "Lister les membres arrivés récemment sur le serveur",
    "usage": "+newaccounts",
    "category": "security"
  },
  {
    "name": "nsfwchannels",
    "description": "Lister les salons marqués comme NSFW",
    "usage": "+nsfwchannels",
    "category": "security"
  },
  {
    "name": "overwriteaudit",
    "description": "Auditer les permissions spéciales d’un salon",
    "usage": "+overwriteaudit [#salon]",
    "category": "security"
  },
  {
    "name": "panel",
    "description": "Ouvrir le panneau anti-raid, comme +antiraid",
    "usage": "+panel",
    "category": "security"
  },
  {
    "name": "phishscan",
    "description": "Analyser un texte ou un lien contre le phishing",
    "usage": "+phishscan <texte ou lien>",
    "category": "security"
  },
  {
    "name": "publicchannels",
    "description": "Lister les salons visibles par @everyone",
    "usage": "+publicchannels",
    "category": "security"
  },
  {
    "name": "raidcheck",
    "description": "Évaluer la préparation du serveur contre les raids",
    "usage": "+raidcheck",
    "category": "security"
  },
  {
    "name": "raidmode",
    "description": "Activer le mode anti-raid",
    "usage": "+raidmode <on|off|kick on|off|status>",
    "category": "security"
  },
  {
    "name": "report",
    "description": "Signaler un membre au staff",
    "usage": "+report <membre> <raison>",
    "category": "security"
  },
  {
    "name": "reportchannel",
    "description": "Configurer le salon qui reçoit les signalements",
    "usage": "+reportchannel <#salon|off|status>",
    "category": "security"
  },
  {
    "name": "reportclear",
    "description": "Supprimer un signalement ou vider l’historique",
    "usage": "+reportclear confirmer [numéro]",
    "category": "security"
  },
  {
    "name": "reportlist",
    "description": "Lister les signalements enregistrés",
    "usage": "+reportlist [ouverts|tous|traités]",
    "category": "security"
  },
  {
    "name": "reportview",
    "description": "Afficher le détail d’un signalement",
    "usage": "+reportview <numéro>",
    "category": "security"
  },
  {
    "name": "security",
    "description": "Afficher l’état des protections",
    "usage": "+security [status|audit]",
    "category": "security"
  },
  {
    "name": "securityscore",
    "description": "Calculer un score de sécurité du serveur",
    "usage": "+securityscore",
    "category": "security"
  },
  {
    "name": "securitytest",
    "description": "Tester les protections du serveur",
    "usage": "+securitytest",
    "category": "security"
  },
  {
    "name": "securitywhitelist",
    "description": "Afficher toutes les listes blanches de sécurité",
    "usage": "+securitywhitelist",
    "category": "security"
  },
  {
    "name": "slowchannels",
    "description": "Lister les salons qui ont un mode lent actif",
    "usage": "+slowchannels",
    "category": "security"
  },
  {
    "name": "trustadd",
    "description": "Exempter un rôle des protections supplémentaires",
    "usage": "+trustadd <rôle>",
    "category": "security"
  },
  {
    "name": "trustcheck",
    "description": "Vérifier si un membre est de confiance pour les protections",
    "usage": "+trustcheck <membre>",
    "category": "security"
  },
  {
    "name": "trustlist",
    "description": "Lister les rôles de confiance exemptés des protections",
    "usage": "+trustlist",
    "category": "security"
  },
  {
    "name": "trustremove",
    "description": "Retirer un rôle de la liste de confiance",
    "usage": "+trustremove <rôle>",
    "category": "security"
  },
  {
    "name": "unshorten",
    "description": "Suivre les redirections d’un lien raccourci",
    "usage": "+unshorten <url>",
    "category": "security"
  },
  {
    "name": "unusedroles",
    "description": "Lister les rôles qui n’ont aucun membre",
    "usage": "+unusedroles",
    "category": "security"
  },
  {
    "name": "unverifiedlist",
    "description": "Lister les comptes récents non encore vérifiés",
    "usage": "+unverifiedlist",
    "category": "security"
  },
  {
    "name": "unverify",
    "description": "Retirer la vérification à un membre",
    "usage": "+unverify <membre>",
    "category": "security"
  },
  {
    "name": "verify",
    "description": "Vérifier manuellement un membre",
    "usage": "+verify <membre>",
    "category": "security"
  },
  {
    "name": "webhookaudit",
    "description": "Auditer les webhooks du serveur",
    "usage": "+webhookaudit",
    "category": "security"
  },
  {
    "name": "add",
    "description": "Ajouter un ou plusieurs membres au ticket",
    "usage": "+add <membre> [membre...]",
    "category": "tickets"
  },
  {
    "name": "claim",
    "description": "Prendre en charge, libérer ou consulter un ticket",
    "usage": "+claim [release|info]",
    "category": "tickets"
  },
  {
    "name": "close",
    "description": "Fermer le ticket courant",
    "usage": "+close [raison]",
    "category": "tickets"
  },
  {
    "name": "ratings",
    "description": "Notes du support données par les membres",
    "usage": "+ratings | +ratings on|off | +ratings clear",
    "category": "tickets"
  },
  {
    "name": "remove",
    "description": "Retirer un ou plusieurs membres du ticket",
    "usage": "+remove <membre> [membre...]",
    "category": "tickets"
  },
  {
    "name": "ticket",
    "description": "Ouvrir un ticket de support et suivre les tickets ouverts",
    "usage": "+ticket [categorie [#catégorie]|salon [#salon]|logs [#salon]|list|stats|info|rename <nom>]",
    "category": "tickets"
  },
  {
    "name": "ticketassign",
    "description": "Attribuer le ticket courant à un membre du support",
    "usage": "+ticketassign <membre>",
    "category": "tickets"
  },
  {
    "name": "ticketautoclose",
    "description": "Fermer automatiquement les tickets inactifs",
    "usage": "+ticketautoclose <on|off|status> [heures] [avertissement]",
    "category": "tickets"
  },
  {
    "name": "ticketblacklist",
    "description": "Bloquer ou débloquer un membre des tickets",
    "usage": "+ticketblacklist <membre|remove <membre>|list>",
    "category": "tickets"
  },
  {
    "name": "ticketblacklistclear",
    "description": "Vider la liste des membres bloqués des tickets",
    "usage": "+ticketblacklistclear confirmer",
    "category": "tickets"
  },
  {
    "name": "ticketclaimlimit",
    "description": "Limiter le nombre de tickets qu’un membre du support peut prendre en charge",
    "usage": "+ticketclaimlimit <nombre|illimité|status>",
    "category": "tickets"
  },
  {
    "name": "ticketclearhistory",
    "description": "Vider l’historique des tickets fermés",
    "usage": "+ticketclearhistory confirmer",
    "category": "tickets"
  },
  {
    "name": "ticketclearnotes",
    "description": "Effacer toutes les notes internes du ticket courant",
    "usage": "+ticketclearnotes",
    "category": "tickets"
  },
  {
    "name": "ticketcloseall",
    "description": "Fermer tous les tickets ouverts",
    "usage": "+ticketcloseall confirmer",
    "category": "tickets"
  },
  {
    "name": "ticketcooldown",
    "description": "Imposer un délai avant de rouvrir un ticket après fermeture",
    "usage": "+ticketcooldown <minutes|off|status>",
    "category": "tickets"
  },
  {
    "name": "ticketdelnote",
    "description": "Supprimer une note interne du ticket courant",
    "usage": "+ticketdelnote <numéro>",
    "category": "tickets"
  },
  {
    "name": "ticketdmtranscript",
    "description": "Envoyer la transcription du ticket en message privé au membre",
    "usage": "+ticketdmtranscript <on|off|status>",
    "category": "tickets"
  },
  {
    "name": "ticketeditnote",
    "description": "Modifier une note interne du ticket courant",
    "usage": "+ticketeditnote <numéro> <nouveau texte>",
    "category": "tickets"
  },
  {
    "name": "ticketgreeting",
    "description": "Ajouter un message d’accueil personnalisé dans les nouveaux tickets",
    "usage": "+ticketgreeting <texte|off|status>",
    "category": "tickets"
  },
  {
    "name": "tickethistory",
    "description": "Afficher l’historique des tickets fermés",
    "usage": "+tickethistory",
    "category": "tickets"
  },
  {
    "name": "tickethistoryexport",
    "description": "Exporter l’historique des tickets en JSON",
    "usage": "+tickethistoryexport",
    "category": "tickets"
  },
  {
    "name": "ticketinfo",
    "description": "Afficher les détails du ticket courant",
    "usage": "+ticketinfo",
    "category": "tickets"
  },
  {
    "name": "ticketlast",
    "description": "Afficher le dernier ticket fermé",
    "usage": "+ticketlast [membre]",
    "category": "tickets"
  },
  {
    "name": "ticketlist",
    "description": "Lister tous les tickets ouverts du serveur",
    "usage": "+ticketlist",
    "category": "tickets"
  },
  {
    "name": "ticketmax",
    "description": "Limiter le nombre de tickets ouverts par membre",
    "usage": "+ticketmax <nombre|illimité|status>",
    "category": "tickets"
  },
  {
    "name": "ticketmine",
    "description": "Lister les tickets que tu as pris en charge",
    "usage": "+ticketmine",
    "category": "tickets"
  },
  {
    "name": "ticketnote",
    "description": "Ajouter une note interne au ticket",
    "usage": "+ticketnote <texte>",
    "category": "tickets"
  },
  {
    "name": "ticketnotes",
    "description": "Lister les notes internes du ticket courant",
    "usage": "+ticketnotes",
    "category": "tickets"
  },
  {
    "name": "ticketnotify",
    "description": "Prévenir le rôle support à l’ouverture d’un ticket",
    "usage": "+ticketnotify <on|off|status>",
    "category": "tickets"
  },
  {
    "name": "ticketoldest",
    "description": "Lister les tickets ouverts depuis le plus longtemps",
    "usage": "+ticketoldest [nombre]",
    "category": "tickets"
  },
  {
    "name": "ticketoverview",
    "description": "Afficher un tableau de bord complet des tickets",
    "usage": "+ticketoverview",
    "category": "tickets"
  },
  {
    "name": "ticketpanel",
    "description": "Créer ou mettre à jour le panneau de tickets",
    "usage": "+ticketpanel [#salon] [update] [titre | description]",
    "category": "tickets"
  },
  {
    "name": "ticketparticipants",
    "description": "Lister les participants d’un ticket avec leur nombre de messages",
    "usage": "+ticketparticipants",
    "category": "tickets"
  },
  {
    "name": "ticketping",
    "description": "Mentionner le membre du ticket courant",
    "usage": "+ticketping [message]",
    "category": "tickets"
  },
  {
    "name": "ticketpriority",
    "description": "Changer la priorité du ticket",
    "usage": "+ticketpriority <basse|normale|haute>",
    "category": "tickets"
  },
  {
    "name": "ticketprofile",
    "description": "Afficher le profil de support d’un membre",
    "usage": "+ticketprofile [membre]",
    "category": "tickets"
  },
  {
    "name": "ticketqueue",
    "description": "Afficher les tickets ouverts triés par priorité",
    "usage": "+ticketqueue",
    "category": "tickets"
  },
  {
    "name": "ticketrecent",
    "description": "Lister les tickets ouverts les plus récents",
    "usage": "+ticketrecent [nombre]",
    "category": "tickets"
  },
  {
    "name": "ticketreminder",
    "description": "Rappels pour les tickets sans réponse",
    "usage": "+ticketreminder <on|off|heures <nombre>|status|run>",
    "category": "tickets"
  },
  {
    "name": "ticketrename",
    "description": "Renommer le salon du ticket",
    "usage": "+ticketrename <nom>",
    "category": "tickets"
  },
  {
    "name": "ticketreopen",
    "description": "Rouvrir un ticket fermé pour le même membre",
    "usage": "+ticketreopen <numéro>",
    "category": "tickets"
  },
  {
    "name": "ticketreply",
    "description": "Envoyer une réponse rapide dans le ticket courant",
    "usage": "+ticketreply <numéro>",
    "category": "tickets"
  },
  {
    "name": "ticketreplyadd",
    "description": "Créer une réponse rapide pour les tickets",
    "usage": "+ticketreplyadd <titre> | <contenu>",
    "category": "tickets"
  },
  {
    "name": "ticketreplylist",
    "description": "Lister les réponses rapides disponibles",
    "usage": "+ticketreplylist",
    "category": "tickets"
  },
  {
    "name": "ticketreplyremove",
    "description": "Supprimer une réponse rapide de ticket",
    "usage": "+ticketreplyremove <numéro>",
    "category": "tickets"
  },
  {
    "name": "ticketreviews",
    "description": "Afficher les derniers avis laissés sur les tickets",
    "usage": "+ticketreviews [nombre]",
    "category": "tickets"
  },
  {
    "name": "tickets",
    "description": "Ouvrir un ticket, comme +ticket",
    "usage": "+tickets",
    "category": "tickets"
  },
  {
    "name": "ticketsearch",
    "description": "Rechercher un ticket ouvert ou fermé",
    "usage": "+ticketsearch <membre, numéro ou texte>",
    "category": "tickets"
  },
  {
    "name": "ticketstafflist",
    "description": "Lister les membres capables de répondre aux tickets",
    "usage": "+ticketstafflist",
    "category": "tickets"
  },
  {
    "name": "ticketstale",
    "description": "Lister les tickets sans activité depuis un certain temps",
    "usage": "+ticketstale [heures]",
    "category": "tickets"
  },
  {
    "name": "ticketstats",
    "description": "Afficher les chiffres des tickets",
    "usage": "+ticketstats",
    "category": "tickets"
  },
  {
    "name": "ticketsupport",
    "description": "Définir le rôle support des tickets",
    "usage": "+ticketsupport <rôle|off>",
    "category": "tickets"
  },
  {
    "name": "tickettop",
    "description": "Classer les membres du support par tickets traités",
    "usage": "+tickettop",
    "category": "tickets"
  },
  {
    "name": "tickettransfer",
    "description": "Transférer le ticket à un membre du staff",
    "usage": "+tickettransfer <membre>",
    "category": "tickets"
  },
  {
    "name": "ticketunassignall",
    "description": "Libérer tous les tickets actuellement pris en charge",
    "usage": "+ticketunassignall",
    "category": "tickets"
  },
  {
    "name": "ticketunclaim",
    "description": "Libérer la prise en charge du ticket courant",
    "usage": "+ticketunclaim",
    "category": "tickets"
  },
  {
    "name": "ticketunclaimed",
    "description": "Lister les tickets ouverts sans membre du staff",
    "usage": "+ticketunclaimed",
    "category": "tickets"
  },
  {
    "name": "ticketuser",
    "description": "Afficher les informations du membre qui a ouvert le ticket",
    "usage": "+ticketuser",
    "category": "tickets"
  },
  {
    "name": "ticketwarn",
    "description": "Définir le délai d’avertissement avant la fermeture automatique",
    "usage": "+ticketwarn <heures|off|status>",
    "category": "tickets"
  },
  {
    "name": "transcript",
    "description": "Exporter la conversation du ticket",
    "usage": "+transcript",
    "category": "tickets"
  },
  {
    "name": "activity",
    "description": "Changer le statut affiché du bot",
    "usage": "+activity <texte|reset>",
    "category": "administration"
  },
  {
    "name": "admins",
    "description": "Lister les membres administrateurs du serveur",
    "usage": "+admins",
    "category": "administration"
  },
  {
    "name": "afkchannel",
    "description": "Définir le salon AFK du serveur",
    "usage": "+afkchannel <#vocal|off>",
    "category": "administration"
  },
  {
    "name": "afktimeout",
    "description": "Définir le délai avant qu’un membre inactif passe en AFK",
    "usage": "+afktimeout <60|300|900|1800|3600>",
    "category": "administration"
  },
  {
    "name": "auditby",
    "description": "Voir les dernières actions d’audit d’un membre",
    "usage": "+auditby <membre> [nombre]",
    "category": "administration"
  },
  {
    "name": "auditlog",
    "description": "Afficher les dernières entrées du journal d’audit",
    "usage": "+auditlog [nombre]",
    "category": "administration"
  },
  {
    "name": "auditsearch",
    "description": "Rechercher dans le journal d’audit",
    "usage": "+auditsearch <texte>",
    "category": "administration"
  },
  {
    "name": "auditstats",
    "description": "Résumer les actions récentes du journal d’audit",
    "usage": "+auditstats",
    "category": "administration"
  },
  {
    "name": "backup",
    "description": "Sauvegarder et restaurer la configuration du serveur",
    "usage": "+backup [create|list|restore <id> confirmer|delete <id> confirmer|export <id>]",
    "category": "administration"
  },
  {
    "name": "bannerreset",
    "description": "Retirer la bannière du serveur",
    "usage": "+bannerreset",
    "category": "administration"
  },
  {
    "name": "bl",
    "description": "Bloquer un membre sur tout le bot",
    "usage": "+bl <membre|id|liste>",
    "category": "administration"
  },
  {
    "name": "blacklistlist",
    "description": "Lister les membres sur liste noire globale du bot",
    "usage": "+blacklistlist",
    "category": "administration"
  },
  {
    "name": "boostlogs",
    "description": "Salon du journal du serveur et des boosts",
    "usage": "+boostlogs <#salon|ici|off>",
    "category": "administration"
  },
  {
    "name": "botperms",
    "description": "Afficher les permissions du bot dans le salon courant",
    "usage": "+botperms",
    "category": "administration"
  },
  {
    "name": "cachestats",
    "description": "Afficher l’état du cache et de la mémoire du bot",
    "usage": "+cachestats",
    "category": "administration"
  },
  {
    "name": "categorychannels",
    "description": "Lister les salons d’une catégorie",
    "usage": "+categorychannels <#catégorie>",
    "category": "administration"
  },
  {
    "name": "categorycreate",
    "description": "Créer une catégorie de salons",
    "usage": "+categorycreate <nom>",
    "category": "administration"
  },
  {
    "name": "categorydelete",
    "description": "Supprimer une catégorie de salons",
    "usage": "+categorydelete <#catégorie> confirmer",
    "category": "administration"
  },
  {
    "name": "categoryinfo",
    "description": "Afficher les informations d’une catégorie",
    "usage": "+categoryinfo <#catégorie>",
    "category": "administration"
  },
  {
    "name": "categorylist",
    "description": "Lister les catégories du serveur",
    "usage": "+categorylist",
    "category": "administration"
  },
  {
    "name": "categoryrename",
    "description": "Renommer une catégorie de salons",
    "usage": "+categoryrename <#catégorie> <nouveau nom>",
    "category": "administration"
  },
  {
    "name": "change",
    "description": "Changer le préfixe, comme +prefix",
    "usage": "+change",
    "category": "administration"
  },
  {
    "name": "channelallow",
    "description": "Autoriser une permission à un membre ou rôle dans un salon",
    "usage": "+channelallow <#salon> <membre|rôle> <permission>",
    "category": "administration"
  },
  {
    "name": "channelcreate",
    "description": "Créer un salon textuel ou vocal",
    "usage": "+channelcreate <texte|vocal> <nom>",
    "category": "administration"
  },
  {
    "name": "channeldelete",
    "description": "Supprimer un salon",
    "usage": "+channeldelete <#salon> confirmer",
    "category": "administration"
  },
  {
    "name": "channeldeny",
    "description": "Refuser une permission à un membre ou rôle dans un salon",
    "usage": "+channeldeny <#salon> <membre|rôle> <permission>",
    "category": "administration"
  },
  {
    "name": "channelinfo",
    "description": "Afficher les informations d’un salon",
    "usage": "+channelinfo [#salon]",
    "category": "administration"
  },
  {
    "name": "channelinvites",
    "description": "Lister les invitations d’un salon",
    "usage": "+channelinvites [#salon]",
    "category": "administration"
  },
  {
    "name": "channellog",
    "description": "Salon du journal des salons",
    "usage": "+channellog <#salon|ici|off>",
    "category": "administration"
  },
  {
    "name": "channelmove",
    "description": "Déplacer un salon dans une catégorie",
    "usage": "+channelmove <#salon> <#catégorie|aucune>",
    "category": "administration"
  },
  {
    "name": "channelnsfw",
    "description": "Activer ou désactiver le salon réservé aux adultes",
    "usage": "+channelnsfw <on|off> [#salon]",
    "category": "administration"
  },
  {
    "name": "channelperms",
    "description": "Afficher les permissions spéciales d’un salon",
    "usage": "+channelperms [#salon]",
    "category": "administration"
  },
  {
    "name": "channelrename",
    "description": "Renommer un salon",
    "usage": "+channelrename <#salon> <nouveau nom>",
    "category": "administration"
  },
  {
    "name": "channelreset",
    "description": "Réinitialiser les permissions d’un membre ou rôle dans un salon",
    "usage": "+channelreset <#salon> <membre|rôle> [permission]",
    "category": "administration"
  },
  {
    "name": "channelsync",
    "description": "Synchroniser les permissions d’un salon avec sa catégorie",
    "usage": "+channelsync [#salon]",
    "category": "administration"
  },
  {
    "name": "channeltopic",
    "description": "Définir le sujet d’un salon",
    "usage": "+channeltopic <#salon> <sujet|off>",
    "category": "administration"
  },
  {
    "name": "channelwebhooks",
    "description": "Lister les webhooks d’un salon",
    "usage": "+channelwebhooks [#salon]",
    "category": "administration"
  },
  {
    "name": "checkup",
    "description": "Vérifier les permissions, journaux et modules du serveur",
    "usage": "+checkup",
    "category": "administration"
  },
  {
    "name": "config",
    "description": "Consulter et modifier la configuration du serveur",
    "usage": "+config [get <clé>|set <clé> <valeur>|reset <clé>|export|import confirmer]",
    "category": "administration"
  },
  {
    "name": "dbstats",
    "description": "Afficher les statistiques de la base du serveur",
    "usage": "+dbstats",
    "category": "administration"
  },
  {
    "name": "defaultnotifications",
    "description": "Choisir les notifications par défaut du serveur",
    "usage": "+defaultnotifications <tous|mentions|status>",
    "category": "administration"
  },
  {
    "name": "devrole",
    "description": "Créer le rôle développeur et l’attribuer",
    "usage": "+devrole",
    "category": "administration"
  },
  {
    "name": "easyembed",
    "description": "Publier un message simple sans l’enregistrer",
    "usage": "+easyembed [#salon] <titre> | <texte>",
    "category": "administration"
  },
  {
    "name": "embed",
    "description": "Publier un message mis en forme dans un salon",
    "usage": "+embed <#salon|ici|preview> Titre | Description | [#couleur] | [pied de page]",
    "category": "administration"
  },
  {
    "name": "emojidelete",
    "description": "Supprimer un emoji du serveur",
    "usage": "+emojidelete <emoji|nom|id>",
    "category": "administration"
  },
  {
    "name": "emojiinfo",
    "description": "Afficher les informations d’un emoji du serveur",
    "usage": "+emojiinfo <emoji|nom|id>",
    "category": "administration"
  },
  {
    "name": "emojilist",
    "description": "Lister les émojis du serveur",
    "usage": "+emojilist",
    "category": "administration"
  },
  {
    "name": "emojirename",
    "description": "Renommer un emoji du serveur",
    "usage": "+emojirename <emoji> <nouveau nom>",
    "category": "administration"
  },
  {
    "name": "eval",
    "description": "Exécuter du code JavaScript (propriétaire)",
    "usage": "+eval <code>",
    "category": "administration"
  },
  {
    "name": "eventslist",
    "description": "Lister les événements programmés du serveur",
    "usage": "+eventslist",
    "category": "administration"
  },
  {
    "name": "explicitfilter",
    "description": "Régler le filtre de contenu explicite",
    "usage": "+explicitfilter <desactive|roles|tous>",
    "category": "administration"
  },
  {
    "name": "fluxlog",
    "description": "Salon des arrivées et des départs",
    "usage": "+fluxlog <#salon|ici|off>",
    "category": "administration"
  },
  {
    "name": "giveaway",
    "description": "Organiser et gérer des concours",
    "usage": "+giveaway <start <durée> <gagnants> <prix> [--salon #salon]|end <id>|reroll <id>|list|delete <id> confirmer|stats>",
    "category": "administration"
  },
  {
    "name": "gwend",
    "description": "Terminer un concours avant sa date de fin",
    "usage": "+gwend <id>",
    "category": "administration"
  },
  {
    "name": "gwreroll",
    "description": "Relancer le tirage d’un concours terminé",
    "usage": "+gwreroll <id>",
    "category": "administration"
  },
  {
    "name": "helpall",
    "description": "Toutes les commandes avec leurs permissions",
    "usage": "+helpall",
    "category": "administration"
  },
  {
    "name": "hoistlist",
    "description": "Lister les rôles affichés séparément dans la liste des membres",
    "usage": "+hoistlist",
    "category": "administration"
  },
  {
    "name": "humour",
    "description": "Active ou coupe les petites phrases d’humour noir",
    "usage": "+humour <on|off>",
    "category": "administration"
  },
  {
    "name": "integrationslist",
    "description": "Lister les intégrations du serveur",
    "usage": "+integrationslist",
    "category": "administration"
  },
  {
    "name": "invitecreate",
    "description": "Créer une invitation dans le salon courant",
    "usage": "+invitecreate [durée] [utilisations max]",
    "category": "administration"
  },
  {
    "name": "inviteinfo",
    "description": "Afficher les informations d’une invitation Discord",
    "usage": "+inviteinfo <code ou lien>",
    "category": "administration"
  },
  {
    "name": "invitesdelete",
    "description": "Supprimer toutes les invitations actives du serveur",
    "usage": "+invitesdelete confirmer",
    "category": "administration"
  },
  {
    "name": "inviteslist",
    "description": "Lister les invitations actives du serveur",
    "usage": "+inviteslist",
    "category": "administration"
  },
  {
    "name": "invitetop",
    "description": "Classer les invitations du serveur par utilisations",
    "usage": "+invitetop",
    "category": "administration"
  },
  {
    "name": "leave",
    "description": "Faire quitter un serveur au bot",
    "usage": "+leave <id-serveur> confirmer",
    "category": "administration"
  },
  {
    "name": "loadembed",
    "description": "Publier ou supprimer un modèle de message",
    "usage": "+loadembed <nom> [#salon|supprimer] | +loadembed",
    "category": "administration"
  },
  {
    "name": "locale",
    "description": "Définir la langue préférée du serveur",
    "usage": "+locale <fr|en-US|es-ES|de|it|pt-BR|ja|ko>",
    "category": "administration"
  },
  {
    "name": "logs",
    "description": "Un salon de journal par type d’événement",
    "usage": "+logs | +logs setup | +logs <type> <#salon|ici|off> | +logs on|off <type|tout> | +logs test",
    "category": "administration"
  },
  {
    "name": "logsalle",
    "description": "Créer le salon de journal d’un type précis",
    "usage": "+logsalle <type>",
    "category": "administration"
  },
  {
    "name": "maintenance",
    "description": "Activer ou couper la maintenance globale du bot",
    "usage": "+maintenance [on|off|status]",
    "category": "administration"
  },
  {
    "name": "memberdetails",
    "description": "Afficher les informations détaillées d’un membre",
    "usage": "+memberdetails <membre>",
    "category": "administration"
  },
  {
    "name": "memberfind",
    "description": "Rechercher des membres par pseudo",
    "usage": "+memberfind <texte>",
    "category": "administration"
  },
  {
    "name": "memberstats",
    "description": "Afficher les statistiques des membres du serveur",
    "usage": "+memberstats",
    "category": "administration"
  },
  {
    "name": "mfa",
    "description": "Exiger l’authentification à deux facteurs pour la modération",
    "usage": "+mfa <on|off|status>",
    "category": "administration"
  },
  {
    "name": "modlog",
    "description": "Salon du journal de modération",
    "usage": "+modlog <#salon|ici|off>",
    "category": "administration"
  },
  {
    "name": "msglog",
    "description": "Salon du journal des messages",
    "usage": "+msglog <#salon|ici|off>",
    "category": "administration"
  },
  {
    "name": "name",
    "description": "Renommer le bot",
    "usage": "+name <nouveau nom>",
    "category": "administration"
  },
  {
    "name": "owner",
    "description": "Ajouter un membre aux propriétaires du bot",
    "usage": "+owner [@membre]",
    "category": "administration"
  },
  {
    "name": "permissionaudit",
    "description": "Auditer les rôles qui possèdent des permissions sensibles",
    "usage": "+permissionaudit",
    "category": "administration"
  },
  {
    "name": "permroles",
    "description": "Lister les rôles qui possèdent une permission précise",
    "usage": "+permroles [permission]",
    "category": "administration"
  },
  {
    "name": "perms",
    "description": "Voir les autorisations d’une commande ou la liste des commandes spéciales",
    "usage": "+perms [commande]",
    "category": "administration"
  },
  {
    "name": "prefix",
    "description": "Changer le préfixe des commandes du serveur",
    "usage": "+prefix <nouveau|reset>",
    "category": "administration"
  },
  {
    "name": "presetlogs",
    "description": "Créer tous les salons de journal d’un coup",
    "usage": "+presetlogs",
    "category": "administration"
  },
  {
    "name": "prevclear",
    "description": "Supprimer les derniers messages du bot",
    "usage": "+prevclear [nombre]",
    "category": "administration"
  },
  {
    "name": "pstats",
    "description": "Afficher les statistiques techniques du bot",
    "usage": "+pstats",
    "category": "administration"
  },
  {
    "name": "public",
    "description": "Retirer les autorisations spéciales d’une commande",
    "usage": "+public <commande>",
    "category": "administration"
  },
  {
    "name": "publicupdates",
    "description": "Définir le salon des annonces publiques du serveur",
    "usage": "+publicupdates [#salon|off|status]",
    "category": "administration"
  },
  {
    "name": "raidlogs",
    "description": "Salon du journal de sécurité",
    "usage": "+raidlogs <#salon|ici|off>",
    "category": "administration"
  },
  {
    "name": "refreshconfig",
    "description": "Relire la base de données depuis le disque",
    "usage": "+refreshconfig",
    "category": "administration"
  },
  {
    "name": "resetbot",
    "description": "Réinitialiser la configuration du serveur (propriétaire)",
    "usage": "+resetbot confirmer",
    "category": "administration"
  },
  {
    "name": "restart",
    "description": "Redémarrer le bot",
    "usage": "+restart confirmer",
    "category": "administration"
  },
  {
    "name": "rolebulkcreate",
    "description": "Créer plusieurs rôles d’un coup",
    "usage": "+rolebulkcreate <nom1, nom2, ...> [couleur hex]",
    "category": "administration"
  },
  {
    "name": "rolecolor",
    "description": "Changer la couleur d’un rôle",
    "usage": "+rolecolor <rôle> <#RRGGBB>",
    "category": "administration"
  },
  {
    "name": "rolecolorreset",
    "description": "Réinitialiser la couleur d’un rôle",
    "usage": "+rolecolorreset <rôle>",
    "category": "administration"
  },
  {
    "name": "rolecompare",
    "description": "Comparer deux rôles du serveur",
    "usage": "+rolecompare <rôle1> <rôle2>",
    "category": "administration"
  },
  {
    "name": "rolecreate",
    "description": "Créer un rôle",
    "usage": "+rolecreate <nom> [#couleur]",
    "category": "administration"
  },
  {
    "name": "roledelete",
    "description": "Supprimer un rôle",
    "usage": "+roledelete <rôle> confirmer",
    "category": "administration"
  },
  {
    "name": "roleduplicate",
    "description": "Dupliquer un rôle avec ses permissions",
    "usage": "+roleduplicate <rôle> [nouveau nom]",
    "category": "administration"
  },
  {
    "name": "roleicon",
    "description": "Définir l’icône d’un rôle",
    "usage": "+roleicon <rôle> <url image>",
    "category": "administration"
  },
  {
    "name": "roleiconclear",
    "description": "Retirer l’icône d’un rôle",
    "usage": "+roleiconclear <rôle>",
    "category": "administration"
  },
  {
    "name": "rolelist",
    "description": "Lister les rôles du serveur",
    "usage": "+rolelist",
    "category": "administration"
  },
  {
    "name": "rolelog",
    "description": "Salon du journal des rôles",
    "usage": "+rolelog <#salon|ici|off>",
    "category": "administration"
  },
  {
    "name": "rolemanaged",
    "description": "Lister les rôles gérés par des services externes",
    "usage": "+rolemanaged",
    "category": "administration"
  },
  {
    "name": "rolename",
    "description": "Renommer un rôle",
    "usage": "+rolename <rôle> <nouveau nom>",
    "category": "administration"
  },
  {
    "name": "roleorder",
    "description": "Afficher les rôles du serveur par ordre de hiérarchie",
    "usage": "+roleorder",
    "category": "administration"
  },
  {
    "name": "rolepermissions",
    "description": "Afficher les permissions d’un rôle",
    "usage": "+rolepermissions <rôle>",
    "category": "administration"
  },
  {
    "name": "roleposition",
    "description": "Changer la position d’un rôle dans la hiérarchie",
    "usage": "+roleposition <rôle> <position>",
    "category": "administration"
  },
  {
    "name": "ruleschannel",
    "description": "Définir le salon des règles du serveur",
    "usage": "+ruleschannel [#salon|off|status]",
    "category": "administration"
  },
  {
    "name": "safetyalerts",
    "description": "Définir le salon des alertes de sécurité Discord",
    "usage": "+safetyalerts [#salon|off|status]",
    "category": "administration"
  },
  {
    "name": "saveembed",
    "description": "Enregistrer un modèle de message réutilisable",
    "usage": "+saveembed <nom> | <titre> | <texte> | +saveembed",
    "category": "administration"
  },
  {
    "name": "say",
    "description": "Faire parler le bot dans le salon",
    "usage": "+say <texte>",
    "category": "administration"
  },
  {
    "name": "serverbanner",
    "description": "Changer la bannière du serveur",
    "usage": "+serverbanner <lien de l’image>",
    "category": "administration"
  },
  {
    "name": "serverboosts",
    "description": "Lister les boosters et le niveau de boost du serveur",
    "usage": "+serverboosts",
    "category": "administration"
  },
  {
    "name": "serverchannels",
    "description": "Compter les salons du serveur par type",
    "usage": "+serverchannels",
    "category": "administration"
  },
  {
    "name": "serverdescription",
    "description": "Définir la description publique du serveur",
    "usage": "+serverdescription <texte|off>",
    "category": "administration"
  },
  {
    "name": "serverdetails",
    "description": "Afficher les informations détaillées du serveur",
    "usage": "+serverdetails",
    "category": "administration"
  },
  {
    "name": "serverfeatures",
    "description": "Afficher les fonctionnalités et boosts du serveur",
    "usage": "+serverfeatures",
    "category": "administration"
  },
  {
    "name": "servericonreset",
    "description": "Retirer l’icône du serveur",
    "usage": "+servericonreset",
    "category": "administration"
  },
  {
    "name": "serverlimits",
    "description": "Afficher les limites et capacités du serveur",
    "usage": "+serverlimits",
    "category": "administration"
  },
  {
    "name": "servername",
    "description": "Changer le nom du serveur",
    "usage": "+servername <nouveau nom>",
    "category": "administration"
  },
  {
    "name": "serverroles",
    "description": "Résumer les rôles du serveur",
    "usage": "+serverroles",
    "category": "administration"
  },
  {
    "name": "serveurs",
    "description": "Lister les serveurs du bot",
    "usage": "+serveurs [page]",
    "category": "administration"
  },
  {
    "name": "setavatar",
    "description": "Changer l’avatar du bot",
    "usage": "+setavatar <url>",
    "category": "administration"
  },
  {
    "name": "sethelp",
    "description": "Définir un texte d’introduction pour l’aide",
    "usage": "+sethelp <texte> | +sethelp reset",
    "category": "administration"
  },
  {
    "name": "seticon",
    "description": "Changer l’icône du serveur",
    "usage": "+seticon <lien de l’image>",
    "category": "administration"
  },
  {
    "name": "setlogs",
    "description": "Configurer le salon de journal",
    "usage": "+setlogs <#salon|off|view|test>",
    "category": "administration"
  },
  {
    "name": "setperm",
    "description": "Autoriser un rôle ou un membre à utiliser une commande",
    "usage": "+setperm <commande> <@role|@membre> [retirer]",
    "category": "administration"
  },
  {
    "name": "stafflist",
    "description": "Lister les membres du staff selon leurs permissions",
    "usage": "+stafflist",
    "category": "administration"
  },
  {
    "name": "stealemoji",
    "description": "Ajouter un emoji depuis un emoji Discord ou un lien",
    "usage": "+stealemoji <emoji ou lien> [nom]",
    "category": "administration"
  },
  {
    "name": "stickerdelete",
    "description": "Supprimer un sticker du serveur",
    "usage": "+stickerdelete <nom|id>",
    "category": "administration"
  },
  {
    "name": "stickerinfo",
    "description": "Afficher les informations d’un sticker du serveur",
    "usage": "+stickerinfo <nom|id>",
    "category": "administration"
  },
  {
    "name": "stickerlist",
    "description": "Lister les stickers du serveur",
    "usage": "+stickerlist",
    "category": "administration"
  },
  {
    "name": "stickerrename",
    "description": "Renommer un sticker du serveur",
    "usage": "+stickerrename <nom|id> <nouveau nom>",
    "category": "administration"
  },
  {
    "name": "systemchannel",
    "description": "Définir le salon des messages système du serveur",
    "usage": "+systemchannel <#salon|off>",
    "category": "administration"
  },
  {
    "name": "systemchanneloff",
    "description": "Désactiver les messages système du serveur",
    "usage": "+systemchanneloff",
    "category": "administration"
  },
  {
    "name": "templatecreate",
    "description": "Enregistrer la configuration actuelle comme modèle",
    "usage": "+templatecreate <nom>",
    "category": "administration"
  },
  {
    "name": "templatedelete",
    "description": "Supprimer un modèle de configuration",
    "usage": "+templatedelete <nom>",
    "category": "administration"
  },
  {
    "name": "templatelist",
    "description": "Lister les modèles de configuration du serveur",
    "usage": "+templatelist",
    "category": "administration"
  },
  {
    "name": "unbl",
    "description": "Retirer un membre de la liste noire",
    "usage": "+unbl <membre|id|liste>",
    "category": "administration"
  },
  {
    "name": "unowner",
    "description": "Retirer les droits spéciaux d’un membre (propriétaire)",
    "usage": "+unowner <membre>",
    "category": "administration"
  },
  {
    "name": "uptime",
    "description": "Afficher l’état et la durée de fonctionnement du bot",
    "usage": "+uptime",
    "category": "administration"
  },
  {
    "name": "vanity",
    "description": "Suivre et protéger la vanity du serveur",
    "usage": "+vanity [status|code <code>|lock on|off|check]",
    "category": "administration"
  },
  {
    "name": "verificationlevel",
    "description": "Changer le niveau de vérification du serveur",
    "usage": "+verificationlevel <aucune|faible|moyenne|haute|très haute>",
    "category": "administration"
  },
  {
    "name": "voicelog",
    "description": "Salon du journal vocal",
    "usage": "+voicelog <#salon|ici|off>",
    "category": "administration"
  },
  {
    "name": "webhookcreate",
    "description": "Créer un webhook dans un salon",
    "usage": "+webhookcreate <#salon> <nom>",
    "category": "administration"
  },
  {
    "name": "webhookdelete",
    "description": "Supprimer un webhook par son identifiant",
    "usage": "+webhookdelete <identifiant> confirmer",
    "category": "administration"
  },
  {
    "name": "webhookinfo",
    "description": "Afficher les informations d’un webhook",
    "usage": "+webhookinfo <identifiant>",
    "category": "administration"
  },
  {
    "name": "webhooklist",
    "description": "Lister tous les webhooks du serveur",
    "usage": "+webhooklist",
    "category": "administration"
  },
  {
    "name": "webhooksend",
    "description": "Envoyer un message via un webhook",
    "usage": "+webhooksend <identifiant> <message>",
    "category": "administration"
  },
  {
    "name": "autodelete",
    "description": "Supprimer automatiquement les messages de commande après un délai",
    "usage": "+autodelete <on|off|status> [secondes]",
    "category": "automation"
  },
  {
    "name": "automationcheck",
    "description": "Diagnostiquer les automatisations du serveur",
    "usage": "+automationcheck",
    "category": "automation"
  },
  {
    "name": "automationlist",
    "description": "Lister les automatisations et leur état",
    "usage": "+automationlist",
    "category": "automation"
  },
  {
    "name": "automationstats",
    "description": "Afficher les statistiques des automatisations",
    "usage": "+automationstats",
    "category": "automation"
  },
  {
    "name": "autonick",
    "description": "Définir un pseudo automatique pour les nouveaux membres",
    "usage": "+autonick <modèle|off|status>",
    "category": "automation"
  },
  {
    "name": "autopin",
    "description": "Épingler automatiquement les messages d’un salon",
    "usage": "+autopin <#salon|off|status>",
    "category": "automation"
  },
  {
    "name": "autopublish",
    "description": "Publier automatiquement les messages des salons d’annonces",
    "usage": "+autopublish <on|off|status>",
    "category": "automation"
  },
  {
    "name": "autopublishchannels",
    "description": "Choisir les salons d’annonces publiés automatiquement",
    "usage": "+autopublishchannels <#salon|retirer #salon|off|liste|status>",
    "category": "automation"
  },
  {
    "name": "autoresponder",
    "description": "Configurer les réponses automatiques",
    "usage": "+autoresponder <add <déclencheur> | <réponse>|edit <id> | <réponse>|remove <id>|list|test <texte>>",
    "category": "automation"
  },
  {
    "name": "autorole",
    "description": "Attribution automatique des rôles",
    "usage": "+autorole <on|off|add <@role...>|remove <@role...>|list|clear>",
    "category": "automation"
  },
  {
    "name": "autoslow",
    "description": "Activer le mode lent automatiquement en cas de flood",
    "usage": "+autoslow <on|off|status> [messages] [secondes] [mode_lent]",
    "category": "automation"
  },
  {
    "name": "autothread",
    "description": "Créer automatiquement un fil pour chaque message d’un salon",
    "usage": "+autothread <on|off|add <#salon>|remove <#salon>|list|clear|status>",
    "category": "automation"
  },
  {
    "name": "autothreadarchive",
    "description": "Archiver automatiquement les fils inactifs",
    "usage": "+autothreadarchive <on|off|status> [jours]",
    "category": "automation"
  },
  {
    "name": "birthdaychannel",
    "description": "Définir le salon des annonces d’anniversaire",
    "usage": "+birthdaychannel <#salon|off>",
    "category": "automation"
  },
  {
    "name": "birthdaylist",
    "description": "Lister les anniversaires à venir",
    "usage": "+birthdaylist",
    "category": "automation"
  },
  {
    "name": "birthdayremove",
    "description": "Supprimer un anniversaire enregistré",
    "usage": "+birthdayremove [membre]",
    "category": "automation"
  },
  {
    "name": "birthdayrole",
    "description": "Donner un rôle le jour de l’anniversaire d’un membre",
    "usage": "+birthdayrole <rôle|off|status>",
    "category": "automation"
  },
  {
    "name": "birthdayset",
    "description": "Enregistrer ton anniversaire (ou celui d’un membre)",
    "usage": "+birthdayset <JJ/MM> [membre]",
    "category": "automation"
  },
  {
    "name": "birthdaytoggle",
    "description": "Activer ou désactiver les annonces d’anniversaire",
    "usage": "+birthdaytoggle <on|off|status>",
    "category": "automation"
  },
  {
    "name": "birthdayupcoming",
    "description": "Lister les anniversaires à venir",
    "usage": "+birthdayupcoming [jours]",
    "category": "automation"
  },
  {
    "name": "boostmsg",
    "description": "Annoncer automatiquement les boosts du serveur",
    "usage": "+boostmsg <on|off|channel <#salon|off>|message <texte>|reset|status>",
    "category": "automation"
  },
  {
    "name": "boostrole",
    "description": "Donner un rôle aux membres qui boostent le serveur",
    "usage": "+boostrole <rôle|off|status>",
    "category": "automation"
  },
  {
    "name": "botrole",
    "description": "Attribuer automatiquement un rôle aux bots qui rejoignent le serveur",
    "usage": "+botrole <rôle|off|status>",
    "category": "automation"
  },
  {
    "name": "countdownchannel",
    "description": "Créer un compte à rebours affiché dans le nom d’un salon",
    "usage": "+countdownchannel <#salon> <durée> [libellé]",
    "category": "automation"
  },
  {
    "name": "countdownlist",
    "description": "Lister les comptes à rebours actifs",
    "usage": "+countdownlist",
    "category": "automation"
  },
  {
    "name": "countdownremove",
    "description": "Supprimer un compte à rebours",
    "usage": "+countdownremove <numéro>",
    "category": "automation"
  },
  {
    "name": "customadd",
    "description": "Créer une commande personnalisée en texte",
    "usage": "+customadd <nom> | <réponse>",
    "category": "automation"
  },
  {
    "name": "customcooldown",
    "description": "Définir un délai entre deux utilisations des commandes personnalisées",
    "usage": "+customcooldown <secondes|status>",
    "category": "automation"
  },
  {
    "name": "customedit",
    "description": "Modifier la réponse d’une commande personnalisée",
    "usage": "+customedit <nom> | <nouvelle réponse>",
    "category": "automation"
  },
  {
    "name": "customlist",
    "description": "Lister les commandes personnalisées du serveur",
    "usage": "+customlist",
    "category": "automation"
  },
  {
    "name": "customremove",
    "description": "Supprimer une commande personnalisée",
    "usage": "+customremove <nom>",
    "category": "automation"
  },
  {
    "name": "customshow",
    "description": "Afficher la réponse complète d’une commande personnalisée",
    "usage": "+customshow <nom>",
    "category": "automation"
  },
  {
    "name": "goodbye",
    "description": "Configurer les messages de départ",
    "usage": "+goodbye <on|off|channel <#salon>|message <texte>|reset|test|preview>",
    "category": "automation"
  },
  {
    "name": "inviteroleadd",
    "description": "Donner un rôle aux membres invités avec un lien précis",
    "usage": "+inviteroleadd <code ou lien> <rôle>",
    "category": "automation"
  },
  {
    "name": "inviterolelist",
    "description": "Lister les rôles attribués selon l’invitation utilisée",
    "usage": "+inviterolelist",
    "category": "automation"
  },
  {
    "name": "inviteroleremove",
    "description": "Retirer un rôle d’invitation",
    "usage": "+inviteroleremove <code ou lien>",
    "category": "automation"
  },
  {
    "name": "joindm",
    "description": "Envoyer un message privé automatique aux nouveaux membres",
    "usage": "+joindm <on|off|message <texte>|reset|status>",
    "category": "automation"
  },
  {
    "name": "membercount",
    "description": "Afficher le nombre de membres dans le nom d’un salon vocal",
    "usage": "+membercount <on|off|channel <#vocal>|status>",
    "category": "automation"
  },
  {
    "name": "reactadd",
    "description": "Ajouter une réaction automatique aux nouveaux messages",
    "usage": "+reactadd <emoji> [#salon]",
    "category": "automation"
  },
  {
    "name": "reactclear",
    "description": "Supprimer toutes les réactions automatiques",
    "usage": "+reactclear",
    "category": "automation"
  },
  {
    "name": "reactionrole",
    "description": "Créer des rôles par bouton",
    "usage": "+reactionrole <create <#salon> <@role...> [titre]|add <panneau> <@role>|remove <panneau> <@role>|list|delete <panneau>>",
    "category": "automation"
  },
  {
    "name": "reactkeyword",
    "description": "Ajouter une réaction automatique quand un mot-clé apparaît",
    "usage": "+reactkeyword <mot-clé> <émoji> [#salon]",
    "category": "automation"
  },
  {
    "name": "reactkeywordlist",
    "description": "Lister les réactions automatiques par mot-clé",
    "usage": "+reactkeywordlist",
    "category": "automation"
  },
  {
    "name": "reactkeywordremove",
    "description": "Supprimer une réaction automatique par mot-clé",
    "usage": "+reactkeywordremove <numéro>",
    "category": "automation"
  },
  {
    "name": "reactlist",
    "description": "Lister les réactions automatiques du serveur",
    "usage": "+reactlist",
    "category": "automation"
  },
  {
    "name": "reactremove",
    "description": "Retirer une réaction automatique",
    "usage": "+reactremove <id|emoji>",
    "category": "automation"
  },
  {
    "name": "recurringadd",
    "description": "Programmer un message récurrent dans un salon",
    "usage": "+recurringadd <#salon> <intervalle> <message>",
    "category": "automation"
  },
  {
    "name": "recurringlist",
    "description": "Lister les messages récurrents du serveur",
    "usage": "+recurringlist",
    "category": "automation"
  },
  {
    "name": "recurringremove",
    "description": "Supprimer un message récurrent",
    "usage": "+recurringremove <numéro>",
    "category": "automation"
  },
  {
    "name": "regexadd",
    "description": "Ajouter une réponse automatique par expression régulière",
    "usage": "+regexadd <motif regex> <réponse>",
    "category": "automation"
  },
  {
    "name": "regexlist",
    "description": "Lister les réponses automatiques par regex",
    "usage": "+regexlist",
    "category": "automation"
  },
  {
    "name": "regexremove",
    "description": "Supprimer une réponse automatique par regex",
    "usage": "+regexremove <numéro>",
    "category": "automation"
  },
  {
    "name": "reminder",
    "description": "Programmer un rappel dans un salon",
    "usage": "+reminder <durée> <texte> | +reminder list | +reminder remove <id>",
    "category": "automation"
  },
  {
    "name": "respondercooldown",
    "description": "Définir le délai minimum entre deux réponses automatiques",
    "usage": "+respondercooldown <secondes|status>",
    "category": "automation"
  },
  {
    "name": "respondermode",
    "description": "Choisir comment les réponses automatiques détectent leur déclencheur",
    "usage": "+respondermode <contains|exact|starts|word|status>",
    "category": "automation"
  },
  {
    "name": "schedule",
    "description": "Programmer des messages",
    "usage": "+schedule <add <#salon> <durée|daily HH:MM> <message>|list|info <id>|run <id>|remove <id>>",
    "category": "automation"
  },
  {
    "name": "scheduleedit",
    "description": "Modifier le message d’une publication programmée",
    "usage": "+scheduleedit <numéro> <nouveau message>",
    "category": "automation"
  },
  {
    "name": "scheduletoggle",
    "description": "Mettre en pause ou reprendre une publication programmée",
    "usage": "+scheduletoggle <numéro>",
    "category": "automation"
  },
  {
    "name": "statscounteradd",
    "description": "Ajouter un salon compteur de statistiques",
    "usage": "+statscounteradd <#salon> <type>",
    "category": "automation"
  },
  {
    "name": "statscounterlist",
    "description": "Lister les compteurs de statistiques",
    "usage": "+statscounterlist",
    "category": "automation"
  },
  {
    "name": "statscounterremove",
    "description": "Supprimer un salon compteur de statistiques",
    "usage": "+statscounterremove <numéro>",
    "category": "automation"
  },
  {
    "name": "statusrole",
    "description": "Configurer les rôles selon le statut",
    "usage": "+statusrole <add <@role> <texte>|remove <id>|list|sync|check|test|clear|on|off>",
    "category": "automation"
  },
  {
    "name": "sticky",
    "description": "Maintenir un message épinglé automatiquement en bas d’un salon",
    "usage": "+sticky <set <texte>|remove|list|status>",
    "category": "automation"
  },
  {
    "name": "stickyroles",
    "description": "Restaurer les rôles d’un membre qui revient sur le serveur",
    "usage": "+stickyroles <on|off|status>",
    "category": "automation"
  },
  {
    "name": "stickyrolesclean",
    "description": "Vider la mémoire des rôles persistants",
    "usage": "+stickyrolesclean confirmer",
    "category": "automation"
  },
  {
    "name": "stickyrolesexempt",
    "description": "Gérer les rôles exclus de la restauration automatique",
    "usage": "+stickyrolesexempt <ajouter|retirer|liste> [rôle]",
    "category": "automation"
  },
  {
    "name": "suggestion",
    "description": "Configurer et publier des suggestions",
    "usage": "+suggestion <setup <#salon>|decisions <#salon>|list|stats|approve <id>|deny <id>|<texte>>",
    "category": "automation"
  },
  {
    "name": "tempaccess",
    "description": "Accorder une permission temporaire dans un salon",
    "usage": "+tempaccess <#salon> <membre|rôle> <permission> <durée>",
    "category": "automation"
  },
  {
    "name": "tempaccesscancel",
    "description": "Annuler un accès temporaire avant son expiration",
    "usage": "+tempaccesscancel <numéro>",
    "category": "automation"
  },
  {
    "name": "tempaccesslist",
    "description": "Lister les accès temporaires actifs",
    "usage": "+tempaccesslist",
    "category": "automation"
  },
  {
    "name": "temprole",
    "description": "Donner un rôle à un membre pour une durée limitée",
    "usage": "+temprole <membre> <rôle> <durée>",
    "category": "automation"
  },
  {
    "name": "temprolecancel",
    "description": "Annuler les rôles temporaires d’un membre",
    "usage": "+temprolecancel <membre> [rôle]",
    "category": "automation"
  },
  {
    "name": "temproles",
    "description": "Lister les rôles temporaires actifs",
    "usage": "+temproles [membre]",
    "category": "automation"
  },
  {
    "name": "variables",
    "description": "Afficher les variables disponibles dans les messages automatiques",
    "usage": "+variables",
    "category": "automation"
  },
  {
    "name": "voicemaster",
    "description": "Activer les salons vocaux temporaires",
    "usage": "+voicemaster <on|off|status>",
    "category": "automation"
  },
  {
    "name": "voicemastercategory",
    "description": "Définir la catégorie des salons vocaux temporaires",
    "usage": "+voicemastercategory <#catégorie|off|status>",
    "category": "automation"
  },
  {
    "name": "voicemasterhub",
    "description": "Définir le salon vocal qui crée les salons temporaires",
    "usage": "+voicemasterhub <#salon>",
    "category": "automation"
  },
  {
    "name": "voicemasterlimit",
    "description": "Définir la limite de membres des salons vocaux temporaires",
    "usage": "+voicemasterlimit <nombre|0>",
    "category": "automation"
  },
  {
    "name": "voicemastername",
    "description": "Définir le modèle de nom des salons vocaux temporaires",
    "usage": "+voicemastername <modèle|off>",
    "category": "automation"
  },
  {
    "name": "welcome",
    "description": "Configurer les messages de bienvenue",
    "usage": "+welcome <on|off|channel <#salon>|message <texte>|reset|test|preview>",
    "category": "automation"
  },
  {
    "name": "chatgpt",
    "description": "Poser une question à l’IA",
    "usage": "+chatgpt <question> | +chatgpt analyse | +chatgpt serveur | +chatgpt ping on/off | +chatgpt prompt <texte> | +chatgpt oublie",
    "category": "general"
  },
  {
    "name": "help",
    "description": "Afficher les commandes du bot",
    "usage": "+help [catégorie|commande|all]",
    "category": "general"
  },
  {
    "name": "ping",
    "description": "Afficher la latence et l’état du bot",
    "usage": "+ping",
    "category": "general"
  },
  {
    "name": "loop",
    "description": "Boucler la piste ou toute la file",
    "usage": "+loop <off|song|queue>",
    "category": "music"
  },
  {
    "name": "lyrics",
    "description": "Chercher les paroles d’une chanson",
    "usage": "+lyrics <titre>",
    "category": "music"
  },
  {
    "name": "np",
    "description": "Afficher la musique en cours",
    "usage": "+np",
    "category": "music"
  },
  {
    "name": "pause",
    "description": "Mettre la musique en pause",
    "usage": "+pause",
    "category": "music"
  },
  {
    "name": "play",
    "description": "Jouer une musique dans le salon vocal",
    "usage": "+play <recherche|lien>",
    "category": "music"
  },
  {
    "name": "playlist",
    "description": "Sauvegarder et relancer des listes de musiques",
    "usage": "+playlist | +playlist save <nom> | +playlist play <nom> | +playlist delete <nom>",
    "category": "music"
  },
  {
    "name": "queue",
    "description": "Afficher la file de lecture",
    "usage": "+queue",
    "category": "music"
  },
  {
    "name": "reprise",
    "description": "Relancer la musique après un arrêt",
    "usage": "+reprise",
    "category": "music"
  },
  {
    "name": "resume",
    "description": "Reprendre la musique après une pause",
    "usage": "+resume",
    "category": "music"
  },
  {
    "name": "shuffle",
    "description": "Mélanger la file de lecture",
    "usage": "+shuffle",
    "category": "music"
  },
  {
    "name": "skip",
    "description": "Passer à la piste suivante",
    "usage": "+skip",
    "category": "music"
  },
  {
    "name": "stop",
    "description": "Arrêter la musique et quitter le vocal",
    "usage": "+stop",
    "category": "music"
  },
  {
    "name": "volume",
    "description": "Régler le volume de 0 à 200",
    "usage": "+volume <0-200>",
    "category": "music"
  }
];
window.SITE_STATS = {
  "commands": 500,
  "modules": 7
};
