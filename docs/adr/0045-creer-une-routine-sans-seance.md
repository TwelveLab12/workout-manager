# 0045 — Créer une routine sans séance : brouillon jusqu'au premier changement, nom « Routine N »

**Statut** : Acceptée. Complète [0027](0027-modeles-de-seance.md) (création d'un modèle) et
[0044](0044-routines.md).

## Contexte

Une routine ne se créait que depuis une séance (« Enregistrer comme routine », 0027). On veut la
créer directement depuis la page Routines (#137). Ouvrir une routine vide pose deux questions.
Quand l'enregistrer : créée en base dès l'appui, chaque ouverture « pour voir » laisserait une
routine vide dans la liste. Quel nom : sans nom, plusieurs « Routine sans nom » (#173) ne se
distingueraient plus.

## Décision

- **Point d'entrée** : un bouton « Nouvelle routine » en haut de `/routines`, entre le titre et la
  liste. C'est une action (`<button>`), pas un lien : l'identifiant est tiré à l'appui. L'état vide
  le mentionne, à côté de « Enregistrer comme routine ».
- **Brouillon jusqu'au premier changement** : le bouton ouvre `/?seance=<id>&nouvelle=routine`,
  sur la route unique de la séance ([0008](0008-une-route-pour-la-seance.md)). Si aucune séance ne
  porte cet identifiant, l'écran ouvre une routine vide sous cet identifiant (`createEmptyTemplate`,
  datée du jour de sa création), enregistrée à son premier changement, comme la séance du jour.
  Ensuite, la même adresse rouvre la routine (rechargement, retour arrière). Le temps du
  chargement, le titre est « Nouvelle routine ».
- **Nom « Routine N »** : N est le nombre de routines enregistrées (hors supprimées) plus un, monté
  jusqu'au premier nom libre (comparaison sans casse ni espaces autour), car après une suppression
  « nombre + 1 » peut tomber sur un nom existant. C'est un vrai nom, enregistré et renommable. Il
  reste facultatif : effacé, la routine redevient « Routine sans nom ».
- **Même règle pour « Enregistrer comme routine »** : une séance sans libellé propose « Routine N »
  au lieu d'un champ vide. Le nom proposé est sélectionné : le taper le remplace.
- **Titre de page** : « Routine : <nom> », sauf quand le nom commence déjà par « Routine »
  (« Routine 3 », généré) : pas de « Routine : Routine 3 ».

## Conséquences

- Ouvrir puis quitter une routine neuve ne laisse rien dans la liste. Ni le stockage, ni la synchro,
  ni les sauvegardes ne changent : une routine neuve est un modèle comme les autres (0027).
- Le nom dépend des routines présentes sur l'appareil. Un appareil qui n'a pas encore synchronisé
  peut proposer un nom déjà pris ailleurs ; on le renomme. Un numéro libéré par une suppression peut
  resservir : « Routine N » n'est pas une séquence.
- Revenir par l'historique du navigateur sur l'adresse d'une routine neuve supprimée depuis rouvre
  un brouillon vide sous l'ancien identifiant. Le modifier l'enregistre de nouveau, et la suppression
  logique est écrasée (last-write-wins, [0012](0012-moteur-de-synchro.md)). Cas marginal, accepté.
