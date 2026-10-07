"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authErrorMessage } from "./auth-error-message";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Phase = "form" | "sending" | "sent";

/**
 * Connexion par lien magique : on saisit son adresse, on reçoit un lien, on l'ouvre sur cet appareil.
 * Le focus suit le contenu : l'élément qui disparaît (bouton d'envoi, formulaire) ne le laisse jamais
 * sur la page entière.
 */
export function SignInForm({ onSend }: { onSend: (email: string) => Promise<void> }) {
  const [email, setEmail] = useState("");
  const [phase, setPhase] = useState<Phase>("form");
  const [sentTo, setSentTo] = useState("");
  const [sentCount, setSentCount] = useState(0);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const sentNote = useRef<HTMLParagraphElement>(null);
  const focusAfter = useRef<"input" | "sent" | null>(null);

  // Après un changement de contenu demandé par l'utilisateur, le focus va à ce qui apparaît.
  useEffect(() => {
    if (focusAfter.current === "input") input.current?.focus();
    if (focusAfter.current === "sent") sentNote.current?.focus();
    focusAfter.current = null;
  }, [phase]);

  async function send(address: string, resend: boolean) {
    if (phase === "sending" || resending) return;
    setError("");
    if (!EMAIL.test(address.trim())) {
      setError("Saisis une adresse e-mail valide, par exemple nom@exemple.fr.");
      input.current?.focus();
      return;
    }
    if (resend) setResending(true);
    else setPhase("sending");
    try {
      await onSend(address);
      setSentTo(address.trim());
      setSentCount((count) => count + 1);
      if (!resend) focusAfter.current = "sent";
      setPhase("sent");
    } catch (failure) {
      setError(authErrorMessage(failure));
      if (!resend) {
        focusAfter.current = "input";
        setPhase("form");
      }
    } finally {
      setResending(false);
    }
  }

  const sent = phase === "sent";
  const sending = phase === "sending";
  return (
    <div className="flex flex-col gap-3">
      {!sent && (
        <form
          noValidate
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            void send(email, false);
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
              aria-required="true"
              aria-invalid={error ? true : undefined}
              aria-describedby="account-email-help account-email-error"
              onChange={(event) => setEmail(event.target.value)}
              className="border-input h-12 text-base md:text-base"
            />
            <p id="account-email-help" className="text-muted-foreground text-sm">
              Obligatoire. Tu reçois un lien de connexion, sans mot de passe ; le compte est créé à
              la première connexion.
            </p>
            {/* Lue avec le champ (aria-describedby) puisque le focus y revient : pas de role="alert", qui doublerait la lecture. */}
            <p id="account-email-error" className="text-destructive text-sm font-semibold">
              {error}
            </p>
          </div>
          <Button
            type="submit"
            aria-disabled={sending}
            aria-busy={sending}
            className="bg-primary text-primary-foreground h-12 text-base font-semibold aria-disabled:pointer-events-none aria-disabled:opacity-50"
          >
            {sending ? "Envoi du lien…" : "Recevoir un lien de connexion"}
          </Button>
        </form>
      )}
      <div role="status" className="flex flex-col gap-3">
        {sent && (
          <>
            <p ref={sentNote} tabIndex={-1} className="font-semibold break-words outline-offset-4">
              {sentCount > 1 ? "Nouveau lien envoyé à" : "Lien envoyé à"} {sentTo}. Ouvre-le depuis
              cet appareil pour te connecter.
            </p>
            <p className="text-muted-foreground text-sm">
              Rien reçu ? Regarde dans les courriers indésirables, ou demande un nouveau lien.
            </p>
          </>
        )}
      </div>
      {sent && (
        <>
          <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
            <Button
              variant="outline"
              aria-disabled={resending}
              className="h-auto min-h-12 py-2 text-base whitespace-normal aria-disabled:pointer-events-none aria-disabled:opacity-50"
              onClick={() => void send(sentTo, true)}
            >
              Renvoyer le lien
            </Button>
            <Button
              variant="outline"
              className="h-auto min-h-12 py-2 text-base whitespace-normal"
              onClick={() => {
                focusAfter.current = "input";
                setError("");
                setPhase("form");
              }}
            >
              Autre adresse
            </Button>
          </div>
          <p role="alert" className="text-destructive text-sm font-semibold">
            {error}
          </p>
        </>
      )}
    </div>
  );
}
