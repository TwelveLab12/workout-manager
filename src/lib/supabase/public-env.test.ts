import { describe, expect, it } from "vitest";
import { assertPublicSupabaseEnv, publicSupabaseEnv } from "./public-env";

describe("assertPublicSupabaseEnv", () => {
  it("accepte une configuration complète, hébergée ou locale", () => {
    for (const url of ["https://exemple.supabase.co", "http://127.0.0.1:24321"]) {
      expect(() =>
        assertPublicSupabaseEnv({
          NEXT_PUBLIC_SUPABASE_URL: url,
          NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x",
        }),
      ).not.toThrow();
    }
  });

  it("accepte l'absence de configuration : l'application marche sans compte", () => {
    expect(() => assertPublicSupabaseEnv({})).not.toThrow();
  });

  it("refuse une URL sans clé, en nommant ce qui manque", () => {
    expect(() =>
      assertPublicSupabaseEnv({ NEXT_PUBLIC_SUPABASE_URL: "https://exemple.supabase.co" }),
    ).toThrow(/manque la clé publique/);
  });

  it("refuse une clé sans URL, en nommant ce qui manque", () => {
    expect(() => assertPublicSupabaseEnv({ NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "x" })).toThrow(
      /manque l'URL/,
    );
  });

  it("refuse une URL invalide ou d'un autre protocole", () => {
    for (const url of ["exemple.supabase.co", "postgres://x", "ftp://exemple"]) {
      expect(() =>
        assertPublicSupabaseEnv({
          NEXT_PUBLIC_SUPABASE_URL: url,
          NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "x",
        }),
      ).toThrow(/URL Supabase invalide/);
    }
  });
});

describe("publicSupabaseEnv", () => {
  it("expose sous les noms lus par le code les variables sans préfixe", () => {
    expect(
      publicSupabaseEnv({
        SUPABASE_URL: "https://exemple.supabase.co",
        SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x",
      }),
    ).toEqual({
      NEXT_PUBLIC_SUPABASE_URL: "https://exemple.supabase.co",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x",
    });
  });

  it("préfère les variables déjà préfixées quand les deux existent", () => {
    expect(
      publicSupabaseEnv({
        NEXT_PUBLIC_SUPABASE_URL: "https://prefixe.supabase.co",
        SUPABASE_URL: "https://sans-prefixe.supabase.co",
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "cle-prefixee",
        SUPABASE_PUBLISHABLE_KEY: "cle-sans-prefixe",
      }),
    ).toEqual({
      NEXT_PUBLIC_SUPABASE_URL: "https://prefixe.supabase.co",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "cle-prefixee",
    });
  });

  it("n'expose rien quand rien n'est configuré, ni les valeurs vides", () => {
    expect(publicSupabaseEnv({})).toEqual({});
    expect(publicSupabaseEnv({ SUPABASE_URL: "", SUPABASE_PUBLISHABLE_KEY: "" })).toEqual({});
  });

  it("n'expose que l'une des deux quand l'autre manque (le client reste alors inerte)", () => {
    expect(publicSupabaseEnv({ SUPABASE_URL: "https://exemple.supabase.co" })).toEqual({
      NEXT_PUBLIC_SUPABASE_URL: "https://exemple.supabase.co",
    });
  });

  it("n'expose jamais autre chose que ces deux valeurs, en particulier aucun secret", () => {
    const exposed = publicSupabaseEnv({
      SUPABASE_URL: "https://exemple.supabase.co",
      SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x",
      SUPABASE_SERVICE_ROLE_KEY: "secret-service-role",
      SUPABASE_SECRET_KEY: "sb_secret_x",
      SUPABASE_DB_PASSWORD: "motdepasse",
      DATABASE_URL: "postgres://x",
    });
    expect(Object.keys(exposed).sort()).toEqual([
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
      "NEXT_PUBLIC_SUPABASE_URL",
    ]);
    expect(JSON.stringify(exposed)).not.toMatch(/secret|motdepasse|postgres/);
  });
});
