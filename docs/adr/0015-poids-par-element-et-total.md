# 0015 — Poids par élément et charge totale

**Statut** : Acceptée

## Contexte

L'[ADR 0005](0005-modele-de-seance.md) décrit un « multiplicateur ×2 » sans dire ce qu'il multiplie.
Le code l'affichait comme « Reps ×2 » sans jamais calculer de total. Or le besoin est précis : avec
des haltères ou des poulies, on note le poids **d'un élément** et on indique si **un ou deux** sont
chargés. Un exercice **unilatéral** (un côté puis l'autre) est un besoin distinct, qui double les
séries et non la charge (#50).

## Décision

- `WorkoutSet.multiplier` (1 ou 2) devient le **nombre d'éléments chargés**. `weight` est toujours le
  poids **par élément** ; la charge totale se **calcule** (`totalWeight`, `src/domain/weight-step.ts`)
  et n'est jamais stockée.
- L'interface affiche le poids par élément (colonne « Poids kg ×2 ») et, pour 2 éléments, le total
  sous le réglage du poids.
- Le champ garde son nom et ses valeurs : aucune migration. Le convertisseur de l'ancienne
  application ne lit plus que `doubleWeight` pour ce champ ; `doubleReps` (l'unilatéral) sera repris
  par #50.
- L'unilatéral aura son propre champ, indépendant de celui-ci.

## Conséquences

Les séances enregistrées avec `multiplier = 2` se lisent désormais comme deux éléments chargés : le
total apparaît, sans changer les données. Les statistiques futures (volume) partiront de
`totalWeight` pour rester cohérentes.
