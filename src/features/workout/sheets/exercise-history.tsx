import Link from "next/link";
import { Button } from "@/components/ui/button";
import { SheetClose, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { totalWeight } from "@/domain/weight-step";
import type { WorkoutSet } from "@/domain/workout";
import { formatLongDate, formatNumber } from "@/lib/format";
import { MAX_HISTORY_SESSIONS, type ExerciseSession } from "../exercise-history";

interface ExerciseHistoryProps {
  name: string;
  /** `null` tant que les séances de l'appareil se chargent. */
  sessions: ExerciseSession[] | null;
}

function weightLabel(set: WorkoutSet): string {
  const base = `${formatNumber(set.weight)} ${set.unit}`;
  return set.multiplier === 2
    ? `${base} ×2 (total ${formatNumber(totalWeight(set))} ${set.unit})`
    : base;
}

/**
 * Historique d'un exercice : un tableau par exercice, un groupe de lignes par séance passée (les
 * plus récentes d'abord). La zone défile dans son propre cadre, atteignable au clavier, pour que
 * la page ne défile pas horizontalement à 320 px (RGAA 10.11, WCAG 1.4.10).
 */
export function ExerciseHistory({ name, sessions }: ExerciseHistoryProps) {
  return (
    <>
      <SheetHeader>
        <SheetTitle className="font-heading text-xl font-bold tracking-wide uppercase">
          Historique : {name}
        </SheetTitle>
      </SheetHeader>
      <div className="flex flex-col gap-3 px-4">
        <p role="status" className="text-muted-foreground text-sm">
          {sessions === null
            ? "Chargement…"
            : sessions.length === 0
              ? "Cet exercice n'a pas encore été fait lors d'une autre séance."
              : `${sessions.length} séance${sessions.length > 1 ? "s" : ""} précédente${sessions.length > 1 ? "s" : ""}${sessions.length === MAX_HISTORY_SESSIONS ? " (les plus récentes)" : ""}.`}
        </p>
        {sessions && sessions.length > 0 && (
          // Zone défilante : focalisable au clavier, nom constant (axe `scrollable-region-focusable`).
          <div
            role="group"
            aria-label="Tableau de l'historique, défilement horizontal possible"
            // Zone défilante : le kit (a11y.md) impose `tabIndex={0}` + `role="group"` + `aria-label`
            // pour qu'elle soit atteignable au clavier ; jsx-a11y ne connaît pas ce motif.
            // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
            tabIndex={0}
            className="border-border overflow-x-auto rounded-xl border"
          >
            <table className="w-full min-w-[20rem] border-collapse text-left text-sm">
              <caption className="sr-only">
                Historique de {name} : séries, répétitions et poids par séance
                {sessions.some((session) => session.unilateral) &&
                  ". Exercice unilatéral : chaque série se fait à gauche puis à droite"}
              </caption>
              <thead>
                <tr className="bg-secondary">
                  <th scope="col" className="px-2 py-2 font-semibold">
                    Séance
                  </th>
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
                    Validée
                  </th>
                </tr>
              </thead>
              {sessions.map((session) => (
                <tbody key={session.workoutId} className="border-border border-t">
                  {session.sets.map((set, index) => (
                    <tr key={set.id}>
                      {index === 0 && (
                        <th
                          scope="rowgroup"
                          rowSpan={session.sets.length}
                          className="px-2 py-2 align-top font-semibold"
                        >
                          <Link
                            href={`/?seance=${session.workoutId}`}
                            className="text-primary underline"
                          >
                            <time dateTime={session.date}>{formatLongDate(session.date)}</time>
                            <span className="sr-only">
                              {" "}
                              : ouvrir la séance{session.name ? ` ${session.name}` : ""}
                            </span>
                          </Link>
                          {session.name && (
                            <span className="text-muted-foreground block font-normal">
                              {session.name}
                            </span>
                          )}
                          {!session.endedAt && (
                            <span className="text-muted-foreground block font-normal">
                              En cours
                            </span>
                          )}
                        </th>
                      )}
                      <td className="px-2 py-2 tabular-nums">{index + 1}</td>
                      <td className="px-2 py-2 tabular-nums">{set.reps}</td>
                      <td className="px-2 py-2 tabular-nums">{weightLabel(set)}</td>
                      <td className="px-2 py-2">{set.done ? "Oui" : "Non"}</td>
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>
          </div>
        )}
      </div>
      <SheetFooter>
        <SheetClose render={<Button variant="outline" className="h-12 text-base" />}>
          Fermer
        </SheetClose>
      </SheetFooter>
    </>
  );
}
