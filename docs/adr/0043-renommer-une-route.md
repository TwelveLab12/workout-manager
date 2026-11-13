# 0043 — Renommer une route : redirection temporaire depuis l'ancienne adresse

**Statut** : Acceptée. Remplace, dans [0042](0042-page-reglages.md), le point « `/compte` y redirige
de façon permanente (308) » et la conséquence « Même règle pour un renommage de page à venir ».

## Contexte

Une page renommée change d'adresse : `/compte` → `/reglages` (#160), `/modeles` → `/routines` (#157).
L'ancienne adresse a pu être mise en favori ou envoyée par e-mail (lien de connexion) : elle doit
mener à la nouvelle page. On veut aussi pouvoir la réutiliser plus tard pour une autre page, plutôt
que de la garder indéfiniment.

La décision prise sur #160 était une redirection temporaire, mais 0042 et `next.config.ts` ont posé
une redirection permanente (308). Selon la documentation de Next (`redirects.md`), une 308 est gardée
en cache « pour toujours » par les navigateurs : un appareil qui l'a suivie continuerait de rediriger
même après la réutilisation de l'adresse (#170).

## Décision

- Une page renommée prend sa **nouvelle adresse**, et l'ancienne y **redirige de façon temporaire**
  (307, `permanent: false` dans `next.config.ts`). La requête suit la redirection, avec ses
  paramètres ; le navigateur garde le fragment.
- La redirection reste **tant que l'ancienne adresse n'a pas d'autre usage**. Elle est retirée dans la
  PR qui réutilise l'adresse, jamais avant.
- Un e2e vérifie le **code** de chaque redirection (307, sans la suivre), en plus de la page
  d'arrivée.
- La redirection est **côté serveur seulement** : le service worker ne la reproduit pas, et hors
  ligne une ancienne adresse n'est pas redirigée. L'application installée démarre sur `/` et le
  menu mène aux pages sous leur nouveau nom.
- `/compte` passe en 307. `/modeles` → `/routines` (#157) applique cette règle.

## Conséquences

- Le navigateur redemande l'ancienne adresse au serveur à chaque visite : un aller-retour de plus,
  sans effet visible pour un favori.
- Un navigateur qui a suivi la 308 de `/compte` entre le déploiement de #160 et ce changement la
  garde en cache. Réutiliser `/compte` pourrait ne pas fonctionner sur cet appareil tant que son cache
  n'est pas vidé.
- Rien n'impose de délai de retrait : une redirection peut rester des années si l'adresse ne sert à
  rien d'autre.
