import "fake-indexeddb/auto";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { createRest, insertRestAfter } from "@/domain/operations";
import type { Workout, WorkoutSet } from "@/domain/workout";
import { repository, setupSessionDatabase } from "@/test/session-database";
import { seedSession } from "@/test/session-fixture";
import { button, closeDialog, expectNoDialog, openDialog } from "@/test/session-screen";
import { WorkoutScreen } from "./workout-screen";

vi.mock("@/lib/repositories/get-workout-repository", () => import("@/test/session-database"));

setupSessionDatabase();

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
    { restAfterFirstSec: 120 },
  );
  await repository.save({ ...seeded, ...changes });
  render(<WorkoutScreen workoutId={seeded.id} repository={repository} />);
  await screen.findByRole("heading", { name: "Squat" });
  return userEvent.setup();
}

const chainCheckbox = (dialog: HTMLElement) =>
  within(dialog).queryByRole("checkbox", { name: /Enchaîner sans pause/ });
/** Le message du bandeau « Annuler ». */
const expectUndo = (message: string) =>
  waitFor(() =>
    expect(button("Annuler").parentElement).toHaveTextContent(new RegExp(`^${message}`)),
  );
const storedSets = async (name = "Squat") => {
  const exercises = (await repository.list())[0]?.items.filter((item) => item.type === "exercise");
  return exercises?.find((exercise) => exercise.exercise.name === name)?.sets ?? [];
};

describe("ajouter une série", () => {
  it("garde l'unité et le nombre d'éléments de la dernière, et s'annule", async () => {
    const user = await renderSession({ set: { unit: "lb", multiplier: 2 } });
    await openDialog(user, /Série\s*: ajouter/);
    await user.click(button("Ajouter la série"));
    await expectUndo("Série ajoutée");
    await waitFor(async () =>
      expect((await storedSets())[2]).toMatchObject({ unit: "lb", multiplier: 2 }),
    );
  });

  it("la première série d'un exercice est en kg, avec un seul élément", async () => {
    const user = await renderSession({ sets: 0 });
    await openDialog(user, /Série\s*: ajouter/);
    await user.click(button("Ajouter la série"));
    await waitFor(async () =>
      expect(await storedSets()).toMatchObject([{ unit: "kg", multiplier: 1 }]),
    );
  });

  it("ne propose d'enchaîner que s'il y a une série avant", async () => {
    const user = await renderSession({ sets: 1 });
    expect(chainCheckbox(await openDialog(user, /Série\s*: ajouter/))).toBeInTheDocument();
    await closeDialog(user);
    await user.click(button("Supprimer la série 1 de Squat"));
    expect(chainCheckbox(await openDialog(user, /Série\s*: ajouter/))).not.toBeInTheDocument();
  });
});

describe("pause après une série", () => {
  const PAUSE = "Pause après la série 1 de Squat";
  const RESET = "Reprendre la pause de l'exercice";
  const selectedDuration = (dialog: HTMLElement) =>
    within(dialog).getByRole("button", { pressed: true });

  it("part de la pause de l'exercice, et son changement s'annule", async () => {
    const user = await renderSession({ restSec: 180 });
    const dialog = await openDialog(user, PAUSE);
    expect(within(dialog).getByRole("heading")).toHaveTextContent("Pause après la série 1");
    expect(selectedDuration(dialog)).toHaveAccessibleName("3:00");
    expect(within(dialog).queryByRole("button", { name: RESET })).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Enregistrer" }));
    await expectUndo("Pause modifiée");
  });

  it("part de sa propre pause, et peut reprendre celle de l'exercice", async () => {
    const user = await renderSession({ restSec: 180, set: { restSec: 60 } });
    const dialog = await openDialog(user, PAUSE);
    expect(selectedDuration(dialog)).toHaveAccessibleName("1:00");
    await user.click(within(dialog).getByRole("button", { name: RESET }));
    await waitFor(async () => expect((await storedSets())[0]?.restSec).toBeUndefined());
    expect((await storedSets())[1]?.restSec).toBe(60);
  });
});

describe("modifier une série", () => {
  it("garde sa propre pause, et s'annule", async () => {
    const user = await renderSession({ set: { restSec: 60 } });
    const dialog = await openDialog(user, "Modifier la série 1 de Squat");
    await user.type(within(dialog).getByRole("textbox", { name: /Variante/ }), "Lente");
    await user.click(within(dialog).getByRole("button", { name: "Enregistrer" }));
    await expectUndo("Série modifiée");
    await waitFor(async () =>
      expect((await storedSets())[0]).toMatchObject({ label: "Lente", restSec: 60 }),
    );
  });

  it("change la série de son exercice, pas celle d'un autre", async () => {
    const user = await renderSession();
    const dialog = await openDialog(user, "Modifier la série 1 de Tirage");
    await user.type(within(dialog).getByRole("textbox", { name: /Variante/ }), "Lente");
    await user.click(within(dialog).getByRole("button", { name: "Enregistrer" }));
    await waitFor(async () =>
      expect(await storedSets("Tirage")).toMatchObject([{ label: "Lente" }]),
    );
    expect((await storedSets())[0]?.label).toBeUndefined();
  });

  it("ne plus l'enchaîner lui rend la pause de l'exercice", async () => {
    const user = await renderSession({ restSec: 90, set: { restSec: 0 } });
    const dialog = await openDialog(user, "Modifier la série 1 de Squat");
    await user.click(chainCheckbox(dialog)!);
    await user.click(within(dialog).getByRole("button", { name: "Enregistrer" }));
    expect(
      await screen.findByRole("group", { name: "Repos après la série 1" }),
    ).toBeInTheDocument();
    await waitFor(async () => expect((await storedSets())[0]?.restSec).toBeUndefined());
  });

  it("la dernière ne s'enchaîne à rien", async () => {
    const user = await renderSession();
    expect(
      chainCheckbox(await openDialog(user, "Modifier la série 2 de Squat")),
    ).not.toBeInTheDocument();
  });
});

describe("modifier un exercice", () => {
  it("coche « 2 éléments chargés » quand toutes ses séries le sont, et s'annule", async () => {
    const user = await renderSession({ set: { multiplier: 2 } });
    const dialog = await openDialog(user, "Modifier l'exercice Squat");
    expect(within(dialog).getByRole("checkbox", { name: /2 éléments chargés/ })).toBeChecked();
    await user.type(within(dialog).getByLabelText(/Nom/), " avant");
    await user.click(within(dialog).getByRole("button", { name: "Enregistrer" }));
    await expectUndo("Exercice modifié");
  });
});

describe("pause entre exercices", () => {
  it("son changement s'annule", async () => {
    const user = await renderSession();
    const dialog = await openDialog(user, "Modifier la durée de la pause, 2:00");
    await user.click(within(dialog).getByRole("button", { name: "3:00" }));
    await user.click(within(dialog).getByRole("button", { name: "Enregistrer" }));
    await expectUndo("Pause modifiée");
  });

  it("change la bonne, quand il y en a plusieurs", async () => {
    const seeded = await seedSession(
      repository,
      ["Squat", "Tirage", "Curl"].map((name) => ({ name, sets: 1 })),
      { restAfterFirstSec: 120 },
    );
    const now = seeded.createdAt;
    const secondRest = createRest({ id: crypto.randomUUID(), now, durationSec: 60 });
    const inserted = insertRestAfter(seeded, seeded.items[2]!.id, secondRest, now);
    if (!inserted.ok) throw new Error("fixture");
    await repository.save(inserted.workout);
    render(<WorkoutScreen workoutId={seeded.id} repository={repository} />);
    await screen.findByRole("heading", { name: "Squat" });
    const user = userEvent.setup();
    const dialog = await openDialog(user, "Modifier la durée de la pause, 1:00");
    await user.click(within(dialog).getByRole("button", { name: "3:00" }));
    await user.click(within(dialog).getByRole("button", { name: "Enregistrer" }));
    await expectNoDialog();
    expect(button("Modifier la durée de la pause, 2:00")).toBeInTheDocument();
    expect(button("Modifier la durée de la pause, 3:00")).toBeInTheDocument();
  });

  it("retirée pendant que sa feuille est ouverte : la feuille se vide, la séance reste", async () => {
    const user = await renderSession();
    await user.click(button("Supprimer la pause"));
    const adding = await openDialog(user, "+ Repos");
    await user.click(within(adding).getByRole("button", { name: "Ajouter la pause" }));
    await expectNoDialog();
    const dialog = await openDialog(user, /^Modifier la durée de la pause/);
    expect(within(dialog).getByRole("heading")).toBeInTheDocument();
    fireEvent.keyDown(document.body, { key: "z", ctrlKey: true });
    await waitFor(() => expect(within(dialog).queryByRole("heading")).not.toBeInTheDocument());
    expect(screen.getByText("Squat")).toBeInTheDocument();
  });

  it("son ajout s'annule", async () => {
    const user = await renderSession();
    await user.click(button("Supprimer la pause"));
    const dialog = await openDialog(user, "+ Repos");
    await user.click(within(dialog).getByRole("button", { name: "Ajouter la pause" }));
    await expectUndo("Pause ajoutée");
  });

  it("sans deuxième exercice, mène à l'ajout d'un exercice", async () => {
    await seedSession(repository, [{ name: "Squat", sets: 1 }]);
    render(<WorkoutScreen workoutId={null} repository={repository} />);
    await screen.findByRole("heading", { name: "Squat" });
    const user = userEvent.setup();
    await openDialog(user, "+ Repos");
    await user.click(button("+ Ajouter un exercice"));
    expect(await screen.findByRole("dialog", { name: "Ajouter un exercice" })).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: /^Squat/ })).toBeInTheDocument();
  });
});

describe("exercice retiré pendant que sa feuille est ouverte", () => {
  it.each(["Modifier l'exercice Curl", "Modifier la série 1 de Curl"])(
    "« %s » : la feuille se vide, la séance reste",
    async (name) => {
      const user = await renderSession();
      await openDialog(user, "+ Exercice");
      await user.type(await screen.findByLabelText("Nom de l'exercice"), "Curl");
      await user.click(await screen.findByRole("button", { name: /Créer « Curl »/ }));
      await user.click(await screen.findByRole("button", { name: "Ajouter à la séance" }));
      await expectNoDialog();
      const dialog = await openDialog(user, name);
      expect(within(dialog).getByRole("heading")).toBeInTheDocument();
      fireEvent.keyDown(document.body, { key: "z", ctrlKey: true });
      await waitFor(() => expect(screen.queryByText("Curl")).not.toBeInTheDocument());
      expect(within(dialog).queryByRole("heading")).not.toBeInTheDocument();
      expect(screen.getByText("Squat")).toBeInTheDocument();
    },
  );
});

describe("renommer", () => {
  it.each([
    { kind: "une séance", changes: {}, edit: /Modifier/, hint: "Séance passée", subject: "Séance" },
    {
      kind: "une routine",
      changes: { template: true as const },
      edit: "Renommer la routine",
      hint: "Routine sans nom",
      subject: "Routine",
    },
  ])(
    "$kind : le nom par défaut en indice, et s'annule",
    async ({ changes, edit, hint, subject }) => {
      const user = await renderSession({ changes });
      const banner = screen.getByRole("banner");
      await user.click(within(banner).getByRole("button", { name: edit }));
      const name = await screen.findByLabelText(/Libellé|Nom de la routine/);
      expect(name).toHaveAttribute("placeholder", hint);
      await user.type(name, "Jambes");
      await user.click(button("Enregistrer"));
      await expectUndo(`${subject} modifiée`);
    },
  );
});
