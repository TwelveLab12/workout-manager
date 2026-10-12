# 0040 — Feuilles à pied collant, formulaire d'exercice allégé, sauvegarde dans le Compte

**Statut** : Acceptée. Complète [0020](0020-ergonomie-de-la-seance.md), [0026](0026-reordonner-par-glisser-deposer.md)
et [0038](0038-mode-reorganiser.md).

## Contexte

Les feuilles de la séance (exercice, série, pause, libellé, modèle) mettaient « Annuler » et « Enregistrer »
en fin de contenu : la feuille d'exercice (8 groupes de champs) dépasse l'écran de 1,7 fois à 320 px, et
le clavier virtuel cache le bas. Le formulaire d'exercice portait des blocs « Position » (Monter /
Descendre) devenus redondants avec le mode Réorganiser. La page Compte mettait la suppression du compte
avant les réglages de l'appareil. La sauvegarde (export / import), au bas d'un Historique sans fin, n'est
pas de l'historique.

## Décision

- **Pied de feuille collant** (`StickyFooter`) : le corps défile, « Annuler » et le bouton d'envoi
  restent en bas, au-dessus de la zone sûre. Le composant `SheetFooter` généré n'est pas modifié.
- **Formulaire d'exercice (séance)** : l'essentiel en haut (nom, équipement), le reste dans « Plus
  d'options » (`<details>` natif : contenu toujours dans le DOM, rien ne se perd au repli), ouvert
  d'office quand l'exercice a déjà l'un de ces réglages. « Supprimer l'exercice » reste visible hors des
  options. Les blocs Monter / Descendre disparaissent des feuilles : le mode Réorganiser les remplace.
- **Page Compte** : Compte → Synchro → Alerte de repos → **Sauvegarde** → Mot de passe → **Suppression
  en dernier**. La sauvegarde est disponible sans compte. Le menu y renvoie (`/compte#sauvegarde-titre`).
- **Historique** : un titre (`h2`) par mois, sans changer l'ordre des séances.
- **Panneau d'onglet** : le composant `tabs` généré supprime l'anneau de focus du panneau focalisable ;
  il est rétabli à l'usage (`tab-styles.ts`), ce qu'un test e2e de focus visible a révélé.

## Conséquences

- Hors périmètre, laissé à la discussion sur les animations : les transitions de `components/ui/sheet.tsx`
  (non gardées par `prefers-reduced-motion`).
- Un lien ancien vers `/historique#sauvegarde-titre` ne mène plus à la sauvegarde.
