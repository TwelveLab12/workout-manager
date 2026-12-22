import "fake-indexeddb/auto";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { DEFAULT_PREFERENCES, type Preferences } from "@/domain/preferences";
import type { WorkoutSet } from "@/domain/workout";
import { savePreferences } from "@/lib/preferences/preferences-store";
import { database, repository, setupSessionDatabase } from "@/test/session-database";
import { seedSession } from "@/test/session-fixture";
import {
  announcements,
  button,
  closeDialog,
  expectNoDialog,
  openDialog,
  openMenu,
  settle,
} from "@/test/session-screen";
import { WorkoutScreen } from "./workout-screen";

const alarm = vi.hoisted(() => ({ scheduleAlarm: vi.fn(), cancelAlarm: vi.fn() }));
vi.mock("@/lib/audio/rest-alarm", () => alarm);

vi.mock("@/lib/repositories/get-workout-repository", () => import("@/test/session-database"));

const vibrate = vi.fn();

setupSessionDatabase();
beforeEach(() => {
  Object.defineProperty(navigator, "vibrate", { value: vibrate, configurable: true });
});
afterEach(() => {
  // L'écran est démonté avant que ces API disparaissent : il les utilise encore.
  cleanup();
  Reflect.deleteProperty(navigator, "vibrate");
  Reflect.deleteProperty(navigator, "wakeLock");
  vi.clearAllMocks();
});

const SQUAT_REST = "Chrono du repos après la série 1";
const banner = () => screen.queryByRole("region", { name: "Chrono de repos" });
const bannerButton = (name: string) => within(banner()!).getByRole("button", { name });

/** Passe en mode « Réorganiser » ; renvoie « Terminer la réorganisation », qui y prend le focus. */
async function enterReorder(user: UserEvent) {
  const menu = await openMenu(user);
  await user.click(within(menu).getByRole("button", { name: "Réorganiser" }));
  const done = await screen.findByRole("button", { name: "Terminer la réorganisation" });
  await waitFor(() => expect(done).toHaveFocus());
  return done;
}

interface SessionOptions {
  squatSets?: number;
  squatRest?: number;
  /** Ce que toutes les séries de Squat ont de particulier. */
  squatSet?: Partial<WorkoutSet>;
  restAfterFirstSec?: number;
}

/** Squat (2 séries, 1:30 entre elles), pause de 2:00, Tirage (1 série). */
async function renderSession({
  squatSets = 2,
  squatRest = 90,
  squatSet,
  restAfterFirstSec = 120,
}: SessionOptions = {}) {
  await seedSession(
    repository,
    [
      { name: "Squat", sets: squatSets, restSec: squatRest, set: squatSet },
      { name: "Tirage", sets: 1 },
    ],
    { restAfterFirstSec },
  );
  render(<WorkoutScreen workoutId={null} repository={repository} />);
  await screen.findByRole("heading", { name: "Squat" });
  return userEvent.setup();
}

const expectAnnounced = (text: string) =>
  waitFor(() => expect(announcements()).toContain(text), { timeout: 2000 });

async function expectSilent(action: () => Promise<void>) {
  await settle();
  const before = announcements();
  await action();
  await settle();
  expect(announcements()).toEqual(before);
}

describe("bandeau du chrono", () => {
  it("annonce la pause, la reprise et l'arrêt", async () => {
    const user = await renderSession();
    await user.click(button("Lancer la pause"));
    await user.click(bannerButton("Pause du chrono"));
    await expectAnnounced("Repos en pause");
    await user.click(bannerButton("Pause du chrono"));
    await expectAnnounced("Repos repris");
    await user.click(bannerButton("Arrêter le chrono"));
    await expectAnnounced("Repos arrêté");
    expect(banner()).not.toBeInTheDocument();
  });

  it("à l'arrêt, rend le focus à la pause entre exercices", async () => {
    const user = await renderSession();
    await user.click(button("Lancer la pause"));
    await user.click(bannerButton("Arrêter le chrono"));
    await waitFor(() => expect(button("Modifier la durée de la pause, 2:00")).toHaveFocus());
  });

  it("à l'arrêt, rend le focus au repos de la série", async () => {
    const user = await renderSession();
    await user.click(button(SQUAT_REST));
    await user.click(bannerButton("Arrêter le chrono"));
    await waitFor(() => expect(button(SQUAT_REST)).toHaveFocus());
  });

  it("à l'arrêt en mode « Réorganiser », sans ligne de repos, rend le focus à la barre du bas", async () => {
    const user = await renderSession();
    await user.click(button(SQUAT_REST));
    const done = await enterReorder(user);
    await user.click(bannerButton("Arrêter le chrono"));
    await waitFor(() => expect(done).toHaveFocus());
  });
});

describe("carte d'exercice", () => {
  it("annonce le lancement, la pause, la reprise et la remise à zéro", async () => {
    const user = await renderSession();
    await user.click(button(SQUAT_REST));
    await expectAnnounced("Pause de 1:30 lancée");
    await user.click(button(SQUAT_REST));
    await expectAnnounced("Repos en pause");
    await user.click(button(SQUAT_REST));
    await expectAnnounced("Repos repris");
    await user.click(button("Réinitialiser le repos après la série 1"));
    await expectAnnounced("Repos réinitialisé");
    expect(banner()).not.toBeInTheDocument();
  });
});

describe("plein écran", () => {
  async function openFullscreen() {
    const user = await renderSession();
    return { user, dialog: await openDialog(user, "Mode série par série") };
  }

  it("annonce et applique le lancement, la pause, la reprise et la remise à zéro", async () => {
    const { user, dialog } = await openFullscreen();
    const toggle = within(dialog).getByRole("button", { name: SQUAT_REST });
    await user.click(toggle);
    await expectAnnounced("Pause de 1:30 lancée");
    await user.click(toggle);
    await expectAnnounced("Repos en pause");
    expect(bannerButton("Pause du chrono")).toHaveAttribute("aria-pressed", "true");
    await user.click(toggle);
    await expectAnnounced("Repos repris");
    expect(bannerButton("Pause du chrono")).toHaveAttribute("aria-pressed", "false");
    await user.click(
      within(dialog).getByRole("button", { name: "Réinitialiser le repos après la série 1" }),
    );
    await expectAnnounced("Repos réinitialisé");
    expect(banner()).not.toBeInTheDocument();
  });

  it("à l'arrêt, l'annonce et garde le focus dans le dialogue", async () => {
    const { user, dialog } = await openFullscreen();
    const toggle = within(dialog).getByRole("button", { name: SQUAT_REST });
    await user.click(toggle);
    // L'écran, derrière le dialogue, ne doit pas prendre le focus, même un instant.
    let escaped = 0;
    const record = (event: FocusEvent) => {
      if (!dialog.contains(event.target as Node)) escaped += 1;
    };
    document.addEventListener("focusin", record);
    await user.click(bannerButton("Arrêter le chrono"));
    await expectAnnounced("Repos arrêté");
    await settle();
    document.removeEventListener("focusin", record);
    expect(toggle).toHaveFocus();
    expect(escaped).toBe(0);
  });
});

describe("pause entre exercices", () => {
  it("se lance et s'arrête sans annonce", async () => {
    const user = await renderSession();
    await expectSilent(() => user.click(button("Lancer la pause")));
    expect(banner()).toBeInTheDocument();
    await expectSilent(() => user.click(button("Stop la pause")));
    expect(banner()).not.toBeInTheDocument();
  });
});

describe("pause lancée en validant une série", () => {
  it("ne se lance pas quand on change seulement les répétitions", async () => {
    const user = await renderSession();
    const reps = screen.getByRole("textbox", { name: "Reps, série 1 de Squat" });
    await user.clear(reps);
    await user.type(reps, "8");
    await user.tab();
    await settle();
    expect(banner()).not.toBeInTheDocument();
  });

  it("n'annonce rien quand un chrono tourne déjà", async () => {
    const user = await renderSession();
    await user.click(button("Lancer la pause"));
    await expectSilent(() => user.click(button("Valider la série 1 de Squat")));
    expect(button("Stop la pause")).toBeInTheDocument();
  });

  it("s'arrête sans annonce quand on dévalide la série", async () => {
    const user = await renderSession();
    await user.click(button("Valider la série 1 de Squat"));
    await expectAnnounced("Pause de 1:30 lancée");
    await expectSilent(() => user.click(button("Valider la série 1 de Squat")));
    expect(banner()).not.toBeInTheDocument();
  });

  it("continue quand on dévalide une autre série", async () => {
    const user = await renderSession();
    await user.click(button("Valider la série 1 de Squat"));
    await user.click(button("Valider la série 2 de Squat"));
    await expectSilent(() => user.click(button("Valider la série 2 de Squat")));
    expect(banner()).toBeInTheDocument();
  });
});

describe("arrêts silencieux", () => {
  it("terminer la séance arrête le chrono et sa sonnerie", async () => {
    const user = await renderSession();
    await user.click(button("Lancer la pause"));
    await expectSilent(() => user.click(button("Terminer")));
    expect(banner()).not.toBeInTheDocument();
    expect(alarm.cancelAlarm).toHaveBeenCalled();
  });

  it("supprimer la pause en cours arrête le chrono", async () => {
    const user = await renderSession();
    await user.click(button("Lancer la pause"));
    await expectSilent(() => user.click(button("Supprimer la pause")));
    expect(banner()).not.toBeInTheDocument();
  });

  it("supprimer l'exercice en cours de repos arrête le chrono", async () => {
    const user = await renderSession();
    await user.click(button(SQUAT_REST));
    await expectAnnounced("Pause de 1:30 lancée");
    await expectSilent(async () => {
      await user.click(button("Modifier l'exercice Squat"));
      await user.click(await screen.findByRole("button", { name: "Supprimer l'exercice" }));
      await waitFor(() => expect(banner()).not.toBeInTheDocument());
    });
  });

  it("supprimer la dernière série arrête le repos de la précédente, qui n'en a plus (#289)", async () => {
    const user = await renderSession();
    await user.click(button(SQUAT_REST));
    await expectAnnounced("Pause de 1:30 lancée");
    await expectSilent(() => user.click(button("Supprimer la série 2 de Squat")));
    expect(screen.queryByRole("button", { name: SQUAT_REST })).not.toBeInTheDocument();
    expect(banner()).not.toBeInTheDocument();
    expect(alarm.cancelAlarm).toHaveBeenCalled();
    // La pause entre exercices prend le relais, mais supprimer une série ne la lance pas.
    expect(button("Lancer la pause")).toBeInTheDocument();
  });

  it("supprimer une série qui laisse le repos en cours à l'écran laisse le chrono tourner", async () => {
    const user = await renderSession({ squatSets: 3 });
    await user.click(button(SQUAT_REST));
    await user.click(button("Supprimer la série 3 de Squat"));
    await settle();
    expect(button(SQUAT_REST)).toBeInTheDocument();
    expect(banner()).toBeInTheDocument();
    expect(alarm.cancelAlarm).not.toHaveBeenCalled();
  });

  it("annuler l'ajout de la pause en cours arrête le chrono", async () => {
    const user = await renderSession({ restAfterFirstSec: 0 });
    await user.click(button("+ Repos"));
    await user.click(await screen.findByRole("button", { name: "Ajouter la pause" }));
    await user.click(await screen.findByRole("button", { name: "Lancer la pause" }));
    expect(banner()).toBeInTheDocument();
    await expectSilent(() => user.click(button("Annuler")));
    expect(banner()).not.toBeInTheDocument();
  });

  it("supprimer puis rendre un autre exercice laisse le chrono tourner", async () => {
    const user = await renderSession();
    await user.click(button(SQUAT_REST));
    await user.click(button("Modifier l'exercice Tirage"));
    await user.click(await screen.findByRole("button", { name: "Supprimer l'exercice" }));
    await user.click(await screen.findByRole("button", { name: "Annuler" }));
    expect(await screen.findByRole("heading", { name: "Tirage" })).toBeInTheDocument();
    expect(banner()).toBeInTheDocument();
  });

  describe("réglage changé pendant le repos de la série 1 (#293)", () => {
    const SET = "Modifier la série 1 de Squat";
    const SET_REST = "Pause après la série 1 de Squat";
    const EXERCISE = "Modifier l'exercice Squat";

    /** Lance le repos de la série 1 de Squat, parmi trois. */
    async function startRest(options: SessionOptions = {}) {
      const user = await renderSession({ squatSets: 3, ...options });
      await user.click(button(SQUAT_REST));
      await waitFor(() => expect(announcements()).not.toEqual([]));
      expect(banner()).toBeInTheDocument();
      return user;
    }

    /** Change un réglage dans la feuille `name`, qui se ferme : ouverte, elle masquerait le bandeau. */
    async function changeInSheet(
      user: UserEvent,
      name: string,
      change: (sheet: ReturnType<typeof within>) => Promise<void>,
    ) {
      await change(within(await openDialog(user, name)));
      await expectNoDialog();
      // La ligne de repos et le bandeau ont pu disparaître : le focus revient quand même au bouton.
      await waitFor(() => expect(button(name)).toHaveFocus());
    }

    const save = (user: UserEvent, sheet: ReturnType<typeof within>) =>
      user.click(sheet.getByRole("button", { name: "Enregistrer" }));

    function expectStopped() {
      expect(screen.queryByRole("button", { name: SQUAT_REST })).not.toBeInTheDocument();
      expect(banner()).not.toBeInTheDocument();
      expect(alarm.cancelAlarm).toHaveBeenCalled();
    }

    function expectRunning() {
      expect(button(SQUAT_REST)).toBeInTheDocument();
      expect(banner()).toBeInTheDocument();
      expect(alarm.cancelAlarm).not.toHaveBeenCalled();
    }

    it("enchaîner la série avec la suivante arrête le chrono", async () => {
      const user = await startRest();
      await expectSilent(() =>
        changeInSheet(user, SET, async (sheet) => {
          await user.click(sheet.getByRole("checkbox", { name: /Enchaîner sans pause/ }));
          await save(user, sheet);
        }),
      );
      expectStopped();
    });

    it("retirer la pause de l'exercice arrête le chrono", async () => {
      const user = await startRest();
      await expectSilent(() =>
        changeInSheet(user, EXERCISE, async (sheet) => {
          await user.click(sheet.getByRole("radio", { name: "Aucune" }));
          await save(user, sheet);
        }),
      );
      expectStopped();
    });

    it("reprendre la pause de l'exercice, qui n'en a pas, arrête le chrono", async () => {
      const user = await startRest({ squatRest: 0, squatSet: { restSec: 60 } });
      await expectSilent(() =>
        changeInSheet(user, SET_REST, (sheet) =>
          user.click(sheet.getByRole("button", { name: "Reprendre la pause de l'exercice" })),
        ),
      );
      expectStopped();
    });

    it("changer la durée de la pause de l'exercice laisse le chrono tourner", async () => {
      const user = await startRest();
      await changeInSheet(user, EXERCISE, async (sheet) => {
        await user.click(sheet.getByRole("radio", { name: "2:00" }));
        await save(user, sheet);
      });
      await settle();
      expectRunning();
    });

    it("changer la durée de la pause de la série laisse le chrono tourner", async () => {
      const user = await startRest();
      await changeInSheet(user, SET_REST, async (sheet) => {
        await user.click(sheet.getByRole("button", { name: "2:00" }));
        await save(user, sheet);
      });
      await settle();
      expectRunning();
    });

    it("retirer la pause de l'exercice laisse tourner celle qui est propre à la série", async () => {
      const user = await startRest({ squatSet: { restSec: 60 } });
      await changeInSheet(user, EXERCISE, async (sheet) => {
        await user.click(sheet.getByRole("radio", { name: "Aucune" }));
        await save(user, sheet);
      });
      await settle();
      expectRunning();
    });
  });
});

describe("déplacement d'une série pendant le repos de la série 1 (#289)", () => {
  /** Lance le repos de la série 1 de Squat, puis ouvre ses séries dans le mode « Réorganiser ». */
  async function reorderDuringRest(squatSets: number) {
    const user = await renderSession({ squatSets });
    await user.click(button(SQUAT_REST));
    const menu = await openMenu(user);
    await user.click(within(menu).getByRole("button", { name: "Réorganiser" }));
    await user.click(await screen.findByRole("button", { name: "Séries de Squat" }));
    expect(banner()).toBeInTheDocument();
    return user;
  }

  it("la descendre en dernière position arrête le chrono et sa sonnerie", async () => {
    const user = await reorderDuringRest(2);
    await user.click(button("Descendre la série 1 de Squat"));
    await settle();
    expect(banner()).not.toBeInTheDocument();
    expect(alarm.cancelAlarm).toHaveBeenCalled();
  });

  it("monter l'autre série devant elle, qui devient la dernière, arrête aussi le chrono", async () => {
    const user = await reorderDuringRest(2);
    await user.click(button("Monter la série 2 de Squat"));
    await settle();
    expect(banner()).not.toBeInTheDocument();
    expect(alarm.cancelAlarm).toHaveBeenCalled();
  });

  it("la déplacer sans qu'elle devienne la dernière laisse le chrono tourner", async () => {
    const user = await reorderDuringRest(3);
    await user.click(button("Descendre la série 1 de Squat"));
    await settle();
    expect(banner()).toBeInTheDocument();
    expect(alarm.cancelAlarm).not.toHaveBeenCalled();
  });
});

describe("fin du repos", () => {
  it("annonce et vibre, sans annuler la sonnerie", async () => {
    const user = await renderSession({ squatRest: 1 });
    await user.click(button(SQUAT_REST));
    await expectAnnounced("Repos terminé");
    expect(vibrate).toHaveBeenCalledExactlyOnceWith([200, 100, 200]);
    expect(alarm.scheduleAlarm).toHaveBeenCalledExactlyOnceWith(1, "classic");
    expect(alarm.cancelAlarm).not.toHaveBeenCalled();
  });

  describe("focus (#295, #297)", () => {
    /** Amène le repos à zéro sans l'attendre, puis laisse passer le déplacement de focus qui suit. */
    async function endRest() {
      const clock = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 10 * 60_000);
      onTestFinished(() => clock.mockRestore());
      await expectAnnounced("Repos terminé");
      await settle();
      expect(banner()).not.toBeInTheDocument();
    }

    const focusBanner = (name = "Pause du chrono") => act(() => bannerButton(name).focus());

    it.each(["Pause du chrono", "Arrêter le chrono"])(
      "sur « %s », il va au repos de la série",
      async (name) => {
        const user = await renderSession();
        await user.click(button(SQUAT_REST));
        focusBanner(name);
        await endRest();
        expect(button(SQUAT_REST)).toHaveFocus();
      },
    );

    it("sur le bandeau, il va à la pause entre exercices", async () => {
      const user = await renderSession();
      await user.click(button("Lancer la pause"));
      focusBanner();
      await endRest();
      expect(button("Modifier la durée de la pause, 2:00")).toHaveFocus();
    });

    it("sur le bandeau en mode « Réorganiser », sans ligne de repos, il va à la barre du bas", async () => {
      const user = await renderSession();
      await user.click(button(SQUAT_REST));
      const done = await enterReorder(user);
      focusBanner();
      await endRest();
      expect(done).toHaveFocus();
    });

    it.each([
      { how: "au clavier, la page défile jusqu'à la ligne", visible: true },
      { how: "au doigt, la page ne saute pas à la ligne", visible: false },
    ])("sur le bandeau, $how", async ({ visible }) => {
      const user = await renderSession();
      await user.click(button(SQUAT_REST));
      focusBanner();
      // jsdom ne sait pas si le focus vient du clavier ou du doigt : on le lui dit.
      const pause = bannerButton("Pause du chrono");
      const matches = pause.matches.bind(pause);
      vi.spyOn(pause, "matches").mockImplementation((selector) =>
        selector === ":focus-visible" ? visible : matches(selector),
      );
      const focus = vi.spyOn(button(SQUAT_REST), "focus");
      await endRest();
      expect(focus).toHaveBeenCalledExactlyOnceWith({ preventScroll: !visible });
    });

    it("dans un champ, il ne bouge pas", async () => {
      const user = await renderSession();
      await user.click(button(SQUAT_REST));
      const reps = screen.getByRole("textbox", { name: "Reps, série 1 de Squat" });
      await user.click(reps);
      await endRest();
      expect(reps).toHaveFocus();
    });

    it("dans une feuille, il ne bouge pas, puis revient au bouton qui l'a ouverte", async () => {
      const user = await renderSession();
      await user.click(button(SQUAT_REST));
      const sheet = await openDialog(user, "Modifier l'exercice Squat");
      const name = within(sheet).getAllByRole("textbox")[0]!;
      await user.click(name);
      await endRest();
      expect(name).toHaveFocus();
      await closeDialog(user);
      await waitFor(() => expect(button("Modifier l'exercice Squat")).toHaveFocus());
    });

    it("sur « Réinitialiser », il y reste : le bouton ne se désactive pas pour le navigateur", async () => {
      const user = await renderSession();
      await user.click(button(SQUAT_REST));
      const reset = button("Réinitialiser le repos après la série 1");
      act(() => reset.focus());
      await endRest();
      expect(reset).toHaveFocus();
      // jsdom laisse le focus sur un bouton `disabled` ; un navigateur le fait tomber sur <body>.
      expect(reset).toBeEnabled();
      expect(reset).toHaveAttribute("aria-disabled", "true");
    });

    it("sur le bandeau du plein écran, il va au repos affiché", async () => {
      const user = await renderSession();
      const dialog = await openDialog(user, "Mode série par série");
      const toggle = within(dialog).getByRole("button", { name: SQUAT_REST });
      await user.click(toggle);
      focusBanner();
      await endRest();
      expect(toggle).toHaveFocus();
    });

    it("sur le bandeau du plein écran, il va au titre si ce repos n'est plus affiché", async () => {
      const user = await renderSession();
      const dialog = await openDialog(user, "Mode série par série");
      await user.click(within(dialog).getByRole("button", { name: SQUAT_REST }));
      await user.click(within(dialog).getByRole("button", { name: "Série suivante" }));
      focusBanner();
      await endRest();
      expect(within(dialog).getByRole("heading", { name: "Série 2 / 3" })).toHaveFocus();
    });

    it("en plein écran, hors du bandeau, il ne bouge pas", async () => {
      const user = await renderSession();
      const dialog = await openDialog(user, "Mode série par série");
      await user.click(within(dialog).getByRole("button", { name: SQUAT_REST }));
      const next = within(dialog).getByRole("button", { name: "Série suivante" });
      act(() => next.focus());
      await endRest();
      expect(next).toHaveFocus();
    });

    it("sur le bandeau, il va à la pause même si une image passe avant le rendu", async () => {
      const user = await renderSession();
      await user.click(button("Lancer la pause"));
      focusBanner();
      vi.stubGlobal("requestAnimationFrame", (draw: FrameRequestCallback) => {
        queueMicrotask(() => draw(0));
        return 0;
      });
      onTestFinished(() => void vi.unstubAllGlobals());
      await endRest();
      expect(button("Modifier la durée de la pause, 2:00")).toHaveFocus();
    });
  });
});

describe("écran allumé pendant le repos", () => {
  async function renderWith(preferences: Partial<Preferences>) {
    const release = vi.fn(() => Promise.resolve());
    const request = vi.fn(() => Promise.resolve({ release }));
    Object.defineProperty(navigator, "wakeLock", { value: { request }, configurable: true });
    await savePreferences(database, { ...DEFAULT_PREFERENCES, ...preferences });
    const user = await renderSession();
    await settle();
    return { user, request, release };
  }

  it("garde l'écran allumé tant que le chrono tourne, pas en pause ni après l'arrêt", async () => {
    const { user, request, release } = await renderWith({ keepScreenAwake: true });
    expect(request).not.toHaveBeenCalled();
    await user.click(button("Lancer la pause"));
    expect(request).toHaveBeenCalledExactlyOnceWith("screen");
    await user.click(bannerButton("Pause du chrono"));
    expect(release).toHaveBeenCalledTimes(1);
    await user.click(bannerButton("Pause du chrono"));
    expect(request).toHaveBeenCalledTimes(2);
    await user.click(bannerButton("Arrêter le chrono"));
    expect(release).toHaveBeenCalledTimes(2);
  });

  it("ne demande rien quand le réglage est éteint", async () => {
    const { user, request } = await renderWith({ keepScreenAwake: false });
    await user.click(button("Lancer la pause"));
    await settle();
    expect(request).not.toHaveBeenCalled();
  });
});
