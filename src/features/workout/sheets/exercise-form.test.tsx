import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { a11yViolations } from "@/test/a11y";
import { ExerciseForm } from "./exercise-form";

function renderForm(props: Partial<React.ComponentProps<typeof ExerciseForm>> = {}) {
  const onSubmit = vi.fn();
  const view = render(
    <Sheet open>
      <SheetContent>
        <ExerciseForm
          title="Nouvel exercice"
          submitLabel="Ajouter à la séance"
          initial={{ name: "Squat" }}
          onSubmit={onSubmit}
          {...props}
        />
      </SheetContent>
    </Sheet>,
  );
  return { onSubmit, ...view };
}

const details = () => screen.getByText("Plus d'options").closest("details")!;

describe("ExerciseForm", () => {
  it("montre l'essentiel (nom, équipement) et replie le reste dans « Plus d'options »", () => {
    renderForm();
    expect(screen.getByLabelText(/Nom/)).toBeVisible();
    expect(screen.getByRole("radio", { name: "Barre" })).toBeVisible();
    expect(details()).not.toHaveAttribute("open");
    // Les réglages avancés restent dans le DOM : replier ne perd rien.
    expect(within(details()).getByRole("checkbox", { name: /Exercice unilatéral/ })).toBeDefined();
  });

  it("ouvre « Plus d'options » d'office quand l'exercice a déjà un de ces réglages", () => {
    renderForm({ initial: { name: "Curl", unilateral: true, restSec: 90 } });
    expect(details()).toHaveAttribute("open");
  });

  it("garde les réglages saisis dans les options repliées à l'envoi", async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderForm();
    await user.click(screen.getByText("Plus d'options"));
    await user.click(screen.getByRole("checkbox", { name: /Exercice unilatéral/ }));
    await user.click(screen.getByText("Plus d'options"));
    await user.click(screen.getByRole("button", { name: "Ajouter à la séance" }));
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Squat", unilateral: true }),
      expect.anything(),
    );
  });

  it("laisse « Annuler » et le bouton d'envoi collés en bas de la feuille", () => {
    renderForm();
    const footer = screen.getByRole("button", { name: "Annuler" }).parentElement!;
    expect(footer.className).toContain("sticky");
    expect(footer.className).toContain("bottom-0");
    expect(footer).toContainElement(screen.getByRole("button", { name: "Ajouter à la séance" }));
  });

  it("garde « Supprimer l'exercice » visible à la modification, hors des options", () => {
    renderForm({ onDelete: vi.fn() });
    const del = screen.getByRole("button", { name: "Supprimer l'exercice" });
    expect(details()).not.toContainElement(del);
  });

  it("n'a aucune violation détectable, options repliées puis ouvertes", async () => {
    const user = userEvent.setup();
    const { baseElement } = renderForm({ onDelete: vi.fn() });
    expect(await a11yViolations(baseElement)).toEqual([]);
    await user.click(screen.getByText("Plus d'options"));
    expect(await a11yViolations(baseElement)).toEqual([]);
  });
});
