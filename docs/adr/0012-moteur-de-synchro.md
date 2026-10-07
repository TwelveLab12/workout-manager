# 0012 — Moteur de synchronisation local d'abord

**Statut** : Acceptée

## Contexte

L'ADR [0010](0010-supabase-jsonb-sans-orm.md) fixe la base (une séance par ligne, sécurité par ligne,
« la plus récente gagne » côté serveur, horloge serveur `synced_at`). Il reste à décider comment
l'application s'y synchronise sans jamais dépendre du réseau : l'interface lit et écrit en local
([0004](0004-offline-first-repository.md)), le serveur n'est qu'un miroir qui rattrape ensuite.

## Décision

- **Le serveur est vu par une interface étroite**, `RemoteWorkoutStore` : _lire ce qui a changé_
  (`pull`) et _envoyer une séance_ (`push`). Ce n'est pas `WorkoutRepository` : la synchro ne lit pas
  séance par séance. `SupabaseRemoteStore` l'implémente avec `supabase-js` ; les tests la remplacent
  par le vrai SQL de la migration exécuté dans PGlite.
- **Aucune file d'écritures à maintenir.** Une séance est « en retard » quand sa version locale est
  plus récente que celle que le serveur détient d'après ce qu'on lui a envoyé ou reçu : un état
  `syncState` par compte et par séance (`remoteUpdatedAt`). Toute écriture locale (saisie, import,
  suppression) devient donc envoyable sans qu'aucun chemin d'écriture ait à le signaler, et l'état ne
  peut pas se désynchroniser d'une file perdue. Ce qui reste à envoyer se déduit en comparant.
- **Une passe lit d'abord, puis envoie.** Lire d'abord laisse « la plus récente gagne » trancher avec
  les dernières versions du serveur ; un envoi que le serveur juge trop ancien est ignoré sans
  erreur, et sa version arrive à la passe suivante. Une passe est idempotente et peut échouer à tout
  moment : ce qui est fait reste fait, le reste se refait.
- **Le curseur de lecture est la paire (horloge serveur, identifiant)**, jamais l'horloge seule : deux
  écritures de même horloge seraient sinon départagées au hasard, et une lecture par pages en
  sauterait une. La lecture reprend 5 secondes avant le curseur (une écriture lente peut être
  validée après une plus récente). Le curseur est conservé par compte, tel que le serveur l'a donné
  (les microsecondes comptent), jamais reconstruit.
- **Les documents reçus sont validés** comme un fichier importé (même schéma, mêmes règles du
  domaine) : un document invalide est écarté et compté, il ne bloque ni les autres ni l'avancée du
  curseur.
- **Le pilotage est à part** (`SyncController`) : regroupe les demandes rapprochées, ne lance jamais
  deux passes en parallèle, reprend après un échec avec un délai croissant plafonné, ne tente rien
  hors ligne et repart au retour du réseau. Il expose un état (à jour, en cours, erreur, hors ligne)
  pour l'interface. `DexieWorkoutRepository.subscribe` le prévient de chaque écriture réelle.
- **Le moteur est inerte sans compte** : le client Supabase vaut `null` quand le projet n'est pas
  configuré, et le moteur n'est créé qu'une fois un utilisateur connecté (issue du compte).

## Conséquences

La synchro se teste de bout en bout sans réseau ni compte : deux appareils simulés et un vrai
Postgres. Elle reste correcte si l'application est fermée en pleine passe. Deux limites sont
assumées : (1) l'état de synchro est par compte, donc un appareil qui change de compte envoie toutes
ses séances au nouveau compte, ce que l'interface devra demander avant de le faire ; (2) la
suppression logique est la seule suppression synchronisée, et les séances supprimées s'accumulent
jusqu'à une purge, à prévoir si le volume le justifie. L'état de synchro ajoute deux tables locales
(`syncState`, `syncMeta`, version 2 de la base IndexedDB), sans toucher au format des séances.
