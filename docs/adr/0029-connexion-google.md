# 0029 — Connexion avec Google, comptes reliés par e-mail vérifié

**Statut** : Acceptée

## Contexte

L'[ADR 0011](0011-authentification-supabase-auth.md) a choisi Supabase Auth et laissé les méthodes de
connexion à l'implémentation ; le lien magique ([0013](0013-compte-lien-magique.md)) et le mot de passe
([0018](0018-connexion-par-mot-de-passe.md)) existent. On veut aussi se connecter avec Google (#39), et
qu'un même e-mail retrouve **le même compte** quelle que soit la méthode : sinon l'utilisateur aurait deux
comptes et ses séances synchronisées ne suivraient pas de l'un à l'autre.

## Décision

- **Google via Supabase Auth** (`signInWithOAuth`, provider `google`), derrière la frontière
  `src/lib/auth/` : l'interface gagne `signInWithGoogle()`, le reste du code n'importe toujours pas
  `supabase.auth`. Le navigateur est redirigé vers Google et revient sur `/compte` avec une session, qui
  arrive par l'abonnement habituel (même accord avant le premier envoi que pour toute connexion).
- **Liaison automatique par e-mail vérifié** : on garde le comportement par défaut de Supabase, qui relie
  une identité Google à un compte existant portant la même adresse **vérifiée** (Google ne renvoie que des
  adresses vérifiées ; un lien magique cliqué la vérifie). Une adresse non vérifiée n'est jamais liée.
  La liaison manuelle (bouton « Lier Google » dans le compte) est écartée : plus de code et de friction
  pour un risque déjà couvert par la vérification.
- `prompt=select_account` : Google laisse choisir le compte au lieu de reprendre le dernier en silence.
- Un retour en erreur (`?error=…` ou `#error=…` autre que `otp_expired`) est un échec de la connexion
  Google (`LinkResult` `sign-in-failed`) : la page dit « La connexion avec Google n'a pas abouti » et
  propose les autres façons de se connecter. Un lien expiré garde son message propre.
- Hors ligne, le bouton le dit avant de partir plutôt que de laisser une page d'erreur du navigateur.
- Aucun secret dans le dépôt ; la mise en place et l'essai manuel de la réconciliation (deux sens) sont
  décrits dans `docs/supabase.md`.

## Conséquences

Un seul compte par adresse, retrouvé par n'importe quelle méthode, et aucune table ni migration en plus.
En contrepartie, la sécurité de la liaison repose sur le fournisseur : une adresse Google est tenue pour
vérifiée, et un changement de ce comportement chez Supabase changerait la réconciliation (d'où l'essai à
refaire à la main quand on touche à l'authentification). Un compte créé par Google n'a pas de mot de passe :
la page Compte propose d'en définir un. Le comportement du retour de Google dans l'application installée
(PWA) selon le téléphone reste à vérifier sur appareil.
