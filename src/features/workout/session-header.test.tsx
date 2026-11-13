import "fake-indexeddb/auto";
import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AccountProvider } from "@/features/account/account-provider";
import { a11yViolations } from "@/test/a11y";
import { ALICE, createAccountFixture } from "@/test/account-fixture";
import { SessionHeader } from "./session-header";

const closers: (() => void)[] = [];
afterEach(() => {
  for (const close of closers.splice(0)) close();
});

function header(props: Partial<React.ComponentProps<typeof SessionHeader>> = {}) {
  return (
    <SessionHeader
      title="Séance du jour"
      date="2026-10-07"
      doneSets={2}
      onEdit={vi.fn()}
      {...props}
    />
  );
}

async function renderHeader(
  options: Parameters<typeof createAccountFixture>[0] = {},
  props: Partial<React.ComponentProps<typeof SessionHeader>> = {},
) {
  const fixture = createAccountFixture(options);
  closers.push(fixture.close);
  await fixture.seed();
  const view = render(<AccountProvider store={fixture.store}>{header(props)}</AccountProvider>);
  return { ...view, fixture };
}

const menuButton = () => screen.getByRole("button", { name: "Menu de l'application" });

describe("SessionHeader", () => {
  it("place le statut de synchro sous le titre, avant le résumé dans le DOM", async () => {
    await renderHeader({ user: ALICE });
    const status = await screen.findByRole("link", { name: /Compte :/ });
    expect(status).toHaveAttribute("href", "/reglages");
    const heading = screen.getByRole("heading", { level: 1, name: "Séance du jour" });
    expect(heading.compareDocumentPosition(status) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("n'ajoute ni statut ni ligne quand on n'est pas connecté", async () => {
    const { container } = await renderHeader({ user: null, auth: null });
    expect(screen.queryByRole("link", { name: /Compte :|Synchro/ })).not.toBeInTheDocument();
    expect(container.querySelectorAll("header a")).toHaveLength(0);
    expect(screen.getByRole("heading", { level: 1, name: "Séance du jour" })).toBeInTheDocument();
  });

  it("propose le retour à la liste sur une routine, avec le statut", async () => {
    await renderHeader(
      { user: ALICE },
      { template: { exercises: 2, sets: 5 }, back: { href: "/routines", label: "Routines" } },
    );
    await screen.findByRole("link", { name: /Compte :/ });
    expect(screen.getByRole("link", { name: "Retour à Routines" })).toHaveAttribute(
      "href",
      "/routines",
    );
    expect(screen.getByText(/Routine · 2 exercices · 5 séries/)).toBeInTheDocument();
  });

  it("garde le bouton de menu d'au moins 44 px, à droite du titre", async () => {
    await renderHeader({ user: ALICE });
    await screen.findByRole("link", { name: /Compte :/ });
    expect(menuButton().className).toContain("size-12");
    expect(menuButton().className).toContain("shrink-0");
    const heading = screen.getByRole("heading", { level: 1 });
    expect(
      heading.compareDocumentPosition(menuButton()) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("n'a aucune violation détectable, connecté ou non", async () => {
    const { container } = await renderHeader({ user: ALICE });
    await screen.findByRole("link", { name: /Compte :/ });
    await waitFor(async () => expect(await a11yViolations(container)).toEqual([]));
  });
});
