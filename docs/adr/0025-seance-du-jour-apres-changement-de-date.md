# 0025 — Séance du jour retrouvée après un changement de date

**Statut** : Acceptée

## Contexte

Depuis #66, la date d'une séance est modifiable. L'ADR [0008](0008-une-route-pour-la-seance.md)
retrouvait la séance du jour par sa date (dernière séance non terminée **du jour**). Donner une date
passée à la séance en cours la laissait « En cours » dans l'historique, mais l'écran d'accueil
repartait sur une séance vierge au rechargement : la séance en cours n'était plus retrouvée (#73).

## Décision

La séance du jour est la plus récente séance **en cours aujourd'hui** : non terminée, et soit datée
d'aujourd'hui, soit **modifiée aujourd'hui** (`updatedAt`, en jour local). Changer la date de la
séance en cours met `updatedAt` à jour : elle reste donc la séance du jour au rechargement.

Écartées :

- **Dernière non terminée, quelle que soit la date** : une séance oubliée (jamais terminée) resterait
  « la séance du jour » indéfiniment et capterait chaque journée.
- **Imposer de terminer avant de changer la date** : retire la souplesse voulue par #66.
- **Séparer « séance active » et date** : changement de modèle et de synchro, disproportionné.

## Conséquences

Ni le modèle de données ni la synchro ne changent : seul le chargement de l'écran du jour évolue
(`isRunningToday`). Une séance non terminée oubliée depuis la veille n'est plus reprise
automatiquement : elle reste « En cours » dans l'historique et s'ouvre depuis son lien. Cette règle
remplace celle de l'ADR 0008 pour la reprise de la séance du jour ; le reste de 0008 (une route,
`?seance=<id>`) est inchangé.
