"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { authErrorMessage } from "./auth-error-message";
import { PasswordField, ShowPasswordToggle } from "./password-field";
import { MIN_PASSWORD_LENGTH } from "./validation";

/**
 * Définir ou changer le mot de passe du compte connecté. Proposé, jamais imposé (ADR 0018) : tant qu'il
 * n'est pas défini, la section invite à le faire ; ensuite le formulaire est replié sous « Changer ».
 */
export function SetPasswordSection({
  hasPassword,
  onSet,
}: {
  hasPassword: boolean;
  onSet: (password: string) => Promise<void>;
}) {
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const first = useRef<HTMLInputElement>(null);
  const second = useRef<HTMLInputElement>(null);

  async function submit() {
    if (busy) return;
    setError("");
    setDone("");
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Choisis un mot de passe d'au moins ${MIN_PASSWORD_LENGTH} caractères.`);
      first.current?.focus();
      return;
    }
    if (password !== confirmation) {
      setError("Les deux mots de passe sont différents. Saisis-les à nouveau.");
      second.current?.focus();
      return;
    }
    setBusy(true);
    try {
      await onSet(password);
      setPassword("");
      setConfirmation("");
      setDone(
        "Mot de passe enregistré. Tu peux maintenant te connecter avec ton adresse et ce mot de passe.",
      );
    } catch (failure) {
      setError(authErrorMessage(failure));
      first.current?.focus();
    } finally {
      setBusy(false);
    }
  }

  const form = (
    <form
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      {/* Le formulaire seul ne porte pas l'identifiant du compte : les gestionnaires de mots de passe s'en servent. */}
      <PasswordField
        id="new-password"
        ref={first}
        label="Nouveau mot de passe"
        value={password}
        onChange={setPassword}
        autoComplete="new-password"
        visible={visible}
        invalid={Boolean(error)}
        describedBy="new-password-help new-password-error"
      />
      <p id="new-password-help" className="text-muted-foreground -mt-1.5 text-sm">
        Au moins {MIN_PASSWORD_LENGTH} caractères ; une phrase longue est plus sûre qu&apos;un mot
        compliqué.
      </p>
      <PasswordField
        id="confirm-password"
        ref={second}
        label="Confirme le mot de passe"
        value={confirmation}
        onChange={setConfirmation}
        autoComplete="new-password"
        visible={visible}
        invalid={Boolean(error)}
        describedBy="new-password-error"
      />
      <ShowPasswordToggle checked={visible} onChange={setVisible} />
      <p
        id="new-password-error"
        role="alert"
        className="text-destructive text-sm font-semibold empty:hidden"
      >
        {error}
      </p>
      <Button
        type="submit"
        aria-disabled={busy}
        aria-busy={busy}
        className="bg-primary text-primary-foreground h-12 text-base font-semibold aria-disabled:pointer-events-none aria-disabled:opacity-50"
      >
        {busy
          ? "Enregistrement…"
          : hasPassword
            ? "Changer le mot de passe"
            : "Définir le mot de passe"}
      </Button>
    </form>
  );

  return (
    <section
      aria-labelledby="password-title"
      className={`flex flex-col gap-3 ${hasPassword ? "" : "border-primary rounded-2xl border-2 p-3.5"}`}
    >
      <h2 id="password-title" className="font-heading text-xl font-bold">
        {hasPassword ? "Mot de passe" : "Définis un mot de passe"}
      </h2>
      <div role="status" className="font-semibold empty:hidden">
        {done}
      </div>
      {hasPassword ? (
        <>
          <p>Un mot de passe est défini : tu te connectes avec ton adresse et ce mot de passe.</p>
          <details>
            <summary className="flex min-h-12 cursor-pointer items-center font-semibold">
              Changer le mot de passe
            </summary>
            <div className="pt-2">{form}</div>
          </details>
        </>
      ) : (
        <>
          <p>
            Pour te reconnecter sans attendre un e-mail à chaque fois, définis un mot de passe.
            C&apos;est facultatif : le lien de connexion reste possible.
          </p>
          {form}
        </>
      )}
    </section>
  );
}
