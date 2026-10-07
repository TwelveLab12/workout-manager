import {
  AuthError,
  type AuthErrorCode,
  type AuthService,
  type AuthSession,
  type AuthUser,
} from "@/lib/auth/auth-service";

/** Un service d'authentification en mémoire, que le test pilote : connexion, erreurs, appels reçus. */
export class FakeAuthService implements AuthService {
  session: AuthSession | null;
  readonly calls: string[] = [];
  failWith: AuthErrorCode | null = null;
  retryAfterSeconds: number | undefined;
  private readonly listeners = new Set<(session: AuthSession | null) => void>();

  constructor(user: AuthUser | null = null) {
    this.session = user ? { user } : null;
  }

  /** Simule un changement de session venu du fournisseur (lien cliqué, jeton expiré…). */
  emit(user: AuthUser | null) {
    this.session = user ? { user } : null;
    for (const listener of this.listeners) listener(this.session);
  }

  private maybeFail() {
    if (this.failWith)
      throw new AuthError(this.failWith, `échec simulé : ${this.failWith}`, {
        retryAfterSeconds: this.retryAfterSeconds,
      });
  }

  getSession() {
    return Promise.resolve(this.session);
  }

  onChange(listener: (session: AuthSession | null) => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  signInWithEmail(email: string) {
    this.calls.push(`signInWithEmail:${email}`);
    this.maybeFail();
    return Promise.resolve();
  }

  signOut() {
    this.calls.push("signOut");
    this.maybeFail();
    this.emit(null);
    return Promise.resolve();
  }

  deleteAccount() {
    this.calls.push("deleteAccount");
    this.maybeFail();
    this.emit(null);
    return Promise.resolve();
  }
}
