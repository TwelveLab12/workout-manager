# 0048 — CLI Supabase v3 : la cible distante est toujours explicite

**Statut** : Acceptée. Complète [0041](0041-tests-sur-supabase-local.md) : la CLI reste une
devDependency en version figée, désormais en v3 (#164).

## Contexte

La v3 de la CLI Supabase inverse la cible par défaut. `db push`, `gen types` et `migration list`
visent la base locale ; l'option `--remote` vise le projet hébergé. Ce checkout est lié au projet de
production (`supabase link`). En 3.1.0, `db push` sans option y vise la base locale, réussit
(« Local database is up to date ») et peut laisser croire la production migrée.

Le reste de la v3 aide. Aucune variable d'environnement ne rend une commande distante : seule
l'option le fait, et la CLI ne bascule jamais d'elle-même entre local et distant. Une commande qui
modifie un projet hébergé demande confirmation, avec Non par défaut. En CI ou lancée par un agent,
elle échoue sans `--yes`.

Deux points restent à surveiller. `config push`, `functions deploy` et `secrets set` visent
toujours le projet lié, et `config push` y enverrait la configuration locale (`site_url` en
localhost). Par ailleurs, les variables `SUPABASE_*` l'emportent désormais sur `config.toml`, y
compris celles des fichiers `.env` et `.env.local` du projet, que la CLI lit.

## Décision

- **Cible distante toujours explicite.** Une commande qui vise le projet hébergé porte `--remote`.
  Elle se lance à la main, dans un terminal, par une personne qui lit la ligne `Target:` et répond
  elle-même à la confirmation. Aucun script `db:*`, aucun workflow, aucun agent ne vise le projet
  hébergé.
- **Aucun `--yes` dans le dépôt** (documentation, scripts, CI) : la confirmation est le
  garde-fou.
- **Migrer la production** : par l'intégration GitHub de Supabase, voie principale ; à la main, par
  `migration list --remote` puis `db push --remote`. **Jamais `config push`** : `config.toml`
  décrit la base locale, et les réglages hébergés se font dans le tableau de bord.
- **Types générés depuis la base locale** : `gen types typescript` sans cible, après
  `pnpm db:start`. Cette base applique les migrations du dépôt, sans lien ni accès à la production.
  `--remote` ne sert qu'à comparer.
- **Aucune variable `SUPABASE_*` destinée à la CLI** dans les fichiers `.env*` ni dans la CI. Elles
  changeraient la base locale sans que `config.toml` le montre. Les variables de l'application
  (`NEXT_PUBLIC_SUPABASE_*`, ou `SUPABASE_URL` et `SUPABASE_ANON_KEY`) ne correspondent à aucune
  clé de la CLI.
- **Versions stables seulement** pour la CLI : une version sans suffixe de préversion, publiée sous
  le tag npm `latest` au moment du choix (`pnpm view supabase dist-tags`). Jamais `beta` ni `next`.
  La version reste exacte dans `package.json` (0041) ; c'est aujourd'hui la 3.1.0.

## Conséquences

Une commande documentée ne peut plus viser la mauvaise base sans le dire : sans `--remote`, elle
reste locale ; avec, elle demande confirmation. La migration à la main ne s'automatise pas, et c'est
voulu : l'intégration GitHub couvre l'automatisme. Faute de `--yes`, un agent ne peut pas modifier
la production.

Le workflow « E2E Supabase » ne change pas sur le fond. Il échoue désormais si la base locale ne
fournit pas d'URL ou de clé, pour qu'un vert prouve que les tests `@supabase` ont tourné.

Le module `supabase` du kit (TwelveLab12/claude-kit#57) reprendra ces règles. Un garde automatique
contre les préversions, pour toutes les dépendances directes, relève du kit
(TwelveLab12/claude-kit#65).
