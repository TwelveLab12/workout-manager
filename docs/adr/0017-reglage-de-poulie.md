# 0017 — Réglage de poulie

**Statut** : Acceptée

## Contexte

Pour un exercice à la poulie, la position (le cran) de la ou des poulies compte autant que le poids :
on veut la noter et la retrouver d'un coup d'œil. Sur la machine de l'auteur elle va de 1 à 21, mais
les machines diffèrent, et certaines ont deux poulies réglées séparément. L'ancienne application la
notait à chaque série (`cablePosition`).

## Décision

- Le réglage est porté par l'**exercice**, pas par la série : `ExerciseRef.cablePositions` (1 ou 2
  crans, entiers à partir de 1) et `ExerciseRef.cableMax` (nombre de crans de la machine, facultatif).
- Rien n'est codé en dur : sans `cableMax`, le réglage n'a pas de plafond ; avec, il borne les boutons
  − / +. « 1 à 21 » n'est qu'une valeur saisie.
- Le formulaire d'exercice propose le réglage pour l'équipement « Poulie » ; la carte de l'exercice
  l'affiche en évidence (« Poulie : 7 », « Poulies : 7 et 9 (sur 21) »).
- Le convertisseur de l'ancienne application garde, pour chaque exercice, le premier cran renseigné
  parmi ses séries.

## Conséquences

Champs optionnels : aucune migration. Faire varier le cran d'une série à l'autre dans un même
exercice n'est pas pris en charge ; ce serait un nouvel ADR (réglage porté par `WorkoutSet`).
