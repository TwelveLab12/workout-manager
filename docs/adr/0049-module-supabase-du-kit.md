# 0049 — Le module supabase du kit remplace le pilote

**Statut** : Acceptée. Remplace le pilote de [0041](0041-tests-sur-supabase-local.md) (workflow
propre au projet et valeurs locales dans `.env.local`). Le reste de 0041 et
[0048](0048-cli-supabase-v3-cible-explicite.md) reste valable (#265).

## Contexte

Le pilote de 0041 testait l'application sur un Supabase local par un workflow propre au projet,
`e2e-supabase.yml`, parce que `ci.yml` est géré par claude-kit. Le kit l'a repris dans son module
`supabase` (0.17.0, TwelveLab12/claude-kit#57) : CLI en version exacte, scripts `db:*`, test de
sécurité par ligne sous PGlite, job `supabase` dans `ci.yml`. Garder le pilote doublerait ce job
et creuserait l'écart avec le kit à chaque sync.

Le kit 0.17.3 (TwelveLab12/claude-kit#102) a aussi constaté que les ports de la CLI (54320 à 54329)
tombent dans la plage où Linux choisit les ports des connexions sortantes (32768 à 60999) : la base
locale échoue alors au hasard au démarrage (`address already in use`), en CI comme sur le poste.

Enfin, Supabase, la CLI (`PUBLISHABLE_KEY` de `supabase status -o env`) et le kit nomment
désormais la clé publique « publishable » (`sb_publishable_…`) ; le projet gardait l'ancien nom.

## Décision

- **Module `supabase` du kit** (`/claude-kit:sync +supabase`) : règle `.claude/kit/supabase.md`,
  job `supabase` de `ci.yml` (types de la base à jour, puis e2e `@supabase` sur un build qui vise la
  base locale), `src/test/supabase-rls.test.ts`, `src/test/supabase-ports.test.ts` et
  `e2e/supabase.spec.ts`. `e2e-supabase.yml` est retiré.
- **Fichiers du projet repris du kit à la main** : `supabase/config.toml` garde sa configuration
  (services coupés, redirections de l'auth) avec les ports du kit, ceux de la CLI moins 30000
  (24320 à 24329), tous sous 32768 ; `src/test/supabase-database.ts` prend la version du kit
  (identité lue dans `request.jwt.claims`, comme Supabase), plus le `reset()` du projet.
- **Clé publique sous son nouveau nom** : `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, ou
  `SUPABASE_PUBLISHABLE_KEY` sans préfixe (avertissement de Vercel, voir `docs/supabase.md`).
  L'ancien nom n'est plus lu, sans période de transition.
- **Valeurs de `pnpm dev` dans `.env.development.local`**, plus dans `.env.local` : `next build` lit
  `.env.local`, et `test:e2e:ci` doit tester la même application que le job `build` de la CI.
- **CLI à la version exacte de `package.json`** (3.7.0 à cette date) : chaque montée a sa propre PR
  Dependabot, testée par le job `supabase`.
- **Après le merge**, `main` est protégée : checks `build` et `supabase` obligatoires.

## Conséquences

Un seul job démarre Supabase, maintenu par le kit, et les règles de 0048 vivent dans sa règle. Les
ports sont ceux de tous les projets du kit : deux bases locales ne tournent en même temps que si
l'une décale les siens (dnd-character-manager est en 2433x).

Le renommage de la clé demande de changer les variables Vercel à la main. Avec l'URL seule, le build
s'arrête (configuration incomplète) : la variable au nouveau nom doit exister avant le déploiement.
En local, `pnpm test:e2e:ci` teste désormais l'application sans Supabase, comme le job `build` ;
rejouer le job `supabase` passe par la commande de `docs/supabase.md`. Chaque checkout déplace ses
valeurs locales dans `.env.development.local`, avec l'URL sur le port 24321.
