@AGENTS.md

# CLAUDE.md

Guidance pour Claude Code dans ce repo. Les conventions génériques (commandes, qualité, tests,
workflow GitHub) viennent de claude-kit et sont importées en bas de ce fichier ; ce qui suit est
propre au projet.

## Projet

Workout Manager : application de suivi d'entraînements (séances, exercices, séries), pensée
**mobile-first** et **offline-first** : l'app doit être pleinement utilisable sans réseau (salle de
sport), les données vivent d'abord sur l'appareil et se synchronisent ensuite. Déploiement : Vercel.
Maquette de départ : `docs/mockups/session.html` (écran de séance).

## Architecture

- `src/app/` : routes App Router. `src/components/ui/` : composants shadcn (Base UI).
- Conception mobile d'abord (styles de base = mobile, `sm:`/`md:` pour élargir), cibles tactiles
  d'au moins 44 px.
- Offline-first : l'état local (stockage sur l'appareil, service worker) est la source de vérité de
  l'UI ; le réseau n'est qu'une synchronisation différée. Choix techniques à consigner en ADR.
- Supabase : en local, toujours la base locale jetable (`pnpm db:start`, `.env.development.local`),
  jamais la production (ADR 0041 et 0049, `docs/supabase.md`). Un e2e qui a besoin de la base porte
  l'étiquette `@supabase` et refuse de tourner contre une base non locale.
- CLI Supabase v3 (ADR 0048) : ce checkout est lié au projet de production. Un agent ne lance
  jamais de commande `--remote` (ni `--linked`, `--project-ref`, `--db-url`), ni `--yes`, ni
  `config push`, `functions deploy` ou `secrets set` : une commande vers la production se donne à
  l'utilisateur, qui la lance lui-même. Sans cible, `db push` vise la base locale : ne jamais en
  conclure que la production est migrée.

<!-- BEGIN:claude-kit -->

@.claude/kit/core.md
@.claude/kit/tailwind-shadcn.md
@.claude/kit/eslint.md
@.claude/kit/prettier.md
@.claude/kit/husky.md
@.claude/kit/vitest.md
@.claude/kit/playwright.md
@.claude/kit/a11y.md
@.claude/kit/supabase.md
@.claude/kit/docs-adr.md
@.claude/kit/github-ci.md
@.claude/kit/vercel-check.md
@.claude/kit/dependabot.md
@.claude/kit/github-workflow.md
<!-- END:claude-kit -->
