import "fake-indexeddb/auto";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Workout, WorkoutSet } from "@/domain/workout";
import {
  DexieWorkoutRepository,
  WorkoutDatabase,
} from "@/lib/repositories/dexie-workout-repository";
import { seedSession } from "@/test/session-fixture";
import { WorkoutScreen } from "./workout-screen";

const holder = vi.hoisted(() => ({ database: undefined as unknown }));
vi.mock("@/lib/repositories/get-workout-repository", () => ({
  getWorkoutRepository: () => new DexieWorkoutRepository(holder.database as WorkoutDatabase),
  getWorkoutDatabase: () => holder.database,
}));

let database: WorkoutDatabase;
let repository: DexieWorkoutRepository;

beforeEach(() => {
  database = new WorkoutDatabase(crypto.randomUUID());
  holder.database = database;
  repository = new DexieWorkoutRepository(database);
  window.scrollTo = vi.fn();
});
afterEach(() => {
  cleanup();
  database.close();
});

interface Options {
  sets?: number;
  set?: Partial<WorkoutSet>;
  restSec?: number;
  changes?: Partial<Workout>;
}

/** Squat (2 séries), puis Tirage (1 série) et une pause de 2:00 entre les deux. */
async function renderSession({ sets = 2, set, restSec, changes }: Options = {}) {
  const seeded = await seedSession(
    repository,
    [
      { name: "Squat", sets, set, restSec },
      { name: "Tirage", sets: 1 },
    ],
    { restSec: 120 },
  );
  await repository.save({ ...seeded, ...changes });
  render(<WorkoutScreen workoutId={seeded.id} repository={repository} />);
  await screen.findByRole("heading", { name: "Squat" });
  return userEvent.setup();
}

const button = (name: string | RegExp) => screen.getByRole("button", { name });
async function open(user: UserEvent, name: string | RegExp) {
  await user.click(screen.getAllByRole("button", { name })[0]!);
  return screen.findByRole("dialog");
}
const chain = (dialog: HTMLElement) =>
  within(dialog).queryByRole("checkbox", { name: /Enchaîner sans pause/ });
/** Le message du bandeau « Annuler ». */
const expectUndo = (message: string) =>
  waitFor(() =>
    expect(button("Annuler").parentElement).toHaveTextContent(new RegExp(`^${message}`)),
  );
const storedSets = async () => {
  const squat = (await repository.list())[0]?.items[0];
  return squat?.type === "exercise" ? squat.sets : [];
};

describe("ajouter une série", () => {
  it("garde l'unité et le nombre d'éléments de la dernière, et s'annule", async () => {
    const user = await renderSession({ set: { unit: "lb", multiplier: 2 } });
    await open(user, /Série\s*: ajouter/);
    await user.click(button("Ajouter la série"));
    await expectUndo("Série ajoutée");
    await waitFor(async () =>
      expect((await storedSets())[2]).toMatchObject({ unit: "lb", multiplier: 2 }),
    );
  });

  it("ne propose d'enchaîner que s'il y a une série avant", async () => {
    const user = await renderSession({ sets: 1 });
    expect(chain(await open(user, /Série\s*: ajouter/))).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await user.click(button("Supprimer la série 1 de Squat"));
    expect(chain(await open(user, /Série\s*: ajouter/))).not.toBeInTheDocument();
  });
});

describe("pause après une série", () => {
  const PAUSE = "Pause après la série 1 de Squat";
  const RESET = "Reprendre la pause de l'exercice";
  const pressed = (dialog: HTMLElement) => within(dialog).getByRole("button", { pressed: true });

  it("part de la pause de l'exercice, et son changement s'annule", async () => {
    const user = await renderSession({ restSec: 180 });
    const dialog = await open(user, PAUSE);
    expect(within(dialog).getByRole("heading")).toHaveTextContent("Pause après la série 1");
    expect(pressed(dialog)).toHaveAccessibleName("3:00");
    expect(within(dialog).queryByRole("button", { name: RESET })).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Enregistrer" }));
    await expectUndo("Pause modifiée");
  });

  it("part de sa propre pause, et peut reprendre celle de l'exercice", async () => {
    const user = await renderSession({ restSec: 180, set: { restSec: 60 } });
    const dialog = await open(user, PAUSE);
    expect(pressed(dialog)).toHaveAccessibleName("1:00");
    await user.click(within(dialog).getByRole("button", { name: RESET }));
    await waitFor(async () => expect((await storedSets())[0]?.restSec).toBeUndefined());
    expect((await storedSets())[1]?.restSec).toBe(60);
  });
});

describe("modifier une série", () => {
  it("garde sa propre pause, et s'annule", async () => {
    const user = await renderSession({ set: { restSec: 60 } });
    const dialog = await open(user, "Modifier la série 1 de Squat");
    await user.type(within(dialog).getByRole("textbox", { name: /Variante/ }), "Lente");
    await user.click(within(dialog).getByRole("button", { name: "Enregistrer" }));
    await expectUndo("Série modifiée");
    await waitFor(async () =>
      expect((await storedSets())[0]).toMatchObject({ label: "Lente", restSec: 60 }),
    );
  });

  it("ne plus l'enchaîner lui rend la pause de l'exercice", async () => {
    const user = await renderSession({ restSec: 90, set: { restSec: 0 } });
    const dialog = await open(user, "Modifier la série 1 de Squat");
    await user.click(chain(dialog)!);
    await user.click(within(dialog).getByRole("button", { name: "Enregistrer" }));
    expect(
      await screen.findByRole("group", { name: "Repos après la série 1" }),
    ).toBeInTheDocument();
    await waitFor(async () => expect((await storedSets())[0]?.restSec).toBeUndefined());
  });

  it("la dernière ne s'enchaîne à rien", async () => {
    const user = await renderSession();
    expect(chain(await open(user, "Modifier la série 2 de Squat"))).not.toBeInTheDocument();
  });
});

describe("modifier un exercice", () => {
  it("coche « 2 éléments chargés » quand toutes ses séries le sont, et s'annule", async () => {
    const user = await renderSession({ set: { multiplier: 2 } });
    const dialog = await open(user, "Modifier l'exercice Squat");
    expect(within(dialog).getByRole("checkbox", { name: /2 éléments chargés/ })).toBeChecked();
    await user.type(within(dialog).getByLabelText(/Nom/), " avant");
    await user.click(within(dialog).getByRole("button", { name: "Enregistrer" }));
    await expectUndo("Exercice modifié");
  });
});

describe("pause entre exercices", () => {
  it("son changement s'annule", async () => {
    const user = await renderSession();
    const dialog = await open(user, "Modifier la durée de la pause, 2:00");
    await user.click(within(dialog).getByRole("button", { name: "3:00" }));
    await user.click(within(dialog).getByRole("button", { name: "Enregistrer" }));
    await expectUndo("Pause modifiée");
  });

  it("son ajout s'annule", async () => {
    const user = await renderSession();
    await user.click(button("Supprimer la pause"));
    const dialog = await open(user, "+ Repos");
    await user.click(within(dialog).getByRole("button", { name: "Ajouter la pause" }));
    await expectUndo("Pause ajoutée");
  });

  it("sans deuxième exercice, mène à l'ajout d'un exercice", async () => {
    await seedSession(repository, [{ name: "Squat", sets: 1 }]);
    render(<WorkoutScreen workoutId={null} repository={repository} />);
    await screen.findByRole("heading", { name: "Squat" });
    const user = userEvent.setup();
    await open(user, "+ Repos");
    await user.click(button("+ Ajouter un exercice"));
    expect(await screen.findByRole("dialog", { name: "Ajouter un exercice" })).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: /^Squat/ })).toBeInTheDocument();
  });
});

describe("renommer", () => {
  it.each([
    { kind: "une séance", changes: {}, edit: /Modifier/, hint: "Séance passée", done: "Séance" },
    {
      kind: "une routine",
      changes: { template: true as const },
      edit: "Renommer la routine",
      hint: "Routine sans nom",
      done: "Routine",
    },
  ])("$kind : le nom par défaut en indice, et s'annule", async ({ changes, edit, hint, done }) => {
    const user = await renderSession({ changes });
    const banner = screen.getByRole("banner");
    await user.click(within(banner).getByRole("button", { name: edit }));
    const name = await screen.findByLabelText(/Libellé|Nom de la routine/);
    expect(name).toHaveAttribute("placeholder", hint);
    await user.type(name, "Jambes");
    await user.click(button("Enregistrer"));
    await expectUndo(`${done} modifiée`);
  });
});
