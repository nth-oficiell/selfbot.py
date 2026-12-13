'use strict';

const db = require('./database');

// Petites phrases d'humour noir, affichées en tout petit dans chaque panneau.
// Ton sec et moqueur, jamais dirigé contre un groupe de personnes.
const LINES = [
  'Tu lis encore. C’est courageux pour quelqu’un qui n’a rien à faire.',
  'Ton ticket a été fermé. Ta solitude, non.',
  'Bravo, tu as cliqué. Ta journée est un succès.',
  'Ce message ne changera rien. Comme les précédents.',
  'Le staff a lu ton message. Il a survécu.',
  'Ton rôle ne te donne aucun talent. Juste des permissions.',
  'La modération t’écoute. En diagonale.',
  'Personne ne t’a demandé de revenir. Mais bon.',
  'Un jour tes messages seront supprimés. Personne ne verra la différence.',
  'Le néant ne répond pas. Comme le support, parfois.',
  'Ton activité ici restera confidentielle. Personne ne s’y intéresse.',
  'Le serveur va bien. Toi, on ne sait pas.',
  'Personne ne relira ce panneau. Toi non plus, sans doute.',
  'Le temps que tu passes ici est pris sur quelque chose d’important. Ou pas.',
  'Les logs gardent tout. Toi, tu oublieras.',
  'Un ban n’est qu’un au revoir plus rapide.',
  'Ton avertissement est là pour toujours. Lui au moins.',
  'La file d’attente avance. Toi, moins.',
  'C’est écrit en petit pour que tu ne puisses pas le nier.',
  'Bienvenue. Le compte à rebours ne s’affiche pas, mais il tourne.',
  'Ta note a été enregistrée. Ton avis, lui, non.',
  'Le serveur s’en remettra. C’est le principe.',
  'On ne peut pas bannir la tristesse. On a essayé.',
  'Ton pseudo a changé. Le problème, non.',
  'Chaque tick de ce serveur te rapproche de la fin. Bonne journée.',
  'Le vide a aussi un salon. Personne n’y écrit.',
  'Tu peux partir. Personne ne remarquera tout de suite.',
  'Tu tiens à tes rôles. Eux, pas.',
  'Le staff est bénévole. Ses regrets aussi.',
  'Un jour ce serveur sera supprimé. Ce message partira avec.',
  'Tes données sont en sécurité. Ton âme, on verra.',
  'Les statistiques sont immortelles. Les membres, moins.',
  'Personne n’a demandé ton avis. Tu l’as donné quand même.',
  'Le mode lent protège le serveur. Pas toi.',
  'Ton message a été lu. C’est déjà beaucoup.',
  'On a survécu à pire. On te remercie quand même.',
  'La vie n’a pas de mode lent.',
  'Le support a des horaires. La mort, pas.',
  'Tu as lu tout ça ? Bravo. Ça ne t’a rien apporté.',
  'Bonne chance. Tu en auras besoin, statistiquement.',
  'Ton absence nous manquera. Surtout le silence.',
  'Ce panneau est le point culminant de ta journée. Désolé.',
  'Tout finit par un ban ou une démission. Parfois les deux.',
  'Ton message est enregistré quelque part. Pour rien.',
  'Le serveur a des sauvegardes. Toi, non.',
  'Les étoiles brillent. Le reste s’éteint.',
  'Chaque connexion est un petit pas vers la sortie.',
  'Le vide ne fait pas de ticket. Il attend.',
  'Ton sérieux ici impressionne. Personne ne le verra.',
  'Le bot travaille. Toi, tu regardes.',
  'La mort est gratuite. Le premium, non.',
];

let last = -1;

function enabled() {
  return db.getSettings().humor !== false;
}

function quip() {
  if (LINES.length === 1) return LINES[0];

  let index = Math.floor(Math.random() * LINES.length);
  if (index === last) index = (index + 1) % LINES.length;
  last = index;

  return LINES[index];
}

module.exports = { quip, enabled, LINES };
