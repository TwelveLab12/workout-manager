# 0007 — Synchronisation Supabase différée

**Statut** : Acceptée

## Contexte

À terme, l'utilisateur voudra retrouver ses séances sur plusieurs appareils, avec un compte
optionnel. Cette fonction est lourde (authentification, base distante, résolution des conflits) et
n'est pas nécessaire pour valider l'usage principal : saisir une séance en direct, hors ligne.

## Décision

**Reporter la synchro** après le MVP local, tout en préparant le terrain dès maintenant :

- Backend envisagé : **Supabase** (compte optionnel, base distante), à confirmer à ce moment-là.
- Une implémentation `SupabaseWorkoutRepository` s'ajoutera derrière l'interface
  `WorkoutRepository` ([0004](0004-offline-first-repository.md)), avec une **file d'écritures**
  locale rejouée dès que le réseau revient.
- Résolution des conflits : **last-write-wins sur `updatedAt`**, les suppressions étant propagées via
  `deletedAt`.
- Les champs `id` UUID client, `createdAt`, `updatedAt` et `deletedAt` existent dès le départ.

Rien de Supabase (dépendance, variable d'environnement, schéma) n'est ajouté dans ce périmètre. Le
travail est suivi en Backlog dans l'issue dédiée.

## Conséquences

Le MVP reste simple, sans compte ni backend à exploiter, et la synchro pourra s'ajouter sans
migration des données locales. Last-write-wins peut perdre une modification si deux appareils éditent
la même séance hors ligne : c'est un compromis accepté pour un usage personnel, à reconsidérer
(nouvel ADR) si l'édition concurrente devient courante. Les horloges des appareils doivent être
raisonnablement justes, puisque `updatedAt` arbitre les conflits.
