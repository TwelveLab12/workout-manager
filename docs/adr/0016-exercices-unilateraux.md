# 0016 — Exercices unilatéraux

**Statut** : Acceptée

## Contexte

Certains exercices se font d'un côté puis de l'autre. Noter 10 séries doit signifier 10 à gauche et
10 à droite. Ce besoin est distinct du nombre d'éléments chargés ([ADR 0015](0015-poids-par-element-et-total.md)) :
on double les **séries**, pas la charge.

## Décision

- `ExerciseRef.unilateral` (optionnel, faux par défaut) marque l'exercice.
- Les séries restent saisies **une fois** (répétitions et poids valent pour chaque côté) ; seul leur
  **décompte** double, par une fonction pure (`countSets`, `src/domain/set-count.ts`). Il alimente le
  compteur de séries validées de la séance et le résumé de l'historique.
- Aucun côté (gauche/droite) n'est stocké par série : le doublement est une règle de comptage, pas une
  donnée. Le chrono de pause (ADR 0014) n'est pas doublé non plus.
- Le convertisseur de l'ancienne application traduit `doubleReps` en `unilateral`.

## Conséquences

Champ optionnel : séances et sauvegardes existantes restent valides, sans migration. Distinguer
chaque côté (poids ou répétitions différents à gauche et à droite) demanderait un nouvel ADR.
