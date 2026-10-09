# 0024 — Séries à réglages indépendants

**Statut** : Acceptée

## Contexte

Relevé en séance réelle (#79) : au sein d'un même exercice, presque tout change d'une série à
l'autre. Le réglage de poulie bouge ([0017](0017-reglage-de-poulie.md) le portait par l'exercice et
renvoyait ce cas à un nouvel ADR), le poids et la pause aussi ([0014](0014-pause-entre-series.md)
permet déjà une pause par série), et un dropset enchaîne un curl à la poulie puis un curl aux
haltères alternés **sans pause**.

Deux modèles étaient possibles : des surcharges par série des champs de l'exercice, ou un groupe
contenant plusieurs exercices ayant chacun leurs séries (superset/dropset, #20).

## Décision

On procède **par étapes**, en commençant par le plus simple et le moins risqué : des **surcharges
par série**, additives et optionnelles. Le groupe d'exercices reste à traiter dans #20 et fera l'objet
de son propre ADR.

`WorkoutSet` gagne deux champs optionnels et un sens nouveau pour un troisième :

- `cablePositions` : réglage de poulie propre à la série ; il l'emporte sur celui de l'exercice
  (`cablePositionsOf`). Même forme que `ExerciseRef.cablePositions` (1 ou 2 crans).
- `label` : variante de la série (« Haltères alternés »), affichée sur sa ligne. Texte libre non vide.
- `restSec = 0` : la série **s'enchaîne sans pause** avec la suivante. Jusqu'ici `restSec` était
  strictement positif ; `0` l'emporte sur la pause de l'exercice (`restAfterSet` renvoie déjà `0`)
  et aucun chrono n'est proposé. Une dernière série n'est jamais « enchaînée » : la pause entre
  exercices ([0005](0005-modele-de-seance.md)) reste seule maîtresse.

Le poids, les répétitions et la pause étaient déjà par série. Le caractère unilatéral reste porté par
l'exercice : le faire varier par série compliquerait le décompte ([0016](0016-exercices-unilateraux.md))
sans besoin exprimé.

Le dropset « curl poulie → haltères alternés » se saisit donc dans **un seul exercice** : une série à
la poulie, puis une série libellée « Haltères alternés » enchaînée à la précédente.

**Interface** : chaque série a, au-dessus de sa ligne, une barre d'actions visibles : Modifier, Pause,
Dupliquer, Supprimer (icône et étiquette), sans passer par un menu ; la pause manque sur la dernière
série. Sous la barre, le libellé et la poulie propres à la série s'ils existent. « Modifier » ouvre
libellé, réglage de poulie (si l'exercice est à la poulie ou en a un) et « Enchaîner sans pause avec la
suivante ». Glisser la ligne reste un raccourci de suppression. « + Série » ouvre le même formulaire,
prérempli avec la dernière série (reps, poids), pour créer d'emblée une série différente, et peut
enchaîner la précédente sans pause. Il n'y a pas de bouton « Dupliquer la série » sous l'exercice : il
doublerait celui de chaque série.

**Compatibilité** : tous les champs sont optionnels, donc les données existantes, les sauvegardes
(schéma Zod élargi, `restSec` admet `0`), l'import v3 et la synchro jsonb ([0010](0010-supabase-jsonb-sans-orm.md))
restent valides sans migration. Une application plus ancienne qui relirait ces séries ignorerait
`label` et `cablePositions` ; elle refuserait en revanche `restSec: 0` à la validation, ce qui est un
risque accepté pour un outil à utilisateur unique.

## Conséquences

Un exercice modélise « presque » un groupe sans en être un : les séries d'un dropset partagent le nom,
l'équipement et le pas de poids de l'exercice, seul le libellé les distingue. C'est suffisant pour
saisir la séance réelle ; un vrai superset ou un dropset de deux exercices distincts (statistiques par
exercice, historique) demandera `ExerciseGroup` (#20), qui pourra reprendre ces champs tels quels.
