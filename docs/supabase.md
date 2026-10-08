# Supabase

La synchro des séances (ADR [0007](adr/0007-synchro-supabase-differee.md) et
[0010](adr/0010-supabase-jsonb-sans-orm.md)) s'appuie sur un projet Supabase. Tant que la
migration n'est pas appliquée à un projet, l'application fonctionne comme avant, entièrement en
local. Elle s'applique soit par l'intégration GitHub de Supabase, soit à la main (voir plus bas).

## Ce qui est dans le dépôt

- `supabase/migrations/` : le schéma (table `workouts`, contraintes, sécurité par ligne, déclencheur
  « la plus récente gagne »). Chaque fichier est appliqué une fois, dans l'ordre. Ne jamais modifier
  une migration déjà appliquée : en ajouter une nouvelle.
- `supabase/config.toml` : configuration de la CLI Supabase.
- `src/lib/supabase/workouts-schema.test.ts` : teste la migration sur un Postgres en mémoire
  (PGlite), avec des rôles et `auth.uid()` simulés. Lancé par `pnpm test`, sans Docker ni compte.

## Créer le projet

1. Sur [supabase.com](https://supabase.com), créer un projet. **Région : Europe** (Paris de préférence
   si elle est proposée), ce sont des données personnelles.
2. Noter l'identifiant du projet (la « project ref », dans l'URL du tableau de bord).
3. Mettre le mot de passe de la base dans un gestionnaire de mots de passe : il ne s'affiche plus
   ensuite.

### Réglages de sécurité à la création

| Réglage                         | Valeur      | Pourquoi                                                                                                                                                                                                      |
| ------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Enable Data API                 | **coché**   | `supabase-js` passe par cette API : sans elle, l'application ne peut ni lire ni écrire.                                                                                                                       |
| Automatically expose new tables | **décoché** | Aucune table n'est accessible tant que sa migration n'écrit pas ses droits. Les migrations du dépôt le font (`grant` / `revoke` explicites). Le fichier `supabase/config.toml` reproduit ce réglage en local. |
| Enable automatic RLS            | **coché**   | Filet de sécurité : une table créée dans `public` sans sécurité par ligne se la voit activer, et une table sans politique refuse tout.                                                                        |

## Appliquer la migration

Il y a deux façons, à ne pas cumuler sans y penser.

### Avec l'intégration GitHub de Supabase

Dans le tableau de bord : Project Settings › Integrations › GitHub, relier le dépôt, **Working
directory** à la racine du dépôt (le dossier qui contient `supabase/`). Avec l'option
**Deploy to production** activée, tout envoi ou fusion sur la branche de production applique
automatiquement les **nouvelles migrations** de `supabase/migrations` à la base : fusionner une pull
request qui ajoute une migration la déploie. Sans cette option, rien n'est appliqué.

Cette intégration n'applique que les migrations (et les fonctions edge et le stockage déclarés dans
`config.toml`) : les autres réglages du fichier (API, authentification) sont ignorés, ils se règlent
dans le tableau de bord.

### À la main, avec la CLI

Depuis la racine du dépôt (aucune installation : `pnpm dlx`) :

```bash
pnpm dlx supabase@latest login
pnpm dlx supabase@latest link --project-ref <project-ref>
pnpm dlx supabase@latest db push
```

`login` ouvre le navigateur ; `link` et `db push` demandent le mot de passe de la base, saisi dans
le terminal. **Ne jamais coller ce mot de passe, ni la clé `service_role`, dans le dépôt, une issue
ou une conversation.**

Dans les deux cas, une migration déjà appliquée ne se modifie jamais : on en ajoute une nouvelle.

## Authentification (lien magique)

La connexion se fait par un lien envoyé par e-mail (ADR [0013](adr/0013-compte-lien-magique.md)).
Dans le tableau de bord : **Authentication › URL Configuration**.

| Réglage           | Valeur                                                                                       |
| ----------------- | -------------------------------------------------------------------------------------------- |
| **Site URL**      | `https://workout.brunoschvartz.dev`                                                          |
| **Redirect URLs** | `https://workout.brunoschvartz.dev/**` et, pour le développement, `http://localhost:3000/**` |

Le lien reçu ramène sur `/compte`. Si l'adresse d'origine n'est pas dans **Redirect URLs**, Supabase ne
refuse pas : il se rabat sur la **Site URL**. Un lien qui ouvre `localhost:3000` (ou un autre domaine
que celui attendu) veut donc dire « Redirect URLs » incomplète ou Site URL mal réglée.

Les aperçus de Vercel ont une adresse par déploiement : ajouter le motif
`https://*-<équipe>.vercel.app/**` (ici `https://*-bs-ch-vartz.vercel.app/**`) pour pouvoir s'y connecter.

**Authentication › Sign In / Providers** : laisser **Email** activé. Les autres fournisseurs (Google)
viennent avec leur propre ticket.

### Limites d'envoi des liens

Trois limites distinctes donnent des refus qui se ressemblent :

| Limite                  | Valeur (à vérifier dans Authentication › Rate Limits)           | Message de l'application                                        |
| ----------------------- | --------------------------------------------------------------- | --------------------------------------------------------------- |
| Délai par adresse       | 1 lien par minute pour une même adresse                         | « Un lien vient d'être demandé… Attends encore N s » (décompte) |
| E-mails du projet       | 2 par heure avec l'expéditeur par défaut, 30 avec un SMTP perso | « La limite d'envoi d'e-mails est atteinte… »                   |
| Requêtes par adresse IP | 30 par tranche de 5 minutes                                     | « La limite d'envoi d'e-mails est atteinte… »                   |

L'expéditeur par défaut ne sert qu'à essayer : il n'envoie qu'aux membres de l'équipe du projet et
plafonne le projet entier. Pour un usage régulier, utiliser un SMTP personnel (section suivante). Le
message reçu est modifiable (Authentication › Email Templates).

### Expéditeur personnel : Resend

Le projet envoie ses liens de connexion par [Resend](https://resend.com), depuis
`noreply@brunoschvartz.dev`. Aucun code de l'application n'est concerné : c'est Supabase qui envoie,
en SMTP. Le paquet `resend` n'est donc pas une dépendance.

**1. Domaine, dans Resend (Domains › Add Domain)**

| Réglage            | Valeur                                                                                                        |
| ------------------ | ------------------------------------------------------------------------------------------------------------- |
| Name               | `brunoschvartz.dev`                                                                                           |
| Region             | Ireland (`eu-west-1`), proche des utilisateurs, côté RGPD                                                     |
| Custom Return-Path | `send` (valeur par défaut : le SPF et le MX de Resend vivent sur `send.`, le domaine racine n'est pas touché) |
| Tracking           | suivi des clics **et** des ouvertures désactivés (voir ci-dessous)                                            |

Le suivi des clics réécrit chaque lien par une adresse intermédiaire : il peut casser un lien magique
ou le faire classer en indésirable. Le suivi des ouvertures est peu fiable et sans intérêt ici.

Les enregistrements DNS (DKIM, SPF et MX sur `send`, DMARC facultatif) sont créés par la configuration
automatique de Resend, branchée sur Cloudflare, qui gère les DNS du domaine. Le domaine doit afficher
**Verified** avant tout envoi. Ne pas ajouter de MX sur le domaine racine.

**2. SMTP, dans Supabase (Authentication › Emails › SMTP Settings)** : activer _Enable custom SMTP_.

| Champ                     | Valeur                                                             |
| ------------------------- | ------------------------------------------------------------------ |
| Sender email address      | `noreply@brunoschvartz.dev`                                        |
| Sender name               | `Workout Manager`                                                  |
| Host                      | `smtp.resend.com`                                                  |
| Port number               | `465`                                                              |
| Minimum interval per user | `60` secondes                                                      |
| Username                  | `resend`                                                           |
| Password                  | une clé d'API Resend (Resend › API keys), collée **ici seulement** |

La clé d'API est un secret : elle ne va ni dans le dépôt, ni dans `.env.local`, ni dans Vercel (rien dans
l'application ne la lit). Une clé limitée à l'envoi (_Sending access_) et restreinte au domaine suffit ;
en cas de fuite, la révoquer dans Resend et coller la nouvelle dans Supabase.

**3. Limite horaire** : avec un SMTP personnel, Supabase retient 30 e-mails par heure pour le projet.
Authentication › Rate Limits permet de la relever ; le plan gratuit de Resend borne de toute façon
l'envoi (vérifier le quota actuel sur la page tarifs de Resend).

**4. Vérifier** : demander un lien depuis `/compte` avec sa propre adresse (pas un alias `+1`). S'il
n'arrive pas, lire Resend › Logs (le message est-il parti ?) puis Supabase › Authentication › Audit Logs
(l'envoi a-t-il été tenté ?). Un lien reçu doit ouvrir `https://workout.brunoschvartz.dev/compte` et
connecter, sans passer par une adresse de suivi.

**Ne pas contourner la limite avec un alias** (`nom+1@exemple.fr`) : c'est une autre adresse pour
Supabase, donc un **autre compte**, vide, sans les séances du premier. Un compte créé ainsi par erreur se
supprime dans Authentication › Users.

## Variables d'environnement

L'application n'a besoin que de deux valeurs, **publiques par conception** (la sécurité repose sur
les politiques RLS, pas sur le secret de ces valeurs) :

| Valeur           | Noms acceptés                                          | Où la trouver                                                                                                                        |
| ---------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| URL du projet    | `SUPABASE_URL` ou `NEXT_PUBLIC_SUPABASE_URL`           | Page d'accueil du projet, sous son nom (bouton **Copy**)                                                                             |
| Clé **publique** | `SUPABASE_ANON_KEY` ou `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Tuile **API Keys** de la page d'accueil, ou Project Settings › **API Keys** : clé **Publishable** (`sb_publishable_…`) ou clé `anon` |

**Pourquoi deux noms.** Next n'envoie au navigateur que les variables préfixées `NEXT_PUBLIC_`, et
Vercel affiche un avertissement sur ce préfixe quand le nom contient « KEY » (prudence par défaut : un
secret ainsi nommé serait exposé). Ici la clé est publique, mais pour ne pas avoir à passer outre
l'avertissement, `next.config.ts` accepte les noms **sans préfixe** et les expose lui-même sous les noms
que lit le code (`src/lib/supabase/public-env.ts`). Les deux écritures marchent ; si les deux existent,
celle avec préfixe l'emporte. **Seules ces deux valeurs sont exposées**, jamais une autre variable.

**Ne jamais mettre dans ces variables, ni nulle part dans l'application, le dépôt, Vercel ou une
conversation, la clé « Secret » (`sb_secret_…`) ou `service_role`** : elle contourne toute la sécurité par
ligne.

### Dans Vercel

Projet `workout-manager` › **Settings** › **Environment Variables** : ajouter les deux variables pour
**Production** et, si on veut tester la synchro sur les aperçus de pull request, **Preview**. Elles sont
intégrées au code **au moment du build** : après les avoir ajoutées ou modifiées, **redéployer** pour
qu'elles prennent effet. Une variable marquée « sensitive » reste utilisable au build.

### En local

Les mettre dans un fichier `.env.local` à la racine du dépôt (ignoré par git), mêmes noms, mêmes
valeurs.

Sans ces deux variables, l'application reste entièrement locale : le client Supabase vaut `null`, la
page `/compte` explique que la synchronisation est indisponible et aucune synchro n'est tentée, sans
erreur.

## Types de la base

`src/lib/supabase/database.types.ts` est écrit à la main d'après la migration, dans la forme que
produit la CLI. Une fois le projet lié (`link`), le régénérer et faire relire le diff :

```bash
pnpm dlx supabase@latest gen types typescript --linked > src/lib/supabase/database.types.ts
pnpm exec prettier --write src/lib/supabase/database.types.ts
```

## Vérifier

- Page d'accueil du projet : **Last migration** doit afficher la migration appliquée
  (`20261007190000`), et non « No migrations ».
- Table Editor : la table `workouts` doit afficher « RLS enabled ».
- Éditeur SQL : `select policyname, cmd from pg_policies where tablename = 'workouts';` doit
  renvoyer quatre politiques (select, insert, update, delete).
