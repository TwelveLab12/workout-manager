# 0018 — Connexion par mot de passe après la première connexion

**Statut** : Acceptée

## Contexte

L'[ADR 0013](0013-compte-lien-magique.md) a retenu le lien magique : pas de secret à retenir, donc aucun
test cognitif (WCAG 3.3.8), et le compte se crée à la première connexion. À l'usage, il convient à
l'inscription, beaucoup moins aux connexions suivantes : il faut ouvrir sa messagerie à chaque fois, et il
dépend de la délivrabilité des e-mails et de leurs limites d'envoi.

## Décision

- **Le lien magique reste la voie d'inscription** et un repli (compte sans mot de passe, appareil d'un
  tiers). Il ne disparaît pas ; il passe au second plan.
- **La connexion courante est e-mail + mot de passe**, via `signInWithPassword` de Supabase Auth, derrière la
  frontière `src/lib/auth/` (nouvelles méthodes `signInWithPassword` et `setPassword`).
- **Le mot de passe est proposé, jamais imposé.** Tant qu'il n'est pas défini, `/compte` invite à le définir
  (section en évidence) ; l'application et la synchro restent utilisables sans. Cela respecte l'ADR 0011
  (compte facultatif, usage hors ligne) et ne bloque pas les comptes déjà créés par lien.
- **Savoir si un mot de passe existe.** Le fournisseur ne l'indique pas au navigateur. À la définition, on
  écrit `has_password: true` dans les métadonnées de l'utilisateur (`updateUser`). C'est un **indicateur
  d'interface** modifiable par l'utilisateur lui-même : il sert à ne plus proposer ce qui est fait, jamais
  à autoriser quoi que ce soit.
- **Règles de saisie.** Longueur minimale de 8 caractères, sans règle de composition ; la phrase longue est
  encouragée. Collage et gestionnaires de mots de passe autorisés (`autocomplete` `current-password` /
  `new-password`, champ `username` pour l'adresse), case « Afficher le mot de passe », confirmation à la
  définition (WCAG 3.3.8, 3.3.7). Le refus du serveur (trop courant, divulgué) est dit en clair.
- **Pas d'énumération de comptes.** Une erreur d'identifiants dit « adresse ou mot de passe incorrect », sans
  distinguer les deux.
- **Réglages côté Supabase** (tableau de bord, hors dépôt) : longueur minimale d'au moins 8, et, si l'offre
  le permet, la protection contre les mots de passe divulgués. Voir `docs/supabase.md`.

## Conséquences

La reconnexion ne dépend plus de la messagerie. En contrepartie, le compte porte un secret de plus :
la session reste exposée comme avant à un XSS (ADR 0011), et le mot de passe n'est jamais stocké par
l'application. Le « mot de passe oublié » s'appuie sur le lien envoyé par e-mail et fait l'objet de #60.
