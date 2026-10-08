import { Fragment } from "react";
import type { ExerciseItem, WorkoutSet } from "@/domain/workout";
import { Button } from "@/components/ui/button";
import { weightStepOf } from "@/domain/weight-step";
import { formatClock } from "@/lib/format";
import { SetRow } from "./set-row";

interface ExerciseCardProps {
  exercise: ExerciseItem;
  onChangeSet: (setId: string, patch: Partial<Omit<WorkoutSet, "id">>) => void;
  onSetMenu: (setId: string) => void;
  onDeleteSet: (setId: string) => void;
  onAddSet: () => void;
  onDuplicateLast: () => void;
  onMenu: () => void;
  /** Série dont la pause tourne, avec son temps restant. */
  setRest: { setId: string; remaining: number } | null;
  onStopSetRest: () => void;
}

export function ExerciseCard({
  exercise,
  onChangeSet,
  onSetMenu,
  onDeleteSet,
  onAddSet,
  onDuplicateLast,
  onMenu,
  setRest,
  onStopSetRest,
}: ExerciseCardProps) {
  const { name, equipment, description } = exercise.exercise;
  const { sets } = exercise;
  // Le ×2 se règle par exercice : toutes les séries le portent.
  const doubled = sets.length > 0 && sets.every((set) => set.multiplier === 2);
  const unit = sets[0]?.unit ?? "kg";
  const weightStep = weightStepOf(exercise.exercise, unit);

  return (
    <article className="border-border bg-card flex flex-col gap-3 rounded-2xl border p-3.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-heading text-2xl leading-tight font-bold break-words">{name}</h2>
          {description && <p className="text-muted-foreground mt-0.5 text-sm">{description}</p>}
          {exercise.exercise.restSec && (
            <p className="text-muted-foreground mt-0.5 text-sm">
              Pause entre séries : {formatClock(exercise.exercise.restSec)}
            </p>
          )}
          {doubled && <p className="sr-only">Répétitions comptées ×2</p>}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {equipment && (
            <span className="bg-accent text-accent-foreground rounded-md px-2 py-0.5 text-xs font-semibold tracking-wider uppercase">
              {equipment}
            </span>
          )}
          <button
            type="button"
            onClick={onMenu}
            data-focus={`exercise:${exercise.id}`}
            aria-label={`Actions de l'exercice ${name}`}
            className="text-muted-foreground hover:bg-secondary grid size-11 place-items-center rounded-[10px] text-xl"
          >
            <span aria-hidden="true">⋯</span>
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        {sets.length > 0 && (
          <div
            aria-hidden="true"
            className="text-muted-foreground grid grid-cols-[2rem_minmax(0,1fr)_minmax(0,1fr)_2.75rem] gap-2 text-center text-xs font-semibold tracking-wider uppercase"
          >
            <span>#</span>
            <span>Reps{doubled ? " ×2" : ""}</span>
            <span>Poids {unit}</span>
            <span />
          </div>
        )}
        {sets.length === 0 ? (
          <p className="text-muted-foreground py-2 text-center text-sm">
            Aucune série. Ajoutes-en une ci-dessous.
          </p>
        ) : (
          sets.map((set, index) => (
            <Fragment key={set.id}>
              <SetRow
                exerciseName={name}
                set={set}
                weightStep={weightStep}
                index={index}
                onChange={(patch) => onChangeSet(set.id, patch)}
                onMenu={() => onSetMenu(set.id)}
                onDelete={() => onDeleteSet(set.id)}
              />
              {setRest?.setId === set.id && (
                <div className="bg-accent border-primary flex items-center justify-between gap-2 rounded-[10px] border py-1 pr-1 pl-3.5">
                  <span className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
                    Repos
                  </span>
                  <b className="font-heading text-primary text-xl font-semibold tabular-nums">
                    {formatClock(setRest.remaining)}
                  </b>
                  <button
                    type="button"
                    onClick={onStopSetRest}
                    className="bg-primary text-primary-foreground h-11 rounded-full px-3.5 font-semibold"
                  >
                    Stop <span className="sr-only">la pause après la série {index + 1}</span>
                  </button>
                </div>
              )}
            </Fragment>
          ))
        )}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Button
          variant="secondary"
          className="border-primary bg-accent text-accent-foreground h-auto min-h-12 border py-2 leading-tight font-semibold whitespace-normal"
          onClick={onDuplicateLast}
        >
          <span aria-hidden="true">⧉ </span>Dupliquer la série
        </Button>
        <Button
          variant="outline"
          className="border-input h-auto min-h-12 border-dashed py-2 font-semibold"
          onClick={onAddSet}
          data-focus={`add-set:${exercise.id}`}
        >
          <span aria-hidden="true">+ </span>
          Série
          <span className="sr-only"> : ajouter</span>
        </Button>
      </div>
    </article>
  );
}
