import { cn } from "cn";

interface ChipProps {
  name: string;
  value: string;
  checked: boolean;
  onChange: () => void;
  disabled?: boolean;
  /** Pastille sur toute la largeur (liste d'emplacements) plutôt que compacte. */
  block?: boolean;
  children: React.ReactNode;
}

/**
 * Choix unique présenté en pastille : un vrai bouton radio (clavier, lecteur d'écran, groupe),
 * rendu visible par la pastille voisine. Le choix coché se repère au ✓ et à la bordure épaisse,
 * jamais à la couleur seule.
 */
export function Chip({ name, value, checked, onChange, disabled, block, children }: ChipProps) {
  return (
    <label className={cn("relative", block ? "flex" : "inline-flex")}>
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        disabled={disabled}
        onChange={onChange}
        className="peer absolute inset-0 m-0 cursor-pointer opacity-0 disabled:cursor-not-allowed"
      />
      <span
        className={cn(
          "inline-flex min-h-12 items-center gap-1.5 rounded-[10px] border border-border bg-secondary px-3.5 text-base peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring",
          "peer-checked:border-2 peer-checked:border-primary peer-checked:bg-accent peer-checked:font-semibold peer-checked:text-accent-foreground",
          "peer-disabled:border-dashed peer-disabled:bg-transparent peer-disabled:text-muted-foreground",
          block && "w-full",
        )}
      >
        {checked && <span aria-hidden="true">✓</span>}
        {children}
      </span>
    </label>
  );
}
