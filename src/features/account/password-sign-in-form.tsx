"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authErrorMessage } from "./auth-error-message";
import { PasswordField, ShowPasswordToggle } from "./password-field";
import { EMAIL } from "./validation";

/** Connexion courante : adresse e-mail et mot de passe. Le lien par e-mail reste proposé à côté. */
export function PasswordSignInForm({
  onSignIn,
}: {
  onSignIn: (email: string, password: string) => Promise<void>;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const emailInput = useRef<HTMLInputElement>(null);
  const passwordInput = useRef<HTMLInputElement>(null);

  async function submit() {
    if (busy) return;
    setError("");
    if (!EMAIL.test(email.trim())) {
      setError("Saisis une adresse e-mail valide, par exemple nom@exemple.fr.");
      emailInput.current?.focus();
      return;
    }
    if (!password) {
      setError("Saisis ton mot de passe.");
      passwordInput.current?.focus();
      return;
    }
    setBusy(true);
    try {
      await onSignIn(email, password);
    } catch (failure) {
      setError(authErrorMessage(failure));
      passwordInput.current?.focus();
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="login-email">Adresse e-mail</Label>
        <Input
          id="login-email"
          ref={emailInput}
          type="email"
          value={email}
          autoComplete="username"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          aria-required="true"
          onChange={(event) => setEmail(event.target.value)}
          className="border-input h-12 text-base md:text-base"
        />
      </div>
      <PasswordField
        id="login-password"
        ref={passwordInput}
        label="Mot de passe"
        value={password}
        onChange={setPassword}
        autoComplete="current-password"
        visible={visible}
        invalid={Boolean(error)}
        describedBy="login-error"
      />
      <ShowPasswordToggle checked={visible} onChange={setVisible} />
      {/* Annoncée (role="alert") : le focus revient sur le champ, mais l'erreur peut concerner l'un ou l'autre. */}
      <p
        id="login-error"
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
        {busy ? "Connexion…" : "Me connecter"}
      </Button>
    </form>
  );
}
