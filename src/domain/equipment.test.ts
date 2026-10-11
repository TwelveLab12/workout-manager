import { describe, expect, it } from "vitest";
import {
  addEquipment,
  BUILT_IN_EQUIPMENT,
  cleanEquipment,
  DEFAULT_EQUIPMENT,
  equipmentChoices,
  equipmentOptionsFor,
  parseEquipment,
  toggleEquipment,
} from "./equipment";

describe("parseEquipment", () => {
  it("propose tout le matériel d'origine tant que rien n'est enregistré", () => {
    expect(parseEquipment(undefined)).toEqual([...DEFAULT_EQUIPMENT]);
    expect(parseEquipment(null)).toEqual([...DEFAULT_EQUIPMENT]);
  });

  it("respecte une liste vide : l'utilisateur n'a rien choisi du tout", () => {
    expect(parseEquipment([])).toEqual([]);
  });

  it("retombe sur la liste d'origine si la valeur est illisible", () => {
    expect(parseEquipment("barre")).toEqual([...DEFAULT_EQUIPMENT]);
    expect(parseEquipment([1, 2])).toEqual([...DEFAULT_EQUIPMENT]);
  });

  it("nettoie les noms : rognés, sans vide ni doublon (casse et accents ignorés)", () => {
    expect(parseEquipment([" Barre ", "barre", "", "Haltère", "haltere", "Landmine"])).toEqual([
      "Barre",
      "Haltère",
      "Landmine",
    ]);
    expect(cleanEquipment(["  "])).toEqual([]);
  });
});

describe("choix du matériel", () => {
  it("liste le matériel d'origine puis les ajouts de l'utilisateur", () => {
    expect(equipmentChoices(["Barre", "Landmine"])).toEqual([...BUILT_IN_EQUIPMENT, "Landmine"]);
  });

  it("décoche et recoche en gardant l'ordre d'origine", () => {
    const without = toggleEquipment([...DEFAULT_EQUIPMENT], "Haltère");
    expect(without).not.toContain("Haltère");
    expect(toggleEquipment(without, "Haltère")).toEqual([...DEFAULT_EQUIPMENT]);
  });

  it("retire un matériel ajouté en le décochant", () => {
    expect(toggleEquipment(["Barre", "Landmine"], "Landmine")).toEqual(["Barre"]);
  });

  it("ajoute un matériel, sans doublon ni nom vide", () => {
    expect(addEquipment(["Barre"], " Landmine ")).toEqual(["Barre", "Landmine"]);
    expect(addEquipment(["Barre"], "barre")).toEqual(["Barre"]);
    expect(addEquipment(["Barre"], "  ")).toEqual(["Barre"]);
  });
});

describe("equipmentOptionsFor", () => {
  it("garde le matériel déjà porté par l'exercice, même hors de la liste", () => {
    expect(equipmentOptionsFor(["Barre"], "Poulie")).toEqual(["Barre", "Poulie"]);
    expect(equipmentOptionsFor(["Barre"], "barre")).toEqual(["Barre"]);
    expect(equipmentOptionsFor(["Barre"])).toEqual(["Barre"]);
  });
});
