# 0041 — Tests d'intégration sur un Supabase local et jetable

**Statut** : Acceptée

## Contexte

Les migrations et la sécurité par ligne sont testées sur PGlite ([0010](0010-supabase-jsonb-sans-orm.md)),
la synchro et l'auth avec de faux clients. L'application face à un vrai Supabase (connexion, réseau,
synchro entre appareils) n'est testée nulle part : la CI construit l'app sans variables Supabase, et
ses e2e ne voient que l'état « non configuré ». En local, `.env.local` pointe vers le projet **de
production** : le développement y écrit dès qu'on se connecte, et un e2e connecté y écrirait aussi.

Une base de test hébergée n'est pas possible : l'offre gratuite de Supabase limite à deux projets
actifs par personne, déjà pris par les bases de production de deux applications. Il faudrait passer
en offre Pro (25 $/mois, puis 10 $/mois par projet), et une base partagée entre exécutions
demanderait isolation, nettoyage et secrets. Une première piste, cacher Supabase au build pour que
le local ressemble à la CI (#87), aurait figé l'absence de tests d'intégration : abandonnée.

## Décision

- **Tests d'intégration et e2e sur Supabase local** (CLI Supabase + Docker), le même logiciel que
  l'hébergé (Postgres, API, auth), démarré depuis `supabase/config.toml` avec les migrations du dépôt
  et remis à zéro à chaque exécution. À l'identique en local et en CI. Les clés locales sont
  publiques : aucun secret n'est nécessaire pour tester.
- **Les tests rapides restent** : PGlite pour les migrations et la RLS sous Vitest, faux clients pour
  la logique. L'état « Supabase non configuré » (compte facultatif, ADR 0011) est couvert par Vitest ;
  les e2e testent l'app configurée.
- **Aucun test ni développement local ne touche la base de production.** `.env.local` pointe vers la
  base locale ; la production n'est configurée que dans Vercel.
- **La CLI Supabase est une devDependency**, en version figée, la même en local et en CI.
- **Variables par environnement, injectées nativement** : `.env.example` versionné documente la liste ;
  les valeurs viennent de `.env.local` en local, de l'environnement du workflow en CI, des variables
  Vercel par environnement en preview et en production. Les variables publiques sont vérifiées au
  démarrage (URL et clé vont ensemble, URL valide). Pas de génération de fichiers par remplacement de
  motifs.
- **Previews Vercel sans base** tant que l'offre reste gratuite ; les branches de preview Supabase
  (offre Pro) seront à reconsidérer dans un nouvel ADR.
- Le pilote passe par un workflow propre au projet (`ci.yml` est géré par claude-kit), puis devient
  un module `supabase` du kit (TwelveLab12/claude-kit#57).

## Conséquences

Les parcours critiques (connexion, synchro entre deux navigateurs) deviennent testables sans risque
pour les données réelles, et le local reproduit la CI. En contrepartie, Docker devient nécessaire pour
développer avec un compte et pour lancer les e2e, et la CI démarre Supabase à chaque exécution, ce qui
l'allonge. Le développement sans Docker reste possible en retirant les variables de `.env.local` :
l'app fonctionne alors sans compte, comme avant. Ce qui dépend de l'hébergement (e-mails réels via
Resend, connexion Google, réglages du tableau de bord) ne se teste toujours qu'en production. Le
workflow du pilote double temporairement une partie de `ci.yml`, jusqu'au module du kit.
