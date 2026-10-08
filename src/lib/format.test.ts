import { describe, expect, it } from "vitest";
import { formatClock, formatLongDate, formatNumber, toLocalDate } from "./format";

describe("toLocalDate", () => {
  it("prend le jour local, pas le jour UTC", () => {
    // 23 h 30 le 7 octobre en heure locale : en UTC (si le fuseau est en avance) ce peut être le 8.
    expect(toLocalDate(new Date(2026, 9, 7, 23, 30))).toBe("2026-10-07");
  });

  it("complète les mois et jours à deux chiffres", () => {
    expect(toLocalDate(new Date(2026, 0, 5, 8, 0))).toBe("2026-01-05");
  });
});

describe("formatLongDate", () => {
  it("écrit la date en français", () => {
    expect(formatLongDate("2026-10-07")).toMatch(/^mer\.? 7 oct\.? 2026$/);
  });

  it("ne décale pas d'un jour près d'une frontière de fuseau", () => {
    expect(formatLongDate("2026-01-01")).toContain("1 janv");
  });
});

describe("formatClock", () => {
  it("affiche minutes et secondes sur deux chiffres", () => {
    expect(formatClock(120)).toBe("2:00");
    expect(formatClock(45)).toBe("0:45");
    expect(formatClock(750)).toBe("12:30");
  });

  it("ne descend pas sous zéro", () => {
    expect(formatClock(-3)).toBe("0:00");
  });
});

describe("formatNumber", () => {
  it("met une virgule décimale", () => {
    expect(formatNumber(62.5)).toBe("62,5");
    expect(formatNumber(60)).toBe("60");
  });
});
