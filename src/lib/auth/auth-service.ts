// Frontière d'authentification (ADR 0011) : le reste du code ne connaît ni Supabase ni `supabase.auth`,
// seulement cette interface. Elle rend le fournisseur remplaçable et laisse tester sans réseau.

export interface AuthUser {
  id: string;
  /** Adresse du compte ; `null` pour un fournisseur qui n'en donne pas. */
  email: string | null;
}

export interface AuthSession {
  user: AuthUser;
}

export type AuthErrorCode =
  /** L'adresse saisie n'est pas acceptée. */
  | "invalid-email"
  /** Un lien vient d'être demandé pour cette adresse : le fournisseur impose un délai (`retryAfterSeconds`). */
  | "cooldown"
  /** Limite d'envoi d'e-mails atteinte pour le projet ou pour l'IP : à réessayer bien plus tard. */
  | "rate-limited"
  /** Pas de réseau, ou le fournisseur est injoignable. */
  | "offline"
  | "unknown";

export class AuthError extends Error {
  readonly code: AuthErrorCode;
  /** Pour `cooldown` : secondes à attendre avant de redemander un lien. */
  readonly retryAfterSeconds: number | undefined;

  constructor(
    code: AuthErrorCode,
    message: string,
    options?: { cause?: unknown; retryAfterSeconds?: number },
  ) {
    super(message, options);
    this.name = "AuthError";
    this.code = code;
    this.retryAfterSeconds = options?.retryAfterSeconds;
  }
}

export interface AuthService {
  /**
   * La session en cours, lue du stockage de l'appareil : disponible hors ligne, sans réseau. Un jeton
   * expiré hors ligne ne déconnecte pas ; il suspend seulement la synchro.
   */
  getSession(): Promise<AuthSession | null>;
  /** Prévient à chaque changement de session (connexion, déconnexion, expiration). */
  onChange(listener: (session: AuthSession | null) => void): () => void;
  /** Envoie par e-mail un lien de connexion ; crée le compte au premier usage. */
  signInWithEmail(email: string): Promise<void>;
  signOut(): Promise<void>;
  /** Supprime le compte et ses données en ligne ; les séances locales restent sur l'appareil. */
  deleteAccount(): Promise<void>;
}
