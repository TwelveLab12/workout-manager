# 0046 — Répétitions et poids saisis au clavier, sans pas du poids

**Statut** : Acceptée. Revient sur [0020](0020-ergonomie-de-la-seance.md) et
[0032](0032-bibliotheque-d-exercices.md) (pas du poids), [0038](0038-mode-reorganiser.md) (boutons
− / + à 44 px à 320 px) et [0017](0017-reglage-de-poulie.md) (réglage de poulie aux boutons − / +).

## Contexte

Les répétitions et le poids d'une série se réglaient par boutons − / +, avec un pas du poids choisi
pour chaque exercice (fiche de la séance, réglages globaux et par exercice de la bibliothèque). C'était
une configuration fastidieuse pour chaque exercice, et lent pour aller de 20 à 60 kg, là où un champ
numérique répond au besoin de base (#161). Le cran de poulie, lui, avance d'un cran à la fois sur la
machine, mais ne pouvait ni se saisir ni s'effacer une fois choisi.

## Décision

- **Un seul champ numérique** (`src/components/number-field.tsx`) pour les répétitions, le poids, le
  cran de poulie et les réglages de la bibliothèque, qui en avait deux copies. Clavier adapté
  (`inputMode` `numeric` pour un entier, `decimal` sinon), virgule ou point acceptés, virgule affichée.
  Au focus, la valeur est sélectionnée : la frappe la remplace.
- **Seuls les chiffres se tapent** : une frappe ou un collage qui ne peut mener à aucun nombre (lettre,
  signe, seconde virgule, virgule dans un entier) est refusé, les espaces d'un collage sont retirés.
  `inputMode` ne choisit que le clavier virtuel ; un clavier physique laissait passer des lettres. Le
  champ reste un `type="text"` : `type="number"` laisse passer « e » et les signes, lit la virgule
  selon la langue du navigateur et rend au code une saisie refusée illisible (vide).
- **Messages** : un champ vide (obligatoire) ou une valeur sous le minimum garde son texte, avec un
  message relié au champ et annoncé ; la dernière valeur valide est conservée, rien n'est arrondi ni
  remis à zéro en silence (RGAA 11.10, 11.11 ; WCAG 3.3.1). Un champ vidé pour retaper n'est signalé
  qu'à sa sortie ou à l'envoi du formulaire : l'alerte couperait la parole avant la frappe. Un
  formulaire n'est pas envoyé tant qu'un de ses champs est invalide.
- **Répétitions et poids sans boutons − / +**, dans la ligne de série (séance du jour, routine), le
  mode plein écran et la feuille « Nouvelle série ». Le nom de chaque champ commence par l'en-tête de
  colonne visible et garde la série : « Reps, série 2 de Squat », « Poids kg, série 2 de Squat »
  (WCAG 2.5.3).
- **Plus de pas du poids** : son choix disparaît partout, `weightStep` quitte les types et n'est plus
  écrit. Une séance ou une sauvegarde qui le porte encore reste lisible et le garde comme champ
  inconnu (schéma `loose`), qu'un appareil pas encore à jour relit ; la bibliothèque l'écarte à la
  lecture. Aucune migration.
- **La ligne de série tient sur quatre colonnes jusqu'à 320 px** (numéro, répétitions, poids,
  « Valider ») : la mise en page sur deux colonnes sous 360 px de 0038, faite pour loger des boutons de
  44 px, disparaît. Les champs font 48 px de haut.
- **Balayage pour supprimer** : au doigt, il part aussi d'un champ (la ligne ne capte le pointeur
  qu'après 6 px de mouvement, un appui donne le focus au champ) ; à la souris, glisser dans un champ
  sélectionne son texte, et le balayage part du numéro.
- **Cran de poulie** : les boutons − / + restent, avec leur nom ; la valeur entre eux devient le champ
  numérique (entier, 1 ou plus). Vide = pas de réglage ; dans une série, un cran vidé reprend celui de
  l'exercice ([0024](0024-series-a-reglages-independants.md)), et l'aide visible le dit.

## Conséquences

- Saisir 62,5 kg demande un appui et quelques chiffres au lieu de dizaines d'appuis, sans réglage
  préalable par exercice. Contrepartie : plus de « +1 rep » d'un seul geste ; la frappe d'un chiffre
  remplace la valeur sélectionnée.
- Une touche refusée (lettre au clavier physique) ne fait rien et n'est pas annoncée, comme dans un
  `type="number"` : le clavier virtuel du téléphone ne la propose pas. Elle est refusée avant
  d'entrer (`beforeinput`), si bien que la sélection reste et que le chiffre suivant la remplace ; une
  composition (IME), qui ne s'annule pas, est filtrée après coup.
- Chaque chiffre tapé est une écriture de la séance (« 6 », puis « 62 », puis « 62,5 »), comme l'était
  chaque appui sur + : le total d'une charge à deux éléments suit la saisie.
- Un ancien appareil qui lit une séance écrite sans `weightStep` retombe sur le pas par défaut de
  l'unité, comme avant pour un exercice sans réglage.
- La sélection au focus et le clavier numérique se vérifient sur téléphone (iOS, Android) : jsdom ne
  les reproduit pas, Playwright en partie seulement.
- Les exercices à durée (#150) reprendront ce champ quand ils seront spécifiés.
