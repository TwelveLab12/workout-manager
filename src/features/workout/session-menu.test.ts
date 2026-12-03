import { describe, expect, it } from "vitest";
import { createExercise, createRest, createSet } from "@/domain/operations";
import { canReorder, sessionMenu } from "./session-menu";

const T = "2026-10-08T10:00:00.000Z";
const exercise = (id: string, sets: number) =>
  createExercise({
    id,
    now: T,
    exercise: { name: id },
    sets: Array.from({ length: sets }, (_, i) => createSet(`${id}${i}`)),
  });
const rest = createRest({ id: "r", now: T, durationSec: 90 });

describe("canReorder", () => {
  it("demande deux exercices, ou un exercice de deux séries", () => {
    expect(canReorder([])).toBe(false);
    expect(canReorder([exercise("a", 1)])).toBe(false);
    expect(canReorder([exercise("a", 1), rest])).toBe(false);
    expect(canReorder([exercise("a", 2)])).toBe(true);
    expect(canReorder([exercise("a", 1), rest, exercise("b", 0)])).toBe(true);
  });
});

describe("sessionMenu", () => {
  type MenuState = Parameters<typeof sessionMenu>[0];
  const FREE_SESSION: MenuState = {
    items: [exercise("a", 2)],
    isTemplate: false,
    ended: false,
    reordering: false,
    hasOrigin: false,
  };
  const menu = (change: Partial<MenuState> = {}) => sessionMenu({ ...FREE_SESSION, ...change });
  const labels = (change?: Partial<MenuState>) => menu(change).map((a) => a.label);

  it("séance libre : réorganiser, puis enregistrer comme routine", () => {
    expect(labels()).toEqual(["Réorganiser", "Enregistrer comme routine"]);
  });

  it("séance issue d'une routine : la mettre à jour ou en faire une variante", () => {
    expect(labels({ hasOrigin: true })).toEqual([
      "Réorganiser",
      "Mettre à jour la routine",
      "Enregistrer comme variante",
    ]);
  });

  it("ne réorganise ni une séance terminée, ni une séance déjà en cours de réorganisation", () => {
    expect(labels({ ended: true })).toEqual(["Enregistrer comme routine"]);
    expect(labels({ reordering: true })).toEqual(["Enregistrer comme routine"]);
  });

  it("une routine se réorganise, mais ne s'enregistre pas comme routine", () => {
    expect(labels({ isTemplate: true })).toEqual(["Réorganiser"]);
  });

  it("ne propose rien pour une séance vide", () => {
    expect(labels({ items: [] })).toEqual([]);
  });

  it("nomme la commande de chaque action", () => {
    const commands = (hasOrigin: boolean) => menu({ hasOrigin }).map((a) => a.command);
    expect(commands(false)).toEqual(["reorder", "save-template"]);
    expect(commands(true)).toEqual(["reorder", "update-template", "save-variant"]);
  });
});
