# 0028 — La dernière série lance le repos entre exercices

**Statut** : Acceptée

## Contexte

L'[ADR 0014](0014-pause-entre-series.md) lançait le chrono à la validation d'une série, sauf pour la
dernière : « après la dernière série d'un exercice, aucun chrono n'est lancé, c'est la pause entre
exercices ([0005](0005-modele-de-seance.md)) qui s'applique », pour ne pas cumuler deux temps de repos.
Mais ce relais restait **manuel** : en séance réelle (retour sur #99), il fallait lancer à la main le
repos placé entre deux exercices, alors que tout le reste du repos part tout seul. Le mode plein écran
(#68) rend ce geste d'autant plus pénible.

## Décision

Valider la **dernière série d'un exercice** lance la pause entre exercices (`RestItem`) qui le suit,
s'il y en a une (`restAfterExercise`, juste après l'exercice dans la séance). Les règles sont celles des
pauses entre séries :

- un seul chrono tourne à la fois, et la validation ne lance rien si un chrono est **déjà actif**, en
  cours ou en pause ([0022](0022-validation-sans-relance-du-chrono.md), `startIfIdle`) ;
- l'annonce « Pause de … lancée » et l'alarme de fin de repos s'appliquent comme pour une pause entre
  séries ([0021](0021-alerte-sonore-de-fin-de-repos.md)) ;
- **dévalider** la série arrête ce chrono s'il tourne pour cette pause ;
- sans pause après l'exercice (dernier exercice, exercices consécutifs), rien n'est lancé.

Cela remplace la seule clause de 0014 « après la dernière série, aucun chrono n'est lancé » ; le reste de
0014 et de 0022 est inchangé. Le démarrage à la main depuis la ligne de repos reste possible.

## Conséquences

Il n'y a toujours pas deux temps de repos cumulés : la dernière série n'a pas de pause entre séries, c'est
la pause entre exercices qui démarre. Valider la dernière série d'un exercice alors qu'un chrono tourne
encore (celui d'une série précédente) ne lance pas la pause entre exercices : on la démarre à la main si
besoin. Le même comportement vaut dans le mode plein écran, qui réutilise la même validation.
