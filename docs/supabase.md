# Supabase

La synchro des séances (ADR [0007](adr/0007-synchro-supabase-differee.md) et
[0010](adr/0010-supabase-jsonb-sans-orm.md)) s'appuie sur un projet Supabase. **Rien n'est appliqué
automatiquement** : la base se prépare une fois, à la main, par quelqu'un qui a accès au projet. Tant
que ce n'est pas fait, l'application fonctionne comme avant, entièrement en local.

## Ce qui est dans le dépôt

- `supabase/migrations/` : le schéma (table `workouts`, contraintes, sécurité par ligne, déclencheur
  « la plus récente gagne »). Chaque fichier est appliqué une fois, dans l'ordre. Ne jamais modifier
  une migration déjà appliquée : en ajouter une nouvelle.
- `supabase/config.toml` : configuration de la CLI Supabase.
- `src/lib/supabase/workouts-schema.test.ts` : teste la migration sur un Postgres en mémoire
  (PGlite), avec des rôles et `auth.uid()` simulés. Lancé par `pnpm test`, sans Docker ni compte.

## Créer le projet

1. Sur [supabase.com](https://supabase.com), créer un projet. **Région : Europe** (Paris ou
   Francfort), ce sont des données personnelles.
2. Noter l'identifiant du projet (la « project ref », dans l'URL du tableau de bord).

## Appliquer la migration

Depuis la racine du dépôt, avec la CLI (aucune installation : `pnpm dlx`) :

```bash
pnpm dlx supabase@latest login
pnpm dlx supabase@latest link --project-ref <project-ref>
pnpm dlx supabase@latest db push
```

`login` ouvre le navigateur ; `link` et `db push` demandent le mot de passe de la base, saisi dans
le terminal. **Ne jamais coller ce mot de passe, ni la clé `service_role`, dans le dépôt, une issue
ou une conversation.**

## Variables d'environnement

L'application n'a besoin que de deux valeurs, **publiques par conception** (la sécurité repose sur
les politiques RLS, pas sur le secret de ces valeurs), à renseigner dans Vercel (Settings ›
Environment Variables) et dans un fichier `.env.local` non versionné :

| Variable                        | Valeur                                                  |
| ------------------------------- | ------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`      | URL du projet (Settings › API)                          |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | clé `anon` / « publishable » du projet (Settings › API) |

La clé `service_role` ne doit apparaître nulle part dans l'application.

## Vérifier

Dans le tableau de bord (Table Editor), la table `workouts` doit afficher « RLS enabled ». Dans
l'éditeur SQL : `select policyname, cmd from pg_policies where tablename = 'workouts';` doit
renvoyer quatre politiques (select, insert, update, delete).
