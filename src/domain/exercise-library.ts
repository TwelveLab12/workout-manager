import { z } from "zod";
import { parseEquipment } from "./equipment";
import { DEFAULT_SET } from "./operations";
import { DEFAULT_WEIGHT_STEP } from "./weight-step";
import type { ExerciseRef, IsoDateTime, Syncable, WeightUnit, WorkoutSet } from "./workout";

// Bibliothèque d'exercices de l'utilisateur et réglages par défaut (ADR 0032). Types purs, comme
// le modèle de séance : les entités sont `Syncable` pour que la synchro puisse les reprendre.

/** Réglages appliqués à un exercice ajouté à une séance. */
export interface ExerciseDefaults {
  unit: WeightUnit;
  /** Pas des boutons − / + du poids ; absent = pas par défaut de l'unité (`weightStepOf`). */
  weightStep?: number;
  /** Pause (s) entre deux séries ; absent ou 0 = pas de chrono automatique. */
  restSec?: number;
  /** Répétitions et poids de la première série. */
  reps: number;
  weight: number;
  unilateral: boolean;
  /** L'exercice se charge avec 2 éléments (ADR 0015) : la première série démarre en ×2. */
  doubled: boolean;
}

/** Ce qu'un exercice change par rapport aux réglages globaux : une clé absente = « comme le global ». */
export type DefaultsOverride = Partial<ExerciseDefaults>;

/** Les valeurs de l'application, quand rien n'est réglé (celles d'avant la page des exercices). */
export const APP_DEFAULTS: ExerciseDefaults = {
  unit: DEFAULT_SET.unit,
  reps: DEFAULT_SET.reps,
  weight: DEFAULT_SET.weight,
  unilateral: false,
  doubled: false,
};

/**
 * Une variante d'un exercice (ADR 0034) : un libellé et des réglages de série propres, ajoutés à la
 * séance comme une série de l'exercice. Une clé absente = « comme l'exercice ».
 */
export interface ExerciseVariant {
  id: string;
  name: string;
  /** Cran de la poulie (exercices à la poulie). */
  cablePosition?: number;
  reps?: number;
  weight?: number;
  /** Pause (s) après la série ; jamais 0, qui voudrait dire « enchaîné » (ADR 0024). */
  restSec?: number;
}

/** Un exercice de la bibliothèque. Un exercice supprimé garde sa ligne (`deletedAt`) : elle masque le nom. */
export interface LibraryExercise extends Syncable {
  name: string;
  equipment?: string;
  description?: string;
  defaults: DefaultsOverride;
  /** Variantes pour l'ajout rapide ; absent = aucune. */
  variants?: ExerciseVariant[];
}

/**
 * Réglage de l'exercice, sinon réglage global, sinon valeur de l'application. Le pas du poids suit
 * son unité : un exercice qui change d'unité ne reprend pas le pas du global (2,5 kg ≠ 2,5 lb).
 */
export function resolveDefaults(
  global: ExerciseDefaults,
  override: DefaultsOverride = {},
): ExerciseDefaults {
  const resolved: ExerciseDefaults = { ...global };
  if (override.unit !== undefined && override.unit !== global.unit) delete resolved.weightStep;
  for (const key of Object.keys(override) as (keyof ExerciseDefaults)[]) {
    if (override[key] !== undefined) Object.assign(resolved, { [key]: override[key] });
  }
  return resolved;
}

/**
 * Applique les réglages à un exercice qu'on ajoute à une séance : sa fiche (pas, pause, unilatéral)
 * et les valeurs de sa première série. Ce que la fiche porte déjà (exercice repris d'une ancienne
 * séance) l'emporte sur les réglages ; `doubled` vient de l'historique quand il le connaît.
 */
export function seedExercise(
  exercise: ExerciseRef,
  defaults: ExerciseDefaults,
  doubled?: boolean,
): { exercise: ExerciseRef; doubled: boolean; firstSet: Partial<WorkoutSet> } {
  const seeded: ExerciseRef = { ...exercise };
  seeded.weightStep ??= defaults.weightStep;
  if (seeded.restSec === undefined && defaults.restSec) seeded.restSec = defaults.restSec;
  if (seeded.unilateral === undefined && defaults.unilateral) seeded.unilateral = true;
  for (const key of ["weightStep", "restSec"] as const) {
    if (seeded[key] === undefined) delete seeded[key];
  }
  const isDoubled = doubled ?? defaults.doubled;
  return {
    exercise: seeded,
    doubled: isDoubled,
    firstSet: {
      reps: defaults.reps,
      weight: defaults.weight,
      unit: defaults.unit,
      multiplier: isDoubled ? 2 : 1,
    },
  };
}

const effectiveStep = (defaults: ExerciseDefaults) =>
  defaults.weightStep ?? DEFAULT_WEIGHT_STEP[defaults.unit];

/** Le pas par défaut de l'unité n'est jamais écrit : il suit le réglage futur de l'application. */
export function normalizeWeightStep(unit: WeightUnit, step: number): number | undefined {
  return step === DEFAULT_WEIGHT_STEP[unit] ? undefined : step;
}

/**
 * Ce que `edited` change par rapport au global : seules les différences deviennent propres à
 * l'exercice, le reste suit le global (qui peut changer ensuite). La pause « aucune » face à un
 * global qui en a une s'écrit `0`.
 */
export function overrideFrom(edited: ExerciseDefaults, global: ExerciseDefaults): DefaultsOverride {
  const override: DefaultsOverride = {};
  if (edited.unit !== global.unit) {
    override.unit = edited.unit;
    if (edited.weightStep !== undefined) override.weightStep = edited.weightStep;
  } else if (effectiveStep(edited) !== effectiveStep(global)) {
    override.weightStep = edited.weightStep ?? DEFAULT_WEIGHT_STEP[edited.unit];
  }
  if ((edited.restSec ?? 0) !== (global.restSec ?? 0)) override.restSec = edited.restSec ?? 0;
  if (edited.reps !== global.reps) override.reps = edited.reps;
  if (edited.weight !== global.weight) override.weight = edited.weight;
  if (edited.unilateral !== global.unilateral) override.unilateral = edited.unilateral;
  if (edited.doubled !== global.doubled) override.doubled = edited.doubled;
  return override;
}

// --- Lecture défensive ------------------------------------------------------------------------

const positive = z.number().positive();

const overrideSchema = z.object({
  unit: z.enum(["kg", "lb"]).optional().catch(undefined),
  weightStep: positive.optional().catch(undefined),
  restSec: z.number().int().min(0).optional().catch(undefined),
  reps: z.number().int().positive().optional().catch(undefined),
  weight: z.number().min(0).optional().catch(undefined),
  unilateral: z.boolean().optional().catch(undefined),
  doubled: z.boolean().optional().catch(undefined),
});

/** Retire les clés absentes : `exactOptionalPropertyTypes` et les comparaisons y gagnent. */
function compact(value: DefaultsOverride): DefaultsOverride {
  return Object.fromEntries(
    Object.entries(value).filter(([, entry]) => entry !== undefined),
  ) as DefaultsOverride;
}

/** Réglages enregistrés : une valeur absente ou inconnue retombe sur celle de l'application. */
export function parseGlobalDefaults(value: unknown): ExerciseDefaults {
  const parsed = overrideSchema.safeParse(value ?? {});
  return parsed.success ? resolveDefaults(APP_DEFAULTS, compact(parsed.data)) : APP_DEFAULTS;
}

const variantSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1),
  cablePosition: z.number().int().min(1).optional().catch(undefined),
  reps: z.number().int().positive().optional().catch(undefined),
  weight: z.number().min(0).optional().catch(undefined),
  restSec: z.number().int().positive().optional().catch(undefined),
});

/** Variantes lues du stockage : une variante illisible est écartée, pas l'exercice entier. */
function parseVariants(value: unknown): ExerciseVariant[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((raw) => {
    const parsed = variantSchema.safeParse(raw);
    if (!parsed.success) return [];
    return [compactVariant(parsed.data)];
  });
}

function compactVariant(variant: ExerciseVariant): ExerciseVariant {
  return Object.fromEntries(
    Object.entries(variant).filter(([, entry]) => entry !== undefined),
  ) as unknown as ExerciseVariant;
}

const isoSchema = z.string().refine((text) => !Number.isNaN(Date.parse(text)));

const libraryExerciseSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  equipment: z.string().optional().catch(undefined),
  description: z.string().optional().catch(undefined),
  defaults: overrideSchema.catch({}),
  variants: z.unknown().optional(),
  createdAt: isoSchema,
  updatedAt: isoSchema,
  deletedAt: isoSchema.nullable().catch(null),
});

/** Un exercice lu du stockage, ou `null` s'il est illisible (jamais d'exception). */
export function parseLibraryExercise(value: unknown): LibraryExercise | null {
  const parsed = libraryExerciseSchema.safeParse(value);
  if (!parsed.success) return null;
  const { equipment, description, defaults, variants: rawVariants, ...rest } = parsed.data;
  const variants = parseVariants(rawVariants);
  return {
    ...rest,
    ...(variants.length > 0 ? { variants } : {}),
    ...(equipment ? { equipment } : {}),
    ...(description ? { description } : {}),
    defaults: compact(defaults),
  };
}

export function createLibraryExercise(input: {
  id: string;
  now: IsoDateTime;
  name: string;
  equipment?: string;
  description?: string;
  defaults?: DefaultsOverride;
  variants?: ExerciseVariant[];
}): LibraryExercise {
  const { id, now, name, equipment, description, defaults = {}, variants = [] } = input;
  return {
    id,
    name,
    ...(equipment ? { equipment } : {}),
    ...(description ? { description } : {}),
    defaults: compact(defaults),
    ...(variants.length > 0 ? { variants: variants.map(compactVariant) } : {}),
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
}

/** Les valeurs de la série qu'ajoute une variante : ses réglages, sinon ceux de l'exercice. */
export function variantSetValues(
  variant: ExerciseVariant,
  defaults: ExerciseDefaults,
): Partial<WorkoutSet> {
  return {
    reps: variant.reps ?? defaults.reps,
    weight: variant.weight ?? defaults.weight,
    unit: defaults.unit,
    multiplier: defaults.doubled ? 2 : 1,
    label: variant.name,
    ...(variant.cablePosition ? { cablePositions: [variant.cablePosition] } : {}),
    ...(variant.restSec ? { restSec: variant.restSec } : {}),
  };
}

// --- Synchronisation (ADR 0035) ---------------------------------------------------------------

/** Identifiant du document unique de réglages d'un compte : une seule ligne, donc un id fixe. */
export const SETTINGS_ID = "00000000-0000-4000-8000-000000000001";

/**
 * Les réglages de l'utilisateur qui voyagent avec sa bibliothèque : réglages par défaut et matériel,
 * en un seul document (la plus récente écriture l'emporte, document entier).
 */
export interface LibrarySettings extends Syncable {
  defaults: ExerciseDefaults;
  equipment: string[];
}

/** Ce que la synchro échange : un exercice, ou le document de réglages. */
export type LibraryEntry =
  { kind: "exercise"; doc: LibraryExercise } | { kind: "settings"; doc: LibrarySettings };

export type LibraryKind = LibraryEntry["kind"];

export const LIBRARY_KINDS: readonly LibraryKind[] = ["exercise", "settings"];

const settingsSchema = z.object({
  id: z.literal(SETTINGS_ID),
  defaults: z.unknown().optional(),
  equipment: z.unknown().optional(),
  createdAt: isoSchema,
  updatedAt: isoSchema,
});

/** Un document reçu ou lu, ou `null` s'il est illisible (jamais d'exception). */
export function parseLibraryEntry(kind: string, value: unknown): LibraryEntry | null {
  if (kind === "exercise") {
    const doc = parseLibraryExercise(value);
    return doc ? { kind, doc } : null;
  }
  if (kind === "settings") {
    const parsed = settingsSchema.safeParse(value);
    if (!parsed.success) return null;
    const { defaults, equipment, ...rest } = parsed.data;
    return {
      kind,
      doc: {
        ...rest,
        deletedAt: null,
        defaults: parseGlobalDefaults(defaults),
        equipment: parseEquipment(equipment),
      },
    };
  }
  return null;
}
