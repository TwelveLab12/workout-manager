import { describe, expect, it } from "vitest";
import { describeSync } from "./sync-label";

const state = (over: Partial<Parameters<typeof describeSync>[0]>) => ({
  status: "idle" as const,
  lastSyncedAt: null,
  error: null,
  ...over,
});

describe("describeSync", () => {
  it("dit l'heure de la dernière synchro quand tout est à jour", () => {
    const label = describeSync(state({ lastSyncedAt: new Date(2026, 9, 7, 14, 32) }));
    expect(label).toMatchObject({ short: "Synchronisé", tone: "ok" });
    expect(label.long).toMatch(/à jour, dernière synchronisation à 14:32\./i);
  });

  it("dit qu'on attend la première synchro tant qu'il n'y en a pas eu", () => {
    expect(describeSync(state({}))).toMatchObject({ short: "En attente", tone: "busy" });
  });

  it("dit que la synchro est en cours", () => {
    expect(describeSync(state({ status: "syncing" }))).toMatchObject({
      short: "Synchronisation…",
      tone: "busy",
    });
  });

  it("rassure hors ligne : les séances partiront au retour du réseau", () => {
    const label = describeSync(state({ status: "offline" }));
    expect(label).toMatchObject({ short: "Hors ligne", tone: "warn" });
    expect(label.long).toContain("retour du réseau");
  });

  it("annonce l'échec et la nouvelle tentative", () => {
    const label = describeSync(state({ status: "error", error: new Error("x") }));
    expect(label).toMatchObject({ short: "Synchro en échec", tone: "error" });
    expect(label.long).toContain("Nouvelle tentative automatique");
  });

  it("n'utilise jamais la couleur seule : chaque état a un texte et un pictogramme distincts", () => {
    const states = ["idle", "syncing", "offline", "error"] as const;
    const labels = states.map((status) =>
      describeSync(state({ status, lastSyncedAt: new Date() })),
    );
    expect(new Set(labels.map((l) => l.short)).size).toBe(4);
    expect(new Set(labels.map((l) => l.glyph)).size).toBeGreaterThanOrEqual(3);
  });
});
