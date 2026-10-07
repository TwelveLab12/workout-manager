# 0008 — Une seule route pour la séance du jour et celles de l'historique

**Statut** : Acceptée

## Contexte

L'écran de séance sert à la fois la séance du jour et les séances passées de l'historique. Une
route par identifiant (`/seances/[id]`) obligerait le service worker de l'ADR
[0003](0003-nextjs-spa-pwa.md) à mettre en cache une page par séance, et les identifiants ne sont
connus que dans IndexedDB : une séance ouverte hors ligne pour la première fois depuis un lien
serait introuvable. Par ailleurs, le thème doit suivre le réglage du système sans clignotement.

## Décision

- Une seule route `/` pour l'écran de séance : sans paramètre, la séance du jour (reprise de la
  dernière séance non terminée du jour, sinon une séance neuve) ; avec `?seance=<id>`, une séance
  de l'historique. Le paramètre est lu côté client (`useSearchParams`, sous `Suspense`).
- L'historique et la sauvegarde sont une seconde route statique, `/historique`.
- Une séance neuve n'est enregistrée qu'à son premier changement : l'historique ne se remplit pas de
  séances vides, et les séances vidées après coup n'y figurent pas.
- Le thème suit le réglage du système (`prefers-color-scheme`), sans bascule manuelle : la classe
  `dark` est posée par un petit script avant le premier rendu, puis mise à jour si le réglage
  change.

## Conséquences

Le service worker n'a que deux pages à précharger (`/` et `/historique`) pour que tout fonctionne
hors ligne, quelle que soit la séance ouverte. L'URL d'une séance (`/?seance=…`) se partage ou se
met en favori sur le même appareil, mais n'a de sens que là où les données existent (stockage local).
Le titre de page d'une séance passée est posé côté client. Une bascule de thème manuelle ou une
route par séance demanderaient un nouvel ADR qui remplace celui-ci.
