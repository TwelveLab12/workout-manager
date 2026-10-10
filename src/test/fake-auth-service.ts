import {
  AuthError,
  type LinkResult,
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
  /** Le résultat du lien « ouvert » pour arriver sur la page (voir `takeLinkResult`). */
  linkResult: LinkResult | null = null;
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

  signInWithGoogle() {
    this.calls.push("signInWithGoogle");
    this.maybeFail();
    return Promise.resolve();
  }

  signInWithPassword(email: string, password: string) {
    this.calls.push(`signInWithPassword:${email}`);
    this.maybeFail();
    this.emit({
      id: "11111111-1111-4111-8111-111111111111",
      email,
      hasPassword: password.length > 0,
    });
    return Promise.resolve();
  }

  setPassword(password: string) {
    this.calls.push(`setPassword:${password}`);
    this.maybeFail();
    if (this.session) this.emit({ ...this.session.user, hasPassword: true });
    return Promise.resolve();
  }

  requestPasswordReset(email: string) {
    this.calls.push(`requestPasswordReset:${email}`);
    this.maybeFail();
    return Promise.resolve();
  }

  takeLinkResult() {
    const result = this.linkResult;
    this.linkResult = null;
    return result;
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
