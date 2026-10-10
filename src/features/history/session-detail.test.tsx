import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { addExercise, createExercise, createSet, createWorkout } from "@/domain/operations";
import type { ExerciseRef, Workout, WorkoutSet } from "@/domain/workout";
import { a11yViolations } from "@/test/a11y";
import { formatTotals, SessionDetail, volumeDetail, weightDetail } from "./session-detail";

const T = "2026-10-07T12:00:00.000Z";
/** Les montants utilisent des espaces insécables (pas de coupure dans « 1 050 kg »). */
const plain = (text: string | null) => (text ?? "").replace(/[\s\u00a0\u202f]+/g, " ");

function build(
  exercises: { ref: ExerciseRef; sets: Partial<WorkoutSet>[] }[],
  over: Partial<Workout> = {},
): Workout {
  let current: Workout = { ...createWorkout({ id: "w1", date: "2026-10-07", now: T }), ...over };
  exercises.forEach(({ ref, sets }, i) => {
    const item = createExercise({
      id: `e${i}`,
      now: T,
      exercise: ref,
      sets: sets.map((values, j) => createSet(`e${i}s${j}`, values)),
    });
    const result = addExercise(current, item, T);
    if (!result.ok) throw new Error("fixture");
    current = result.workout;
  });
  return current;
}

const sample = () =>
  build([
    {
      ref: { name: "Squat", equipment: "Barre" },
      sets: [
        { reps: 5, weight: 100, done: true },
        { reps: 5, weight: 110, done: true },
        { reps: 5, weight: 120, done: false },
      ],
    },
    {
      ref: { name: "Curl", equipment: "Haltère" },
      sets: [{ reps: 8, weight: 12, multiplier: 2, done: true }],
    },
    {
      ref: { name: "Fentes", unilateral: true },
      sets: [{ reps: 10, weight: 20, done: true }],
    },
  ]);

describe("formatTotals", () => {
  it("écrit le volume avec ses unités, ou un tiret quand rien n'est validé", () => {
    expect(plain(formatTotals({ kg: 1050 }))).toBe("1 050 kg");
    expect(plain(formatTotals({ kg: 500, lb: 1000 }))).toBe("500 kg + 1 000 lb");
    expect(formatTotals({})).toBe("—");
  });
});

describe("weightDetail et volumeDetail", () => {
  const entry = (values: Partial<WorkoutSet>) => {
    const detail = build([{ ref: { name: "X" }, sets: [{ done: true, ...values }] }]);
    const item = detail.items[0];
    if (item?.type !== "exercise") throw new Error("fixture");
    const set = item.sets[0]!;
    return {
      set,
      rank: 1,
      load: set.weight * set.multiplier,
      volume: set.reps * set.weight * set.multiplier,
    };
  };

  it("détaille le poids ×2 : 12 kg × 2 = 24 kg", () => {
    expect(weightDetail(entry({ weight: 12, multiplier: 2 }))).toMatch(/^12\s+kg × 2 = 24\s+kg$/);
    expect(weightDetail(entry({ weight: 22.5 }))).toMatch(/^22,5\s+kg$/);
  });

  it("détaille le volume, avec les deux côtés d'un exercice unilatéral", () => {
    const e = entry({ reps: 8, weight: 12, multiplier: 2 });
    expect(volumeDetail(e, false)).toMatch(/^8 × 24\s+kg = 192\s+kg$/);
    expect(volumeDetail({ ...e, volume: 384 }, true)).toMatch(/× 24\s+kg × 2 côtés = 384\s+kg$/);
    expect(volumeDetail({ ...e, volume: undefined }, false)).toBeUndefined();
  });
});

describe("SessionDetail", () => {
  it("synthétise la séance : volume total, séries validées, exercices", () => {
    render(<SessionDetail workout={sample()} />);
    const stats = screen.getAllByRole("definition").map((d) => plain(d.textContent));
    // 500 + 550 + 192 + 400 (fentes : 10 × 20 × 2 côtés)
    expect(stats.slice(0, 3)).toEqual(["1 642 kg", "5 / 6", "3"]);
  });

  it("donne un tableau par exercice, avec le détail du calcul et les séries non validées", () => {
    render(<SessionDetail workout={sample()} />);
    const squat = screen.getByRole("table", { name: /Séries de Squat/ });
    expect(
      within(squat)
        .getAllByRole("columnheader")
        .map((th) => th.textContent),
    ).toEqual(["Série", "Reps", "Poids", "Volume"]);
    const rows = within(squat).getAllByRole("row");
    expect(rows).toHaveLength(4);
    expect(rows[1]).toHaveTextContent("5 × 100 kg = 500 kg");
    expect(rows[3]).toHaveTextContent("Non validée");

    const curl = screen.getByRole("table", { name: /Séries de Curl/ });
    expect(within(curl).getAllByRole("row")[1]).toHaveTextContent("12 kg × 2 = 24 kg");
    expect(within(curl).getAllByRole("row")[1]).toHaveTextContent("8 × 24 kg = 192 kg");

    const lunges = screen.getByRole("table", { name: /Séries de Fentes/ });
    expect(within(lunges).getAllByRole("row")[1]).toHaveTextContent("× 2 côtés = 400 kg");
  });

  it("affiche volume, charge max et 1RM estimé par exercice", () => {
    render(<SessionDetail workout={sample()} />);
    const squat = screen.getByRole("heading", { level: 3, name: "Squat" }).closest("section")!;
    const stats = within(squat)
      .getAllByRole("definition")
      .map((d) => plain(d.textContent));
    // volume, charge max, 1RM (110 × (1 + 5/30) = 128,33 → 128,5), séries validées
    expect(stats).toEqual(["1 050 kg", "110 kg", "128,5 kg", "2 / 3"]);
  });

  it("met « Ouvrir la séance » en tête du détail, avant la synthèse et les tableaux", () => {
    render(<SessionDetail workout={sample()} />);
    const link = screen.getByRole("link", { name: /Ouvrir la séance/ });
    const firstStat = screen.getAllByRole("definition")[0]!;
    const firstTable = screen.getAllByRole("table")[0]!;
    // Même ordre dans le DOM et à l'écran (pas d'`order`) : le lien précède tout le reste.
    expect(link.compareDocumentPosition(firstStat) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(
      link.compareDocumentPosition(firstTable) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(link.parentElement?.firstElementChild).toBe(link);
    expect(link.className).toContain("min-h-12");
  });

  it("n'a aucune violation détectable, zones défilantes focalisables", async () => {
    const { container } = render(<SessionDetail workout={sample()} />);
    expect(await a11yViolations(container)).toEqual([]);
    for (const zone of screen.getAllByRole("group", { name: /Séries de/ })) {
      expect(zone).toHaveAttribute("tabindex", "0");
    }
    expect(screen.getByRole("link", { name: /Ouvrir la séance/ })).toHaveAttribute(
      "href",
      "/?seance=w1",
    );
  });
});
