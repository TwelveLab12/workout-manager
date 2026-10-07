# 0004 — Offline-first et repository (Dexie)

**Statut** : Acceptée

## Contexte

La saisie d'une séance ne doit jamais attendre le réseau ni échouer faute de connexion. Un compte et
une synchronisation seront ajoutés plus tard ([0007](0007-synchro-supabase-differee.md)), mais
l'interface ne doit pas dépendre du moment où ils arriveront ni du backend choisi.

## Décision

L'**état local est la source de vérité de l'UI** : toute lecture et toute écriture passent par
l'appareil, le réseau n'est qu'une synchronisation différée.

- Stockage : **IndexedDB via Dexie**.
- L'UI et le domaine ne parlent qu'à une interface **`WorkoutRepository`**
  (`src/lib/repositories/`), implémentée d'abord par `DexieWorkoutRepository`. Une implémentation
  Supabase pourra s'y ajouter sans toucher à l'UI.
- Les données portent dès maintenant les champs nécessaires à la synchro : `id` UUID généré côté
  client, `createdAt`, `updatedAt` et `deletedAt` (suppression logique).
- Import/export JSON pour sauvegarder et restaurer ses données.
- Tests du repository avec `fake-indexeddb`.

## Conséquences

L'app fonctionne hors ligne dès le premier jour et la logique métier se teste sans navigateur. Les
suppressions sont logiques : les requêtes doivent filtrer `deletedAt`, et un nettoyage définitif
reste à prévoir. IndexedDB peut être purgé par le navigateur ou perdu en changeant d'appareil : tant
que la synchro n'existe pas, l'export JSON est la seule sauvegarde, et l'app doit le rendre visible.
Dexie devient une dépendance, à consigner dans `docs/dependencies.md` quand elle est ajoutée.
