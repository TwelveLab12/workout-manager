import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { NumberField, numberText, readNumber, typedText } from "./number-field";

describe("readNumber", () => {
  const weight = { min: 0 };
  const reps = { min: 0, integer: true };

  it("accepte la virgule et le point, et une virgule en cours de frappe", () => {
    expect(readNumber("22,5", weight)).toEqual({ value: 22.5 });
    expect(readNumber(" 22.5 ", weight)).toEqual({ value: 22.5 });
    expect(readNumber("22,", weight)).toEqual({ value: 22 });
    expect(readNumber(",5", weight)).toEqual({ value: 0.5 });
  });

  it("refuse ce qui n'est pas un nombre positif, sans rien corriger", () => {
    for (const text of ["", "abc", "-1", "1e3", "2,5,1", "+3"]) {
      expect(readNumber(text, weight)).toEqual({ error: "Saisis un nombre, 0 ou plus." });
    }
    expect(readNumber("8,5", reps)).toEqual({ error: "Saisis un nombre entier, 0 ou plus." });
    expect(readNumber("0", { min: 1, integer: true })).toEqual({
      error: "Saisis un nombre entier, 1 ou plus.",
    });
  });

  it("un champ facultatif accepte le vide", () => {
    expect(readNumber("  ", { min: 1, integer: true, optional: true })).toEqual({
      value: undefined,
    });
  });

  it("affiche la virgule", () => {
    expect(numberText(22.5)).toBe("22,5");
    expect(numberText(undefined)).toBe("");
  });
});

describe("typedText", () => {
  it("laisse taper des chiffres, et une seule virgule ou un seul point pour un décimal", () => {
    expect(typedText("22,5")).toBe("22,5");
    expect(typedText("22.")).toBe("22.");
    expect(typedText(",5")).toBe(",5");
    expect(typedText("")).toBe("");
    expect(typedText("12", true)).toBe("12");
  });

  it("refuse ce qui ne peut mener à aucun nombre", () => {
    for (const text of ["2a", "-1", "+3", "1e3", "2,5,", "2,.5", "kg"]) {
      expect(typedText(text), text).toBeNull();
    }
    expect(typedText("8,", true)).toBeNull();
  });

  it("retire les espaces d'un collage", () => {
    expect(typedText(" 62,5 ")).toBe("62,5");
    expect(typedText("62,5 kg")).toBeNull();
  });
});

/** Le champ tenu par un parent, comme dans l'application : sa valeur peut changer d'ailleurs. */
function Controlled({
  initial = 20,
  onValue = () => {},
}: {
  initial?: number;
  onValue?: (value: number) => void;
}) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <NumberField
        label="Poids (kg)"
        min={0}
        value={value}
        onValue={(next) => {
          setValue(next);
          onValue(next);
        }}
      />
      <button type="button" onClick={() => setValue(42.5)}>
        Changer ailleurs
      </button>
    </>
  );
}

describe("NumberField", () => {
  it("sélectionne la valeur au focus : la frappe la remplace", async () => {
    const user = userEvent.setup();
    const onValue = vi.fn();
    render(<Controlled onValue={onValue} />);
    const field = screen.getByLabelText<HTMLInputElement>("Poids (kg)");
    expect(field).toHaveAttribute("inputmode", "decimal");
    expect(field).toBeRequired();
    await user.click(field);
    expect([field.selectionStart, field.selectionEnd]).toEqual([0, 2]);
    await user.keyboard("22,5");
    expect(field).toHaveValue("22,5");
    expect(onValue).toHaveBeenLastCalledWith(22.5);
  });

  it("garde un texte invalide avec son message, et la dernière valeur valide", async () => {
    const user = userEvent.setup();
    const onValue = vi.fn();
    render(<Controlled onValue={onValue} />);
    const field = screen.getByLabelText("Poids (kg)");
    await user.clear(field);
    expect(field).toHaveValue("");
    // Vidé pour retaper : rien n'est encore signalé tant que le champ a le focus.
    expect(field).toHaveAttribute("aria-invalid", "false");
    expect(screen.getByRole("alert")).toBeEmptyDOMElement();
    await user.tab();
    expect(field).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toHaveTextContent("Saisis un nombre, 0 ou plus.");
    expect(field).toHaveAccessibleDescription("Saisis un nombre, 0 ou plus.");
    // Revenu dans le champ, le message reste jusqu'à un nombre valide.
    await user.click(field);
    expect(screen.getByRole("alert")).toHaveTextContent("Saisis un nombre, 0 ou plus.");
    // Une lettre est refusée : le champ garde son texte.
    await user.type(field, "abc");
    expect(field).toHaveValue("");
    expect(onValue).not.toHaveBeenCalled();
    await user.clear(field);
    await user.type(field, "30");
    expect(field).toHaveAttribute("aria-invalid", "false");
    expect(screen.getByRole("alert")).toBeEmptyDOMElement();
    expect(onValue).toHaveBeenLastCalledWith(30);
  });

  it("ne laisse taper que des chiffres et un séparateur, collage compris", async () => {
    const user = userEvent.setup();
    const onValue = vi.fn();
    render(<Controlled onValue={onValue} />);
    const field = screen.getByLabelText("Poids (kg)");
    await user.click(field);
    await user.keyboard("6a2,,5");
    expect(field).toHaveValue("62,5");
    expect(onValue).toHaveBeenLastCalledWith(62.5);
    await user.clear(field);
    await user.paste(" 40 ");
    expect(field).toHaveValue("40");
    await user.paste("kg");
    expect(field).toHaveValue("40");
  });

  it("bloque un formulaire tout de suite, et montre l'erreur d'un champ vide à l'envoi par Entrée", async () => {
    const user = userEvent.setup();
    const onInvalidChange = vi.fn();
    render(
      <form noValidate onSubmit={(event) => event.preventDefault()}>
        <NumberField
          label="Reps"
          min={0}
          integer
          value={8}
          onValue={() => {}}
          onInvalidChange={onInvalidChange}
        />
      </form>,
    );
    const field = screen.getByLabelText("Reps");
    await user.clear(field);
    expect(onInvalidChange).toHaveBeenLastCalledWith(expect.any(String), true);
    expect(screen.getByRole("alert")).toBeEmptyDOMElement();
    await user.keyboard("{Enter}");
    expect(field).toHaveFocus();
    expect(screen.getByRole("alert")).toHaveTextContent("Saisis un nombre entier, 0 ou plus.");
  });

  it("une valeur sous le minimum est signalée tout de suite", async () => {
    const user = userEvent.setup();
    render(<NumberField label="Cran" min={1} integer optional value={3} onValue={() => {}} />);
    const field = screen.getByLabelText("Cran");
    await user.click(field);
    await user.keyboard("0");
    expect(field).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toHaveTextContent("Saisis un nombre entier, 1 ou plus.");
  });

  it("revenu dans un champ déjà quitté, le vider ne signale encore rien", async () => {
    const user = userEvent.setup();
    render(<Controlled />);
    const field = screen.getByLabelText("Poids (kg)");
    await user.click(field);
    await user.tab();
    await user.click(field);
    await user.clear(field);
    expect(field).toHaveAttribute("aria-invalid", "false");
    expect(screen.getByRole("alert")).toBeEmptyDOMElement();
    await user.tab();
    expect(screen.getByRole("alert")).toHaveTextContent("Saisis un nombre, 0 ou plus.");
  });

  it("une touche refusée garde la sélection : le chiffre suivant remplace la valeur", async () => {
    const user = userEvent.setup();
    render(<Controlled initial={22.5} />);
    const field = screen.getByLabelText<HTMLInputElement>("Poids (kg)");
    await user.click(field);
    await user.keyboard("a");
    expect(field).toHaveValue("22,5");
    expect([field.selectionStart, field.selectionEnd]).toEqual([0, 4]);
    await user.keyboard("3");
    expect(field).toHaveValue("3");
  });

  it("un entier refuse la virgule", async () => {
    const user = userEvent.setup();
    render(<NumberField label="Reps" min={0} integer value={8} onValue={() => {}} />);
    const field = screen.getByLabelText("Reps");
    await user.click(field);
    await user.keyboard("8,5");
    expect(field).toHaveValue("85");
  });

  it("reprend une valeur changée ailleurs, mais pas pendant la frappe d'une décimale", async () => {
    const user = userEvent.setup();
    render(<Controlled />);
    const field = screen.getByLabelText("Poids (kg)");
    await user.click(field);
    await user.keyboard("22,");
    expect(field).toHaveValue("22,");
    await user.click(screen.getByRole("button", { name: "Changer ailleurs" }));
    expect(field).toHaveValue("42,5");
  });

  it("un champ facultatif vide transmet « aucune valeur » et affiche son aide", async () => {
    const user = userEvent.setup();
    const onValue = vi.fn();
    render(
      <NumberField
        label="Position de la poulie"
        optional
        min={1}
        integer
        value={7}
        emptyHint="Vide : pas de réglage"
        onValue={onValue}
      />,
    );
    const field = screen.getByLabelText("Position de la poulie");
    expect(field).toHaveAttribute("inputmode", "numeric");
    expect(field).not.toBeRequired();
    // L'aide décrit le champ dès le focus, même rempli : on sait d'avance ce que vaut le vide.
    expect(field).toHaveAccessibleDescription("Vide : pas de réglage");
    await user.clear(field);
    expect(onValue).toHaveBeenLastCalledWith(undefined);
    expect(field).toHaveAttribute("aria-invalid", "false");
    expect(field).toHaveAccessibleDescription("Vide : pas de réglage");
  });

  it("sans libellé visible, prend le nom donné", () => {
    render(
      <NumberField name="Reps, série 2 de Squat" min={0} integer value={8} onValue={() => {}} />,
    );
    expect(screen.getByRole("textbox", { name: "Reps, série 2 de Squat" })).toHaveValue("8");
  });
});
