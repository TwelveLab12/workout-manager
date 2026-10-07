# 0009 — Service worker hors ligne avec Serwist

**Statut** : Acceptée

## Contexte

L'ADR [0003](0003-nextjs-spa-pwa.md) fait de l'application une PWA et renvoie le choix de l'outil du
service worker à sa mise en œuvre. L'application doit se recharger et rester utilisable sans réseau
(salle de sport), et les données sont déjà locales ([0004](0004-offline-first-repository.md)) : il
ne manque que l'enveloppe (pages, scripts, styles, polices). Deux pages suffisent
([0008](0008-une-route-pour-la-seance.md)). Le point difficile d'un service worker écrit à la main
est son renouvellement : sans révision propre à chaque build, les anciens fichiers restent servis.

## Décision

Utiliser **Serwist** (`@serwist/turbopack`, avec `serwist` et `esbuild`, en dépendances de
développement : tout est compilé au build).

- Le worker (`src/sw/sw.ts`) est compilé par une route statique (`src/app/serwist/[path]`), qui y
  injecte la liste des fichiers à précacher : tout `.next/static` (scripts, styles, polices
  préchargées) et les pages `/` et `/historique`, avec une révision par build. Rien de `public/`.
- `/?seance=<id>` est la page `/` précachée (paramètre `seance` ignoré par le précache). Une adresse
  inconnue hors ligne retombe sur l'application.
- Pas de service worker en développement. Le worker prend le contrôle immédiatement (`skipWaiting`,
  `clientsClaim`).
- **Pas de rechargement automatique au retour du réseau** (`reloadOnOnline` désactivé) : avec un
  réseau de salle qui va et vient, il effacerait une saisie en cours.
- Le worker est typé à part (`tsconfig.sw.json`), car les types du contexte worker entrent en conflit
  avec ceux du DOM ; `pnpm typecheck` lance les deux. Les scripts d'installation d'`esbuild` et de
  `@swc/core` restent désactivés dans `pnpm-workspace.yaml`.
- Les icônes (192, 512 et masquable 512) sont générées au build (`/icons/[name]`) à partir d'un seul
  dessin, avec l'icône iOS (`apple-icon`) et un `icon.svg` pour l'onglet : aucun binaire dans le dépôt.
- Un test e2e (`e2e/offline.spec.ts`, sur le build de production : `CI=1`) coupe le réseau et vérifie
  le rechargement, la création d'une séance, l'historique et le repli.

## Conséquences

L'application se recharge et fonctionne sans réseau dès la première visite terminée, et chaque
déploiement remplace proprement les fichiers précachés. Le coût est de 1,4 Mo de précache et de trois
dépendances de développement, dont un compilateur natif. Le worker s'active sans attendre : une page
déjà ouverte pendant une mise à jour peut mêler d'anciens et de nouveaux fichiers jusqu'au prochain
chargement, ce que le rechargement manuel règle. Un bouton « Installer » ou un indicateur « hors
ligne » dans l'interface ne sont pas couverts ici. Changer d'outil (worker écrit à la main, autre
bibliothèque) demanderait un nouvel ADR qui remplace celui-ci.
