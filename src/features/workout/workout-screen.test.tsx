import "fake-indexeddb/auto";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  addExercise,
  createExercise,
  createRest,
  createSet,
  createTemplate,
  createWorkout,
  insertRestAfter,
} from "@/domain/operations";
import type { Workout } from "@/domain/workout";
import { toLocalDate } from "@/lib/format";
import {
  DexieWorkoutRepository,
  WorkoutDatabase,
} from "@/lib/repositories/dexie-workout-repository";
import { APP_DEFAULTS, createLibraryExercise } from "@/domain/exercise-library";
import { DEFAULT_PREFERENCES } from "@/domain/preferences";
import {
  saveEquipment,
  saveGlobalDefaults,
  saveLibraryExercise,
} from "@/lib/exercise-library/exercise-library-store";
import { savePreferences } from "@/lib/preferences/preferences-store";
import { a11yViolations } from "@/test/a11y";
import { WorkoutScreen } from "./workout-screen";

const alarm = vi.hoisted(() => ({ scheduleAlarm: vi.fn(), cancelAlarm: vi.fn() }));
vi.mock("@/lib/audio/rest-alarm", () => alarm);

const holder = vi.hoisted(() => ({
  repository: undefined as unknown,
  database: undefined as unknown,
}));
vi.mock("@/lib/repositories/get-workout-repository", () => ({
  getWorkoutRepository: () => holder.repository,
  getWorkoutDatabase: () => holder.database,
}));

const T = "2026-10-07T12:00:00.000Z";
const databases: WorkoutDatabase[] = [];
let repository: DexieWorkoutRepository;

beforeEach(() => {
  const db = new WorkoutDatabase(crypto.randomUUID());
  databases.push(db);
  repository = new DexieWorkoutRepository(db);
  holder.repository = repository;
  holder.database = db;
  window.scrollTo = vi.fn();
  alarm.scheduleAlarm.mockClear();
  alarm.cancelAlarm.mockClear();
});
afterEach(() => {
  for (const db of databases.splice(0)) db.close();
});

const today = () => toLocalDate(new Date());

/** Séance du jour : Squat (2 séries), pause de 2:00, Tirage (1 série). */
async function seedToday(): Promise<Workout> {
  const squat = createExercise({
    id: crypto.randomUUID(),
    now: T,
    exercise: { name: "Squat", equipment: "Barre" },
    sets: [
      createSet(crypto.randomUUID(), { reps: 5, weight: 100 }),
      createSet(crypto.randomUUID(), { reps: 5, weight: 100 }),
    ],
  });
  const row = createExercise({
    id: crypto.randomUUID(),
    now: T,
    exercise: { name: "Tirage" },
    sets: [createSet(crypto.randomUUID(), { reps: 10, weight: 45 })],
  });
  let result = addExercise(
    createWorkout({ id: crypto.randomUUID(), date: today(), now: T }),
    squat,
    T,
  );
  if (!result.ok) throw new Error("fixture");
  result = addExercise(result.workout, row, T);
  if (!result.ok) throw new Error("fixture");
  result = insertRestAfter(
    result.workout,
    squat.id,
    createRest({ id: crypto.randomUUID(), now: T, durationSec: 120 }),
    T,
  );
  if (!result.ok) throw new Error("fixture");
  await repository.save(result.workout);
  return result.workout;
}

const stored = async () => (await repository.list())[0];
const sheet = () => screen.findByRole("dialog");

async function renderToday() {
  const user = userEvent.setup();
  render(<WorkoutScreen workoutId={null} />);
  return user;
}

describe("séance vide", () => {
  it("invite à ajouter un exercice et n'enregistre rien tant qu'on ne change rien", async () => {
    await renderToday();
    expect(await screen.findByText("Aucun exercice")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Séance du jour" })).toBeInTheDocument();
    expect(await repository.list()).toEqual([]);
  });

  it("crée un exercice depuis « + Exercice » et l'enregistre", async () => {
    const user = await renderToday();
    await screen.findByText("Aucun exercice");
    await user.click(screen.getByRole("button", { name: "+ Exercice" }));
    const dialog = await sheet();
    await user.type(within(dialog).getByLabelText("Nom de l'exercice"), "Développé couché");
    await user.click(within(dialog).getByRole("button", { name: /Créer « Développé couché »/ }));
    await user.click(await screen.findByRole("radio", { name: "Haltère" }));
    await user.click(screen.getByRole("button", { name: "Ajouter à la séance" }));

    expect(
      await screen.findByRole("heading", { level: 2, name: "Développé couché" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Haltère")).toBeInTheDocument();
    await waitFor(async () => {
      const workout = await stored();
      expect(workout?.items).toHaveLength(1);
      expect(workout?.items[0]).toMatchObject({
        exercise: { name: "Développé couché", equipment: "Haltère" },
      });
    });
  });

  it("ajoute un exercice de la bibliothèque avec ses réglages, sur ceux par défaut", async () => {
    const db = holder.database as WorkoutDatabase;
    await saveGlobalDefaults(db, { ...APP_DEFAULTS, reps: 10, weight: 30, restSec: 90 });
    await saveLibraryExercise(
      db,
      createLibraryExercise({
        id: crypto.randomUUID(),
        now: T,
        name: "Élévation latérale",
        defaults: { weight: 6, doubled: true, unilateral: true },
      }),
    );
    const user = await renderToday();
    await screen.findByText("Aucun exercice");
    await user.click(screen.getByRole("button", { name: "+ Exercice" }));
    await user.click(await screen.findByRole("button", { name: /^Élévation latérale/ }));

    expect(
      await screen.findByRole("heading", { level: 2, name: "Élévation latérale" }),
    ).toBeInTheDocument();
    await waitFor(async () => {
      const first = (await stored())?.items[0];
      expect(first?.type === "exercise" && first).toMatchObject({
        exercise: { name: "Élévation latérale", restSec: 90, unilateral: true },
        sets: [{ reps: 10, weight: 6, unit: "kg", multiplier: 2 }],
      });
    });
  });

  it("préremplit le formulaire d'un nouvel exercice avec les réglages globaux", async () => {
    const db = holder.database as WorkoutDatabase;
    await saveGlobalDefaults(db, { ...APP_DEFAULTS, unit: "lb", reps: 12, doubled: true });
    const user = await renderToday();
    await screen.findByText("Aucun exercice");
    await user.click(screen.getByRole("button", { name: "+ Exercice" }));
    await user.type(await screen.findByLabelText("Nom de l'exercice"), "Curl");
    await user.click(screen.getByRole("button", { name: /Créer « Curl »/ }));
    expect(await screen.findByRole("checkbox", { name: /2 éléments chargés/ })).toBeChecked();
    // Plus de pas du poids à régler (ADR 0046).
    expect(screen.queryByRole("group", { name: /Pas du poids/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Ajouter à la séance" }));

    await waitFor(async () => {
      const first = (await stored())?.items[0];
      expect(first?.type === "exercise" && first.sets).toMatchObject([
        { reps: 12, unit: "lb", multiplier: 2 },
      ]);
    });
  });

  it("ne propose que le matériel de l'utilisateur dans un nouvel exercice", async () => {
    await saveEquipment(holder.database as WorkoutDatabase, ["Barre", "Landmine"]);
    const user = await renderToday();
    await screen.findByText("Aucun exercice");
    await user.click(screen.getByRole("button", { name: "+ Exercice" }));
    await user.type(await screen.findByLabelText("Nom de l'exercice"), "Curl");
    await user.click(screen.getByRole("button", { name: /Créer « Curl »/ }));
    expect(await screen.findByRole("radio", { name: "Landmine" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Barre" })).toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: "Haltère" })).not.toBeInTheDocument();
  });

  it("ajoute les variantes d'un exercice une à une, sans fermer la feuille", async () => {
    await saveLibraryExercise(
      holder.database as WorkoutDatabase,
      createLibraryExercise({
        id: crypto.randomUUID(),
        now: T,
        name: "Chest fly",
        equipment: "Poulie",
        variants: [
          { id: "v1", name: "Haute", cablePosition: 15, reps: 12, weight: 10 },
          { id: "v2", name: "Basse", cablePosition: 3 },
        ],
      }),
    );
    const user = await renderToday();
    await screen.findByText("Aucun exercice");
    await user.click(screen.getByRole("button", { name: "+ Exercice" }));
    await user.click(
      await screen.findByRole("button", { name: "Ajouter la variante Haute de Chest fly" }),
    );
    await user.click(
      screen.getByRole("button", { name: "Ajouter la variante Basse de Chest fly" }),
    );

    // La feuille reste ouverte et annonce l'ajout.
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await waitFor(async () => {
      const items = (await stored())?.items ?? [];
      expect(items).toHaveLength(1);
      const first = items[0];
      expect(first?.type === "exercise" && first.sets).toMatchObject([
        { label: "Haute", cablePositions: [15], reps: 12, weight: 10 },
        { label: "Basse", cablePositions: [3], reps: 8 },
      ]);
    });
  });

  it("un exercice supprimé de la bibliothèque ne revient pas dans « + Exercice »", async () => {
    const db = holder.database as WorkoutDatabase;
    await saveLibraryExercise(db, {
      ...createLibraryExercise({ id: crypto.randomUUID(), now: T, name: "Dips" }),
      deletedAt: T,
    });
    const user = await renderToday();
    await screen.findByText("Aucun exercice");
    await user.click(screen.getByRole("button", { name: "+ Exercice" }));
    await screen.findByText("Aucun exercice enregistré pour le moment.");
    expect(screen.queryByRole("button", { name: /^Dips/ })).not.toBeInTheDocument();
  });

  it("refuse un nom vide et le dit, sans créer d'exercice", async () => {
    const user = await renderToday();
    await screen.findByText("Aucun exercice");
    await user.click(screen.getByRole("button", { name: "+ Exercice" }));
    await user.type(await screen.findByLabelText("Nom de l'exercice"), "Squat");
    await user.click(screen.getByRole("button", { name: /Créer « Squat »/ }));
    const name = await screen.findByLabelText(/Nom/);
    await user.clear(name);
    await user.click(screen.getByRole("button", { name: "Ajouter à la séance" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Donne un nom à l'exercice.");
    expect(name).toHaveAttribute("aria-invalid", "true");
    expect(await repository.list()).toEqual([]);
  });

  it("ajoute un exercice du catalogue avec d'autres réglages, formulaire prérempli (#80)", async () => {
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    await user.click(screen.getByRole("button", { name: "+ Exercice" }));
    const dialog = await sheet();
    await user.click(
      await within(dialog).findByRole("button", { name: "Ajouter Squat avec d'autres réglages" }),
    );

    const form = await screen.findByRole("dialog", { name: "Ajouter avec d'autres réglages" });
    expect(within(form).getByLabelText(/Nom/)).toHaveValue("Squat");
    expect(within(form).getByRole("radio", { name: "Barre" })).toBeChecked();
    await user.click(within(form).getByRole("radio", { name: "1:30" }));
    await user.click(within(form).getByRole("button", { name: "Ajouter à la séance" }));

    await waitFor(async () => {
      const squats = ((await stored())?.items ?? []).filter(
        (item) => item.type === "exercise" && item.exercise.name === "Squat",
      );
      expect(squats).toHaveLength(2);
      expect(squats[1]).toMatchObject({ exercise: { restSec: 90 } });
      expect(squats[0]).not.toMatchObject({ exercise: { restSec: 90 } });
    });
  });

  it("reprend un exercice déjà fait à 2 éléments directement en ×2, sans recocher l'option", async () => {
    const earlier = createWorkout({
      id: crypto.randomUUID(),
      date: "2026-09-30",
      now: T,
    });
    const curl = createExercise({
      id: crypto.randomUUID(),
      now: T,
      exercise: { name: "Curl", equipment: "Haltère" },
      sets: [createSet(crypto.randomUUID(), { multiplier: 2, weight: 12 })],
    });
    const added = addExercise(earlier, curl, T);
    if (!added.ok) throw new Error("fixture");
    await repository.save({ ...added.workout, endedAt: T });
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    await user.click(screen.getByRole("button", { name: "+ Exercice" }));
    const dialog = await sheet();
    await user.type(within(dialog).getByLabelText("Nom de l'exercice"), "curl");
    await user.click(await within(dialog).findByRole("button", { name: /^Curl/ }));

    await waitFor(async () => {
      const added = (await stored())?.items.find(
        (item) => item.type === "exercise" && item.exercise.name === "Curl",
      );
      expect(added?.type === "exercise" ? added.sets.map((s) => s.multiplier) : []).toEqual([2]);
      // Le réglage reste porté par les séries : la fiche de l'exercice n'en garde pas la trace.
      expect(added?.type === "exercise" ? added.exercise : null).toEqual({
        name: "Curl",
        equipment: "Haltère",
      });
    });
    expect(screen.getByText("×2")).toBeInTheDocument();
  });

  it("préremplit « 2 éléments chargés » quand on règle un exercice déjà fait à 2 éléments", async () => {
    const earlier = createWorkout({ id: crypto.randomUUID(), date: "2026-09-30", now: T });
    const curl = createExercise({
      id: crypto.randomUUID(),
      now: T,
      exercise: { name: "Curl" },
      sets: [createSet(crypto.randomUUID(), { multiplier: 2 })],
    });
    const added = addExercise(earlier, curl, T);
    if (!added.ok) throw new Error("fixture");
    await repository.save({ ...added.workout, endedAt: T });
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    await user.click(screen.getByRole("button", { name: "+ Exercice" }));
    const dialog = await sheet();
    await user.click(
      await within(dialog).findByRole("button", { name: "Ajouter Curl avec d'autres réglages" }),
    );
    expect(
      await within(dialog).findByRole("checkbox", { name: /2 éléments chargés/ }),
    ).toBeChecked();
  });

  it("propose les exercices déjà saisis et en ajoute un en un geste", async () => {
    const earlier = await seedToday();
    await repository.save({ ...earlier, id: crypto.randomUUID(), date: "2026-09-30", endedAt: T });
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    await user.click(screen.getByRole("button", { name: "+ Exercice" }));
    const dialog = await sheet();
    await user.type(within(dialog).getByLabelText("Nom de l'exercice"), "souleve");
    expect(await within(dialog).findByText("Aucun exercice trouvé")).toBeInTheDocument();

    await user.clear(within(dialog).getByLabelText("Nom de l'exercice"));
    await user.type(within(dialog).getByLabelText("Nom de l'exercice"), "tirag");
    await user.click(await within(dialog).findByRole("button", { name: "Tirage" }));
    await waitFor(async () =>
      expect((await stored())?.items.filter((i) => i.type === "exercise")).toHaveLength(3),
    );
  });
});

describe("séries", () => {
  it("saisit répétitions et poids au clavier, la virgule comprise", async () => {
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    const reps = screen.getByRole("textbox", { name: "Reps, série 1 de Squat" });
    const weight = screen.getByRole("textbox", { name: "Poids kg, série 1 de Squat" });
    expect(reps).toHaveAttribute("inputmode", "numeric");
    expect(weight).toHaveAttribute("inputmode", "decimal");
    // La valeur est sélectionnée au focus : la frappe la remplace.
    await user.click(reps);
    await user.keyboard("6");
    await user.click(weight);
    await user.keyboard("97,5");
    expect(reps).toHaveValue("6");
    expect(weight).toHaveValue("97,5");
    await waitFor(async () => {
      const first = (await stored())?.items[0];
      expect(first?.type === "exercise" && first.sets[0]).toMatchObject({ reps: 6, weight: 97.5 });
    });
  });

  it("ne laisse taper que des chiffres, et garde un champ vidé avec son message", async () => {
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    const reps = screen.getByRole("textbox", { name: "Reps, série 1 de Squat" });
    await user.click(reps);
    // Lettre et virgule refusées dans un entier : il reste « 12 ».
    await user.keyboard("1a,2");
    expect(reps).toHaveValue("12");
    await waitFor(async () => {
      const first = (await stored())?.items[0];
      expect(first?.type === "exercise" && first.sets[0]?.reps).toBe(12);
    });
    await user.clear(reps);
    await user.tab();
    expect(reps).toHaveValue("");
    expect(reps).toHaveAttribute("aria-invalid", "true");
    expect(reps).toHaveAccessibleDescription("Saisis un nombre entier, 0 ou plus.");
    // La série garde sa dernière valeur valide.
    const first = (await stored())?.items[0];
    expect(first?.type === "exercise" && first.sets[0]?.reps).toBe(12);
  });

  it("valide une série et compte les séries validées", async () => {
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    const check = screen.getByRole("button", { name: "Valider la série 1 de Squat" });
    expect(check).toHaveAttribute("aria-pressed", "false");
    await user.click(check);
    expect(check).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("banner")).toHaveTextContent("1 série validée");
    await user.click(check);
    expect(screen.getByRole("banner")).toHaveTextContent("0 série validée");
  });

  it("« Dupliquer » ajoute une copie non cochée de la série, juste après elle", async () => {
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    await user.click(screen.getByRole("button", { name: "Valider la série 2 de Squat" }));
    await user.click(screen.getByRole("button", { name: "Dupliquer la série 2 de Squat" }));

    expect(screen.getByRole("button", { name: "Valider la série 3 de Squat" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(screen.getByRole("textbox", { name: "Poids kg, série 3 de Squat" })).toHaveValue("100");
  });

  it("supprime une série par son bouton, puis l'annule", async () => {
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    await user.click(screen.getByRole("button", { name: "Supprimer la série 2 de Squat" }));

    expect(
      screen.queryByRole("button", { name: "Valider la série 2 de Squat" }),
    ).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /Valider la série/ })).toHaveLength(2);
    expect(screen.getByText("Série supprimée")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Annuler" }));
    expect(screen.getAllByRole("button", { name: /Valider la série/ })).toHaveLength(3);
    await waitFor(async () => {
      const first = (await stored())?.items[0];
      expect(first?.type === "exercise" && first.sets).toHaveLength(2);
    });
  });

  it("duplique une série à sa suite depuis ses actions", async () => {
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    await user.click(screen.getByRole("button", { name: "Dupliquer la série 1 de Squat" }));
    expect(screen.getAllByRole("button", { name: /Valider la série/ })).toHaveLength(4);
  });
});

describe("exercices et pauses", () => {
  it("supprimer un exercice retire aussi sa pause voisine, et l'annulation les rend", async () => {
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    expect(
      screen.getByRole("button", { name: /Modifier la durée de la pause, 2:00/ }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Modifier l\'exercice Squat" }));
    await user.click(await screen.findByRole("button", { name: "Supprimer l\'exercice" }));
    expect(screen.queryByRole("heading", { name: "Squat" })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Modifier la durée de la pause/ }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Annuler" }));
    expect(screen.getByRole("heading", { name: "Squat" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Modifier la durée de la pause, 2:00/ }),
    ).toBeInTheDocument();
  });

  it("modifie le nom, l'équipement et la description d'un exercice", async () => {
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    await user.click(screen.getByRole("button", { name: "Modifier l\'exercice Squat" }));

    const name = await screen.findByLabelText(/Nom/);
    expect(name).toHaveValue("Squat");
    expect(screen.getByRole("radio", { name: "Barre" })).toBeChecked();
    await user.clear(name);
    await user.type(name, "Squat avant");
    await user.click(screen.getByRole("radio", { name: "Machine" }));
    await user.type(screen.getByLabelText(/Description/), "Coudes hauts");
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));

    expect(await screen.findByRole("heading", { name: "Squat avant" })).toBeInTheDocument();
    expect(screen.getByText("Machine")).toBeInTheDocument();
    expect(screen.getByText("Coudes hauts")).toBeInTheDocument();
  });

  it("saisit une micro-charge directement, sans régler de pas", async () => {
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    await user.click(screen.getByRole("textbox", { name: "Poids kg, série 1 de Squat" }));
    await user.keyboard("101,25");
    await waitFor(async () => {
      const first = (await stored())?.items[0];
      expect(first?.type === "exercise" && first.sets[0]?.weight).toBe(101.25);
    });
  });

  it("lance la pause de l'exercice en validant une série, sauf la dernière", async () => {
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    await user.click(screen.getByRole("button", { name: "Modifier l\'exercice Squat" }));
    await user.click(await screen.findByRole("radio", { name: "1:30" }));
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect(await screen.findByText("Pause entre séries : 1:30")).toBeInTheDocument();

    const rest = screen.getByRole("group", { name: "Repos après la série 1" });
    const toggle = within(rest).getByRole("button", { name: "Chrono du repos après la série 1" });
    // Le repos est visible avant toute validation, sans chrono lancé.
    expect(rest).toHaveTextContent("1:30");
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    expect(within(rest).getByRole("button", { name: /Réinitialiser le repos/ })).toHaveAttribute(
      "aria-disabled",
      "true",
    );

    await user.click(screen.getByRole("button", { name: "Valider la série 1 de Squat" }));
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(rest).toHaveTextContent("En cours");

    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    expect(rest).toHaveTextContent("En pause");

    await user.click(toggle);
    expect(rest).toHaveTextContent("En cours");

    await user.click(within(rest).getByRole("button", { name: /Réinitialiser le repos/ }));
    expect(rest).toHaveTextContent("1:30");
    expect(rest).not.toHaveTextContent("En cours");
    // Le focus passe au bouton du chrono, prêt à relancer (WCAG 2.4.3).
    expect(toggle).toHaveFocus();

    // Après la dernière série, la pause entre exercices prend le relais : pas de repos ici.
    expect(screen.queryByRole("group", { name: "Repos après la série 2" })).not.toBeInTheDocument();
  });

  it("valider la dernière série lance la pause entre exercices qui suit, la dévalider l'arrête", async () => {
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });

    // Une série du milieu, sans pause réglée : rien ne démarre.
    await user.click(screen.getByRole("button", { name: "Valider la série 1 de Squat" }));
    expect(screen.queryByRole("region", { name: "Chrono de repos" })).not.toBeInTheDocument();

    // La dernière série lance la pause de 2:00 placée entre Squat et Tirage.
    await user.click(screen.getByRole("button", { name: "Valider la série 2 de Squat" }));
    const banner = await screen.findByRole("region", { name: "Chrono de repos" });
    expect(within(banner).getByRole("timer")).toHaveTextContent("2:00");
    expect(screen.getByRole("button", { name: /^Stop/ })).toBeInTheDocument();
    expect(await screen.findByText("Pause de 2:00 lancée")).toBeInTheDocument();

    // La dévalider coupe ce chrono.
    await user.click(screen.getByRole("button", { name: "Valider la série 2 de Squat" }));
    await waitFor(() =>
      expect(screen.queryByRole("region", { name: "Chrono de repos" })).not.toBeInTheDocument(),
    );
  });

  it("ne lance rien après la dernière série du dernier exercice, ni sans pause entre exercices", async () => {
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Tirage" });
    await user.click(screen.getByRole("button", { name: "Valider la série 1 de Tirage" }));
    expect(screen.queryByRole("region", { name: "Chrono de repos" })).not.toBeInTheDocument();
  });

  it("valider la dernière série ne relance pas un chrono déjà actif", async () => {
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    // Un chrono tourne déjà : celui de la pause entre exercices, lancé à la main.
    await user.click(screen.getByRole("button", { name: "Lancer la pause" }));
    const banner = await screen.findByRole("region", { name: "Chrono de repos" });
    await user.click(within(banner).getByRole("button", { name: /Pause du chrono/ }));
    expect(within(banner).getByText("En pause")).toBeInTheDocument();

    // Valider la dernière série cible la même pause : le chrono en pause reste en pause.
    await user.click(screen.getByRole("button", { name: "Valider la série 2 de Squat" }));
    expect(within(banner).getByText("En pause")).toBeInTheDocument();
    expect(screen.queryByText("Pause de 2:00 lancée")).not.toBeInTheDocument();
  });

  it("valider une autre série ne relance pas le chrono déjà en route", async () => {
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    await user.click(screen.getByRole("button", { name: "Modifier l'exercice Squat" }));
    await user.click(await screen.findByRole("radio", { name: "1:30" }));
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));
    await screen.findByText("Pause entre séries : 1:30");
    await user.click(screen.getByRole("button", { name: "Dupliquer la série 2 de Squat" }));

    await user.click(screen.getByRole("button", { name: "Valider la série 1 de Squat" }));
    const first = screen.getByRole("group", { name: "Repos après la série 1" });
    expect(first).toHaveTextContent("En cours");

    await user.click(screen.getByRole("button", { name: "Valider la série 2 de Squat" }));
    expect(first).toHaveTextContent("En cours");
    expect(screen.getByRole("group", { name: "Repos après la série 2" })).not.toHaveTextContent(
      "En cours",
    );
  });

  it("règle la pause d'une seule série, qui l'emporte sur celle de l'exercice", async () => {
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    await user.click(screen.getByRole("button", { name: "Pause après la série 1 de Squat" }));
    const dialog = await sheet();
    await user.click(within(dialog).getByRole("button", { name: "Ajouter 15 secondes" }));
    await user.click(within(dialog).getByRole("button", { name: "Enregistrer" }));

    expect(screen.getByRole("group", { name: "Repos après la série 1" })).toHaveTextContent("1:45");
    await waitFor(async () => {
      const first = (await stored())?.items[0];
      expect(first?.type === "exercise" && first.sets[0]?.restSec).toBe(105);
    });
  });

  it("saisit un dropset : variante libellée, enchaînée sans pause avec la suivante", async () => {
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    await user.click(screen.getByRole("button", { name: "Modifier l'exercice Squat" }));
    await user.click(await screen.findByRole("radio", { name: "1:30" }));
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));
    await screen.findByText("Pause entre séries : 1:30");
    expect(screen.getByRole("group", { name: "Repos après la série 1" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Modifier la série 1 de Squat" }));
    const dialog = await sheet();
    await user.type(within(dialog).getByRole("textbox", { name: /Variante/ }), "Haltères alternés");
    await user.click(
      within(dialog).getByRole("checkbox", { name: /Enchaîner sans pause avec la série suivante/ }),
    );
    await user.click(within(dialog).getByRole("button", { name: "Enregistrer" }));

    expect(await screen.findByText("Haltères alternés")).toBeInTheDocument();
    expect(screen.getByText(/Enchaînée sans pause/)).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Repos après la série 1" })).not.toBeInTheDocument();
    await waitFor(async () => {
      const first = (await stored())?.items[0];
      expect(first?.type === "exercise" && first.sets[0]).toMatchObject({
        label: "Haltères alternés",
        restSec: 0,
      });
    });
  });

  it("« + Série » ouvre le formulaire : reps, poids et variante réglés dès l'ajout", async () => {
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    await user.click(
      screen.getAllByRole("button", { name: /Série\s*: ajouter/ })[0] as HTMLElement,
    );
    const dialog = await sheet();
    // Les mêmes libellés que la ligne de série (WCAG 3.2.4).
    expect(within(dialog).getByRole("textbox", { name: "Reps" })).toHaveValue("5");
    await user.click(within(dialog).getByRole("textbox", { name: "Poids kg" }));
    await user.keyboard("97,5");
    await user.type(within(dialog).getByRole("textbox", { name: /Variante/ }), "Haltères alternés");
    await user.click(
      within(dialog).getByRole("checkbox", {
        name: /Enchaîner sans pause après la série précédente/,
      }),
    );
    await user.click(within(dialog).getByRole("button", { name: "Ajouter la série" }));

    expect(screen.getByRole("button", { name: "Valider la série 3 de Squat" })).toBeInTheDocument();
    expect(await screen.findByText("Haltères alternés")).toBeInTheDocument();
    await waitFor(async () => {
      const first = (await stored())?.items[0];
      if (first?.type !== "exercise") throw new Error("exercice attendu");
      expect(first.sets).toHaveLength(3);
      expect(first.sets[1]?.restSec).toBe(0);
      expect(first.sets[2]).toMatchObject({ reps: 5, weight: 97.5, label: "Haltères alternés" });
    });
  });

  it("charge 2 éléments : poids par élément et total affiché", async () => {
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    await user.click(screen.getByRole("button", { name: "Modifier l'exercice Squat" }));
    await user.click(await screen.findByRole("checkbox", { name: /2 éléments chargés/ }));
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect(await screen.findByText("Poids noté par élément, 2 chargés")).toBeInTheDocument();
    expect(screen.getAllByText("200")).toHaveLength(2);
    expect(screen.getByRole("textbox", { name: "Poids kg, série 1 de Squat" })).toHaveValue("100");
    await waitFor(async () => {
      const first = (await stored())?.items[0];
      expect(first?.type === "exercise" && first.sets.map((s) => s.multiplier)).toEqual([2, 2]);
    });
  });

  it("compte double les séries d'un exercice unilatéral", async () => {
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    await user.click(screen.getByRole("button", { name: "Valider la série 1 de Squat" }));
    expect(screen.getByRole("banner")).toHaveTextContent("1 série validée");

    await user.click(screen.getByRole("button", { name: "Modifier l\'exercice Squat" }));
    await user.click(await screen.findByRole("checkbox", { name: /Exercice unilatéral/ }));
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));

    expect(await screen.findByText(/Unilatéral : chaque série/)).toBeInTheDocument();
    expect(screen.getByRole("banner")).toHaveTextContent("2 séries validées");
    await waitFor(async () => {
      const first = (await stored())?.items[0];
      expect(first?.type === "exercise" && first.exercise.unilateral).toBe(true);
    });
  });

  it("règle et affiche la position de la poulie, une seule par exercice", async () => {
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    await user.click(screen.getByRole("button", { name: "Modifier l\'exercice Squat" }));
    expect(screen.queryByRole("group", { name: /Position de la poulie/ })).not.toBeInTheDocument();
    await user.click(await screen.findByRole("radio", { name: "Poulie" }));
    expect(screen.queryByRole("checkbox", { name: /Deux poulies/ })).not.toBeInTheDocument();
    const plus = screen.getByRole("button", { name: "Position de la poulie : plus" });
    for (let i = 0; i < 7; i++) await user.click(plus);
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));

    expect(await screen.findByText(/Poulie :/)).toHaveTextContent("Poulie : 7");
    await waitFor(async () => {
      const first = (await stored())?.items[0];
      expect(first?.type === "exercise" && first.exercise).toMatchObject({
        cablePositions: [7],
      });
    });
  });

  it("saisit le cran de poulie au clavier ; vidé, l'exercice n'a plus de réglage", async () => {
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    await user.click(screen.getByRole("button", { name: "Modifier l'exercice Squat" }));
    await user.click(await screen.findByRole("radio", { name: "Poulie" }));
    const field = screen.getByRole("textbox", { name: /Position de la poulie/ });
    expect(field).toHaveAttribute("inputmode", "numeric");
    await user.type(field, "12");
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect(await screen.findByText(/Poulie :/)).toHaveTextContent("Poulie : 12");

    await user.click(screen.getByRole("button", { name: "Modifier l'exercice Squat" }));
    const again = await screen.findByRole("textbox", { name: /Position de la poulie/ });
    expect(again).toHaveValue("12");
    await user.clear(again);
    expect(again).toHaveAccessibleDescription("Vide : pas de réglage");
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));
    await waitFor(async () => {
      const first = (await stored())?.items[0];
      expect(first?.type === "exercise" && first.exercise.cablePositions).toBeUndefined();
    });
    expect(screen.queryByText(/Poulie :/)).not.toBeInTheDocument();
  });

  it("n'enregistre pas l'exercice tant que le cran de poulie est invalide", async () => {
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    await user.click(screen.getByRole("button", { name: "Modifier l'exercice Squat" }));
    await user.click(await screen.findByRole("radio", { name: "Poulie" }));
    const field = screen.getByRole("textbox", { name: /Position de la poulie/ });
    await user.type(field, "0");
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await waitFor(() => expect(field).toHaveFocus());
    expect(field).toHaveAccessibleDescription(/Saisis un nombre entier, 1 ou plus\./);
  });

  it("ramène le focus au cran invalide, pas au nom corrigé qui garde son ancien message", async () => {
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    await user.click(screen.getByRole("button", { name: "Modifier l'exercice Squat" }));
    const name = await screen.findByLabelText(/^Nom/);
    await user.clear(name);
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect(await screen.findByText("Donne un nom à l'exercice.")).toBeInTheDocument();
    await user.type(name, "Squat");
    // Corrigé, le nom n'est plus signalé.
    expect(screen.queryByText("Donne un nom à l'exercice.")).not.toBeInTheDocument();
    expect(name).not.toHaveAttribute("aria-invalid", "true");
    await user.click(screen.getByRole("radio", { name: "Poulie" }));
    const cable = screen.getByRole("textbox", { name: /Position de la poulie/ });
    await user.type(cable, "0");
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));
    await waitFor(() => expect(cable).toHaveFocus());
  });

  it("une série vidée de son cran reprend celui de l'exercice", async () => {
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    await user.click(screen.getByRole("button", { name: "Modifier l'exercice Squat" }));
    await user.click(await screen.findByRole("radio", { name: "Poulie" }));
    await user.type(screen.getByRole("textbox", { name: /Position de la poulie/ }), "7");
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));
    await screen.findByText(/Poulie :/);
    const setOf = async () => {
      const first = (await stored())?.items[0];
      return first?.type === "exercise" ? first.sets[0] : undefined;
    };

    await user.click(screen.getByRole("button", { name: "Modifier la série 1 de Squat" }));
    let dialog = await sheet();
    const own = within(dialog).getByRole("textbox", { name: /Position de la poulie/ });
    expect(own).toHaveValue("7");
    await user.clear(own);
    await user.type(own, "9");
    await user.click(within(dialog).getByRole("button", { name: "Enregistrer" }));
    await waitFor(async () => expect((await setOf())?.cablePositions).toEqual([9]));

    await user.click(screen.getByRole("button", { name: "Modifier la série 1 de Squat" }));
    dialog = await sheet();
    const cleared = within(dialog).getByRole("textbox", { name: /Position de la poulie/ });
    await user.clear(cleared);
    expect(cleared).toHaveAccessibleDescription("Vide : comme l'exercice");
    await user.click(within(dialog).getByRole("button", { name: "Enregistrer" }));
    await waitFor(async () => expect((await setOf())?.cablePositions).toBeUndefined());
  });

  it("montre un badge G+D près de « Reps » et ×2 près de « Poids » selon l'exercice", async () => {
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    expect(screen.queryByText("G+D")).not.toBeInTheDocument();
    expect(screen.queryByText("×2")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Modifier l'exercice Squat" }));
    await user.click(await screen.findByRole("checkbox", { name: /Exercice unilatéral/ }));
    await user.click(screen.getByRole("checkbox", { name: /2 éléments chargés/ }));
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));

    expect(await screen.findByText("G+D")).toBeInTheDocument();
    expect(screen.getByText("×2")).toBeInTheDocument();
  });

  it("propose « Deux haltères » dès la création d'un exercice à haltères", async () => {
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    await user.click(screen.getByRole("button", { name: "+ Exercice" }));
    await user.type(await screen.findByLabelText("Nom de l'exercice"), "Curl");
    await user.click(screen.getByRole("button", { name: /Créer « Curl »/ }));

    expect(screen.getByRole("checkbox", { name: /2 éléments chargés/ })).not.toBeChecked();
    await user.click(await screen.findByRole("radio", { name: "Haltère" }));
    // Une entité HTML n'est pas décodée dans une chaîne JS : elle s'afficherait telle quelle.
    expect(screen.getByText(/le total s'affiche/)).toBeInTheDocument();
    expect(screen.queryByText(/&apos;/)).not.toBeInTheDocument();
    await user.click(screen.getByRole("checkbox", { name: /Deux haltères/ }));
    await user.click(screen.getByRole("button", { name: "Ajouter à la séance" }));

    expect(await screen.findByText("×2")).toBeInTheDocument();
    await waitFor(async () => {
      const curl = (await stored())?.items.find(
        (i) => i.type === "exercise" && i.exercise.name === "Curl",
      );
      expect(curl?.type === "exercise" && curl.sets.map((s) => s.multiplier)).toEqual([2]);
    });
  });

  it("garde le menu de l'app dans l'en-tête, hors de la barre d'actions de la séance", async () => {
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    const bar = screen.getByRole("region", { name: "Actions de la séance" });
    expect(within(bar).queryByRole("button", { name: /menu/i })).not.toBeInTheDocument();

    await user.click(
      within(screen.getByRole("banner")).getByRole("button", { name: "Menu de l'application" }),
    );
    const dialog = await sheet();
    expect(within(dialog).getByRole("link", { name: "Historique" })).toBeInTheDocument();
  });

  it("n'offre que les enchaînements valides pour une nouvelle pause", async () => {
    const seeded = await seedToday();
    // Un troisième exercice crée un second enchaînement, encore libre.
    const third = createExercise({
      id: crypto.randomUUID(),
      now: T,
      exercise: { name: "Curl" },
      sets: [createSet(crypto.randomUUID())],
    });
    const added = addExercise(seeded, third, T);
    if (!added.ok) throw new Error("fixture");
    await repository.save(added.workout);

    const user = await renderToday();
    await screen.findByRole("heading", { name: "Curl" });
    await user.click(screen.getByRole("button", { name: "+ Repos" }));
    const dialog = await sheet();
    const radios = within(dialog).getAllByRole("radio");
    expect(radios).toHaveLength(2);
    expect(radios[0]).toBeDisabled();
    expect(within(dialog).getByText(/Squat → Tirage \(pause déjà présente\)/)).toBeInTheDocument();
    expect(radios[1]).toBeChecked();

    await user.click(within(dialog).getByRole("button", { name: "Ajouter 15 secondes" }));
    await user.click(within(dialog).getByRole("button", { name: "Ajouter la pause" }));
    await waitFor(async () => {
      const kinds = (await stored())?.items.map((i) => i.type);
      expect(kinds).toEqual(["exercise", "rest", "exercise", "rest", "exercise"]);
    });
  });

  it("explique qu'il faut deux exercices quand aucune pause n'est possible", async () => {
    const workout = createWorkout({ id: crypto.randomUUID(), date: today(), now: T });
    const result = addExercise(
      workout,
      createExercise({ id: crypto.randomUUID(), now: T, exercise: { name: "Squat" } }),
      T,
    );
    if (!result.ok) throw new Error("fixture");
    await repository.save(result.workout);
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    await user.click(screen.getByRole("button", { name: "+ Repos" }));
    expect(await screen.findByText(/Ajoute d'abord un deuxième exercice/)).toBeInTheDocument();
    expect(screen.queryByRole("radio")).not.toBeInTheDocument();
  });

  it("modifie la durée d'une pause existante", async () => {
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    await user.click(screen.getByRole("button", { name: /Modifier la durée de la pause, 2:00/ }));
    const dialog = await sheet();
    expect(within(dialog).queryByRole("radio")).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "3:00" }));
    await user.click(within(dialog).getByRole("button", { name: "Enregistrer" }));
    expect(
      await screen.findByRole("button", { name: /Modifier la durée de la pause, 3:00/ }),
    ).toBeInTheDocument();
  });

  it("lance puis arrête le chrono d'une pause", async () => {
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    await user.click(screen.getByRole("button", { name: "Lancer la pause" }));
    expect(screen.getByRole("button", { name: "Stop la pause" })).toBeInTheDocument();
    // En cours, le bouton de durée porte le temps restant visible et n'est pas modifiable.
    const duration = within(screen.getByRole("button", { name: "Stop la pause" }).parentElement!)
      .getByText("2:00")
      .closest("button");
    expect(duration).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Stop la pause" }));
    expect(screen.getByRole("button", { name: "Lancer la pause" })).toBeInTheDocument();
  });

  it("affiche le chrono actif dans un bandeau fixe, qu'on peut mettre en pause et arrêter", async () => {
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    expect(screen.queryByRole("region", { name: "Chrono de repos" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Lancer la pause" }));
    const banner = screen.getByRole("region", { name: "Chrono de repos" });
    expect(within(banner).getByRole("timer", { name: "Temps de repos restant" })).toHaveTextContent(
      "2:00",
    );

    const pause = within(banner).getByRole("button", { name: "Pause du chrono" });
    expect(pause).toHaveAttribute("aria-pressed", "false");
    await user.click(pause);
    expect(pause).toHaveAttribute("aria-pressed", "true");
    expect(banner).toHaveTextContent("En pause");
    await user.click(pause);
    expect(pause).toHaveAttribute("aria-pressed", "false");

    await user.click(within(banner).getByRole("button", { name: "Arrêter le chrono" }));
    expect(screen.queryByRole("region", { name: "Chrono de repos" })).not.toBeInTheDocument();
    // Le focus ne tombe pas sur <body> quand le bandeau disparaît (WCAG 2.4.3).
    await waitFor(() => expect(document.body).not.toHaveFocus());
  });
});

describe("libellé et date", () => {
  it("renomme la séance et change sa date, sans heure ni durée affichée", async () => {
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    const header = screen.getByRole("banner");
    expect(within(header).getByRole("heading", { level: 1 })).toHaveTextContent("Séance du jour");
    expect(header).not.toHaveTextContent(/\d+:\d{2}/);

    await user.click(
      within(header).getByRole("button", { name: "Modifier le libellé et la date" }),
    );
    const dialog = await sheet();
    const name = within(dialog).getByLabelText(/Libellé/);
    await user.type(name, "Pecs et triceps");
    fireEvent.change(within(dialog).getByLabelText(/Date/), { target: { value: "2026-09-30" } });
    await user.click(within(dialog).getByRole("button", { name: "Enregistrer" }));

    await waitFor(() =>
      expect(within(header).getByRole("heading", { level: 1 })).toHaveTextContent(
        "Pecs et triceps",
      ),
    );
    expect(header.querySelector("time")).toHaveAttribute("datetime", "2026-09-30");
    await waitFor(async () =>
      expect(await stored()).toMatchObject({ name: "Pecs et triceps", date: "2026-09-30" }),
    );
  });

  it("refuse une date vide et garde la saisie", async () => {
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    await user.click(screen.getByRole("button", { name: "Modifier le libellé et la date" }));
    const dialog = await sheet();
    await user.type(within(dialog).getByLabelText(/Libellé/), "Jambes");
    fireEvent.change(within(dialog).getByLabelText(/Date/), { target: { value: "" } });
    await user.click(within(dialog).getByRole("button", { name: "Enregistrer" }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Choisis une date valide.");
    expect(within(dialog).getByLabelText(/Date/)).toBeInvalid();
    expect(within(dialog).getByLabelText(/Libellé/)).toHaveValue("Jambes");
  });
});

/** « Réorganiser » vit dans le menu de l'application (actions de la page). */
async function enterReorder(user: Awaited<ReturnType<typeof renderToday>>) {
  await user.click(screen.getByRole("button", { name: "Menu de l'application" }));
  const dialog = await screen.findByRole("dialog");
  await user.click(within(dialog).getByRole("button", { name: "Réorganiser" }));
  const done = await screen.findByRole("button", { name: "Terminer la réorganisation" });
  // L'écran donne le focus à la sortie du mode un instant après l'avoir affichée. Sans cette attente,
  // il peut le reprendre à l'élément que le test vient de choisir (#250).
  await waitFor(() => expect(done).toHaveFocus());
}

describe("barre d'actions de la séance", () => {
  it("propose le mode série par série dès qu'il y a une série, sans attendre une validation", async () => {
    await seedToday();
    await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    const bar = screen.getByRole("region", { name: "Actions de la séance" });
    expect(within(bar).getByRole("button", { name: "Mode série par série" })).toBeVisible();
  });

  it("ne le propose pas sans série", async () => {
    await renderToday();
    await screen.findByText("Aucun exercice");
    expect(screen.queryByRole("button", { name: "Mode série par série" })).not.toBeInTheDocument();
  });

  it("le plein écran se quitte par un bouton icône au nom constant, le focus revient à la barre", async () => {
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    await user.click(screen.getByRole("button", { name: "Mode série par série" }));
    const dialog = await screen.findByRole("dialog");
    const quit = within(dialog).getByRole("button", { name: "Quitter le mode série par série" });
    expect(quit).toHaveTextContent("");
    await user.click(quit);
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: /Série/ })).not.toBeInTheDocument(),
    );
  });

  it("« Réorganiser » est absent du menu quand il n'y a rien à ordonner", async () => {
    await renderToday();
    await screen.findByText("Aucun exercice");
    await userEvent.setup().click(screen.getByRole("button", { name: "Menu de l'application" }));
    expect(
      within(await screen.findByRole("dialog")).queryByRole("button", { name: "Réorganiser" }),
    ).not.toBeInTheDocument();
  });
});

describe("réordonner", () => {
  const headings = () =>
    within(screen.getByRole("main", { hidden: true }))
      .getAllByRole("heading", { level: 2, hidden: true })
      .map((h) => h.textContent);

  it("n'a aucune poignée en usage normal : rien ne se déplace par erreur", async () => {
    await seedToday();
    await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    expect(screen.queryByRole("button", { name: /^Déplacer/ })).not.toBeInTheDocument();
    // « Réorganiser » n'est plus un bouton permanent : il est dans le menu.
    expect(screen.queryByRole("button", { name: "Réorganiser" })).not.toBeInTheDocument();
  });

  it("le mode Réorganiser montre une poignée par exercice, et par série une fois dépliées", async () => {
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    await enterReorder(user);
    expect(screen.getByRole("button", { name: "Terminer la réorganisation" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Déplacer l'exercice Squat" })).toBeInTheDocument();
    // Replié : les séries ne sont pas là, mais leur panneau reste dans le DOM (aria-controls).
    expect(screen.queryByRole("button", { name: "Déplacer la série 2 de Squat" })).toBeNull();
    const toggle = screen.getByRole("button", { name: "Séries de Squat" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByRole("button", { name: "Déplacer la série 2 de Squat" }),
    ).toBeInTheDocument();
    // Ni validation ni actions de série dans ce mode, ni la barre « + Exercice ».
    expect(screen.queryByRole("button", { name: /^Valider la série/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "+ Exercice" })).toBeNull();
  });

  it("Terminer la réorganisation referme le mode et rend le focus au bouton du menu", async () => {
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    await enterReorder(user);
    await user.click(screen.getByRole("button", { name: "Terminer la réorganisation" }));
    expect(screen.queryByRole("button", { name: /^Déplacer/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "+ Exercice" })).toBeVisible();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Menu de l'application" })).toHaveFocus(),
    );
  });

  it("monte et descend un exercice d'un appui : focus conservé, position annoncée, pauses en place", async () => {
    const seeded = await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    await enterReorder(user);
    expect(headings()).toEqual(["Squat", "Tirage"]);
    expect(screen.getByRole("button", { name: "Monter l'exercice Squat" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );

    await user.click(screen.getByRole("button", { name: "Descendre l'exercice Squat" }));
    expect(headings()).toEqual(["Tirage", "Squat"]);
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Descendre l'exercice Squat" })).toHaveFocus(),
    );
    expect(screen.getByRole("button", { name: "Descendre l'exercice Squat" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    await waitFor(() =>
      expect(
        screen
          .getAllByRole("status")
          .some((r) => /Squat : position 2 sur 2/.test(r.textContent ?? "")),
      ).toBe(true),
    );
    await waitFor(async () => {
      const items = (await repository.get(seeded.id))!.items;
      expect(items.map((item) => item.type)).toEqual(["exercise", "rest", "exercise"]);
      expect(items[0]).toMatchObject({ exercise: { name: "Tirage" } });
    });

    // Le bouton gardé au clavier : Entrée remonte l'exercice.
    const up = screen.getByRole("button", { name: "Monter l'exercice Squat" });
    up.focus();
    await user.keyboard("{Enter}");
    expect(headings()).toEqual(["Squat", "Tirage"]);
    await waitFor(() => expect(up).toHaveFocus());
  });

  it("en mode Réorganiser, l'en-tête ne garde que le titre : ni menu, ni Terminer, ni renommage", async () => {
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    await enterReorder(user);
    expect(screen.getByRole("heading", { level: 1, name: "Réorganiser" })).toBeVisible();
    const banner = screen.getByRole("banner");
    expect(within(banner).queryByRole("button")).not.toBeInTheDocument();
    expect(within(banner).queryByRole("link")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Terminer" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Menu de l'application" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Terminer la réorganisation" }));
    expect(screen.getByRole("button", { name: "Terminer" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Menu de l'application" })).toBeVisible();
  });

  it("Échap quitte le mode et rend le focus au menu", async () => {
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    await enterReorder(user);
    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Menu de l'application" })).toHaveFocus(),
    );
    expect(screen.queryByRole("button", { name: "Terminer la réorganisation" })).toBeNull();
  });

  it("un appui en bout de liste dit pourquoi rien ne bouge", async () => {
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    await enterReorder(user);
    await user.click(screen.getByRole("button", { name: "Monter l'exercice Squat" }));
    await waitFor(() =>
      expect(
        screen
          .getAllByRole("status")
          .some((r) => /Squat est déjà en première position/.test(r.textContent ?? "")),
      ).toBe(true),
    );
    expect(headings()).toEqual(["Squat", "Tirage"]);
  });

  it("déplace une série avec ses réglages, depuis le mode Réorganiser", async () => {
    const seeded = await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    const firstItem = seeded.items[0];
    const before = firstItem?.type === "exercise" ? firstItem.sets.map((s) => s.id) : [];
    await enterReorder(user);
    await user.click(screen.getByRole("button", { name: "Séries de Squat" }));
    await user.click(screen.getByRole("button", { name: "Descendre la série 1 de Squat" }));

    await waitFor(async () => {
      const first = (await repository.get(seeded.id))!.items[0];
      expect(first?.type === "exercise" ? first.sets.map((s) => s.id) : []).toEqual(
        [...before].reverse(),
      );
    });
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Descendre la série 2 de Squat" })).toBeDefined(),
    );
  });

  it("séance terminée : plus de poignée, et « Réorganiser » n'est plus proposé", async () => {
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    await enterReorder(user);
    await user.click(screen.getByRole("button", { name: "Terminer la réorganisation" }));
    await user.click(screen.getByRole("button", { name: "Terminer" }));
    await screen.findByText("Séance terminée");
    expect(screen.queryByRole("button", { name: /^Déplacer/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Menu de l'application" }));
    expect(
      within(await screen.findByRole("dialog")).queryByRole("button", { name: "Réorganiser" }),
    ).not.toBeInTheDocument();
  });
});

describe("routines", () => {
  const saveAsTemplate = async (user: Awaited<ReturnType<typeof renderToday>>, name?: string) => {
    await user.click(screen.getByRole("button", { name: "Menu de l'application" }));
    await user.click(await screen.findByRole("button", { name: /Enregistrer comme routine/ }));
    const dialog = await sheet();
    if (name) {
      await user.clear(within(dialog).getByLabelText(/Nom de la routine/));
      await user.type(within(dialog).getByLabelText(/Nom de la routine/), name);
    }
    await user.click(within(dialog).getByRole("button", { name: "Enregistrer" }));
    return dialog;
  };
  const templates = async () => (await repository.list()).filter((w) => w.template);

  it("enregistre la structure comme routine, sans validation, et annonce le résultat", async () => {
    const seeded = await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    await user.click(screen.getByRole("button", { name: /^Valider la série 1 de Squat/ }));
    const dialog = await saveAsTemplate(user, "Jambes A");

    expect(await within(dialog).findByRole("status")).toHaveTextContent(
      "La routine « Jambes A » est enregistrée.",
    );
    expect(within(dialog).getByRole("link", { name: "Voir les routines" })).toHaveAttribute(
      "href",
      "/routines",
    );
    const [template] = await templates();
    expect(template).toMatchObject({ name: "Jambes A", template: true, endedAt: null });
    expect(template?.id).not.toBe(seeded.id);
    expect(template?.items).toHaveLength(seeded.items.length);
    const first = template?.items[0];
    expect(first?.type === "exercise" ? first.sets.map((s) => s.done) : []).toEqual([false, false]);
    // La séance d'origine garde sa série validée.
    const original = (await repository.get(seeded.id))!;
    const firstOriginal = original.items[0];
    expect(firstOriginal?.type === "exercise" ? firstOriginal.sets[0]?.done : null).toBe(true);
  });

  it("propose le menu « Routines » mais pas l'enregistrement d'une séance vide", async () => {
    const user = await renderToday();
    await screen.findByText("Aucun exercice");
    expect(screen.getByRole("link", { name: "Partir d'une routine" })).toHaveAttribute(
      "href",
      "/routines",
    );
    await user.click(screen.getByRole("button", { name: "Menu de l'application" }));
    const dialog = await sheet();
    expect(within(dialog).getByRole("link", { name: "Routines" })).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: /Enregistrer comme routine/ })).toBeNull();
  });

  it("ouvre une routine pour l'éditer : ni validation, ni chrono, ni fin, et elle se renomme", async () => {
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    await saveAsTemplate(user, "Jambes A");
    await waitFor(async () => expect(await templates()).toHaveLength(1));
    const [template] = await templates();
    cleanup();

    render(<WorkoutScreen workoutId={template!.id} />);
    expect(await screen.findByRole("heading", { level: 1, name: "Jambes A" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Retour à Routines" })).toHaveAttribute(
      "href",
      "/routines",
    );
    // Le titre de page est posé par un effet, après l'affichage : on l'attend (sinon instable sous
    // charge, l'effet n'ayant pas toujours tourné quand le titre h1 apparaît).
    await waitFor(() => expect(document.title).toBe("Routine : Jambes A | Workout Manager"));
    expect(screen.queryByRole("button", { name: /^Valider la série/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Terminer" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Chrono du repos/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Lancer la pause" })).toBeNull();
    expect(screen.getByRole("banner")).toHaveTextContent("Routine · 2 exercices · 3 séries");
    // Elle se renomme, sans date.
    const edit = userEvent.setup();
    await edit.click(screen.getByRole("button", { name: "Renommer la routine" }));
    const dialog = await sheet();
    expect(
      within(dialog).getByRole("heading", { name: "Renommer la routine" }),
    ).toBeInTheDocument();
    expect(within(dialog).queryByLabelText(/Date/)).toBeNull();
    // Le champ porte la même étiquette qu'à la création de la routine (WCAG 3.2.4).
    expect(within(dialog).queryByLabelText(/Libellé/)).toBeNull();
    await edit.clear(within(dialog).getByLabelText(/Nom de la routine/));
    await edit.type(within(dialog).getByLabelText(/Nom de la routine/), "Jambes B");
    await edit.click(within(dialog).getByRole("button", { name: "Enregistrer" }));
    await waitFor(async () => expect((await templates())[0]?.name).toBe("Jambes B"));
    expect((await templates())[0]).toMatchObject({ template: true, date: template!.date });
  });

  it("« Enregistrer comme routine » propose le libellé de la séance, sinon « Routine N » sélectionné", async () => {
    await repository.save({
      ...createWorkout({ id: crypto.randomUUID(), date: "2026-01-01", now: T }),
      template: true,
      name: "Routine 1",
    });
    const session = await seedToday();
    const openSheet = async () => {
      const user = await renderToday();
      await screen.findByRole("heading", { name: "Squat" });
      await user.click(screen.getByRole("button", { name: "Menu de l'application" }));
      await user.click(await screen.findByRole("button", { name: /Enregistrer comme routine/ }));
      return within(await sheet()).getByLabelText<HTMLInputElement>(/Nom de la routine/);
    };

    const generated = await openSheet();
    expect(generated).toHaveValue("Routine 2");
    expect([generated.selectionStart, generated.selectionEnd]).toEqual([0, "Routine 2".length]);
    cleanup();

    await repository.save({ ...session, name: "Jambes" });
    expect(await openSheet()).toHaveValue("Jambes");
  });

  it("ouvre une routine neuve nommée « Routine N », enregistrée à son premier changement", async () => {
    await repository.save({
      ...createWorkout({ id: crypto.randomUUID(), date: today(), now: T }),
      template: true,
      name: "Push",
    });
    const id = crypto.randomUUID();
    const user = userEvent.setup();
    const { container } = render(<WorkoutScreen workoutId={id} newTemplate />);
    expect(await screen.findByRole("heading", { level: 1, name: "Routine 2" })).toBeInTheDocument();
    expect(await a11yViolations(container)).toEqual([]);
    expect(screen.getByRole("link", { name: "Retour à Routines" })).toHaveAttribute(
      "href",
      "/routines",
    );
    expect(screen.getByText(/pour commencer la routine/)).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe("Routine 2 | Workout Manager"));
    // Ouverte, pas encore enregistrée : quitter maintenant ne laisserait rien dans la liste.
    expect(await repository.get(id)).toBeUndefined();

    await user.click(screen.getByRole("button", { name: "+ Exercice" }));
    const dialog = await sheet();
    await user.type(within(dialog).getByLabelText("Nom de l'exercice"), "Squat");
    await user.click(within(dialog).getByRole("button", { name: /Créer « Squat »/ }));
    // Dans une routine, le bouton nomme la routine, pas la séance.
    await user.click(await screen.findByRole("button", { name: "Ajouter à la routine" }));
    await waitFor(async () =>
      expect(await repository.get(id)).toMatchObject({ name: "Routine 2", template: true }),
    );
  });
});

describe("routine d'origine (ADR 0047)", () => {
  /** Routine « Push » (Squat, 1 série) et séance du jour démarrée depuis elle, puis ajustée. */
  async function seedLinked(): Promise<{ origin: Workout; session: Workout }> {
    const squat = createExercise({
      id: crypto.randomUUID(),
      now: T,
      exercise: { name: "Squat" },
      sets: [createSet(crypto.randomUUID(), { reps: 5, weight: 80 })],
    });
    const result = addExercise(
      createWorkout({ id: crypto.randomUUID(), date: "2026-10-01", now: T }),
      squat,
      T,
    );
    if (!result.ok) throw new Error("fixture");
    const origin = createTemplate({
      workout: result.workout,
      id: crypto.randomUUID(),
      name: "Push",
      now: T,
      uuid: () => crypto.randomUUID(),
    });
    await repository.save(origin);
    const session = { ...(await seedToday()), name: "Push", templateId: origin.id };
    await repository.save(session);
    return { origin, session };
  }

  const openMenu = async (user: Awaited<ReturnType<typeof renderToday>>) => {
    await screen.findByRole("heading", { name: "Squat" });
    await user.click(screen.getByRole("button", { name: "Menu de l'application" }));
    return sheet();
  };
  const templates = async () => (await repository.list()).filter((w) => w.template);

  it("propose de mettre à jour la routine ou d'en faire une variante, plus « Enregistrer comme routine »", async () => {
    await seedLinked();
    const menu = await openMenu(await renderToday());
    expect(
      await within(menu).findByRole("button", { name: "Mettre à jour la routine" }),
    ).toBeInTheDocument();
    expect(within(menu).getByRole("button", { name: "Enregistrer comme variante" })).toBeVisible();
    expect(within(menu).queryByRole("button", { name: /Enregistrer comme routine/ })).toBeNull();
  });

  it("routine d'origine supprimée : la séance propose « Enregistrer comme routine », comme une séance libre", async () => {
    const { origin } = await seedLinked();
    await repository.delete(origin.id, T);
    const menu = await openMenu(await renderToday());
    expect(
      await within(menu).findByRole("button", { name: /Enregistrer comme routine/ }),
    ).toBeInTheDocument();
    expect(within(menu).queryByRole("button", { name: "Mettre à jour la routine" })).toBeNull();
    expect(within(menu).queryByRole("button", { name: "Enregistrer comme variante" })).toBeNull();
  });

  it("met à jour la routine après confirmation : structure de la séance, nom et identité gardés", async () => {
    const { origin, session } = await seedLinked();
    await repository.save({ ...session, name: "Push du mardi" });
    const user = await renderToday();
    const menu = await openMenu(user);
    await user.click(await within(menu).findByRole("button", { name: "Mettre à jour la routine" }));
    const dialog = await screen.findByRole("dialog", { name: "Mettre à jour la routine" });
    expect(dialog).toHaveTextContent(/de « Push » seront remplacés par ceux de cette séance/);
    expect(dialog).toHaveTextContent("Routine actuelle1 exercice · 1 série");
    expect(dialog).toHaveTextContent("Cette séance2 exercices · 3 séries");
    await user.click(within(dialog).getByRole("button", { name: "Mettre à jour" }));

    expect(await within(dialog).findByRole("status")).toHaveTextContent(
      "La routine « Push » est mise à jour.",
    );
    expect(within(dialog).getByRole("link", { name: "Voir les routines" })).toHaveAttribute(
      "href",
      "/routines",
    );
    const [updated, ...others] = await templates();
    expect(others).toEqual([]);
    expect(updated).toMatchObject({
      id: origin.id,
      name: "Push",
      date: origin.date,
      createdAt: T,
      template: true,
    });
    expect(updated?.updatedAt).not.toBe(T);
    expect(updated?.items.map((i) => (i.type === "exercise" ? i.exercise.name : "pause"))).toEqual([
      "Squat",
      "pause",
      "Tirage",
    ]);
    // La séance reste liée à sa routine, et inchangée.
    expect(await repository.get(session.id)).toMatchObject({
      templateId: origin.id,
      name: "Push du mardi",
    });
  });

  it("« Annuler » ne touche pas à la routine", async () => {
    const { origin } = await seedLinked();
    const user = await renderToday();
    const menu = await openMenu(user);
    await user.click(await within(menu).findByRole("button", { name: "Mettre à jour la routine" }));
    const dialog = await screen.findByRole("dialog", { name: "Mettre à jour la routine" });
    await user.click(within(dialog).getByRole("button", { name: "Annuler" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await repository.get(origin.id)).toEqual(origin);
  });

  it("annonce l'échec de l'écriture, sans fermer la feuille", async () => {
    await seedLinked();
    const user = await renderToday();
    const menu = await openMenu(user);
    await user.click(await within(menu).findByRole("button", { name: "Mettre à jour la routine" }));
    const dialog = await screen.findByRole("dialog", { name: "Mettre à jour la routine" });
    const save = repository.save.bind(repository);
    repository.save = (workout) =>
      workout.template ? Promise.reject(new Error("quota")) : save(workout);
    await user.click(within(dialog).getByRole("button", { name: "Mettre à jour" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "La routine n'a pas pu être mise à jour sur cet appareil.",
    );
    expect(
      within(dialog).getByRole("button", { name: "Mettre à jour" }),
    ).toHaveAccessibleDescription("La routine n'a pas pu être mise à jour sur cet appareil.");
    // Un nouvel essai vide d'abord l'alerte : un même échec répété est annoncé de nouveau.
    repository.save = (workout) => (workout.template ? new Promise(() => {}) : save(workout));
    await user.click(within(dialog).getByRole("button", { name: "Mettre à jour" }));
    await waitFor(() => expect(within(dialog).getByRole("alert")).toBeEmptyDOMElement());
  });

  it("routine supprimée entre l'ouverture et la confirmation : échec, la routine n'est pas recréée", async () => {
    const { origin } = await seedLinked();
    const user = await renderToday();
    const menu = await openMenu(user);
    await user.click(await within(menu).findByRole("button", { name: "Mettre à jour la routine" }));
    const dialog = await screen.findByRole("dialog", { name: "Mettre à jour la routine" });
    await repository.delete(origin.id, T);
    await user.click(within(dialog).getByRole("button", { name: "Mettre à jour" }));
    // Réessayer ne servirait à rien : le message dit quoi faire à la place.
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "La routine « Push » n'existe plus sur cet appareil. Annulez, puis enregistrez la séance comme routine.",
    );
    expect(dialog).toHaveTextContent(/de « Push » seront remplacés/);
    expect(await templates()).toEqual([]);
    // Le menu ne propose plus que d'enregistrer la séance comme routine.
    await user.click(within(dialog).getByRole("button", { name: "Annuler" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: "Menu de l'application" }));
    const after = await sheet();
    expect(
      await within(after).findByRole("button", { name: /Enregistrer comme routine/ }),
    ).toBeInTheDocument();
    expect(within(after).queryByRole("button", { name: "Mettre à jour la routine" })).toBeNull();
  });

  it("enregistre une variante sous « Push (variante) » proposé, sans toucher à la routine d'origine", async () => {
    const { origin } = await seedLinked();
    const user = await renderToday();
    const menu = await openMenu(user);
    await user.click(
      await within(menu).findByRole("button", { name: "Enregistrer comme variante" }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Enregistrer comme variante" });
    expect(dialog).toHaveTextContent("Une nouvelle routine sera créée : « Push » reste inchangée.");
    const input = within(dialog).getByLabelText<HTMLInputElement>(/Nom de la routine/);
    expect(input).toHaveValue("Push (variante)");
    expect([input.selectionStart, input.selectionEnd]).toEqual([0, "Push (variante)".length]);
    await user.click(within(dialog).getByRole("button", { name: "Enregistrer" }));

    expect(await within(dialog).findByRole("status")).toHaveTextContent(
      "La routine « Push (variante) » est enregistrée.",
    );
    const all = await templates();
    expect(all.map((t) => t.name).sort()).toEqual(["Push", "Push (variante)"]);
    expect(await repository.get(origin.id)).toEqual(origin);
    expect(all.find((t) => t.name === "Push (variante)")?.templateId).toBeUndefined();
  });
});

describe("mode série par série", () => {
  const open = async () => {
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    await user.click(screen.getByRole("button", { name: "Mode série par série" }));
    const dialog = await screen.findByRole("dialog");
    return { user, dialog };
  };

  it("parcourt les séries une à une, avec « Série n / total » et des bornes sans piège", async () => {
    const { user, dialog } = await open();
    await waitFor(() =>
      expect(within(dialog).getByRole("heading", { name: "Série 1 / 3" })).toHaveFocus(),
    );
    expect(within(dialog).getByRole("heading", { level: 3, name: "Squat" })).toBeInTheDocument();
    const previous = within(dialog).getByRole("button", { name: "Série précédente" });
    const next = within(dialog).getByRole("button", { name: "Série suivante" });
    expect(previous).toHaveAttribute("aria-disabled", "true");

    await user.click(next);
    expect(within(dialog).getByRole("heading", { name: "Série 2 / 3" })).toBeInTheDocument();
    await user.click(next);
    expect(within(dialog).getByRole("heading", { name: "Série 3 / 3" })).toBeInTheDocument();
    expect(within(dialog).getByRole("heading", { level: 3, name: "Tirage" })).toBeInTheDocument();
    expect(next).toHaveAttribute("aria-disabled", "true");
    await user.click(next);
    expect(within(dialog).getByRole("heading", { name: "Série 3 / 3" })).toBeInTheDocument();
    expect(
      within(dialog)
        .getAllByRole("status")
        .some((r) => /Série 3 sur 3, Tirage/.test(r.textContent ?? "")),
    ).toBe(true);
    await user.click(previous);
    expect(within(dialog).getByRole("heading", { name: "Série 2 / 3" })).toBeInTheDocument();
  });

  it("range les 4 boutons de navigation en icônes, noms constants, dans l'ordre visuel", async () => {
    const { dialog } = await open();
    const names = ["Premier exercice", "Série précédente", "Série suivante", "Dernier exercice"];
    const buttons = names.map((name) => within(dialog).getByRole("button", { name }));
    // Une seule rangée : mêmes parents, dans cet ordre dans le DOM.
    expect(new Set(buttons.map((b) => b.parentElement)).size).toBe(1);
    const row = Array.from(buttons[0]!.parentElement!.children);
    expect(buttons.map((b) => row.indexOf(b))).toEqual([0, 1, 2, 3]);
    for (const button of buttons) {
      // Icône seule et décorative : ni texte visible, ni libellé qui change.
      expect(button).toHaveTextContent("");
      expect(button.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    }
  });

  it("saute au premier et au dernier exercice", async () => {
    const { user, dialog } = await open();
    await user.click(within(dialog).getByRole("button", { name: "Dernier exercice" }));
    expect(within(dialog).getByRole("heading", { level: 3, name: "Tirage" })).toBeInTheDocument();
    expect(within(dialog).getByRole("heading", { name: "Série 3 / 3" })).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Premier exercice" }));
    expect(within(dialog).getByRole("heading", { level: 3, name: "Squat" })).toBeInTheDocument();
    expect(within(dialog).getByRole("heading", { name: "Série 1 / 3" })).toBeInTheDocument();
  });

  it("change de série au glissement horizontal, pas au défilement vertical ni à un petit geste", async () => {
    const { dialog } = await open();
    const area = within(dialog).getByRole("group", { name: "Série en cours" });
    const swipe = (from: [number, number], to: [number, number]) => {
      fireEvent.pointerDown(area, { isPrimary: true, clientX: from[0], clientY: from[1] });
      fireEvent.pointerUp(area, { isPrimary: true, clientX: to[0], clientY: to[1] });
    };
    swipe([100, 100], [90, 100]);
    expect(within(dialog).getByRole("heading", { name: "Série 1 / 3" })).toBeInTheDocument();
    swipe([200, 100], [190, 400]);
    expect(within(dialog).getByRole("heading", { name: "Série 1 / 3" })).toBeInTheDocument();
    swipe([250, 100], [100, 110]);
    expect(await within(dialog).findByRole("heading", { name: "Série 2 / 3" })).toBeInTheDocument();
    const second = within(dialog).getByRole("group", { name: "Série en cours" });
    fireEvent.pointerDown(second, { isPrimary: true, clientX: 100, clientY: 100 });
    fireEvent.pointerUp(second, { isPrimary: true, clientX: 250, clientY: 100 });
    expect(await within(dialog).findByRole("heading", { name: "Série 1 / 3" })).toBeInTheDocument();
  });

  it("affiche le repos entre exercices sous la dernière série, à lancer sans quitter le mode", async () => {
    const { user, dialog } = await open();
    const betweenRest = () =>
      within(dialog).queryByRole("group", { name: "Repos avant l'exercice suivant" });
    // Pas sur la première série, ni sur le dernier exercice (aucune pause ne le suit).
    expect(betweenRest()).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Série suivante" }));
    const rest = betweenRest();
    expect(rest).toBeInTheDocument();
    expect(rest).toHaveTextContent("2:00");
    const toggle = within(rest!).getByRole("button", {
      name: "Chrono du repos avant l'exercice suivant",
    });
    expect(toggle).toHaveAttribute("aria-pressed", "false");

    // Lancé depuis le plein écran : bandeau dans le dialogue et annonce relayée.
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    const banner = within(dialog).getByRole("region", { name: "Chrono de repos" });
    expect(within(banner).getByRole("timer")).toHaveTextContent("2:00");

    // « Arrêter » disparaît avec le bandeau : le focus passe au chrono de ce repos.
    await user.click(within(banner).getByRole("button", { name: /^Arrêter/ }));
    await waitFor(() => expect(toggle).toHaveFocus());
    expect(toggle).toHaveAttribute("aria-pressed", "false");

    await user.click(within(dialog).getByRole("button", { name: "Série suivante" }));
    expect(betweenRest()).not.toBeInTheDocument();
  });

  it("valider la dernière série dans le plein écran lance ce repos, visible aussitôt", async () => {
    const { user, dialog } = await open();
    await user.click(within(dialog).getByRole("button", { name: "Série suivante" }));
    await user.click(within(dialog).getByRole("button", { name: "Valider la série 2 de Squat" }));
    const rest = within(dialog).getByRole("group", { name: "Repos avant l'exercice suivant" });
    await waitFor(() => expect(rest).toHaveTextContent("En cours"));
    expect(
      within(rest).getByRole("button", { name: "Chrono du repos avant l'exercice suivant" }),
    ).toHaveAttribute("aria-pressed", "true");
  });

  it("annonce le chrono dans le dialogue et rend le focus à l'arrêt", async () => {
    const squat = createExercise({
      id: crypto.randomUUID(),
      now: T,
      exercise: { name: "Squat", restSec: 90 },
      sets: [createSet(crypto.randomUUID()), createSet(crypto.randomUUID())],
    });
    const added = addExercise(
      createWorkout({ id: crypto.randomUUID(), date: today(), now: T }),
      squat,
      T,
    );
    if (!added.ok) throw new Error("fixture");
    await repository.save(added.workout);
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    await user.click(screen.getByRole("button", { name: "Mode série par série" }));
    const dialog = await screen.findByRole("dialog");

    // La validation lance la pause : l'annonce vit dans le dialogue, le reste de l'écran est inerte.
    await user.click(within(dialog).getByRole("button", { name: "Valider la série 1 de Squat" }));
    await waitFor(() =>
      expect(
        within(dialog)
          .getAllByRole("status")
          .some((region) => /Pause de 1:30 lancée/.test(region.textContent ?? "")),
      ).toBe(true),
    );
    // « Arrêter » disparaît avec le bandeau : le focus passe au chrono de la série.
    await user.click(within(dialog).getByRole("button", { name: /^Arrêter/ }));
    await waitFor(() =>
      expect(
        within(dialog).getByRole("button", { name: /^Chrono du repos après la série 1/ }),
      ).toHaveFocus(),
    );
  });

  it("valide la série et règle reps et poids, comme sur l'écran de séance", async () => {
    const { user, dialog } = await open();
    await user.click(within(dialog).getByRole("textbox", { name: "Reps, série 1 de Squat" }));
    await user.keyboard("6");
    await user.click(within(dialog).getByRole("button", { name: "Valider la série 1 de Squat" }));
    expect(
      within(dialog).getByRole("button", { name: "Valider la série 1 de Squat" }),
    ).toHaveAttribute("aria-pressed", "true");
    await waitFor(async () => {
      const first = (await stored())?.items[0];
      expect(first?.type === "exercise" ? first.sets[0] : null).toMatchObject({
        reps: 6,
        done: true,
      });
    });
  });

  it("se quitte par le bouton ou Échap, et amène à la première série non validée", async () => {
    const { user, dialog } = await open();
    await user.click(within(dialog).getByRole("button", { name: /Quitter/ }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    // Rien n'est validé : on arrive sur la première série de la séance, pas sur le bouton d'ouverture.
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Valider la série 1 de Squat" })).toHaveFocus(),
    );
    await user.click(screen.getByRole("button", { name: "Mode série par série" }));
    await screen.findByRole("dialog");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Valider la série 1 de Squat" })).toHaveFocus(),
    );
  });

  it("s'ouvre sur la première série non validée, sinon sur la dernière", async () => {
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    await user.click(screen.getByRole("button", { name: "Valider la série 1 de Squat" }));
    await user.click(screen.getByRole("button", { name: "Mode série par série" }));
    let dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "Série 2 / 3" })).toBeInTheDocument();
    expect(within(dialog).getByRole("heading", { level: 3, name: "Squat" })).toBeInTheDocument();

    // Tout est validé depuis le plein écran : à la sortie, on est sur la dernière série.
    await user.click(within(dialog).getByRole("button", { name: "Valider la série 2 de Squat" }));
    await user.click(within(dialog).getByRole("button", { name: "Dernier exercice" }));
    await user.click(within(dialog).getByRole("button", { name: "Valider la série 1 de Tirage" }));
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Valider la série 1 de Tirage" })).toHaveFocus(),
    );

    await user.click(screen.getByRole("button", { name: "Mode série par série" }));
    dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "Série 3 / 3" })).toBeInTheDocument();
  });

  it("amène la série visée à l'écran en quittant le mode (défilement au centre)", async () => {
    const scroll = vi.mocked(Element.prototype.scrollIntoView);
    scroll.mockClear();
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    await user.click(screen.getByRole("button", { name: "Valider la série 1 de Squat" }));
    await user.click(screen.getByRole("button", { name: "Mode série par série" }));
    await screen.findByRole("dialog");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(scroll).toHaveBeenCalled());
    expect(scroll).toHaveBeenCalledWith(expect.objectContaining({ block: "center" }));
    // Le défilement vise le bouton « Valider » de la première série non validée.
    const target = screen.getByRole("button", { name: "Valider la série 2 de Squat" });
    expect(scroll.mock.contexts.at(-1)).toBe(target);
  });

  it("annonce la série où l'on arrive en quittant le mode", async () => {
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    await user.click(screen.getByRole("button", { name: "Valider la série 1 de Squat" }));
    await user.click(screen.getByRole("button", { name: "Mode série par série" }));
    await screen.findByRole("dialog");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() =>
      expect(
        screen
          .getAllByRole("status")
          .some((region) =>
            /Série 2 de Squat, première non validée/.test(region.textContent ?? ""),
          ),
      ).toBe(true),
    );
  });

  it("n'est proposé ni sans série, ni sur une séance terminée", async () => {
    const user = await renderToday();
    await screen.findByText("Aucun exercice");
    expect(screen.queryByRole("button", { name: "Mode série par série" })).toBeNull();
    cleanup();
    await seedToday();
    const second = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    await second.click(screen.getByRole("button", { name: "Terminer" }));
    await screen.findByText("Séance terminée");
    expect(screen.queryByRole("button", { name: "Mode série par série" })).toBeNull();
    void user;
  });
});

describe("fin de séance", () => {
  it("termine la séance, propose d'en commencer une autre, puis de la reprendre", async () => {
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    await user.click(screen.getByRole("button", { name: "Terminer" }));

    expect(await screen.findByText("Séance terminée")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Terminer" })).not.toBeInTheDocument();
    await waitFor(async () => expect((await stored())?.endedAt).toBeTruthy());

    await user.click(screen.getByRole("button", { name: "Reprendre" }));
    expect(screen.queryByText("Séance terminée")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Terminer" })).toBeInTheDocument();
  });

  it("verrouille la séance terminée : valeurs en texte, aucune action de modification", async () => {
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    await user.click(screen.getByRole("button", { name: /^Valider la série 1 de Squat/ }));
    await user.click(screen.getByRole("button", { name: "Terminer" }));
    await screen.findByText("Séance terminée");

    for (const name of [
      /^Modifier l'exercice/,
      /^Modifier la série/,
      /^Supprimer/,
      /^Dupliquer/,
      /^Valider la série/,
      /^Répétitions/,
      /^Poids/,
      /^Pause après/,
      /^Déplacer/,
      /^Chrono du repos/,
      /^Série : ajouter|^\+ Série/,
      /^\+ Exercice/,
      /^\+ Repos/,
      /^Modifier la durée de la pause/,
      "Annuler",
    ]) {
      expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
    }
    expect(screen.queryByRole("region", { name: "Actions de la séance" })).not.toBeInTheDocument();
    // Les informations restent lisibles, y compris l'état validé écrit en texte.
    expect(screen.getByRole("heading", { name: "Squat" })).toBeInTheDocument();
    const first = screen.getByRole("group", { name: "Série 1 de Squat" });
    expect(within(first).getByText("Validée")).toBeInTheDocument();
    const second = screen.getByRole("group", { name: "Série 2 de Squat" });
    expect(within(second).getByText("Non validée")).toBeInTheDocument();
    expect(screen.getByText("2:00")).toBeInTheDocument();
    // Restent actifs : libellé et date, reprise, menu.
    expect(screen.getByRole("button", { name: "Modifier le libellé et la date" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Menu de l'application" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Reprendre" })).toBeEnabled();
  });

  it("place le focus sur l'état « terminée » puis sur « Terminer » à la reprise", async () => {
    await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    await user.click(screen.getByRole("button", { name: "Terminer" }));
    await waitFor(() =>
      expect(screen.getByRole("region", { name: "Séance terminée" })).toHaveFocus(),
    );
    await user.click(screen.getByRole("button", { name: "Reprendre" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Terminer" })).toHaveFocus());
    expect(screen.getByRole("button", { name: /^Valider la série 1 de Squat/ })).toBeEnabled();
  });

  it("« Nouvelle séance » repart d'une séance vide, la précédente reste dans l'historique", async () => {
    const first = await seedToday();
    const user = await renderToday();
    await screen.findByRole("heading", { name: "Squat" });
    await user.click(screen.getByRole("button", { name: "Terminer" }));
    await user.click(await screen.findByRole("button", { name: "Nouvelle séance" }));

    expect(await screen.findByText("Aucun exercice")).toBeInTheDocument();
    expect((await repository.get(first.id))?.endedAt).toBeTruthy();
  });

  it("ouvre une séance de l'historique par son identifiant", async () => {
    const workout = await seedToday();
    render(<WorkoutScreen workoutId={workout.id} />);
    expect(await screen.findByRole("heading", { name: "Squat" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Séance passée" })).toBeInTheDocument();
  });

  it("dit quand la séance demandée n'existe pas", async () => {
    render(<WorkoutScreen workoutId={crypto.randomUUID()} />);
    expect(await screen.findByText(/n'existe pas sur cet appareil/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Voir l'historique" })).toHaveAttribute(
      "href",
      "/historique",
    );
  });
});

describe("alerte sonore de fin de repos", () => {
  async function startRestOfSet1(user: ReturnType<typeof userEvent.setup>) {
    await screen.findByRole("heading", { name: "Squat" });
    await user.click(screen.getByRole("button", { name: "Modifier l'exercice Squat" }));
    await user.click(await screen.findByRole("radio", { name: "1:30" }));
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));
    await screen.findByText("Pause entre séries : 1:30");
    await user.click(screen.getByRole("button", { name: "Valider la série 1 de Squat" }));
  }

  it("programme la sonnerie en validant une série, l'annule en pause et la reprogramme à la reprise", async () => {
    await seedToday();
    const user = await renderToday();
    await startRestOfSet1(user);
    expect(alarm.scheduleAlarm).toHaveBeenCalledExactlyOnceWith(90, "classic");

    const toggle = screen.getByRole("button", { name: "Chrono du repos après la série 1" });
    await user.click(toggle);
    expect(alarm.cancelAlarm).toHaveBeenCalledTimes(1);
    await user.click(toggle);
    expect(alarm.scheduleAlarm).toHaveBeenCalledTimes(2);
  });

  it("annule la sonnerie en dévalidant la série", async () => {
    await seedToday();
    const user = await renderToday();
    await startRestOfSet1(user);
    await user.click(screen.getByRole("button", { name: "Valider la série 1 de Squat" }));
    expect(alarm.cancelAlarm).toHaveBeenCalled();
  });

  it("supprimer la série dont le repos tourne arrête le chrono et annule la sonnerie (#253)", async () => {
    await seedToday();
    const user = await renderToday();
    await startRestOfSet1(user);
    expect(await screen.findByRole("region", { name: "Chrono de repos" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Supprimer la série 1 de Squat" }));
    await waitFor(() =>
      expect(screen.queryByRole("region", { name: "Chrono de repos" })).not.toBeInTheDocument(),
    );
    expect(alarm.cancelAlarm).toHaveBeenCalled();
  });

  it("ne programme rien quand le son est coupé dans les réglages", async () => {
    await seedToday();
    await savePreferences(holder.database as WorkoutDatabase, {
      ...DEFAULT_PREFERENCES,
      soundEnabled: false,
    });
    const user = await renderToday();
    await startRestOfSet1(user);
    expect(alarm.scheduleAlarm).not.toHaveBeenCalled();
  });
});
