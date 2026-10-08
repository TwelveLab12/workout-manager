# 0019 — Mot de passe oublié par lien de réinitialisation

**Statut** : Acceptée

## Contexte

L'[ADR 0018](0018-connexion-par-mot-de-passe.md) introduit la connexion par mot de passe, et laisse la
récupération d'un mot de passe oublié à un ticket à part. L'application est une SPA sans serveur à nous
([0003](0003-nextjs-spa-pwa.md)) : tout passe par `supabase-js` dans le navigateur, en mode « implicit »
([0013](0013-compte-lien-magique.md)), où le lien s'ouvre dans n'importe quel navigateur de l'appareil.

## Décision

- **Un lien envoyé par e-mail** (`resetPasswordForEmail`) ramène sur `/compte` avec une session ouverte ; la
  page propose aussitôt de **choisir un nouveau mot de passe** (même formulaire que la définition, un seul
  champ de confirmation en plus). La demande se fait depuis « Mot de passe oublié ? » sur l'écran de connexion.
- **Aucune énumération d'adresses** : la page répond de la même façon que l'adresse ait un compte ou non
  (« Si un compte existe pour… »). Les erreurs de délai, de limite d'envoi et de réseau, elles, sont dites.
- **Le résultat du lien se lit dans l'adresse de la page**, avant que le fournisseur ne l'efface :
  `type=recovery` avec un jeton pour un lien valable, `error` / `error_code` pour un lien expiré ou déjà
  utilisé. La frontière `src/lib/auth/` l'expose par `takeLinkResult()`, lu une fois au démarrage. On ne
  dépend pas de l'événement `PASSWORD_RECOVERY` du fournisseur : il part pendant l'initialisation du client,
  parfois avant que l'application ne soit abonnée.
- **Un lien expiré** est dit en clair sur l'écran de connexion, qui ouvre directement le formulaire de demande
  d'un nouveau lien.
- **Choisir le mot de passe n'est pas bloquant** : tant qu'il n'est pas choisi, le reste du compte (accord de
  synchro, synchronisation) fonctionne ; la section de réinitialisation reste simplement en tête de page.

## Conséquences

La récupération repose sur la messagerie de l'utilisateur : qui la contrôle peut reprendre le compte. C'est
le compromis habituel, et le lien magique le faisait déjà. La détection par l'adresse de la page suppose que
le client n'ait pas encore traité le lien à la construction du service ; c'est le cas aujourd'hui (le
traitement est asynchrone) et c'est testé côté lecture de l'adresse, pas côté fournisseur : à revérifier en
cas de montée de version majeure de `supabase-js`. Le durcissement du changement de mot de passe (mot de
passe actuel, ré-authentification) reste le ticket #61.
