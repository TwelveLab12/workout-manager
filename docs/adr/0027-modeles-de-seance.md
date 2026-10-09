# 0027 — Modèles de séance : une séance marquée « modèle »

**Statut** : Acceptée

## Contexte

On veut enregistrer la structure d'une séance (exercices, ordre, séries, charges et réglages
prévus) pour en initialiser de nouvelles (#69). Un modèle doit pouvoir **évoluer** (surcharge
progressive : charges et répétitions qui montent) et une séance issue d'un modèle se modifie selon
le jour. Le modèle ne porte rien de propre à l'exécution : séries validées, fin de séance, notes.
Un type et une table à part obligeraient à dupliquer le stockage local, l'export/import et le
moteur de synchro ([0012](0012-moteur-de-synchro.md)) pour une structure identique.

## Décision

- Un modèle est un **`Workout` portant `template: true`** : même structure
  ([0005](0005-modele-de-seance.md)), mêmes opérations, donc modifiable avec le **même écran** que
  la séance (en « mode modèle » : ni case de validation, ni chrono, ni « Terminer », libellé sans
  date). Il n'a jamais de `endedAt`, et ses séries ne sont jamais validées.
- `createTemplate` copie la structure d'une séance avec de **nouveaux identifiants**, toutes les
  séries non validées, sans notes ni horodatages d'exécution ; `createWorkoutFromTemplate` fait
  l'inverse vers une séance en cours (date du jour, libellé repris). Le modèle n'est **jamais
  modifié** par la séance qu'il a initialisée : pas de lien entre les deux pour l'instant (mise à
  jour du modèle d'origine et variantes : #92).
- Un modèle **n'est ni dans l'historique, ni la séance du jour, ni source du catalogue** d'exercices
  (rien n'y a été « fait ») ; il est dans l'export et la synchro comme n'importe quelle séance.
- Aucune migration Supabase : le document `jsonb` accepte le champ, et `date` (obligatoire en
  colonne) reçoit celle de la séance d'origine. Le schéma de sauvegarde (`zod`) connaît le champ,
  sans quoi un modèle importé redeviendrait une séance.
- Une route `/modeles` (liste, démarrer, modifier, supprimer avec confirmation), précachée par le
  service worker avec `/` et `/historique` ([0008](0008-une-route-pour-la-seance.md)). Un modèle
  s'édite sur `/?seance=<id>`. « Enregistrer comme modèle » est dans le menu de la séance.

## Conséquences

Stockage, export/import et synchro fonctionnent sans changement, et l'édition d'un modèle est celle
d'une séance. Contrepartie : le drapeau doit être pris en compte partout où l'on liste des séances
(historique, séance du jour, catalogue, ici déjà fait) ; un nouvel endroit qui oublierait le
filtre afficherait des modèles comme des séances. Démarrer une séance depuis un modèle quand une
séance du jour est déjà en cours la laisse « En cours » dans l'historique : la nouvelle devient la
séance du jour (la plus récente).
