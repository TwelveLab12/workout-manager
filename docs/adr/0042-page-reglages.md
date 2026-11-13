# 0042 — Une page Réglages, une entrée de menu par page

**Statut** : Acceptée. Remplace, dans [0040](0040-feuilles-a-pied-collant-et-sauvegarde-dans-le-compte.md),
le point « Le menu y renvoie (`/compte#sauvegarde-titre`) ».

## Contexte

Le menu proposait « Compte » (`/compte`) et « Sauvegarde » (`/compte#sauvegarde-titre`) : deux entrées
pour une même page. Seule la première pouvait porter `aria-current="page"` : arrivé par « Sauvegarde », le
menu marquait « Compte » (WCAG 3.2.4, identification cohérente). La page contient en fait le compte et
la synchro, l'alerte de fin de repos (réglage de l'appareil) et la sauvegarde. D'autres réglages de
l'appareil sont prévus : le thème (clair, sombre, appareil) et le passage automatique à l'exercice
suivant après validation. « Compte » ne nomme plus ce contenu (#160).

## Décision

- **Une entrée de menu par page, jamais une section** : `MENU_LINKS` est la liste des pages
  (`NAV_ITEMS`), un test refuse une ancre ou un doublon.
- **La page s'appelle « Réglages »** (menu, `h1`, `<title>`), à l'adresse **`/reglages`**. `/compte` y
  redirige de façon permanente (308, `next.config.ts`), pour les favoris et les liens de connexion déjà
  envoyés : la requête suit la redirection, le fragment aussi. Le retour de connexion (lien magique,
  réinitialisation, Google) vise `/reglages`.
- **Un sommaire en tête de page** (`SectionNav`) : un lien d'ancre par section (Compte, Alerte de fin
  de repos, Sauvegarde), qui donne le focus au titre de la section, y compris à l'arrivée par une
  adresse à ancre. Une nouvelle section de réglages y ajoute son lien.
- L'ordre des sections reste celui de 0040, suppression du compte en dernier.

## Conséquences

- Plus de raccourci « Sauvegarde » dans le menu : deux appuis depuis une autre page (Réglages, puis
  Sauvegarde dans le sommaire) au lieu d'un.
- Les Redirect URLs de Supabase autorisent déjà `/**` ([docs/supabase.md](../supabase.md)) : aucun
  réglage du tableau de bord à changer.
- Hors ligne, une ancienne adresse `/compte` en favori n'est pas redirigée : la redirection est côté
  serveur. La page Réglages n'est d'ailleurs pas précachée, suivi dans #165.
- Même règle pour un renommage de page à venir (`/modeles` → `/routines`, #157) : nouvelle adresse et
  redirection permanente depuis l'ancienne.
- Les ADR antérieurs qui citent `/compte` ne sont pas réécrits.
