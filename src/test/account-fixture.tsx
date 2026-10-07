import { createWorkout } from "@/domain/operations";
import type { Workout } from "@/domain/workout";
import type { AuthUser } from "@/lib/auth/auth-service";
import {
  DexieWorkoutRepository,
  WorkoutDatabase,
} from "@/lib/repositories/dexie-workout-repository";
import type { SyncEnvironment } from "@/lib/sync/start-sync";
import { AccountStore } from "@/features/account/account-store";
import { FakeAuthService } from "./fake-auth-service";
import { MemoryRemoteStore } from "./memory-remote-store";

export const ALICE: AuthUser = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "alice@exemple.fr",
};

export const workout = (id: string, name = id): Workout =>
  createWorkout({ id, date: "2026-10-07", now: "2026-10-07T12:00:00.000Z", name });

/** Un appareil, un faux service d'authentification, un serveur en mémoire et un magasin du compte. */
export function createAccountFixture(
  options: { user?: AuthUser | null; seed?: Workout[]; auth?: FakeAuthService | null } = {},
) {
  const db = new WorkoutDatabase(crypto.randomUUID());
  const repository = new DexieWorkoutRepository(db);
  const auth =
    options.auth === null ? null : (options.auth ?? new FakeAuthService(options.user ?? null));
  const remote = new MemoryRemoteStore();

  let online = true;
  const onlineListeners = new Set<(online: boolean) => void>();
  const env: SyncEnvironment = {
    isOnline: () => online,
    onOnlineChange: (listener) => (
      onlineListeners.add(listener),
      () => onlineListeners.delete(listener)
    ),
    onVisible: () => () => undefined,
  };

  const store = new AccountStore({
    auth,
    db,
    repository,
    makeRemote: () => remote,
    env,
    controller: { debounceMs: 10, retryBaseMs: 10 },
  });

  return {
    db,
    repository,
    auth,
    remote,
    store,
    seed: async () => {
      for (const w of options.seed ?? []) await repository.save(w);
    },
    setOnline(next: boolean) {
      online = next;
      for (const listener of onlineListeners) listener(next);
    },
    close: () => db.close(),
  };
}
