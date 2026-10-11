# 0030 — Retrait du nombre de crans de la machine

**Statut** : Acceptée (complète l'ADR 0017, qui reste valable pour le reste)

## Contexte

L'ADR 0017 a ajouté `ExerciseRef.cableMax` (nombre de crans de la machine) pour borner les boutons
− / + du réglage de poulie et l'afficher (« Poulies : 7 et 9 (sur 21) »). Cette information n'apporte
rien en l'état : le plafond gêne plus qu'il n'aide et l'affichage alourdit la carte.

## Décision

- `cableMax` disparaît du modèle, du formulaire d'exercice, de la carte et du schéma d'import.
- Les boutons − / + n'ont plus de plafond (plancher à 1 conservé).
- Les données existantes qui portent encore `cableMax` restent valides : le champ est ignoré (les
  schémas d'import sont en `looseObject`) et disparaît à la prochaine écriture de l'exercice.

## Conséquences

Aucune migration. Un export récent n'écrit plus le champ ; un ancien export s'importe sans erreur.
