# 0021 — Alerte sonore de fin de repos

**Statut** : Acceptée

## Contexte

Quand un repos arrive à zéro, seules une annonce et une vibration partaient, et seulement si
l'application était au premier plan. Or c'est téléphone en veille, dans la poche ou posé, que l'alerte
sert le plus. Le chrono ([0014](0014-pause-entre-series.md)) tourne dans un `setInterval` que le
navigateur gèle dès que l'écran se verrouille : un bip joué par la page à l'échéance ne sonnerait pas.
L'application étant hors ligne d'abord ([0004](0004-offline-first-repository.md)), un envoi de
notification par un serveur (Web Push) ne convient pas comme première réponse.

## Décision

- **Audio programmé.** Au départ d'un repos (et à sa reprise), on génère en mémoire un fichier WAV fait
  de silence pour la durée restante puis de la sonnerie, joué par un `<audio>`. Le navigateur traite cela
  comme de la lecture média : l'horloge est la sienne, pas celle de la page, et le son part à l'heure même
  écran verrouillé, sans réseau. Le repos en pause, arrêté, réinitialisé ou supprimé annule la lecture.
  Une session média (`Media Session`) nomme la lecture sur l'écran de verrouillage et neutralise « pause ».
- **Sonneries synthétisées**, décrites par un registre (`src/domain/ringtones.ts`) : aucune ressource à
  licencier ni à précacher ([0009](0009-service-worker-serwist.md)). Une seule en v1, « Classique » ; en
  ajouter une, c'est ajouter une entrée au registre, la préférence ne stockant que l'identifiant.
- **Préférences de l'appareil** dans une nouvelle table Dexie `preferences` (`version(3)`), séparée de
  `syncMeta` qui est réservée à la synchro. Elles ne sont pas synchronisées : un téléphone et une tablette
  n'ont pas forcément les mêmes besoins. Lecture défensive (valeur inconnue → défaut champ par champ).
- **Réglages** sur la page Compte : son activé ou non, écran gardé allumé (Wake Lock) ou non, bouton
  « Écouter ». L'annonce et la vibration restent, le son n'étant jamais le seul signal.

## Conséquences

- Limites : dépend de la tolérance du navigateur à l'audio en arrière-plan (testé sur Android) ;
  les commandes média apparaissent sur l'écran de verrouillage pendant le repos ; le son suit le volume
  média et le mode silencieux du téléphone ; le premier son exige un geste (valider une série en est un).
- iOS n'est pas couvert par cette décision. Si l'audio programmé ne tient pas sur un appareil cible, la suite
  est Web Push (serveur planificateur, réseau, PWA installée), dans un nouvel ADR.
- `useRestTimer` reçoit une alerte optionnelle (`schedule` / `cancel`) : toutes ses sorties passent par ses
  actions, l'écran de séance n'a rien d'autre à annuler.
- Un fichier WAV de 3 minutes de repos pèse environ 3 Mo en mémoire, le temps du repos.
