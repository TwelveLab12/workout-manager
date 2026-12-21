# Dépendances

Ce que fait chaque librairie du `package.json` et pourquoi elle est utilisée ici. À vérifier avant
d'ajouter ou d'évaluer une nouvelle dépendance, et à tenir à jour dans la même PR que l'ajout.

## `dependencies`

- **@base-ui/react** : Primitives UI headless Base UI (accessibilité, clavier, focus) sous les composants shadcn de `src/components/ui/`.
- **@dnd-kit/core**, **@dnd-kit/sortable**, **@dnd-kit/utilities** : Glisser-déposer pour réordonner les exercices et les séries (`src/features/workout/sortable.tsx`, ADR 0026) : poignée dédiée, capteurs souris/tactile et clavier, annonces pour lecteur d'écran.
- **@supabase/supabase-js** : Client de la base Supabase depuis le navigateur (lecture et envoi des séances, ADR 0010 et 0012). Reste inerte tant que le projet n'est pas configuré.
- **class-variance-authority** : Variantes de composants UI typées.
- **cn** : Utilitaire `cn()` de `src/lib/utils.ts` (clsx + tailwind-merge) pour composer les classes Tailwind.
- **dexie** : Accès à IndexedDB, stockage local des séances derrière `WorkoutRepository` (ADR 0004).
- **lucide-react** : Icônes.
- **next** : Framework (App Router, rendu serveur/statique, routing fichier).
- **react** : Bibliothèque UI.
- **react-dom** : Rendu DOM de React.
- **shadcn** : CLI et utilitaires runtime du code généré dans `src/components/ui/`.
- **tw-animate-css** : Animations Tailwind utilitaires, dépendance du thème shadcn.
- **zod** : Validation des sauvegardes JSON importées (`src/lib/import-export/backup.ts`), entrée non fiable.

## `devDependencies`

- **@axe-core/playwright** : Audit d'accessibilité automatisé dans les tests e2e.
- **@electric-sql/pglite** : Postgres en mémoire (WebAssembly) : applique les migrations Supabase sous Vitest, sans Docker (`src/test/supabase-database.ts`), pour tester la sécurité par ligne et les règles d'accès.
- **@next/env** : Charge les fichiers `.env*` comme Next dans `playwright.config.ts`, pour que les specs voient la configuration de l'application testée (ADR 0041). Même version que `next`.
- **@playwright/test** : Tests end-to-end dans un vrai navigateur.
- **@serwist/turbopack** : Génère et sert le service worker hors ligne au build (`src/app/serwist/[path]`) et l'enregistre côté client (ADR 0009).
- **@tailwindcss/postcss** : Intégration PostCSS de Tailwind v4.
- **@testing-library/dom** : Requêtes DOM de Testing Library (peer de `@testing-library/react`).
- **@testing-library/jest-dom** : Matchers DOM (`toBeInTheDocument`, …).
- **@testing-library/react** : Tests de composants centrés utilisateur.
- **@testing-library/user-event** : Simulation réaliste des interactions utilisateur.
- **@types/node** : Types Node.js.
- **@types/react** : Types React.
- **@types/react-dom** : Types React DOM.
- **@vitejs/plugin-react** : Transformation JSX/React pour Vitest.
- **@vitest/coverage-v8** : Rapport de couverture (`test:coverage`).
- **axe-core** : Moteur d'audit d'accessibilité, utilisé dans les tests Vitest (`test/a11y.ts`).
- **babel-plugin-react-compiler** : React Compiler : mémoïsation automatique des composants.
- **esbuild** : Compile le service worker (`src/sw/sw.ts`) pour `@serwist/turbopack`. Ses scripts d'installation sont désactivés dans `pnpm-workspace.yaml` : le binaire vient du paquet de plateforme.
- **eslint** : Lint, flat config native.
- **eslint-config-next** : Règles `next/core-web-vitals` + `next/typescript`.
- **eslint-plugin-jsx-a11y** : Règles d'accessibilité JSX (config strict), voir `.claude/kit/a11y.md`.
- **fake-indexeddb** : IndexedDB simulé en mémoire pour tester `DexieWorkoutRepository` sous Vitest.
- **husky** : Hooks git (`pre-commit`).
- **jsdom** : Environnement DOM pour Vitest.
- **lint-staged** : Lance Prettier/ESLint sur les seuls fichiers stagés.
- **prettier** : Formatage.
- **prettier-plugin-tailwindcss** : Tri automatique des classes Tailwind.
- **supabase** : CLI Supabase v3, version exacte et stable seulement (tag npm `latest`, jamais `beta` ni `next`, ADR 0048), montée par sa propre PR Dependabot (module `supabase` du kit, ADR 0049) : base locale jetable pour le développement et les e2e (`pnpm db:start`, ADR 0041), migrations, types générés depuis la base locale. Une commande vers le projet hébergé porte `--remote` et se lance à la main (`docs/supabase.md`).
- **serwist** : Moteur du service worker (précache, stratégies de cache, repli hors ligne), embarqué dans `src/sw/sw.ts`.
- **tailwindcss** : Tailwind CSS v4 (tokens `@theme` dans `globals.css`, pas de `tailwind.config.js`).
- **typescript** : TypeScript strict, voir `tsconfig.json`.
- **vitest** : Runner de tests unitaires et de composants.
