# 0003 — Next.js en SPA/PWA

**Statut** : Acceptée

## Contexte

L'application sert à saisir une séance en direct, souvent en salle de sport, avec un réseau absent ou
instable. Elle doit s'installer sur l'écran d'accueil d'un téléphone et réagir instantanément. Les
données vivent sur l'appareil (voir [0004](0004-offline-first-repository.md)) : aucun besoin de
rendu serveur par requête ni d'API propre au démarrage.

## Décision

Garder **Next.js (App Router)** et l'utiliser comme une **SPA installable (PWA)** : l'interface est
rendue côté client à partir de l'état local, la navigation reste côté client (`next/link`), et les
composants qui lisent le stockage de l'appareil sont des Client Components. Pas de Server Actions ni
de route API tant qu'aucun besoin serveur n'apparaît.

Le manifeste passe par `src/app/manifest.ts` et le service worker de cache de l'app shell est traité
dans l'issue PWA (le choix de l'outil, par exemple Serwist, s'y décidera). `output: 'export'` n'est
**pas** activé pour l'instant : l'hébergement sur Vercel ([0006](0006-hebergement-vercel.md))
sert déjà l'app sans contrainte, et l'export statique reste possible plus tard sans changer
l'architecture.

## Conséquences

On garde le routage par fichiers, le découpage du code et l'écosystème Next, et on peut ajouter des
fonctions serveur plus tard (compte, synchro) sans migration. En contrepartie, l'app doit tenir sans
réseau : le premier chargement doit être mis en cache par le service worker, et tout code qui
suppose un serveur est à éviter. Les API navigateur (IndexedDB) imposent du code côté client
uniquement (`'use client'`, ou `next/dynamic` avec `ssr: false` si besoin).
