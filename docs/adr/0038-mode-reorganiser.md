# 0038 — Réorganiser dans un mode dédié, avec Monter / Descendre

**Statut** : Acceptée. Complète [0026](0026-reordonner-par-glisser-deposer.md) (dnd-kit, poignée dédiée,
alternative sans glissement) sans le remplacer.

## Contexte

Les poignées de glissement étaient visibles en permanence sur chaque exercice et chaque série. Mesuré
à 320 px : celle d'un exercice est à 4 px du crayon « Modifier », celle d'une série à 3 px de
« Supprimer » et ~10 px au-dessus de « Valider ». Le seuil d'activation (`PointerSensor`, 4 px) était
le même pour le doigt et la souris : on déplaçait des éléments par erreur. L'alternative sans
glissement (WCAG 2.5.7) n'existait que tout en bas des feuilles de modification, sous une feuille qui
cache la carte déplacée. Une carte d'exercice (~500 px) est aussi trop haute pour viser un dépôt.

## Décision

- **Un mode « Réorganiser »** (bouton à bascule `aria-pressed` au-dessus de la liste, barre du bas
  « Terminer la réorganisation »). Hors du mode, **aucune poignée** : plus de déplacement par erreur.
  Terminer la séance quitte le mode.
- **Cartes compactes** dans le mode : nom, nombre de séries, poignée, Monter, Descendre ; les séries
  se déplient (« Séries », `aria-expanded`, panneau toujours dans le DOM) avec les mêmes commandes.
  Les pauses restent à leur place (elles se lisent, elles ne se déplacent pas ; règle de `moveExercise`).
- **Alternative sans glissement à chaque niveau** : Monter / Descendre (`aria-disabled` en bout de
  liste pour garder le focus), position annoncée dans la région d'état de l'écran, focus remis sur le
  bouton qui vient d'agir (le DOM réordonné peut le déplacer).
- **dnd-kit classique** (6 / 10, pas de migration vers `@dnd-kit/react`) : capteur **souris** à 8 px,
  capteur **tactile** à appui de 200 ms avec 8 px de tolérance (au-delà, c'est un défilement), clavier
  avec `sortableKeyboardCoordinates`. Poignée de 44 px, `touch-action: none` sur la poignée seule.
- **Modificateur maison** `keepInList` (axe vertical, borné au conteneur de l'élément) plutôt que
  `@dnd-kit/modifiers` : une dizaine de lignes, pas de dépendance de plus.
- **Aperçu** `DragOverlay` compact (nom, nombre de séries) ; la place d'origine, cadre en pointillé,
  suit les voisins qui s'écartent et sert de repère de dépôt. `autoScroll` à 15 % des bords pour que
  les barres fixes ne le déclenchent pas.
- **Boutons − / + à 44 px à 320 px** : sous 360 px, la ligne d'une série passe sur deux colonnes
  (le numéro rejoint la rangée d'actions), « Valider » prend la largeur sous elles.

## Conséquences

- `ExerciseCard` et `SetRow` n'ont plus de poignée ni de `SortableItem` ; le glissement vit dans
  `reorder-list.tsx` et `sortable.tsx`.
- Les blocs « Position » (Monter / Descendre) des feuilles de modification restent pour l'instant :
  redondants, ils seront revus avec la refonte des feuilles.
- Le glissement tactile réel (appui maintenu) ne se teste pas en émulation : à valider sur téléphone.
