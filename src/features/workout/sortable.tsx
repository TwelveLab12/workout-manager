"use client";

import {
  closestCenter,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type DragStartEvent,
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
import { useState } from "react";

/**
 * Le glissement reste vertical et dans sa liste : l'élément se réordonne parmi ses voisins, il ne
 * sort ni sur les côtés ni au-dessus ou au-dessous de la liste.
 */
const keepInList: Modifier = ({ transform, draggingNodeRect, containerNodeRect }) => {
  if (!draggingNodeRect || !containerNodeRect) return { ...transform, x: 0 };
  const min = containerNodeRect.top - draggingNodeRect.top;
  const max = containerNodeRect.bottom - draggingNodeRect.bottom;
  return { ...transform, x: 0, y: Math.min(Math.max(transform.y, min), max) };
};

const reducedMotion = () =>
  typeof window !== "undefined" &&
  Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

const instructions: ScreenReaderInstructions = {
  draggable:
    "Pour déplacer, appuie sur Espace, puis sur les flèches haut et bas, et sur Espace pour déposer. Échap annule.",
};

/**
 * Seuils d'activation : sans eux, un effleurement ou un tremblement du pouce démarre un déplacement.
 * Souris : 8 px de mouvement. Doigt : appui maintenu 200 ms, avec 8 px de tolérance (au-delà, c'est
 * un défilement et le déplacement ne démarre pas).
 */
const MOUSE_DISTANCE = 8;
const TOUCH_DELAY = 200;
const TOUCH_TOLERANCE = 8;

interface SortableListProps {
  /** Identifiants dans l'ordre affiché. */
  ids: string[];
  /** Nom lu pour un élément à sa position actuelle (« Squat », « Série 2 »). */
  labelOf: (id: string) => string;
  /** Déplace l'élément à `toIndex` (0 = premier). */
  onMove: (id: string, toIndex: number) => void;
  /** Aperçu de l'élément porté (`DragOverlay`) : un résumé compact, lisible sous le doigt. */
  renderOverlay: (id: string) => React.ReactNode;
  children: React.ReactNode;
}

/**
 * Liste réordonnable au glissement (souris, doigt) et au clavier, annoncée en français. Seule la
 * poignée de chaque élément (`SortableItem`) démarre le glissement : le reste de l'écran défile et
 * se touche comme avant. L'alternative sans glissement (WCAG 2.5.7) est « Monter / Descendre » sur
 * chaque élément du mode « Réorganiser ».
 */
export function SortableList({ ids, labelOf, onMove, renderOverlay, children }: SortableListProps) {
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: MOUSE_DISTANCE } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: TOUCH_DELAY, tolerance: TOUCH_TOLERANCE },
    }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const [activeId, setActiveId] = useState<string | null>(null);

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

  function onDragStart({ active }: DragStartEvent) {
    setActiveId(String(active.id));
  }

  function onDragEnd({ active, over }: DragEndEvent) {
    setActiveId(null);
    if (!over || active.id === over.id) return;
    const toIndex = ids.indexOf(String(over.id));
    if (toIndex >= 0) onMove(String(active.id), toIndex);
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={[keepInList]}
      // Les barres fixes (chrono en haut, actions en bas) ne doivent pas faire défiler la page sans
      // que le doigt soit tout près du bord.
      autoScroll={{ threshold: { x: 0, y: 0.15 } }}
      accessibility={{ announcements, screenReaderInstructions: instructions }}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragCancel={() => setActiveId(null)}
    >
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        {children}
      </SortableContext>
      <DragOverlay dropAnimation={reducedMotion() ? null : undefined}>
        {activeId ? renderOverlay(activeId) : null}
      </DragOverlay>
    </DndContext>
  );
}

interface SortableItemProps {
  id: string;
  /** Nom accessible constant de la poignée : « Déplacer l'exercice Squat ». */
  handleLabel: string;
  as?: "li" | "div";
  className?: string;
  /** Reçoit la poignée : à placer où l'élément la veut. */
  children: (handle: React.ReactNode) => React.ReactNode;
}

export function SortableItem({
  id,
  handleLabel,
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
    // dnd-kit annonce « sortable » en anglais par défaut.
    attributes: { roleDescription: "élément réordonnable" },
    // Pas de glissement animé sous `prefers-reduced-motion: reduce` (RGAA 13.8).
    transition: reducedMotion() ? null : { duration: 200, easing: "ease" },
  });

  const handle = (
    <button
      type="button"
      ref={setActivatorNodeRef}
      aria-label={handleLabel}
      data-focus={`move:${id}`}
      {...attributes}
      {...listeners}
      // 44 px au moins ; `touch-none` sur la poignée seule : le reste de la page défile au doigt.
      className="text-foreground hover:bg-secondary grid size-11 shrink-0 cursor-grab touch-none place-items-center rounded-[10px] active:cursor-grabbing"
    >
      <GripIcon />
    </button>
  );

  return (
    <Tag
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      // L'élément porté est montré par l'aperçu ; sa place d'origine devient le repère de dépôt
      // (cadre en pointillé), qui suit les voisins qui s'écartent.
      className={cn(
        isDragging && "outline-primary rounded-2xl opacity-40 outline-2 outline-dashed",
        className,
      )}
    >
      {children(handle)}
    </Tag>
  );
}

export function GripIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      {[8, 12, 16].map((y) =>
        [9, 15].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.4" />),
      )}
    </svg>
  );
}
