# 0044 — Les modèles deviennent des routines, leurs exercices sur les cartes

**Statut** : Acceptée. Complète [0027](0027-modeles-de-seance.md) (nom affiché et adresse de la page) ;
applique [0043](0043-renommer-une-route.md).

## Contexte

L'application appelait « modèles » les séances types qu'on démarre (0027). Dans une application
d'entraînement, « routine » est le terme attendu. Sur la page de la liste, chaque carte n'affichait
que le nom et un résumé chiffré : pour savoir ce que contient une routine, il fallait l'ouvrir
(« Modifier ») (#157).

## Décision

- **« Routine » dans tout ce qui est visible** : menu, titres, `<title>`, en-tête de séance,
  feuille « Enregistrer comme routine », messages, noms accessibles. Accords au féminin
  (« Routine enregistrée », « supprimée »).
- **Seuls les textes et l'adresse changent.** Le code garde `template` (`TemplatesScreen`,
  `NAV_ITEMS.templates`…), le champ stocké reste `template: true` : ni le stockage local, ni la synchro,
  ni les sauvegardes ne changent. Correspondance : routine (interface) = modèle (0027 et ADR
  antérieurs) = `template` (code). Les commentaires qui parlent du concept gardent « modèle ».
- **Adresse `/routines`**, précachée par le service worker à la place de `/modeles`, qui y redirige de
  façon temporaire (307) selon 0043.
- **Les exercices sur la carte** : sous le résumé, une liste du nom de chaque exercice et de son nombre
  de séries (un exercice unilatéral compte double, 0016), sans les pauses. Jusqu'à 5 exercices, tous
  sont affichés ; au-delà, les 4 premiers puis un bouton « + N autres » qui déplie la liste complète,
  et « Réduire » pour la replier. Jamais « + 1 autre », qui prendrait autant de place que l'exercice.
- **Le bouton** : une seule liste, cible de `aria-controls` ; `aria-expanded` porte l'état ; le nom
  accessible commence par le texte visible et nomme la routine (« + 2 autres exercices de Pull »,
  WCAG 2.5.3). Le focus reste sur le bouton. L'état est propre à chaque carte et n'est pas mémorisé.

## Conséquences

- Une carte grandit avec ses exercices : au plus 5 lignes de liste repliée, plus si un nom passe à la
  ligne. Une longue liste de routines demande plus de défilement.
- Le détail des séries (répétitions, charges) reste dans l'écran de la routine (« Modifier »).
- Hors ligne, un favori vers `/modeles` n'est pas redirigé (0043).
- Les ADR antérieurs qui parlent de « modèles » ne sont pas réécrits.
