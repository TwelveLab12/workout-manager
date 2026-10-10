import Link from "next/link";
import {
  summarizeWorkout,
  type ExerciseSummary,
  type SetSummary,
  type UnitTotals,
} from "@/domain/session-summary";
import type { Workout } from "@/domain/workout";
import { formatLongDate, formatNumber } from "@/lib/format";

const NBSP = " ";
const volumeFormat = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });
const amount = (value: number, unit: string) => `${volumeFormat.format(value)}${NBSP}${unit}`;

/** « 1 050 kg », « 500 kg + 1 000 lb » quand les unités se mêlent, « — » quand rien n'est validé. */
export function formatTotals(totals: UnitTotals): string {
  const parts = (["kg", "lb"] as const)
    .filter((unit) => totals[unit] !== undefined)
    .map((unit) => amount(totals[unit] ?? 0, unit));
  return parts.length > 0 ? parts.join(" + ") : "—";
}

/** Le poids noté, et son détail quand on charge deux éléments : « 12 kg × 2 = 24 kg ». */
export function weightDetail({ set, load }: SetSummary): string {
  const each = `${formatNumber(set.weight)}${NBSP}${set.unit}`;
  return set.multiplier === 2 ? `${each} × 2 = ${formatNumber(load)}${NBSP}${set.unit}` : each;
}

/** Le calcul du volume d'une série validée : « 8 × 24 kg = 192 kg », avec « × 2 côtés » si unilatéral. */
export function volumeDetail(entry: SetSummary, unilateral: boolean): string | undefined {
  if (entry.volume === undefined) return undefined;
  const { set, load } = entry;
  return `${set.reps} × ${formatNumber(load)}${NBSP}${set.unit}${unilateral ? " × 2 côtés" : ""} = ${formatNumber(entry.volume)}${NBSP}${set.unit}`;
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col">
      <dt className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
        {label}
      </dt>
      <dd className="font-heading text-lg font-semibold [overflow-wrap:anywhere] tabular-nums">
        {value}
      </dd>
    </div>
  );
}

function ExerciseTable({ exercise }: { exercise: ExerciseSummary }) {
  const hasOneRepMax = Object.keys(exercise.oneRepMax).length > 0;
  return (
    <section className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-heading text-xl leading-tight font-bold break-words">
          {exercise.name}
        </h3>
        {exercise.equipment && (
          <span className="bg-accent text-accent-foreground rounded-md px-2 py-0.5 text-xs font-semibold tracking-wider uppercase">
            {exercise.equipment}
          </span>
        )}
      </div>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-1">
        <Stat label="Volume" value={formatTotals(exercise.volume)} />
        <Stat label="Charge max" value={formatTotals(exercise.topLoad)} />
        <Stat label="1RM estimé" value={hasOneRepMax ? formatTotals(exercise.oneRepMax) : "—"} />
        <Stat label="Séries validées" value={`${exercise.doneSets} / ${exercise.totalSets}`} />
      </dl>
      {exercise.unilateral && (
        <p className="text-muted-foreground text-sm">
          Exercice unilatéral : les répétitions sont faites de chaque côté, le volume compte les
          deux côtés.
        </p>
      )}
      {/* Zone défilante : le kit (a11y.md) impose `tabIndex={0}` + `role="group"` + `aria-label`
          pour qu'elle soit atteignable au clavier ; jsx-a11y ne connaît pas ce motif. */}
      <div
        role="group"
        aria-label={`Séries de ${exercise.name}, défilement horizontal possible`}
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
        className="border-border overflow-x-auto rounded-xl border"
      >
        <table className="w-full border-collapse text-left text-sm">
          <caption className="sr-only">
            Séries de {exercise.name} : répétitions, poids et volume de chaque série
          </caption>
          <thead>
            <tr className="bg-secondary">
              <th scope="col" className="px-2 py-2 font-semibold">
                Série
              </th>
              <th scope="col" className="px-2 py-2 font-semibold">
                Reps
              </th>
              <th scope="col" className="px-2 py-2 font-semibold">
                Poids
              </th>
              <th scope="col" className="px-2 py-2 font-semibold">
                Volume
              </th>
            </tr>
          </thead>
          <tbody>
            {exercise.sets.map((entry) => {
              const volume = volumeDetail(entry, exercise.unilateral);
              return (
                <tr key={entry.set.id} className="border-border border-t">
                  <th scope="row" className="px-2 py-2 font-semibold tabular-nums">
                    {entry.rank}
                  </th>
                  <td className="px-2 py-2 tabular-nums">{entry.set.reps}</td>
                  <td className="px-2 py-2 tabular-nums">{weightDetail(entry)}</td>
                  <td className="px-2 py-2 tabular-nums">
                    {volume ?? <span className="text-muted-foreground">Non validée</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/**
 * Le détail d'une séance, au même endroit que l'historique : de quoi suivre son volume et sa
 * progression sans rouvrir la séance. Le volume ne compte que les séries validées.
 */
export function SessionDetail({ workout }: { workout: Workout }) {
  const summary = summarizeWorkout(workout);
  return (
    <div className="flex flex-col gap-4 pt-3">
      {/* En tête du détail : rouvrir la séance ne demande pas de faire défiler les tableaux. */}
      <Link
        href={`/?seance=${workout.id}`}
        className="border-border bg-card hover:bg-secondary inline-flex min-h-12 items-center justify-center rounded-xl border px-4 font-semibold"
      >
        Ouvrir la séance
        <span className="sr-only">
          {" "}
          du {formatLongDate(workout.date)}
          {workout.name ? `, ${workout.name}` : ""}
        </span>
      </Link>
      <dl className="grid grid-cols-[repeat(auto-fit,minmax(6.5rem,1fr))] gap-x-3 gap-y-2">
        <Stat label="Volume total" value={formatTotals(summary.volume)} />
        <Stat label="Séries validées" value={`${summary.doneSets} / ${summary.totalSets}`} />
        <Stat label="Exercices" value={String(summary.exercises.length)} />
      </dl>
      {summary.exercises.map((exercise) => (
        <ExerciseTable key={exercise.id} exercise={exercise} />
      ))}
    </div>
  );
}
