import { afterEach, describe, expect, it } from "vitest";
import { findFocusTarget } from "./focus";

afterEach(() => {
  document.body.innerHTML = "";
});

const focusKey = (element: HTMLElement | null) => element?.dataset["focus"];

describe("findFocusTarget", () => {
  it("prend le premier repère présent dans la page", () => {
    document.body.innerHTML = `<button data-focus="b"></button><button data-focus="c"></button>`;
    expect(focusKey(findFocusTarget(["a", "b", "c"]))).toBe("b");
    expect(focusKey(findFocusTarget(["c", "b"]))).toBe("c");
  });

  it("saute un bouton désactivé : il ne peut pas recevoir le focus", () => {
    document.body.innerHTML = `<button data-focus="a" disabled></button><section data-focus="b" tabindex="-1"></section>`;
    expect(focusKey(findFocusTarget(["a", "b"]))).toBe("b");
  });

  it("ne trouve rien quand aucun repère n'est utilisable", () => {
    document.body.innerHTML = `<button data-focus="a" disabled></button>`;
    expect(findFocusTarget(["a", "absent"])).toBeNull();
    expect(findFocusTarget([])).toBeNull();
  });
});
