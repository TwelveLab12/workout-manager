"use client";

import type { ExerciseItem, Workout, WorkoutSet } from "@/domain/workout";
import { ExerciseCard } from "./exercise-card";
import { RestRow } from "./rest-row";
import type { SheetState } from "./sheets/sheet-state";
import type { SessionTimer } from "./use-session-timer";

interface SessionItemsProps {
  workout: Workout;
  timer: Pick<SessionTimer, "controls" | "toggleRest">;
  onOpen: (sheet: SheetState) => void;
  onChangeSet: (
    exercise: ExerciseItem,
    setId: string,
    patch: Partial<Omit<WorkoutSet, "id">>,
  ) => void;
  onDuplicateSet: (exerciseId: string, setId: string) => void;
  onDeleteSet: (exerciseId: string, setId: string) => void;
  onDeleteRest: (restId: string) => void;
}

/** Les exercices de la séance et les pauses entre eux, dans l'ordre. */
export function SessionItems({
  workout,
  timer,
  onOpen,
  onChangeSet,
  onDuplicateSet,
  onDeleteSet,
  onDeleteRest,
}: SessionItemsProps) {
  const template = Boolean(workout.template);
  const readOnly = Boolean(workout.endedAt);
  const { runningId, remaining } = timer.controls;
  return (
    <ul className="flex flex-col gap-3">
      {workout.items.map((item) =>
        item.type === "exercise" ? (
          <li key={item.id}>
            <ExerciseCard
              template={template}
              exercise={item}
              readOnly={readOnly}
              onChangeSet={(setId, patch) => onChangeSet(item, setId, patch)}
              rest={{
                ...timer.controls,
                // Le chrono est unique : une autre carte n'affiche pas son temps.
                runningId: item.sets.some((set) => set.id === runningId) ? runningId : null,
              }}
              onSetVariant={(setId) => onOpen({ kind: "set-variant", exerciseId: item.id, setId })}
              onSetRest={(setId) => onOpen({ kind: "set-rest", exerciseId: item.id, setId })}
              onDuplicateSet={(setId) => onDuplicateSet(item.id, setId)}
              onDeleteSet={(setId) => onDeleteSet(item.id, setId)}
              onAddSet={() => onOpen({ kind: "add-set", exerciseId: item.id })}
              onEdit={() => onOpen({ kind: "edit-exercise", exerciseId: item.id })}
            />
          </li>
        ) : (
          <li key={item.id}>
            <RestRow
              template={template}
              rest={item}
              readOnly={readOnly}
              running={runningId === item.id}
              remaining={remaining}
              onToggle={() => timer.toggleRest(item.id, item.durationSec)}
              onEdit={() => onOpen({ kind: "rest", restId: item.id })}
              onDelete={() => onDeleteRest(item.id)}
            />
          </li>
        ),
      )}
    </ul>
  );
}
