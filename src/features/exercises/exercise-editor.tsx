"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { equipmentOptionsFor } from "@/domain/equipment";
import {
  createLibraryExercise,
  overrideFrom,
  resolveDefaults,
  type ExerciseDefaults,
  type ExerciseVariant,
} from "@/domain/exercise-library";
import { normalize } from "@/domain/exercise-name";
import { listLibrary, saveLibraryExercise } from "@/lib/exercise-library/exercise-library-store";
import { getWorkoutDatabase } from "@/lib/repositories/get-workout-repository";
import { Chip } from "../workout/chip";
import type { CatalogEntry } from "../workout/exercise-catalog";
import { DefaultsFields } from "./defaults-fields";
import { TAB_LIST, TAB_PANEL, TAB_TRIGGER } from "./tab-styles";
import { VariantsSection } from "./variants-section";

type EditorTab = "fiche" | "reglages" | "variantes";

/** Les réglages d'un exercice tels que l'éditeur les montre : les siens, sinon ceux de sa fiche, sur le global. */
function defaultsOf(entry: CatalogEntry | null, global: ExerciseDefaults): ExerciseDefaults {
  if (!entry) return global;
  if (entry.library) return resolveDefaults(global, entry.library.defaults);
  return resolveDefaults(global, {
    restSec: entry.restSec,
    unilateral: entry.unilateral,
    doubled: entry.doubled,
  });
}

interface Draft {
  name: string;
  equipment: string;
  description: string;
  defaults: ExerciseDefaults;
  variants: ExerciseVariant[];
}

/**
 * Saisie en cours d'un éditeur quitté sans « Enregistrer » ni « Annuler » (bouton Retour du système,
 * menu) : elle revient à la réouverture au lieu d'être perdue (WCAG 3.3.7). Gardée en mémoire le
 * temps de la visite ; « Annuler », l'enregistrement et la suppression l'effacent.
 */
const drafts = new Map<string, Draft>();
/** Pour les tests : une saisie gardée ne doit pas passer d'un test à l'autre. */
export const clearExerciseDrafts = () => drafts.clear();
const draftKey = (entry: CatalogEntry | null) => (entry ? normalize(entry.name) : "\0nouveau");

interface ExerciseEditorProps {
  entry: CatalogEntry | null;
  catalog: CatalogEntry[];
  equipmentList: string[];
  global: ExerciseDefaults;
  onCancel: () => void;
  onSaved: (name: string) => void;
  /** Suppression de l'exercice de la liste (modification seulement) : la page ferme l'éditeur ensuite. */
  onDelete: (entry: CatalogEntry) => Promise<void>;
}

/**
 * Création ou modification d'un exercice, en trois onglets : Fiche (nom, équipement, description),
 * Réglages (écarts avec le global) et Variantes. Tous les panneaux restent montés : changer d'onglet
 * ne perd rien et la cible de `aria-controls` reste dans le DOM. Une erreur dans un onglet masqué
 * est écrite sur l'onglet (« À corriger ») et l'envoi ouvre l'onglet et focalise le champ.
 * « Annuler » et « Enregistrer » restent collés en bas de l'écran.
 */
export function ExerciseEditor({
  entry,
  catalog,
  equipmentList,
  global,
  onCancel,
  onSaved,
  onDelete,
}: ExerciseEditorProps) {
  const key = draftKey(entry);
  const [restored] = useState(() => drafts.get(key));
  const [name, setName] = useState(restored?.name ?? entry?.name ?? "");
  const [equipment, setEquipment] = useState(restored?.equipment ?? entry?.equipment ?? "");
  const [description, setDescription] = useState(restored?.description ?? entry?.description ?? "");
  const [defaults, setDefaults] = useState(() => restored?.defaults ?? defaultsOf(entry, global));
  const [variants, setVariants] = useState<ExerciseVariant[]>(
    restored?.variants ?? entry?.library?.variants ?? [],
  );
  /** Change au retour aux réglages par défaut : les champs numériques repartent de la nouvelle valeur. */
  const [resetCount, setResetCount] = useState(0);
  const [error, setError] = useState("");
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState<EditorTab>("fiche");
  /** Champs numériques invalides (id du champ → onglet) : l'enregistrement les attend. */
  const [invalid, setInvalid] = useState<Record<string, EditorTab>>({});
  const [confirming, setConfirming] = useState(false);
  const nameInput = useRef<HTMLInputElement>(null);
  const cancelDelete = useRef<HTMLButtonElement>(null);
  const deleteButton = useRef<HTMLButtonElement>(null);
  const wasConfirming = useRef(false);
  const pendingFocus = useRef<string | null>(null);
  const [focusTick, setFocusTick] = useState(0);

  useEffect(() => nameInput.current?.focus(), []);
  useEffect(() => {
    // Le bouton qui avait le focus disparaît : il passe à celui qui prend sa place.
    if (confirming) cancelDelete.current?.focus();
    else if (wasConfirming.current) deleteButton.current?.focus();
    wasConfirming.current = confirming;
  }, [confirming]);

  // La saisie est gardée à chaque changement ; `leave` l'efface quand l'éditeur se ferme pour de bon.
  useEffect(() => {
    drafts.set(key, { name, equipment, description, defaults, variants });
  }, [key, name, equipment, description, defaults, variants]);
  function leave() {
    drafts.delete(key);
  }

  // Ouvre l'onglet puis focalise le champ : il n'est focalisable qu'une fois son panneau visible.
  function reveal(next: EditorTab, id: string) {
    pendingFocus.current = id;
    setTab(next);
    setFocusTick((n) => n + 1);
  }
  useEffect(() => {
    const id = pendingFocus.current;
    pendingFocus.current = null;
    if (id) document.getElementById(id)?.focus();
  }, [focusTick]);

  const mark = useCallback(
    (from: EditorTab, id: string, bad: boolean) =>
      setInvalid((current) => {
        if (bad === id in current) return current;
        const { [id]: _removed, ...rest } = current;
        return bad ? { ...current, [id]: from } : rest;
      }),
    [],
  );
  const markDefaultsInvalid = useCallback(
    (id: string, bad: boolean) => mark("reglages", id, bad),
    [mark],
  );
  const markVariantsInvalid = useCallback(
    (id: string, bad: boolean) => mark("variantes", id, bad),
    [mark],
  );
  const invalidIn = (which: EditorTab) => Object.values(invalid).includes(which);

  const equipmentOptions = ["", ...equipmentOptionsFor(equipmentList, entry?.equipment)];

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Donne un nom à l'exercice.");
      reveal("fiche", "exercise-name");
      return;
    }
    const taken = catalog.some(
      (other) => other !== entry && normalize(other.name) === normalize(trimmed),
    );
    if (taken) {
      setError("Un exercice porte déjà ce nom.");
      reveal("fiche", "exercise-name");
      return;
    }
    const firstInvalid = Object.entries(invalid)[0];
    if (firstInvalid) {
      reveal(firstInvalid[1], firstInvalid[0]);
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
      leave();
      onSaved(trimmed);
    } catch {
      setFailed(true);
    }
  }

  const tabLabel = (label: string, bad: boolean) => (
    <>
      <span>{label}</span>
      {bad && <span className="text-xs font-semibold text-destructive">À corriger</span>}
    </>
  );

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <h2 className="font-heading text-xl font-bold">
        {entry ? `Modifier ${entry.name}` : "Nouvel exercice"}
      </h2>
      {restored && (
        <p className="text-sm text-muted-foreground">
          Ta saisie précédente est reprise : elle n&apos;a pas été enregistrée.
        </p>
      )}
      <Tabs value={tab} onValueChange={(next) => setTab(next as EditorTab)}>
        <TabsList className={TAB_LIST}>
          <TabsTrigger value="fiche" className={`${TAB_TRIGGER} flex-col gap-0 whitespace-normal`}>
            {tabLabel("Fiche", error !== "")}
          </TabsTrigger>
          <TabsTrigger
            value="reglages"
            className={`${TAB_TRIGGER} flex-col gap-0 whitespace-normal`}
          >
            {tabLabel("Réglages", invalidIn("reglages"))}
          </TabsTrigger>
          <TabsTrigger
            value="variantes"
            className={`${TAB_TRIGGER} flex-col gap-0 whitespace-normal`}
          >
            {tabLabel("Variantes", invalidIn("variantes"))}
          </TabsTrigger>
        </TabsList>

        <TabsContent
          value="fiche"
          keepMounted
          className={`${TAB_PANEL} flex flex-col gap-4 pt-2 text-base`}
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="exercise-name">
              Nom <span className="font-normal text-muted-foreground">(obligatoire)</span>
            </Label>
            <Input
              id="exercise-name"
              ref={nameInput}
              value={name}
              autoComplete="off"
              aria-invalid={error !== ""}
              aria-describedby="exercise-name-error"
              onChange={(event) => {
                setName(event.target.value);
                // L'erreur ne contredit pas la saisie corrigée.
                if (error) setError("");
              }}
              className="h-12 border-input text-base md:text-base"
            />
            <p
              id="exercise-name-error"
              role="alert"
              className="text-sm font-semibold text-destructive empty:hidden"
            >
              {error}
            </p>
          </div>
          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1.5 text-sm font-medium">
              Équipement <span className="font-normal text-muted-foreground">(facultatif)</span>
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
              Description <span className="font-normal text-muted-foreground">(facultatif)</span>
            </Label>
            <Input
              id="exercise-description"
              value={description}
              autoComplete="off"
              onChange={(event) => setDescription(event.target.value)}
              className="h-12 border-input text-base md:text-base"
            />
          </div>
          {entry && (
            <div className="flex flex-col gap-2 border-t border-border pt-4">
              {confirming ? (
                <div role="group" aria-label={`Supprimer ${entry.name}`}>
                  <p className="mb-2 text-sm font-semibold">
                    Supprimer cet exercice de la liste ? Les séances déjà enregistrées ne changent
                    pas.
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      ref={cancelDelete}
                      type="button"
                      variant="outline"
                      onClick={() => setConfirming(false)}
                      className="h-12 text-base"
                    >
                      Annuler la suppression
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        leave();
                        void onDelete(entry);
                      }}
                      className="h-12 border-destructive text-base font-semibold text-destructive"
                    >
                      Confirmer la suppression
                    </Button>
                  </div>
                </div>
              ) : (
                <Button
                  ref={deleteButton}
                  type="button"
                  variant="outline"
                  onClick={() => setConfirming(true)}
                  className="h-12 border-destructive text-base font-semibold text-destructive"
                >
                  Supprimer l&apos;exercice
                </Button>
              )}
            </div>
          )}
        </TabsContent>

        <TabsContent
          value="reglages"
          keepMounted
          className={`${TAB_PANEL} flex flex-col gap-3 pt-2 text-base`}
        >
          <h3 className="font-heading text-lg font-bold">Réglages de cet exercice</h3>
          <p className="text-sm text-muted-foreground">
            Seules les différences avec les réglages par défaut sont gardées pour cet exercice.
          </p>
          <DefaultsFields
            key={resetCount}
            value={defaults}
            onChange={setDefaults}
            onInvalidChange={markDefaultsInvalid}
          />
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
        </TabsContent>

        <TabsContent
          value="variantes"
          keepMounted
          className={`${TAB_PANEL} flex flex-col gap-3 pt-2 text-base`}
        >
          <VariantsSection
            variants={variants}
            cable={equipment === "Poulie"}
            onChange={setVariants}
            onInvalidChange={markVariantsInvalid}
          />
        </TabsContent>
      </Tabs>

      {/* Collée en bas : « Enregistrer » est atteignable d'où que l'on soit dans la fiche. Le
          `scroll-padding-bottom` global garde le champ focalisé au-dessus (WCAG 2.4.11). */}
      <div className="sticky bottom-0 z-10 -mx-4 flex flex-col gap-2 border-t border-border bg-background px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        {failed && (
          <p role="alert" className="font-semibold text-destructive">
            L&apos;enregistrement a échoué sur cet appareil.
          </p>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              leave();
              onCancel();
            }}
            className="h-12 text-base"
          >
            Annuler
          </Button>
          <Button
            type="submit"
            className="h-12 bg-primary text-base font-semibold text-primary-foreground"
          >
            Enregistrer
          </Button>
        </div>
      </div>
    </form>
  );
}
