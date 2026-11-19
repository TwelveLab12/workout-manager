export type SyncStatus = "idle" | "syncing" | "error" | "offline";

export interface SyncState {
  status: SyncStatus;
  /** Dernière passe réussie, ou `null` tant qu'il n'y en a pas eu. */
  lastSyncedAt: Date | null;
  /**
   * Dernière erreur, tant que la passe suivante n'a pas réussi ; oubliée au retour du réseau, qui
   * repart de zéro (une panne de réseau n'est pas une erreur à montrer). `null` sinon.
   */
  error: unknown;
}

export interface SyncControllerOptions {
  /** Une passe de synchro (typiquement `syncOnce` pour un compte). */
  run: () => Promise<unknown>;
  /** Premier état de la connexion ; la suite passe par `setOnline`. */
  online: boolean;
  /** Regroupe les demandes rapprochées (chaque appui sur « + » en produit une). */
  debounceMs?: number;
  retryBaseMs?: number;
  retryMaxMs?: number;
  /** Injectables pour les tests. */
  now?: () => Date;
}

export interface SyncController {
  getState(): SyncState;
  subscribe(listener: () => void): () => void;
  /** Demande une passe : regroupée avec les demandes proches, jamais en parallèle d'une autre. */
  requestSync(): void;
  /** Lance une passe tout de suite (bouton « Synchroniser maintenant »), sans attendre le regroupement. */
  syncNow(): void;
  /** À brancher sur les événements `online` / `offline` du navigateur. */
  setOnline(online: boolean): void;
  /** Arrête tout : plus de passe, plus de reprise (déconnexion, fermeture). */
  stop(): void;
}

/**
 * Pilote la synchro : quand la lancer, comment la reprendre après un échec, et dans quel état elle est
 * (pour l'interface). Hors ligne, elle ne tente rien ; à la reconnexion, elle repart tout de suite.
 * Une demande reçue pendant une passe en provoque une seconde, pour ne rien laisser en retard.
 */
export function createSyncController({
  run,
  online: initialOnline,
  debounceMs = 1_000,
  retryBaseMs = 2_000,
  retryMaxMs = 5 * 60_000,
  now = () => new Date(),
}: SyncControllerOptions): SyncController {
  let state: SyncState = {
    status: initialOnline ? "idle" : "offline",
    lastSyncedAt: null,
    error: null,
  };
  let online = initialOnline;
  let stopped = false;
  let running = false;
  let again = false;
  let failures = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<() => void>();

  function setState(next: Partial<SyncState>) {
    state = { ...state, ...next };
    for (const listener of listeners) listener();
  }

  function schedule(delayMs: number) {
    clearTimeout(timer);
    timer = setTimeout(() => void pass(), delayMs);
  }

  async function pass() {
    if (stopped || !online) return;
    if (running) {
      again = true;
      return;
    }
    running = true;
    again = false;
    setState({ status: "syncing" });
    try {
      await run();
      failures = 0;
      setState({ status: "idle", lastSyncedAt: now(), error: null });
      if (again && !stopped) schedule(debounceMs);
    } catch (error) {
      failures += 1;
      // Une panne de réseau n'est pas une erreur à montrer : on attend la reconnexion.
      setState({ status: online ? "error" : "offline", error });
      if (online && !stopped) schedule(Math.min(retryBaseMs * 2 ** (failures - 1), retryMaxMs));
    } finally {
      running = false;
    }
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    requestSync() {
      if (stopped) return;
      if (running) {
        again = true;
        return;
      }
      if (!online) return;
      schedule(debounceMs);
    },
    syncNow() {
      if (stopped) return;
      if (running) {
        again = true;
        return;
      }
      if (online) schedule(0);
    },
    setOnline(next) {
      if (stopped || next === online) return;
      online = next;
      if (!next) {
        clearTimeout(timer);
        if (!running) setState({ status: "offline" });
        return;
      }
      setState({ status: running ? "syncing" : "idle", error: null });
      failures = 0;
      schedule(0);
    },
    stop() {
      stopped = true;
      clearTimeout(timer);
      listeners.clear();
    },
  };
}
