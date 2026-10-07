import { AuthError } from "@/lib/auth/auth-service";

/** Ce que l'on dit à l'utilisateur d'une erreur d'authentification : ce qui s'est passé et quoi faire. */
export function authErrorMessage(error: unknown): string {
  if (error instanceof AuthError) {
    switch (error.code) {
      case "invalid-email":
        return "Cette adresse e-mail n'est pas acceptée. Vérifie-la et réessaie.";
      case "rate-limited":
        return "Trop de demandes pour le moment. Attends quelques minutes avant de redemander un lien.";
      case "offline":
        return "Tu es hors ligne : cette étape demande du réseau. Tes séances restent utilisables.";
    }
  }
  return "Une erreur est survenue. Réessaie dans un instant.";
}
