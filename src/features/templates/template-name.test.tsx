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
import {
  nextTemplateName,
  nextVariantName,
  TEMPLATE_NAME_MAX_LENGTH,
  templatePageTitle,
} from "./template-name";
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

  it("ne répète pas « Routine » quand le nom commence par ce mot (nom généré)", () => {
    expect(templatePageTitle({ name: "Routine 3" })).toBe("Routine 3");
    expect(templatePageTitle({ name: "routine du lundi" })).toBe("routine du lundi");
    expect(templatePageTitle({ name: "Routines courtes" })).toBe("Routine : Routines courtes");
  });
});

describe("nextTemplateName", () => {
  const routine = (name?: string) => ({ name, template: true as const });
  const session = (name?: string) => ({ name });

  it("numérote à partir du nombre de routines enregistrées, séances exclues", () => {
    expect(nextTemplateName([])).toBe("Routine 1");
    expect(nextTemplateName([routine("Push"), routine(), session("Routine 3")])).toBe("Routine 3");
  });

  it("passe au premier numéro libre quand « nombre + 1 » est déjà pris (après une suppression)", () => {
    // « Routine 2 » supprimée : il en reste deux, mais « Routine 3 » existe déjà.
    expect(nextTemplateName([routine("Routine 1"), routine("Routine 3")])).toBe("Routine 4");
    expect(nextTemplateName([routine(" routine 2 "), routine("Routine 3")])).toBe("Routine 4");
  });
});

describe("nextVariantName (ADR 0047)", () => {
  const routine = (name?: string) => ({ name, template: true as const });
  const session = (name?: string) => ({ name });

  it("ajoute « (variante) » au nom de la routine d'origine", () => {
    expect(nextVariantName({ name: "Push" }, [routine("Push")])).toBe("Push (variante)");
  });

  it("numérote jusqu'au premier nom libre, sans casse ni espaces autour, séances exclues", () => {
    const workouts = [
      routine("Push"),
      routine(" push (VARIANTE) "),
      routine("Push (variante 2)"),
      session("Push (variante 3)"),
    ];
    expect(nextVariantName({ name: "Push" }, workouts)).toBe("Push (variante 3)");
  });

  it("raccourcit un long nom pour que la variante tienne dans le champ", () => {
    const long = "A".repeat(TEMPLATE_NAME_MAX_LENGTH);
    const name = nextVariantName({ name: long }, [routine(long)]);
    expect(name).toHaveLength(TEMPLATE_NAME_MAX_LENGTH);
    expect(name.endsWith(" (variante)")).toBe(true);
  });

  it("une routine d'origine sans nom donne « Routine N », comme une routine neuve", () => {
    expect(nextVariantName({ name: undefined }, [routine(), routine("Push")])).toBe("Routine 3");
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
