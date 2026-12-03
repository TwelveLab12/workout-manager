"use client";

import {
  createRest,
  insertRestAfter,
  updateRestDuration,
  updateWorkoutInfo,
} from "@/domain/operations";
import { restSlots } from "@/domain/rest-slots";
import { templateName, UNNAMED_TEMPLATE } from "@/features/templates/template-name";
import { templateSummary } from "@/features/templates/template-preview";
import type { ExerciseCatalog } from "../use-exercise-catalog";
import type { TemplateActions } from "../use-template-actions";
import { ExerciseSheet } from "./exercise-sheet";
import { RestForm } from "./rest-form";
import { SessionInfoForm } from "./session-info-form";
import { SetSheet } from "./set-sheet";
import type { EditableSession, SheetState } from "./sheet-state";
import { TemplateForm } from "./template-form";
import { UpdateTemplateForm } from "./update-template-form";

interface SessionSheetProps {
  sheet: SheetState;
  session: EditableSession;
  /** Titre de la séance quand elle n'a pas de nom. */
  fallbackTitle: string;
  catalog: ExerciseCatalog;
  templates: TemplateActions;
  announce: (text: string) => void;
  /** Passe à une autre feuille. */
  onOpen: (next: SheetState) => void;
  onClose: () => void;
  onAddExercise: () => void;
  onDeleteExercise: (exerciseId: string) => void;
}

/** Le contenu de la feuille ouverte sur la séance. */
export function SessionSheet({
  sheet,
  session,
  fallbackTitle,
  catalog,
  templates,
  announce,
  onOpen,
  onClose,
  onAddExercise,
  onDeleteExercise,
}: SessionSheetProps) {
  const { workout, apply, now } = session;
  const isTemplate = Boolean(workout.template);

  switch (sheet.kind) {
    case "add-set":
    case "set-rest":
    case "set-variant":
      return (
        <SetSheet sheet={sheet} session={session} onClose={onClose} onAddExercise={onAddExercise} />
      );
    case "edit-exercise":
    case "add-exercise":
    case "new-exercise":
      return (
        <ExerciseSheet
          sheet={sheet}
          session={session}
          catalog={catalog}
          announce={announce}
          onOpen={onOpen}
          onClose={onClose}
          onDeleteExercise={onDeleteExercise}
        />
      );
    case "rest": {
      const rest = sheet.restId ? workout.items.find((item) => item.id === sheet.restId) : null;
      if (sheet.restId && rest?.type !== "rest") return null;
      return (
        <RestForm
          mode={
            rest?.type === "rest"
              ? { kind: "edit", durationSec: rest.durationSec }
              : { kind: "add", slots: restSlots(workout.items) }
          }
          onAddExercise={onAddExercise}
          onSubmit={({ durationSec, afterId }) => {
            if (rest?.type === "rest") {
              apply((w) => updateRestDuration(w, rest.id, durationSec, now()), "Pause modifiée");
            } else if (afterId) {
              const at = now();
              const item = createRest({ id: crypto.randomUUID(), now: at, durationSec });
              apply((w) => insertRestAfter(w, afterId, item, at), "Pause ajoutée");
            }
            onClose();
          }}
        />
      );
    }
    case "edit-session":
      return (
        <SessionInfoForm
          name={workout.name ?? ""}
          date={workout.date}
          fallbackTitle={fallbackTitle}
          title={isTemplate ? "Renommer la routine" : undefined}
          nameLabel={isTemplate ? "Nom de la routine" : undefined}
          showDate={!isTemplate}
          onSubmit={(info) => {
            apply(
              (w) => updateWorkoutInfo(w, info, now()),
              isTemplate ? "Routine modifiée" : "Séance modifiée",
            );
            onClose();
          }}
        />
      );
    case "save-template":
      return (
        <TemplateForm
          defaultName={sheet.defaultName}
          savedName={templates.savedName}
          failed={templates.saveFailed}
          onSubmit={templates.save}
        />
      );
    case "save-variant":
      return (
        <TemplateForm
          defaultName={sheet.defaultName}
          savedName={templates.savedName}
          failed={templates.saveFailed}
          variantOf={templates.origin ? templateName(templates.origin.template) : UNNAMED_TEMPLATE}
          onSubmit={templates.save}
        />
      );
    case "update-template":
      return (
        <UpdateTemplateForm
          name={templates.updatedName ?? sheet.name}
          before={sheet.before}
          after={templateSummary(workout)}
          updated={templates.updatedName !== null}
          failure={templates.updateFailure}
          onConfirm={() => templates.update(sheet.templateId)}
        />
      );
    default:
      sheet satisfies never;
      return null;
  }
}
