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
    "blurb": "Configuration clé par clé, salons, rôles, sauvegardes et giveaways.",
    "icon": "<path d=\"M4 7h16M4 12h16M4 17h16\"/><circle cx=\"9\" cy=\"7\" r=\"2\"/><circle cx=\"15\" cy=\"12\" r=\"2\"/><circle cx=\"7\" cy=\"17\" r=\"2\"/>"
  },
  {
    "id": "automation",
    "label": "Automatisation",
    "blurb": "Bienvenue, commandes personnalisées, réactions auto, sticky, fils auto et planifications.",
    "icon": "<path d=\"M13 2L4 13h6l-1 9 9-11h-6z\"/>"
  },
  {
    "id": "utilities",
    "label": "Utilitaires",
    "blurb": "Aide filtrable, fiches détaillées, jeux, conversions et outils réseau.",
    "icon": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M9.5 9.5a2.5 2.5 0 113.5 2.3c-.7.4-1 .9-1 1.7\"/><circle cx=\"12\" cy=\"17\" r=\"0.7\" fill=\"currentColor\" stroke=\"none\"/>"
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
    "name": "caseclose",
    "description": "Clôturer un cas de modération",
    "usage": "+caseclose <numéro>",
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
    "name": "memberroles",
    "description": "Lister les rôles d’un membre",
    "usage": "+memberroles <membre>",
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
    "name": "purgebots",
    "description": "Supprimer les messages récents des bots dans le salon",
    "usage": "+purgebots",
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
    "name": "purgeuser",
    "description": "Supprimer les messages récents d’un membre",
    "usage": "+purgeuser <membre> [nombre]",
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
    "name": "rolehoist",
    "description": "Afficher ou masquer un rôle séparément dans la liste des membres",
    "usage": "+rolehoist <rôle> <on|off>",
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
    "name": "threadlock",
    "description": "Verrouiller le fil courant",
    "usage": "+threadlock",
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
    "name": "unmute",
    "description": "Retirer l’exclusion temporaire d’un membre",
    "usage": "+unmute <membre> [raison]",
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
    "name": "antiemoji",
    "description": "Limiter les rafales d’émojis dans un message",
    "usage": "+antiemoji <on|off|max <nombre>|action <delete|timeout>|status>",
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
    "name": "antispam",
    "description": "Protection contre le spam",
    "usage": "+antispam <on|off|config <messages> <secondes> <timeout>|reset|status>",
    "category": "security"
  },
  {
    "name": "automod",
    "description": "Modération automatique native Discord",
    "usage": "+automod <on|off|status|list|sync>",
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
    "name": "filter",
    "description": "Filtres automatiques de mots interdits",
    "usage": "+filter <add <mots>|remove <mots>|list|clear|on|off|action <delete|timeout|kick|ban>|timeout <secondes>|exempt <role|channel> <cible>|test <texte>|status>",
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
    "name": "guardstatus",
    "description": "Afficher l’état des protections supplémentaires",
    "usage": "+guardstatus",
    "category": "security"
  },
  {
    "name": "honeypot",
    "description": "Piéger les membres qui écrivent dans un salon leurre",
    "usage": "+honeypot <setup [#salon]|on|off|action <timeout|kick|ban> [durée]|status>",
    "category": "security"
  },
  {
    "name": "minage",
    "description": "Bloquer ou signaler les comptes trop récents à l’arrivée",
    "usage": "+minage <on|off|days <jours>|action <alert|kick>|status>",
    "category": "security"
  },
  {
    "name": "panel",
    "description": "Ouvrir le panneau anti-raid, comme +antiraid",
    "usage": "+panel",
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
    "name": "security",
    "description": "Afficher l’état des protections",
    "usage": "+security [status|audit]",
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
    "name": "trustadd",
    "description": "Exempter un rôle des protections supplémentaires",
    "usage": "+trustadd <rôle>",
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
    "name": "ticketblacklist",
    "description": "Bloquer ou débloquer un membre des tickets",
    "usage": "+ticketblacklist <membre|remove <membre>|list>",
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
    "name": "ticketdelnote",
    "description": "Supprimer une note interne du ticket courant",
    "usage": "+ticketdelnote <numéro>",
    "category": "tickets"
  },
  {
    "name": "ticketeditnote",
    "description": "Modifier une note interne du ticket courant",
    "usage": "+ticketeditnote <numéro> <nouveau texte>",
    "category": "tickets"
  },
  {
    "name": "tickethistory",
    "description": "Afficher l’historique des tickets fermés",
    "usage": "+tickethistory",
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
    "name": "ticketpanel",
    "description": "Créer ou mettre à jour le panneau de tickets",
    "usage": "+ticketpanel [#salon] [update] [titre | description]",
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
    "name": "ticketqueue",
    "description": "Afficher les tickets ouverts triés par priorité",
    "usage": "+ticketqueue",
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
    "name": "tickettransfer",
    "description": "Transférer le ticket à un membre du staff",
    "usage": "+tickettransfer <membre>",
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
    "name": "categorycreate",
    "description": "Créer une catégorie de salons",
    "usage": "+categorycreate <nom>",
    "category": "administration"
  },
  {
    "name": "change",
    "description": "Changer le préfixe, comme +prefix",
    "usage": "+change",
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
    "name": "channelsync",
    "description": "Synchroniser les permissions d’un salon avec sa catégorie",
    "usage": "+channelsync [#salon]",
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
    "name": "invitecreate",
    "description": "Créer une invitation dans le salon courant",
    "usage": "+invitecreate [durée] [utilisations max]",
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
    "name": "rolecolor",
    "description": "Changer la couleur d’un rôle",
    "usage": "+rolecolor <rôle> <#RRGGBB>",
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
    "name": "rolelog",
    "description": "Salon du journal des rôles",
    "usage": "+rolelog <#salon|ici|off>",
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
    "name": "roleposition",
    "description": "Changer la position d’un rôle dans la hiérarchie",
    "usage": "+roleposition <rôle> <position>",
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
    "name": "servername",
    "description": "Changer le nom du serveur",
    "usage": "+servername <nouveau nom>",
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
    "name": "autopublish",
    "description": "Publier automatiquement les messages des salons d’annonces",
    "usage": "+autopublish <on|off|status>",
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
    "name": "autothread",
    "description": "Créer automatiquement un fil pour chaque message d’un salon",
    "usage": "+autothread <on|off|add <#salon>|remove <#salon>|list|clear|status>",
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
    "name": "boostmsg",
    "description": "Annoncer automatiquement les boosts du serveur",
    "usage": "+boostmsg <on|off|channel <#salon|off>|message <texte>|reset|status>",
    "category": "automation"
  },
  {
    "name": "botrole",
    "description": "Attribuer automatiquement un rôle aux bots qui rejoignent le serveur",
    "usage": "+botrole <rôle|off|status>",
    "category": "automation"
  },
  {
    "name": "customadd",
    "description": "Créer une commande personnalisée en texte",
    "usage": "+customadd <nom> | <réponse>",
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
    "name": "schedule",
    "description": "Programmer des messages",
    "usage": "+schedule <add <#salon> <durée|daily HH:MM> <message>|list|info <id>|run <id>|remove <id>>",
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
    "name": "suggestion",
    "description": "Configurer et publier des suggestions",
    "usage": "+suggestion <setup <#salon>|decisions <#salon>|list|stats|approve <id>|deny <id>|<texte>>",
    "category": "automation"
  },
  {
    "name": "welcome",
    "description": "Configurer les messages de bienvenue",
    "usage": "+welcome <on|off|channel <#salon>|message <texte>|reset|test|preview>",
    "category": "automation"
  },
  {
    "name": "8ball",
    "description": "Poser une question à la boule magique",
    "usage": "+8ball <question>",
    "category": "utilities"
  },
  {
    "name": "advice",
    "description": "Recevoir un conseil aléatoire",
    "usage": "+advice",
    "category": "utilities"
  },
  {
    "name": "affirmation",
    "description": "Recevoir une affirmation positive",
    "usage": "+affirmation",
    "category": "utilities"
  },
  {
    "name": "age",
    "description": "Calculer un âge depuis une date de naissance",
    "usage": "+age <JJ/MM/AAAA>",
    "category": "utilities"
  },
  {
    "name": "airquality",
    "description": "Afficher la qualité de l’air d’une ville",
    "usage": "+airquality <ville>",
    "category": "utilities"
  },
  {
    "name": "alladmin",
    "description": "Lister les membres qui ont la permission Administrateur",
    "usage": "+alladmin [page]",
    "category": "utilities"
  },
  {
    "name": "allbots",
    "description": "Lister les bots présents sur le serveur",
    "usage": "+allbots [page]",
    "category": "utilities"
  },
  {
    "name": "allchannel",
    "description": "Lister tous les salons du serveur",
    "usage": "+allchannel [page]",
    "category": "utilities"
  },
  {
    "name": "anagram",
    "description": "Vérifier si deux mots sont des anagrammes",
    "usage": "+anagram <mot 1> <mot 2>",
    "category": "utilities"
  },
  {
    "name": "asciiart",
    "description": "Afficher une petite œuvre en art ASCII",
    "usage": "+asciiart",
    "category": "utilities"
  },
  {
    "name": "avatar",
    "description": "Afficher l’avatar d’un membre",
    "usage": "+avatar [membre]",
    "category": "utilities"
  },
  {
    "name": "banner",
    "description": "Afficher la bannière d’un membre",
    "usage": "+banner [membre]",
    "category": "utilities"
  },
  {
    "name": "base64",
    "description": "Encoder un texte en base64",
    "usage": "+base64 <texte>",
    "category": "utilities"
  },
  {
    "name": "baseconvert",
    "description": "Convertir un nombre entre bases (2 à 36)",
    "usage": "+baseconvert <nombre> <base source> <base cible>",
    "category": "utilities"
  },
  {
    "name": "bigtext",
    "description": "Écrire un texte en grosses lettres",
    "usage": "+bigtext <texte>",
    "category": "utilities"
  },
  {
    "name": "binary",
    "description": "Convertir un texte en binaire",
    "usage": "+binary <texte>",
    "category": "utilities"
  },
  {
    "name": "blackjack",
    "description": "Jouer une main de blackjack contre le croupier",
    "usage": "+blackjack",
    "category": "utilities"
  },
  {
    "name": "blush",
    "description": "Rougir un peu",
    "usage": "+blush",
    "category": "utilities"
  },
  {
    "name": "bonk",
    "description": "Donner un coup sur la tête d’un membre",
    "usage": "+bonk [membre]",
    "category": "utilities"
  },
  {
    "name": "boosters",
    "description": "Lister les membres qui boostent le serveur",
    "usage": "+boosters",
    "category": "utilities"
  },
  {
    "name": "botinfo",
    "description": "Afficher l’état et la version du bot",
    "usage": "+botinfo",
    "category": "utilities"
  },
  {
    "name": "bringall",
    "description": "Déplacer les membres en vocal vers ton salon",
    "usage": "+bringall",
    "category": "utilities"
  },
  {
    "name": "bubble",
    "description": "Écrire un texte en lettres bulles",
    "usage": "+bubble <texte>",
    "category": "utilities"
  },
  {
    "name": "caesar",
    "description": "Décaler un texte avec le chiffre de César",
    "usage": "+caesar <décalage> <texte>",
    "category": "utilities"
  },
  {
    "name": "calc",
    "description": "Calculer une expression mathématique",
    "usage": "+calc <expression>",
    "category": "utilities"
  },
  {
    "name": "card",
    "description": "Tirer une carte à jouer au hasard",
    "usage": "+card",
    "category": "utilities"
  },
  {
    "name": "caseconvert",
    "description": "Changer la casse et le style d’un texte",
    "usage": "+caseconvert <upper|lower|title|snake|kebab|camel|pascal> <texte>",
    "category": "utilities"
  },
  {
    "name": "cat",
    "description": "Afficher une photo de chat",
    "usage": "+cat",
    "category": "utilities"
  },
  {
    "name": "catfact",
    "description": "Afficher une anecdote sur les chats",
    "usage": "+catfact",
    "category": "utilities"
  },
  {
    "name": "challenge",
    "description": "Recevoir un défi léger à réaliser",
    "usage": "+challenge",
    "category": "utilities"
  },
  {
    "name": "channel",
    "description": "Afficher les informations d’un salon",
    "usage": "+channel [#salon]",
    "category": "utilities"
  },
  {
    "name": "chatgpt",
    "description": "Poser une question à l’IA",
    "usage": "+chatgpt <question> | +chatgpt analyse | +chatgpt serveur | +chatgpt ping on/off | +chatgpt prompt <texte> | +chatgpt oublie",
    "category": "utilities"
  },
  {
    "name": "chucknorris",
    "description": "Afficher une blague Chuck Norris",
    "usage": "+chucknorris",
    "category": "utilities"
  },
  {
    "name": "cidr",
    "description": "Calculer les informations d’un réseau IPv4 CIDR",
    "usage": "+cidr <adresse/prefixe>",
    "category": "utilities"
  },
  {
    "name": "citation",
    "description": "Afficher une citation inspirante",
    "usage": "+citation",
    "category": "utilities"
  },
  {
    "name": "clap",
    "description": "Ajouter des applaudissements entre les mots",
    "usage": "+clap <texte>",
    "category": "utilities"
  },
  {
    "name": "coinflip",
    "description": "Lancer une pièce : pile ou face",
    "usage": "+coinflip",
    "category": "utilities"
  },
  {
    "name": "compliment",
    "description": "Offrir un compliment à un membre",
    "usage": "+compliment [membre]",
    "category": "utilities"
  },
  {
    "name": "conseil",
    "description": "Recevoir un conseil aléatoire",
    "usage": "+conseil",
    "category": "utilities"
  },
  {
    "name": "conversation",
    "description": "Lancer une conversation avec une question",
    "usage": "+conversation",
    "category": "utilities"
  },
  {
    "name": "couleur",
    "description": "Aperçu d’une couleur hexadécimale",
    "usage": "+couleur [#RRGGBB]",
    "category": "utilities"
  },
  {
    "name": "countdown",
    "description": "Créer un compte à rebours depuis une durée",
    "usage": "+countdown <durée>",
    "category": "utilities"
  },
  {
    "name": "cry",
    "description": "Pleurer un peu, seul ou à plusieurs",
    "usage": "+cry [membre]",
    "category": "utilities"
  },
  {
    "name": "crypto",
    "description": "Afficher le prix d’une cryptomonnaie",
    "usage": "+crypto <btc|eth|sol|doge|xrp|bnb|ada|dot|ltc>",
    "category": "utilities"
  },
  {
    "name": "dadjoke",
    "description": "Afficher une blague de papa",
    "usage": "+dadjoke",
    "category": "utilities"
  },
  {
    "name": "dance",
    "description": "Danser avec un membre",
    "usage": "+dance [membre]",
    "category": "utilities"
  },
  {
    "name": "dare",
    "description": "Donner un défi à réaliser",
    "usage": "+dare",
    "category": "utilities"
  },
  {
    "name": "dateinfo",
    "description": "Afficher le jour, la semaine et le timestamp d’une date",
    "usage": "+dateinfo <JJ/MM/AAAA>",
    "category": "utilities"
  },
  {
    "name": "debate",
    "description": "Lancer un débat sur un sujet aléatoire",
    "usage": "+debate",
    "category": "utilities"
  },
  {
    "name": "defautrole",
    "description": "Voir le rôle automatique configuré à l’arrivée",
    "usage": "+defautrole",
    "category": "utilities"
  },
  {
    "name": "dns",
    "description": "Consulter les enregistrements DNS d’un domaine",
    "usage": "+dns <domaine> [A|AAAA|MX|TXT|CNAME|NS]",
    "category": "utilities"
  },
  {
    "name": "dog",
    "description": "Afficher une photo de chien",
    "usage": "+dog",
    "category": "utilities"
  },
  {
    "name": "duck",
    "description": "Afficher une photo de canard aléatoire",
    "usage": "+duck",
    "category": "utilities"
  },
  {
    "name": "duree",
    "description": "Convertir une durée en secondes et en texte lisible",
    "usage": "+duree <durée>",
    "category": "utilities"
  },
  {
    "name": "emoji",
    "description": "Ajouter un emoji au serveur ou lister les emojis",
    "usage": "+emoji add <emoji|url> [nom] | +emoji list",
    "category": "utilities"
  },
  {
    "name": "emojify",
    "description": "Remplacer certains mots par des émojis",
    "usage": "+emojify <texte>",
    "category": "utilities"
  },
  {
    "name": "facepalm",
    "description": "Faire un facepalm",
    "usage": "+facepalm [membre]",
    "category": "utilities"
  },
  {
    "name": "fact",
    "description": "Afficher une anecdote aléatoire",
    "usage": "+fact",
    "category": "utilities"
  },
  {
    "name": "factorielle",
    "description": "Calculer la factorielle d’un nombre",
    "usage": "+factorielle <nombre>",
    "category": "utilities"
  },
  {
    "name": "favicon",
    "description": "Afficher le favicon d’un site web",
    "usage": "+favicon <domaine>",
    "category": "utilities"
  },
  {
    "name": "fib",
    "description": "Calculer un nombre de la suite de Fibonacci",
    "usage": "+fib <n>",
    "category": "utilities"
  },
  {
    "name": "fight",
    "description": "Simuler un duel amical entre deux membres",
    "usage": "+fight <membre> [adversaire]",
    "category": "utilities"
  },
  {
    "name": "fivem",
    "description": "Voir l’état d’un serveur FiveM",
    "usage": "+fivem <code ou lien cfx.re/join/…>",
    "category": "utilities"
  },
  {
    "name": "forecast",
    "description": "Afficher la météo prévue sur trois jours",
    "usage": "+forecast <ville>",
    "category": "utilities"
  },
  {
    "name": "fox",
    "description": "Afficher une photo de renard aléatoire",
    "usage": "+fox",
    "category": "utilities"
  },
  {
    "name": "fullwidth",
    "description": "Écrire un texte en largeur complète",
    "usage": "+fullwidth <texte>",
    "category": "utilities"
  },
  {
    "name": "ghostping",
    "description": "Mentionner un membre puis supprimer le message",
    "usage": "+ghostping <membre>",
    "category": "utilities"
  },
  {
    "name": "github",
    "description": "Afficher les informations d’un dépôt GitHub",
    "usage": "+github <owner/repo>",
    "category": "utilities"
  },
  {
    "name": "githubsearch",
    "description": "Rechercher les dépôts GitHub les plus étoilés",
    "usage": "+githubsearch <recherche>",
    "category": "utilities"
  },
  {
    "name": "githubuser",
    "description": "Afficher le profil GitHub d’un utilisateur",
    "usage": "+githubuser <pseudo>",
    "category": "utilities"
  },
  {
    "name": "guess",
    "description": "Proposer un nombre dans la partie de devinette en cours",
    "usage": "+guess <nombre>",
    "category": "utilities"
  },
  {
    "name": "guessnumber",
    "description": "Lancer un jeu de devinette de nombre dans le salon",
    "usage": "+guessnumber [maximum]",
    "category": "utilities"
  },
  {
    "name": "hash",
    "description": "Calculer l’empreinte SHA-256 (ou SHA-512, SHA-1, MD5)",
    "usage": "+hash [sha256|sha512|sha1|md5] <texte>",
    "category": "utilities"
  },
  {
    "name": "help",
    "description": "Afficher les commandes du bot",
    "usage": "+help [catégorie|commande|all]",
    "category": "utilities"
  },
  {
    "name": "heure",
    "description": "Afficher l’heure dans un fuseau horaire",
    "usage": "+heure [ville ou fuseau]",
    "category": "utilities"
  },
  {
    "name": "hexdecode",
    "description": "Décoder un texte hexadécimal",
    "usage": "+hexdecode <hexadécimal>",
    "category": "utilities"
  },
  {
    "name": "hexencode",
    "description": "Convertir un texte en hexadécimal",
    "usage": "+hexencode <texte>",
    "category": "utilities"
  },
  {
    "name": "highfive",
    "description": "Taper dans la main d’un membre",
    "usage": "+highfive [membre]",
    "category": "utilities"
  },
  {
    "name": "horoscope",
    "description": "Afficher l’horoscope du jour pour un signe",
    "usage": "+horoscope <signe>",
    "category": "utilities"
  },
  {
    "name": "http",
    "description": "Expliquer un code de statut HTTP",
    "usage": "+http <code>",
    "category": "utilities"
  },
  {
    "name": "hug",
    "description": "Faire un câlin à un membre",
    "usage": "+hug <membre>",
    "category": "utilities"
  },
  {
    "name": "humour",
    "description": "Active ou coupe les petites phrases d’humour noir",
    "usage": "+humour <on|off>",
    "category": "utilities"
  },
  {
    "name": "imc",
    "description": "Calculer l’indice de masse corporelle",
    "usage": "+imc <poids en kg> <taille en cm>",
    "category": "utilities"
  },
  {
    "name": "inrole",
    "description": "Lister les membres qui ont un rôle",
    "usage": "+inrole <rôle>",
    "category": "utilities"
  },
  {
    "name": "inviteinfo",
    "description": "Afficher les informations d’une invitation",
    "usage": "+inviteinfo <code|lien>",
    "category": "utilities"
  },
  {
    "name": "ipinfo",
    "description": "Afficher les informations d’une adresse IP",
    "usage": "+ipinfo <adresse IP>",
    "category": "utilities"
  },
  {
    "name": "iq",
    "description": "Calculer un QI totalement fantaisiste",
    "usage": "+iq [membre]",
    "category": "utilities"
  },
  {
    "name": "isitup",
    "description": "Vérifier si un site répond",
    "usage": "+isitup <site>",
    "category": "utilities"
  },
  {
    "name": "joke",
    "description": "Raconter une blague",
    "usage": "+joke",
    "category": "utilities"
  },
  {
    "name": "json",
    "description": "Valider et formater un texte JSON",
    "usage": "+json <texte JSON>",
    "category": "utilities"
  },
  {
    "name": "kaomoji",
    "description": "Afficher un kaomoji aléatoire",
    "usage": "+kaomoji",
    "category": "utilities"
  },
  {
    "name": "kiss",
    "description": "Envoyer un bisou à un membre",
    "usage": "+kiss <membre>",
    "category": "utilities"
  },
  {
    "name": "leet",
    "description": "Transformer un texte en leet speak",
    "usage": "+leet <texte>",
    "category": "utilities"
  },
  {
    "name": "loop",
    "description": "Boucler la piste ou toute la file",
    "usage": "+loop <off|song|queue>",
    "category": "utilities"
  },
  {
    "name": "lorem",
    "description": "Générer du faux texte lorem ipsum",
    "usage": "+lorem [nombre de phrases]",
    "category": "utilities"
  },
  {
    "name": "luck",
    "description": "Tirer sa chance du jour",
    "usage": "+luck",
    "category": "utilities"
  },
  {
    "name": "lyrics",
    "description": "Chercher les paroles d’une chanson",
    "usage": "+lyrics <titre>",
    "category": "utilities"
  },
  {
    "name": "massadd",
    "description": "Ajouter un rôle à tous les membres humains",
    "usage": "+massadd <@role> [confirmer]",
    "category": "utilities"
  },
  {
    "name": "massremove",
    "description": "Retirer un rôle à tous les membres qui l’ont",
    "usage": "+massremove <@role> [confirmer]",
    "category": "utilities"
  },
  {
    "name": "member",
    "description": "Afficher la fiche d’un membre du serveur",
    "usage": "+member [membre]",
    "category": "utilities"
  },
  {
    "name": "meme",
    "description": "Afficher un meme aléatoire",
    "usage": "+meme",
    "category": "utilities"
  },
  {
    "name": "meteo",
    "description": "Afficher la météo d’une ville",
    "usage": "+meteo <ville>",
    "category": "utilities"
  },
  {
    "name": "minecraft",
    "description": "Afficher l’état d’un serveur Minecraft",
    "usage": "+minecraft <adresse du serveur>",
    "category": "utilities"
  },
  {
    "name": "mock",
    "description": "Écrire un texte en alternant majuscules et minuscules",
    "usage": "+mock <texte>",
    "category": "utilities"
  },
  {
    "name": "morse",
    "description": "Convertir un texte en code Morse",
    "usage": "+morse <texte>",
    "category": "utilities"
  },
  {
    "name": "motivate",
    "description": "Recevoir une phrase de motivation",
    "usage": "+motivate",
    "category": "utilities"
  },
  {
    "name": "mots",
    "description": "Compter les mots et caractères d’un texte",
    "usage": "+mots <texte>",
    "category": "utilities"
  },
  {
    "name": "moyenne",
    "description": "Calculer la moyenne d’une liste de nombres",
    "usage": "+moyenne <nombres séparés par des espaces>",
    "category": "utilities"
  },
  {
    "name": "mybot",
    "description": "Afficher les informations du bot et son invitation",
    "usage": "+mybot",
    "category": "utilities"
  },
  {
    "name": "myperm",
    "description": "Afficher les permissions d’un membre",
    "usage": "+myperm [membre]",
    "category": "utilities"
  },
  {
    "name": "neverhaveiever",
    "description": "Lancer une partie de « je n’ai jamais »",
    "usage": "+neverhaveiever",
    "category": "utilities"
  },
  {
    "name": "np",
    "description": "Afficher la musique en cours",
    "usage": "+np",
    "category": "utilities"
  },
  {
    "name": "npm",
    "description": "Afficher les informations d’un paquet npm",
    "usage": "+npm <paquet>",
    "category": "utilities"
  },
  {
    "name": "npmsearch",
    "description": "Rechercher des paquets npm",
    "usage": "+npmsearch <recherche>",
    "category": "utilities"
  },
  {
    "name": "order",
    "description": "Mettre des éléments dans un ordre aléatoire",
    "usage": "+order <élément 1 | élément 2 | ...>",
    "category": "utilities"
  },
  {
    "name": "osu",
    "description": "Statistiques osu! d’un joueur",
    "usage": "+osu <pseudo>",
    "category": "utilities"
  },
  {
    "name": "owo",
    "description": "Transformer un texte en langage owo",
    "usage": "+owo <texte>",
    "category": "utilities"
  },
  {
    "name": "palette",
    "description": "Générer une palette de couleurs harmonieuses",
    "usage": "+palette <#RRGGBB>",
    "category": "utilities"
  },
  {
    "name": "palindrome",
    "description": "Vérifier si un texte est un palindrome",
    "usage": "+palindrome <texte>",
    "category": "utilities"
  },
  {
    "name": "panda",
    "description": "Afficher une photo de panda aléatoire",
    "usage": "+panda",
    "category": "utilities"
  },
  {
    "name": "paranoia",
    "description": "Poser une question « qui est le plus susceptible de… »",
    "usage": "+paranoia",
    "category": "utilities"
  },
  {
    "name": "passphrase",
    "description": "Générer une phrase de passe avec des mots",
    "usage": "+passphrase [nombre de mots]",
    "category": "utilities"
  },
  {
    "name": "passstrength",
    "description": "Estimer la solidité d’un mot de passe",
    "usage": "+passstrength <mot de passe>",
    "category": "utilities"
  },
  {
    "name": "password",
    "description": "Générer un mot de passe sécurisé",
    "usage": "+password [longueur]",
    "category": "utilities"
  },
  {
    "name": "pat",
    "description": "Tapoter la tête d’un membre",
    "usage": "+pat [membre]",
    "category": "utilities"
  },
  {
    "name": "pause",
    "description": "Mettre la musique en pause",
    "usage": "+pause",
    "category": "utilities"
  },
  {
    "name": "percent",
    "description": "Calculer un pourcentage d’une valeur",
    "usage": "+percent <pourcentage> <valeur>",
    "category": "utilities"
  },
  {
    "name": "pfp",
    "description": "Afficher la photo de profil d’un membre",
    "usage": "+pfp [membre]",
    "category": "utilities"
  },
  {
    "name": "pgcd",
    "description": "Calculer le PGCD de deux nombres",
    "usage": "+pgcd <a> <b>",
    "category": "utilities"
  },
  {
    "name": "pick",
    "description": "Choisir une option au hasard",
    "usage": "+pick <option 1 | option 2 | ...>",
    "category": "utilities"
  },
  {
    "name": "pickupline",
    "description": "Afficher une phrase de drague",
    "usage": "+pickupline",
    "category": "utilities"
  },
  {
    "name": "ping",
    "description": "Afficher la latence et l’état du bot",
    "usage": "+ping",
    "category": "utilities"
  },
  {
    "name": "pins",
    "description": "Lister les messages épinglés du salon",
    "usage": "+pins",
    "category": "utilities"
  },
  {
    "name": "pirate",
    "description": "Traduire un texte en langage pirate",
    "usage": "+pirate <texte>",
    "category": "utilities"
  },
  {
    "name": "play",
    "description": "Jouer une musique dans le salon vocal",
    "usage": "+play <recherche|lien>",
    "category": "utilities"
  },
  {
    "name": "playlist",
    "description": "Sauvegarder et relancer des listes de musiques",
    "usage": "+playlist | +playlist save <nom> | +playlist play <nom> | +playlist delete <nom>",
    "category": "utilities"
  },
  {
    "name": "prevname",
    "description": "Voir les anciens pseudonymes d’un membre",
    "usage": "+prevname <membre>",
    "category": "utilities"
  },
  {
    "name": "prime",
    "description": "Vérifier si un nombre est premier",
    "usage": "+prime <nombre>",
    "category": "utilities"
  },
  {
    "name": "pseudo",
    "description": "Générer des idées de pseudonymes",
    "usage": "+pseudo",
    "category": "utilities"
  },
  {
    "name": "pypi",
    "description": "Afficher les informations d’un paquet Python",
    "usage": "+pypi <paquet>",
    "category": "utilities"
  },
  {
    "name": "qr",
    "description": "Générer un QR code pour un texte ou un lien",
    "usage": "+qr <texte ou lien>",
    "category": "utilities"
  },
  {
    "name": "queue",
    "description": "Afficher la file de lecture",
    "usage": "+queue",
    "category": "utilities"
  },
  {
    "name": "quote",
    "description": "Citer un message du salon",
    "usage": "+quote [réponse à un message]",
    "category": "utilities"
  },
  {
    "name": "random",
    "description": "Tirer un nombre au hasard entre deux bornes",
    "usage": "+random [min] [max]",
    "category": "utilities"
  },
  {
    "name": "randomuser",
    "description": "Tirer un membre humain au hasard",
    "usage": "+randomuser",
    "category": "utilities"
  },
  {
    "name": "randomword",
    "description": "Afficher un mot français rare et sa définition",
    "usage": "+randomword",
    "category": "utilities"
  },
  {
    "name": "rate",
    "description": "Noter quelque chose sur 10",
    "usage": "+rate <chose>",
    "category": "utilities"
  },
  {
    "name": "ratio",
    "description": "Calculer un ratio et un pourcentage",
    "usage": "+ratio <partie>/<total>",
    "category": "utilities"
  },
  {
    "name": "regex",
    "description": "Tester une expression régulière sur un texte",
    "usage": "+regex <expression> | <texte>",
    "category": "utilities"
  },
  {
    "name": "reminder",
    "description": "Programmer un rappel dans un salon",
    "usage": "+reminder <durée> <texte> | +reminder list | +reminder remove <id>",
    "category": "utilities"
  },
  {
    "name": "reprise",
    "description": "Relancer la musique après un arrêt",
    "usage": "+reprise",
    "category": "utilities"
  },
  {
    "name": "resume",
    "description": "Reprendre la musique après une pause",
    "usage": "+resume",
    "category": "utilities"
  },
  {
    "name": "reverse",
    "description": "Inverser un texte",
    "usage": "+reverse <texte>",
    "category": "utilities"
  },
  {
    "name": "rgb",
    "description": "Convertir une couleur entre hexadécimal et RGB",
    "usage": "+rgb <#hex | r g b>",
    "category": "utilities"
  },
  {
    "name": "riddle",
    "description": "Proposer une devinette avec sa réponse cachée",
    "usage": "+riddle",
    "category": "utilities"
  },
  {
    "name": "roast",
    "description": "Clash amical sur un membre",
    "usage": "+roast [membre]",
    "category": "utilities"
  },
  {
    "name": "roleinfo",
    "description": "Afficher les informations d’un rôle",
    "usage": "+roleinfo <rôle>",
    "category": "utilities"
  },
  {
    "name": "rolemenu",
    "description": "Publier un menu de rôle par réaction",
    "usage": "+rolemenu <@role> [titre]",
    "category": "utilities"
  },
  {
    "name": "roles",
    "description": "Lister les rôles du serveur",
    "usage": "+roles",
    "category": "utilities"
  },
  {
    "name": "roll",
    "description": "Lancer des dés (par exemple 2d20)",
    "usage": "+roll [NdN]",
    "category": "utilities"
  },
  {
    "name": "roman",
    "description": "Convertir un nombre en chiffres romains",
    "usage": "+roman <1-3999>",
    "category": "utilities"
  },
  {
    "name": "rot13",
    "description": "Encoder ou décoder un texte en ROT13",
    "usage": "+rot13 <texte>",
    "category": "utilities"
  },
  {
    "name": "rps",
    "description": "Jouer à pierre-feuille-ciseaux contre le bot",
    "usage": "+rps <pierre|feuille|ciseaux>",
    "category": "utilities"
  },
  {
    "name": "servericon",
    "description": "Afficher l’icône du serveur",
    "usage": "+servericon",
    "category": "utilities"
  },
  {
    "name": "serverinfo",
    "description": "Afficher les informations du serveur",
    "usage": "+serverinfo",
    "category": "utilities"
  },
  {
    "name": "serverinfos",
    "description": "Infos du serveur, comme +serverinfo",
    "usage": "+serverinfos",
    "category": "utilities"
  },
  {
    "name": "shibe",
    "description": "Afficher une photo de Shiba Inu aléatoire",
    "usage": "+shibe",
    "category": "utilities"
  },
  {
    "name": "ship",
    "description": "Calculer la compatibilité entre deux membres",
    "usage": "+ship @membre1 @membre2",
    "category": "utilities"
  },
  {
    "name": "shorturl",
    "description": "Raccourcir un lien",
    "usage": "+shorturl <lien>",
    "category": "utilities"
  },
  {
    "name": "shout",
    "description": "Écrire un texte en criant",
    "usage": "+shout <texte>",
    "category": "utilities"
  },
  {
    "name": "shrug",
    "description": "Hausser les épaules",
    "usage": "+shrug",
    "category": "utilities"
  },
  {
    "name": "shuffle",
    "description": "Mélanger la file de lecture",
    "usage": "+shuffle",
    "category": "utilities"
  },
  {
    "name": "skip",
    "description": "Passer à la piste suivante",
    "usage": "+skip",
    "category": "utilities"
  },
  {
    "name": "slap",
    "description": "Gifler un membre (pour rire)",
    "usage": "+slap [membre]",
    "category": "utilities"
  },
  {
    "name": "slots",
    "description": "Jouer à la machine à sous",
    "usage": "+slots",
    "category": "utilities"
  },
  {
    "name": "slugify",
    "description": "Transformer un texte en slug pour URL",
    "usage": "+slugify <texte>",
    "category": "utilities"
  },
  {
    "name": "smallcaps",
    "description": "Écrire un texte en petites capitales",
    "usage": "+smallcaps <texte>",
    "category": "utilities"
  },
  {
    "name": "smile",
    "description": "Adresser un sourire à un membre",
    "usage": "+smile <membre>",
    "category": "utilities"
  },
  {
    "name": "snipe",
    "description": "Afficher le dernier message supprimé du salon",
    "usage": "+snipe",
    "category": "utilities"
  },
  {
    "name": "snipedit",
    "description": "Afficher le dernier message modifié du salon",
    "usage": "+snipedit",
    "category": "utilities"
  },
  {
    "name": "snowflake",
    "description": "Connaître la date de création d’un identifiant Discord",
    "usage": "+snowflake <identifiant>",
    "category": "utilities"
  },
  {
    "name": "somme",
    "description": "Additionner une liste de nombres",
    "usage": "+somme <nombres séparés par des espaces>",
    "category": "utilities"
  },
  {
    "name": "sondage",
    "description": "Créer un sondage avec des réactions numérotées",
    "usage": "+sondage <question | option 1 | option 2 | ...>",
    "category": "utilities"
  },
  {
    "name": "soutien",
    "description": "Afficher les aides et contacts du bot",
    "usage": "+soutien",
    "category": "utilities"
  },
  {
    "name": "spoiler",
    "description": "Cacher un texte dans un spoiler",
    "usage": "+spoiler <texte>",
    "category": "utilities"
  },
  {
    "name": "staff",
    "description": "Lister les membres du staff du serveur",
    "usage": "+staff",
    "category": "utilities"
  },
  {
    "name": "stats",
    "description": "Afficher l’activité du serveur",
    "usage": "+stats",
    "category": "utilities"
  },
  {
    "name": "stickers",
    "description": "Lister les stickers du serveur",
    "usage": "+stickers",
    "category": "utilities"
  },
  {
    "name": "stop",
    "description": "Arrêter la musique et quitter le vocal",
    "usage": "+stop",
    "category": "utilities"
  },
  {
    "name": "sun",
    "description": "Afficher l’heure du lever et du coucher du soleil",
    "usage": "+sun <ville>",
    "category": "utilities"
  },
  {
    "name": "support",
    "description": "Afficher les commandes d’aide et le dépôt du bot",
    "usage": "+support",
    "category": "utilities"
  },
  {
    "name": "tableflip",
    "description": "Renverser une table",
    "usage": "+tableflip",
    "category": "utilities"
  },
  {
    "name": "tarot",
    "description": "Tirer une carte de tarot avec sa signification",
    "usage": "+tarot",
    "category": "utilities"
  },
  {
    "name": "taux",
    "description": "Convertir un montant entre deux devises",
    "usage": "+taux <montant> <devise source> <devise cible>",
    "category": "utilities"
  },
  {
    "name": "teams",
    "description": "Répartir des membres en équipes aléatoires",
    "usage": "+teams <nombre d’équipes> @membre1 @membre2 ...",
    "category": "utilities"
  },
  {
    "name": "temp",
    "description": "Convertir une température entre °C et °F",
    "usage": "+temp <valeur> [c|f]",
    "category": "utilities"
  },
  {
    "name": "timestamp",
    "description": "Créer un timestamp Discord depuis une date",
    "usage": "+timestamp [AAAA-MM-JJ HH:MM | JJ/MM/AAAA HH:MM]",
    "category": "utilities"
  },
  {
    "name": "topmots",
    "description": "Compter les mots les plus fréquents d’un texte",
    "usage": "+topmots <texte>",
    "category": "utilities"
  },
  {
    "name": "translate",
    "description": "Traduire un texte vers une autre langue",
    "usage": "+translate <langue> <texte>",
    "category": "utilities"
  },
  {
    "name": "tri",
    "description": "Trier des nombres ou des mots",
    "usage": "+tri <éléments séparés par des virgules>",
    "category": "utilities"
  },
  {
    "name": "trivia",
    "description": "Poser une question de culture générale",
    "usage": "+trivia",
    "category": "utilities"
  },
  {
    "name": "truth",
    "description": "Poser une question « action ou vérité »",
    "usage": "+truth",
    "category": "utilities"
  },
  {
    "name": "truthordare",
    "description": "Tirer au sort une action ou une vérité",
    "usage": "+truthordare",
    "category": "utilities"
  },
  {
    "name": "unbase64",
    "description": "Décoder du base64",
    "usage": "+unbase64 <base64>",
    "category": "utilities"
  },
  {
    "name": "unbinary",
    "description": "Décoder du binaire en texte",
    "usage": "+unbinary <bits>",
    "category": "utilities"
  },
  {
    "name": "unicode",
    "description": "Afficher les codes Unicode d’un texte",
    "usage": "+unicode <texte>",
    "category": "utilities"
  },
  {
    "name": "unit",
    "description": "Convertir des unités courantes",
    "usage": "+unit <valeur> <unité source> <unité cible>",
    "category": "utilities"
  },
  {
    "name": "unmorse",
    "description": "Décoder un message en code Morse",
    "usage": "+unmorse <code Morse>",
    "category": "utilities"
  },
  {
    "name": "upsidedown",
    "description": "Écrire un texte à l’envers",
    "usage": "+upsidedown <texte>",
    "category": "utilities"
  },
  {
    "name": "urban",
    "description": "Chercher une définition sur Urban Dictionary",
    "usage": "+urban <terme>",
    "category": "utilities"
  },
  {
    "name": "urldecode",
    "description": "Décoder un texte encodé pour une URL",
    "usage": "+urldecode <texte>",
    "category": "utilities"
  },
  {
    "name": "urlencode",
    "description": "Encoder un texte pour une URL",
    "usage": "+urlencode <texte>",
    "category": "utilities"
  },
  {
    "name": "urlinfo",
    "description": "Vérifier le statut et les en-têtes d’une URL",
    "usage": "+urlinfo <lien>",
    "category": "utilities"
  },
  {
    "name": "userinfo",
    "description": "Afficher les informations d’un compte",
    "usage": "+userinfo [membre]",
    "category": "utilities"
  },
  {
    "name": "uuid",
    "description": "Générer un identifiant UUID v4",
    "usage": "+uuid",
    "category": "utilities"
  },
  {
    "name": "vaporwave",
    "description": "Transformer un texte en style vaporwave",
    "usage": "+vaporwave <texte>",
    "category": "utilities"
  },
  {
    "name": "vocal",
    "description": "Lister les membres connectés en vocal",
    "usage": "+vocal",
    "category": "utilities"
  },
  {
    "name": "volume",
    "description": "Régler le volume de 0 à 200",
    "usage": "+volume <0-200>",
    "category": "utilities"
  },
  {
    "name": "wave",
    "description": "Saluer un membre de la main",
    "usage": "+wave [membre]",
    "category": "utilities"
  },
  {
    "name": "whois",
    "description": "Afficher les informations d’un nom de domaine",
    "usage": "+whois <domaine>",
    "category": "utilities"
  },
  {
    "name": "wikipedia",
    "description": "Chercher un résumé sur Wikipédia en français",
    "usage": "+wikipedia <recherche>",
    "category": "utilities"
  },
  {
    "name": "wink",
    "description": "Faire un clin d’œil à un membre",
    "usage": "+wink [membre]",
    "category": "utilities"
  },
  {
    "name": "wouldyourather",
    "description": "Poser un dilemme impossible",
    "usage": "+wouldyourather",
    "category": "utilities"
  },
  {
    "name": "yesno",
    "description": "Poser une question fermée à l’oracle oui/non",
    "usage": "+yesno <question>",
    "category": "utilities"
  },
  {
    "name": "youtube",
    "description": "Chercher une vidéo sur YouTube",
    "usage": "+youtube <recherche>",
    "category": "utilities"
  },
  {
    "name": "zalgo",
    "description": "Transformer un texte en texte glitché",
    "usage": "+zalgo <texte>",
    "category": "utilities"
  },
  {
    "name": "zipemoji",
    "description": "Télécharger les emojis du serveur en ZIP",
    "usage": "+zipemoji",
    "category": "utilities"
  },
  {
    "name": "zodiaque",
    "description": "Trouver le signe du zodiaque d’une date",
    "usage": "+zodiaque <JJ/MM> ou <JJ/MM/AAAA>",
    "category": "utilities"
  }
];
window.SITE_STATS = {
  "commands": 500,
  "modules": 6
};
