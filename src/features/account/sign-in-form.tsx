"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authErrorMessage } from "./auth-error-message";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Phase = { kind: "form" } | { kind: "sending" } | { kind: "sent"; email: string };

/** Connexion par lien magique : on saisit son adresse, on reçoit un lien, on l'ouvre sur cet appareil. */
export function SignInForm({ onSend }: { onSend: (email: string) => Promise<void> }) {
  const [email, setEmail] = useState("");
  const [phase, setPhase] = useState<Phase>({ kind: "form" });
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);

  async function send(address: string) {
    setError("");
    if (!EMAIL.test(address.trim())) {
      setError("Saisis une adresse e-mail valide, par exemple nom@exemple.fr.");
      input.current?.focus();
      return;
    }
    setPhase({ kind: "sending" });
    try {
      await onSend(address);
      setPhase({ kind: "sent", email: address.trim() });
    } catch (failure) {
      setPhase({ kind: "form" });
      setError(authErrorMessage(failure));
      input.current?.focus();
    }
  }

  const sent = phase.kind === "sent";
  return (
    <div className="flex flex-col gap-3">
      {!sent && (
        <form
          noValidate
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            void send(email);
          }}
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="account-email">Adresse e-mail</Label>
            <Input
              id="account-email"
              ref={input}
              type="email"
              value={email}
              autoComplete="email"
              inputMode="email"
              autoCapitalize="none"
              spellCheck={false}
              aria-invalid={error ? true : undefined}
              aria-describedby="account-email-help account-email-error"
              onChange={(event) => setEmail(event.target.value)}
              className="border-input h-12 text-base md:text-base"
            />
            <p id="account-email-help" className="text-muted-foreground text-sm">
              Tu reçois un lien de connexion, sans mot de passe. Le compte est créé à la première
              connexion.
            </p>
            <p
              id="account-email-error"
              role="alert"
              className="text-destructive text-sm font-semibold empty:hidden"
            >
              {error}
            </p>
          </div>
          <Button
            type="submit"
            aria-busy={phase.kind === "sending"}
            disabled={phase.kind === "sending"}
            className="bg-primary text-primary-foreground h-12 text-base font-semibold"
          >
            {phase.kind === "sending" ? "Envoi du lien…" : "Recevoir un lien de connexion"}
          </Button>
        </form>
      )}
      <div role="status" className="flex flex-col gap-3">
        {sent && (
          <>
            <p className="font-semibold">
              Lien envoyé à {phase.email}. Ouvre-le depuis cet appareil pour te connecter.
            </p>
            <p className="text-muted-foreground text-sm">
              Rien reçu ? Regarde dans les courriers indésirables, ou demande un nouveau lien.
            </p>
          </>
        )}
      </div>
      {sent && (
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="outline"
            className="h-12 text-base"
            onClick={() => void send(phase.email)}
          >
            Renvoyer le lien
          </Button>
          <Button
            variant="outline"
            className="h-12 text-base"
            onClick={() => {
              setPhase({ kind: "form" });
              setError("");
            }}
          >
            Autre adresse
          </Button>
        </div>
      )}
      {sent && error && (
        <p role="alert" className="text-destructive text-sm font-semibold">
          {error}
        </p>
      )}
    </div>
  );
}
