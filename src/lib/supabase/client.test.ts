import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Le client garde son instance au niveau du module : chaque test repart d'un module neuf.
beforeEach(() => vi.resetModules());
afterEach(() => vi.unstubAllEnvs());

describe("getSupabaseClient", () => {
  it("rend null quand le projet n'est pas configuré : l'application reste locale, sans erreur", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "");
    const { getSupabaseClient } = await import("./client");
    expect(getSupabaseClient()).toBeNull();
  });

  it("rend null quand une seule des deux valeurs est donnée", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://exemple.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "");
    const { getSupabaseClient } = await import("./client");
    expect(getSupabaseClient()).toBeNull();
  });

  it("crée un client, une seule fois, quand l'URL et la clé publique sont données", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://exemple.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_exemple");
    const { getSupabaseClient } = await import("./client");
    const client = getSupabaseClient();
    expect(client).not.toBeNull();
    expect(getSupabaseClient()).toBe(client);
  });
});
