/* Fichier genere par vortex-site/generate-commands.js — ne pas editer a la main. */
window.MODULES = [
  {
    "id": "moderation",
    "label": "Modération",
    "blurb": "Sanctions, historique paginé, verrous de salon et purge ciblée.",
    "icon": "<path d=\"M3 21h10\"/><path d=\"M8.5 17.5L15 11\"/><path d=\"M13 4.5l6.5 6.5\"/><path d=\"M15.5 3l5.5 5.5-2.5 2.5L13 5.5z\"/>"
  },
  {
    "id": "security",
    "label": "Sécurité",
    "blurb": "Anti-raid, anti-spam, anti-invite, honeypot et contrôles vérifiables.",
    "icon": "<path d=\"M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z\"/><path d=\"M8.5 12l2.5 2.5 4.5-4.5\"/>"
  },
  {
    "id": "tickets",
    "label": "Tickets",
    "blurb": "Panneau, claim, transcription HTML et statistiques de support.",
    "icon": "<path d=\"M4 9V7h16v2a3 3 0 000 6v2H4v-2a3 3 0 000-6z\"/><path d=\"M12 7.5v1.5M12 11v2M12 15v1.5\"/>"
  },
  {
    "id": "administration",
    "label": "Administration",
    "blurb": "Setup guidé, configuration clé par clé, sauvegardes et giveaways.",
    "icon": "<path d=\"M4 7h16M4 12h16M4 17h16\"/><circle cx=\"9\" cy=\"7\" r=\"2\"/><circle cx=\"15\" cy=\"12\" r=\"2\"/><circle cx=\"7\" cy=\"17\" r=\"2\"/>"
  },
  {
    "id": "automation",
    "label": "Automatisation",
    "blurb": "Bienvenue, rôles par boutons, réponses automatiques et planifications.",
    "icon": "<path d=\"M13 2L4 13h6l-1 9 9-11h-6z\"/>"
  },
  {
    "id": "utilities",
    "label": "Utilitaires",
    "blurb": "Aide filtrable, fiches détaillées et diagnostic de latence.",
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
    "name": "case",
    "description": "Consulter et gérer une sanction",
    "usage": "+case [numéro] | view|delete|reason|search|user ...",
    "category": "moderation"
  },
  {
    "name": "clear",
    "description": "Supprimer des messages du salon",
    "usage": "+clear [nombre] [membre|bots|humains|liens|fichiers|embeds] [--simuler]",
    "category": "moderation"
  },
  {
    "name": "history",
    "description": "Consulter l’historique des sanctions",
    "usage": "+history [membre] [--type <type>] [--periode <durée>] [page]",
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
    "name": "purge",
    "description": "Nettoyer un salon avec un filtre",
    "usage": "+purge <nombre> [membre|humains|bots|liens|fichiers|embeds] [--simuler] [confirmer]",
    "category": "moderation"
  },
  {
    "name": "slowmode",
    "description": "Configurer le mode lent du salon",
    "usage": "+slowmode <durée|secondes|off> [#salon]",
    "category": "moderation"
  },
  {
    "name": "timeout",
    "description": "Exclure temporairement un membre",
    "usage": "+timeout <membre> <durée> [raison] | +timeout list",
    "category": "moderation"
  },
  {
    "name": "unban",
    "description": "Débannir un utilisateur",
    "usage": "+unban [id|tag] [raison]",
    "category": "moderation"
  },
  {
    "name": "unlock",
    "description": "Déverrouiller un salon",
    "usage": "+unlock [#salon|all] [raison]",
    "category": "moderation"
  },
  {
    "name": "untimeout",
    "description": "Retirer l’exclusion temporaire d’un membre",
    "usage": "+untimeout <membre> [raison]",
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
    "name": "honeypot",
    "description": "Piéger les membres qui écrivent dans un salon leurre",
    "usage": "+honeypot <setup [#salon]|on|off|action <timeout|kick|ban> [durée]|status>",
    "category": "security"
  },
  {
    "name": "raidmode",
    "description": "Activer le mode anti-raid",
    "usage": "+raidmode <on|off|kick on|off|status>",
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
    "name": "remove",
    "description": "Retirer un ou plusieurs membres du ticket",
    "usage": "+remove <membre> [membre...]",
    "category": "tickets"
  },
  {
    "name": "ticket",
    "description": "Ouvrir un ticket de support et suivre les tickets ouverts",
    "usage": "+ticket [open|list|stats|info|rename <nom>]",
    "category": "tickets"
  },
  {
    "name": "ticketpanel",
    "description": "Créer ou mettre à jour le panneau de tickets",
    "usage": "+ticketpanel [#salon] [update] [titre | description]",
    "category": "tickets"
  },
  {
    "name": "transcript",
    "description": "Exporter la conversation du ticket",
    "usage": "+transcript",
    "category": "tickets"
  },
  {
    "name": "backup",
    "description": "Sauvegarder et restaurer la configuration du serveur",
    "usage": "+backup [create|list|restore <id> confirmer|delete <id> confirmer|export <id>]",
    "category": "administration"
  },
  {
    "name": "config",
    "description": "Consulter et modifier la configuration du serveur",
    "usage": "+config [get <clé>|set <clé> <valeur>|reset <clé>|export|import confirmer]",
    "category": "administration"
  },
  {
    "name": "embed",
    "description": "Publier un message mis en forme dans un salon",
    "usage": "+embed <#salon|ici|preview> Titre | Description | [#couleur] | [pied de page]",
    "category": "administration"
  },
  {
    "name": "giveaway",
    "description": "Organiser et gérer des concours",
    "usage": "+giveaway <start <durée> <gagnants> <prix> [--salon #salon]|end <id>|reroll <id>|list|delete <id> confirmer|stats>",
    "category": "administration"
  },
  {
    "name": "setlogs",
    "description": "Configurer le salon de journal",
    "usage": "+setlogs <#salon|off|view|test>",
    "category": "administration"
  },
  {
    "name": "setup",
    "description": "Configuration initiale du serveur",
    "usage": "+setup | +setup verify",
    "category": "administration"
  },
  {
    "name": "vanity",
    "description": "Suivre et protéger la vanity du serveur",
    "usage": "+vanity [status|code <code>|lock on|off|check]",
    "category": "administration"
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
    "name": "goodbye",
    "description": "Configurer les messages de départ",
    "usage": "+goodbye <on|off|channel <#salon>|message <texte>|reset|test|preview>",
    "category": "automation"
  },
  {
    "name": "reactionrole",
    "description": "Créer des rôles par bouton",
    "usage": "+reactionrole <create <#salon> <@role...> [titre]|add <panneau> <@role>|remove <panneau> <@role>|list|delete <panneau>>",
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
    "usage": "+statusrole <add <@role> <texte>|remove <id>|list|sync|clear|on|off>",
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
    "name": "help",
    "description": "Afficher les commandes du bot",
    "usage": "+help [catégorie|commande|all]",
    "category": "utilities"
  },
  {
    "name": "ping",
    "description": "Afficher la latence et l’état du bot",
    "usage": "+ping",
    "category": "utilities"
  }
];
window.SITE_STATS = {
  "commands": 47,
  "modules": 6
};
