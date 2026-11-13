import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { a11yViolations } from "@/test/a11y";
import { TemplateExercises } from "./template-exercises";
import type { PreviewExercise } from "./template-preview";

const exercises = (n: number): PreviewExercise[] =>
  Array.from({ length: n }, (_, i) => ({ id: `e${i}`, name: `Exercice ${i + 1}`, sets: i + 1 }));

const items = () => within(screen.getByRole("list")).getAllByRole("listitem");

describe("TemplateExercises : clavier et accessibilité", () => {
  it("jusqu'à 5 exercices, les montre tous, nom et séries, sans bouton", async () => {
    const { container } = render(<TemplateExercises name="Pull" exercises={exercises(5)} />);
    expect(items().map((item) => item.textContent)).toEqual([
      "Exercice 1, 1 série",
      "Exercice 2, 2 séries",
      "Exercice 3, 3 séries",
      "Exercice 4, 4 séries",
      "Exercice 5, 5 séries",
    ]);
    expect(screen.queryByRole("button")).toBeNull();
    expect(await a11yViolations(container)).toEqual([]);
  });

  it("au-delà, replie sur les 4 premiers ; le bouton déplie et replie au clavier, focus gardé", async () => {
    const user = userEvent.setup();
    const { container } = render(<TemplateExercises name="Pull" exercises={exercises(6)} />);
    expect(items()).toHaveLength(4);
    const toggle = screen.getByRole("button", { name: "+ 2 autres exercices de Pull" });
    // Le nom accessible commence par le texte visible (WCAG 2.5.3).
    expect(toggle).toHaveTextContent("+ 2 autres");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveAttribute("aria-controls", screen.getByRole("list").id);
    expect(await a11yViolations(container)).toEqual([]);

    await user.tab();
    expect(toggle).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(items()).toHaveLength(6);
    expect(items()[5]).toHaveTextContent("Exercice 6, 6 séries");
    expect(toggle).toHaveAccessibleName("Réduire la liste des exercices de Pull");
    expect(toggle).toHaveTextContent("Réduire");
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(toggle).toHaveFocus();
    expect(await a11yViolations(container)).toEqual([]);

    await user.keyboard(" ");
    expect(items()).toHaveLength(4);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveFocus();
  });

  it("n'affiche rien pour une routine sans exercice", () => {
    const { container } = render(<TemplateExercises name="Vide" exercises={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
