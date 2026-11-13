// Pages audited by e2e/a11y.spec.ts. Add every new route in the PR that creates it: like a RGAA
// audit sample, the list must cover each page template (home, list, detail, form, error…).
export const ROUTES: string[] = ["/", "/historique", "/routines", "/exercices", "/reglages"];

// Anciennes adresses des pages renommées (ADR 0043) et leur destination, vérifiées par
// e2e/navigation.spec.ts : redirection temporaire (307), jamais permanente.
export const REDIRECTS: Record<string, string> = {
  "/compte": "/reglages",
  "/modeles": "/routines",
};
