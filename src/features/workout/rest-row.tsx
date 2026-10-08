import { cn } from "cn";
import type { RestItem } from "@/domain/workout";
import { formatClock } from "@/lib/format";

interface RestRowProps {
  rest: RestItem;
  running: boolean;
  /** Secondes restantes, lues seulement quand le chrono tourne. */
  remaining: number;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

/** Une pause entre deux exercices : durée (modifiable), chrono et suppression. */
export function RestRow({ rest, running, remaining, onToggle, onEdit, onDelete }: RestRowProps) {
  return (
    <div className="before:bg-border after:bg-border flex items-center gap-3 px-2 py-1 before:h-px before:flex-1 after:h-px after:flex-1">
      <div
        className={cn(
          "bg-card inline-flex items-center gap-2 rounded-full border py-1.5 pr-1.5 pl-3.5",
          running ? "border-primary bg-accent" : "border-border",
        )}
      >
        <span className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
          Repos
        </span>
        <button
          type="button"
          onClick={onEdit}
          disabled={running}
          // En cours, le nom accessible est le texte visible (le temps restant).
          aria-label={
            running ? undefined : `Modifier la durée de la pause, ${formatClock(rest.durationSec)}`
          }
          data-focus={`rest:${rest.id}`}
          className="enabled:hover:bg-secondary h-11 rounded-full px-2"
        >
          <b
            className={cn(
              "font-heading text-xl font-semibold tracking-wide tabular-nums",
              running && "text-accent-foreground",
            )}
          >
            {formatClock(running ? remaining : rest.durationSec)}
          </b>
        </button>
        <button
          type="button"
          onClick={onToggle}
          className="bg-primary text-primary-foreground h-11 rounded-full px-3.5 font-semibold"
        >
          {running ? "Stop " : "Lancer "}
          <span className="sr-only">la pause</span>
        </button>
        <button
          type="button"
          onClick={onDelete}
          aria-label="Supprimer la pause"
          className="text-muted-foreground hover:bg-secondary size-11 rounded-full text-lg"
        >
          <span aria-hidden="true">✕</span>
        </button>
      </div>
    </div>
  );
}
