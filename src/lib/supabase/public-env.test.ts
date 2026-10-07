import { describe, expect, it } from "vitest";
import { publicSupabaseEnv } from "./public-env";

describe("publicSupabaseEnv", () => {
  it("expose sous les noms lus par le code les variables sans préfixe", () => {
    expect(
      publicSupabaseEnv({
        SUPABASE_URL: "https://exemple.supabase.co",
        SUPABASE_ANON_KEY: "sb_publishable_x",
      }),
    ).toEqual({
      NEXT_PUBLIC_SUPABASE_URL: "https://exemple.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "sb_publishable_x",
    });
  });

  it("préfère les variables déjà préfixées quand les deux existent", () => {
    expect(
      publicSupabaseEnv({
        NEXT_PUBLIC_SUPABASE_URL: "https://prefixe.supabase.co",
        SUPABASE_URL: "https://sans-prefixe.supabase.co",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "cle-prefixee",
        SUPABASE_ANON_KEY: "cle-sans-prefixe",
      }),
    ).toEqual({
      NEXT_PUBLIC_SUPABASE_URL: "https://prefixe.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "cle-prefixee",
    });
  });

  it("n'expose rien quand rien n'est configuré, ni les valeurs vides", () => {
    expect(publicSupabaseEnv({})).toEqual({});
    expect(publicSupabaseEnv({ SUPABASE_URL: "", SUPABASE_ANON_KEY: "" })).toEqual({});
  });

  it("n'expose que l'une des deux quand l'autre manque (le client reste alors inerte)", () => {
    expect(publicSupabaseEnv({ SUPABASE_URL: "https://exemple.supabase.co" })).toEqual({
      NEXT_PUBLIC_SUPABASE_URL: "https://exemple.supabase.co",
    });
  });

  it("n'expose jamais autre chose que ces deux valeurs, en particulier aucun secret", () => {
    const exposed = publicSupabaseEnv({
      SUPABASE_URL: "https://exemple.supabase.co",
      SUPABASE_ANON_KEY: "sb_publishable_x",
      SUPABASE_SERVICE_ROLE_KEY: "secret-service-role",
      SUPABASE_SECRET_KEY: "sb_secret_x",
      SUPABASE_DB_PASSWORD: "motdepasse",
      DATABASE_URL: "postgres://x",
    });
    expect(Object.keys(exposed).sort()).toEqual([
      "NEXT_PUBLIC_SUPABASE_ANON_KEY",
      "NEXT_PUBLIC_SUPABASE_URL",
    ]);
    expect(JSON.stringify(exposed)).not.toMatch(/secret|motdepasse|postgres/);
  });
});
