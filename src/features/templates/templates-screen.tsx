"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createWorkoutFromTemplate } from "@/domain/operations";
import { countItemsSets } from "@/domain/set-count";
import type { Workout } from "@/domain/workout";
import { toLocalDate } from "@/lib/format";
import { getWorkoutRepository } from "@/lib/repositories/get-workout-repository";
import type { WorkoutRepository } from "@/lib/repositories/workout-repository";

type Loaded =
  { status: "loading" } | { status: "error" } | { status: "ready"; templates: Workout[] };

/** Les modèles par nom, ceux sans nom en dernier. */
export function templateEntries(workouts: readonly Workout[]): Workout[] {
  return workouts
    .filter((workout) => workout.template)
    .sort((a, b) => (a.name ?? "￿").localeCompare(b.name ?? "￿", "fr"));
}

function summary(template: Workout): string {
  const exercises = template.items.filter((item) => item.type === "exercise").length;
  const sets = countItemsSets(template.items);
  const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? "s" : ""}`;
  return `${plural(exercises, "exercice")} · ${plural(sets, "série")}`;
}

const nameOf = (template: Workout) => template.name || "Modèle sans nom";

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
      setMessage(`Modèle « ${nameOf(template)} » supprimé.`);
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
      <header className="mx-auto flex w-full max-w-md items-center justify-between gap-3 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-2">
        <h1
          ref={heading}
          tabIndex={-1}
          className="font-heading text-2xl font-bold tracking-wide uppercase outline-none"
        >
          Modèles
        </h1>
        <Link href="/" className={button}>
          Séance du jour
        </Link>
      </header>
      <main id="contenu" className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 pb-10">
        <p role="status" className="text-muted-foreground text-sm empty:sr-only">
          {message}
        </p>
        {failed && (
          <p role="alert" className="text-destructive font-semibold">
            L&apos;opération a échoué sur cet appareil.
          </p>
        )}
        {loaded.status === "loading" && (
          <p role="status" className="text-muted-foreground">
            Chargement…
          </p>
        )}
        {loaded.status === "error" && (
          <p role="alert" className="text-destructive font-semibold">
            Les modèles n&apos;ont pas pu être lus sur cet appareil.
          </p>
        )}
        {loaded.status === "ready" &&
          (loaded.templates.length === 0 ? (
            <p className="text-muted-foreground">
              Aucun modèle pour le moment. Ouvre le menu d&apos;une séance et choisis « Enregistrer
              comme modèle » pour en créer un.
            </p>
          ) : (
            <ul className="flex flex-col gap-3">
              {loaded.templates.map((template) => (
                <li
                  key={template.id}
                  className="border-border bg-card flex flex-col gap-3 rounded-2xl border p-3.5"
                >
                  <div className="flex flex-col">
                    <h2 className="font-heading text-xl font-bold break-words">
                      {nameOf(template)}
                    </h2>
                    <p className="text-muted-foreground text-sm">{summary(template)}</p>
                  </div>
                  {confirming === template.id ? (
                    <div role="group" aria-label={`Supprimer ${nameOf(template)}`}>
                      <p className="mb-2 text-sm font-semibold">
                        Supprimer ce modèle ? Les séances déjà créées avec lui ne changent pas.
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
                          className="border-destructive text-destructive hover:bg-secondary inline-flex min-h-12 items-center justify-center rounded-xl border px-4 font-semibold"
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
                        aria-label={`Démarrer une séance depuis ${nameOf(template)}`}
                        className="bg-primary text-primary-foreground inline-flex min-h-12 min-w-0 items-center justify-center rounded-xl px-2 font-semibold"
                      >
                        <span aria-hidden="true">Démarrer</span>
                      </button>
                      <Link
                        href={`/?seance=${template.id}`}
                        aria-label={`Modifier ${nameOf(template)}`}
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
                        aria-label={`Supprimer ${nameOf(template)}`}
                        className="text-destructive border-border bg-card hover:bg-secondary inline-flex min-h-12 min-w-0 items-center justify-center rounded-xl border px-2 font-semibold"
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
