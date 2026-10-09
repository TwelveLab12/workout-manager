import type { ExerciseItem, WorkoutSet } from "@/domain/workout";
import { Button } from "@/components/ui/button";
import { isChainedToNext, restAfterSet } from "@/domain/set-rest";
import { weightStepOf } from "@/domain/weight-step";
import { formatCablePositions } from "@/domain/cable";
import { formatClock } from "@/lib/format";
import { SetRestRow } from "./set-rest-row";
import { ReadOnlySetRow, SetRow } from "./set-row";
import { SortableItem, SortableList } from "./sortable";

interface ExerciseCardProps {
  exercise: ExerciseItem;
  onChangeSet: (setId: string, patch: Partial<Omit<WorkoutSet, "id">>) => void;
  onSetVariant: (setId: string) => void;
  onSetRest: (setId: string) => void;
  onDuplicateSet: (setId: string) => void;
  onDeleteSet: (setId: string) => void;
  onAddSet: () => void;
  /** Déplace une série à la position `toIndex` (glissement). */
  onMoveSet: (setId: string, toIndex: number) => void;
  /** Poignée de glissement de la carte (`SortableItem`), absente en lecture seule. */
  handle?: React.ReactNode;
  /** Ouvre l'édition de l'exercice. */
  onEdit: () => void;
  /** Ouvre l'historique de l'exercice (séances précédentes), toujours disponible, même en lecture seule. */
  onHistory: () => void;
  /** Séance terminée : tout est affiché en texte, aucune action de modification. */
  readOnly?: boolean;
  /** Modèle de séance : ni validation ni chrono, les pauses s'affichent en texte. */
  template?: boolean;
  /** Chrono des pauses entre séries : une seule pause tourne à la fois, dans toute la séance. */
  rest: {
    runningId: string | null;
    remaining: number;
    paused: boolean;
    onStart: (setId: string, seconds: number) => void;
    onPause: () => void;
    onResume: () => void;
    onReset: () => void;
  };
}

export function ExerciseCard({
  exercise,
  onChangeSet,
  onSetVariant,
  onSetRest,
  onDuplicateSet,
  onDeleteSet,
  onAddSet,
  onMoveSet,
  handle,
  onEdit,
  onHistory,
  readOnly,
  template,
  rest,
}: ExerciseCardProps) {
  const { name, equipment, description } = exercise.exercise;
  const { sets } = exercise;
  // Le nombre d'éléments chargés se règle par exercice : toutes les séries le portent.
  const doubled = sets.length > 0 && sets.every((set) => set.multiplier === 2);
  const unilateral = Boolean(exercise.exercise.unilateral);
  const unit = sets[0]?.unit ?? "kg";
  const weightStep = weightStepOf(exercise.exercise, unit);
  const setDetails = (set: WorkoutSet) =>
    (set.label || set.cablePositions) && (
      <p className="bg-accent text-accent-foreground -mt-1 rounded-md px-2 py-1 text-sm font-semibold">
        {set.label}
        {set.label && set.cablePositions && " · "}
        {set.cablePositions && (
          <>
            {set.cablePositions.length > 1 ? "Poulies" : "Poulie"} :{" "}
            <span className="tabular-nums">{formatCablePositions(set.cablePositions)}</span>
          </>
        )}
      </p>
    );

  return (
    <article className="border-border bg-card flex flex-col gap-3 rounded-2xl border p-3.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-heading text-2xl leading-tight font-bold break-words">{name}</h2>
          {equipment && (
            <span className="bg-accent text-accent-foreground mt-1 inline-block rounded-md px-2 py-0.5 text-xs font-semibold tracking-wider uppercase">
              {equipment}
            </span>
          )}
          {description && <p className="text-muted-foreground mt-0.5 text-sm">{description}</p>}
          {exercise.exercise.cablePositions && (
            <p className="bg-accent text-accent-foreground mt-1.5 inline-block rounded-md px-2 py-0.5 text-base font-semibold">
              {exercise.exercise.cablePositions.length > 1 ? "Poulies" : "Poulie"} :{" "}
              <span className="tabular-nums">
                {formatCablePositions(exercise.exercise.cablePositions)}
              </span>
              {exercise.exercise.cableMax && (
                <span className="font-normal"> (sur {exercise.exercise.cableMax})</span>
              )}
            </p>
          )}
          {unilateral && (
            <p className="sr-only">Unilatéral : chaque série se fait à gauche puis à droite</p>
          )}
          {doubled && <p className="sr-only">Poids noté par élément, 2 chargés</p>}
          {exercise.exercise.restSec && (
            <p className="text-muted-foreground mt-0.5 text-sm">
              Pause entre séries : {formatClock(exercise.exercise.restSec)}
            </p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={onHistory}
            data-focus={`history:${exercise.id}`}
            aria-label={`Historique de l'exercice ${name}`}
            className="text-foreground hover:bg-secondary grid size-11 place-items-center rounded-[10px]"
          >
            <HistoryIcon />
          </button>
          {!readOnly && handle}
          {!readOnly && (
            <button
              type="button"
              onClick={onEdit}
              data-focus={`exercise:${exercise.id}`}
              aria-label={`Modifier l'exercice ${name}`}
              className="text-foreground hover:bg-secondary grid size-11 place-items-center rounded-[10px]"
            >
              <PencilIcon />
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        {sets.length > 0 && (
          <div
            aria-hidden="true"
            className="text-muted-foreground grid h-6 grid-cols-[2rem_minmax(0,1fr)_minmax(0,1fr)_2.75rem] items-center gap-2 text-center text-xs font-semibold tracking-wider uppercase"
          >
            <span>#</span>
            <span className="inline-flex items-center justify-center gap-1.5">
              Reps
              {unilateral && <Badge>G+D</Badge>}
            </span>
            <span className="inline-flex items-center justify-center gap-1.5">
              Poids {unit}
              {doubled && <Badge>×2</Badge>}
            </span>
            <span />
          </div>
        )}
        {sets.length === 0 ? (
          <p className="text-muted-foreground py-2 text-center text-sm">
            {readOnly ? "Aucune série." : "Aucune série. Ajoutes-en une ci-dessous."}
          </p>
        ) : (
          <SortableList
            ids={sets.map((set) => set.id)}
            labelOf={(id) => `Série ${sets.findIndex((set) => set.id === id) + 1} de ${name}`}
            onMove={onMoveSet}
          >
            {sets.map((set, index) => (
              <SortableItem
                key={set.id}
                id={set.id}
                handleLabel={`Déplacer la série ${index + 1} de ${name}`}
                disabled={readOnly}
                className="flex flex-col gap-2"
              >
                {(grip) => (
                  <>
                    {readOnly ? (
                      <ReadOnlySetRow
                        exerciseName={name}
                        set={set}
                        index={index}
                        details={setDetails(set)}
                      />
                    ) : (
                      <SetRow
                        exerciseName={name}
                        set={set}
                        weightStep={weightStep}
                        index={index}
                        onChange={(patch) => onChangeSet(set.id, patch)}
                        isLast={index === sets.length - 1}
                        details={setDetails(set)}
                        onVariant={() => onSetVariant(set.id)}
                        onRest={() => onSetRest(set.id)}
                        onDuplicate={() => onDuplicateSet(set.id)}
                        onDelete={() => onDeleteSet(set.id)}
                        handle={grip}
                        template={template}
                      />
                    )}
                    {isChainedToNext(exercise, index) && (
                      <p className="text-muted-foreground text-center text-xs font-semibold">
                        <span aria-hidden="true">↓ </span>Enchaînée sans pause
                        <span className="sr-only"> avec la série {index + 2}</span>
                      </p>
                    )}
                    {restAfterSet(exercise, index) > 0 &&
                      (readOnly || template ? (
                        <p className="text-muted-foreground text-center text-sm">
                          Repos après la série {index + 1} :{" "}
                          <b className="tabular-nums">
                            {formatClock(restAfterSet(exercise, index))}
                          </b>
                        </p>
                      ) : (
                        <SetRestRow
                          setId={set.id}
                          setNumber={index + 1}
                          durationSec={restAfterSet(exercise, index)}
                          running={rest.runningId === set.id}
                          paused={rest.runningId === set.id && rest.paused}
                          remaining={rest.remaining}
                          onStart={() => rest.onStart(set.id, restAfterSet(exercise, index))}
                          onPause={rest.onPause}
                          onResume={rest.onResume}
                          onReset={rest.onReset}
                        />
                      ))}
                  </>
                )}
              </SortableItem>
            ))}
          </SortableList>
        )}
      </div>

      {!readOnly && (
        <div className="grid">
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
      )}
    </article>
  );
}

function Badge({ children }: { children: string }) {
  return (
    <span className="bg-accent text-accent-foreground rounded-md px-1.5 py-px tracking-normal">
      {children}
    </span>
  );
}

function HistoryIcon() {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 12a9 9 0 1 0 3-6.7" />
      <path d="M3 4v5h5M12 7v5l3 2" />
    </svg>
  );
}

function PencilIcon() {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 20h4L19 9l-4-4L4 16v4z" />
      <path d="M13.5 6.5l4 4" />
    </svg>
  );
}
