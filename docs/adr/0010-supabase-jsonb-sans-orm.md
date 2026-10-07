# 0010 — Synchro Supabase : séance en JSONB, `supabase-js` sans ORM

**Statut** : Acceptée

## Contexte

L'ADR [0007](0007-synchro-supabase-differee.md) a reporté la synchro et fixé l'intention : Supabase,
compte optionnel, « la plus récente gagne » sur `updatedAt`. Il reste à choisir la forme des
données, la manière d'y accéder, et où se résolvent les conflits. L'application est une SPA qui
parle à Supabase depuis le navigateur, sans serveur à nous, et le stockage local reste la source de
vérité ([0004](0004-offline-first-repository.md)).

## Décision

- **Une séance = une ligne.** Table `workouts` : le document complet (`Workout` du domaine) dans une
  colonne `data` JSONB, et autour de lui les colonnes qui servent à l'indexer et à synchroniser
  (`user_id`, `id`, `date`, `created_at`, `updated_at`, `deleted_at`, `synced_at`). La clé primaire
  est `(user_id, id)` : deux comptes peuvent avoir le même identifiant de séance sans se gêner. Des
  tables normalisées (séances, éléments, séries) ne se justifieraient que pour des statistiques
  croisées entre séries, hors périmètre : ce sera un nouvel ADR si le besoin apparaît.
- **Pas d'ORM** : l'accès se fait par `supabase-js` depuis le navigateur, derrière
  `SupabaseWorkoutRepository`, avec des types générés depuis la base. Un ORM (Prisma, Drizzle) ouvre
  une connexion Postgres directe : il exigerait un serveur intermédiaire et des identifiants
  privilégiés qui contournent la sécurité par ligne, laquelle est justement la protection des
  données dans ce modèle. À reconsidérer s'il apparaît de la logique serveur.
- **Le schéma est du SQL versionné** (`supabase/migrations`), appliqué par la CLI Supabase, et testé
  sur un vrai Postgres (PGlite) : les règles d'accès ne se vérifient pas en lisant du SQL.
- **Sécurité par ligne (RLS)** sur chaque opération : un compte ne voit, n'écrit et ne supprime que
  ses séances. Aucun droit pour un visiteur non connecté. La clé `service_role` n'est jamais utilisée
  côté application ; la clé publique « anon » est protégée par la RLS.
- **Les conflits se résolvent aussi côté serveur**, par un déclencheur : une écriture n'est appliquée
  que si son `updated_at` est strictement plus récent que celui de la ligne, quel que soit le client.
  Les colonnes et le document ne peuvent pas se contredire (contrainte `CHECK`) : `updated_at`, qui
  départage les conflits, est toujours celui du document.
- **La lecture incrémentale ne se fie pas aux horloges des appareils** : `synced_at` est posé par le
  serveur à chaque écriture appliquée, et sert de curseur (« ce qui a changé depuis mon dernier
  passage »). Comme l'heure d'une transaction n'est pas celle de sa validation, la lecture reprend
  quelques secondes avant le curseur ; l'écriture locale `saveIfNewer` rend ce recouvrement sans effet.
- Les suppressions sont logiques (`deleted_at`) pour que les autres appareils apprennent la
  suppression ; la suppression définitive est réservée à la purge d'un compte, et supprimer le compte
  supprime ses séances (`ON DELETE CASCADE`).
- Le **fournisseur d'authentification** n'est pas tranché ici : le schéma ne dépend que de
  `auth.uid()`. Il fera l'objet d'une décision à part avant l'interface du compte.

## Conséquences

Le domaine, le format de sauvegarde et le repository Dexie ne changent pas : le document stocké est
celui qui existe déjà. La synchro travaille séance par séance : deux appareils qui modifient la même
séance hors ligne se départagent sur l'horloge de l'appareil, et la plus ancienne modification est
perdue (compromis déjà accepté par l'ADR 0007) ; une horloge très fausse peut donc écraser à tort.
Les requêtes dans le contenu d'une séance (par exercice, par poids) passeront par des opérateurs
JSONB et leurs index, moins confortables que des colonnes. Une migration s'applique soit à la main par
quelqu'un qui détient les accès au projet, soit automatiquement à la fusion sur la branche de
production si l'intégration GitHub de Supabase est configurée avec « Deploy to production » : dans ce
cas, fusionner une pull request qui contient une migration la déploie (voir `docs/supabase.md`).
