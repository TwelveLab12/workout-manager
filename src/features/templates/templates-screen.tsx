"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { LoadState } from "@/components/load-state";
import { createWorkoutFromTemplate } from "@/domain/operations";
import type { Workout } from "@/domain/workout";
import { NAV_ITEMS } from "@/features/navigation/nav-items";
import { PageHeader } from "@/features/navigation/page-header";
import { toLocalDate } from "@/lib/format";
import { getWorkoutRepository } from "@/lib/repositories/get-workout-repository";
import type { WorkoutRepository } from "@/lib/repositories/workout-repository";
import { NEW_TEMPLATE_LABEL, newTemplateHref } from "./new-template";
import { TemplateExercises } from "./template-exercises";
import { templateName } from "./template-name";
import { templateExercises, templateSummary } from "./template-preview";

type Loaded =
  { status: "loading" } | { status: "error" } | { status: "ready"; templates: Workout[] };

/** Les modèles par nom, ceux sans nom en dernier. */
export function templateEntries(workouts: readonly Workout[]): Workout[] {
  return workouts
    .filter((workout) => workout.template)
    .sort((a, b) => (a.name ?? "￿").localeCompare(b.name ?? "￿", "fr"));
}

export function TemplatesScreen({
  repository = getWorkoutRepository(),
}: {
  repository?: WorkoutRepository;
}) {
  const router = useRouter();
  const [loaded, setLoaded] = useState<Loaded>({ status: "loading" });
  const [reload, setReload] = useState(0);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  /** Repère (`data-focus`) à focaliser au prochain rendu : le bouton pressé disparaît à chaque étape. */
  const nextFocus = useRef<string | null>(null);

  useEffect(() => {
    const target = nextFocus.current;
    nextFocus.current = null;
    if (target) document.querySelector<HTMLElement>(`[data-focus="${target}"]`)?.focus();
  }, [confirming]);

  useEffect(() => {
    let cancelled = false;
    repository.list().then(
      (workouts) => {
        if (!cancelled) setLoaded({ status: "ready", templates: templateEntries(workouts) });
      },
      () => {
        if (!cancelled) setLoaded({ status: "error" });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [repository, reload]);

  /** Une séance neuve, à la date du jour, initialisée depuis le modèle : on l'ouvre aussitôt. */
  async function start(template: Workout) {
    setFailed(false);
    const now = new Date();
    const workout = createWorkoutFromTemplate({
      template,
      id: crypto.randomUUID(),
      date: toLocalDate(now),
      now: now.toISOString(),
      uuid: () => crypto.randomUUID(),
    });
    try {
      await repository.save(workout);
      router.push("/");
    } catch {
      setFailed(true);
    }
  }

  async function remove(template: Workout) {
    setFailed(false);
    try {
      await repository.delete(template.id, new Date().toISOString());
      setConfirming(null);
      setMessage(`Routine « ${templateName(template)} » supprimée.`);
      setReload((n) => n + 1);
      // Le bouton qui avait le focus disparaît avec le modèle : le titre le reprend.
      heading.current?.focus();
    } catch {
      setFailed(true);
    }
  }

  const button =
    "border-border bg-card hover:bg-secondary inline-flex min-h-12 items-center justify-center rounded-xl border px-4 font-semibold";

  return (
    <>
      <PageHeader title={NAV_ITEMS.templates.label} headingRef={heading} />
      <main id="contenu" className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 pb-10">
        {/* Une action (créer une routine) plutôt qu'un lien : l'identifiant est tiré à l'appui, et la
            routine s'ouvre en brouillon, enregistrée à son premier changement (ADR 0045). */}
        <button
          type="button"
          onClick={() => router.push(newTemplateHref(crypto.randomUUID()))}
          className={`${button} gap-2`}
        >
          <Plus size={18} strokeWidth={2} aria-hidden="true" />
          {NEW_TEMPLATE_LABEL}
        </button>
        <p role="status" className="text-sm text-muted-foreground empty:sr-only">
          {message}
        </p>
        {failed && (
          <p role="alert" className="font-semibold text-destructive">
            L&apos;opération a échoué sur cet appareil.
          </p>
        )}
        {loaded.status !== "ready" && (
          <LoadState
            status={loaded.status}
            error="Les routines n'ont pas pu être lues sur cet appareil."
            // Le bouton reste monté pendant la relecture : le focus ne se perd pas (WCAG 2.4.3).
            onRetry={() => setReload((n) => n + 1)}
          />
        )}
        {loaded.status === "ready" &&
          (loaded.templates.length === 0 ? (
            <p className="text-muted-foreground">
              Aucune routine pour le moment. Crée-en une avec « {NEW_TEMPLATE_LABEL} », ou ouvre le
              menu d&apos;une séance et choisis « Enregistrer comme routine ».{" "}
              <Link href={NAV_ITEMS.session.href} className="font-semibold text-primary underline">
                Aller à la séance du jour
              </Link>
            </p>
          ) : (
            <ul className="flex flex-col gap-3">
              {loaded.templates.map((template) => (
                <li
                  key={template.id}
                  className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-3.5"
                >
                  <div className="flex flex-col">
                    <h2 className="font-heading text-xl font-bold break-words">
                      {templateName(template)}
                    </h2>
                    <p className="text-sm text-muted-foreground">{templateSummary(template)}</p>
                  </div>
                  <TemplateExercises
                    name={templateName(template)}
                    exercises={templateExercises(template)}
                  />
                  {confirming === template.id ? (
                    <div role="group" aria-label={`Supprimer ${templateName(template)}`}>
                      <p className="mb-2 text-sm font-semibold">
                        Supprimer cette routine ? Les séances déjà créées avec elle ne changent pas.
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          data-focus={`cancel:${template.id}`}
                          onClick={() => {
                            nextFocus.current = `delete:${template.id}`;
                            setConfirming(null);
                          }}
                          className={button}
                        >
                          Annuler
                        </button>
                        <button
                          type="button"
                          onClick={() => remove(template)}
                          className="inline-flex min-h-12 items-center justify-center rounded-xl border border-destructive px-4 font-semibold text-destructive hover:bg-secondary"
                        >
                          Confirmer la suppression
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => start(template)}
                        aria-label={`Démarrer une séance depuis ${templateName(template)}`}
                        className="inline-flex min-h-12 min-w-0 items-center justify-center rounded-xl bg-primary px-2 font-semibold text-primary-foreground"
                      >
                        <span aria-hidden="true">Démarrer</span>
                      </button>
                      <Link
                        href={`/?seance=${template.id}`}
                        aria-label={`Modifier ${templateName(template)}`}
                        className={`${button} min-w-0 px-2`}
                      >
                        <span aria-hidden="true">Modifier</span>
                      </Link>
                      <button
                        type="button"
                        data-focus={`delete:${template.id}`}
                        onClick={() => {
                          nextFocus.current = `cancel:${template.id}`;
                          setConfirming(template.id);
                        }}
                        aria-label={`Supprimer ${templateName(template)}`}
                        className="inline-flex min-h-12 min-w-0 items-center justify-center rounded-xl border border-border bg-card px-2 font-semibold text-destructive hover:bg-secondary"
                      >
                        <span aria-hidden="true">Supprimer</span>
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          ))}
      </main>
    </>
  );
}
