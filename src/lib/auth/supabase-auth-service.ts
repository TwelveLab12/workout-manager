import type { Session } from "@supabase/supabase-js";
import type { AppSupabaseClient } from "@/lib/supabase/client";
import { AuthError, type AuthService, type AuthSession } from "./auth-service";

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

/** Supabase Auth, sous l'identité du client du navigateur (ADR 0011). */
export class SupabaseAuthService implements AuthService {
  private readonly client: AppSupabaseClient;
  private readonly redirectTo: () => string;

  /** `redirectTo` : où le lien reçu par e-mail ramène (adresse à autoriser dans Supabase). */
  constructor(client: AppSupabaseClient, redirectTo: () => string) {
    this.client = client;
    this.redirectTo = redirectTo;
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
