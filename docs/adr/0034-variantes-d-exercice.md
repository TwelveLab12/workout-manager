# 0034 — Variantes d'exercice

**Statut** : Acceptée

## Contexte

Pour un même exercice, chaque variante cible une zone différente : au chest fly à la poulie, chaque
position de la poulie sollicite une autre partie des pectoraux. Composer une séance cohérente
demandait de recréer chaque série à la main, réglages compris.

## Décision

- **Une variante est portée par l'exercice de la bibliothèque** (ADR 0032) : `LibraryExercise.variants`
  (liste facultative, donc sans migration) de `ExerciseVariant` : un nom et des réglages de série
  facultatifs (cran de poulie, répétitions, poids, repos après la série). Une clé absente = « comme
  l'exercice ». Elle est lue de façon défensive : une variante illisible est écartée, pas l'exercice.
- **Ajouter une variante à une séance, c'est ajouter une série à l'exercice** (mécanisme des séries à
  réglages indépendants, ADR 0024) : le nom devient le libellé de la série, le cran sa poulie. Si
  l'exercice est déjà dans la séance, la série s'y ajoute ; sinon l'exercice est ajouté avec cette
  première série. L'exercice reste unique : l'historique et le volume le suivent sous son nom.
- **L'ajout rapide** se fait depuis « Ajouter un exercice » : les variantes d'un exercice s'affichent
  sous lui, et la feuille **reste ouverte** pour enchaîner les variantes ; l'ajout est annoncé.
- **La gestion** se fait dans l'éditeur d'exercice de la page `/exercices` : ajout (nom unique, sans
  casse ni accents), réglages, retrait. Le cran de poulie n'est proposé que pour l'équipement
  « Poulie ».
- Le repos d'une variante n'est jamais `0` (qui voudrait dire « enchaîné », ADR 0024) ; « comme
  l'exercice » s'écrit par l'absence de valeur.

## Conséquences

Aucune migration. Comme le reste de la bibliothèque, les variantes restent sur l'appareil jusqu'à la
synchronisation (issue #120). L'unité, le pas du poids et l'unilatéral sont des réglages d'exercice :
une variante ne les change pas.
