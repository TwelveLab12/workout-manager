import { describe, expect, it } from "vitest";
import { totalWeight } from "./weight-step";

describe("totalWeight", () => {
  it("multiplie le poids par élément par le nombre d'éléments chargés", () => {
    expect(totalWeight({ weight: 22.5, multiplier: 2 })).toBe(45);
    expect(totalWeight({ weight: 22.5, multiplier: 1 })).toBe(22.5);
    expect(totalWeight({ weight: 1.25, multiplier: 2 })).toBe(2.5);
  });
});
