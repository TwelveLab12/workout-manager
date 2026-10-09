"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { countItemsSets } from "@/domain/set-count";
import type { Workout } from "@/domain/workout";
import { BackupActions } from "@/features/backup/backup-actions";
import { formatLongDate } from "@/lib/format";
import { getWorkoutRepository } from "@/lib/repositories/get-workout-repository";
import type { WorkoutRepository } from "@/lib/repositories/workout-repository";

type Loaded =
  { status: "loading" } | { status: "error" } | { status: "ready"; workouts: Workout[] };

/**
 * Les séances vides (ouvertes puis vidées) n'ont rien à raconter dans l'historique, et les modèles
 * n'y figurent pas : ils ont leur propre liste (ADR 0027).
 */
export function historyEntries(workouts: readonly Workout[]): Workout[] {
  return workouts.filter((workout) => workout.items.length > 0 && !workout.template);
}

function summary(workout: Workout): string {
  const exercises = workout.items.filter((item) => item.type === "exercise");
  const sets = countItemsSets(workout.items);
  const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? "s" : ""}`;
  return `${plural(exercises.length, "exercice")} · ${plural(sets, "série")}`;
}

export function HistoryScreen({
  repository = getWorkoutRepository(),
}: {
  repository?: WorkoutRepository;
}) {
  const [reload, setReload] = useState(0);
  const [loaded, setLoaded] = useState<Loaded>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    repository.list().then(
      (workouts) => {
        if (!cancelled) setLoaded({ status: "ready", workouts: historyEntries(workouts) });
      },
      () => {
        if (!cancelled) setLoaded({ status: "error" });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [repository, reload]);

  return (
    <>
      <header className="mx-auto flex w-full max-w-md items-center justify-between gap-3 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-2">
        <h1 className="font-heading text-2xl font-bold tracking-wide uppercase">Historique</h1>
        <Link
          href="/"
          className="border-border bg-card hover:bg-secondary inline-flex h-12 items-center rounded-xl border px-4 font-semibold"
        >
          Séance du jour
        </Link>
      </header>
      <main id="contenu" className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-4 pb-10">
        {loaded.status === "loading" && <p className="text-muted-foreground">Chargement…</p>}
        {loaded.status === "error" && (
          <p role="alert" className="text-destructive font-semibold">
            Les séances n&apos;ont pas pu être lues sur cet appareil.
          </p>
        )}
        {loaded.status === "ready" &&
          (loaded.workouts.length === 0 ? (
            <p className="text-muted-foreground">
              Aucune séance enregistrée pour le moment. Elles apparaissent ici dès que tu ajoutes un
              exercice.
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {loaded.workouts.map((workout) => (
                <li key={workout.id}>
                  <Link
                    href={`/?seance=${workout.id}`}
                    className="border-border bg-card hover:bg-secondary flex min-h-14 items-center justify-between gap-3 rounded-2xl border p-3.5"
                  >
                    <span className="flex flex-col">
                      <time dateTime={workout.date} className="font-heading text-xl font-bold">
                        {formatLongDate(workout.date)}
                      </time>
                      <span className="text-muted-foreground text-sm">
                        {workout.name ? `${workout.name} · ` : ""}
                        {summary(workout)}
                      </span>
                    </span>
                    <span
                      className={
                        workout.endedAt
                          ? "text-muted-foreground text-sm font-semibold"
                          : "bg-accent text-accent-foreground rounded-md px-2 py-1 text-xs font-semibold tracking-wider uppercase"
                      }
                    >
                      {workout.endedAt ? "Terminée" : "En cours"}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ))}
        <BackupActions repository={repository} onImported={() => setReload((n) => n + 1)} />
      </main>
    </>
  );
}
