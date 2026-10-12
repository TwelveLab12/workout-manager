"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { SheetClose, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { StickyFooter } from "./sticky-footer";
import type { RestSlot } from "@/domain/rest-slots";
import { formatClock } from "@/lib/format";
import { Chip } from "../chip";

const PRESETS = [30, 60, 90, 120, 180];
const STEP = 15;
const MIN = 15;
const MAX = 600;
const DEFAULT_DURATION = 120;

export type RestFormMode =
  | { kind: "add"; slots: RestSlot[] }
  | { kind: "edit"; durationSec: number }
  /** Pause après une série (ADR 0014) ; `overridden` : elle remplace celle de l'exercice. */
  | { kind: "set"; durationSec: number; setNumber: number; overridden: boolean };

interface RestFormProps {
  mode: RestFormMode;
  onSubmit: (value: { durationSec: number; afterId?: string }) => void;
  /** Aucun enchaînement possible : propose d'ajouter un exercice. */
  onAddExercise: () => void;
  /** Mode « série » : retire la pause propre à la série pour reprendre celle de l'exercice. */
  onReset?: () => void;
}

/** Durée d'une pause et, à l'ajout, l'enchaînement où la placer (seulement les valides). */
export function RestForm({ mode, onSubmit, onAddExercise, onReset }: RestFormProps) {
  const slots = mode.kind === "add" ? mode.slots : [];
  const free = slots.filter((slot) => !slot.taken);
  const [seconds, setSeconds] = useState(mode.kind === "add" ? DEFAULT_DURATION : mode.durationSec);
  const [afterId, setAfterId] = useState(free[0]?.afterId ?? "");
  const firstControl = useRef<HTMLButtonElement>(null);
  useEffect(() => firstControl.current?.focus(), []);

  const title =
    mode.kind === "set"
      ? `Pause après la série ${mode.setNumber}`
      : mode.kind === "edit"
        ? "Modifier la pause"
        : "Ajouter une pause";

  if (mode.kind === "add" && free.length === 0) {
    return (
      <>
        <SheetHeader>
          <SheetTitle className="font-heading text-xl font-bold tracking-wide uppercase">
            {title}
          </SheetTitle>
        </SheetHeader>
        <p className="text-muted-foreground px-4 text-center">
          {slots.length > 0
            ? "Chaque enchaînement d'exercices a déjà sa pause."
            : "Une pause se place entre deux exercices. Ajoute d'abord un deuxième exercice."}
        </p>
        <StickyFooter>
          {slots.length === 0 && (
            <Button
              ref={firstControl}
              type="button"
              onClick={onAddExercise}
              className="bg-primary text-primary-foreground h-12 text-base font-semibold"
            >
              + Ajouter un exercice
            </Button>
          )}
          <SheetClose
            render={<Button type="button" variant="outline" className="h-12 text-base" />}
          >
            Fermer
          </SheetClose>
        </StickyFooter>
      </>
    );
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit({ durationSec: seconds, afterId: mode.kind === "add" ? afterId : undefined });
      }}
    >
      <SheetHeader>
        <SheetTitle className="font-heading text-xl font-bold tracking-wide uppercase">
          {title}
        </SheetTitle>
      </SheetHeader>
      <div className="flex flex-col gap-4 px-4">
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">Durée</legend>
          <div className="bg-secondary grid h-15 grid-cols-[3.5rem_1fr_3.5rem] items-center rounded-xl">
            <button
              ref={firstControl}
              type="button"
              aria-label={`Retirer ${STEP} secondes`}
              onClick={() => setSeconds((value) => Math.max(MIN, value - STEP))}
              className="text-muted-foreground h-full rounded-xl text-2xl"
            >
              <span aria-hidden="true">−</span>
            </button>
            <output
              aria-live="polite"
              className="font-heading text-center text-3xl font-bold tracking-wide tabular-nums"
            >
              {formatClock(seconds)}
            </output>
            <button
              type="button"
              aria-label={`Ajouter ${STEP} secondes`}
              onClick={() => setSeconds((value) => Math.min(MAX, value + STEP))}
              className="text-muted-foreground h-full rounded-xl text-2xl"
            >
              <span aria-hidden="true">+</span>
            </button>
          </div>
          <div role="group" aria-label="Durées usuelles" className="flex flex-wrap gap-2">
            {PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                aria-pressed={seconds === preset}
                onClick={() => setSeconds(preset)}
                className="border-border bg-secondary aria-pressed:border-primary aria-pressed:bg-accent aria-pressed:text-accent-foreground inline-flex min-h-12 items-center gap-1.5 rounded-[10px] border px-3.5 aria-pressed:border-2 aria-pressed:font-semibold"
              >
                {seconds === preset && <span aria-hidden="true">✓</span>}
                {formatClock(preset)}
              </button>
            ))}
          </div>
        </fieldset>
        {mode.kind === "add" && (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-medium">Placer la pause entre</legend>
            {slots.map((slot) => (
              <Chip
                key={slot.afterId}
                block
                name="slot"
                value={slot.afterId}
                checked={afterId === slot.afterId}
                disabled={slot.taken}
                onChange={() => setAfterId(slot.afterId)}
              >
                <span>
                  {slot.before.exercise.name} → {slot.after.exercise.name}
                  {slot.taken ? " (pause déjà présente)" : ""}
                </span>
              </Chip>
            ))}
          </fieldset>
        )}
      </div>
      <StickyFooter className="grid grid-cols-2">
        <SheetClose render={<Button type="button" variant="outline" className="h-12 text-base" />}>
          Annuler
        </SheetClose>
        <Button
          type="submit"
          className="bg-primary text-primary-foreground h-12 text-base font-semibold"
        >
          {mode.kind === "add" ? "Ajouter la pause" : "Enregistrer"}
        </Button>
        {mode.kind === "set" && mode.overridden && onReset && (
          <Button
            type="button"
            variant="outline"
            className="col-span-2 h-12 text-base"
            onClick={onReset}
          >
            Reprendre la pause de l&apos;exercice
          </Button>
        )}
      </StickyFooter>
    </form>
  );
}
