import "fake-indexeddb/auto";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addExercise, createExercise, createSet, createWorkout } from "@/domain/operations";
import type { Workout } from "@/domain/workout";
import { a11yViolations } from "@/test/a11y";
import { exportBackup, parseBackup } from "@/lib/import-export/backup";
import {
  DexieWorkoutRepository,
  WorkoutDatabase,
} from "@/lib/repositories/dexie-workout-repository";
import { BackupActions } from "./backup-actions";
import * as download from "./download";

const T = "2026-10-07T12:00:00.000Z";
const databases: WorkoutDatabase[] = [];

function repo() {
  const db = new WorkoutDatabase(crypto.randomUUID());
  databases.push(db);
  return new DexieWorkoutRepository(db);
}

function sample(date = "2026-10-07"): Workout {
  const squat = createExercise({
    id: crypto.randomUUID(),
    now: T,
    exercise: { name: "Squat" },
    sets: [createSet(crypto.randomUUID())],
  });
  const result = addExercise(createWorkout({ id: crypto.randomUUID(), date, now: T }), squat, T);
  if (!result.ok) throw new Error("fixture");
  return result.workout;
}

const fileOf = (content: string) =>
  new File([content], "sauvegarde.json", { type: "application/json" });
const fileInput = (container: HTMLElement) =>
  container.querySelector<HTMLInputElement>('input[type="file"]') as HTMLInputElement;

let downloads: { filename: string; content: string }[];
beforeEach(() => {
  downloads = [];
  vi.spyOn(download, "downloadTextFile").mockImplementation((filename, content) => {
    downloads.push({ filename, content });
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  for (const db of databases.splice(0)) db.close();
});

describe("BackupActions : export", () => {
  it("télécharge toutes les séances dans un fichier daté, relisible par l'import", async () => {
    const repository = repo();
    const workouts = [sample("2026-10-07"), sample("2026-10-01")];
    for (const workout of workouts) await repository.save(workout);
    render(<BackupActions repository={repository} />);

    await userEvent.click(screen.getByRole("button", { name: "Exporter mes séances" }));

    await waitFor(() => expect(downloads).toHaveLength(1));
    expect(downloads[0]?.filename).toMatch(/^workout-manager-\d{4}-\d{2}-\d{2}\.json$/);
    const parsed = parseBackup(downloads[0]?.content ?? "");
    expect(parsed.ok && parsed.workouts.map((w) => w.id).sort()).toEqual(
      workouts.map((w) => w.id).sort(),
    );
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("2 séances exportées."),
    );
  });

  it("signale une lecture impossible", async () => {
    const repository = repo();
    repository.list = () => Promise.reject(new Error("illisible"));
    render(<BackupActions repository={repository} />);
    await userEvent.click(screen.getByRole("button", { name: "Exporter mes séances" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("L'export a échoué");
  });
});

describe("BackupActions : import", () => {
  it("importe une sauvegarde valide et prévient la liste", async () => {
    const repository = repo();
    const onImported = vi.fn();
    const { container } = render(<BackupActions repository={repository} onImported={onImported} />);
    const workouts = [sample(), sample("2026-10-02")];

    await userEvent.upload(fileInput(container), fileOf(exportBackup(workouts, T)));

    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(
        "Import terminé : 2 ajoutées, 0 mise à jour, 0 déjà à jour.",
      ),
    );
    expect(await repository.list()).toHaveLength(2);
    expect(onImported).toHaveBeenCalledTimes(1);
  });

  it("rejouer le même fichier n'écrit rien et ne rafraîchit pas", async () => {
    const repository = repo();
    const onImported = vi.fn();
    const { container } = render(<BackupActions repository={repository} onImported={onImported} />);
    const file = exportBackup([sample()], T);
    await userEvent.upload(fileInput(container), fileOf(file));
    await screen.findByText(/Import terminé/);
    await userEvent.upload(fileInput(container), fileOf(file));
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(
        "0 ajoutée, 0 mise à jour, 1 déjà à jour.",
      ),
    );
    expect(onImported).toHaveBeenCalledTimes(1);
  });

  it("refuse un fichier invalide sans rien modifier, et dit pourquoi", async () => {
    const repository = repo();
    const onImported = vi.fn();
    const { container } = render(<BackupActions repository={repository} onImported={onImported} />);

    await userEvent.upload(fileInput(container), fileOf("pas du json"));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Import refusé : rien n'a été modifié.");
    expect(alert).toHaveTextContent("Le fichier n'est pas un JSON valide.");
    expect(await repository.list()).toEqual([]);
    expect(onImported).not.toHaveBeenCalled();
  });

  it("limite la liste des erreurs affichées", async () => {
    const repository = repo();
    const { container } = render(<BackupActions repository={repository} />);
    const broken = Array.from({ length: 8 }, () => ({ id: "x" }));
    const json = JSON.stringify({
      app: "workout-manager",
      schemaVersion: 1,
      exportedAt: T,
      workouts: broken,
    });
    await userEvent.upload(fileInput(container), fileOf(json));
    const alert = await screen.findByRole("alert");
    expect(alert.querySelectorAll("li")).toHaveLength(6);
    expect(alert).toHaveTextContent(/… et \d+ autres?\./);
  });
});

describe("BackupActions : accessibilité", () => {
  it("n'a aucune violation détectable sans mise en page", async () => {
    const { container } = render(<BackupActions repository={repo()} />);
    expect(await a11yViolations(container)).toEqual([]);
  });

  it("s'utilise au clavier", async () => {
    const repository = repo();
    await repository.save(sample());
    render(<BackupActions repository={repository} />);
    await userEvent.tab();
    expect(screen.getByRole("button", { name: "Exporter mes séances" })).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(downloads).toHaveLength(1));
    await userEvent.tab();
    expect(screen.getByRole("button", { name: "Importer une sauvegarde" })).toHaveFocus();
  });

  it("annonce les erreurs dans une région d'alerte reliée au flux", async () => {
    const { container } = render(<BackupActions repository={repo()} />);
    await userEvent.upload(fileInput(container), fileOf("{"));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(await a11yViolations(container)).toEqual([]);
  });
});
