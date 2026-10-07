import { cn } from "cn";

interface StepperProps {
  /** Nom du groupe, lu par les lecteurs d'écran : « Répétitions, série 2 ». */
  label: string;
  value: string;
  onStep: (direction: -1 | 1) => void;
  className?: string;
}

/** Valeur numérique réglée par − / + : cibles tactiles hautes, valeur lisible d'un coup d'œil. */
export function Stepper({ label, value, onStep, className }: StepperProps) {
  const button =
    "grid h-full w-11 place-items-center text-xl text-muted-foreground active:bg-border max-[360px]:w-7 rounded-[10px]";
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        "bg-secondary grid h-12 grid-cols-[auto_minmax(0,1fr)_auto] items-center rounded-[10px]",
        className,
      )}
    >
      <button
        type="button"
        className={button}
        aria-label={`${label} : moins`}
        onClick={() => onStep(-1)}
      >
        <span aria-hidden="true">−</span>
      </button>
      <output
        aria-live="polite"
        className="text-center text-xl font-semibold tabular-nums max-[360px]:text-[0.95rem]"
      >
        {value}
      </output>
      <button
        type="button"
        className={button}
        aria-label={`${label} : plus`}
        onClick={() => onStep(1)}
      >
        <span aria-hidden="true">+</span>
      </button>
    </div>
  );
}
