# Supabase

La synchro des séances (ADR [0007](adr/0007-synchro-supabase-differee.md) et
[0010](adr/0010-supabase-jsonb-sans-orm.md)) s'appuie sur un projet Supabase. Tant que la
migration n'est pas appliquée à un projet, l'application fonctionne comme avant, entièrement en
local. Elle s'applique soit par l'intégration GitHub de Supabase, soit à la main (voir plus bas).

## Ce qui est dans le dépôt

- `supabase/migrations/` : le schéma (tables du schéma `public`, contraintes, sécurité par ligne,
  déclencheurs « la plus récente gagne »). Chaque fichier est appliqué une fois, dans l'ordre. Ne jamais modifier
  une migration déjà appliquée : en ajouter une nouvelle.
- `supabase/config.toml` : configuration de la CLI Supabase et de la base locale (services inutiles
  désactivés, URLs de redirection de `localhost:3000`, ports sous 32768). Ses ports sont ceux de la
  CLI moins 30000 (API 24321, base 24322, Studio 24323, boîte mail 24324) :
  `src/test/supabase-ports.test.ts` fait échouer `pnpm test` si l'un d'eux passe à 32768 ou plus,
  la plage où Linux choisit les ports des connexions sortantes.
- `src/test/supabase-database.ts` : un Postgres en mémoire (PGlite) équipé comme Supabase (rôles,
  `auth.uid()` lu dans les claims du JWT), puis les migrations du dépôt. Il sert à
  `src/test/supabase-rls.test.ts`, qui échoue si une table de `public` n'a pas la sécurité par
  ligne, et à `src/lib/supabase/workouts-schema.test.ts` et `library-schema.test.ts`, qui testent
  les politiques, les déclencheurs et les contraintes de forme. Lancés par `pnpm test`, sans Docker
  ni compte. PGlite embarque sa propre version de Postgres, fixée par `@electric-sql/pglite` et
  parfois plus récente que celle de Supabase (`major_version` de `supabase/config.toml`) : une
  migration qui passe ici peut échouer sur Supabase. Le job `supabase` de `ci.yml`, qui applique les
  migrations sur un vrai Supabase local (ADR [0041](adr/0041-tests-sur-supabase-local.md)), fait foi.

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

Depuis la racine du dépôt, à la main, dans un terminal. La CLI est une devDependency en version
figée (ADR [0048](adr/0048-cli-supabase-v3-cible-explicite.md)). Aucun script, aucun workflow,
aucun agent ne lance ces commandes. `pnpm exec supabase --version` doit afficher une 3.x : en v2,
`db push` visait par défaut le projet lié.

```bash
pnpm exec supabase login
pnpm exec supabase link --project-ref <project-ref>
pnpm exec supabase migration list --remote   # migrations du dépôt face à celles de la production
pnpm exec supabase db push --remote          # applique celles qui manquent, après confirmation
```

> **Sans `--remote`, la production n'est pas migrée.** Depuis la v3, `db push` vise la base
> **locale** par défaut, même dans un dépôt lié. Il réussit (« Local database is up to date ») et
> rien ne signale d'erreur. Toujours écrire `--remote`.

Avant de répondre à la question de `db push --remote`, lire la ligne `Target:` qu'affiche la CLI :
elle doit nommer le projet de production, et non `local stack`. Entrée vaut « Non ». Après le push,
contrôler le résultat : relancer `migration list --remote`, ou suivre la section « Vérifier » plus
bas.

`login` ouvre le navigateur. Si la CLI demande le mot de passe de la base, le saisir dans le
terminal. **Ne jamais coller ce mot de passe, ni la clé `service_role`, dans le dépôt, une issue
ou une conversation.**

Ce qui ne se fait jamais :

- **`--yes`** : il saute la confirmation, qui est le garde-fou. Aucune commande du dépôt
  (documentation, scripts, CI) ne le porte.
- **`config push`** : il vise le projet lié et y enverrait `supabase/config.toml`, qui décrit la
  base **locale** (`site_url` en `localhost`). Les réglages du projet hébergé se font dans le
  tableau de bord.
- `functions deploy` et `secrets set` visent aussi le projet lié par défaut. Le projet ne s'en sert
  pas.

Dans les deux cas, une migration déjà appliquée ne se modifie jamais : on en ajoute une nouvelle.

## Authentification (lien magique)

La connexion se fait par un lien envoyé par e-mail (ADR [0013](adr/0013-compte-lien-magique.md)).
Dans le tableau de bord : **Authentication › URL Configuration**.

| Réglage           | Valeur                                                                                       |
| ----------------- | -------------------------------------------------------------------------------------------- |
| **Site URL**      | `https://workout.brunoschvartz.dev`                                                          |
| **Redirect URLs** | `https://workout.brunoschvartz.dev/**` et, pour le développement, `http://localhost:3000/**` |

Le lien reçu ramène sur `/reglages` (anciennement `/compte`, qui y redirige : un lien envoyé avant le
changement marche encore, ADR [0042](adr/0042-page-reglages.md) et [0043](adr/0043-renommer-une-route.md)). Si l'adresse d'origine n'est pas dans **Redirect URLs**, Supabase ne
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

La clé d'API est un secret : elle ne va ni dans le dépôt, ni dans un fichier `.env*`, ni dans Vercel
(rien dans l'application ne la lit). Une clé limitée à l'envoi (_Sending access_) et restreinte au domaine suffit ;
en cas de fuite, la révoquer dans Resend et coller la nouvelle dans Supabase.

**3. Limite horaire** : avec un SMTP personnel, Supabase retient 30 e-mails par heure pour le projet.
Authentication › Rate Limits permet de la relever ; le plan gratuit de Resend borne de toute façon
l'envoi (vérifier le quota actuel sur la page tarifs de Resend).

**4. Vérifier** : demander un lien depuis `/reglages` avec sa propre adresse (pas un alias `+1`). S'il
n'arrive pas, lire Resend › Logs (le message est-il parti ?) puis Supabase › Authentication › Audit Logs
(l'envoi a-t-il été tenté ?). Un lien reçu doit ouvrir `https://workout.brunoschvartz.dev/reglages` et
connecter, sans passer par une adresse de suivi.

### Remise en boîte de réception

Un domaine d'envoi neuf n'a pas de réputation : les premiers liens peuvent arriver dans les courriers
indésirables. Ce qui aide, par ordre d'effet :

- **Authentification** : SPF et DKIM valides (créés par Resend) et un enregistrement **DMARC**. Dans
  Cloudflare, un TXT sur `_dmarc` avec `v=DMARC1; p=none; rua=mailto:<adresse>` suffit pour commencer
  (`p=none` ne bloque rien). Pour contrôler un message reçu : Gmail › ⋮ › « Afficher l'original », et lire
  SPF, DKIM et DMARC (PASS attendu).
- **Contenu** : le modèle par défaut de Supabase est court, en anglais, sans contexte. Les deux modèles
  ci-dessous disent qui écrit, pourquoi, et ce qu'il faut faire si l'on n'est pas à l'origine de la
  demande.
- **Usage** : marquer un premier message « Pas un spam » apprend à la boîte de réception ; éviter les
  envois de test en rafale vers la même adresse.
- Le lien pointe vers le domaine de Supabase (`…supabase.co`), différent de celui de l'expéditeur. Cela
  pèse un peu sur la confiance ; le corriger demande le domaine personnalisé de Supabase (payant) ou un
  lien vers le domaine de l'application avec une vérification côté serveur. Sans objet tant que
  l'application a peu d'utilisateurs.

### Modèles d'e-mail

Dans Supabase › Authentication › Emails › Templates, remplacer le contenu de **deux** modèles : « Magic
Link » (compte existant) et « Confirm signup » (première connexion : `shouldCreateUser` crée le compte,
et l'utilisateur reçoit ce second modèle). Les variables `{{ .ConfirmationURL }}` et `{{ .Email }}` sont
celles de Supabase ; ne pas les modifier. Le lien est écrit aussi en texte, pour les messageries qui
bloquent les boutons.

**Magic Link** : objet `Ton lien de connexion à Workout Manager`

```html
<div
  style="font-family: Arial, Helvetica, sans-serif; font-size: 16px; line-height: 1.5; color: #1a1a1a; max-width: 480px;"
>
  <h1 style="font-size: 20px; margin: 0 0 16px;">Connexion à Workout Manager</h1>
  <p>Tu as demandé à te connecter à Workout Manager avec l'adresse {{ .Email }}.</p>
  <p>
    <a
      href="{{ .ConfirmationURL }}"
      style="display: inline-block; padding: 12px 20px; background: #1d4ed8; color: #ffffff; text-decoration: underline; border-radius: 8px; font-weight: bold;"
      >Me connecter</a
    >
  </p>
  <p>
    Le bouton ne fonctionne pas ? Copie cette adresse dans ton navigateur :<br />
    <a href="{{ .ConfirmationURL }}" style="color: #1d4ed8; word-break: break-all;"
      >{{ .ConfirmationURL }}</a
    >
  </p>
  <p>
    Ouvre le lien depuis l'appareil où tu veux te connecter. Il ne sert qu'une fois et expire au
    bout d'un certain temps.
  </p>
  <p style="color: #555555; font-size: 14px;">
    Tu n'es pas à l'origine de cette demande ? Ignore ce message : sans ce lien, personne ne peut
    accéder à ton compte.
  </p>
</div>
```

**Confirm signup** : objet `Bienvenue sur Workout Manager : confirme ton adresse`

```html
<div
  style="font-family: Arial, Helvetica, sans-serif; font-size: 16px; line-height: 1.5; color: #1a1a1a; max-width: 480px;"
>
  <h1 style="font-size: 20px; margin: 0 0 16px;">Bienvenue sur Workout Manager</h1>
  <p>
    Quelqu'un a demandé à créer un compte avec l'adresse {{ .Email }}. Pour le confirmer et te
    connecter :
  </p>
  <p>
    <a
      href="{{ .ConfirmationURL }}"
      style="display: inline-block; padding: 12px 20px; background: #1d4ed8; color: #ffffff; text-decoration: underline; border-radius: 8px; font-weight: bold;"
      >Confirmer mon adresse</a
    >
  </p>
  <p>
    Le bouton ne fonctionne pas ? Copie cette adresse dans ton navigateur :<br />
    <a href="{{ .ConfirmationURL }}" style="color: #1d4ed8; word-break: break-all;"
      >{{ .ConfirmationURL }}</a
    >
  </p>
  <p>
    Le compte est facultatif : tes séances restent sur ton appareil, il ne sert qu'à les retrouver
    sur tes autres appareils.
  </p>
  <p style="color: #555555; font-size: 14px;">
    Tu n'es pas à l'origine de cette demande ? Ignore ce message : aucun compte ne sera créé.
  </p>
</div>
```

Le bleu `#1d4ed8` sur blanc donne un contraste d'environ 6,7:1 (texte blanc sur le bouton) ; le lien reste
souligné pour ne pas reposer sur la seule couleur.

**Ne pas contourner la limite avec un alias** (`nom+1@exemple.fr`) : c'est une autre adresse pour
Supabase, donc un **autre compte**, vide, sans les séances du premier. Un compte créé ainsi par erreur se
supprime dans Authentication › Users.

## Variables d'environnement

L'application n'a besoin que de deux valeurs, **publiques par conception** (la sécurité repose sur
les politiques RLS, pas sur le secret de ces valeurs) :

| Valeur           | Noms acceptés                                                        | Où la trouver                                                                                                          |
| ---------------- | -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| URL du projet    | `SUPABASE_URL` ou `NEXT_PUBLIC_SUPABASE_URL`                         | Page d'accueil du projet, sous son nom (bouton **Copy**)                                                               |
| Clé **publique** | `SUPABASE_PUBLISHABLE_KEY` ou `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Tuile **API Keys** de la page d'accueil, ou Project Settings › **API Keys** : clé **Publishable** (`sb_publishable_…`) |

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

La clé se nomme `…_PUBLISHABLE_KEY` depuis #265 (ADR
[0049](adr/0049-module-supabase-du-kit.md)) : une variable sous l'ancien nom n'est plus lue. Avec
l'URL seule, le build s'arrête (configuration incomplète).

### En local

En local, l'application parle à un **Supabase local et jetable** (ADR
[0041](adr/0041-tests-sur-supabase-local.md)), **jamais** au projet de production. Prérequis : Docker
dans WSL (`docker run --rm hello-world` doit fonctionner).

```bash
pnpm db:start    # démarre la base, l'API et l'auth, applique les migrations du dépôt
pnpm db:status   # URL, clés locales, Studio (http://127.0.0.1:24323), boîte mail (http://127.0.0.1:24324)
pnpm db:reset    # repart d'une base vide, migrations rejouées
pnpm db:types    # régénère les types de la base (voir « Types de la base »)
pnpm db:stop     # arrête les conteneurs
```

Copier `.env.example` en `.env.development.local` et y reporter `API_URL` et `PUBLISHABLE_KEY`,
affichées par `pnpm db:status -o env` (« Project URL » et « Publishable » dans l'affichage par
défaut). Pas dans `.env.local` : `next build` le lit, et `pnpm test:e2e:ci` testerait une autre
application que le job `build` de la CI. Ces valeurs locales sont publiques et identiques pour toute
base locale. Les liens magiques ne partent pas : ils arrivent dans la boîte mail locale. La
connexion Google et les e-mails réels (Resend) ne se testent qu'en production.

Les ports de la base locale (2432x) sont ceux du kit, comme dans les autres projets : deux bases
locales ne tournent pas en même temps sur le poste. Arrêter l'autre (`pnpm db:stop` dans son dossier)
ou décaler ses ports, toujours sous 32768 (`.claude/kit/supabase.md`). Après un changement de
ports, l'URL de `.env.development.local` suit.

La CLI lit aussi `.env.local`, ainsi que `.env` et les mêmes fichiers dans `supabase/`. Une
variable `SUPABASE_*` qui y figure l'emporte sur `supabase/config.toml` (ADR 0048). Les deux
variables de l'application ne correspondent à aucun réglage de la CLI. N'en ajouter aucune autre :
une `SUPABASE_DB_PASSWORD` ou une `SUPABASE_AUTH_SITE_URL` changerait la base locale sans que
`config.toml` le montre.

Les scripts `db:*` visent toujours la base locale. Ne jamais leur ajouter `--remote` :
`pnpm db:reset --remote` remettrait la production à zéro, après une simple confirmation.

Sans ces deux variables, l'application reste entièrement locale : le client Supabase vaut `null`, la
page `/reglages` explique que la synchronisation est indisponible et aucune synchro n'est tentée, sans
erreur. Une seule des deux, ou une URL invalide, arrête le démarrage.

### Tests e2e

- `pnpm test:e2e` (serveur de dev) lit `.env.development.local` : base locale démarrée,
  `e2e/synchro.spec.ts` crée ses propres comptes et vérifie la synchro entre deux navigateurs. Il
  refuse de tourner contre une base qui n'est pas locale.
- `pnpm test:e2e:ci` teste l'application **sans** Supabase, comme le job `build` de `ci.yml` :
  `next build` ne lit pas `.env.development.local`.
- Pour rejouer le job `supabase` en local (build de production sur la base locale) :
  `(eval "$(pnpm exec supabase status -o env)" && NEXT_PUBLIC_SUPABASE_URL=$API_URL NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=$PUBLISHABLE_KEY pnpm test:e2e:ci --grep @supabase)`.
- En CI, le job `build` de `ci.yml` teste l'application sans Supabase ; le job `supabase` démarre
  une base locale et lance les tests étiquetés `@supabase`. Un nouveau test qui a besoin de la base
  porte cette étiquette et reprend la garde de `e2e/supabase.spec.ts`.
- Le job échoue si la base locale ne fournit pas d'URL ou de clé : `synchro.spec.ts` se sauterait
  sinon, et un vert ne prouverait rien.
- Il échoue aussi si les types de la base ne correspondent plus aux migrations (voir « Types de la
  base »).
- Le job `supabase` ne bloque le merge qu'une fois déclaré obligatoire dans la protection de `main`
  (réglage GitHub, hors du dépôt). Le Deployment Check Vercel ne suit que le job `build`.

## Types de la base

`src/lib/supabase/database.types.ts` est généré par la CLI depuis la **base locale**. Cette base
applique les migrations du dépôt, sans lien ni accès à la production (ADR 0048). Le fichier ne
s'édite pas à la main : le régénérer dans la PR qui ajoute une migration, puis faire relire le
diff. La commande réécrit tout le fichier, c'est pourquoi il n'a pas d'en-tête :

```bash
pnpm db:start
pnpm db:types    # supabase gen types typescript, puis Prettier
```

Le job `supabase` de `ci.yml` lance `pnpm db:types` sur sa base locale, qui vient d'appliquer les
migrations, et échoue si le résultat diffère du fichier du dépôt (`git status --porcelain`) : une
migration ajoutée sans régénérer les types ne passe pas la CI.

`--remote` (le projet lié) ne sert qu'à comparer avec la production, par exemple pour repérer une
migration qui n'y est pas encore appliquée. `--linked`, l'ancienne écriture, est déprécié depuis la
v3.

## Vérifier

- Page d'accueil du projet : **Last migration** doit afficher la dernière migration du dépôt (le
  fichier le plus récent de `supabase/migrations/`), et non « No migrations ».
- Éditeur SQL : aucune table du schéma `public` sans sécurité par ligne. Cette requête ne doit
  renvoyer aucune ligne :

  ```sql
  select tablename from pg_tables where schemaname = 'public' and not rowsecurity;
  ```

- Éditeur SQL : les politiques doivent être celles des migrations du dépôt. La base locale, qui
  applique ces migrations, donne la référence : la même requête doit renvoyer le même résultat en
  local et en production.

  ```sql
  select tablename, policyname, cmd from pg_policies where schemaname = 'public' order by tablename, policyname;
  ```

  En local, sans `--remote` (la ligne `Target:` affiche `local stack`). Si la base locale a été
  modifiée à la main, `pnpm db:reset` la remet d'abord à l'état des migrations.

  ```bash
  pnpm db:start
  pnpm exec supabase db query --read-only "select tablename, policyname, cmd from pg_policies where schemaname = 'public' order by tablename, policyname;"
  ```

- Une version de l'application qui lit une nouvelle table met la synchro en erreur tant que sa
  migration n'est pas appliquée, comme `library_items` pour la bibliothèque (ADR 0035) : appliquer
  la migration avant, ou avec, le déploiement.

## Mise en pause du projet (offre gratuite)

Sur l'offre gratuite, Supabase met en pause un projet dont la base reçoit peu de requêtes sur une
semaine. Les offres payantes ne sont jamais mises en pause. Source :
[Free project pausing](https://supabase.com/docs/guides/platform/free-project-pausing), lue le
2026-11-22.

- **Ce qui l'évite** : quelques requêtes par jour vers la base, sur les 7 derniers jours. Chaque
  synchro de l'application en fait, mais une semaine sans s'en servir (vacances, blessure) suffit à
  déclencher la pause. Ouvrir le projet dans le tableau de bord compte aussi comme activité.
- **Préavis** : le propriétaire du projet reçoit un e-mail environ une semaine avant la pause, puis
  un second une fois le projet en pause.
- **Données** : rien n'est perdu. Le projet se restaure pendant **un an** après sa mise en pause,
  avec ses données et ses réglages. La page de Supabase ne dit pas ce qu'il advient au-delà.

### Ce que voit l'application

L'API d'un projet en pause répond `540` (« project paused »,
[codes HTTP de Supabase](https://supabase.com/docs/guides/troubleshooting/http-status-codes)).

- **Séances** : utilisables normalement, l'état local fait foi. Rien n'est effacé de l'appareil,
  même si la session se ferme (voir plus bas).
- **Synchro** : appareil en ligne, chaque passe échoue. L'en-tête de la séance affiche « Synchro en
  échec » ; la page `/reglages` affiche « La synchronisation a échoué. Nouvelle tentative
  automatique. » et un « Détail du dernier échec ». Les tentatives s'espacent jusqu'au plafond
  `retryMaxMs` de `src/lib/sync/sync-controller.ts`, et réussissent d'elles-mêmes après la relance.
- **Connexion et session** : comportement **non observé** sur un vrai projet en pause. D'après le
  code de `@supabase/auth-js`, il dépend de ce que le navigateur peut lire de la réponse `540` :
  - réponse illisible (la requête échoue côté navigateur) : la session reste ouverte, mais une
    tentative de connexion affiche « Tu es hors ligne : cette étape demande du réseau », alors que
    l'appareil est en ligne ;
  - réponse lisible : une tentative de connexion affiche « Une erreur est survenue. Réessaie dans un
    instant. ». Le renouvellement du jeton échoue aussi : une fois le jeton d'accès expiré, la
    session se ferme et l'utilisateur se retrouve déconnecté.

### Relancer le projet

1. Ouvrir le [tableau de bord](https://supabase.com/dashboard/organizations), choisir
   l'organisation, puis le projet en pause.
2. Cliquer sur **Resume project** et confirmer. Supabase n'annonce pas de durée de restauration :
   attendre que la page d'accueil du projet ne le montre plus en pause.
3. Dans l'application, ouvrir `/reglages` : « Synchroniser maintenant » relance la synchro sans
   attendre la tentative suivante. Si la session s'est fermée, se reconnecter avec le même compte :
   l'accord donné au premier envoi reste sur l'appareil, la synchro repart sans le redemander.

Aucune tâche planifiée ne garde le projet actif : l'e-mail de préavis laisse le temps d'agir, et la
relance ne perd rien (décision notée dans l'issue #191).

## Connexion par mot de passe

Après l'inscription par lien, la connexion courante se fait par adresse et mot de passe (ADR
[0018](adr/0018-connexion-par-mot-de-passe.md)). Réglages dans le tableau de bord, **Authentication** :

| Réglage                         | Valeur                                  | Pourquoi                                                                                        |
| ------------------------------- | --------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Providers › Email               | activé, **Confirm email** oui           | Le compte se confirme par le lien reçu ; le mot de passe se définit ensuite, une fois connecté. |
| Sign In / Providers › Password  | **Minimum password length** : 8 ou plus | L'application exige 8 caractères ; le serveur ne doit pas accepter moins.                       |
| Prevent use of leaked passwords | activé si l'offre le permet             | Refuse les mots de passe connus d'une fuite (le message « déjà divulgué » s'affiche alors).     |

L'application n'envoie jamais le mot de passe ailleurs qu'à Supabase, et ne le stocke pas. L'indicateur
« mot de passe défini » (`user_metadata.has_password`) n'est qu'une aide d'interface.

### Mot de passe oublié

Le lien de réinitialisation ramène sur `/reglages` (adresse déjà autorisée dans **Redirect URLs**, voir plus
haut) et ouvre une session : la page propose alors de choisir un nouveau mot de passe (ADR
[0019](adr/0019-mot-de-passe-oublie.md)). Sa durée de validité est celle de **Email OTP expiration**
(Authentication › Providers › Email) : 3600 s par défaut, 1800 s est raisonnable.

Dans Supabase › Authentication › Emails › Templates, remplacer le contenu du modèle **Reset Password** (les
variables `{{ .ConfirmationURL }}` et `{{ .Email }}` sont celles de Supabase) : objet
`Réinitialise ton mot de passe Workout Manager`

```html
<div
  style="font-family: Arial, Helvetica, sans-serif; font-size: 16px; line-height: 1.5; color: #1a1a1a; max-width: 480px;"
>
  <h1 style="font-size: 20px; margin: 0 0 16px;">Réinitialiser ton mot de passe</h1>
  <p>
    Quelqu'un a demandé à réinitialiser le mot de passe du compte Workout Manager lié à l'adresse {{
    .Email }}.
  </p>
  <p>
    <a
      href="{{ .ConfirmationURL }}"
      style="display: inline-block; padding: 12px 20px; background: #1d4ed8; color: #ffffff; text-decoration: underline; border-radius: 8px; font-weight: bold;"
      >Choisir un nouveau mot de passe</a
    >
  </p>
  <p>
    Le bouton ne fonctionne pas ? Copie cette adresse dans ton navigateur :<br />
    <a href="{{ .ConfirmationURL }}" style="color: #1d4ed8; word-break: break-all;"
      >{{ .ConfirmationURL }}</a
    >
  </p>
  <p>
    Ouvre le lien depuis l'appareil où tu veux te connecter. Il ne sert qu'une fois et expire au
    bout d'un certain temps.
  </p>
  <p style="color: #555555; font-size: 14px;">
    Tu n'es pas à l'origine de cette demande ? Ignore ce message : ton mot de passe actuel reste
    valable.
  </p>
</div>
```

**Vérifier** : demander un lien depuis « Mot de passe oublié ? » avec sa propre adresse, l'ouvrir, choisir un
nouveau mot de passe, se déconnecter puis se reconnecter avec. Ouvrir ensuite le même lien une seconde
fois : la page doit dire qu'il a expiré ou déjà été utilisé.

## Connexion avec Google

Le bouton « Continuer avec Google » de la page Compte passe par Supabase Auth (ADR 0029). Aucun secret
n'entre dans le dépôt : l'ID et le secret du client Google ne vivent que dans Google Cloud et dans le tableau
de bord Supabase. Un compte Google personnel suffit.

### Mise en place (une fois)

1. **Google Cloud** : créer un projet, puis l'écran de consentement OAuth en type « Externe », avec les seules
   portées `openid`, `email` et `profile` (non sensibles : aucune vérification demandée à Google). En mode
   « Test », seuls les comptes ajoutés comme utilisateurs test peuvent se connecter ; passer l'app « En
   production » pour ouvrir la connexion à d'autres personnes.
2. **Google Cloud** : créer un identifiant OAuth de type « Application Web », sans origine JavaScript, avec
   pour seule URI de redirection autorisée `https://<réf-du-projet>.supabase.co/auth/v1/callback`
   (affichée dans Supabase, Authentication › Providers › Google › Callback URL).
3. **Supabase** (Authentication › Providers › Google) : activer le fournisseur, y coller l'ID et le secret du
   client. Laisser « Skip nonce checks » et « Allow users without an email » désactivés.
4. **Supabase** (Authentication › URL Configuration) : la Site URL est l'adresse de production ; les
   Redirect URLs sont celle de production avec `/**`, `http://localhost:3000/**` et les previews Vercel
   (`https://*-<équipe>.vercel.app/**`). L'app demande le retour sur `/reglages`.

### Réconciliation des comptes par e-mail

Supabase relie par défaut une connexion Google à un compte existant qui a **la même adresse e-mail vérifiée**
(« automatic linking ») : on retrouve le même compte et ses séances, dans les deux sens. Une adresse non
vérifiée n'est jamais liée (risque de prise de contrôle d'un compte). Le réglage « Allow manual linking »
n'est pas utilisé.

### Essai à la main (sur une preview ou en production)

À refaire quand on touche à l'authentification, avec un compte de test :

1. **Lien magique puis Google** : se connecter par lien magique avec `adresse@gmail.com`, saisir une séance et
   laisser la synchro se faire ; se déconnecter ; « Continuer avec Google » avec **le même** compte Google.
   Attendu : le même compte (mêmes séances, mêmes données dans Supabase › Users : une seule ligne, deux
   identités).
2. **Google puis lien magique** : sur un compte neuf, se connecter avec Google ; se déconnecter ; demander un
   lien magique pour la même adresse. Attendu : toujours un seul utilisateur.
3. **Mot de passe** : un compte créé avec Google n'a pas de mot de passe ; la page Compte propose d'en définir
   un, après quoi les deux façons de se connecter marchent.
4. **Échec** : refuser l'accès sur l'écran de Google (ou annuler) : on revient sur `/reglages`, déconnecté, avec
   « La connexion avec Google n'a pas abouti ».
5. **Application installée (PWA) sur téléphone** : vérifier que le retour de Google ramène bien dans
   l'application, ou dans un onglet du navigateur, et que la session y est ouverte dans les deux cas.
