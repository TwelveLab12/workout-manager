import { describe, expect, it } from "vitest";
import { PWA_ICON_SIZES } from "@/lib/pwa-icon";
import manifest from "./manifest";

const app = manifest();

describe("manifeste de l'application", () => {
  it("décrit une application installable en français, plein écran", () => {
    expect(app).toMatchObject({
      name: "Workout Manager",
      lang: "fr",
      start_url: "/",
      scope: "/",
      display: "standalone",
    });
    expect(app.short_name?.length).toBeLessThanOrEqual(12);
  });

  it("propose les tailles d'icône exigées pour l'installation, dont une icône masquable", () => {
    const icons = app.icons ?? [];
    expect(icons.map((icon) => icon.sizes)).toEqual(expect.arrayContaining(["192x192", "512x512"]));
    expect(icons.some((icon) => icon.purpose === "maskable")).toBe(true);
  });

  it("ne cite que des icônes que la route sait générer, à la bonne taille", () => {
    for (const icon of app.icons ?? []) {
      const name = icon.src.replace("/icons/", "");
      expect(PWA_ICON_SIZES, icon.src).toHaveProperty([name]);
      const size = PWA_ICON_SIZES[name];
      expect(icon.sizes).toBe(`${size}x${size}`);
    }
  });

  it("garde des couleurs valides pour l'écran de démarrage", () => {
    expect(app.background_color).toMatch(/^#[0-9a-f]{6}$/i);
    expect(app.theme_color).toMatch(/^#[0-9a-f]{6}$/i);
  });
});
