import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { a11yViolations } from "@/test/a11y";
import { CableField } from "./cable-field";

function Controlled({ initial }: { initial?: number }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <button type="button">Avant</button>
      <CableField
        label="Position de la poulie"
        buttonName="Position de la poulie"
        value={value}
        emptyHint="Vide : pas de réglage"
        onValue={setValue}
      />
      <output aria-label="Valeur">{value ?? "aucune"}</output>
    </>
  );
}

describe("CableField : clavier et accessibilité", () => {
  it("− / + et le champ s'atteignent et s'utilisent au clavier, sans violation", async () => {
    const user = userEvent.setup();
    const { container } = render(<Controlled />);
    expect(await a11yViolations(container)).toEqual([]);
    expect(screen.getByRole("group", { name: "Position de la poulie" })).toBeInTheDocument();
    const field = screen.getByRole("textbox", { name: "Position de la poulie" });
    expect(field).toHaveAccessibleDescription("Vide : pas de réglage");

    await user.click(screen.getByRole("button", { name: "Avant" }));
    await user.tab();
    expect(screen.getByRole("button", { name: "Position de la poulie : moins" })).toHaveFocus();
    await user.tab();
    expect(field).toHaveFocus();
    await user.tab();
    const plus = screen.getByRole("button", { name: "Position de la poulie : plus" });
    expect(plus).toHaveFocus();
    // Sans réglage, + passe au premier cran, puis avance d'un cran à la fois.
    await user.keyboard("{Enter}");
    await user.keyboard(" ");
    expect(field).toHaveValue("2");
    expect(screen.getByRole("status", { name: "Valeur" })).toHaveTextContent("2");

    // Saisi au clavier, puis vidé : « pas de réglage ».
    await user.tab({ shift: true });
    expect(field).toHaveFocus();
    await user.keyboard("12");
    expect(screen.getByRole("status", { name: "Valeur" })).toHaveTextContent("12");
    await user.clear(field);
    expect(screen.getByRole("status", { name: "Valeur" })).toHaveTextContent("aucune");
    expect(await a11yViolations(container)).toEqual([]);
  });

  it("− ne descend pas sous le premier cran", async () => {
    const user = userEvent.setup();
    render(<Controlled initial={1} />);
    await user.click(screen.getByRole("button", { name: "Position de la poulie : moins" }));
    expect(screen.getByRole("textbox", { name: "Position de la poulie" })).toHaveValue("1");
  });
});
