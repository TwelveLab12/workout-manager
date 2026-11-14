import "fake-indexeddb/auto";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  addExercise,
  createExercise,
  createSet,
  createTemplate,
  createWorkout,
} from "@/domain/operations";
import type { Workout } from "@/domain/workout";
import { a11yViolations } from "@/test/a11y";
import {
  DexieWorkoutRepository,
  WorkoutDatabase,
} from "@/lib/repositories/dexie-workout-repository";
import { TemplatesScreen, templateEntries } from "./templates-screen";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }), usePathname: () => "/routines" }));

const T = "2026-10-07T12:00:00.000Z";
const databases: WorkoutDatabase[] = [];
function repo() {
  const db = new WorkoutDatabase(crypto.randomUUID());
  databases.push(db);
  return new DexieWorkoutRepository(db);
}
afterEach(() => {
  cleanup();
  push.mockClear();
  for (const db of databases.splice(0)) db.close();
});

function template(name: string | undefined, exercises = 2): Workout {
  let current = createWorkout({ id: crypto.randomUUID(), date: "2026-10-07", now: T });
  for (let i = 0; i < exercises; i++) {
    const item = createExercise({
      id: crypto.randomUUID(),
      now: T,
      exercise: { name: `Exercice ${i}` },
      sets: [
        createSet(crypto.randomUUID(), { done: true, weight: 50 }),
        createSet(crypto.randomUUID(), { done: true, weight: 50 }),
      ],
    });
    const result = addExercise(current, item, T);
    if (!result.ok) throw new Error("fixture");
    current = result.workout;
  }
  return createTemplate({
    workout: current,
    id: crypto.randomUUID(),
    name: name ?? "",
    now: T,
    uuid: () => crypto.randomUUID(),
  });
}

describe("templateEntries", () => {
  it("ne garde que les routines, par nom, celles sans nom en dernier", () => {
    const session = createWorkout({ id: crypto.randomUUID(), date: "2026-10-07", now: T });
    const names = templateEntries([
      template("Pull"),
      session,
      template(undefined),
      template("Push"),
    ]).map((t) => t.name);
    expect(names).toEqual(["Pull", "Push", undefined]);
  });
});

describe("TemplatesScreen", () => {
  it("explique comment créer une routine quand il n'y en a pas", async () => {
    render(<TemplatesScreen repository={repo()} />);
    expect(await screen.findByText(/Aucune routine pour le moment/)).toHaveTextContent(
      /« Nouvelle routine ».*« Enregistrer comme routine »/,
    );
    expect(screen.getByRole("heading", { level: 1, name: "Routines" })).toBeInTheDocument();
  });

  it("« Nouvelle routine » ouvre une routine neuve sous un identifiant tiré à l'appui, sans rien enregistrer", async () => {
    const repository = repo();
    const user = userEvent.setup();
    render(<TemplatesScreen repository={repository} />);
    await screen.findByText(/Aucune routine pour le moment/);
    await user.click(screen.getByRole("button", { name: "Nouvelle routine" }));
    expect(push).toHaveBeenCalledWith(
      expect.stringMatching(/^\/\?seance=[0-9a-f-]{36}&nouvelle=routine$/),
    );
    await user.click(screen.getByRole("button", { name: "Nouvelle routine" }));
    expect(push.mock.calls[1]?.[0]).not.toBe(push.mock.calls[0]?.[0]);
    expect(await repository.list()).toEqual([]);
  });

  it("liste les routines avec leur résumé et leurs exercices, et mène à leur édition", async () => {
    const repository = repo();
    await repository.save(template("Haut du corps A", 2));
    const saved = (await repository.list())[0]!;
    render(<TemplatesScreen repository={repository} />);
    const heading = await screen.findByRole("heading", { level: 2, name: "Haut du corps A" });
    expect(heading.parentElement).toHaveTextContent("2 exercices · 4 séries");
    const card = heading.closest("li")!;
    expect(
      within(within(card).getByRole("list"))
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["Exercice 0, 2 séries", "Exercice 1, 2 séries"]);
    expect(screen.getByRole("link", { name: "Modifier Haut du corps A" })).toHaveAttribute(
      "href",
      `/?seance=${saved.id}`,
    );
  });

  it("démarre une séance du jour depuis la routine : séries à valider, routine inchangée", async () => {
    const repository = repo();
    const source = template("Pull");
    await repository.save(source);
    const user = userEvent.setup();
    render(<TemplatesScreen repository={repository} />);
    await user.click(
      await screen.findByRole("button", { name: "Démarrer une séance depuis Pull" }),
    );

    await waitFor(() => expect(push).toHaveBeenCalledWith("/"));
    const all = await repository.list();
    const session = all.find((w) => !w.template)!;
    // La séance garde sa routine d'origine, pour la mettre à jour ensuite (ADR 0047).
    expect(session).toMatchObject({ name: "Pull", endedAt: null, templateId: source.id });
    const first = session.items[0];
    expect(first?.type === "exercise" ? first.sets.map((s) => s.done) : []).toEqual([false, false]);
    expect(all.find((w) => w.template)).toMatchObject({ id: source.id, updatedAt: T });
  });

  it("supprime après confirmation, sans toucher aux autres, et annonce le résultat", async () => {
    const repository = repo();
    await repository.save(template("Pull"));
    await repository.save(template("Push"));
    const user = userEvent.setup();
    render(<TemplatesScreen repository={repository} />);
    await user.click(await screen.findByRole("button", { name: "Supprimer Pull" }));
    const group = screen.getByRole("group", { name: "Supprimer Pull" });
    await user.click(within(group).getByRole("button", { name: "Annuler" }));
    expect(screen.getByRole("heading", { level: 2, name: "Pull" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Supprimer Pull" }));
    await user.click(screen.getByRole("button", { name: "Confirmer la suppression" }));
    await waitFor(() =>
      expect(screen.queryByRole("heading", { level: 2, name: "Pull" })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("status")).toHaveTextContent("Routine « Pull » supprimée.");
    expect(screen.getByRole("heading", { level: 2, name: "Push" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Routines" })).toHaveFocus();
    expect((await repository.list()).filter((w) => w.template)).toHaveLength(1);
  });

  it("n'a aucune violation détectable, liste et confirmation comprises", async () => {
    const repository = repo();
    await repository.save(template("Pull"));
    const user = userEvent.setup();
    const { container } = render(<TemplatesScreen repository={repository} />);
    await screen.findByRole("heading", { level: 2, name: "Pull" });
    expect(await a11yViolations(container)).toEqual([]);
    await user.click(screen.getByRole("button", { name: "Supprimer Pull" }));
    expect(await a11yViolations(container)).toEqual([]);
    // Clavier : le focus passe à « Annuler », qui referme et rend le focus à « Supprimer ».
    expect(screen.getByRole("button", { name: "Annuler" })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(screen.queryByRole("group", { name: "Supprimer Pull" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Supprimer Pull" })).toHaveFocus();
  });
});
