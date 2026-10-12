"use client";

import { useEffect, useState } from "react";
import { summarizeWorkout } from "@/domain/session-summary";
import type { Workout } from "@/domain/workout";
import { LoadState } from "@/components/load-state";
import { NAV_ITEMS } from "@/features/navigation/nav-items";
import { PageHeader } from "@/features/navigation/page-header";
import { formatTotals, SessionDetail } from "./session-detail";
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

const monthFormat = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" });

/** Les séances (déjà de la plus récente à la plus ancienne) rangées par mois, sans en changer l'ordre. */
export function groupByMonth(workouts: readonly Workout[]) {
  const groups: { month: string; label: string; workouts: Workout[] }[] = [];
  for (const workout of workouts) {
    const month = workout.date.slice(0, 7);
    let group = groups.at(-1);
    if (group?.month !== month) {
      const [year = 0, mm = 1] = month.split("-").map(Number);
      group = { month, label: monthFormat.format(new Date(year, mm - 1, 1)), workouts: [] };
      groups.push(group);
    }
    group.workouts.push(workout);
  }
  return groups;
}

function summary(workout: Workout): string {
  const { exercises, totalSets, volume } = summarizeWorkout(workout);
  const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? "s" : ""}`;
  const volumeText = Object.keys(volume).length > 0 ? ` · ${formatTotals(volume)}` : "";
  return `${plural(exercises.length, "exercice")} · ${plural(totalSets, "série")}${volumeText}`;
}

/**
 * Une séance de la liste : le résumé (date, libellé, exercices, séries, volume) reste visible, et
 * un `<details>` natif déplie la synthèse et les tableaux. Le détail n'est construit qu'à
 * l'ouverture pour garder une longue liste légère.
 */
function SessionEntry({ workout }: { workout: Workout }) {
  const [open, setOpen] = useState(false);
  return (
    <details
      className="border-border bg-card group rounded-2xl border"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="hover:bg-secondary flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-2xl p-3.5 [&::-webkit-details-marker]:hidden">
        <span className="flex min-w-0 flex-col">
          <time dateTime={workout.date} className="font-heading text-xl font-bold">
            {formatLongDate(workout.date)}
          </time>
          <span className="text-muted-foreground text-sm">
            {workout.name ? `${workout.name} · ` : ""}
            {summary(workout)}
          </span>
        </span>
        {/* Sépare le résumé de l'état dans le nom accessible du résumé repliable. */}
        <span className="sr-only">, </span>
        <span className="flex shrink-0 items-center gap-2">
          <span
            className={
              workout.endedAt
                ? "text-muted-foreground text-sm font-semibold"
                : "bg-accent text-accent-foreground rounded-md px-2 py-1 text-xs font-semibold tracking-wider uppercase"
            }
          >
            {workout.endedAt ? "Terminée" : "En cours"}
          </span>
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="group-open:rotate-180 motion-safe:transition-transform"
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </span>
      </summary>
      {open && (
        <div className="px-3.5 pb-3.5">
          <SessionDetail workout={workout} />
        </div>
      )}
    </details>
  );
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
      <PageHeader title={NAV_ITEMS.history.label} />
      <main id="contenu" className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-4 pb-10">
        {loaded.status !== "ready" && (
          <LoadState
            status={loaded.status}
            error="Les séances n'ont pas pu être lues sur cet appareil."
            // Le bouton reste monté pendant la relecture : le focus ne se perd pas (WCAG 2.4.3).
            onRetry={() => setReload((n) => n + 1)}
          />
        )}
        {loaded.status === "ready" &&
          (loaded.workouts.length === 0 ? (
            <p className="text-muted-foreground">
              Aucune séance enregistrée pour le moment. Elles apparaissent ici dès que tu ajoutes un
              exercice.
            </p>
          ) : (
            <>
              {groupByMonth(loaded.workouts).map((group) => (
                <section key={group.month} aria-labelledby={`mois-${group.month}`}>
                  <h2
                    id={`mois-${group.month}`}
                    className="font-heading mb-2 text-xl font-bold first-letter:uppercase"
                  >
                    {group.label}
                  </h2>
                  <ul className="flex flex-col gap-2">
                    {group.workouts.map((workout) => (
                      <li key={workout.id}>
                        <SessionEntry workout={workout} />
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </>
          ))}
      </main>
    </>
  );
}
