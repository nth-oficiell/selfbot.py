'use strict';

// Petites phrases d'humour noir, affichées en tout petit dans chaque panneau.
// Ton sec, jamais insultant, jamais dirigé contre un membre.
const LINES = [
  'La vie est une maladie mortelle. Ici, on ajoute juste des logs.',
  'Personne n’a jamais survécu à un serveur Discord. Statistiquement.',
  'Chaque message supprimé est un petit deuil administratif.',
  'Le néant ne lit pas les tickets, mais il garde une trace.',
  'Ton rôle te survivra. Contrairement à toi.',
  'On garde les logs. La mémoire, c’est plus cher.',
  'Ce serveur est éternel. Toi, on vérifiera.',
  'Un ban, c’est juste un départ avec de la documentation.',
  'Le mode lent ralentit tout, sauf la fin.',
  'Les permissions protègent de tout, sauf de l’inévitable.',
  'Chaque ticket fermé est une petite fin du monde.',
  'Le staff répond vite, pour oublier le reste.',
  'Les rappels arrivent toujours. Comme la facture finale.',
  'Les statistiques sont immortelles. Les membres, moins.',
  'Chaque départ rapproche le serveur du silence.',
  'Un jour ce salon sera archivé. Comme nous tous.',
  'Le serveur a des sauvegardes. Toi, non.',
  'Les sanctions sont temporaires. Le souvenir, moins.',
  'Chaque minute ici est une minute de moins ailleurs.',
  'Personne ne lit les logs. Sauf l’avenir.',
  'L’humour noir est le seul qui tienne la distance.',
  'Ici, même les robots ont des regrets.',
  'On a tout prévu, sauf l’inévitable. Et encore.',
  'Ton pseudo changera. Ton destin, moins.',
  'Le silence est la seule réponse vraiment honnête.',
  'Les étoiles brillent. Le reste s’éteint.',
  'Un serveur propre est un serveur où tout le monde est parti.',
  'La modération, c’est choisir qui souffre en silence.',
  'Ton activité ici ne compte pas dans ta durée de vie.',
  'Bienvenue. Le compte à rebours a déjà commencé.',
  'Les fichiers joints partent avec toi. Un jour.',
  'Ce panneau est plus solide que tes projets.',
  'Les impôts aussi attendent une réponse.',
  'Le support est humain. Enfin, presque.',
  'Chaque avertissement est un souvenir qu’on garde pour toi.',
  'Le vide a aussi un salon vocal. Il est complet.',
  'Discord a survécu à pire. Toi, probablement.',
  'Une note sur cinq pour l’éternité.',
  'Le temps perdu ici ne revient pas. Les logs, si.',
  'Ton compte sera supprimé un jour. Pas par nous.',
  'On n’a pas prévu de sauvegarde de ton âme.',
  'La file d’attente du support ressemble à la vie : longue.',
  'Tout finit par être supprimé. Sauf ce message.',
  'Le serveur mourra un jour. Tes logs seront là.',
  'Aucun ticket ne survit à sa clôture. Aucun.',
];

let last = -1;

function quip() {
  if (LINES.length === 1) return LINES[0];

  let index = Math.floor(Math.random() * LINES.length);
  if (index === last) index = (index + 1) % LINES.length;
  last = index;

  return LINES[index];
}

module.exports = { quip, LINES };
