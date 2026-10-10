import type { Session } from "@supabase/supabase-js";
import type { AppSupabaseClient } from "@/lib/supabase/client";
import { AuthError, type AuthService, type AuthSession, type LinkResult } from "./auth-service";

function toSession(session: Session | null): AuthSession | null {
  if (!session) return null;
  const { id, email, user_metadata: metadata } = session.user;
  return { user: { id, email: email ?? null, hasPassword: metadata?.has_password === true } };
}

interface ProviderError {
  name?: string;
  message: string;
  status?: number;
  code?: string;
}

/** Traduit une erreur de Supabase en erreur de l'application : le reste du code ne lit jamais les leurs. */
function toAuthError(error: ProviderError): AuthError {
  const code = error.code ?? "";
  if (error.name === "AuthRetryableFetchError" || /failed to fetch|network/i.test(error.message)) {
    return new AuthError("offline", error.message, { cause: error });
  }
  // « For security purposes, you can only request this after 56 seconds » : délai par adresse, court,
  // à ne pas confondre avec la limite d'envoi du projet (même code, sans durée dans le message).
  const wait = /after (\d+) seconds?/i.exec(error.message);
  if (wait?.[1] && (error.status === 429 || code.includes("rate_limit"))) {
    return new AuthError("cooldown", error.message, {
      cause: error,
      retryAfterSeconds: Number(wait[1]),
    });
  }
  if (error.status === 429 || code.includes("rate_limit")) {
    return new AuthError("rate-limited", error.message, { cause: error });
  }
  if (code === "invalid_credentials") {
    return new AuthError("invalid-credentials", error.message, { cause: error });
  }
  if (code === "weak_password") {
    return new AuthError("weak-password", error.message, { cause: error });
  }
  if (code === "same_password") {
    return new AuthError("same-password", error.message, { cause: error });
  }
  if (code === "email_address_invalid" || /invalid.*email|email.*invalid/i.test(error.message)) {
    return new AuthError("invalid-email", error.message, { cause: error });
  }
  return new AuthError("unknown", error.message, { cause: error });
}

/**
 * Ce que l'adresse de la page dit du lien qui vient de l'ouvrir. Supabase place le résultat dans le
 * fragment (`#access_token=…&type=recovery`, ou `#error=…&error_code=otp_expired`), puis l'efface.
 */
export function readLinkResult(location: Pick<Location, "hash" | "search">): LinkResult | null {
  const params = new URLSearchParams(location.hash.replace(/^#/, "") || location.search);
  // Un lien de connexion expiré ou déjà utilisé (`otp_expired`) ; toute autre erreur renvoyée dans
  // l'adresse vient du fournisseur (Google : accès refusé, échec côté serveur…).
  if (params.get("error_code") === "otp_expired") return "link-expired";
  if (params.get("error") || params.get("error_code")) return "sign-in-failed";
  if (params.get("type") === "recovery" && params.get("access_token")) return "recovery";
  return null;
}

/** Supabase Auth, sous l'identité du client du navigateur (ADR 0011). */
export class SupabaseAuthService implements AuthService {
  private readonly client: AppSupabaseClient;
  private readonly redirectTo: () => string;

  /** `redirectTo` : où le lien reçu par e-mail ramène (adresse à autoriser dans Supabase). */
  constructor(client: AppSupabaseClient, redirectTo: () => string) {
    this.client = client;
    this.redirectTo = redirectTo;
    // Avant que le client ait fini de traiter (et d'effacer) l'adresse : il le fait de façon asynchrone.
    this.linkResult = typeof window === "undefined" ? null : readLinkResult(window.location);
  }

  private linkResult: LinkResult | null;

  takeLinkResult(): LinkResult | null {
    const result = this.linkResult;
    this.linkResult = null;
    return result;
  }

  async requestPasswordReset(email: string): Promise<void> {
    const { error } = await this.client.auth.resetPasswordForEmail(email, {
      redirectTo: this.redirectTo(),
    });
    if (error) throw toAuthError(error);
  }

  async getSession(): Promise<AuthSession | null> {
    const { data, error } = await this.client.auth.getSession();
    if (error) throw toAuthError(error);
    return toSession(data.session);
  }

  onChange(listener: (session: AuthSession | null) => void): () => void {
    const { data } = this.client.auth.onAuthStateChange((_event, session) =>
      listener(toSession(session)),
    );
    return () => data.subscription.unsubscribe();
  }

  async signInWithEmail(email: string): Promise<void> {
    const { error } = await this.client.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: this.redirectTo(), shouldCreateUser: true },
    });
    if (error) throw toAuthError(error);
  }

  async signInWithGoogle(): Promise<void> {
    // Sans réseau, la redirection mènerait à une page d'erreur du navigateur : on le dit avant.
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      throw new AuthError("offline", "Hors ligne : la connexion avec Google demande du réseau.");
    }
    const { error } = await this.client.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: this.redirectTo(),
        // Laisse choisir le compte Google plutôt que de reprendre silencieusement le dernier.
        queryParams: { prompt: "select_account" },
      },
    });
    if (error) throw toAuthError(error);
  }

  async signInWithPassword(email: string, password: string): Promise<void> {
    const { error } = await this.client.auth.signInWithPassword({ email, password });
    if (error) throw toAuthError(error);
  }

  async setPassword(password: string): Promise<void> {
    // `has_password` : le fournisseur ne dit pas si un mot de passe existe ; on le note pour ne plus le proposer.
    const { error } = await this.client.auth.updateUser({ password, data: { has_password: true } });
    if (error) throw toAuthError(error);
  }

  async signOut(): Promise<void> {
    // `local` : seule cette session se ferme, les autres appareils restent connectés.
    const { error } = await this.client.auth.signOut({ scope: "local" });
    if (error) throw toAuthError(error);
  }

  async deleteAccount(): Promise<void> {
    const { error } = await this.client.rpc("delete_my_account");
    if (error) throw toAuthError(error);
    // Le compte n'existe plus : fermer la session locale, sans attendre le serveur qui ne la connaît plus.
    await this.client.auth.signOut({ scope: "local" }).catch(() => undefined);
  }
}
