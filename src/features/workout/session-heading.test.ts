import { describe, expect, it } from "vitest";
import { formatLongDate } from "@/lib/format";
import { backLink, documentTitle, sessionFallbackTitle, sessionLabel } from "./session-heading";

const DATE = "2026-10-07";

describe("titre de la séance", () => {
  it("distingue la séance du jour, une séance passée et une routine sans nom", () => {
    expect(sessionLabel(null)).toBe("Séance du jour");
    expect(sessionLabel("id")).toBe("Séance passée");
    expect(sessionFallbackTitle(false, null)).toBe("Séance du jour");
    expect(sessionFallbackTitle(false, "id")).toBe("Séance passée");
    expect(sessionFallbackTitle(true, "id")).toBe("Routine sans nom");
  });
});

describe("titre de l'onglet", () => {
  it("garde celui du site pour la séance du jour", () => {
    expect(documentTitle({ date: DATE }, null)).toBeNull();
  });

  it("donne la date d'une séance passée", () => {
    expect(documentTitle({ date: DATE }, "id")).toBe(
      `Séance du ${formatLongDate(DATE)} | Workout Manager`,
    );
  });

  it("donne le nom d'une routine, même ouverte sans identifiant", () => {
    const routine = { date: DATE, name: "Push", template: true as const };
    expect(documentTitle(routine, "id")).toContain("Push");
    expect(documentTitle(routine, "id")).toMatch(/ \| Workout Manager$/);
    expect(documentTitle(routine, null)).toBe(documentTitle(routine, "id"));
  });
});

describe("lien de retour", () => {
  it("mène à la liste d'où vient la séance", () => {
    expect(backLink(true, "id")).toMatchObject({ href: "/routines" });
    expect(backLink(false, "id")).toMatchObject({ href: "/historique" });
    expect(backLink(false, null)).toBeUndefined();
  });
});
