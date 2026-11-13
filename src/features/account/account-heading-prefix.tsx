/**
 * Préfixe, lu seulement par les lecteurs d'écran, des titres de la section du compte : leur texte
 * visible change avec l'état (« Connecté », « Synchronisation indisponible »…). Le lien « Compte » du
 * sommaire mène ainsi à « Compte : Connecté », qui confirme l'arrivée (WCAG 2.4.6, RGAA 9.1).
 * L'espace reste hors du `span` : à l'intérieur, le calcul du nom accessible le retire.
 */
export function AccountHeadingPrefix() {
  return (
    <>
      <span className="sr-only">Compte :</span>{" "}
    </>
  );
}
