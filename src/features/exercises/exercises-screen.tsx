"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { equipmentOptionsFor } from "@/domain/equipment";
import {
  APP_DEFAULTS,
  createLibraryExercise,
  overrideFrom,
  type ExerciseVariant,
  resolveDefaults,
  type ExerciseDefaults,
} from "@/domain/exercise-library";
import {
  listLibrary,
  loadEquipment,
  loadGlobalDefaults,
  removeLibraryExercise,
  saveEquipment,
  saveGlobalDefaults,
  saveLibraryExercise,
} from "@/lib/exercise-library/exercise-library-store";
import {
  getWorkoutDatabase,
  getWorkoutRepository,
} from "@/lib/repositories/get-workout-repository";
import type { WorkoutRepository } from "@/lib/repositories/workout-repository";
import { Chip } from "../workout/chip";
import {
  buildCatalog,
  mergeCatalog,
  normalize,
  type CatalogEntry,
} from "../workout/exercise-catalog";
import { DefaultsFields } from "./defaults-fields";
import { EquipmentSection } from "./equipment-section";
import { VariantsSection } from "./variants-section";

type Loaded =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; catalog: CatalogEntry[]; defaults: ExerciseDefaults; equipment: string[] };

/** `null` : création ; sinon l'exercice modifié. */
type Editing = { entry: CatalogEntry | null } | null;

const button =
  "border-border bg-card hover:bg-secondary inline-flex min-h-12 items-center justify-center rounded-xl border px-4 font-semibold";

/** Les réglages d'un exercice tels que l'éditeur les montre : les siens, sinon ceux de sa fiche, sur le global. */
function defaultsOf(entry: CatalogEntry | null, global: ExerciseDefaults): ExerciseDefaults {
  if (!entry) return global;
  if (entry.library) return resolveDefaults(global, entry.library.defaults);
  return resolveDefaults(global, {
    weightStep: entry.weightStep,
    restSec: entry.restSec,
    unilateral: entry.unilateral,
    doubled: entry.doubled,
  });
}

export function ExercisesScreen({
  repository = getWorkoutRepository(),
}: {
  repository?: WorkoutRepository;
}) {
  const [loaded, setLoaded] = useState<Loaded>({ status: "loading" });
  const [reload, setReload] = useState(0);
  const [editing, setEditing] = useState<Editing>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const [resetCount, setResetCount] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  /** Repère (`data-focus`) à focaliser au prochain rendu : le bouton pressé disparaît à chaque étape. */
  const nextFocus = useRef<string | null>(null);

  useEffect(() => {
    const target = nextFocus.current;
    nextFocus.current = null;
    if (target) document.querySelector<HTMLElement>(`[data-focus="${target}"]`)?.focus();
  }, [confirming, editing]);

  useEffect(() => {
    let cancelled = false;
    const database = getWorkoutDatabase();
    Promise.all([
      repository.list(),
      listLibrary(database),
      loadGlobalDefaults(database),
      loadEquipment(database),
    ]).then(
      ([workouts, library, defaults, equipment]) => {
        if (cancelled) return;
        const catalog = mergeCatalog(library, buildCatalog(workouts)).sort((a, b) =>
          a.name.localeCompare(b.name, "fr"),
        );
        setLoaded({ status: "ready", catalog, defaults, equipment });
      },
      () => {
        if (!cancelled) setLoaded({ status: "error" });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [repository, reload]);

  async function changeGlobal(next: ExerciseDefaults) {
    setFailed(false);
    setLoaded((current) => (current.status === "ready" ? { ...current, defaults: next } : current));
    try {
      await saveGlobalDefaults(getWorkoutDatabase(), next);
      setMessage("Réglages par défaut enregistrés.");
    } catch {
      setFailed(true);
    }
  }

  async function changeEquipment(next: string[]) {
    setFailed(false);
    setLoaded((current) =>
      current.status === "ready" ? { ...current, equipment: next } : current,
    );
    try {
      await saveEquipment(getWorkoutDatabase(), next);
      setMessage("Matériel enregistré.");
    } catch {
      setFailed(true);
    }
  }

  async function remove(entry: CatalogEntry) {
    setFailed(false);
    const database = getWorkoutDatabase();
    const now = new Date().toISOString();
    try {
      if (entry.library) await removeLibraryExercise(database, entry.library.id, now);
      else {
        // Un exercice déduit de l'historique n'a pas de ligne : une ligne supprimée masque son nom.
        const tombstone = createLibraryExercise({ id: crypto.randomUUID(), now, name: entry.name });
        await saveLibraryExercise(database, { ...tombstone, deletedAt: now });
      }
      setConfirming(null);
      setMessage(`Exercice « ${entry.name} » supprimé de la liste.`);
      setReload((n) => n + 1);
      heading.current?.focus();
    } catch {
      setFailed(true);
    }
  }

  return (
    <>
      <header className="mx-auto flex w-full max-w-md items-center justify-between gap-3 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-2">
        <h1
          ref={heading}
          tabIndex={-1}
          className="font-heading text-2xl font-bold tracking-wide uppercase outline-none"
        >
          Exercices
        </h1>
        <Link href="/" className={button}>
          Séance du jour
        </Link>
      </header>
      <main id="contenu" className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 px-4 pb-10">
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
            Les exercices n&apos;ont pas pu être lus sur cet appareil.
          </p>
        )}
        {loaded.status === "ready" && editing && (
          <ExerciseEditor
            key={editing.entry?.name ?? "nouveau"}
            entry={editing.entry}
            catalog={loaded.catalog}
            equipmentList={loaded.equipment}
            global={loaded.defaults}
            onCancel={() => {
              nextFocus.current = editing.entry ? `edit:${editing.entry.name}` : "add";
              setEditing(null);
            }}
            onSaved={(name) => {
              setEditing(null);
              setMessage(`Exercice « ${name} » enregistré.`);
              setReload((n) => n + 1);
              heading.current?.focus();
            }}
          />
        )}
        {loaded.status === "ready" && !editing && (
          <>
            <section aria-labelledby="defaults-title" className="flex flex-col gap-3">
              <h2 id="defaults-title" className="font-heading text-xl font-bold">
                Réglages par défaut
              </h2>
              <p className="text-muted-foreground text-sm">
                Appliqués à un exercice quand tu l&apos;ajoutes à une séance, sauf si
                l&apos;exercice a les siens.
              </p>
              <DefaultsFields key={resetCount} value={loaded.defaults} onChange={changeGlobal} />
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  changeGlobal(APP_DEFAULTS);
                  setResetCount((n) => n + 1);
                }}
                className="h-12 text-base"
              >
                Revenir aux valeurs de l&apos;application
              </Button>
            </section>
            <EquipmentSection equipment={loaded.equipment} onChange={changeEquipment} />
            <section aria-labelledby="library-title" className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-3">
                <h2 id="library-title" className="font-heading text-xl font-bold">
                  Mes exercices
                </h2>
                <button
                  type="button"
                  data-focus="add"
                  onClick={() => setEditing({ entry: null })}
                  className="bg-primary text-primary-foreground inline-flex min-h-12 items-center justify-center rounded-xl px-4 font-semibold"
                >
                  Ajouter un exercice
                </button>
              </div>
              {loaded.catalog.length === 0 ? (
                <p className="text-muted-foreground">
                  Aucun exercice pour le moment. Ajoutes-en un ici, ou ajoute-le directement à une
                  séance : il apparaîtra alors dans cette liste.
                </p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {loaded.catalog.map((entry) => (
                    <li
                      key={normalize(entry.name)}
                      className="border-border bg-card flex flex-col gap-3 rounded-2xl border p-3.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 flex-col">
                          <h3 className="font-heading text-lg font-bold break-words">
                            {entry.name}
                          </h3>
                          {entry.description && (
                            <p className="text-muted-foreground text-sm">{entry.description}</p>
                          )}
                        </div>
                        {entry.equipment && (
                          <span className="bg-accent text-accent-foreground shrink-0 rounded-md px-2 py-0.5 text-xs font-semibold tracking-wider uppercase">
                            {entry.equipment}
                          </span>
                        )}
                      </div>
                      {confirming === entry.name ? (
                        <div role="group" aria-label={`Supprimer ${entry.name}`}>
                          <p className="mb-2 text-sm font-semibold">
                            Supprimer cet exercice de la liste ? Les séances déjà enregistrées ne
                            changent pas.
                          </p>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              data-focus={`cancel:${entry.name}`}
                              onClick={() => {
                                nextFocus.current = `delete:${entry.name}`;
                                setConfirming(null);
                              }}
                              className={button}
                            >
                              Annuler
                            </button>
                            <button
                              type="button"
                              onClick={() => remove(entry)}
                              className="border-destructive text-destructive hover:bg-secondary inline-flex min-h-12 items-center justify-center rounded-xl border px-4 font-semibold"
                            >
                              Confirmer la suppression
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            data-focus={`edit:${entry.name}`}
                            onClick={() => setEditing({ entry })}
                            aria-label={`Modifier ${entry.name}`}
                            className={button}
                          >
                            <span aria-hidden="true">Modifier</span>
                          </button>
                          <button
                            type="button"
                            data-focus={`delete:${entry.name}`}
                            onClick={() => {
                              nextFocus.current = `cancel:${entry.name}`;
                              setConfirming(entry.name);
                            }}
                            aria-label={`Supprimer ${entry.name}`}
                            className="text-destructive border-border bg-card hover:bg-secondary inline-flex min-h-12 items-center justify-center rounded-xl border px-4 font-semibold"
                          >
                            <span aria-hidden="true">Supprimer</span>
                          </button>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </main>
    </>
  );
}

interface ExerciseEditorProps {
  entry: CatalogEntry | null;
  catalog: CatalogEntry[];
  equipmentList: string[];
  global: ExerciseDefaults;
  onCancel: () => void;
  onSaved: (name: string) => void;
}

/** Création ou modification d'un exercice : sa fiche et ses réglages propres (écarts avec le global). */
function ExerciseEditor({
  entry,
  catalog,
  equipmentList,
  global,
  onCancel,
  onSaved,
}: ExerciseEditorProps) {
  const [name, setName] = useState(entry?.name ?? "");
  const [equipment, setEquipment] = useState(entry?.equipment ?? "");
  const [description, setDescription] = useState(entry?.description ?? "");
  const [defaults, setDefaults] = useState(() => defaultsOf(entry, global));
  const [variants, setVariants] = useState<ExerciseVariant[]>(entry?.library?.variants ?? []);
  /** Change au retour aux réglages par défaut : les champs numériques repartent de la nouvelle valeur. */
  const [resetCount, setResetCount] = useState(0);
  const [error, setError] = useState("");
  const [failed, setFailed] = useState(false);
  const nameInput = useRef<HTMLInputElement>(null);

  useEffect(() => nameInput.current?.focus(), []);

  const equipmentOptions = ["", ...equipmentOptionsFor(equipmentList, entry?.equipment)];

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Donne un nom à l'exercice.");
      nameInput.current?.focus();
      return;
    }
    const taken = catalog.some(
      (other) => other !== entry && normalize(other.name) === normalize(trimmed),
    );
    if (taken) {
      setError("Un exercice porte déjà ce nom.");
      nameInput.current?.focus();
      return;
    }
    setError("");
    setFailed(false);
    const database = getWorkoutDatabase();
    const now = new Date().toISOString();
    const values = {
      name: trimmed,
      equipment: equipment || undefined,
      description: description.trim() || undefined,
      defaults: overrideFrom(defaults, global),
      variants,
    };
    try {
      // Renommer : l'ancien nom, s'il vient de l'historique, reviendrait dans la liste. Une ligne
      // supprimée à son nom le masque.
      if (entry && normalize(entry.name) !== normalize(trimmed)) {
        const old = createLibraryExercise({ id: crypto.randomUUID(), now, name: entry.name });
        await saveLibraryExercise(database, { ...old, deletedAt: now });
      }
      const base = entry?.library
        ? (await listLibrary(database)).find((row) => row.id === entry.library?.id)
        : undefined;
      const saved = createLibraryExercise({
        id: base?.id ?? crypto.randomUUID(),
        now,
        ...values,
      });
      await saveLibraryExercise(database, {
        ...saved,
        createdAt: base?.createdAt ?? now,
      });
      onSaved(trimmed);
    } catch {
      setFailed(true);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <h2 className="font-heading text-xl font-bold">
        {entry ? `Modifier ${entry.name}` : "Nouvel exercice"}
      </h2>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="exercise-name">
          Nom <span className="text-muted-foreground font-normal">(obligatoire)</span>
        </Label>
        <Input
          id="exercise-name"
          ref={nameInput}
          value={name}
          autoComplete="off"
          aria-invalid={error !== ""}
          aria-describedby="exercise-name-error"
          onChange={(event) => setName(event.target.value)}
          className="border-input h-12 text-base md:text-base"
        />
        <p
          id="exercise-name-error"
          role="alert"
          className="text-destructive text-sm font-semibold empty:hidden"
        >
          {error}
        </p>
      </div>
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-sm font-medium">
          Équipement <span className="text-muted-foreground font-normal">(facultatif)</span>
        </legend>
        <div className="flex flex-wrap gap-2">
          {equipmentOptions.map((option) => (
            <Chip
              key={option || "aucun"}
              name="equipment"
              value={option}
              checked={equipment === option}
              onChange={() => setEquipment(option)}
            >
              {option || "Aucun"}
            </Chip>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="exercise-description">
          Description <span className="text-muted-foreground font-normal">(facultatif)</span>
        </Label>
        <Input
          id="exercise-description"
          value={description}
          autoComplete="off"
          onChange={(event) => setDescription(event.target.value)}
          className="border-input h-12 text-base md:text-base"
        />
      </div>
      <section aria-labelledby="exercise-defaults-title" className="flex flex-col gap-3">
        <h3 id="exercise-defaults-title" className="font-heading text-lg font-bold">
          Réglages de cet exercice
        </h3>
        <p className="text-muted-foreground text-sm">
          Seules les différences avec les réglages par défaut sont gardées pour cet exercice.
        </p>
        <DefaultsFields key={resetCount} value={defaults} onChange={setDefaults} />
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setDefaults(global);
            setResetCount((n) => n + 1);
          }}
          className="h-12 text-base"
        >
          Reprendre les réglages par défaut
        </Button>
      </section>
      <VariantsSection variants={variants} cable={equipment === "Poulie"} onChange={setVariants} />
      {failed && (
        <p role="alert" className="text-destructive font-semibold">
          L&apos;enregistrement a échoué sur cet appareil.
        </p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="outline" onClick={onCancel} className="h-12 text-base">
          Annuler
        </Button>
        <Button
          type="submit"
          className="bg-primary text-primary-foreground h-12 text-base font-semibold"
        >
          Enregistrer
        </Button>
      </div>
    </form>
  );
}
