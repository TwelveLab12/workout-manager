import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { a11yViolations } from "@/test/a11y";
import { SectionNav } from "./section-nav";

const SECTIONS = [
  { id: "un-titre", label: "Première" },
  { id: "deux-titre", label: "Seconde" },
];

function Page({ onType }: { onType?: () => void }) {
  return (
    <main>
      {/* Une liste neuve à chaque rendu, comme dans une vraie page. */}
      <SectionNav sections={SECTIONS.map((section) => ({ ...section }))} />
      <label>
        Saisie
        <input onChange={onType} />
      </label>
      <h2 id="un-titre" tabIndex={-1}>
        Première
      </h2>
      <h2 id="deux-titre" tabIndex={-1}>
        Seconde
      </h2>
      <h2 id="hors-sommaire" tabIndex={-1}>
        Hors sommaire
      </h2>
    </main>
  );
}

afterEach(() => window.history.replaceState(null, "", "/"));

describe("SectionNav : clavier et accessibilité", () => {
  it("est une navigation nommée, un lien d'ancre par section", () => {
    render(<Page />);
    const nav = screen.getByRole("navigation", { name: "Sections de la page" });
    const links = within(nav).getAllByRole("link");
    expect(links.map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      ["Première", "#un-titre"],
      ["Seconde", "#deux-titre"],
    ]);
  });

  it("au clavier, Entrée sur un lien donne le focus au titre de la section", async () => {
    const user = userEvent.setup();
    render(<Page />);
    await user.tab();
    expect(screen.getByRole("link", { name: "Première" })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("link", { name: "Seconde" })).toHaveFocus();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(screen.getByRole("heading", { name: "Seconde" })).toHaveFocus());
  });

  it("redonne le focus au titre quand l'ancre est déjà dans l'adresse", async () => {
    window.history.replaceState(null, "", "#un-titre");
    const user = userEvent.setup();
    render(<Page />);
    const heading = screen.getByRole("heading", { name: "Première" });
    await waitFor(() => expect(heading).toHaveFocus());
    await user.click(screen.getByLabelText("Saisie"));
    // Même ancre : l'adresse ne change pas, aucun `hashchange`.
    await user.click(screen.getByRole("link", { name: "Première" }));
    await waitFor(() => expect(heading).toHaveFocus());
  });

  it("arrivé par une adresse à ancre, focalise la section, mais jamais un titre hors sommaire", async () => {
    window.history.replaceState(null, "", "#deux-titre");
    const { unmount } = render(<Page />);
    await waitFor(() => expect(screen.getByRole("heading", { name: "Seconde" })).toHaveFocus());
    unmount();

    window.history.replaceState(null, "", "#hors-sommaire");
    render(<Page />);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.getByRole("heading", { name: "Hors sommaire" })).not.toHaveFocus();
  });

  it("un nouveau rendu de la page ne ramène pas le focus sur la section", async () => {
    window.history.replaceState(null, "", "#deux-titre");
    const user = userEvent.setup();
    const { rerender } = render(<Page />);
    await waitFor(() => expect(screen.getByRole("heading", { name: "Seconde" })).toHaveFocus());
    const field = screen.getByLabelText("Saisie");
    await user.click(field);
    rerender(<Page onType={() => {}} />);
    await user.keyboard("abc");
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(field).toHaveFocus();
  });

  it("n'a aucune violation détectable", async () => {
    const { container } = render(<Page />);
    expect(await a11yViolations(container)).toEqual([]);
  });
});
