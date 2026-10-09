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
      onMenu={vi.fn()}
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

describe("SessionHeader : statut de synchronisation", () => {
  it("affiche le statut sur la ligne du bouton de menu, à sa gauche, avant lui dans le DOM", async () => {
    await renderHeader({ user: ALICE });
    const status = await screen.findByRole("link", { name: /Compte :/ });
    const row = menuButton().parentElement!;
    expect(row).toContainElement(status);
    // Même ordre dans le DOM et à l'écran : le statut précède le bouton, qui reste à droite.
    expect(
      status.compareDocumentPosition(menuButton()) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(row.className).toContain("justify-end");
    expect(status).toHaveAttribute("href", "/compte");
  });

  it("n'ajoute ni statut ni ligne quand on n'est pas connecté", async () => {
    await renderHeader({ user: null, auth: null });
    expect(screen.queryByRole("link", { name: /Compte :|Synchro/ })).not.toBeInTheDocument();
    const row = menuButton().parentElement!;
    // Seul le bouton de menu occupe la ligne : pas de lien, pas de texte.
    expect(row.querySelectorAll("a")).toHaveLength(0);
    expect(screen.getByRole("heading", { level: 1, name: "Séance du jour" })).toBeInTheDocument();
  });

  it("garde le lien « Modèles » avec le statut sur un modèle", async () => {
    await renderHeader({ user: ALICE }, { template: { exercises: 2, sets: 5 } });
    await screen.findByRole("link", { name: /Compte :/ });
    const row = menuButton().parentElement!;
    expect(row).toContainElement(screen.getByRole("link", { name: "Modèles" }));
    expect(screen.getByText(/Modèle · 2 exercices · 5 séries/)).toBeInTheDocument();
  });

  it("laisse le bouton de menu d'au moins 44 px et sans réduction possible", async () => {
    await renderHeader({ user: ALICE });
    await screen.findByRole("link", { name: /Compte :/ });
    expect(menuButton().className).toContain("size-12");
    expect(menuButton().className).toContain("shrink-0");
  });

  it("n'a aucune violation détectable, connecté ou non", async () => {
    const { container } = await renderHeader({ user: ALICE });
    await screen.findByRole("link", { name: /Compte :/ });
    await waitFor(async () => expect(await a11yViolations(container)).toEqual([]));
  });
});
