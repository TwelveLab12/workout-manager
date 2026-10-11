# 0031 — Retrait de l'option « Deux poulies réglées »

**Statut** : Acceptée (complète l'ADR 0017, qui reste valable pour le reste)

## Contexte

L'ADR 0017 permettait de régler deux poulies à des crans différents (`cablePositions` à 1 ou 2
valeurs). L'option fait en partie doublon avec « 2 éléments chargés » (ADR 0015), qui est bien plus
utile : elle détaille la séance en cours et nourrit la progression et le volume dans l'historique.
Régler deux poulies à des hauteurs différentes reste un cas marginal.

## Décision

- Les formulaires d'exercice et de série n'exposent plus qu'**une** position de poulie ; la case
  « Deux poulies réglées » et l'erreur « Règle chaque poulie » disparaissent.
- « 2 éléments chargés » est conservée telle quelle.
- Le type `cablePositions: number[]` et les schémas (import, règles) restent tolérants jusqu'à deux
  valeurs : les données existantes se lisent et s'affichent (« Poulies : 7 et 9 ») sans migration.
  Modifier un tel exercice ou une telle série ne garde que la première position.

## Conséquences

Aucune migration. Un export récent n'écrit plus qu'une position ; un ancien export à deux positions
s'importe sans erreur.
