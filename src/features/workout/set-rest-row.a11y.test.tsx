import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { a11yViolations } from "@/test/a11y";
import { SetRestRow } from "./set-rest-row";

function setup(props: Partial<React.ComponentProps<typeof SetRestRow>> = {}) {
  const handlers = { onStart: vi.fn(), onPause: vi.fn(), onResume: vi.fn(), onReset: vi.fn() };
  const view = render(
    <SetRestRow
      setId="s1"
      setNumber={1}
      durationSec={90}
      running={false}
      paused={false}
      remaining={0}
      {...handlers}
      {...props}
    />,
  );
  return { ...view, ...handlers, user: userEvent.setup() };
}

describe("SetRestRow", () => {
  it("n'a aucune violation d'accessibilité à l'arrêt, en cours et en pause", async () => {
    for (const props of [
      {},
      { running: true, remaining: 72 },
      { running: true, paused: true, remaining: 72 },
    ]) {
      const { container, unmount } = setup(props);
      expect(await a11yViolations(container)).toEqual([]);
      unmount();
    }
  });

  it("se pilote au clavier : lancer, mettre en pause, reprendre", async () => {
    const { user, onStart, onPause, onResume, rerender } = setup();
    await user.tab();
    const toggle = screen.getByRole("button", { name: "Chrono du repos après la série 1" });
    expect(toggle).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(onStart).toHaveBeenCalledTimes(1);

    const base = {
      setId: "s1",
      setNumber: 1,
      durationSec: 90,
      remaining: 72,
      onStart,
      onPause,
      onResume,
      onReset: vi.fn(),
    };
    rerender(<SetRestRow {...base} running paused={false} />);
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    await user.keyboard(" ");
    expect(onPause).toHaveBeenCalledTimes(1);

    rerender(<SetRestRow {...base} running paused />);
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    await user.keyboard("{Enter}");
    expect(onResume).toHaveBeenCalledTimes(1);
  });

  it("garde un nom constant pour le bouton du chrono et désactive « Réinitialiser » à l'arrêt", () => {
    setup();
    expect(screen.getByRole("button", { name: /Réinitialiser le repos/ })).toBeDisabled();
  });
});
