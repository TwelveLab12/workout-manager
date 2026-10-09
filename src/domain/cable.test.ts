import { describe, expect, it } from "vitest";
import { cablePositionsOf, formatCablePositions, stepCablePosition } from "./cable";

describe("stepCablePosition", () => {
  it("part du cran 1 et ne descend pas dessous", () => {
    expect(stepCablePosition(undefined, 1)).toBe(1);
    expect(stepCablePosition(undefined, -1)).toBeUndefined();
    expect(stepCablePosition(1, -1)).toBe(1);
  });

  it("monte sans plafond tant que la machine n'en a pas", () => {
    expect(stepCablePosition(21, 1)).toBe(22);
  });

  it("s'arrête au dernier cran de la machine", () => {
    expect(stepCablePosition(20, 1, 21)).toBe(21);
    expect(stepCablePosition(21, 1, 21)).toBe(21);
  });
});

describe("formatCablePositions", () => {
  it("liste une ou deux poulies", () => {
    expect(formatCablePositions([7])).toBe("7");
    expect(formatCablePositions([7, 9])).toBe("7 et 9");
    expect(formatCablePositions(undefined)).toBe("");
  });
});

describe("cablePositionsOf", () => {
  it("préfère le réglage de la série à celui de l'exercice", () => {
    expect(cablePositionsOf({ cablePositions: [7] }, { cablePositions: [9, 9] })).toEqual([9, 9]);
    expect(cablePositionsOf({ cablePositions: [7] }, {})).toEqual([7]);
    expect(cablePositionsOf({}, {})).toBeUndefined();
  });
});
