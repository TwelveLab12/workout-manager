"use client";

import { useEffect, useState } from "react";
import { createTemplate, updateTemplateFromWorkout } from "@/domain/operations";
import type { IsoDateTime, Workout } from "@/domain/workout";
import type { WorkoutRepository } from "@/lib/repositories/workout-repository";
import {
  nextTemplateName,
  nextVariantName,
  templateName,
} from "@/features/templates/template-name";
import type { UpdateTemplateFailure } from "./sheets/update-template-form";

interface TemplateActionsOptions {
  workout: Workout;
  repository: WorkoutRepository;
  now: () => IsoDateTime;
}

/**
 * Les routines vues d'une séance (ADR 0027, 0045, 0047) : l'enregistrer comme routine ou comme
 * variante, et mettre à jour sa routine d'origine. La séance n'est jamais modifiée.
 */
export function useTemplateActions({ workout, repository, now }: TemplateActionsOptions) {
  /** Enregistrement comme routine : nom de la routine créée (`null` avant) et échec d'écriture. */
  const [savedName, setSavedName] = useState<string | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  /** Mise à jour de la routine d'origine : son nom une fois faite (`null` avant), échec. */
  const [updatedName, setUpdatedName] = useState<string | null>(null);
  const [updateFailure, setUpdateFailure] = useState<UpdateTemplateFailure | null>(null);
  /**
   * Nom proposé à une séance sans libellé : « Routine N », comme « Nouvelle routine » (ADR 0045). Il
   * dépend des routines enregistrées, donc d'une lecture : elle est faite d'avance, pour que la feuille
   * s'ouvre dans l'appui qui ferme le menu. Une attente laisserait le focus sur le bouton du menu,
   * démonté à la fin de sa fermeture (WCAG 2.4.3). Vide tant que la lecture n'a pas abouti.
   */
  const [suggestedName, setSuggestedName] = useState("");
  /**
   * Routine d'origine d'une séance démarrée depuis elle (ADR 0047), lue d'avance avec le nom proposé
   * à une variante, pour la même raison. `null` tant que la lecture n'a pas abouti, ou quand la
   * routine est supprimée ou pas encore arrivée sur cet appareil : la séance propose alors
   * « Enregistrer comme routine », comme une séance libre.
   */
  const [origin, setOrigin] = useState<{ template: Workout; variantName: string } | null>(null);
  const [reads, setReads] = useState(0);
  /** Relit les routines : après chaque changement qui touche les noms proposés ou l'origine. */
  const reload = () => setReads((count) => count + 1);

  const isTemplate = Boolean(workout.template);
  const needsName = !isTemplate && !workout.name;
  const originId = isTemplate ? undefined : workout.templateId;
  useEffect(() => {
    if (!needsName && originId === undefined) return;
    let cancelled = false;
    repository.list().then(
      (workouts) => {
        if (cancelled) return;
        setSuggestedName(nextTemplateName(workouts));
        const template = workouts.find((w) => w.template && w.id === originId);
        setOrigin(template ? { template, variantName: nextVariantName(template, workouts) } : null);
      },
      () => {},
    );
    return () => {
      cancelled = true;
    };
  }, [needsName, originId, repository, reads]);

  /** Avant d'ouvrir « Enregistrer comme… » : oublie le résultat précédent. */
  function resetSave() {
    if (savedName !== null) reload();
    setSavedName(null);
    setSaveFailed(false);
  }

  /** Avant d'ouvrir « Mettre à jour la routine » : oublie le résultat précédent. */
  function resetUpdate() {
    if (updatedName !== null) reload();
    setUpdatedName(null);
    setUpdateFailure(null);
  }

  /** Enregistre la structure de la séance comme routine (ADR 0027). */
  function save(name: string) {
    // L'alerte se vide d'abord : un même échec répété est annoncé de nouveau (WCAG 4.1.3).
    setSaveFailed(false);
    const template = createTemplate({
      workout,
      id: crypto.randomUUID(),
      name,
      now: now(),
      uuid: () => crypto.randomUUID(),
    });
    repository.save(template).then(
      () => {
        setSaveFailed(false);
        setSavedName(template.name ?? "");
        reload();
      },
      () => setSaveFailed(true),
    );
  }

  /**
   * Remplace la structure de la routine d'origine par celle de la séance (ADR 0047). La routine est
   * relue juste avant : un renommage arrivé par la synchro depuis la lecture d'avance n'est pas
   * écrasé. Supprimée entre-temps, elle n'est pas recréée : l'échec le dit, et la routine d'origine
   * est relue pour que le menu propose « Enregistrer comme routine ».
   */
  function update(templateId: string) {
    // L'alerte se vide d'abord : un même échec répété est annoncé de nouveau (WCAG 4.1.3).
    setUpdateFailure(null);
    repository.get(templateId).then(
      (current) => {
        if (!current?.template) {
          setUpdateFailure("missing");
          reload();
          return;
        }
        const updated = updateTemplateFromWorkout({
          template: current,
          workout,
          now: now(),
          uuid: () => crypto.randomUUID(),
        });
        return repository.save(updated).then(
          () => {
            setUpdatedName(templateName(updated));
            reload();
          },
          () => setUpdateFailure("write"),
        );
      },
      () => setUpdateFailure("write"),
    );
  }

  return {
    origin,
    /** Nom proposé par « Enregistrer comme routine » : le libellé de la séance, sinon « Routine N ». */
    proposedName: workout.name || suggestedName,
    savedName,
    saveFailed,
    updatedName,
    updateFailure,
    resetSave,
    resetUpdate,
    save,
    update,
  };
}

export type TemplateActions = ReturnType<typeof useTemplateActions>;
