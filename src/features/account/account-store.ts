import type { AuthService, AuthSession, AuthUser } from "@/lib/auth/auth-service";
import type {
  DexieWorkoutRepository,
  WorkoutDatabase,
} from "@/lib/repositories/dexie-workout-repository";
import { checkConsent, forgetAccount, grantConsent, type SyncConsent } from "@/lib/sync/consent";
import type { RemoteLibraryStore, RemoteWorkoutStore } from "@/lib/sync/remote";
import {
  startSync,
  type StartSyncOptions,
  type SyncEnvironment,
  type SyncRuntime,
} from "@/lib/sync/start-sync";
import type { SyncState } from "@/lib/sync/sync-controller";

export type AccountState =
  /** Le projet n'est pas configuré : l'application reste entièrement locale. */
  | { status: "unavailable" }
  | { status: "loading" }
  | {
      status: "signed-out";
      /** Le lien ouvert pour arriver ici ne marche plus : à dire une fois. */
      notice?: "link-expired" | "sign-in-failed";
    }
  /** Connecté, mais l'appareil contient des séances : rien ne part avant l'accord. */
  | {
      status: "consent";
      user: AuthUser;
      localCount: number;
      otherAccount: boolean;
      /** Arrivé par un lien de réinitialisation : le nouveau mot de passe reste à choisir. */
      recovery?: boolean;
    }
  | { status: "signed-in"; user: AuthUser; sync: SyncState; recovery?: boolean };

export interface AccountStoreDeps {
  /** `null` quand le projet n'est pas configuré. */
  auth: AuthService | null;
  db: WorkoutDatabase;
  repository: DexieWorkoutRepository;
  makeRemote: () => RemoteWorkoutStore & Partial<RemoteLibraryStore>;
  env: SyncEnvironment;
  controller?: StartSyncOptions["controller"];
}

const SERVER_STATE: AccountState = { status: "loading" };

/**
 * L'état du compte et de la synchro, hors de React (testable seul) : suit la session, demande l'accord
 * avant un premier envoi, met la synchro en marche à la connexion et l'arrête à la déconnexion.
 * Sans `auth` (projet non configuré), il ne fait rien et l'état reste « indisponible ».
 */
export class AccountStore {
  private readonly deps: AccountStoreDeps;
  private state: AccountState;
  private readonly listeners = new Set<() => void>();
  private runtime: SyncRuntime | null = null;
  private stopRuntimeSubscription: (() => void) | null = null;
  private currentUserId: string | null = null;
  /** Le compte connecté, à jour (le mot de passe défini ne relance pas la synchro). */
  private currentUser: AuthUser | null = null;
  /** Arrivé par un lien de réinitialisation et pas encore de nouveau mot de passe. */
  private recovery = false;
  /** Ce que l'adresse d'arrivée a signalé (lien expiré, échec de Google) ; consommé par le premier état « déconnecté ». */
  private linkNotice: "link-expired" | "sign-in-failed" | null = null;
  /** Invalide une résolution de session en cours quand une plus récente arrive. */
  private generation = 0;

  constructor(deps: AccountStoreDeps) {
    this.deps = deps;
    this.state = deps.auth ? { status: "loading" } : { status: "unavailable" };
  }

  getState = (): AccountState => this.state;
  getServerState = (): AccountState => SERVER_STATE;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private setState(next: AccountState) {
    this.state = next;
    for (const listener of this.listeners) listener();
  }

  /** Commence à suivre la session. Rend la fonction qui arrête tout (démontage). */
  start = (): (() => void) => {
    const { auth } = this.deps;
    if (!auth) return () => undefined;
    let stopped = false;
    const linkResult = auth.takeLinkResult();
    this.recovery = linkResult === "recovery";
    this.linkNotice =
      linkResult === "link-expired" || linkResult === "sign-in-failed" ? linkResult : null;
    const stopListening = auth.onChange((session) => {
      if (!stopped) void this.apply(session);
    });
    auth.getSession().then(
      (session) => {
        if (!stopped) void this.apply(session);
      },
      () => {
        if (!stopped) void this.apply(null);
      },
    );
    return () => {
      stopped = true;
      stopListening();
      this.stopRuntime();
    };
  };

  private async apply(session: AuthSession | null) {
    const generation = ++this.generation;
    if (!session) {
      this.currentUserId = null;
      this.currentUser = null;
      this.recovery = false;
      this.stopRuntime();
      const notice = this.linkNotice ? ({ notice: this.linkNotice } as const) : {};
      this.linkNotice = null;
      this.setState({ status: "signed-out", ...notice });
      return;
    }
    const { user } = session;
    // Un jeton renouvelé pour le même compte ne relance rien.
    if (
      this.currentUserId === user.id &&
      (this.state.status === "signed-in" || this.state.status === "consent")
    ) {
      return;
    }
    this.currentUserId = user.id;
    this.currentUser = user;
    this.stopRuntime();

    const check = await checkConsent(this.deps.db, user.id);
    if (generation !== this.generation) return;
    if (check.status === "needed") {
      this.setState({
        status: "consent",
        user,
        localCount: check.localCount,
        otherAccount: check.otherAccount,
        ...(this.recovery ? { recovery: true } : {}),
      });
      return;
    }
    this.startRuntime(user);
  }

  private startRuntime(user: AuthUser) {
    const { db, repository, makeRemote, env, controller } = this.deps;
    const runtime = startSync({
      userId: user.id,
      db,
      repository,
      remote: makeRemote(),
      env,
      controller,
    });
    this.runtime = runtime;
    const publish = () =>
      this.setState({
        status: "signed-in",
        user: this.currentUser ?? user,
        sync: runtime.controller.getState(),
        ...(this.recovery ? { recovery: true } : {}),
      });
    this.stopRuntimeSubscription = runtime.controller.subscribe(publish);
    publish();
  }

  private stopRuntime() {
    this.stopRuntimeSubscription?.();
    this.runtime?.stop();
    this.runtime = null;
    this.stopRuntimeSubscription = null;
  }

  // --- Actions de l'utilisateur ----------------------------------------------------------------

  /** Envoie un lien de connexion. Rien ne change tant que le lien n'est pas ouvert. */
  signInWithEmail = async (email: string): Promise<void> => {
    await this.requireAuth().signInWithEmail(email.trim());
  };

  /** Redirige vers Google ; la session qui en résulte arrive au retour, par l'abonnement. */
  signInWithGoogle = async (): Promise<void> => {
    await this.requireAuth().signInWithGoogle();
  };

  /** Connexion par adresse et mot de passe ; la session qui en résulte arrive par l'abonnement. */
  signInWithPassword = async (email: string, password: string): Promise<void> => {
    await this.requireAuth().signInWithPassword(email.trim(), password);
  };

  /** Définit ou change le mot de passe ; le compte affiché en tient compte tout de suite. */
  setPassword = async (password: string): Promise<void> => {
    await this.requireAuth().setPassword(password);
    const user = this.currentUser;
    if (!user) return;
    this.currentUser = { ...user, hasPassword: true };
    // Le nouveau mot de passe est choisi : la réinitialisation est terminée.
    this.recovery = false;
    if (this.state.status === "signed-in" || this.state.status === "consent") {
      const { recovery: _recovery, ...rest } = this.state;
      this.setState({ ...rest, user: this.currentUser });
    }
  };

  /** Envoie un lien pour choisir un nouveau mot de passe ; ne dit pas si l'adresse a un compte. */
  requestPasswordReset = async (email: string): Promise<void> => {
    await this.requireAuth().requestPasswordReset(email.trim());
  };

  /** Répond à la question « envoyer les séances de cet appareil ? » puis met la synchro en marche. */
  chooseConsent = async (choice: SyncConsent): Promise<void> => {
    if (this.state.status !== "consent") return;
    const { user } = this.state;
    await grantConsent(this.deps.db, user.id, choice);
    if (this.currentUserId !== user.id) return;
    this.startRuntime(user);
  };

  /** Passe tout de suite, sans attendre. */
  syncNow = (): void => {
    this.runtime?.controller.syncNow();
  };

  signOut = async (): Promise<void> => {
    const resume = this.pauseSync();
    try {
      await this.requireAuth().signOut();
    } catch (error) {
      resume();
      throw error;
    }
    await this.apply(null);
  };

  /** Supprime le compte et ses données en ligne ; les séances de l'appareil sont conservées. */
  deleteAccount = async (): Promise<void> => {
    const userId = this.currentUserId;
    const resume = this.pauseSync();
    try {
      await this.requireAuth().deleteAccount();
    } catch (error) {
      // Toujours connecté : la synchro reprend, rien n'a été supprimé.
      resume();
      throw error;
    }
    if (userId) await forgetAccount(this.deps.db, userId);
    await this.apply(null);
  };

  /** Arrête la synchro le temps d'une action ; la fonction rendue la remet en marche si l'action échoue. */
  private pauseSync(): () => void {
    const state = this.state;
    this.stopRuntime();
    return () => {
      if (state.status === "signed-in" && this.currentUserId === state.user.id)
        this.startRuntime(state.user);
    };
  }

  private requireAuth(): AuthService {
    if (!this.deps.auth) throw new Error("L'authentification n'est pas configurée.");
    return this.deps.auth;
  }
}
