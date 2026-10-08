"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authErrorMessage } from "./auth-error-message";
import { EMAIL } from "./validation";

/**
 * Mot de passe oublié : on saisit son adresse, on reçoit un lien pour choisir un nouveau mot de passe. La
 * réponse est la même que l'adresse ait un compte ou non (on ne révèle pas qui est inscrit).
 */
export function ForgotPasswordForm({
  onSend,
  onBack,
}: {
  onSend: (email: string) => Promise<void>;
  onBack: () => void;
}) {
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const sentNote = useRef<HTMLParagraphElement>(null);
  const focusSent = useRef(false);

  // Le formulaire disparaît à l'envoi : le focus suit la confirmation, il ne tombe pas sur la page.
  useEffect(() => {
    if (sentTo && focusSent.current) {
      sentNote.current?.focus();
      focusSent.current = false;
    }
  }, [sentTo]);

  async function submit() {
    if (busy) return;
    setError("");
    if (!EMAIL.test(email.trim())) {
      setError("Saisis une adresse e-mail valide, par exemple nom@exemple.fr.");
      input.current?.focus();
      return;
    }
    setBusy(true);
    try {
      await onSend(email);
      focusSent.current = true;
      setSentTo(email.trim());
    } catch (failure) {
      setError(authErrorMessage(failure));
      input.current?.focus();
    } finally {
      setBusy(false);
    }
  }

  if (sentTo) {
    return (
      <div className="flex flex-col gap-3">
        <div role="status" className="flex flex-col gap-3">
          <p ref={sentNote} tabIndex={-1} className="font-semibold break-words outline-offset-4">
            Si un compte existe pour {sentTo}, un e-mail vient de partir avec un lien pour choisir
            un nouveau mot de passe.
          </p>
          <p className="text-muted-foreground text-sm">
            Ouvre-le depuis cet appareil ; il expire au bout d&apos;un moment. Rien reçu ? Regarde
            dans les courriers indésirables.
          </p>
        </div>
        <Button
          variant="outline"
          className="h-auto min-h-12 py-2 text-base whitespace-normal"
          onClick={onBack}
        >
          Retour à la connexion
        </Button>
      </div>
    );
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
        <Label htmlFor="forgot-email">Adresse e-mail</Label>
        <Input
          id="forgot-email"
          ref={input}
          type="email"
          value={email}
          autoComplete="email"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          aria-required="true"
          aria-invalid={error ? true : undefined}
          aria-describedby="forgot-email-help forgot-email-error"
          onChange={(event) => setEmail(event.target.value)}
          className="border-input h-12 text-base md:text-base"
        />
        <p id="forgot-email-help" className="text-muted-foreground text-sm">
          Obligatoire. Tu reçois un lien pour choisir un nouveau mot de passe.
        </p>
        <p
          id="forgot-email-error"
          role="alert"
          className="text-destructive text-sm font-semibold empty:-mt-1.5"
        >
          {error}
        </p>
      </div>
      <Button
        type="submit"
        aria-disabled={busy}
        aria-busy={busy}
        className="bg-primary text-primary-foreground h-12 text-base font-semibold aria-disabled:pointer-events-none aria-disabled:opacity-50"
      >
        {busy ? "Envoi du lien…" : "Envoyer le lien de réinitialisation"}
      </Button>
      <Button
        type="button"
        variant="outline"
        className="h-auto min-h-12 py-2 text-base whitespace-normal"
        onClick={onBack}
      >
        Retour à la connexion
      </Button>
    </form>
  );
}
