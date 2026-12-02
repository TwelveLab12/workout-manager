import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useSessionFocus } from "./use-session-focus";

beforeEach(() => {
  document.body.innerHTML = ["app-menu", "a", "b", "add-exercise"]
    .map((key) => `<button data-focus="${key}"></button>`)
    .join("");
});
afterEach(() => {
  document.body.innerHTML = "";
});

const at = (key: string) => document.querySelector<HTMLElement>(`[data-focus="${key}"]`)!;
const setup = (sheetOpen = false) =>
  renderHook((props: { sheetOpen: boolean }) => useSessionFocus(props), {
    initialProps: { sheetOpen },
  });
const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

describe("sans feuille ouverte", () => {
  it("pose le focus à l'image suivante, sinon sur « + Exercice »", async () => {
    const { result } = setup();
    result.current.moveFocusTo(["absent", "b"]);
    expect(document.body).toHaveFocus();
    await frame();
    expect(at("b")).toHaveFocus();

    result.current.moveFocusTo(["absent"]);
    await frame();
    expect(at("add-exercise")).toHaveFocus();
  });

  it("annuler une suppression ramène à ce qui avait été supprimé", async () => {
    const { result } = setup();
    result.current.moveFocusAfterRemoval({ next: ["a"], undo: ["absent", "b"] });
    await frame();
    expect(at("a")).toHaveFocus();
    result.current.moveFocusAfterUndo();
    await frame();
    expect(at("b")).toHaveFocus();
  });

  it("une fois le focus posé, la feuille suivante rend le focus au bouton qui l'ouvre", async () => {
    const { result } = setup();
    result.current.moveFocusTo(["b"]);
    await frame();
    at("a").focus();
    result.current.rememberOpener();
    expect(result.current.getReturnFocus()).toBe(at("a"));
  });
});

describe("avec une feuille ouverte", () => {
  it("laisse le focus dans la feuille, puis le donne à sa fermeture, une seule fois", async () => {
    const { result, rerender } = setup();
    at("a").focus();
    result.current.rememberOpener();
    rerender({ sheetOpen: true });

    result.current.moveFocusTo(["b"]);
    await frame();
    expect(at("a")).toHaveFocus();
    expect(result.current.getReturnFocus()).toBe(at("b"));
    expect(result.current.getReturnFocus()).toBe(at("a"));
  });

  it("retient le premier bouton quand une feuille en ouvre une autre", () => {
    const { result, rerender } = setup();
    at("a").focus();
    result.current.rememberOpener();
    rerender({ sheetOpen: true });
    at("b").focus();
    result.current.rememberOpener();
    expect(result.current.getReturnFocus()).toBe(at("a"));
  });
});

it("une feuille ouverte depuis le menu rend le focus au bouton du menu", () => {
  const { result } = setup();
  at("a").focus();
  result.current.rememberMenu();
  expect(result.current.getReturnFocus()).toBe(at("app-menu"));
});
