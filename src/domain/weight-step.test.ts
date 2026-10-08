import { describe, expect, it } from "vitest";
import { stepWeight, totalWeight, weightStepOf } from "./weight-step";

describe("weightStepOf", () => {
  it("garde les pas historiques sans réglage", () => {
    expect(weightStepOf({ name: "Squat" }, "kg")).toBe(2.5);
    expect(weightStepOf({ name: "Squat" }, "lb")).toBe(5);
  });

  it("utilise le pas de l'exercice", () => {
    expect(weightStepOf({ name: "Curl", weightStep: 0.5 }, "kg")).toBe(0.5);
  });

  it("ignore un pas invalide", () => {
    expect(weightStepOf({ name: "Curl", weightStep: 0 }, "kg")).toBe(2.5);
  });
});

describe("stepWeight", () => {
  it("ajoute une micro-charge sans erreur d'arrondi", () => {
    expect(stepWeight(60, 1, 1.25)).toBe(61.25);
    expect(stepWeight(0.1, 1, 0.2)).toBe(0.3);
    expect(stepWeight(61.25, -1, 0.25)).toBe(61);
  });

  it("ne descend pas sous zéro", () => {
    expect(stepWeight(1, -1, 2.5)).toBe(0);
  });
});

describe("totalWeight", () => {
  it("multiplie le poids par élément par le nombre d'éléments chargés", () => {
    expect(totalWeight({ weight: 22.5, multiplier: 2 })).toBe(45);
    expect(totalWeight({ weight: 22.5, multiplier: 1 })).toBe(22.5);
    expect(totalWeight({ weight: 1.25, multiplier: 2 })).toBe(2.5);
  });
});
