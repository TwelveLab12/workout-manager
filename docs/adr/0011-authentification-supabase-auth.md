# 0011 — Authentification : Supabase Auth derrière `src/lib/auth/`

**Statut** : Acceptée

## Contexte

L'ADR [0010](0010-supabase-jsonb-sans-orm.md) a laissé le fournisseur d'authentification ouvert :
le schéma ne dépend que de `auth.uid()`. Il faut le trancher avant l'interface du compte. Les
contraintes viennent des ADR précédents : l'application est une SPA sans serveur à nous
([0003](0003-nextjs-spa-pwa.md)), elle doit rester pleinement utilisable hors ligne et sans compte
([0004](0004-offline-first-repository.md), [0007](0007-synchro-supabase-differee.md)), et la sécurité
des données repose sur la RLS de Supabase. L'auteur envisage aussi de réutiliser la solution pour
d'autres applications personnelles (par exemple `dnd-character-manager`).

Alternatives étudiées : Better Auth (bibliothèque, utilisateurs dans notre base), Auth.js (surtout
pertinent pour l'existant), Clerk (service hébergé payant à l'usage). Toutes demandent soit un
serveur, soit un branchement manuel du jeton vers la RLS, pour un gain nul ici.

## Décision

- **Supabase Auth** est le fournisseur d'authentification. Il est déjà celui des données : `auth.uid()`
  alimente directement les politiques RLS de l'ADR 0010, sans code serveur ni jeton à convertir.
- **Le compte reste optionnel.** Aucune route, aucune fonction de saisie ou de consultation ne
  dépend d'une session. L'authentification ne conditionne que la synchronisation : sans session, la
  file d'écritures locale s'accumule, et elle est rejouée à la connexion.
- **La session est portée par `supabase-js` dans le navigateur** (SPA : pas de cookies côté serveur
  ni de `@supabase/ssr`). Un jeton expiré hors ligne ne déconnecte pas l'utilisateur de son
  application locale ; il suspend seulement la synchro jusqu'au prochain rafraîchissement réussi.
- **Frontière `src/lib/auth/`** : le reste du code n'importe jamais `supabase.auth` directement, mais
  une interface étroite (`getSession`, `signIn`, `signOut`, abonnement aux changements d'état). Elle
  rend le fournisseur remplaçable et permet de tester la synchro sans réseau.
- **Pas de paquet partagé pour l'instant.** La frontière est écrite dans ce dépôt ; elle sera extraite
  en module commun seulement quand un second projet l'utilisera sans modification. Mutualiser le
  compte entre applications (un projet Supabase commun) n'est pas décidé ici : ce serait un nouvel
  ADR, avec l'isolation des données par schéma.
- Les méthodes de connexion (e-mail et lien magique, OAuth) et l'interface du compte sont décidées à
  l'implémentation, avec leurs exigences d'accessibilité ([0002](0002-accessibility-strategy.md)).

## Conséquences

Un seul fournisseur pour l'identité et les données : moins de pièces, et une RLS qui s'applique sans
glue. En contrepartie, l'authentification dépend de Supabase ; la frontière `src/lib/auth/` limite le
coût d'un changement, mais les politiques RLS (`auth.uid()`) devraient alors être réécrites. Sans
rendu serveur, le jeton vit dans le stockage du navigateur et il est donc exposé à un éventuel XSS :
la CSP et l'absence de contenu tiers deviennent des garde-fous à surveiller. Le comportement d'une
session laissée hors ligne longtemps (expiration du jeton de rafraîchissement) n'est pas vérifié et
devra être testé à l'implémentation. L'offre gratuite de Supabase met en pause les projets inactifs
une semaine, ce qui retarde la première synchro après une longue pause.
