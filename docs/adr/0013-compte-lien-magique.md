# 0013 — Compte par lien magique, accord avant le premier envoi

**Statut** : Acceptée

## Contexte

L'ADR [0011](0011-authentification-supabase-auth.md) a choisi Supabase Auth, compte facultatif, derrière
`src/lib/auth/`, et laissé les méthodes de connexion à l'implémentation. L'ADR
[0012](0012-moteur-de-synchro.md) fournit le moteur de synchro, inerte tant qu'aucun compte n'est
connecté. Il reste à décider ce que l'utilisateur voit et ce qui se passe de son côté : comment il se
connecte, ce qu'on fait des séances déjà présentes sur l'appareil, comment il efface ses données, et ce
qu'on lui dit de la synchro.

## Décision

- **Connexion par lien magique** (e-mail, sans mot de passe) : pas de secret à retenir ni à saisir, donc
  aucun test cognitif (WCAG 3.3.8), et le compte se crée à la première connexion. La connexion Google, avec
  réconciliation des comptes par adresse e-mail vérifiée, suit dans un ticket à part.
- **Mode « implicit » de `supabase-js` (son défaut)** : le lien s'ouvre dans n'importe quel navigateur de
  l'appareil, ce qui compte sur téléphone, où le lien d'un e-mail s'ouvre souvent dans un autre navigateur
  que celui où on l'a demandé. Le mode PKCE l'interdirait. En contrepartie, la session est conservée dans
  le stockage du navigateur (voir l'ADR 0011 sur l'exposition à un XSS). Le lien ramène sur `/compte` :
  cette adresse doit être autorisée dans Supabase (`docs/supabase.md`).
- **Accord avant le premier envoi.** Un appareil qui contient déjà des séances ne les envoie à un compte
  qu'après réponse : « envoyer » ou « garder sur cet appareil seulement ». Garder note les séances
  actuelles comme déjà connues du serveur : elles ne partent que si on les modifie ensuite. Un appareil
  déjà relié à un autre compte est signalé avant l'envoi. Sur un appareil vide, rien n'est demandé. Le choix
  est conservé par compte ; tant qu'il n'est pas fait, la synchro ne démarre pas.
- **Suppression du compte** par une fonction de la base (`delete_my_account`, migration dédiée) qui ne
  supprime jamais que l'appelant, et avec lui, par cascade, ses séances en ligne. Les séances de l'appareil
  sont conservées ; l'état de synchro de ce compte est oublié. Le navigateur n'a que la clé publique : il
  ne peut pas supprimer un utilisateur autrement.
- **Déconnexion locale** : seule la session de cet appareil se ferme. Une déconnexion ou une suppression qui
  échoue laisse la session et la synchro en place.
- **L'état de la synchro se lit en texte** (à jour, en cours, hors ligne, en échec), accompagné d'un
  pictogramme décoratif, jamais d'une couleur seule. Il apparaît dans l'en-tête de la séance sous forme de
  lien vers `/compte`, seulement quand on est connecté, ou pour signaler qu'un accord est attendu. Les
  lecteurs d'écran ne sont prévenus que des **changements** (échec, hors ligne, rétablissement), pas de
  chaque passe réussie.
- **Tout reste facultatif** : sans projet configuré (variables absentes), la page du compte l'explique et
  rien d'autre ne change ; sans compte, aucune route ni fonction n'en dépend.

## Conséquences

L'utilisateur garde la main sur ses séances à chaque étape : rien ne quitte l'appareil sans son accord, et
tout ce qui est en ligne s'efface d'un geste. Le lien magique dépend de la délivrabilité des e-mails de
Supabase, limités en nombre (la page l'explique en cas de « trop de demandes ») ; sur l'offre gratuite,
l'expéditeur par défaut est limité et peu fiable pour un usage régulier, un expéditeur propre (SMTP) sera
peut-être à prévoir. Le comportement d'une session laissée hors ligne très longtemps reste à observer en
usage réel. Ajouter Google, une autre méthode ou un second fournisseur ne change ni l'accord, ni la
suppression, ni l'état de la synchro : seuls l'écran de connexion et la frontière `src/lib/auth/` bougent.
