import "fake-indexeddb/auto";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  addExercise,
  createExercise,
  createRest,
  createSet,
  createWorkout,
  insertRestAfter,
} from "@/domain/operations";
import { toLocalDate } from "@/lib/format";
import { a11yViolations } from "@/test/a11y";
import {
  DexieWorkoutRepository,
  WorkoutDatabase,
} from "@/lib/repositories/dexie-workout-repository";
import { WorkoutScreen } from "./workout-screen";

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

beforeEach(async () => {
  const db = new WorkoutDatabase(crypto.randomUUID());
  databases.push(db);
  repository = new DexieWorkoutRepository(db);
  holder.repository = repository;
  holder.database = db;
  window.scrollTo = vi.fn();

  const exercise = (name: string) =>
    createExercise({
      id: crypto.randomUUID(),
      now: T,
      exercise: { name, equipment: "Barre" },
      sets: [createSet(crypto.randomUUID()), createSet(crypto.randomUUID())],
    });
  const squat = exercise("Squat");
  let result = addExercise(
    createWorkout({ id: crypto.randomUUID(), date: toLocalDate(new Date()), now: T }),
    squat,
    T,
  );
  if (!result.ok) throw new Error("fixture");
  result = addExercise(result.workout, exercise("Tirage"), T);
  if (!result.ok) throw new Error("fixture");
  result = insertRestAfter(
    result.workout,
    squat.id,
    createRest({ id: crypto.randomUUID(), now: T, durationSec: 90 }),
    T,
  );
  if (!result.ok) throw new Error("fixture");
  await repository.save(result.workout);
});
afterEach(() => {
  for (const db of databases.splice(0)) db.close();
});

async function renderLoaded() {
  const view = render(<WorkoutScreen workoutId={null} />);
  await screen.findByRole("heading", { name: "Squat" });
  return { ...view, user: userEvent.setup() };
}

/** La séance du jour devient issue d'une routine (vide) qui porte ce nom (ADR 0047). */
async function linkToRoutine(name: string) {
  const [session] = await repository.list();
  const origin = {
    ...createWorkout({ id: crypto.randomUUID(), date: "2026-10-01", now: T }),
    template: true as const,
    name,
  };
  await repository.save(origin);
  await repository.save({ ...session!, templateId: origin.id });
}

/** « Réorganiser » vit dans le menu de l'application (actions de la page). */
async function enterReorder(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "Menu de l'application" }));
  const dialog = await screen.findByRole("dialog");
  await user.click(within(dialog).getByRole("button", { name: "Réorganiser" }));
  const done = await screen.findByRole("button", { name: "Terminer la réorganisation" });
  // L'écran donne le focus à la sortie du mode un instant après l'avoir affichée. Sans cette attente,
  // il peut le reprendre à l'élément que le test vient de choisir (#250).
  await waitFor(() => expect(done).toHaveFocus());
}

describe("WorkoutScreen (accessibilité)", () => {
  it("n'a aucune violation détectable sans mise en page", async () => {
    const { container } = await renderLoaded();
    expect(await a11yViolations(container)).toEqual([]);
  });

  it("expose les repères : en-tête, contenu principal, région d'actions nommée, un seul h1", async () => {
    await renderLoaded();
    expect(screen.getByRole("banner")).toBeInTheDocument();
    expect(screen.getByRole("main")).toHaveAttribute("id", "contenu");
    expect(screen.getByRole("region", { name: "Actions de la séance" })).toBeInTheDocument();
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    // Les noms des boutons d'une série se distinguent d'un exercice à l'autre.
    const names = screen
      .getAllByRole("button", { name: /^Valider la série/ })
      .map((b) => b.getAttribute("aria-label"));
    expect(new Set(names).size).toBe(names.length);
  });

  it("garde l'ordre du DOM : en-tête, séance, barre d'actions, et aucun tabindex positif", async () => {
    const { container } = await renderLoaded();
    expect(
      container.querySelectorAll("[tabindex]:not([tabindex='0']):not([tabindex='-1'])"),
    ).toHaveLength(0);
    const banner = screen.getByRole("banner");
    const main = screen.getByRole("main");
    const nav = screen.getByRole("region", { name: "Actions de la séance" });
    expect(banner.compareDocumentPosition(main) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(main.compareDocumentPosition(nav) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("séance terminée (lecture seule) : sans violation, les valeurs et l'état validé en texte", async () => {
    const { container, user } = await renderLoaded();
    await user.click(screen.getByRole("button", { name: /^Valider la série 1 de Squat/ }));
    await user.click(screen.getByRole("button", { name: "Terminer" }));
    await screen.findByRole("region", { name: "Séance terminée" });
    expect(await a11yViolations(container)).toEqual([]);
    expect(screen.getByRole("group", { name: "Série 1 de Squat" })).toHaveTextContent("Validée");
  });

  it("poignées de déplacement : nom constant, atteignables au clavier, saisie annoncée en français", async () => {
    const { container, user } = await renderLoaded();
    await enterReorder(user);
    const handle = screen.getByRole("button", { name: "Déplacer l'exercice Squat" });
    expect(handle).toHaveAttribute("tabindex", "0");
    expect(handle).toHaveAttribute("aria-roledescription", "élément réordonnable");
    expect(await a11yViolations(container)).toEqual([]);

    handle.focus();
    await user.keyboard(" ");
    await waitFor(() =>
      expect(
        screen
          .getAllByRole("status")
          .some((region) => /Squat, position 1 sur 2/.test(region.textContent ?? "")),
      ).toBe(true),
    );
    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(
        screen
          .getAllByRole("status")
          .some((region) => /Déplacement annulé/.test(region.textContent ?? "")),
      ).toBe(true),
    );
    expect(handle).toHaveFocus();
  });

  it("mode Réorganiser : sans violation, séries dépliées comprises, entrée par le menu et focus sur la sortie", async () => {
    const { container, user } = await renderLoaded();
    await enterReorder(user);
    // Le focus est sur la sortie du mode, qui remplace la barre du bas.
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Terminer la réorganisation" })).toHaveFocus(),
    );
    expect(await a11yViolations(container)).toEqual([]);
    const series = screen.getByRole("button", { name: "Séries de Squat" });
    await user.click(series);
    const panel = document.getElementById(series.getAttribute("aria-controls")!);
    expect(panel).toBeVisible();
    expect(await a11yViolations(container)).toEqual([]);
    // Toutes les commandes du mode font au moins 44 px (classes `size-11`), au doigt comme à la souris.
    for (const name of [/^Déplacer/, /^Monter/, /^Descendre/]) {
      for (const button of screen.getAllByRole("button", { name })) {
        expect(button.className).toContain("size-11");
      }
    }
  });

  it("mode Réorganiser : Échap ne quitte pas le mode, et le clavier de la poignée reste annoncé en français", async () => {
    const { user } = await renderLoaded();
    await enterReorder(user);
    const handle = screen.getByRole("button", { name: "Déplacer l'exercice Squat" });
    expect(handle).toHaveAttribute("aria-roledescription", "élément réordonnable");
    expect(handle.className).toContain("touch-none");
    handle.focus();
    await user.keyboard(" ");
    await waitFor(() =>
      expect(
        screen
          .getAllByRole("status")
          .some((region) => /Squat, position 1 sur 2/.test(region.textContent ?? "")),
      ).toBe(true),
    );
    await user.keyboard("{Escape}");
    expect(screen.getByRole("button", { name: "Terminer la réorganisation" })).toBeInTheDocument();
  });

  it("enregistrer comme routine : formulaire puis résultat sans violation, focus sur l'annonce", async () => {
    const { user } = await renderLoaded();
    await user.click(screen.getByRole("button", { name: "Menu de l'application" }));
    await user.click(await screen.findByRole("button", { name: /Enregistrer comme routine/ }));
    const dialog = await screen.findByRole("dialog");
    expect(await a11yViolations(dialog)).toEqual([]);
    expect(within(dialog).getByLabelText(/Nom de la routine/)).toHaveFocus();
    // Le nom proposé (« Routine 1 ») est sélectionné : la frappe le remplace.
    await user.keyboard("Jambes A");
    await user.keyboard("{Enter}");
    const status = await within(dialog).findByRole("status");
    expect(status).toHaveTextContent("La routine « Jambes A » est enregistrée.");
    await waitFor(() => expect(status).toHaveFocus());
    expect(await a11yViolations(dialog)).toEqual([]);
  });

  it("enregistrer comme routine : la feuille prend le focus dans l'appui, Échap le rend au menu", async () => {
    const { user } = await renderLoaded();
    // Une lecture qui ne répond plus : la feuille ne l'attend pas. Une attente entre la fermeture du
    // menu et l'ouverture de la feuille ferait passer le focus par le corps de la page (WCAG 2.4.3).
    repository.list = () => new Promise(() => {});
    const menu = screen.getByRole("button", { name: "Menu de l'application" });
    await user.click(menu);
    await user.click(await screen.findByRole("button", { name: /Enregistrer comme routine/ }));
    const dialog = await screen.findByRole("dialog", { name: "Enregistrer comme routine" });
    await waitFor(() => expect(within(dialog).getByLabelText(/Nom de la routine/)).toHaveFocus());
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(menu).toHaveFocus();
  });

  it("mettre à jour la routine d'origine : confirmation puis résultat sans violation, au clavier seul", async () => {
    await linkToRoutine("Push");
    const { user } = await renderLoaded();
    const menu = screen.getByRole("button", { name: "Menu de l'application" });
    await user.click(menu);
    await user.click(await screen.findByRole("button", { name: "Mettre à jour la routine" }));
    const dialog = await screen.findByRole("dialog", { name: "Mettre à jour la routine" });
    // Le dialogue est décrit par ce qu'il remplace, annoncé à l'ouverture.
    expect(dialog).toHaveAccessibleDescription(/de « Push » seront remplacés/);
    expect(await a11yViolations(dialog)).toEqual([]);
    // Le premier bouton atteint est le moins risqué : rien ne garde l'ancienne version.
    const cancel = within(dialog).getByRole("button", { name: "Annuler" });
    await waitFor(() => expect(cancel).toHaveFocus());
    await user.tab();
    expect(within(dialog).getByRole("button", { name: "Mettre à jour" })).toHaveFocus();
    await user.keyboard("{Enter}");
    const status = await within(dialog).findByRole("status");
    expect(status).toHaveTextContent("La routine « Push » est mise à jour.");
    await waitFor(() => expect(status).toHaveFocus());
    expect(await a11yViolations(dialog)).toEqual([]);
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(menu).toHaveFocus();
  });

  it("enregistrer comme variante : sans violation, focus sur le nom proposé, Échap le rend au menu", async () => {
    await linkToRoutine("Push");
    const { user } = await renderLoaded();
    const menu = screen.getByRole("button", { name: "Menu de l'application" });
    await user.click(menu);
    await user.click(await screen.findByRole("button", { name: "Enregistrer comme variante" }));
    const dialog = await screen.findByRole("dialog", { name: "Enregistrer comme variante" });
    // Le focus va au champ : la description annonce ce qui distingue la variante de la mise à jour.
    expect(dialog).toHaveAccessibleDescription(/« Push » reste inchangée/);
    expect(await a11yViolations(dialog)).toEqual([]);
    const input = within(dialog).getByLabelText(/Nom de la routine/);
    await waitFor(() => expect(input).toHaveFocus());
    expect(input).toHaveValue("Push (variante)");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(menu).toHaveFocus();
  });

  it("mode série par série : sans violation, dialogue nommé, utilisable au clavier", async () => {
    const { user } = await renderLoaded();
    await user.click(screen.getByRole("button", { name: "Mode série par série" }));
    const dialog = await screen.findByRole("dialog");
    expect(await a11yViolations(dialog)).toEqual([]);
    const next = within(dialog).getByRole("button", { name: "Série suivante" });
    next.focus();
    await user.keyboard("{Enter}");
    // Le bouton garde le focus à chaque étape, même arrivé en bout de liste (aria-disabled).
    expect(next).toHaveFocus();
    await user.keyboard("{Enter}{Enter}");
    expect(next).toHaveFocus();
    expect(next).toHaveAttribute("aria-disabled", "true");
    expect(await a11yViolations(dialog)).toEqual([]);
  });

  it("mode série par série : le repos entre exercices est sans violation", async () => {
    const { user } = await renderLoaded();
    await user.click(screen.getByRole("button", { name: "Mode série par série" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Série suivante" }));
    const rest = within(dialog).getByRole("group", { name: "Repos avant l'exercice suivant" });
    expect(await a11yViolations(dialog)).toEqual([]);
    const toggle = within(rest).getByRole("button", {
      name: "Chrono du repos avant l'exercice suivant",
    });
    toggle.focus();
    await user.keyboard("{Enter}");
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(await a11yViolations(dialog)).toEqual([]);
  });

  it("bandeau du chrono : sans violation, entre l'en-tête et la séance, utilisable au clavier", async () => {
    const { container, user } = await renderLoaded();
    await user.click(screen.getByRole("button", { name: "Lancer la pause" }));
    const banner = screen.getByRole("region", { name: "Chrono de repos" });
    expect(await a11yViolations(container)).toEqual([]);
    expect(
      screen.getByRole("banner").compareDocumentPosition(banner) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      banner.compareDocumentPosition(screen.getByRole("main")) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    const pause = within(banner).getByRole("button", { name: "Pause du chrono" });
    pause.focus();
    await user.keyboard("{Enter}");
    expect(pause).toHaveAttribute("aria-pressed", "true");
    const stop = within(banner).getByRole("button", { name: "Arrêter le chrono" });
    stop.focus();
    await user.keyboard("{Enter}");
    expect(screen.queryByRole("region", { name: "Chrono de repos" })).not.toBeInTheDocument();
  });

  it("saisit les répétitions et valide une série au clavier seul", async () => {
    const { user } = await renderLoaded();
    const reps = screen.getByRole("textbox", { name: "Reps, série 1 de Squat" });
    reps.focus();
    // Atteint au clavier, le champ a sa valeur sélectionnée : la frappe la remplace.
    await user.keyboard("12");
    expect(reps).toHaveValue("12");

    const check = screen.getByRole("button", { name: "Valider la série 1 de Squat" });
    check.focus();
    await user.keyboard("{Enter}");
    expect(check).toHaveAttribute("aria-pressed", "true");
  });

  it("garde « Supprimer » hors du parcours clavier tant que la ligne n'est pas glissée", async () => {
    await renderLoaded();
    const hidden = screen
      .getAllByText("Supprimer", { selector: "button[aria-hidden] span" })[0]
      ?.closest("button");
    // `inert` : ni focalisable, ni dans l'arbre d'accessibilité.
    expect(hidden).toHaveAttribute("inert");
  });

  it("glisse une ligne pour découvrir « Supprimer », qui devient atteignable", async () => {
    await renderLoaded();
    const row = screen
      .getByRole("button", { name: "Valider la série 1 de Squat" })
      .closest("div[class*='touch-pan-y']") as HTMLElement;
    fireEvent.pointerDown(row, { clientX: 300, pointerId: 1 });
    fireEvent.pointerMove(row, { clientX: 180, pointerId: 1 });
    fireEvent.pointerUp(row, { clientX: 180, pointerId: 1 });

    const del = within(row).getByText("Supprimer", { selector: "button span" }).closest("button");
    expect(del).not.toHaveAttribute("inert");
    fireEvent.click(del as HTMLElement);
    expect(
      screen.queryByRole("button", { name: "Valider la série 2 de Squat" }),
    ).not.toBeInTheDocument();
  });

  it("un petit mouvement ne découvre pas « Supprimer » (un appui reste un appui)", async () => {
    await renderLoaded();
    const row = screen
      .getByRole("button", { name: "Valider la série 1 de Squat" })
      .closest("div[class*='touch-pan-y']") as HTMLElement;
    fireEvent.pointerDown(row, { clientX: 300, pointerId: 1 });
    fireEvent.pointerMove(row, { clientX: 295, pointerId: 1 });
    fireEvent.pointerUp(row, { clientX: 295, pointerId: 1 });
    expect(
      within(row).getByText("Supprimer", { selector: "button span" }).closest("button"),
    ).toHaveAttribute("inert");
  });
});

describe("WorkoutScreen : feuilles (modale, focus, clavier)", () => {
  it("ouvre l'édition d'un exercice, déplace le focus dedans et le rend à Échap", async () => {
    const { user } = await renderLoaded();
    const trigger = screen.getByRole("button", { name: "Modifier l'exercice Squat" });
    await user.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: "Modifier l'exercice" });
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));

    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(trigger).toHaveFocus();
  });

  it("édite la variante d'une série : sans violation, focus dans la feuille, rendu à Échap", async () => {
    const { user } = await renderLoaded();
    await user.click(screen.getByRole("button", { name: "Modifier la série 1 de Squat" }));
    const dialog = await screen.findByRole("dialog", { name: "Modifier la série 1" });
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    expect(await a11yViolations(dialog)).toEqual([]);
    expect(
      within(dialog).getByRole("checkbox", { name: /Enchaîner sans pause/ }),
    ).toBeInTheDocument();

    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("ajoute une série par un formulaire accessible, sans violation, focus rendu à Échap", async () => {
    const { user } = await renderLoaded();
    const add = screen.getAllByRole("button", { name: /Série\s*: ajouter/ })[0] as HTMLElement;
    await user.click(add);
    const dialog = await screen.findByRole("dialog", { name: "Nouvelle série 3" });
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    expect(await a11yViolations(dialog)).toEqual([]);

    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(add).toHaveFocus();
  });

  it("édite le libellé et la date au clavier, focus dans la feuille puis rendu à Échap", async () => {
    const { user } = await renderLoaded();
    const trigger = screen.getByRole("button", { name: "Modifier le libellé et la date" });
    await user.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: "Modifier la séance" });
    await waitFor(() => expect(within(dialog).getByLabelText(/Libellé/)).toHaveFocus());
    expect(await a11yViolations(dialog)).toEqual([]);

    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(trigger).toHaveFocus();
  });

  it("rend le focus au bouton d'origine après un enchaînement recherche → création", async () => {
    const { user } = await renderLoaded();
    const add = screen.getByRole("button", { name: "+ Exercice" });
    await user.click(add);
    await user.type(await screen.findByLabelText("Nom de l'exercice"), "Curl");
    await user.click(screen.getByRole("button", { name: /Créer « Curl »/ }));
    await user.click(await screen.findByRole("button", { name: "Ajouter à la séance" }));

    await screen.findByRole("heading", { name: "Curl" });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(add).toHaveFocus();
  });

  it("la recherche d'exercice (avec ses « Réglages ») est sans violation, et le focus revient à « + Exercice »", async () => {
    const { user } = await renderLoaded();
    const add = screen.getByRole("button", { name: "+ Exercice" });
    await user.click(add);
    const search = await screen.findByRole("dialog");
    const customize = await within(search).findByRole("button", {
      name: "Ajouter Squat avec d'autres réglages",
    });
    expect(await a11yViolations(search)).toEqual([]);

    await user.click(customize);
    const form = await screen.findByRole("dialog", { name: "Ajouter avec d'autres réglages" });
    expect(await a11yViolations(form)).toEqual([]);
    await user.click(within(form).getByRole("button", { name: "Ajouter à la séance" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(add).toHaveFocus();
  });

  it("n'a aucune violation avec une feuille de formulaire ouverte", async () => {
    const { user } = await renderLoaded();
    await user.click(screen.getByRole("button", { name: "+ Repos" }));
    const dialog = await screen.findByRole("dialog");
    expect(await a11yViolations(dialog)).toEqual([]);
  });

  it("regroupe les choix par fieldset/legend et nomme les boutons de durée", async () => {
    const { user } = await renderLoaded();
    await user.click(screen.getByRole("button", { name: "Modifier l\'exercice Squat" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("group", { name: /Équipement/ })).toBeInTheDocument();
    expect(within(dialog).getByRole("radio", { name: "Barre" })).toBeChecked();
    expect(await a11yViolations(dialog)).toEqual([]);
  });

  it("annonce l'annulation possible dans une région d'état", async () => {
    const { user } = await renderLoaded();
    await user.click(screen.getByRole("button", { name: "Supprimer la série 2 de Squat" }));
    const status = screen
      .getAllByRole("status")
      .find((el) => el.textContent?.includes("Série supprimée"));
    expect(status).toBeDefined();
    expect(
      within(status as HTMLElement).getByRole("button", { name: "Annuler" }),
    ).toBeInTheDocument();
  });
});

describe("WorkoutScreen : focus après une suppression (WCAG 2.4.3)", () => {
  it("supprimer une série depuis son menu pose le focus sur la série voisine", async () => {
    const { user } = await renderLoaded();
    await user.click(screen.getByRole("button", { name: "Supprimer la série 2 de Squat" }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Modifier la série 1 de Squat" })).toHaveFocus(),
    );
  });

  it("supprimer une série par glissement pose aussi le focus sur la voisine", async () => {
    await renderLoaded();
    const row = screen
      .getByRole("button", { name: "Valider la série 1 de Squat" })
      .closest("div[class*='touch-pan-y']") as HTMLElement;
    fireEvent.pointerDown(row, { clientX: 300, pointerId: 1 });
    fireEvent.pointerMove(row, { clientX: 180, pointerId: 1 });
    fireEvent.pointerUp(row, { clientX: 180, pointerId: 1 });
    fireEvent.click(within(row).getByText("Supprimer", { selector: "button span" }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Modifier la série 1 de Squat" })).toHaveFocus(),
    );
  });

  it("supprimer un exercice pose le focus sur l'exercice voisin", async () => {
    const { user } = await renderLoaded();
    await user.click(screen.getByRole("button", { name: "Modifier l\'exercice Squat" }));
    await user.click(await screen.findByRole("button", { name: "Supprimer l\'exercice" }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Modifier l'exercice Tirage" })).toHaveFocus(),
    );
  });

  it("supprimer le dernier exercice restant rend le focus à « + Exercice »", async () => {
    const { user } = await renderLoaded();
    for (const name of ["Squat", "Tirage"]) {
      await user.click(screen.getByRole("button", { name: `Modifier l'exercice ${name}` }));
      await user.click(await screen.findByRole("button", { name: "Supprimer l'exercice" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    }
    await waitFor(() => expect(screen.getByRole("button", { name: "+ Exercice" })).toHaveFocus());
  });

  it("supprimer une pause pose le focus sur l'exercice qui la précède", async () => {
    const { user } = await renderLoaded();
    await user.click(screen.getByRole("button", { name: "Supprimer la pause" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Modifier l'exercice Squat" })).toHaveFocus(),
    );
  });

  it("« Annuler » remet l'élément restauré sous le focus", async () => {
    const { user } = await renderLoaded();
    await user.click(screen.getByRole("button", { name: "Supprimer la série 2 de Squat" }));
    await user.click(await screen.findByRole("button", { name: "Annuler" }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Modifier la série 2 de Squat" })).toHaveFocus(),
    );
  });

  it("Ctrl+Z annule la dernière suppression, sans atteindre le bouton", async () => {
    const { user } = await renderLoaded();
    await user.click(screen.getByRole("button", { name: "Supprimer la série 2 de Squat" }));
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "Valider la série 2 de Squat" }),
      ).not.toBeInTheDocument(),
    );

    await user.keyboard("{Control>}z{/Control}");
    expect(
      await screen.findByRole("button", { name: "Valider la série 2 de Squat" }),
    ).toBeInTheDocument();
  });
});
