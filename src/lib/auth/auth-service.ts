// Frontière d'authentification (ADR 0011) : le reste du code ne connaît ni Supabase ni `supabase.auth`,
// seulement cette interface. Elle rend le fournisseur remplaçable et laisse tester sans réseau.

export interface AuthUser {
  id: string;
  /** Adresse du compte ; `null` pour un fournisseur qui n'en donne pas. */
  email: string | null;
  /**
   * Un mot de passe a été défini (ADR 0018). Le fournisseur ne le dit pas : c'est un indicateur posé
   * par l'application à la définition, qui sert à proposer d'en définir un, pas à sécuriser quoi que ce soit.
   */
  hasPassword?: boolean;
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
  /** Adresse ou mot de passe incorrect : volontairement indistinct, pour ne pas révéler quelles adresses ont un compte. */
  | "invalid-credentials"
  /** Le mot de passe est refusé (trop court, trop courant ou divulgué). */
  | "weak-password"
  /** Le nouveau mot de passe est identique à l'actuel. */
  | "same-password"
  | "unknown";

/** Ce que le lien reçu par e-mail a produit à l'ouverture de la page (lu une seule fois, voir `takeLinkResult`). */
export type LinkResult =
  /** Lien de réinitialisation valide : une session est ouverte, il reste à choisir un nouveau mot de passe. */
  | "recovery"
  /** Lien expiré, déjà utilisé ou invalide. */
  | "link-expired"
  /** Le fournisseur (Google) a renvoyé une erreur : connexion refusée ou abandonnée, ou échec côté fournisseur. */
  | "sign-in-failed";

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
  /**
   * Connexion avec Google : redirige le navigateur vers Google, qui ramène sur la page des réglages avec
   * une session. Une adresse e-mail déjà connue (lien magique, mot de passe) retrouve le même compte :
   * le fournisseur relie les identités sur une adresse **vérifiée** (ADR 0029). Ne rend la main qu'en
   * cas d'échec avant la redirection.
   */
  signInWithGoogle(): Promise<void>;
  /** Connexion par adresse et mot de passe. */
  signInWithPassword(email: string, password: string): Promise<void>;
  /** Définit ou change le mot de passe du compte connecté. */
  setPassword(password: string): Promise<void>;
  /**
   * Envoie un lien de réinitialisation du mot de passe. Réussit de la même façon que l'adresse ait un
   * compte ou non : on ne révèle pas quelles adresses sont inscrites.
   */
  requestPasswordReset(email: string): Promise<void>;
  /**
   * Le résultat du lien ouvert pour arriver sur cette page, ou `null`. Il faut le lire au démarrage : le
   * fournisseur efface l'adresse du lien aussitôt qu'il l'a traité. Rend `null` aux appels suivants.
   */
  takeLinkResult(): LinkResult | null;
  signOut(): Promise<void>;
  /** Supprime le compte et ses données en ligne ; les séances locales restent sur l'appareil. */
  deleteAccount(): Promise<void>;
}
