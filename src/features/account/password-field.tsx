import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface PasswordFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: "current-password" | "new-password";
  /** Rend le texte visible (la case « Afficher » est portée par le formulaire, une seule pour tous les champs). */
  visible: boolean;
  /** Aide ou erreur reliées au champ. */
  describedBy?: string;
  invalid?: boolean;
  ref?: React.Ref<HTMLInputElement>;
}

/**
 * Champ de mot de passe : étiquette visible, saisie ou collage libres (gestionnaires de mots de passe,
 * WCAG 3.3.8), `autocomplete` pour qu'ils sachent quoi proposer.
 */
export function PasswordField({
  id,
  label,
  value,
  onChange,
  autoComplete,
  visible,
  describedBy,
  invalid,
  ref,
}: PasswordFieldProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        ref={ref}
        type={visible ? "text" : "password"}
        value={value}
        autoComplete={autoComplete}
        autoCapitalize="none"
        spellCheck={false}
        aria-required="true"
        aria-invalid={invalid ? true : undefined}
        aria-describedby={describedBy}
        onChange={(event) => onChange(event.target.value)}
        className="border-input h-12 text-base md:text-base"
      />
    </div>
  );
}

/** « Afficher le mot de passe » : une vraie case à cocher, nommée et accessible au clavier. */
export function ShowPasswordToggle({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex min-h-12 items-center gap-3 text-sm font-medium">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="accent-primary size-6 shrink-0"
      />
      Afficher le mot de passe
    </label>
  );
}
