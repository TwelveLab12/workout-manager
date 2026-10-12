# 0036 — Navigation unifiée : un en-tête et un menu communs à toutes les pages

**Statut** : Acceptée. Complète [0020](0020-ergonomie-de-la-seance.md) (le menu de l'application est
dans l'en-tête) sans la remplacer.

## Contexte

Le menu de l'application n'existait que sur l'écran de séance : Historique, Modèles, Exercices,
Compte et la 404 n'avaient que le lien « Séance du jour », donc passer d'une page à une autre coûtait
trois appuis. Chaque écran écrivait son propre `<header>` (styles recopiés, hauteurs différentes), et
les libellés du menu (« Modèles de séance », « Exercices et réglages », « Compte et
synchronisation »…) différaient des titres de page (WCAG 3.2.3 navigation cohérente, 3.2.4
identification cohérente). Une séance passée ouverte depuis l'Historique n'avait aucun retour dans son
en-tête.

## Décision

- **Un seul `PageHeader`** (`features/navigation/page-header.tsx`) pour toutes les pages, la 404 et
  les coques de chargement : le titre (h1) à gauche, le bouton de menu **à droite, de la même taille
  au même endroit**. Les lignes propres à une page (retour, statut de synchro, résumé, action
  principale) viennent dessous. Il n'est pas collant (ADR 0020).
- **Un seul `AppMenu`** : une feuille Base UI (la même primitive que les autres feuilles) qui contient
  `<nav aria-label="Navigation principale">`, `aria-current="page"` sur la page courante (avec coche
  et bordure : jamais la couleur seule), et au-dessus une section « Actions de la page » (ex.
  « Enregistrer comme modèle ») fournie par la page. Le nom du bouton est constant ; l'état passe par
  `aria-expanded`.
- **`NAV_ITEMS`** (`features/navigation/nav-items.ts`) est l'unique source des libellés : le même
  texte nomme la destination dans le menu et le h1 de la page. Un test le vérifie.
- **Retour contextuel** : un modèle renvoie à « Modèles », une séance passée à « Historique », dans
  l'en-tête. Ces écrans ne sont aucune destination du menu (`current={null}`).
- Le lien « Séance du jour » des autres pages disparaît : le menu le remplace, au même endroit
  partout. La sauvegarde reste une section de l'Historique, atteinte par une entrée du menu.
- **États chargement / erreur** partagés (`components/load-state.tsx`) avec un bouton « Réessayer ».

## Conséquences

- Le menu n'est plus un contenu de `WorkoutSheet` : `ActionList` est supprimé. Une action de page qui
  ouvre une autre feuille (enregistrer comme modèle) ferme le menu sans lui laisser reprendre le focus.
- Toute nouvelle page utilise `PageHeader` et s'ajoute à `NAV_ITEMS` ; `e2e/navigation.spec.ts` vérifie
  la présence, la position et la taille du bouton sur chaque route de `e2e/routes.ts` et sur la 404.
- Le statut de synchro passe de la ligne du menu à une ligne sous le titre de la séance.
