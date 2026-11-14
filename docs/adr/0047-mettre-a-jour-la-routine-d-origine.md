# 0047 — Une séance garde sa routine d'origine : la mettre à jour ou en créer une variante

**Statut** : Acceptée. Complète [0027](0027-modeles-de-seance.md) (le lien séance → modèle
remplace « pas de lien entre les deux pour l'instant ») et [0044](0044-routines.md) ; reprend la
règle de nom de [0045](0045-creer-une-routine-sans-seance.md).

## Contexte

Une séance démarrée depuis une routine s'ajuste selon le jour (charges et répétitions qui montent).
Pour reporter ces ajustements, il ne restait que « Enregistrer comme routine », qui crée une
deuxième routine du même nom : la routine d'origine ne progressait jamais (#92). Il fallait garder
le lien séance → routine et décider du comportement : écraser, comparer, ou historiser les versions
de la routine. Une historisation bornée à N versions a été envisagée puis écartée : rien dans
l'usage ne demande de revenir à une version précédente, et elle alourdirait chaque routine
synchronisée.

## Décision

- **Lien** : `Workout.templateId`, posé par `createWorkoutFromTemplate`. Il désigne la routine d'où la
  séance vient, et ne change plus. Il est absent sur une routine (`createTemplate` ne le copie pas),
  sur une séance libre et sur une séance démarrée avant ce lien (rien ne permet de la rattacher).
  Le schéma de sauvegarde le valide comme identifiant. Aucune migration Supabase ni nouvelle
  version Dexie : le champ n'est pas indexé et le document `jsonb` l'accepte (0027).
- **Deux actions dans le menu de la séance**, en cours ou terminée, quand la routine d'origine
  existe sur l'appareil : « Mettre à jour la routine » et « Enregistrer comme variante », à la place
  de « Enregistrer comme routine ». Routine supprimée ou pas encore synchronisée : la séance se
  comporte comme une séance libre. La routine est lue d'avance, avec les noms proposés, pour que la
  feuille s'ouvre dans l'appui qui ferme le menu (WCAG 2.4.3).
- **Mettre à jour écrase, sans historique** (`updateTemplateFromWorkout`) : la structure de la
  séance remplace celle de la routine (séries à valider, sans notes), qui garde son identifiant, son
  nom, sa date et sa création ; seul `updatedAt` avance (la plus récente gagne,
  [0012](0012-moteur-de-synchro.md)). Le nom reste celui de la routine même si la séance a été
  renommée. Rien ne gardant l'ancienne version, il n'y a pas d'annulation : une feuille de
  confirmation nomme la routine, dit ce qui est remplacé et résume avant / après (« 1 exercice ·
  1 série » → « 2 exercices · 3 séries »). « Annuler » est le premier bouton atteint. La routine est
  relue juste avant l'écriture ; supprimée entre-temps, elle n'est pas recréée : le message le dit
  et propose d'enregistrer la séance comme routine, puisque réessayer ne servirait à rien.
- **Variante** : une nouvelle routine, comme « Enregistrer comme routine », sous un nom proposé
  « <routine> (variante) », puis « (variante 2) »… jusqu'au premier nom libre (comparaison de 0045),
  raccourci pour tenir dans les 60 caractères du champ. Une routine d'origine sans nom donne
  « Routine N ». La variante ne porte pas de lien vers la routine d'origine.
- **Résultat dans la feuille**, comme pour « Enregistrer comme routine » : message d'état qui prend le
  focus et lien « Voir les routines » ; un échec est une alerte reliée au bouton, vidée à chaque
  essai pour qu'un même échec répété soit annoncé de nouveau. Le texte qui distingue les deux
  actions (« seront remplacés », « reste inchangée ») est la description du dialogue, lue à
  l'ouverture.

## Conséquences

- Une routine progresse depuis la séance, sans doublon. La séance garde son lien après une mise à
  jour ou une variante : on peut mettre à jour de nouveau.
- Une mise à jour faite par erreur ne se défait pas : il faut corriger la routine à la main
  (« Modifier »). La confirmation et le résumé avant / après sont la seule protection.
- Deux appareils qui mettent à jour la même routine : la dernière écriture gagne, l'autre est perdue
  sans avertissement (0012).
- Les séances démarrées avant ce changement n'ont pas de lien : elles ne proposent que
  « Enregistrer comme routine ».
- L'origine n'est pas affichée dans l'en-tête de la séance ni dans l'historique : elle ne se voit
  qu'aux actions du menu.
