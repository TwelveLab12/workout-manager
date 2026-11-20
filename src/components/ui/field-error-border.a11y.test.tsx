import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Input } from "./input";
import { Textarea } from "./textarea";

// #226 : la bordure d'erreur de shadcn passe à 50 % en sombre (`dark:aria-invalid:border-destructive/50`)
// et tombe sous 3:1 contre l'anneau et le fond du champ (WCAG 1.4.11, RGAA 3.3). L'opacité posée par
// une classe échappe au test des tokens, et jsdom ne calcule pas les styles Tailwind : on vérifie les
// classes rendues. Seule la bordure opaque est admise, sans variante de thème qui la remplacerait.
describe("bordure d'erreur des champs", () => {
  it.each([
    ["Input", () => render(<Input aria-label="Champ" aria-invalid />)],
    ["Textarea", () => render(<Textarea aria-label="Champ" aria-invalid />)],
  ])("%s garde une bordure opaque, en clair comme en sombre", (_, renderField) => {
    renderField();
    const field = screen.getByRole("textbox", { name: "Champ" });
    const errorBorders = [...field.classList].filter((name) => /aria-invalid:border-/.test(name));
    expect(errorBorders).toEqual(["aria-invalid:border-destructive"]);
  });
});
