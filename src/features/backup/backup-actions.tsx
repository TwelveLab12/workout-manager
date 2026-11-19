"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { exportBackup, importWorkouts, parseBackup } from "@/lib/import-export/backup";
import { toLocalDate } from "@/lib/format";
import type { WorkoutRepository } from "@/lib/repositories/workout-repository";
import { downloadTextFile } from "./download";

const MAX_FILE_BYTES = 20 * 1024 * 1024;
const MAX_LISTED_ERRORS = 5;

type Message = { kind: "success" | "error"; text: string; details?: string[] };

interface BackupActionsProps {
  repository: WorkoutRepository;
  /** Appelé après un import qui a écrit des séances, pour rafraîchir l'affichage. */
  onImported?: () => void;
}

/** Export et import JSON : la seule sauvegarde tant que la synchro n'existe pas (ADR 0004). */
export function BackupActions({ repository, onImported }: BackupActionsProps) {
  const [message, setMessage] = useState<Message | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  async function exportAll() {
    try {
      const workouts = await repository.list();
      const now = new Date();
      downloadTextFile(
        `workout-manager-${toLocalDate(now)}.json`,
        exportBackup(workouts, now.toISOString()),
      );
      setMessage({
        kind: "success",
        text: `${workouts.length} séance${workouts.length > 1 ? "s" : ""} exportée${workouts.length > 1 ? "s" : ""}.`,
      });
    } catch {
      setMessage({
        kind: "error",
        text: "L'export a échoué : les séances n'ont pas pu être lues.",
      });
    }
  }

  async function importFile(file: File) {
    if (file.size > MAX_FILE_BYTES) {
      setMessage({ kind: "error", text: "Ce fichier est trop volumineux pour une sauvegarde." });
      return;
    }
    const parsed = parseBackup(await file.text());
    if (!parsed.ok) {
      const listed = parsed.errors.slice(0, MAX_LISTED_ERRORS);
      const hidden = parsed.errors.length - listed.length;
      setMessage({
        kind: "error",
        text: "Import refusé : rien n'a été modifié.",
        details: hidden > 0 ? [...listed, `… et ${hidden} autre${hidden > 1 ? "s" : ""}.`] : listed,
      });
      return;
    }
    try {
      const { added, updated, skipped } = await importWorkouts(repository, parsed.workouts);
      setMessage({
        kind: "success",
        text: `Import terminé : ${added} ajoutée${added > 1 ? "s" : ""}, ${updated} mise${updated > 1 ? "s" : ""} à jour, ${skipped} déjà à jour.`,
      });
      if (added + updated > 0) onImported?.();
    } catch {
      setMessage({ kind: "error", text: "L'import a échoué pendant l'écriture. Réessaie." });
    }
  }

  return (
    <section aria-labelledby="sauvegarde-titre" className="flex flex-col gap-3">
      <h2
        id="sauvegarde-titre"
        tabIndex={-1}
        className="font-heading text-xl font-bold outline-offset-4"
      >
        Sauvegarde
      </h2>
      <p className="text-sm text-muted-foreground">
        Tes séances restent sur cet appareil. Exporte-les pour en garder une copie ou les retrouver
        ailleurs.
      </p>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" className="h-12" onClick={exportAll}>
          <span>
            Exporter <span className="sr-only">mes séances</span>
          </span>
        </Button>
        <Button variant="outline" className="h-12" onClick={() => fileInput.current?.click()}>
          <span>
            Importer <span className="sr-only">une sauvegarde</span>
          </span>
        </Button>
      </div>
      <input
        ref={fileInput}
        type="file"
        accept="application/json,.json"
        tabIndex={-1}
        aria-hidden="true"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void importFile(file);
        }}
      />
      <div role="status" className="text-sm">
        {message?.kind === "success" && <MessageBody message={message} />}
      </div>
      {/* Une alerte insérée est annoncée d'emblée : pas besoin de la garder vide dans la page, où elle
          s'ajouterait aux alertes des formulaires voisins. */}
      {message?.kind === "error" && (
        <div role="alert" className="text-sm">
          <MessageBody message={message} />
        </div>
      )}
    </section>
  );
}

function MessageBody({ message }: { message: Message }) {
  return (
    <div className={message.kind === "error" ? "text-destructive" : "text-foreground"}>
      <p className="font-semibold">{message.text}</p>
      {message.details && (
        <ul className="mt-1 list-disc pl-5">
          {message.details.map((detail) => (
            <li key={detail}>{detail}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
