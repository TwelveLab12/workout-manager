import { describe, expect, it } from "vitest";
import { DEFAULT_PREFERENCES, parsePreferences } from "./preferences";

describe("parsePreferences", () => {
  it("donne les défauts quand rien n'est enregistré", () => {
    expect(parsePreferences(undefined)).toEqual(DEFAULT_PREFERENCES);
    expect(parsePreferences(null)).toEqual(DEFAULT_PREFERENCES);
    expect(parsePreferences("n'importe quoi")).toEqual(DEFAULT_PREFERENCES);
  });

  it("garde les réglages valides", () => {
    const saved = { soundEnabled: false, ringtone: "classic", keepScreenAwake: true };
    expect(parsePreferences(saved)).toEqual(saved);
  });

  it("remplace champ par champ ce qui est absent ou invalide, sans perdre le reste", () => {
    expect(
      parsePreferences({ soundEnabled: false, ringtone: "disparue", keepScreenAwake: 3 }),
    ).toEqual({
      ...DEFAULT_PREFERENCES,
      soundEnabled: false,
    });
  });
});
