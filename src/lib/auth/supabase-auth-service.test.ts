import { afterEach, describe, expect, it, vi } from "vitest";
import type { AppSupabaseClient } from "@/lib/supabase/client";
import { AuthError } from "./auth-service";
import { readLinkResult, SupabaseAuthService } from "./supabase-auth-service";

const REDIRECT = "https://workout.brunoschvartz.dev/reglages";
const session = { user: { id: "u1", email: "bruno@exemple.fr", hasPassword: false } };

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
    expect(await service.getSession()).toEqual({
      user: { id: "u1", email: "bruno@exemple.fr", hasPassword: false },
    });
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
    expect(listener).toHaveBeenCalledWith({
      user: { id: "u1", email: "bruno@exemple.fr", hasPassword: false },
    });
    stop();
    const subscription = auth.onAuthStateChange.mock.results[0]?.value.data.subscription;
    expect(subscription.unsubscribe).toHaveBeenCalledTimes(1);
  });
});

describe("SupabaseAuthService : connexion", () => {
  it("envoie un lien par e-mail qui ramène sur la page des réglages, et crée le compte au premier usage", async () => {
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

describe("SupabaseAuthService : connexion avec Google", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("redirige vers Google, qui ramène sur la page des réglages, en laissant choisir le compte", async () => {
    const signInWithOAuth = vi.fn().mockResolvedValue({ data: {}, error: null });
    const { service } = fakeClient({ signInWithOAuth });
    await service.signInWithGoogle();
    expect(signInWithOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: { redirectTo: REDIRECT, queryParams: { prompt: "select_account" } },
    });
  });

  it("le dit sans partir quand l'appareil est hors ligne, plutôt que d'afficher une page d'erreur", async () => {
    vi.stubGlobal("navigator", { onLine: false });
    const signInWithOAuth = vi.fn();
    const { service } = fakeClient({ signInWithOAuth });
    await expect(service.signInWithGoogle()).rejects.toMatchObject({ code: "offline" });
    expect(signInWithOAuth).not.toHaveBeenCalled();
  });

  it("traduit l'erreur du fournisseur", async () => {
    const { service } = fakeClient({
      signInWithOAuth: vi
        .fn()
        .mockResolvedValue({ data: {}, error: { message: "Failed to fetch" } }),
    });
    await expect(service.signInWithGoogle()).rejects.toMatchObject({ code: "offline" });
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

describe("SupabaseAuthService : mot de passe", () => {
  it("se connecte avec l'adresse et le mot de passe", async () => {
    const signInWithPassword = vi.fn().mockResolvedValue({ data: {}, error: null });
    const { service } = fakeClient({ signInWithPassword });
    await service.signInWithPassword("bruno@exemple.fr", "une phrase longue");
    expect(signInWithPassword).toHaveBeenCalledWith({
      email: "bruno@exemple.fr",
      password: "une phrase longue",
    });
  });

  it("définit le mot de passe et note qu'il existe, pour ne plus le proposer", async () => {
    const updateUser = vi.fn().mockResolvedValue({ data: {}, error: null });
    const { service } = fakeClient({ updateUser });
    await service.setPassword("une phrase longue");
    expect(updateUser).toHaveBeenCalledWith({
      password: "une phrase longue",
      data: { has_password: true },
    });
  });

  it("lit l'indicateur « mot de passe défini » dans la session", async () => {
    const withPassword = {
      user: { id: "u1", email: "b@e.fr", user_metadata: { has_password: true } },
    };
    const { service } = fakeClient({
      getSession: vi.fn().mockResolvedValue({ data: { session: withPassword }, error: null }),
    });
    expect((await service.getSession())?.user.hasPassword).toBe(true);
  });

  it.each([
    [{ message: "x", code: "invalid_credentials", status: 400 }, "invalid-credentials"],
    [{ message: "x", code: "weak_password", status: 422 }, "weak-password"],
    [{ message: "x", code: "same_password", status: 422 }, "same-password"],
  ])("traduit l'erreur %j en %s", async (error, code) => {
    const { service } = fakeClient({
      signInWithPassword: vi.fn().mockResolvedValue({ data: {}, error }),
      updateUser: vi.fn().mockResolvedValue({ data: {}, error }),
    });
    for (const attempt of [
      () => service.signInWithPassword("a@b.fr", "x"),
      () => service.setPassword("x"),
    ]) {
      const thrown = await attempt().catch((e: unknown) => e);
      expect((thrown as AuthError).code).toBe(code);
    }
  });
});

describe("SupabaseAuthService : mot de passe oublié", () => {
  it("demande un lien qui ramène sur la page des réglages", async () => {
    const resetPasswordForEmail = vi.fn().mockResolvedValue({ data: {}, error: null });
    const { service } = fakeClient({ resetPasswordForEmail });
    await service.requestPasswordReset("bruno@exemple.fr");
    expect(resetPasswordForEmail).toHaveBeenCalledWith("bruno@exemple.fr", {
      redirectTo: REDIRECT,
    });
  });

  it("traduit un refus du fournisseur", async () => {
    const { service } = fakeClient({
      resetPasswordForEmail: vi
        .fn()
        .mockResolvedValue({ data: {}, error: { message: "x", status: 429 } }),
    });
    const thrown = await service.requestPasswordReset("a@b.fr").catch((e: unknown) => e);
    expect((thrown as AuthError).code).toBe("rate-limited");
  });
});

describe("readLinkResult", () => {
  const at = (hash: string, search = "") => readLinkResult({ hash, search });

  it("reconnaît un lien de réinitialisation valide", () => {
    expect(at("#access_token=abc&type=recovery&expires_in=3600")).toBe("recovery");
  });

  it.each([
    "#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid",
    "#error_code=otp_expired",
  ])("reconnaît un lien expiré ou déjà utilisé : %s", (hash) => {
    expect(at(hash)).toBe("link-expired");
  });

  it.each([
    "#error=access_denied&error_description=User+denied+access",
    "#error=server_error&error_code=unexpected_failure&error_description=Unable+to+exchange",
    "#error_code=bad_oauth_callback",
  ])("distingue un échec de la connexion Google d'un lien expiré : %s", (hash) => {
    expect(at(hash)).toBe("sign-in-failed");
  });

  it("lit aussi l'erreur renvoyée dans la requête (?error=…), pas seulement dans le fragment", () => {
    expect(at("", "?error=access_denied&error_description=refus")).toBe("sign-in-failed");
    expect(at("", "?error=access_denied&error_code=otp_expired")).toBe("link-expired");
  });

  it("ne confond pas avec une connexion par lien magique ou une page ordinaire", () => {
    expect(at("#access_token=abc&type=magiclink")).toBeNull();
    expect(at("")).toBeNull();
  });

  it("n'a pas de lien de réinitialisation sans jeton", () => {
    expect(at("#type=recovery")).toBeNull();
  });
});

describe("SupabaseAuthService : résultat du lien", () => {
  it("se lit une seule fois", () => {
    const { service } = fakeClient();
    expect(service.takeLinkResult()).toBeNull();
  });
});
