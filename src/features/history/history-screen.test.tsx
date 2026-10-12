import "fake-indexeddb/auto";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import {
  addExercise,
  createExercise,
  createSet,
  createWorkout,
  finishWorkout,
} from "@/domain/operations";
import type { Workout } from "@/domain/workout";
import { a11yViolations } from "@/test/a11y";
import {
  DexieWorkoutRepository,
  WorkoutDatabase,
} from "@/lib/repositories/dexie-workout-repository";
import { HistoryScreen, historyEntries } from "./history-screen";

const T = "2026-10-07T12:00:00.000Z";
const databases: WorkoutDatabase[] = [];
function repo() {
  const db = new WorkoutDatabase(crypto.randomUUID());
  databases.push(db);
  return new DexieWorkoutRepository(db);
}
afterEach(() => {
  for (const db of databases.splice(0)) db.close();
});

function workout(date: string, exercises: number, sets = 2, name?: string): Workout {
  let current = createWorkout({ id: crypto.randomUUID(), date, now: T, name });
  for (let i = 0; i < exercises; i++) {
    const item = createExercise({
      id: crypto.randomUUID(),
      now: T,
      exercise: { name: `Exercice ${i}` },
      sets: Array.from({ length: sets }, () => createSet(crypto.randomUUID())),
    });
    const result = addExercise(current, item, T);
    if (!result.ok) throw new Error("fixture");
    current = result.workout;
  }
  return current;
}

describe("historyEntries", () => {
  it("écarte les séances sans élément", () => {
    expect(historyEntries([workout("2026-10-07", 0), workout("2026-10-06", 1)])).toHaveLength(1);
  });
});

describe("HistoryScreen", () => {
  it("liste les séances de la plus récente à la plus ancienne, avec leur résumé", async () => {
    const repository = repo();
    await repository.save(workout("2026-10-01", 1, 3));
    await repository.save(workout("2026-10-07", 2, 2, "Haut du corps"));
    render(<HistoryScreen repository={repository} />);

    const items = await screen.findAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("Haut du corps · 2 exercices · 4 séries");
    expect(items[1]).toHaveTextContent("1 exercice · 3 séries");
  });

  it("déplie la séance sur son détail et mène à l'écran de séance", async () => {
    const repository = repo();
    await repository.save(workout("2026-10-07", 1));
    const user = userEvent.setup();
    render(<HistoryScreen repository={repository} />);
    const item = (await screen.findAllByRole("listitem"))[0] as HTMLElement;
    expect(within(item).queryByRole("link")).not.toBeInTheDocument();
    await user.click(within(item).getByText(/7 oct/));
    expect(await within(item).findByRole("link", { name: /Ouvrir la séance/ })).toHaveAttribute(
      "href",
      expect.stringMatching(/^\/\?seance=/),
    );
  });

  it("distingue une séance terminée d'une séance en cours", async () => {
    const repository = repo();
    await repository.save(finishWorkout(workout("2026-10-01", 1), T));
    await repository.save(workout("2026-10-07", 1));
    render(<HistoryScreen repository={repository} />);
    const items = await screen.findAllByRole("listitem");
    expect(items[0]).toHaveTextContent("En cours");
    expect(items[1]).toHaveTextContent("Terminée");
  });

  it("explique l'absence de séance au lieu d'afficher une liste vide", async () => {
    render(<HistoryScreen repository={repo()} />);
    expect(await screen.findByText(/Aucune séance enregistrée/)).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("signale une lecture impossible", async () => {
    const repository = repo();
    repository.list = () => Promise.reject(new Error("illisible"));
    render(<HistoryScreen repository={repository} />);
    expect(await screen.findByText(/n'ont pas pu être lues/)).toBeInTheDocument();
  });

  it("regroupe les séances par mois, du plus récent au plus ancien, un titre par mois", async () => {
    const repository = repo();
    await repository.save(workout("2026-09-30", 1));
    await repository.save(workout("2026-10-07", 1));
    await repository.save(workout("2026-10-01", 1));
    render(<HistoryScreen repository={repository} />);
    await screen.findAllByRole("listitem");
    const months = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(months).toEqual(["octobre 2026", "septembre 2026"]);
    const october = screen
      .getByRole("heading", { level: 2, name: "octobre 2026" })
      .closest("section")!;
    expect(within(october).getAllByRole("listitem")).toHaveLength(2);
    const september = screen
      .getByRole("heading", { level: 2, name: "septembre 2026" })
      .closest("section")!;
    expect(within(september).getAllByRole("listitem")).toHaveLength(1);
  });

  it("n'héberge plus la sauvegarde : elle est dans la page Compte", async () => {
    const repository = repo();
    await repository.save(workout("2026-10-07", 1));
    render(<HistoryScreen repository={repository} />);
    await screen.findAllByRole("listitem");
    expect(screen.queryByRole("button", { name: /Exporter/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Sauvegarde" })).not.toBeInTheDocument();
  });

  it("a un titre, un repère principal et aucune violation détectable", async () => {
    const repository = repo();
    await repository.save(workout("2026-10-07", 1));
    const { container } = render(<HistoryScreen repository={repository} />);
    await screen.findAllByRole("listitem");
    expect(screen.getByRole("heading", { level: 1, name: "Historique" })).toBeInTheDocument();
    expect(screen.getByRole("main")).toBeInTheDocument();
    expect(await a11yViolations(container)).toEqual([]);
  });
});

describe("historyEntries : modèles", () => {
  it("n'affiche pas les modèles", () => {
    const model: Workout = { ...workout("2026-10-07", 1), template: true };
    expect(historyEntries([model, workout("2026-10-06", 1)])).toHaveLength(1);
  });
});
