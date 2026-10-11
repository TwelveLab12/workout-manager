import type {
  DexieWorkoutRepository,
  WorkoutDatabase,
} from "@/lib/repositories/dexie-workout-repository";
import { DexieLocalSyncStore } from "./local-sync-store";
import { subscribeLibrary } from "@/lib/exercise-library/exercise-library-store";
import { syncLibraryOnce } from "./library-sync";
import { DexieLocalLibrarySyncStore } from "./local-library-sync-store";
import type { RemoteLibraryStore, RemoteWorkoutStore } from "./remote";
import { syncOnce } from "./sync";
import {
  createSyncController,
  type SyncController,
  type SyncControllerOptions,
} from "./sync-controller";

/** Ce que le navigateur apporte à la synchro, injectable pour les tests. */
export interface SyncEnvironment {
  isOnline(): boolean;
  /** Prévient quand le réseau tombe ou revient. */
  onOnlineChange(listener: (online: boolean) => void): () => void;
  /** Prévient quand l'application redevient visible (retour sur l'onglet, déverrouillage). */
  onVisible(listener: () => void): () => void;
}

export function browserSyncEnvironment(): SyncEnvironment {
  return {
    isOnline: () => navigator.onLine,
    onOnlineChange(listener) {
      const up = () => listener(true);
      const down = () => listener(false);
      window.addEventListener("online", up);
      window.addEventListener("offline", down);
      return () => {
        window.removeEventListener("online", up);
        window.removeEventListener("offline", down);
      };
    },
    onVisible(listener) {
      const onChange = () => {
        if (document.visibilityState === "visible") listener();
      };
      document.addEventListener("visibilitychange", onChange);
      return () => document.removeEventListener("visibilitychange", onChange);
    },
  };
}

export interface StartSyncOptions {
  userId: string;
  db: WorkoutDatabase;
  repository: DexieWorkoutRepository;
  /** Un serveur qui sait aussi la bibliothèque (`RemoteLibraryStore`) la synchronise ; sinon, les séances seules. */
  remote: RemoteWorkoutStore & Partial<RemoteLibraryStore>;
  env: SyncEnvironment;
  controller?: Partial<Pick<SyncControllerOptions, "debounceMs" | "retryBaseMs" | "retryMaxMs">>;
}

export interface SyncRuntime {
  controller: SyncController;
  stop(): void;
}

/**
 * Met la synchro en marche pour un compte : une première passe tout de suite, puis à chaque écriture
 * locale, au retour du réseau et au retour sur l'application. `stop` débranche tout (déconnexion).
 */
export function startSync({
  userId,
  db,
  repository,
  remote,
  env,
  controller: controllerOptions,
}: StartSyncOptions): SyncRuntime {
  const local = new DexieLocalSyncStore(db, repository);
  const libraryRemote =
    remote.pullLibrary && remote.pushLibrary
      ? {
          pullLibrary: remote.pullLibrary.bind(remote),
          pushLibrary: remote.pushLibrary.bind(remote),
        }
      : null;
  const libraryLocal = new DexieLocalLibrarySyncStore(db);
  const controller = createSyncController({
    run: async () => {
      const result = await syncOnce({ local, remote, userId });
      if (libraryRemote)
        await syncLibraryOnce({ local: libraryLocal, remote: libraryRemote, userId });
      return result;
    },
    online: env.isOnline(),
    ...controllerOptions,
  });
  const stops = [
    repository.subscribe(() => controller.requestSync()),
    ...(libraryRemote ? [subscribeLibrary(() => controller.requestSync())] : []),
    env.onOnlineChange((online) => controller.setOnline(online)),
    env.onVisible(() => controller.requestSync()),
  ];
  controller.requestSync();
  return {
    controller,
    stop() {
      for (const stop of stops) stop();
      controller.stop();
    },
  };
}
