# 0005 — Modèle de séance à éléments ordonnés

**Statut** : Acceptée

## Contexte

Dans l'ancienne version, la pause faisait partie de l'exercice, ce qui interdit de la placer
librement et de la représenter comme un temps à part. Il faut aussi prévoir des regroupements
(supersets, dropsets) et des programmes sans casser les données déjà enregistrées.

## Décision

Une **séance** (`Workout`) contient une **liste ordonnée d'éléments** (`items`), chacun étant :

- un **exercice** (`ExerciseItem`) : nom, équipement, description, et une liste de **séries**
  (`reps`, `poids`, `unité`, `multiplicateur` ×2) ;
- une **pause** (`RestItem`) : une durée en secondes.

**Règle de validité** : une pause n'est valide qu'**entre deux exercices**. Elle ne peut être ni
première, ni dernière, ni consécutive à une autre pause. Cette règle est portée et validée par le
**domaine** (`src/domain`, fonctions pures testées avec Vitest), pas par l'interface. Supprimer un
exercice retire aussi la pause voisine, de sorte que la séance reste valide.

Chaque élément a un `id` UUID et les champs de synchro de [0004](0004-offline-first-repository.md).
Les éléments sont discriminés par un champ `type`. Les groupes (`ExerciseGroup`, pour superset et
dropset) et les programmes (`Program`) s'ajouteront comme **nouveaux types d'éléments ou d'entités**,
sans modifier les formes existantes.

## Conséquences

Le modèle est simple à afficher (une liste de cartes) et à réordonner, et la validité est testable
sans interface. Chaque opération (ajout, suppression, déplacement) doit repasser par la validation
du domaine, et le format importé en JSON doit être validé lui aussi. Quand les groupes arriveront,
la règle des pauses devra être précisée (une pause à l'intérieur d'un groupe, par exemple) : ce sera
un nouvel ADR qui référence celui-ci.
