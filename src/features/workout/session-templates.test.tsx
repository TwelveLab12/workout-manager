import "fake-indexeddb/auto";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTemplate } from "@/domain/operations";
import type { Workout } from "@/domain/workout";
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

const T = "2026-10-07T12:00:00.000Z";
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
  vi.restoreAllMocks();
  database.close();
});

const UPDATE = "Mettre à jour la routine";
const VARIANT = "Enregistrer comme variante";
const SAVE = /Enregistrer comme routine/;

/** Une séance sans nom, sans routine d'origine ; `changes` la modifie avant l'affichage. */
async function renderSession(changes: Partial<Workout> = {}) {
  const workout = { ...(await seedSession(repository, [{ name: "Squat", sets: 2 }])), ...changes };
  await repository.save(workout);
  render(<WorkoutScreen workoutId={workout.id} repository={repository} />);
  await screen.findByRole("heading", { name: "Squat" });
  return userEvent.setup();
}

/** Une séance (Squat, 2 séries) démarrée depuis la routine « Push » (1 exercice, 1 série). */
async function renderLinked() {
  const origin = createTemplate({
    workout: await seedSession(repository, [{ name: "Squat", sets: 1 }]),
    id: crypto.randomUUID(),
    name: "Push",
    now: T,
    uuid: () => crypto.randomUUID(),
  });
  await repository.save(origin);
  return { origin, user: await renderSession({ name: "Push", templateId: origin.id }) };
}

async function openMenu(user: UserEvent) {
  await user.click(screen.getByRole("button", { name: "Menu de l'application" }));
  return screen.findByRole("dialog");
}
/** Ouvre la feuille par son entrée de menu. */
async function openSheet(user: UserEvent, name: string | RegExp) {
  await openMenu(user);
  await user.click(await screen.findByRole("button", { name }));
  return screen.findByRole("dialog", { name });
}
const close = async (user: UserEvent) => {
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
};
const submit = (user: UserEvent, name: string) => user.click(screen.getByRole("button", { name }));
const nameField = () => screen.getByLabelText<HTMLInputElement>(/Nom de la routine/);
const alertRegion = () => screen.getByRole("alert");
const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 100)));

/** Les routines ne s'enregistrent plus ; `result` remplace l'écriture. */
function failTemplates(result: () => Promise<void>) {
  const save = DexieWorkoutRepository.prototype.save.bind(repository);
  vi.spyOn(repository, "save").mockImplementation((w) => (w.template ? result() : save(w)));
}
const reject = () => Promise.reject(new Error("plein"));
const pending = () => new Promise<void>(() => {});

describe("lecture des routines", () => {
  it("ne lit rien pour une séance nommée, ni pour une routine", async () => {
    const list = vi.spyOn(repository, "list");
    await renderSession({ name: "Jambes" });
    await settle();
    cleanup();
    await renderSession({ template: true, templateId: crypto.randomUUID() });
    await settle();
    expect(list).not.toHaveBeenCalled();
  });

  it("une séance n'est pas une routine d'origine, même avec son identifiant", async () => {
    const other = await seedSession(repository, [{ name: "Curl", sets: 1 }]);
    const user = await renderSession({ name: "Push", templateId: other.id });
    await settle();
    const menu = await openMenu(user);
    expect(within(menu).getByRole("button", { name: SAVE })).toBeInTheDocument();
    expect(within(menu).queryByRole("button", { name: UPDATE })).toBeNull();
  });

  it("propose un nom vide quand les routines sont illisibles", async () => {
    vi.spyOn(repository, "list").mockRejectedValue(new Error("illisible"));
    const user = await renderSession();
    await settle();
    await openSheet(user, SAVE);
    expect(nameField()).toHaveValue("");
  });

  it("ignore une lecture plus vieille que la dernière", async () => {
    let answerLate: (workouts: Workout[]) => void = () => {};
    vi.spyOn(repository, "list").mockReturnValueOnce(
      new Promise((resolve) => {
        answerLate = resolve;
      }),
    );
    const user = await renderSession();
    await openSheet(user, SAVE);
    await user.type(nameField(), "Jambes");
    await submit(user, "Enregistrer");
    await screen.findByText("La routine « Jambes » est enregistrée.");
    await settle();
    await act(async () => answerLate([]));
    await close(user);
    await openSheet(user, SAVE);
    expect(nameField()).toHaveValue("Routine 2");
  });
});

describe("enregistrer comme routine, puis rouvrir", () => {
  it("propose un nouveau nom libre, pas l'ancien résultat", async () => {
    const user = await renderSession();
    await settle();
    await openSheet(user, SAVE);
    expect(nameField()).toHaveValue("Routine 1");
    await submit(user, "Enregistrer");
    await screen.findByText("La routine « Routine 1 » est enregistrée.");
    await settle();
    await close(user);
    await openSheet(user, SAVE);
    expect(nameField()).toHaveValue("Routine 2");
  });

  it("rouvrir relit les routines : une routine arrivée d'ailleurs compte à l'ouverture suivante", async () => {
    const user = await renderSession();
    await settle();
    await openSheet(user, SAVE);
    await submit(user, "Enregistrer");
    await screen.findByText("La routine « Routine 1 » est enregistrée.");
    await settle();
    await close(user);
    const other = await seedSession(repository, [{ name: "Curl", sets: 1 }]);
    await repository.save({ ...other, template: true, name: "Routine 2" });
    await openSheet(user, SAVE);
    await settle();
    await close(user);
    await openSheet(user, SAVE);
    expect(nameField()).toHaveValue("Routine 3");
  });

  it("annonce l'échec, vide l'alerte au nouvel essai et à la réouverture", async () => {
    const user = await renderSession();
    await openSheet(user, SAVE);
    failTemplates(reject);
    await submit(user, "Enregistrer");
    await waitFor(() =>
      expect(alertRegion()).toHaveTextContent("La routine n'a pas pu être enregistrée"),
    );
    failTemplates(pending);
    await submit(user, "Enregistrer");
    await waitFor(() => expect(alertRegion()).toBeEmptyDOMElement());

    failTemplates(reject);
    await submit(user, "Enregistrer");
    await waitFor(() => expect(alertRegion()).not.toBeEmptyDOMElement());
    await close(user);
    await openSheet(user, SAVE);
    expect(alertRegion()).toBeEmptyDOMElement();
  });
});

describe("enregistrer comme variante, puis rouvrir", () => {
  it("propose un nouveau nom libre, pas l'ancien résultat", async () => {
    const { user } = await renderLinked();
    await openSheet(user, VARIANT);
    await submit(user, "Enregistrer");
    await screen.findByText("La routine « Push (variante) » est enregistrée.");
    await settle();
    await close(user);
    await openSheet(user, VARIANT);
    expect(nameField()).toHaveValue("Push (variante 2)");
  });

  it("vide l'alerte d'un échec", async () => {
    const { user } = await renderLinked();
    await openSheet(user, VARIANT);
    failTemplates(reject);
    await submit(user, "Enregistrer");
    await waitFor(() => expect(alertRegion()).not.toBeEmptyDOMElement());
    await close(user);
    await openSheet(user, VARIANT);
    expect(alertRegion()).toBeEmptyDOMElement();
  });
});

describe("mettre à jour la routine d'origine", () => {
  it("rouvrir montre la routine mise à jour, pas l'ancien résultat", async () => {
    const { user } = await renderLinked();
    expect(await openSheet(user, UPDATE)).toHaveTextContent("Routine actuelle1 exercice · 1 série");
    await submit(user, "Mettre à jour");
    await screen.findByText("La routine « Push » est mise à jour.");
    await settle();
    await close(user);
    expect(await openSheet(user, UPDATE)).toHaveTextContent(
      "Routine actuelle1 exercice · 2 séries",
    );
  });

  it("rouvrir relit la routine : supprimée ailleurs, elle n'est plus proposée ensuite", async () => {
    const { origin, user } = await renderLinked();
    await openSheet(user, UPDATE);
    await submit(user, "Mettre à jour");
    await screen.findByText("La routine « Push » est mise à jour.");
    await settle();
    await close(user);
    await repository.delete(origin.id, new Date().toISOString());
    await openSheet(user, UPDATE);
    await settle();
    await close(user);
    const menu = await openMenu(user);
    expect(within(menu).getByRole("button", { name: SAVE })).toBeInTheDocument();
    expect(within(menu).queryByRole("button", { name: UPDATE })).toBeNull();
  });

  it("rouvrir vide l'alerte d'un échec", async () => {
    const { user } = await renderLinked();
    await openSheet(user, UPDATE);
    failTemplates(reject);
    await submit(user, "Mettre à jour");
    await waitFor(() => expect(alertRegion()).not.toBeEmptyDOMElement());
    await close(user);
    await openSheet(user, UPDATE);
    expect(alertRegion()).toBeEmptyDOMElement();
  });

  it("garde un renommage arrivé entre-temps, et le dit", async () => {
    const { origin, user } = await renderLinked();
    await openSheet(user, UPDATE);
    await repository.save({ ...origin, name: "Poussée" });
    await submit(user, "Mettre à jour");
    expect(await screen.findByText("La routine « Poussée » est mise à jour.")).toBeInTheDocument();
    expect(await repository.get(origin.id)).toMatchObject({ name: "Poussée", template: true });
  });

  it("annonce l'échec quand la routine ne se lit plus", async () => {
    const { user } = await renderLinked();
    await openSheet(user, UPDATE);
    vi.spyOn(repository, "get").mockRejectedValue(new Error("illisible"));
    await submit(user, "Mettre à jour");
    await waitFor(() =>
      expect(alertRegion()).toHaveTextContent("La routine n'a pas pu être mise à jour"),
    );
  });

  it("devenue une séance : échec, rien n'est écrit, et la feuille garde son résumé", async () => {
    const { origin, user } = await renderLinked();
    const dialog = await openSheet(user, UPDATE);
    const { template: _template, ...session } = origin;
    await repository.save(session);
    await submit(user, "Mettre à jour");
    await waitFor(() => expect(alertRegion()).toHaveTextContent("n'existe plus sur cet appareil"));
    await settle();
    expect(dialog).toHaveTextContent("Routine actuelle1 exercice · 1 série");
    expect((await repository.get(origin.id))?.items).toEqual(origin.items);
  });
});
