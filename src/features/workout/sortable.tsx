"use client";

import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type Modifier,
  type ScreenReaderInstructions,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { cn } from "cn";

/** Le glissement reste vertical : la liste se réordonne, elle ne se déplace pas en travers. */
const verticalOnly: Modifier = ({ transform }) => ({ ...transform, x: 0 });

const reducedMotion = () =>
  typeof window !== "undefined" &&
  Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

const instructions: ScreenReaderInstructions = {
  draggable:
    "Pour déplacer, appuie sur Espace, puis sur les flèches haut et bas, et sur Espace pour déposer. Échap annule.",
};

interface SortableListProps {
  /** Identifiants dans l'ordre affiché. */
  ids: string[];
  /** Nom lu pour un élément à sa position actuelle (« Squat », « Série 2 »). */
  labelOf: (id: string) => string;
  /** Déplace l'élément à `toIndex` (0 = premier). */
  onMove: (id: string, toIndex: number) => void;
  children: React.ReactNode;
}

/**
 * Liste réordonnable au glissement (souris, doigt) et au clavier, annoncée en français. Seule la
 * poignée de chaque élément (`SortableItem`) démarre le glissement : le reste de l'écran défile et
 * se touche comme avant. L'alternative sans glissement (WCAG 2.5.7) est « Monter / Descendre » dans
 * le formulaire de l'élément.
 */
export function SortableList({ ids, labelOf, onMove, children }: SortableListProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const position = (id: string | number | undefined) => ids.indexOf(String(id)) + 1;
  const announcements: Announcements = {
    onDragStart: ({ active }) =>
      `${labelOf(String(active.id))}, position ${position(active.id)} sur ${ids.length}.`,
    onDragOver: ({ active, over }) =>
      over
        ? `${labelOf(String(active.id))}, position ${position(over.id)} sur ${ids.length}.`
        : undefined,
    onDragEnd: ({ active, over }) =>
      `Dépôt : position ${position(over?.id ?? active.id)} sur ${ids.length} pour ${labelOf(String(active.id))}.`,
    onDragCancel: ({ active }) =>
      `Déplacement annulé : ${labelOf(String(active.id))} reste en position ${position(active.id)}.`,
  };

  function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const toIndex = ids.indexOf(String(over.id));
    if (toIndex >= 0) onMove(String(active.id), toIndex);
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={[verticalOnly]}
      accessibility={{ announcements, screenReaderInstructions: instructions }}
      onDragEnd={onDragEnd}
    >
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        {children}
      </SortableContext>
    </DndContext>
  );
}

interface SortableItemProps {
  id: string;
  /** Nom accessible constant de la poignée : « Déplacer l'exercice Squat ». */
  handleLabel: string;
  /** Séance terminée : plus de poignée, l'élément n'est plus déplaçable. */
  disabled?: boolean;
  as?: "li" | "div";
  className?: string;
  /** Reçoit la poignée (`null` si désactivé) : à placer où l'élément la veut. */
  children: (handle: React.ReactNode) => React.ReactNode;
}

export function SortableItem({
  id,
  handleLabel,
  disabled,
  as: Tag = "div",
  className,
  children,
}: SortableItemProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id,
    disabled,
    // dnd-kit annonce « sortable » en anglais par défaut.
    attributes: { roleDescription: "élément réordonnable" },
    // Pas de glissement animé sous `prefers-reduced-motion: reduce` (RGAA 13.8).
    transition: reducedMotion() ? null : { duration: 200, easing: "ease" },
  });

  const handle = disabled ? null : (
    <button
      type="button"
      ref={setActivatorNodeRef}
      aria-label={handleLabel}
      data-focus={`move:${id}`}
      {...attributes}
      {...listeners}
      className="text-foreground hover:bg-secondary grid size-11 shrink-0 cursor-grab touch-none place-items-center rounded-[10px] active:cursor-grabbing"
    >
      <GripIcon />
    </button>
  );

  return (
    <Tag
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(isDragging && "bg-background relative z-10 rounded-2xl shadow-lg", className)}
    >
      {children(handle)}
    </Tag>
  );
}

function GripIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      {[8, 12, 16].map((y) =>
        [9, 15].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.4" />),
      )}
    </svg>
  );
}
