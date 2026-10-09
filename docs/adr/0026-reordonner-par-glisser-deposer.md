# 0026 — Réordonner exercices et séries par glisser-déposer (dnd-kit)

**Statut** : Acceptée

## Contexte

Les exercices d'une séance, puis les séries d'un exercice, doivent pouvoir se réordonner (#64,
#65), au doigt comme à la souris, sur un écran mobile qui défile. Écrire à la main un glissement
tactile fiable (défilement, annulation, accessibilité clavier et lecteur d'écran) est coûteux et
fragile. Le critère WCAG 2.5.7 impose en plus une alternative **sans glissement**.

## Décision

- **@dnd-kit** (`core`, `sortable`, `utilities`) : capteurs souris/tactile et clavier, annonces
  pour lecteur d'écran personnalisables (en français), sans dépendre de l'API HTML5 drag-and-drop
  (absente au doigt).
- Seule une **poignée** dédiée (`touch-action: none`) démarre le glissement : le reste de la carte
  défile normalement. Clavier : Espace saisit, flèches déplacent, Espace dépose, Échap annule.
- Alternative sans glissement : « Monter / Descendre » dans le formulaire de l'exercice et de la
  série (`aria-disabled` en bout de liste, la position s'annonce dans une région `status` propre au
  formulaire, la feuille ouverte rendant le reste de l'écran inerte).
- Domaine : `moveExercise` ne permute que les exercices, **les pauses gardent leur place** entre les
  mêmes positions (la règle des pauses reste toujours respectée) ; `moveSet` déplace la série **avec
  ses réglages** (pause, enchaînement, poulie). Le tout passe par `commit` : une séance terminée est
  verrouillée, sans poignée à l'écran.

## Conséquences

Une dépendance de plus à maintenir (voir `docs/dependencies.md`) pour un comportement tactile et
accessible éprouvé. L'ordre se persiste et se synchronise comme tout changement de séance (pas de
nouveau champ : l'ordre est celui des tableaux). Une pause attachée à une série la suit quand on la
déplace : déplacer la dernière série, dont la pause est ignorée, peut faire apparaître sa pause.
