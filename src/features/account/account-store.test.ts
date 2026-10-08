import "fake-indexeddb/auto";
import { afterEach, describe, expect, it } from "vitest";
import { createWorkout } from "@/domain/operations";
import type { Workout } from "@/domain/workout";
import { AuthError, type AuthUser } from "@/lib/auth/auth-service";
import {
  DexieWorkoutRepository,
  WorkoutDatabase,
} from "@/lib/repositories/dexie-workout-repository";
import { checkConsent } from "@/lib/sync/consent";
import type { SyncEnvironment } from "@/lib/sync/start-sync";
import { FakeAuthService } from "@/test/fake-auth-service";
import { MemoryRemoteStore } from "@/test/memory-remote-store";
import { AccountStore, type AccountState } from "./account-store";

const ALICE: AuthUser = { id: "11111111-1111-4111-8111-111111111111", email: "alice@exemple.fr" };
const BOB: AuthUser = { id: "22222222-2222-4222-8222-222222222222", email: "bob@exemple.fr" };
const W1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const W2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const T0 = "2026-10-07T12:00:00.000Z";
const T1 = "2026-10-07T12:30:00.000Z";

const databases: WorkoutDatabase[] = [];
const stops: Array<() => void> = [];
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  for (const db of databases.splice(0)) db.close();
});

const environment: SyncEnvironment = {
  isOnline: () => true,
  onOnlineChange: () => () => undefined,
  onVisible: () => () => undefined,
};

const workout = (id: string, over: Partial<Workout> = {}): Workout => ({
  ...createWorkout({ id, date: "2026-10-07", now: T0, name: id }),
  ...over,
});

/** Un appareil (séances déjà là, ou non), un serveur en mémoire, et un magasin démarré. */
async function setup(
  options: {
    user?: AuthUser | null;
    auth?: FakeAuthService | null;
    seed?: Workout[];
    start?: boolean;
  } = {},
) {
  const db = new WorkoutDatabase(crypto.randomUUID());
  databases.push(db);
  const repository = new DexieWorkoutRepository(db);
  for (const w of options.seed ?? []) await repository.save(w);
  const auth =
    options.auth === null ? null : (options.auth ?? new FakeAuthService(options.user ?? null));
  const remote = new MemoryRemoteStore();
  let remotesMade = 0;
  const store = new AccountStore({
    auth,
    db,
    repository,
    makeRemote: () => ((remotesMade += 1), remote),
    env: environment,
    controller: { debounceMs: 10, retryBaseMs: 10 },
  });
  if (options.start !== false) stops.push(store.start());
  return {
    db,
    repository,
    auth,
    remote,
    store,
    remotesMade: () => remotesMade,
    begin: () => stops.push(store.start()),
  };
}

const until = async (check: () => boolean | Promise<boolean>) => {
  for (let i = 0; i < 200; i++) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error("délai dépassé");
};
const status = (store: AccountStore) => store.getState().status;
const waitFor = (store: AccountStore, wanted: AccountState["status"]) =>
  until(() => status(store) === wanted);
const idle = (ms = 80) => new Promise((resolve) => setTimeout(resolve, ms));

describe("état de départ", () => {
  it("est « indisponible » quand le projet n'est pas configuré, et le reste", async () => {
    const { store } = await setup({ auth: null });
    expect(status(store)).toBe("unavailable");
    await idle(30);
    expect(status(store)).toBe("unavailable");
    await expect(store.signInWithEmail("a@b.fr")).rejects.toThrow();
  });

  it("charge la session de l'appareil puis se déclare déconnecté sans compte", async () => {
    const { store, begin } = await setup({ start: false });
    expect(status(store)).toBe("loading");
    begin();
    await waitFor(store, "signed-out");
  });

  it("se déclare déconnecté si la session ne peut pas être lue", async () => {
    const auth = new FakeAuthService();
    auth.getSession = () => Promise.reject(new Error("stockage indisponible"));
    const { store } = await setup({ auth });
    await waitFor(store, "signed-out");
  });

  it("rend le même objet d'état tant que rien ne change (nécessaire à l'affichage)", async () => {
    const { store } = await setup();
    await waitFor(store, "signed-out");
    expect(store.getState()).toBe(store.getState());
  });
});

describe("connexion sur un appareil vide", () => {
  it("reprend une session existante et synchronise sans rien demander", async () => {
    const { store, repository, remote } = await setup({ user: ALICE });
    await waitFor(store, "signed-in");
    expect(store.getState()).toMatchObject({ status: "signed-in", user: ALICE });

    await repository.save(workout(W1));
    await until(() => remote.rows.has(W1));
  });

  it("passe de déconnecté à connecté quand le lien reçu par e-mail est ouvert", async () => {
    const { store, auth } = await setup();
    await waitFor(store, "signed-out");
    auth?.emit(ALICE);
    await waitFor(store, "signed-in");
  });

  it("ne relance pas la synchro quand le jeton est simplement renouvelé", async () => {
    const { store, auth, remotesMade } = await setup({ user: ALICE });
    await waitFor(store, "signed-in");
    auth?.emit(ALICE);
    auth?.emit({ ...ALICE });
    await idle();
    expect(remotesMade()).toBe(1);
    expect(status(store)).toBe("signed-in");
  });

  it("reçoit les séances du compte au premier passage", async () => {
    const { store, repository, remote } = await setup({ user: ALICE });
    await remote.push(ALICE.id, workout(W2, { name: "Du serveur" }));
    await waitFor(store, "signed-in");
    await until(async () => (await repository.get(W2))?.name === "Du serveur");
  });
});

describe("premier envoi : l'accord de l'utilisateur", () => {
  it("demande avant d'envoyer quand l'appareil contient des séances, et n'envoie rien en attendant", async () => {
    const { store, remote } = await setup({ user: ALICE, seed: [workout(W1), workout(W2)] });
    await waitFor(store, "consent");
    expect(store.getState()).toMatchObject({ localCount: 2, otherAccount: false });
    await idle();
    expect(remote.pushes).toBe(0);
  });

  it("« envoyer » met la synchro en marche et envoie les séances de l'appareil", async () => {
    const { store, remote } = await setup({ user: ALICE, seed: [workout(W1), workout(W2)] });
    await waitFor(store, "consent");
    await store.chooseConsent("send");
    await waitFor(store, "signed-in");
    await until(() => remote.rows.size === 2);
  });

  it("« garder » ne les envoie pas, mais envoie celles qu'on modifie ensuite", async () => {
    const { store, remote, repository } = await setup({
      user: ALICE,
      seed: [workout(W1), workout(W2)],
    });
    await waitFor(store, "consent");
    await store.chooseConsent("keep");
    await waitFor(store, "signed-in");
    await idle(150);
    expect(remote.rows.size).toBe(0);

    await repository.save(workout(W1, { name: "Modifiée", updatedAt: T1 }));
    await until(() => remote.rows.has(W1));
    expect(remote.rows.has(W2)).toBe(false);
  });

  it("ne redemande pas au retour du même compte sur l'appareil", async () => {
    const { store, auth, db } = await setup({ user: ALICE, seed: [workout(W1)] });
    await waitFor(store, "consent");
    await store.chooseConsent("send");
    auth?.emit(null);
    await waitFor(store, "signed-out");
    expect((await checkConsent(db, ALICE.id)).status).toBe("granted");
    auth?.emit(ALICE);
    await waitFor(store, "signed-in");
  });

  it("prévient quand l'appareil a déjà servi à un autre compte", async () => {
    const { store, auth } = await setup({ user: ALICE, seed: [workout(W1)] });
    await waitFor(store, "consent");
    await store.chooseConsent("send");
    await waitFor(store, "signed-in");

    auth?.emit(BOB);
    await waitFor(store, "consent");
    expect(store.getState()).toMatchObject({ status: "consent", user: BOB, otherAccount: true });
  });

  it("ignore une réponse arrivée sans question en attente", async () => {
    const { store } = await setup({ user: ALICE });
    await waitFor(store, "signed-in");
    await store.chooseConsent("send");
    expect(status(store)).toBe("signed-in");
  });

  it("ne se laisse pas surprendre par deux comptes qui se succèdent vite", async () => {
    const { store, auth, remotesMade } = await setup({ seed: [workout(W1)] });
    await waitFor(store, "signed-out");
    auth?.emit(ALICE);
    auth?.emit(BOB);
    await waitFor(store, "consent");
    await idle();
    expect(store.getState()).toMatchObject({ status: "consent", user: BOB });
    expect(remotesMade()).toBe(0);
  });
});

describe("déconnexion, expiration, suppression", () => {
  it("la déconnexion arrête la synchro : plus rien ne part", async () => {
    const { store, auth, repository, remote } = await setup({ user: ALICE });
    await waitFor(store, "signed-in");
    await store.signOut();
    expect(status(store)).toBe("signed-out");
    expect(auth?.calls).toContain("signOut");

    await repository.save(workout(W1));
    await idle(150);
    expect(remote.rows.size).toBe(0);
  });

  it("une session qui expire arrête la synchro sans toucher aux séances de l'appareil", async () => {
    const { store, auth, repository } = await setup({ user: ALICE, seed: [] });
    await waitFor(store, "signed-in");
    await repository.save(workout(W1));
    auth?.emit(null);
    await waitFor(store, "signed-out");
    expect(await repository.list()).toHaveLength(1);
  });

  it("la suppression du compte l'efface côté serveur, oublie l'état de synchro, garde les séances locales", async () => {
    const { store, auth, db, repository } = await setup({ user: ALICE, seed: [workout(W1)] });
    await waitFor(store, "consent");
    await store.chooseConsent("send");
    await waitFor(store, "signed-in");

    await store.deleteAccount();
    expect(auth?.calls).toContain("deleteAccount");
    expect(status(store)).toBe("signed-out");
    expect(await repository.list()).toHaveLength(1);
    expect(await db.syncState.count()).toBe(0);
    expect((await checkConsent(db, ALICE.id)).status).toBe("needed");
  });

  it("une suppression qui échoue remonte l'erreur, garde le compte et relance la synchro", async () => {
    const { store, auth, repository, remote } = await setup({ user: ALICE });
    await waitFor(store, "signed-in");
    auth!.failWith = "offline";
    await expect(store.deleteAccount()).rejects.toBeInstanceOf(AuthError);
    expect(status(store)).toBe("signed-in");

    await repository.save(workout(W1));
    await until(() => remote.rows.has(W1));
  });

  it("une déconnexion qui échoue laisse la session et la synchro en place", async () => {
    const { store, auth, repository, remote } = await setup({ user: ALICE });
    await waitFor(store, "signed-in");
    auth!.failWith = "unknown";
    await expect(store.signOut()).rejects.toBeInstanceOf(AuthError);
    expect(status(store)).toBe("signed-in");

    await repository.save(workout(W2));
    await until(() => remote.rows.has(W2));
  });
});

describe("actions", () => {
  it("envoie le lien de connexion à l'adresse saisie, sans les espaces autour", async () => {
    const { store, auth } = await setup();
    await waitFor(store, "signed-out");
    await store.signInWithEmail("  alice@exemple.fr ");
    expect(auth?.calls).toContain("signInWithEmail:alice@exemple.fr");
  });

  it("remonte l'erreur du service (adresse refusée, trop de demandes, hors ligne)", async () => {
    const { store, auth } = await setup();
    await waitFor(store, "signed-out");
    auth!.failWith = "rate-limited";
    await expect(store.signInWithEmail("a@b.fr")).rejects.toMatchObject({ code: "rate-limited" });
  });

  it("« synchroniser maintenant » lance une passe sans attendre", async () => {
    const { store, repository, remote } = await setup({ user: ALICE });
    await waitFor(store, "signed-in");
    await until(
      () =>
        store.getState().status === "signed-in" &&
        (store.getState() as { sync: { lastSyncedAt: Date | null } }).sync.lastSyncedAt !== null,
    );
    // Écrit en contournant les notifications : seule la demande explicite le fera partir.
    const db = databases[0]!;
    await db.workouts.put(workout(W1));
    store.syncNow();
    await until(() => remote.rows.has(W1));
    expect(await repository.list()).toHaveLength(1);
  });
});

describe("mot de passe", () => {
  it("se connecte par mot de passe en retirant les blancs autour de l'adresse", async () => {
    const { store, auth } = await setup();
    await store.signInWithPassword("  alice@exemple.fr ", "une phrase longue");
    expect(auth?.calls).toContain("signInWithPassword:alice@exemple.fr");
    // La session qui en résulte met la synchro en marche : on attend qu'elle ait fini avant de fermer la base.
    await until(() => {
      const state = store.getState();
      return state.status === "signed-in" && state.sync.status === "idle";
    });
  });

  it("garde le compte à jour après avoir défini le mot de passe, même quand la synchro publie", async () => {
    const { store, auth } = await setup({ user: ALICE });
    await waitFor(store, "signed-in");
    await store.setPassword("une phrase longue");
    expect(auth?.calls).toContain("setPassword:une phrase longue");
    const hasPassword = () => {
      const state = store.getState();
      return state.status === "signed-in" && state.user.hasPassword === true;
    };
    expect(hasPassword()).toBe(true);
    store.syncNow();
    await idle();
    // La passe est finie avant la fin du test : la base ne se ferme pas sous elle.
    await until(() => {
      const state = store.getState();
      return state.status === "signed-in" && state.sync.status === "idle";
    });
    expect(hasPassword()).toBe(true);
  });
});

describe("mot de passe oublié", () => {
  it("demande le lien en retirant les blancs autour de l'adresse", async () => {
    const { store, auth } = await setup();
    await store.requestPasswordReset("  alice@exemple.fr ");
    expect(auth?.calls).toContain("requestPasswordReset:alice@exemple.fr");
  });

  it("arrivé par un lien de réinitialisation : connecté, avec le nouveau mot de passe à choisir", async () => {
    const auth = new FakeAuthService(ALICE);
    auth.linkResult = "recovery";
    const { store } = await setup({ auth });
    await waitFor(store, "signed-in");
    const state = store.getState();
    expect(state.status === "signed-in" && state.recovery).toBe(true);
    await store.setPassword("une phrase longue");
    const done = store.getState();
    expect(done.status === "signed-in" && done.recovery).toBeUndefined();
    expect(done.status === "signed-in" && done.user.hasPassword).toBe(true);
    await until(() => {
      const next = store.getState();
      return next.status === "signed-in" && next.sync.status === "idle";
    });
    const after = store.getState();
    expect(after.status === "signed-in" && after.recovery).toBeUndefined();
  });

  it("garde la réinitialisation à faire même quand l'accord est attendu", async () => {
    const auth = new FakeAuthService(ALICE);
    auth.linkResult = "recovery";
    const { store } = await setup({ auth, seed: [workout(W1)] });
    await waitFor(store, "consent");
    const state = store.getState();
    expect(state.status === "consent" && state.recovery).toBe(true);
  });

  it("dit une fois qu'un lien a expiré, sans session", async () => {
    const auth = new FakeAuthService(null);
    auth.linkResult = "link-expired";
    const { store } = await setup({ auth });
    await waitFor(store, "signed-out");
    expect(store.getState()).toEqual({ status: "signed-out", notice: "link-expired" });
    auth.emit(null);
    await idle(30);
    expect(store.getState()).toEqual({ status: "signed-out" });
  });
});
