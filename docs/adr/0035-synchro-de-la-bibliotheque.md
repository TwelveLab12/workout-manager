# 0035 — Synchronisation de la bibliothèque d'exercices et des réglages

**Statut** : Acceptée (complète les ADR 0032, 0033 et 0034, dont les données restaient sur l'appareil)

## Contexte

La bibliothèque d'exercices, leurs variantes, les réglages par défaut et le matériel de l'utilisateur
ne vivaient que dans IndexedDB. Sur un deuxième appareil, ou après un changement de téléphone, tout
était à refaire. Le moteur de synchro (ADR 0012) ne gérait que des séances.

## Décision

- **Une seule table serveur**, `library_items`, de la même forme que `workouts` (ADR 0010) : une ligne
  par document JSONB, `user_id` + `id` pour clé, `kind` (`exercise` ou `settings`), dates, suppression
  logique, horloge serveur `synced_at`, sécurité par ligne et déclencheur « la plus récente écriture
  gagne » (le propriétaire et la sorte d'une ligne ne changent jamais). Suppression de compte :
  `on delete cascade`, sans changer `delete_my_account`.
- **Deux sortes de documents** : un `exercise` par exercice de la bibliothèque (variantes comprises ;
  une ligne supprimée reste, elle masque l'exercice de l'historique du même nom, ADR 0032), et **un
  seul** `settings` par compte à l'identifiant fixe, qui porte les réglages par défaut **et** le
  matériel. Une contrainte garantit l'identifiant fixe.
- **Les réglages sont un document entier** : le plus récent remplace l'autre en bloc. Modifier le
  matériel sur un appareil et les réglages par défaut sur un autre, avant qu'ils ne se synchronisent,
  garde seulement le dernier des deux. Acceptable pour un usage personnel ; un document par réglage
  coûterait un identifiant et une ligne chacun. Pour cela les réglages ont désormais une date de
  dernière modification locale (`library-settings-updatedAt` dans `preferences`) ; sans modification
  locale, aucun document de réglages n'est envoyé.
- **Même moteur, second flux** : `syncLibraryOnce` suit `syncOnce` (lire d'abord, puis envoyer ce qui
  est en retard, curseur propre `libraryCursor:<compte>`, état `syncState` partagé, les identifiants
  étant des UUID). Une passe complète lit et envoie les séances, puis la bibliothèque : un échec de
  l'une est une erreur de synchro visible comme les autres. Un serveur qui n'implémente pas
  `RemoteLibraryStore` ne synchronise que les séances.
- **Les écritures locales préviennent la synchro** (`subscribeLibrary`) ; celles qui viennent du
  serveur, non, pour ne pas boucler.
- Les documents reçus sont validés (`parseLibraryEntry`) : un document illisible est écarté et
  compté, il ne bloque ni les autres ni le curseur.

## Conséquences

Une migration à appliquer (`20261011120000`). L'intégration GitHub de Supabase l'applique à la fusion,
mais le déploiement de l'application peut passer avant : la synchro est alors en erreur le temps de
l'appliquer (voir `docs/supabase.md`). Les exercices supprimés s'accumulent (quelques octets) tant
qu'il n'y a pas de purge, comme les séances (issue #36). Le premier appareil connecté envoie sa
bibliothèque ; un second la reçoit, et si les deux en ont une, les exercices se fusionnent par
identifiant (deux exercices de même nom créés séparément restent deux lignes, le catalogue ne montre
qu'un des deux : la bibliothèque l'emporte sur le nom).
