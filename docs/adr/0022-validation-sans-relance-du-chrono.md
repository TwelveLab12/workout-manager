# 0022 — Valider une série ne relance pas un chrono actif

**Statut** : Acceptée

## Contexte

L'[ADR 0014](0014-pause-entre-series.md) fait démarrer le chrono de pause à la validation d'une série
et n'autorise qu'un chrono à la fois. Relevé en séance réelle (#77) : valider une autre série pendant
qu'un chrono court le remplaçait et le remettait à zéro, ce qui fait perdre le temps de repos déjà écoulé.

## Décision

La validation d'une série ne lance son chrono que **si aucun n'est actif** (en cours ou en pause).
Un chrono actif n'est ni relancé ni réinitialisé par une validation, et l'annonce « Pause lancée » n'est
alors pas émise. Le hook `useRestTimer` expose `startIfIdle` pour cette règle ; `start` garde son
comportement de remplacement, utilisé par le démarrage explicite depuis la ligne de repos.

Le reste de l'ADR 0014 est inchangé.

## Conséquences

Quand deux séries sont validées à la suite, le chrono de la première continue : la pause de la seconde
n'est pas décomptée. Pour la démarrer, on l'arrête ou on la lance à la main depuis sa ligne de repos.
