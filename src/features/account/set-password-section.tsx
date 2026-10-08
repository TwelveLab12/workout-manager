"use client";

import { useEffect, useRef, useState } from "react";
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
  email,
  onSet,
  recovery = false,
}: {
  hasPassword: boolean;
  /** Identifiant du compte, donné aux gestionnaires de mots de passe avec le nouveau mot de passe. */
  email: string | null;
  onSet: (password: string) => Promise<void>;
  /** Arrivé par un lien de réinitialisation : un seul champ à remplir, aucun repli. */
  recovery?: boolean;
}) {
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [errorField, setErrorField] = useState<"password" | "confirmation" | null>(null);
  // Ouvert tant qu'il n'y a pas de mot de passe ; l'état est gardé ici pour que le formulaire ne soit jamais
  // remonté quand le mot de passe vient d'être défini (le focus resterait sinon sur un bouton disparu).
  const [open, setOpen] = useState(!hasPassword);
  const [done, setDone] = useState("");
  const first = useRef<HTMLInputElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  // Le lien ouvert amène ici : le focus va au titre pour dire où l'on est (une seule fois, à l'arrivée).
  useEffect(() => {
    if (recovery) title.current?.focus();
  }, [recovery]);
  const second = useRef<HTMLInputElement>(null);

  async function submit() {
    if (busy) return;
    setError("");
    setErrorField(null);
    setDone("");
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Choisis un mot de passe d'au moins ${MIN_PASSWORD_LENGTH} caractères.`);
      setErrorField("password");
      first.current?.focus();
      return;
    }
    if (password !== confirmation) {
      setError("Les deux mots de passe sont différents. Saisis-les à nouveau.");
      setErrorField("confirmation");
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
      setErrorField("password");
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
      {/* Identifiant du compte, invisible : les gestionnaires de mots de passe y associent le nouveau mot de passe. */}
      <input
        type="text"
        name="username"
        autoComplete="username"
        value={email ?? ""}
        readOnly
        hidden
      />
      <PasswordField
        id="new-password"
        ref={first}
        label="Nouveau mot de passe"
        value={password}
        onChange={setPassword}
        autoComplete="new-password"
        visible={visible}
        invalid={errorField === "password"}
        describedBy={`new-password-help${errorField === "password" ? " new-password-error" : ""}`}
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
        invalid={errorField === "confirmation"}
        describedBy={errorField === "confirmation" ? "new-password-error" : undefined}
      />
      <ShowPasswordToggle checked={visible} onChange={setVisible} />
      <p
        id="new-password-error"
        role="alert"
        className="text-destructive text-sm font-semibold empty:-mt-3"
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
          : recovery
            ? "Enregistrer le nouveau mot de passe"
            : hasPassword
              ? "Changer le mot de passe"
              : "Définir le mot de passe"}
      </Button>
    </form>
  );

  if (recovery) {
    return (
      <section
        aria-labelledby="password-title"
        className="border-primary flex flex-col gap-3 rounded-2xl border-2 p-3.5"
      >
        <h2
          id="password-title"
          ref={title}
          tabIndex={-1}
          className="font-heading text-xl font-bold outline-offset-4"
        >
          Choisis un nouveau mot de passe
        </h2>
        <p>
          Tu es connecté grâce au lien reçu. Choisis un nouveau mot de passe pour te reconnecter
          ensuite.
        </p>
        {form}
      </section>
    );
  }

  return (
    <section
      aria-labelledby="password-title"
      className={`flex flex-col gap-3 ${hasPassword ? "" : "border-primary rounded-2xl border-2 p-3.5"}`}
    >
      <h2 id="password-title" className="font-heading text-xl font-bold">
        {hasPassword ? "Mot de passe" : "Définis un mot de passe"}
      </h2>
      <div role="status" className="font-semibold empty:-mt-3">
        {done}
      </div>
      <p>
        {hasPassword
          ? "Un mot de passe est défini : tu te connectes avec ton adresse et ce mot de passe."
          : "Pour te reconnecter sans attendre un e-mail à chaque fois, définis un mot de passe. C'est facultatif : le lien de connexion reste possible."}
      </p>
      <details open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
        <summary className="flex min-h-12 cursor-pointer items-center font-semibold">
          {hasPassword ? "Changer le mot de passe" : "Définir le mot de passe"}
        </summary>
        <div className="pt-2">{form}</div>
      </details>
    </section>
  );
}
