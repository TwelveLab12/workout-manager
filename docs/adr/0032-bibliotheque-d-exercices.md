# 0032 — Bibliothèque d'exercices et réglages par défaut

**Statut** : Acceptée

## Contexte

Le catalogue proposé à l'ajout d'un exercice était déduit des séances passées (ADR 0015) : aucune
entité « exercice », aucun moyen d'en créer, renommer ou supprimer hors d'une séance, et des réglages
imposés par l'application (kg, 8 reps, 20 kg, pas de 2,5…). Un développé couché et une élévation
latérale n'ont pas les mêmes besoins.

## Décision

- **Une bibliothèque d'exercices** (`LibraryExercise`, table Dexie `exercises`, version 4 de la
  base) : nom, équipement, description et **réglages propres** (`DefaultsOverride`). L'entité est
  `Syncable` (id, dates, suppression logique) pour que la synchro puisse la reprendre.
- **Des réglages globaux** (`ExerciseDefaults` : unité, pas du poids, repos, répétitions et poids de
  départ, unilatéral, 2 éléments chargés), rangés dans la table `preferences` sous la clé
  `exercise-defaults`, lus de façon défensive (`parseGlobalDefaults`).
- **Ordre de résolution** : réglage de l'exercice → réglage global → valeur de l'application
  (`APP_DEFAULTS`, celles d'avant). Un exercice ne garde que ses **écarts** avec le global
  (`overrideFrom`) : ce qu'il ne change pas suit le global. Le pas du poids suit son unité (changer
  d'unité ne reprend pas le pas du global). Une pause « aucune » face à un global qui en a une s'écrit
  `0`.
- **Le catalogue fusionne** la bibliothèque et l'historique (`mergeCatalog`) : la bibliothèque
  l'emporte sur le nom (sans accents ni casse) ; une ligne supprimée **masque** l'exercice de
  l'historique du même nom, qui sinon reviendrait aussitôt. Modifier ou renommer un exercice de
  l'historique le copie donc dans la bibliothèque (et renommer masque l'ancien nom).
- **À l'ajout à une séance**, les réglages sont posés sur la fiche (`weightStep`, `restSec`,
  `unilateral`) et la première série (`seedExercise`). Ce que la fiche d'un exercice repris de
  l'historique porte déjà l'emporte ; l'historique décide des éléments chargés quand il le sait.
- **Page `/exercices`** : réglages globaux (enregistrés à chaque changement), liste, ajout,
  modification, suppression avec confirmation. Accessible depuis le menu de l'application.
- **Pas de synchronisation dans ce changement** : le moteur (ADR 0012) ne gère que des séances. La
  bibliothèque et les réglages restent sur l'appareil jusqu'à l'issue dédiée.

## Conséquences

Aucune migration des séances existantes. Une ligne supprimée n'est jamais effacée : elle accumule
(quelques octets) tant qu'il n'y a pas de purge. Sur un autre appareil, la bibliothèque est vide
jusqu'à la synchronisation (l'historique reste proposé). Les variantes (#114) et le matériel de
l'utilisateur (#115) s'appuient sur cette bibliothèque.
