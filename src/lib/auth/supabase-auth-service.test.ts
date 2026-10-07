import { describe, expect, it, vi } from "vitest";
import type { AppSupabaseClient } from "@/lib/supabase/client";
import { AuthError } from "./auth-service";
import { SupabaseAuthService } from "./supabase-auth-service";

const REDIRECT = "https://workout.brunoschvartz.dev/compte";
const session = { user: { id: "u1", email: "bruno@exemple.fr" } };

/** Un faux client Supabase : seuls les appels d'authentification qu'utilise le service. */
function fakeClient(overrides: Record<string, unknown> = {}) {
  const auth = {
    getSession: vi.fn().mockResolvedValue({ data: { session }, error: null }),
    onAuthStateChange: vi.fn((cb: (e: string, s: unknown) => void) => {
      cb("SIGNED_IN", session);
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    }),
    signInWithOtp: vi.fn().mockResolvedValue({ data: {}, error: null }),
    signOut: vi.fn().mockResolvedValue({ error: null }),
    ...overrides,
  };
  const rpc = vi.fn().mockResolvedValue({ data: null, error: null });
  const client = { auth, rpc } as unknown as AppSupabaseClient;
  return { client, auth, rpc, service: new SupabaseAuthService(client, () => REDIRECT) };
}

describe("SupabaseAuthService : session", () => {
  it("lit la session du stockage de l'appareil et n'en garde que l'identité", async () => {
    const { service } = fakeClient();
    expect(await service.getSession()).toEqual({ user: { id: "u1", email: "bruno@exemple.fr" } });
  });

  it("rend null sans session", async () => {
    const { service } = fakeClient({
      getSession: vi.fn().mockResolvedValue({ data: { session: null }, error: null }),
    });
    expect(await service.getSession()).toBeNull();
  });

  it("prévient des changements de session, et on peut se désabonner", () => {
    const { service, auth } = fakeClient();
    const listener = vi.fn();
    const stop = service.onChange(listener);
    expect(listener).toHaveBeenCalledWith({ user: { id: "u1", email: "bruno@exemple.fr" } });
    stop();
    const subscription = auth.onAuthStateChange.mock.results[0]?.value.data.subscription;
    expect(subscription.unsubscribe).toHaveBeenCalledTimes(1);
  });
});

describe("SupabaseAuthService : connexion", () => {
  it("envoie un lien par e-mail qui ramène sur la page du compte, et crée le compte au premier usage", async () => {
    const { service, auth } = fakeClient();
    await service.signInWithEmail("bruno@exemple.fr");
    expect(auth.signInWithOtp).toHaveBeenCalledWith({
      email: "bruno@exemple.fr",
      options: { emailRedirectTo: REDIRECT, shouldCreateUser: true },
    });
  });

  const failure = (error: Record<string, unknown>) =>
    fakeClient({
      signInWithOtp: vi.fn().mockResolvedValue({ data: {}, error }),
    }).service.signInWithEmail("x@y.fr");

  it.each([
    [{ message: "x", status: 429 }, "rate-limited"],
    [{ message: "x", code: "over_email_send_rate_limit" }, "rate-limited"],
    [{ message: "email rate limit exceeded", code: "over_email_send_rate_limit" }, "rate-limited"],
    [{ message: "x", code: "over_request_rate_limit", status: 429 }, "rate-limited"],
    [{ message: "x", code: "email_address_invalid" }, "invalid-email"],
    [{ message: "Email address is invalid" }, "invalid-email"],
    [{ message: "x", name: "AuthRetryableFetchError" }, "offline"],
    [{ message: "TypeError: Failed to fetch" }, "offline"],
    [{ message: "quelque chose" }, "unknown"],
  ])("traduit l'erreur %j en %s", async (error, code) => {
    const thrown = await failure(error).catch((e: unknown) => e);
    expect(thrown).toBeInstanceOf(AuthError);
    expect((thrown as AuthError).code).toBe(code);
  });
});

describe("SupabaseAuthService : délai par adresse", () => {
  it("lit la durée à attendre dans le message du fournisseur", async () => {
    const thrown = await fakeClient({
      signInWithOtp: vi.fn().mockResolvedValue({
        data: {},
        error: {
          message: "For security purposes, you can only request this after 56 seconds.",
          code: "over_email_send_rate_limit",
          status: 429,
        },
      }),
    })
      .service.signInWithEmail("x@y.fr")
      .catch((e: unknown) => e);
    expect((thrown as AuthError).code).toBe("cooldown");
    expect((thrown as AuthError).retryAfterSeconds).toBe(56);
  });
});

describe("SupabaseAuthService : déconnexion et suppression", () => {
  it("ferme seulement la session de cet appareil", async () => {
    const { service, auth } = fakeClient();
    await service.signOut();
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
  });

  it("supprime le compte par la fonction du serveur, puis ferme la session locale", async () => {
    const { service, auth, rpc } = fakeClient();
    await service.deleteAccount();
    expect(rpc).toHaveBeenCalledWith("delete_my_account");
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
  });

  it("ne ferme pas la session quand la suppression échoue", async () => {
    const { service, auth, rpc } = fakeClient();
    rpc.mockResolvedValue({ data: null, error: { message: "x", status: 429 } });
    await expect(service.deleteAccount()).rejects.toBeInstanceOf(AuthError);
    expect(auth.signOut).not.toHaveBeenCalled();
  });

  it("réussit même si fermer la session locale échoue ensuite (le compte n'existe plus)", async () => {
    const { service } = fakeClient({
      signOut: vi.fn().mockRejectedValue(new Error("session inconnue")),
    });
    await expect(service.deleteAccount()).resolves.toBeUndefined();
  });
});
