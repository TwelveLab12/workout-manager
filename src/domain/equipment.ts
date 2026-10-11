import { z } from "zod";

/** Le matériel proposé d'origine : l'utilisateur garde celui qu'il utilise et peut en ajouter (ADR 0033). */
export const BUILT_IN_EQUIPMENT = [
  "Barre",
  "Haltère",
  "Poulie",
  "Machine",
  "Poids du corps",
  "Kettlebell",
  "Élastique",
] as const;

/** Sans choix enregistré, tout le matériel d'origine est proposé (comme avant ce réglage). */
export const DEFAULT_EQUIPMENT: readonly string[] = BUILT_IN_EQUIPMENT;

const sameName = (a: string, b: string) => a.localeCompare(b, "fr", { sensitivity: "base" }) === 0;

/** Nettoie une liste de matériel : noms rognés, sans vide ni doublon (casse et accents ignorés). */
export function cleanEquipment(names: readonly string[]): string[] {
  const clean: string[] = [];
  for (const raw of names) {
    const name = raw.trim();
    if (name && !clean.some((other) => sameName(other, name))) clean.push(name);
  }
  return clean;
}

const stored = z.array(z.string()).catch([...DEFAULT_EQUIPMENT]);

/** Matériel enregistré, lu de façon défensive : une valeur absente ou illisible donne la liste d'origine. */
export function parseEquipment(value: unknown): string[] {
  if (value === undefined || value === null) return [...DEFAULT_EQUIPMENT];
  return cleanEquipment(stored.parse(value));
}

/** Le matériel qu'on peut cocher : celui d'origine, puis les ajouts de l'utilisateur. */
export function equipmentChoices(selected: readonly string[]): string[] {
  const custom = selected.filter((name) => !BUILT_IN_EQUIPMENT.some((own) => sameName(own, name)));
  return [...BUILT_IN_EQUIPMENT, ...custom];
}

export const isSelected = (selected: readonly string[], name: string) =>
  selected.some((other) => sameName(other, name));

/** Coche ou décoche un matériel ; l'ordre d'origine du matériel d'origine est conservé. */
export function toggleEquipment(selected: readonly string[], name: string): string[] {
  if (isSelected(selected, name)) return selected.filter((other) => !sameName(other, name));
  return equipmentChoices([...selected, name]).filter(
    (choice) => choice === name || isSelected(selected, choice),
  );
}

/** Ajoute un matériel de l'utilisateur ; sans effet s'il existe déjà ou si le nom est vide. */
export function addEquipment(selected: readonly string[], name: string): string[] {
  const clean = name.trim();
  if (!clean || isSelected(selected, clean)) return [...selected];
  return [...selected, clean];
}

/**
 * Le matériel à proposer pour un exercice : celui de l'utilisateur, plus celui que l'exercice porte
 * déjà (hors liste), pour ne pas le perdre à la modification.
 */
export function equipmentOptionsFor(selected: readonly string[], current?: string): string[] {
  return current && !isSelected(selected, current) ? [...selected, current] : [...selected];
}
