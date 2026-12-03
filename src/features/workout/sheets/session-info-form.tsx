"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SheetClose, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { StickyFooter } from "./sticky-footer";
import { isValidDate } from "@/domain/operations";

interface SessionInfoFormProps {
  /** Libellé actuel ; vide = titre par défaut de l'écran. */
  name: string;
  /** Jour actuel, `YYYY-MM-DD`. */
  date: string;
  /** Titre affiché quand le libellé est vide, repris en indice du champ. */
  fallbackTitle: string;
  onSubmit: (value: { name: string; date: string }) => void;
  /** Titre de la feuille ; « Modifier la séance » par défaut. */
  title?: string;
  /**
   * Étiquette du champ ; « Libellé » par défaut. Une routine dit « Nom de la routine », comme à sa
   * création : une même donnée garde la même étiquette (WCAG 3.2.4).
   */
  nameLabel?: string;
  /** Un modèle n'a pas de date : le champ disparaît et la date d'origine est conservée. */
  showDate?: boolean;
}

/** Libellé et jour de la séance (l'heure n'est pas gardée : elle n'a pas de sens ici). */
export function SessionInfoForm({
  name: initialName,
  date: initialDate,
  fallbackTitle,
  onSubmit,
  title = "Modifier la séance",
  nameLabel = "Libellé",
  showDate = true,
}: SessionInfoFormProps) {
  const [name, setName] = useState(initialName);
  const [date, setDate] = useState(initialDate);
  const [error, setError] = useState("");
  const nameInput = useRef<HTMLInputElement>(null);
  const dateInput = useRef<HTMLInputElement>(null);
  useEffect(() => nameInput.current?.focus(), []);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (showDate && !isValidDate(date)) {
      setError("Choisis une date valide.");
      dateInput.current?.focus();
      return;
    }
    onSubmit({ name, date });
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <SheetHeader>
        <SheetTitle className="font-heading text-xl font-bold tracking-wide uppercase">
          {title}
        </SheetTitle>
      </SheetHeader>
      <div className="flex flex-col gap-4 px-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="session-name">
            {nameLabel} <span className="font-normal text-muted-foreground">(facultatif)</span>
          </Label>
          <Input
            id="session-name"
            ref={nameInput}
            value={name}
            maxLength={60}
            autoComplete="off"
            placeholder={fallbackTitle}
            onChange={(event) => setName(event.target.value)}
            className="h-12 border-input text-base md:text-base"
          />
        </div>
        {showDate && (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="session-date">
              Date <span className="font-normal text-muted-foreground">(obligatoire)</span>
            </Label>
            <Input
              id="session-date"
              ref={dateInput}
              type="date"
              aria-required="true"
              value={date}
              aria-invalid={error ? true : undefined}
              aria-describedby="session-date-error"
              onChange={(event) => {
                setDate(event.target.value);
                setError("");
              }}
              className="h-12 border-input text-base md:text-base"
            />
            <p
              id="session-date-error"
              role="alert"
              className="text-sm font-semibold text-destructive empty:sr-only"
            >
              {error}
            </p>
          </div>
        )}
      </div>
      <StickyFooter className="grid grid-cols-2">
        <SheetClose render={<Button type="button" variant="outline" className="h-12 text-base" />}>
          Annuler
        </SheetClose>
        <Button
          type="submit"
          className="h-12 bg-primary text-base font-semibold text-primary-foreground"
        >
          Enregistrer
        </Button>
      </StickyFooter>
    </form>
  );
}
