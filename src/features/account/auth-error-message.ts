import { AuthError } from "@/lib/auth/auth-service";

/** Ce que l'on dit à l'utilisateur d'une erreur d'authentification : ce qui s'est passé et quoi faire. */
export function authErrorMessage(error: unknown): string {
  if (error instanceof AuthError) {
    switch (error.code) {
      case "invalid-email":
        return "Cette adresse e-mail n'est pas acceptée. Vérifie-la et réessaie.";
      case "cooldown":
        return cooldownMessage(error.retryAfterSeconds ?? 60);
      case "rate-limited":
        return "La limite d'envoi d'e-mails est atteinte. Réessaie plus tard, dans une heure au plus.";
      case "invalid-credentials":
        return "Adresse ou mot de passe incorrect. Vérifie-les, ou reçois un lien de connexion.";
      case "weak-password":
        return "Ce mot de passe est refusé : trop court, trop courant ou déjà divulgué. Choisis-en un autre, plus long.";
      case "same-password":
        return "Ce mot de passe est déjà le tien. Choisis-en un différent.";
      case "offline":
        return "Tu es hors ligne : cette étape demande du réseau. Tes séances restent utilisables.";
    }
  }
  return "Une erreur est survenue. Réessaie dans un instant.";
}

/** Un lien vient d'être demandé pour cette adresse : combien de temps attendre avant d'en redemander un. */
export const COOLDOWN_PREFIX = "Un lien vient d'être demandé pour cette adresse.";

export function cooldownMessage(seconds: number): string {
  return `${COOLDOWN_PREFIX} Attends encore ${seconds} s avant d'en demander un autre.`;
}
