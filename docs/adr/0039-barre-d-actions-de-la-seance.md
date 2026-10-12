# 0039 — Barre d'actions de la séance : un seul élément fixe, deux modes en icônes

**Statut** : Acceptée. Complète [0020](0020-ergonomie-de-la-seance.md) et [0038](0038-mode-reorganiser.md).

## Contexte

« Réorganiser » et « Mode série par série » occupaient deux boutons pleine largeur sous l'en-tête
(~130 px à 320 px) avant la première carte, et le second n'apparaissait qu'après la première
validation. La page a déjà trois éléments fixes ou collants (barre du bas, chrono en haut pendant un
repos, toast « Annuler ») : en ajouter un de plus mangerait la hauteur utile d'un téléphone.

## Décision

- **« Réorganiser » passe dans le menu** de l'application, section « Actions de la page » (comme
  « Enregistrer comme modèle ») : une action rare, qui n'a pas besoin d'un bouton permanent. Sa sortie,
  « Terminer la réorganisation », reste dans la barre du bas, qu'elle remplace le temps du mode. Le
  focus va à cette sortie à l'entrée et au bouton du menu à la sortie (posé quand le menu a fini de se
  fermer : son piège à focus reprendrait sinon ce qu'on pose).
- **« Mode série par série » devient un bouton icône de 48 px dans la barre du bas**, à côté de
  « + Exercice » et « + Repos », **présent dès qu'il y a une série** (plus seulement après une
  validation) pour que la barre ne change pas de forme en cours de séance. Pas sur un modèle. La barre
  garde sa hauteur : aucun élément fixe en plus.
- **Entrée et sortie du plein écran symétriques** : l'icône « agrandir » (barre du bas) à l'entrée,
  « réduire » à la sortie, à la place du bouton texte « Quitter », au même endroit que le bouton de
  menu de la page. Noms accessibles constants (« Mode série par série », « Quitter le mode série par
  série »).

- **En-tête réduit en mode Réorganiser** : le titre « Réorganiser » (le nom de la séance dessous), rien
  d'autre : ni menu, ni renommage, ni « Terminer » (qui clôt la séance), ni retour ni statut de
  synchro, comme le plein écran. La sortie est « Terminer la réorganisation » en bas, ou Échap hors
  glissement. Chaque déplacement étant déjà enregistré, quitter le mode ne perd rien.

## Conséquences

- Moins découvrable : « Réorganiser » demande d'ouvrir le menu, et le mode plein écran s'annonce par
  une icône. Les noms accessibles portent le sens ; un libellé visible pourra être ajouté si l'usage
  montre qu'on ne le trouve pas.
- La barre du bas passe de deux à trois colonnes à 320 px (`1.4fr 1fr 3rem`) : un test e2e vérifie que
  les textes tiennent et que la hauteur ne grandit pas.
