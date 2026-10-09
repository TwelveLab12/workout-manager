# 0023 — Chrono de pause toujours visible

**Statut** : Acceptée

## Contexte

Le chrono d'une pause ([0014](0014-pause-entre-series.md)) ne s'affiche que dans la ligne de repos de
sa série ou de son exercice. Relevé en séance réelle (#78) : dès qu'on fait défiler la séance, il sort
de l'écran et on ne sait plus combien de repos il reste.

## Décision

Un bandeau `TimerBanner` est collé en haut de l'écran (`position: sticky; top: 0`) tant qu'un chrono
est actif. Il montre le temps restant et deux commandes de 44 px minimum : pause/reprise (libellé
constant, état par `aria-pressed`) et arrêt.

- Le temps est un `role="timer"` : il n'est pas annoncé à chaque seconde. Les annonces restent celles de
  la région `status` de l'écran (lancé, en pause, repris, arrêté, terminé).
- Le bandeau est en haut, hors de la barre d'actions basse qui porte déjà les actions principales et
  l'annulation. `scroll-padding-block` de `globals.css` réserve sa hauteur pour que le focus ne soit
  jamais masqué (WCAG 2.4.11).
- Les contrôles de la ligne de repos restent : le bandeau les double, il ne les remplace pas.

## Conséquences

Quand un chrono tourne, le temps apparaît deux fois (bandeau et ligne de repos). Le bandeau consomme
environ 3,5 rem de hauteur d'écran pendant tout le repos.
