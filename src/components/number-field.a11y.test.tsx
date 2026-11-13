import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { a11yViolations } from "@/test/a11y";
import { NumberField } from "./number-field";

describe("NumberField : clavier et accessibilité", () => {
  it("se remplit au clavier, sans violation, valide comme en erreur", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <>
        <button type="button">Avant</button>
        <NumberField label="Répétitions" min={1} integer value={10} onValue={() => {}} />
      </>,
    );
    expect(await a11yViolations(container)).toEqual([]);

    await user.click(screen.getByRole("button", { name: "Avant" }));
    await user.tab();
    const field = screen.getByRole("textbox", { name: "Répétitions" });
    expect(field).toHaveFocus();
    // Atteint par tabulation, la valeur est sélectionnée : la frappe la remplace.
    await user.keyboard("0");
    expect(field).toHaveValue("0");
    expect(field).toBeInvalid();
    expect(screen.getByRole("alert")).toHaveTextContent("Saisis un nombre entier, 1 ou plus.");
    expect(await a11yViolations(container)).toEqual([]);
  });
});
