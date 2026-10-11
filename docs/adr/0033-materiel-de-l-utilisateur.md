# 0033 — Matériel de l'utilisateur

**Statut** : Acceptée

## Contexte

La fiche d'un exercice proposait toujours les mêmes sept équipements, imposés par l'application
(`EQUIPMENT`). Quelqu'un qui n'a ni kettlebell ni élastique les voyait quand même, et ne pouvait pas
ajouter le sien (landmine, TRX…).

## Décision

- **Une liste de matériel de l'utilisateur**, un seul réglage : `string[]` rangé dans la table
  `preferences` sous la clé `equipment`, lu de façon défensive (`parseEquipment`). Sans choix
  enregistré, tout le matériel d'origine est proposé : rien ne change pour l'existant. Une liste
  vide est un choix valable.
- **Le matériel d'origine** (`BUILT_IN_EQUIPMENT`, déplacé de `exercise-catalog.ts` vers le domaine)
  se coche et se décoche ; celui que l'utilisateur ajoute se retire. Les noms sont comparés sans
  accents ni casse, sans doublon.
- **La fiche d'un exercice** (en séance comme dans la page des exercices) ne propose que ce matériel,
  plus celui que l'exercice porte déjà s'il n'est plus dans la liste : le décocher ne modifie aucun
  exercice ni aucune séance.
- Les comportements liés à « Poulie » (réglage de la poulie, ADR 0017) et « Haltère » (libellé) restent
  attachés à ces noms d'origine ; un matériel ajouté n'a pas de comportement propre.
- La section « Mon matériel » vit sur la page des exercices (ADR 0032).

## Conséquences

Aucune migration. Comme la bibliothèque, le matériel reste sur l'appareil jusqu'à la synchronisation
(issue #120). Décocher « Poulie » masque le réglage de poulie des nouveaux exercices, pas des
exercices existants qui l'ont.
