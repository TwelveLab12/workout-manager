"use client";

import { ChevronRight } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { LoadState } from "@/components/load-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  APP_DEFAULTS,
  createLibraryExercise,
  type ExerciseDefaults,
} from "@/domain/exercise-library";
import { normalize } from "@/domain/exercise-name";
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
import { updateUrlSearch, useUrlSearch } from "@/lib/url-search";
import { NAV_ITEMS } from "@/features/navigation/nav-items";
import { PageHeader } from "@/features/navigation/page-header";
import { buildCatalog, mergeCatalog, type CatalogEntry } from "../workout/exercise-catalog";
import { DefaultsFields } from "./defaults-fields";
import { EquipmentSection } from "./equipment-section";
import { ExerciseEditor } from "./exercise-editor";
import { TAB_LIST, TAB_PANEL, TAB_TRIGGER } from "./tab-styles";

type Loaded =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; catalog: CatalogEntry[]; defaults: ExerciseDefaults; equipment: string[] };

const SECTIONS = ["exercices", "defauts", "materiel"] as const;
type Section = (typeof SECTIONS)[number];

/** Paramètres d'URL de la page : l'éditeur ouvert (`exercice=<nom>` ou `nouvel-exercice`) et l'onglet. */
const EDIT = "exercice";
const CREATE = "nouvel-exercice";

export function ExercisesScreen({
  repository = getWorkoutRepository(),
}: {
  repository?: WorkoutRepository;
}) {
  const [loaded, setLoaded] = useState<Loaded>({ status: "loading" });
  const [reload, setReload] = useState(0);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const [resetCount, setResetCount] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  /** Repère (`data-focus`) à focaliser au prochain rendu : le bouton pressé disparaît à chaque étape. */
  const nextFocus = useRef<string | null>(null);
  /** L'éditeur a été ouvert depuis cette page : le fermer revient en arrière dans l'historique. */
  const openedHere = useRef(false);
  /** Le bouton qui a ouvert l'éditeur : le focus y revient aussi quand Retour le ferme. */
  const lastOpened = useRef<string | null>(null);
  const [query, setQuery] = useState("");

  const search = useUrlSearch();
  const sectionParam = search.get("section");
  const section: Section = SECTIONS.find((value) => value === sectionParam) ?? "exercices";
  const editName = search.get(EDIT);
  const creating = search.has(CREATE);

  const ready = loaded.status === "ready" ? loaded : null;
  const editedEntry = useMemo(
    () =>
      ready && editName !== null
        ? (ready.catalog.find((entry) => normalize(entry.name) === normalize(editName)) ?? null)
        : null,
    [ready, editName],
  );
  const editing = creating || editedEntry !== null;

  // Un lien vers un exercice qui n'existe plus (supprimé, renommé) ouvre la liste, en le disant.
  const missing = ready && editName !== null && !editedEntry ? editName : null;
  const [announcedMissing, setAnnouncedMissing] = useState<string | null>(null);
  if (missing !== null && missing !== announcedMissing) {
    setAnnouncedMissing(missing);
    setMessage(`L'exercice « ${missing} » n'existe plus.`);
  }
  useEffect(() => {
    if (missing !== null) updateUrlSearch({ [EDIT]: null }, "replace");
  }, [missing]);

  useEffect(() => {
    const target = nextFocus.current ?? (editing ? null : lastOpened.current);
    nextFocus.current = null;
    if (!editing) lastOpened.current = null;
    if (target) document.querySelector<HTMLElement>(`[data-focus="${target}"]`)?.focus();
  }, [editing, section]);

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

  function open(patch: Record<string, string>, focus: string) {
    openedHere.current = true;
    lastOpened.current = focus;
    updateUrlSearch(patch, "push");
  }

  /** Ferme l'éditeur : retour en arrière si on l'a ouvert d'ici (le bouton Retour fait pareil). */
  function closeEditor() {
    if (openedHere.current) {
      openedHere.current = false;
      window.history.back();
    } else {
      updateUrlSearch({ [EDIT]: null, [CREATE]: null }, "replace");
    }
  }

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
      setMessage(`Exercice « ${entry.name} » supprimé de la liste.`);
      setReload((n) => n + 1);
      closeEditor();
      heading.current?.focus();
    } catch {
      setFailed(true);
    }
  }

  return (
    <>
      <PageHeader title={NAV_ITEMS.exercises.label} headingRef={heading} />
      <main id="contenu" className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 px-4 pb-10">
        {/* Région d'état toujours présente. Sur la liste le message se lit ; ailleurs il est répété
            près des réglages modifiés (voir plus bas), hors de la vue d'ici. */}
        <p
          role="status"
          className={
            section === "exercices" && !editing
              ? "text-sm text-muted-foreground empty:sr-only"
              : "sr-only"
          }
        >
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
            error="Les exercices n'ont pas pu être lus sur cet appareil."
            onRetry={() => setReload((n) => n + 1)}
          />
        )}
        {ready && editing && (
          <ExerciseEditor
            key={editedEntry?.name ?? "nouveau"}
            entry={editedEntry}
            catalog={ready.catalog}
            equipmentList={ready.equipment}
            global={ready.defaults}
            onCancel={() => {
              nextFocus.current = editedEntry ? `edit:${editedEntry.name}` : "add";
              closeEditor();
            }}
            onSaved={(name) => {
              setMessage(`Exercice « ${name} » enregistré.`);
              setReload((n) => n + 1);
              closeEditor();
              heading.current?.focus();
            }}
            onDelete={remove}
          />
        )}
        {ready && !editing && (
          <Tabs
            value={section}
            onValueChange={(next) =>
              updateUrlSearch({ section: next === "exercices" ? null : String(next) }, "replace")
            }
          >
            <TabsList className={TAB_LIST}>
              <TabsTrigger value="exercices" className={TAB_TRIGGER}>
                Exercices
              </TabsTrigger>
              <TabsTrigger value="defauts" className={TAB_TRIGGER}>
                Par défaut
              </TabsTrigger>
              <TabsTrigger value="materiel" className={TAB_TRIGGER}>
                Matériel
              </TabsTrigger>
            </TabsList>

            <TabsContent
              value="exercices"
              keepMounted
              className={`${TAB_PANEL} flex flex-col gap-3 pt-2 text-base`}
            >
              <ExerciseList
                catalog={ready.catalog}
                query={query}
                onQuery={setQuery}
                onEdit={(entry) => open({ [EDIT]: entry.name }, `edit:${entry.name}`)}
                onAdd={() => open({ [CREATE]: "1" }, "add")}
              />
            </TabsContent>

            <TabsContent
              value="defauts"
              keepMounted
              className={`${TAB_PANEL} flex flex-col gap-3 pt-2 text-base`}
            >
              <section aria-labelledby="defaults-title" className="flex flex-col gap-3">
                <h2 id="defaults-title" className="font-heading text-xl font-bold">
                  Réglages par défaut
                </h2>
                <p className="text-sm text-muted-foreground">
                  Appliqués à un exercice quand tu l&apos;ajoutes à une séance, sauf si
                  l&apos;exercice a les siens. Enregistrés dès que tu les changes.
                </p>
                <DefaultsFields key={resetCount} value={ready.defaults} onChange={changeGlobal} />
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
                <SavedEcho message={message} visible={section === "defauts"} />
              </section>
            </TabsContent>

            <TabsContent
              value="materiel"
              keepMounted
              className={`${TAB_PANEL} flex flex-col gap-3 pt-2 text-base`}
            >
              <EquipmentSection equipment={ready.equipment} onChange={changeEquipment} />
              <SavedEcho message={message} visible={section === "materiel"} />
            </TabsContent>
          </Tabs>
        )}
      </main>
    </>
  );
}

/** Le message d'enregistrement, répété sous les réglages (l'annonce, elle, vient de la région d'état). */
function SavedEcho({ message, visible }: { message: string; visible: boolean }) {
  if (!visible || !message) return null;
  return (
    <p aria-hidden="true" className="text-sm text-muted-foreground">
      {message}
    </p>
  );
}

/** Identifiant d'une ligne pour relier son nom, sa description et son équipement au bouton. */
const rowId = (entry: CatalogEntry) =>
  `exercise-${normalize(entry.name).replace(/[^a-z0-9]+/g, "-")}`;

function ExerciseList({
  catalog,
  query,
  onQuery: setQuery,
  onEdit,
  onAdd,
}: {
  catalog: CatalogEntry[];
  /** Le filtre vit dans la page : il survit à l'ouverture de l'éditeur (WCAG 3.3.7). */
  query: string;
  onQuery: (query: string) => void;
  onEdit: (entry: CatalogEntry) => void;
  onAdd: () => void;
}) {
  const term = normalize(query);
  const shown = term ? catalog.filter((entry) => normalize(entry.name).includes(term)) : catalog;

  return (
    <section aria-labelledby="library-title" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="library-title" className="font-heading text-xl font-bold">
          Mes exercices
        </h2>
        <button
          type="button"
          data-focus="add"
          onClick={onAdd}
          className="inline-flex min-h-12 items-center justify-center rounded-xl bg-primary px-4 font-semibold text-primary-foreground"
        >
          Ajouter un exercice
        </button>
      </div>
      {catalog.length === 0 ? (
        <p className="text-muted-foreground">
          Aucun exercice pour le moment. Ajoutes-en un ici, ou ajoute-le directement à une séance :
          il apparaîtra alors dans cette liste.
        </p>
      ) : (
        <>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="exercise-filter">Rechercher un exercice</Label>
            <Input
              id="exercise-filter"
              type="search"
              value={query}
              autoComplete="off"
              onChange={(event) => setQuery(event.target.value)}
              className="h-12 border-input text-base md:text-base"
            />
            <p role="status" className="text-sm text-muted-foreground empty:hidden">
              {term
                ? shown.length === 0
                  ? "Aucun exercice trouvé."
                  : `${shown.length} exercice${shown.length > 1 ? "s" : ""} trouvé${shown.length > 1 ? "s" : ""}.`
                : ""}
            </p>
          </div>
          <ul className="flex flex-col gap-2">
            {shown.map((entry) => (
              <li key={normalize(entry.name)}>
                <button
                  type="button"
                  data-focus={`edit:${entry.name}`}
                  aria-labelledby={`${rowId(entry)}-action ${rowId(entry)}-name`}
                  aria-describedby={`${rowId(entry)}-desc ${rowId(entry)}-equipment`}
                  onClick={() => onEdit(entry)}
                  className="flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl border border-border bg-card px-3.5 py-2 text-left hover:bg-secondary"
                >
                  <span className="flex min-w-0 flex-col">
                    <span id={`${rowId(entry)}-action`} hidden>
                      Modifier
                    </span>
                    <span
                      id={`${rowId(entry)}-name`}
                      className="font-heading text-lg leading-tight font-bold break-words"
                    >
                      {entry.name}
                    </span>
                    {entry.description && (
                      <span id={`${rowId(entry)}-desc`} className="text-sm text-muted-foreground">
                        {entry.description}
                      </span>
                    )}
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    {entry.equipment && (
                      <span
                        id={`${rowId(entry)}-equipment`}
                        className="rounded-md bg-accent px-2 py-0.5 text-xs font-semibold tracking-wider text-accent-foreground uppercase"
                      >
                        {entry.equipment}
                      </span>
                    )}
                    <ChevronRight size={20} aria-hidden="true" />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
