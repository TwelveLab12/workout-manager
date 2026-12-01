# Workout Manager

Application de suivi d'entraînements, pensée pour le téléphone et pour la salle de sport : on prépare ses routines, on saisit sa séance en direct, série par série, et tout fonctionne sans réseau. Un compte facultatif synchronise les données entre appareils.

**En ligne : [workout-manager-two.vercel.app](https://workout-manager-two.vercel.app)**

[![CI](https://github.com/TwelveLab12/workout-manager/actions/workflows/ci.yml/badge.svg)](https://github.com/TwelveLab12/workout-manager/actions/workflows/ci.yml)

**English —** A mobile-first, offline-first workout tracker: build routines, log a session live, set by set, and keep working with no network at the gym. An optional account syncs data across devices. Live at [workout-manager-two.vercel.app](https://workout-manager-two.vercel.app); documentation is in French.

## Ce que fait l'application

- **Séance en direct** : séries aux réglages indépendants, saisie numérique, chrono de repos toujours visible et alerte sonore en fin de pause, exercices unilatéraux, réglage de poulie.
- **Routines** : des séances types à démarrer d'un geste, créées de zéro ou enregistrées depuis une séance, et mises à jour depuis une séance qui en découle.
- **Bibliothèque d'exercices** : exercices avec leurs réglages et leurs variantes, et liste du matériel dont l'utilisateur dispose.
- **Historique** des séances terminées.
- **Réorganisation** des exercices et des séries par glisser-déposer.
- **Utilisable sans réseau** : l'application s'installe sur l'écran d'accueil et fonctionne hors ligne.
- **Compte facultatif** : connexion par lien magique, mot de passe ou Google, pour retrouver ses séances, sa bibliothèque et son matériel sur plusieurs appareils.

## Choix techniques

- **Next.js 16, React 19, TypeScript strict**, utilisé comme une application installable (PWA, service worker Serwist). UI en shadcn/ui (Base UI) et Tailwind CSS, conçue d'abord pour le mobile.
- **Offline-first** : l'interface lit et écrit uniquement sur l'appareil (IndexedDB via Dexie), derrière un repository (`WorkoutRepository`). Le réseau ne sert qu'à une synchronisation différée, et l'interface n'attend jamais le serveur.
- **Synchronisation Supabase** : un document JSONB par séance, sans ORM, protégé par la sécurité par ligne. En cas de conflit, la version la plus récente gagne, d'après l'horloge du serveur.
- **Tests** : Vitest et Testing Library pour la logique et les composants ; le SQL réel des migrations est exécuté dans PGlite ; Playwright pour les parcours de bout en bout, avec un contrôle axe-core, dont une partie tourne contre un Supabase local démarré par la CI.
- **Accessibilité** : cible WCAG 2.2 AA, avec le RGAA comme grille de lecture. Ce que les outils vérifient et ce qui se teste à la main est décrit dans [`docs/accessibility.md`](docs/accessibility.md).
- **Qualité** : typecheck, format, lint, tests, build et tests de bout en bout tournent en CI avant chaque mise en production sur Vercel. L'outillage est installé et maintenu par [claude-kit](https://github.com/TwelveLab12/claude-kit).
- **Décisions documentées** : chaque choix structurant a son [ADR](docs/adr) ; le rôle de chaque dépendance est dans [`docs/dependencies.md`](docs/dependencies.md).

## Données

- **Sans compte**, toutes les données restent sur l'appareil.
- **Avec un compte**, les séances, la bibliothèque et le matériel sont copiés dans Supabase. La sécurité par ligne limite chaque utilisateur à ses propres données, et la suppression du compte efface ses données côté serveur.
- **Ce dépôt ne contient aucune clé** : [`.env.example`](.env.example) liste les variables attendues, sans valeur.

## Lancer en local

```bash
pnpm install
pnpm dev        # http://localhost:3000
```

Sans variables Supabase, l'application fonctionne entièrement sans compte. Pour travailler sur la synchronisation, on utilise une base Supabase locale (`pnpm db:start`), jamais celle de production : voir [`docs/supabase.md`](docs/supabase.md).

Node, dans la version de [`.nvmrc`](.nvmrc), que la CI et Vercel (par `engines.node`) suivent aussi. Avant un commit, `pnpm typecheck`, `pnpm format:check`, `pnpm lint:ci`, `pnpm test` et `pnpm build` doivent passer : c'est ce que vérifie la CI, avec `pnpm test:e2e`. Les conventions de travail sont dans [`CLAUDE.md`](CLAUDE.md).

## Licence

Code sous [licence MIT](LICENSE).

## Contact

Projet de [Bruno Schvartz](https://brunoschvartz.dev), développeur front-end React / TypeScript — [LinkedIn](https://www.linkedin.com/in/bruno-schvartz).
