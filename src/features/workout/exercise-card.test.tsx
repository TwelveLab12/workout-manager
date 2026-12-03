import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { createExercise, createSet } from "@/domain/operations";
import type { WorkoutSet } from "@/domain/workout";
import { ExerciseCard } from "./exercise-card";

afterEach(cleanup);

const ignore = () => {};
const NO_REST = {
  runningId: null,
  remaining: 0,
  paused: false,
  onStart: ignore,
  onPause: ignore,
  onResume: ignore,
  onReset: ignore,
};

/** La carte d'un exercice qui a une série par multiplicateur. */
function renderCard(multipliers: WorkoutSet["multiplier"][]) {
  const exercise = createExercise({
    id: "squat",
    now: "2026-10-07T12:00:00.000Z",
    exercise: { name: "Squat" },
    sets: multipliers.map((multiplier, index) => createSet(`s${index}`, { multiplier })),
  });
  render(
    <ExerciseCard
      exercise={exercise}
      rest={NO_REST}
      onChangeSet={ignore}
      onSetVariant={ignore}
      onSetRest={ignore}
      onDuplicateSet={ignore}
      onDeleteSet={ignore}
      onAddSet={ignore}
      onEdit={ignore}
    />,
  );
}

it.each<{ kind: string; multipliers: WorkoutSet["multiplier"][]; shown: boolean }>([
  { kind: "toutes les séries à 2 éléments", multipliers: [2, 2], shown: true },
  { kind: "une seule série à 2 éléments", multipliers: [2, 1], shown: false },
  { kind: "aucune série", multipliers: [], shown: false },
])("« ×2 » : $kind", ({ multipliers, shown }) => {
  renderCard(multipliers);
  expect(screen.queryAllByText("×2")).toHaveLength(shown ? 1 : 0);
  // Le même fait, dit aux lecteurs d'écran.
  expect(screen.queryAllByText("Poids noté par élément, 2 chargés")).toHaveLength(shown ? 1 : 0);
});
