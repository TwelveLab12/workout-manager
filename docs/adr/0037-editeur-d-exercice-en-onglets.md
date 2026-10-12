# 0037 — Page Exercices : liste d'abord, éditeur en onglets adressable

**Statut** : Acceptée. Complète [0032](0032-bibliotheque-d-exercices.md), [0033](0033-materiel-de-l-utilisateur.md)
et [0034](0034-variantes-d-exercice.md) sans les remplacer.

## Contexte

Sur `/exercices`, la liste « Mes exercices » passait après deux sections de réglages ; chaque exercice
était une carte de ~130 px avec deux boutons ; l'éditeur (nom, équipement, description, réglages,
variantes) atteignait ~4 écrans de téléphone avec 3 variantes, « Enregistrer » tout en bas. L'éditeur
était un état local : le bouton Retour du système quittait la page et perdait la saisie ; un champ
numérique invalide se remettait à l'ancienne valeur sans rien dire.

## Décision

- **La liste d'abord.** Les réglages par défaut et le matériel passent dans des onglets de la page
  (« Exercices », « Par défaut », « Matériel »), l'onglet actif étant `?section=` (remplacement, pas
  d'entrée d'historique). Une ligne par exercice (un seul bouton), un champ de recherche ; la
  suppression est dans l'éditeur.
- **L'éditeur en onglets** « Fiche / Réglages / Variantes » (Base UI `Tabs` via le composant shadcn
  `tabs`). Choisis plutôt qu'accordéons (plusieurs sections ouvertes = le même long défilement),
  étapes (adaptées à une création linéaire, pas à modifier un champ précis, et elles cachent
  « Enregistrer ») ou sections ancrées (toujours une page longue) : trois groupes indépendants, un seul
  champ obligatoire, un enregistrement global.
- **Panneaux toujours montés** (`keepMounted`) : changer d'onglet ne perd rien, la cible de
  `aria-controls` reste dans le DOM. Une erreur dans un onglet est écrite sur l'onglet (« À corriger »,
  pas la couleur seule) ; à l'envoi, l'onglet fautif s'ouvre et le champ est focalisé. Un champ
  numérique invalide garde son texte, affiche son message (`role="alert"`, `aria-describedby`) et
  bloque l'enregistrement jusqu'à correction.
- **« Annuler » et « Enregistrer » collés en bas** de l'éditeur.
- **L'éditeur a une adresse** : `?exercice=<nom>` (modification) ou `?nouvel-exercice` (création),
  écrite avec l'API History native, que Next.js synchronise (`lib/url-search.ts`), sans
  `useSearchParams` (ni `Suspense`, ni contexte de routeur dans les tests). Ouvrir l'éditeur crée une
  entrée d'historique : Retour le ferme. Pas d'URL pour l'onglet de l'éditeur (état transitoire).
- **La saisie n'est pas perdue** (WCAG 3.3.7) : quitter l'éditeur autrement que par « Annuler »,
  « Enregistrer » ou la suppression garde la saisie en mémoire pour la visite ; elle est reprise à la
  réouverture, avec un message.

## Conséquences

- `ExerciseEditor` vit dans son fichier ; `exercises-screen.tsx` ne garde que la page.
- Le texte inactif des onglets du composant généré manquait de contraste : corrigé à l'usage
  (`features/exercises/tab-styles.ts`), sans modifier `components/ui/tabs.tsx`.
- Les brouillons sont en mémoire : ils ne survivent pas à un rechargement de la page.
- La feuille d'exercice de la séance (`ExerciseForm`) n'est pas touchée ici ; elle est traitée avec
  les autres formulaires.
