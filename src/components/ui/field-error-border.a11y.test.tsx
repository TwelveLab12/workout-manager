import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Input } from "./input";
import { Textarea } from "./textarea";

// #226 : en sombre, shadcn passe la bordure d'erreur à 50 % (`dark:aria-invalid:border-destructive/50`)
// et le halo à 40 % (`dark:aria-invalid:ring-destructive/40`) : la bordure tombe sous 3:1 contre le
// halo et le fond du champ (WCAG 1.4.11, RGAA 3.3). L'opacité posée par une classe échappe au test des
// tokens, et jsdom ne calcule pas les styles Tailwind : on vérifie les classes rendues.
describe("bordure d'erreur des champs", () => {
  it.each([
    ["Input", () => render(<Input aria-label="Champ" aria-invalid />)],
    ["Textarea", () => render(<Textarea aria-label="Champ" aria-invalid />)],
  ])("%s garde une bordure opaque, en clair comme en sombre", (_, renderField) => {
    renderField();
    const classes = [...screen.getByRole("textbox", { name: "Champ" }).classList];
    expect(classes.filter((name) => /aria-invalid:border-/.test(name))).toEqual([
      "aria-invalid:border-destructive",
    ]);
    // Ni bordure ni halo propres au sombre : l'état d'erreur a le même style dans les deux thèmes.
    expect(classes.filter((name) => name.startsWith("dark:aria-invalid:"))).toEqual([]);
  });
});
