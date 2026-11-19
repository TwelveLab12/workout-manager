"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  addEquipment,
  BUILT_IN_EQUIPMENT,
  equipmentChoices,
  isSelected,
  toggleEquipment,
} from "@/domain/equipment";

interface EquipmentSectionProps {
  /** Le matériel de l'utilisateur, dans l'ordre. */
  equipment: string[];
  onChange: (next: string[]) => void;
}

const isBuiltIn = (name: string) => BUILT_IN_EQUIPMENT.some((own) => own === name);

/** Le matériel que l'utilisateur a à disposition : seul celui-ci est proposé dans la fiche d'un exercice. */
export function EquipmentSection({ equipment, onChange }: EquipmentSectionProps) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const choices = equipmentChoices(equipment);

  function add(event: React.FormEvent) {
    event.preventDefault();
    const typed = name.trim();
    if (!typed) {
      setError("Donne un nom au matériel.");
      input.current?.focus();
      return;
    }
    if (isSelected(equipment, typed) || BUILT_IN_EQUIPMENT.some((own) => own === typed)) {
      setError("Ce matériel est déjà dans la liste.");
      input.current?.focus();
      return;
    }
    setError("");
    setName("");
    onChange(addEquipment(equipment, typed));
    input.current?.focus();
  }

  return (
    <section aria-labelledby="equipment-title" className="flex flex-col gap-3">
      <h2 id="equipment-title" className="font-heading text-xl font-bold">
        Mon matériel
      </h2>
      <p className="text-sm text-muted-foreground">
        Coche ce que tu utilises : seul ce matériel est proposé quand tu crées un exercice. Un
        exercice garde son matériel même s&apos;il n&apos;est plus coché.
      </p>
      <ul className="flex flex-col">
        {choices.map((choice) => (
          <li key={choice} className="flex items-center justify-between gap-2">
            {isBuiltIn(choice) ? (
              <label className="flex min-h-12 flex-1 items-center gap-3 text-base font-medium">
                <input
                  type="checkbox"
                  checked={isSelected(equipment, choice)}
                  onChange={() => onChange(toggleEquipment(equipment, choice))}
                  className="size-6 shrink-0 accent-primary"
                />
                {choice}
              </label>
            ) : (
              <>
                <span className="flex min-h-12 flex-1 items-center text-base font-medium break-words">
                  {choice}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onChange(toggleEquipment(equipment, choice));
                    input.current?.focus();
                  }}
                  aria-label={`Retirer ${choice}`}
                  className="inline-flex min-h-12 items-center justify-center rounded-xl border border-border bg-card px-4 font-semibold text-destructive hover:bg-secondary"
                >
                  <span aria-hidden="true">Retirer</span>
                </button>
              </>
            )}
          </li>
        ))}
      </ul>
      <form onSubmit={add} noValidate className="flex flex-col gap-1.5">
        <Label htmlFor="equipment-new">Ajouter un matériel</Label>
        <div className="flex gap-2">
          <Input
            id="equipment-new"
            ref={input}
            value={name}
            autoComplete="off"
            aria-invalid={error !== ""}
            aria-describedby="equipment-error"
            onChange={(event) => setName(event.target.value)}
            className="h-12 min-w-0 flex-1 border-input text-base md:text-base"
          />
          <Button type="submit" variant="outline" className="h-12 text-base">
            Ajouter
          </Button>
        </div>
        <p
          id="equipment-error"
          role="alert"
          className="text-sm font-semibold text-destructive empty:hidden"
        >
          {error}
        </p>
      </form>
    </section>
  );
}
