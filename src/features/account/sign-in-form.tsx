"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AuthError } from "@/lib/auth/auth-service";
import { authErrorMessage, cooldownMessage, COOLDOWN_PREFIX } from "./auth-error-message";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Phase = "form" | "sending" | "sent";

/** Délai que Supabase impose entre deux liens pour une même adresse. */
const COOLDOWN_SECONDS = 60;

/** Secondes restantes avant `until` (0 si le délai est passé). */
function remainingSeconds(until: number, now: number): number {
  return Math.max(0, Math.ceil((until - now) / 1000));
}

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
  // Dernière adresse pour laquelle un lien a été demandé, et l'instant où l'on pourra en redemander un.
  const [cooldown, setCooldown] = useState<{ address: string; until: number } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const input = useRef<HTMLInputElement>(null);
  const sentNote = useRef<HTMLParagraphElement>(null);
  const focusAfter = useRef<"input" | "sent" | null>(null);

  // Après un changement de contenu demandé par l'utilisateur, le focus va à ce qui apparaît.
  useEffect(() => {
    if (focusAfter.current === "input") input.current?.focus();
    if (focusAfter.current === "sent") sentNote.current?.focus();
    focusAfter.current = null;
  }, [phase]);

  // Un tick par seconde seulement tant qu'un délai court ; il n'est pas annoncé (voir `aria-describedby`).
  const cooling = cooldown !== null && remainingSeconds(cooldown.until, now) > 0;
  useEffect(() => {
    if (!cooling) return;
    const timer = setInterval(() => {
      const at = Date.now();
      setNow(at);
      // Le délai est écoulé : le message qui demandait d'attendre ne doit pas rester affiché.
      if (cooldown && remainingSeconds(cooldown.until, at) === 0) {
        setError((message) => (message.startsWith(COOLDOWN_PREFIX) ? "" : message));
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [cooling, cooldown]);

  function startCooldown(address: string, seconds: number) {
    const at = Date.now();
    setNow(at);
    setCooldown({ address, until: at + seconds * 1000 });
  }

  async function send(address: string, resend: boolean) {
    if (phase === "sending" || resending) return;
    setError("");
    if (!EMAIL.test(address.trim())) {
      setError("Saisis une adresse e-mail valide, par exemple nom@exemple.fr.");
      input.current?.focus();
      return;
    }
    // Même adresse pendant le délai : inutile d'interroger le serveur, il refuserait.
    const same = cooldown?.address === address.trim().toLowerCase();
    const wait = cooldown && same ? remainingSeconds(cooldown.until, Date.now()) : 0;
    if (wait > 0) {
      setNow(Date.now());
      setError(cooldownMessage(wait));
      if (!resend) input.current?.focus();
      return;
    }
    if (resend) setResending(true);
    else setPhase("sending");
    try {
      await onSend(address);
      startCooldown(address.trim().toLowerCase(), COOLDOWN_SECONDS);
      setSentTo(address.trim());
      setSentCount((count) => count + 1);
      if (!resend) focusAfter.current = "sent";
      setPhase("sent");
    } catch (failure) {
      setError(authErrorMessage(failure));
      if (failure instanceof AuthError && failure.code === "cooldown") {
        startCooldown(address.trim().toLowerCase(), failure.retryAfterSeconds ?? COOLDOWN_SECONDS);
      }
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
              aria-disabled={resending || cooling}
              aria-describedby="account-resend-wait"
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
          {/* Décompte visible, relié au bouton mais non annoncé à chaque seconde (pas de région live). */}
          <p id="account-resend-wait" className="text-muted-foreground text-sm">
            {cooling && cooldown
              ? `Nouveau lien possible dans ${remainingSeconds(cooldown.until, now)} s.`
              : ""}
          </p>
          <p role="alert" className="text-destructive text-sm font-semibold">
            {error}
          </p>
        </>
      )}
    </div>
  );
}
