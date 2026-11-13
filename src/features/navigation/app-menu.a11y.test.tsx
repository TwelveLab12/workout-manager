import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { a11yViolations } from "@/test/a11y";
import { MENU_LINKS, NAV_ITEMS } from "./nav-items";
import { PageHeader } from "./page-header";

let pathname: string | null = "/historique";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));

const menuButton = () => screen.getByRole("button", { name: "Menu de l'application" });

describe("AppMenu : clavier et accessibilité", () => {
  it("s'ouvre au clavier, annonce la page courante et rend le focus au bouton avec Échap", async () => {
    pathname = "/historique";
    const user = userEvent.setup();
    render(<PageHeader title={NAV_ITEMS.history.label} />);
    expect(menuButton()).toHaveAttribute("aria-expanded", "false");
    menuButton().focus();
    await user.keyboard("{Enter}");
    const dialog = await screen.findByRole("dialog", { name: "Menu" });
    // Le reste de la page est inerte pendant que la feuille est ouverte.
    expect(
      screen.getByRole("button", { name: "Menu de l'application", hidden: true }),
    ).toHaveAttribute("aria-expanded", "true");
    const nav = within(dialog).getByRole("navigation", { name: "Navigation principale" });
    expect(within(nav).getAllByRole("link")).toHaveLength(MENU_LINKS.length);
    const current = within(nav).getAllByRole("link", { current: "page" });
    expect(current).toHaveLength(1);
    expect(current[0]).toHaveAccessibleName("Historique");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(menuButton()).toHaveFocus();
  });

  it("n'a pas de page courante quand `current` est nul (séance passée, 404)", async () => {
    const user = userEvent.setup();
    render(<PageHeader title="Page introuvable" current={null} />);
    await user.click(menuButton());
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).queryByRole("link", { current: "page" })).not.toBeInTheDocument();
  });

  it("place les actions de la page avant la navigation et ferme le menu à leur choix", async () => {
    const onSelect = vi.fn();
    const user = userEvent.setup();
    render(
      <PageHeader
        title="Séance du jour"
        menuActions={[{ label: "Faire quelque chose", onSelect }]}
      />,
    );
    await user.click(menuButton());
    const dialog = await screen.findByRole("dialog");
    const action = within(dialog).getByRole("button", { name: "Faire quelque chose" });
    const firstLink = within(dialog).getAllByRole("link")[0]!;
    expect(
      action.compareDocumentPosition(firstLink) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    await user.click(action);
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("a une seule entrée par page, jamais une section d'une page (WCAG 3.2.4)", () => {
    const paths = MENU_LINKS.map(({ href }) => href);
    // Une ancre vers une section ne peut jamais être marquée page courante (#160).
    expect(paths.filter((href) => href.includes("#"))).toEqual([]);
    expect(new Set(paths).size).toBe(paths.length);
    expect(new Set(MENU_LINKS.map(({ label }) => label)).size).toBe(MENU_LINKS.length);
  });

  it("a le même libellé dans le menu et dans le titre de chaque page (WCAG 3.2.4)", async () => {
    const user = userEvent.setup();
    for (const item of Object.values(NAV_ITEMS)) {
      pathname = item.href;
      const { unmount } = render(<PageHeader title={item.label} />);
      expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(item.label);
      await user.click(menuButton());
      const dialog = await screen.findByRole("dialog");
      expect(within(dialog).getByRole("link", { name: item.label })).toHaveAttribute(
        "href",
        item.href,
      );
      unmount();
    }
  });

  it("n'a aucune violation détectable, menu fermé puis ouvert", async () => {
    pathname = "/";
    const user = userEvent.setup();
    const { container } = render(<PageHeader title={NAV_ITEMS.session.label} />);
    expect(await a11yViolations(container)).toEqual([]);
    await user.click(menuButton());
    const dialog = await screen.findByRole("dialog");
    expect(await a11yViolations(dialog)).toEqual([]);
  });
});
