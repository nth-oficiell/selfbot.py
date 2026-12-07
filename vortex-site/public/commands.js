/* Genere depuis src/core/constants.js et src/commands/*.js — ne pas editer a la main. */
window.MODULES = [
  {
    "id": "moderation",
    "label": "Modération",
    "description": "Sanctions, salons et historique"
  },
  {
    "id": "security",
    "label": "Sécurité",
    "description": "Anti-raid, anti-spam, automatisations"
  },
  {
    "id": "tickets",
    "label": "Tickets",
    "description": "Support et transcriptions"
  },
  {
    "id": "administration",
    "label": "Administration",
    "description": "Configuration et outils serveur"
  },
  {
    "id": "automation",
    "label": "Automatisation",
    "description": "Messages, rôles et réponses automatiques"
  },
  {
    "id": "utilities",
    "label": "Utilitaires",
    "description": "Aide et informations"
  }
];
window.COMMANDS = [
  {
    "name": "ban",
    "description": "Bannir un membre du serveur",
    "usage": "+ban <membre|id> [--supprimer 0-7] [--silencieux] [raison]",
    "category": "moderation",
    "aliases": []
  },
  {
    "name": "case",
    "description": "Consulter et gérer une sanction",
    "usage": "+case [numéro] | view|delete|reason|search|user ...",
    "category": "moderation",
    "aliases": []
  },
  {
    "name": "clear",
    "description": "Supprimer des messages du salon",
    "usage": "+clear [nombre] [membre|bots|humains|liens|fichiers|embeds] [--simuler]",
    "category": "moderation",
    "aliases": []
  },
  {
    "name": "history",
    "description": "Consulter l’historique des sanctions",
    "usage": "+history [membre] [--type <type>] [--periode <durée>] [page]",
    "category": "moderation",
    "aliases": []
  },
  {
    "name": "kick",
    "description": "Expulser un membre du serveur",
    "usage": "+kick <membre> [--silencieux] [raison]",
    "category": "moderation",
    "aliases": []
  },
  {
    "name": "lock",
    "description": "Verrouiller un salon",
    "usage": "+lock [#salon|all] [raison]",
    "category": "moderation",
    "aliases": []
  },
  {
    "name": "purge",
    "description": "Nettoyer un salon avec un filtre",
    "usage": "+purge <nombre> [membre|humains|bots|liens|fichiers|embeds] [--simuler] [confirmer]",
    "category": "moderation",
    "aliases": []
  },
  {
    "name": "slowmode",
    "description": "Configurer le mode lent du salon",
    "usage": "+slowmode <durée|secondes|off> [#salon]",
    "category": "moderation",
    "aliases": []
  },
  {
    "name": "timeout",
    "description": "Exclure temporairement un membre",
    "usage": "+timeout <membre> <durée> [raison] | +timeout list",
    "category": "moderation",
    "aliases": []
  },
  {
    "name": "unban",
    "description": "Débannir un utilisateur",
    "usage": "+unban [id|tag] [raison]",
    "category": "moderation",
    "aliases": []
  },
  {
    "name": "unlock",
    "description": "Déverrouiller un salon",
    "usage": "+unlock [#salon|all] [raison]",
    "category": "moderation",
    "aliases": []
  },
  {
    "name": "untimeout",
    "description": "Retirer l’exclusion temporaire d’un membre",
    "usage": "+untimeout <membre> [raison]",
    "category": "moderation",
    "aliases": []
  },
  {
    "name": "warn",
    "description": "Avertir un membre",
    "usage": "+warn <membre> [raison] | +warn list|remove|clear ...",
    "category": "moderation",
    "aliases": []
  },
  {
    "name": "warnings",
    "description": "Consulter les avertissements d’un membre",
    "usage": "+warnings <membre> [page]",
    "category": "moderation",
    "aliases": []
  },
  {
    "name": "antiinvite",
    "description": "Bloquer les invitations Discord",
    "usage": "+antiinvite <on|off|action <delete|timeout>|whitelist add|remove|list <code>|test <lien>|status>",
    "category": "security",
    "aliases": []
  },
  {
    "name": "antilink",
    "description": "Filtrage des liens",
    "usage": "+antilink <on|off|action <delete|timeout>|whitelist add|remove|list <domaine>|test <lien>|status>",
    "category": "security",
    "aliases": []
  },
  {
    "name": "antiraid",
    "description": "Protection contre les raids",
    "usage": "+antiraid <on|off|config <seuil> <secondes>|reset|status>",
    "category": "security",
    "aliases": []
  },
  {
    "name": "antispam",
    "description": "Protection contre le spam",
    "usage": "+antispam <on|off|config <messages> <secondes> <timeout>|reset|status>",
    "category": "security",
    "aliases": []
  },
  {
    "name": "automod",
    "description": "Modération automatique native Discord",
    "usage": "+automod <on|off|status|list|sync>",
    "category": "security",
    "aliases": []
  },
  {
    "name": "raidmode",
    "description": "Activer le mode anti-raid",
    "usage": "+raidmode <on|off|kick on|off|status>",
    "category": "security",
    "aliases": []
  },
  {
    "name": "security",
    "description": "Afficher l’état des protections",
    "usage": "+security [status|audit]",
    "category": "security",
    "aliases": []
  },
  {
    "name": "securitytest",
    "description": "Tester les protections du serveur",
    "usage": "+securitytest",
    "category": "security",
    "aliases": []
  },
  {
    "name": "add",
    "description": "Ajouter un ou plusieurs membres au ticket",
    "usage": "+add <membre> [membre...]",
    "category": "tickets",
    "aliases": []
  },
  {
    "name": "claim",
    "description": "Prendre en charge, libérer ou consulter un ticket",
    "usage": "+claim [release|info]",
    "category": "tickets",
    "aliases": []
  },
  {
    "name": "close",
    "description": "Fermer le ticket courant",
    "usage": "+close [raison]",
    "category": "tickets",
    "aliases": []
  },
  {
    "name": "remove",
    "description": "Retirer un ou plusieurs membres du ticket",
    "usage": "+remove <membre> [membre...]",
    "category": "tickets",
    "aliases": []
  },
  {
    "name": "ticket",
    "description": "Ouvrir un ticket de support et suivre les tickets ouverts",
    "usage": "+ticket [open|list|stats|info|rename <nom>]",
    "category": "tickets",
    "aliases": []
  },
  {
    "name": "ticketpanel",
    "description": "Créer ou mettre à jour le panneau de tickets",
    "usage": "+ticketpanel [#salon] [update] [titre | description]",
    "category": "tickets",
    "aliases": []
  },
  {
    "name": "transcript",
    "description": "Exporter la conversation du ticket",
    "usage": "+transcript",
    "category": "tickets",
    "aliases": []
  },
  {
    "name": "backup",
    "description": "Sauvegarder et restaurer la configuration du serveur",
    "usage": "+backup [create|list|restore <id> confirmer|delete <id> confirmer|export <id>]",
    "category": "administration",
    "aliases": []
  },
  {
    "name": "config",
    "description": "Consulter et modifier la configuration du serveur",
    "usage": "+config [get <clé>|set <clé> <valeur>|reset <clé>|export|import confirmer]",
    "category": "administration",
    "aliases": []
  },
  {
    "name": "embed",
    "description": "Publier un message mis en forme dans un salon",
    "usage": "+embed <#salon|ici|preview> Titre | Description | [#couleur] | [pied de page]",
    "category": "administration",
    "aliases": []
  },
  {
    "name": "giveaway",
    "description": "Organiser et gérer des concours",
    "usage": "+giveaway <start <durée> <gagnants> <prix> [--salon #salon]|end <id>|reroll <id>|list|delete <id> confirmer|stats>",
    "category": "administration",
    "aliases": []
  },
  {
    "name": "setlogs",
    "description": "Configurer le salon de journal",
    "usage": "+setlogs <#salon|off|view|test>",
    "category": "administration",
    "aliases": []
  },
  {
    "name": "setup",
    "description": "Configuration initiale du serveur",
    "usage": "+setup | +setup verify",
    "category": "administration",
    "aliases": []
  },
  {
    "name": "vanity",
    "description": "Suivre et protéger la vanity du serveur",
    "usage": "+vanity [status|code <code>|lock on|off|check]",
    "category": "administration",
    "aliases": []
  },
  {
    "name": "autoresponder",
    "description": "Configurer les réponses automatiques",
    "usage": "+autoresponder <add <déclencheur> | <réponse>|edit <id> | <réponse>|remove <id>|list|test <texte>>",
    "category": "automation",
    "aliases": []
  },
  {
    "name": "autorole",
    "description": "Attribution automatique des rôles",
    "usage": "+autorole <on|off|add <@role...>|remove <@role...>|list|clear>",
    "category": "automation",
    "aliases": []
  },
  {
    "name": "goodbye",
    "description": "Configurer les messages de départ",
    "usage": "+goodbye <on|off|channel <#salon>|message <texte>|reset|test|preview>",
    "category": "automation",
    "aliases": []
  },
  {
    "name": "reactionrole",
    "description": "Créer des rôles par bouton",
    "usage": "+reactionrole <create <#salon> <@role...> [titre]|add <panneau> <@role>|remove <panneau> <@role>|list|delete <panneau>>",
    "category": "automation",
    "aliases": []
  },
  {
    "name": "schedule",
    "description": "Programmer des messages",
    "usage": "+schedule <add <#salon> <durée|daily HH:MM> <message>|list|info <id>|run <id>|remove <id>>",
    "category": "automation",
    "aliases": []
  },
  {
    "name": "statusrole",
    "description": "Configurer les rôles selon le statut",
    "usage": "+statusrole <add <@role> <texte>|remove <id>|list|clear|on|off>",
    "category": "automation",
    "aliases": []
  },
  {
    "name": "suggestion",
    "description": "Configurer et publier des suggestions",
    "usage": "+suggestion <setup <#salon>|decisions <#salon>|list|stats|approve <id>|deny <id>|<texte>>",
    "category": "automation",
    "aliases": []
  },
  {
    "name": "welcome",
    "description": "Configurer les messages de bienvenue",
    "usage": "+welcome <on|off|channel <#salon>|message <texte>|reset|test|preview>",
    "category": "automation",
    "aliases": []
  },
  {
    "name": "help",
    "description": "Afficher les commandes du bot",
    "usage": "+help [catégorie|commande|all]",
    "category": "utilities",
    "aliases": []
  },
  {
    "name": "ping",
    "description": "Afficher la latence et l’état du bot",
    "usage": "+ping",
    "category": "utilities",
    "aliases": []
  }
];
