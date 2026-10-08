# 0020 — Ergonomie de l'écran de séance

**Statut** : Acceptée

## Contexte

L'écran de séance mélangeait des actions de natures différentes : la barre du bas offrait « + Exercice »,
« + Repos » et un « ⋯ » qui ouvrait l'historique, le compte et la sauvegarde ; la carte d'exercice cachait
la modification, la suppression et l'option « 2 éléments chargés » derrière un menu intermédiaire ; le
repos entre séries n'apparaissait qu'une fois la série validée, avec un simple « Stop » ([0014](0014-pause-entre-series.md)).

## Décision

- **Deux familles d'actions, deux endroits** : la barre du bas ne garde que ce qui agit sur la séance
  (« + Exercice », « + Repos ») ; le menu de l'application (historique, compte, sauvegarde) passe dans
  l'en-tête, seul sur sa ligne, au-dessus du titre et de « Terminer ». L'en-tête n'est plus collant : il
  occuperait trop de hauteur utile.
- **Un crayon à la place du menu de l'exercice** : il ouvre directement le formulaire de modification, qui
  porte désormais tous les réglages (équipement, pas du poids, unilatéral, **2 éléments chargés**, pause
  entre séries, description) et « Supprimer l'exercice », séparé de « Enregistrer ». Le menu intermédiaire
  disparaît.
- **Le mode d'un exercice se lit près des libellés** : un badge « G+D » à côté de « Reps » (unilatéral), un
  badge « ×2 » à côté de « Poids » (2 éléments chargés). Le texte équivalent reste dans le DOM pour les
  lecteurs d'écran.
- **Le repos entre séries est toujours affiché** après chaque série qui en a un, validée ou non. Le chrono se
  lance, se met en pause, reprend, ou se réinitialise (retour à la durée pleine) ; valider une série le lance
  toujours. Le bouton garde un nom constant, son état passe par `aria-pressed`.

## Conséquences

- Plus de menu d'exercice : les tests et parcours qui y passaient utilisent le crayon.
- Le hook `useRestTimer` expose `pause` / `resume` ; `stop` sert de réinitialisation.
- Le réglage « 2 éléments chargés » reste appliqué à toutes les séries de l'exercice, à l'enregistrement du
  formulaire.
