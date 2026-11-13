import "fake-indexeddb/auto";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { addExercise, createExercise, createTemplate, createWorkout } from "@/domain/operations";
import type { Workout } from "@/domain/workout";
import { WorkoutScreen } from "@/features/workout/workout-screen";
import {
  DexieWorkoutRepository,
  WorkoutDatabase,
} from "@/lib/repositories/dexie-workout-repository";
import { templatePageTitle } from "./template-name";
import { TemplatesScreen } from "./templates-screen";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/routines",
}));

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
afterEach(() => {
  for (const db of databases.splice(0)) db.close();
});

function unnamedTemplate(): Workout {
  const result = addExercise(
    createWorkout({ id: crypto.randomUUID(), date: "2026-10-07", now: T }),
    createExercise({ id: crypto.randomUUID(), now: T, exercise: { name: "Squat" } }),
    T,
  );
  if (!result.ok) throw new Error("fixture");
  return createTemplate({
    workout: result.workout,
    id: crypto.randomUUID(),
    name: "",
    now: T,
    uuid: () => crypto.randomUUID(),
  });
}

describe("templatePageTitle", () => {
  it("préfixe le nom de la routine, sans doubler « Routine » quand elle n'en a pas", () => {
    expect(templatePageTitle({ name: "Jambes A" })).toBe("Routine : Jambes A");
    expect(templatePageTitle({ name: undefined })).toBe("Routine sans nom");
  });
});

describe("routine sans nom", () => {
  it("porte le même libellé sur sa carte, le titre de son écran et celui de l'onglet (WCAG 3.2.4)", async () => {
    const db = new WorkoutDatabase(crypto.randomUUID());
    databases.push(db);
    const repository = new DexieWorkoutRepository(db);
    holder.repository = repository;
    holder.database = db;
    window.scrollTo = vi.fn();
    const template = unnamedTemplate();
    await repository.save(template);

    render(<TemplatesScreen repository={repository} />);
    const label = (await screen.findByRole("heading", { level: 2 })).textContent ?? "";
    expect(label).toBe("Routine sans nom");
    cleanup();

    render(<WorkoutScreen workoutId={template.id} />);
    expect(await screen.findByRole("heading", { level: 1, name: label })).toBeInTheDocument();
    // Le titre de page est posé par un effet, après l'affichage du h1 : on l'attend.
    await waitFor(() => expect(document.title).toBe(`${label} | Workout Manager`));
  });
});
