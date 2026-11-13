/**
 * Bouton de la page Routines qui crée une routine, et titre de l'écran le temps de l'ouvrir : le
 * titre reprend le bouton pressé plutôt que « Séance passée ».
 */
export const NEW_TEMPLATE_LABEL = "Nouvelle routine";

/** Paramètre d'adresse d'une routine neuve, encore en brouillon (ADR 0045). */
const PARAM = "nouvelle";
const VALUE = "routine";

/**
 * Adresse d'une routine neuve. L'identifiant est tiré avant l'ouverture : tant qu'aucune routine ne
 * le porte, l'écran de séance ouvre un brouillon sous cet identifiant ; une fois enregistrée,
 * l'adresse ouvre la routine (rechargement, retour arrière).
 */
export function newTemplateHref(id: string): string {
  return `/?seance=${encodeURIComponent(id)}&${PARAM}=${VALUE}`;
}

/** L'adresse demande-t-elle une routine neuve ? */
export function isNewTemplate(params: Pick<URLSearchParams, "get">): boolean {
  return params.get(PARAM) === VALUE;
}
