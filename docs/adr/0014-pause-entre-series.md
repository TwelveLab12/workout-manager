# 0014 — Pause entre les séries d'un exercice

**Statut** : Acceptée

## Contexte

L'[ADR 0005](0005-modele-de-seance.md) ne connaît que la pause **entre deux exercices** (`RestItem`).
En salle, on se repose surtout **entre chaque série**, et la durée varie d'un exercice à l'autre,
parfois d'une série à l'autre.

## Décision

La pause entre séries n'est **pas un nouvel élément** de la séance : c'est un réglage porté par les
données existantes, qui ne touche pas à la règle de validité des `RestItem`.

- `ExerciseRef.restSec` (optionnel) : pause par défaut après chaque série de l'exercice.
- `WorkoutSet.restSec` (optionnel) : pause propre à une série, qui l'emporte sur celle de l'exercice.
- Valider une série (`done` à vrai) lance le chrono de sa pause ; la dévalider le coupe. La durée se
  calcule par une fonction pure (`restAfterSet`, `src/domain/set-rest.ts`).
- **Après la dernière série d'un exercice, aucun chrono n'est lancé** : c'est la pause entre exercices
  de l'ADR 0005 qui s'applique, évitant deux temps de repos cumulés.
- Un seul chrono tourne à la fois (celui d'une série ou d'une pause entre exercices).

## Conséquences

Les champs sont optionnels : les séances et sauvegardes existantes restent valides, sans migration
(les éléments sont stockés en JSON, [ADR 0010](0010-supabase-jsonb-sans-orm.md)). Le schéma d'import
et la validation du domaine acceptent une durée entière strictement positive. L'ancien modèle
(`rest` par ligne) n'est pas rétabli : le convertisseur de l'ancienne application pourra remplir
`restSec` de l'exercice plutôt que de créer des pauses entre exercices (suivi dans #52).
