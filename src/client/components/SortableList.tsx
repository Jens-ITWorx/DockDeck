import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import { isSortableDropTarget } from "../sortable-order";
import {
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  useRef,
  useState,
} from "react";

export interface SortableControls {
  dragHandle: ReactNode;
  moveDownButton: ReactNode;
  moveUpButton: ReactNode;
  isDragging: boolean;
}

interface SortableListProps<T extends { id: string }> {
  items: readonly T[];
  label: string;
  className: string;
  emptyMessage?: string;
  orientation?: "vertical" | "horizontal" | "grid";
  getItemLabel: (item: T) => string;
  onReorder: (items: T[]) => void | boolean | Promise<void | boolean>;
  renderItem: (item: T, index: number, controls: SortableControls) => ReactNode;
}

interface DropTarget {
  id: string;
  after: boolean;
}

interface PointerDrag {
  id: string;
  pointerId: number;
  startX: number;
  startY: number;
  active: boolean;
}

const moveItem = <T extends { id: string }>(
  items: readonly T[],
  sourceId: string,
  targetId: string,
  after: boolean,
) => {
  const sourceIndex = items.findIndex((item) => item.id === sourceId);
  const targetIndex = items.findIndex((item) => item.id === targetId);
  if (sourceIndex < 0 || targetIndex < 0 || sourceIndex === targetIndex)
    return [...items];

  const next = [...items];
  const [moved] = next.splice(sourceIndex, 1);
  if (!moved) return [...items];
  const adjustedTarget = targetIndex - Number(sourceIndex < targetIndex);
  next.splice(adjustedTarget + Number(after), 0, moved);
  return next;
};

export function SortableList<T extends { id: string }>({
  items,
  label,
  className,
  emptyMessage,
  orientation = "vertical",
  getItemLabel,
  onReorder,
  renderItem,
}: SortableListProps<T>) {
  const [optimisticItems, setOptimisticItems] = useState<T[] | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null);
  const [saving, setSaving] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const pointerDrag = useRef<PointerDrag | null>(null);
  const savingRef = useRef(false);
  const orderedItems = optimisticItems ?? [...items];

  const commitOrder = async (nextItems: T[], movedId: string) => {
    if (savingRef.current) return;
    const nextPosition = nextItems.findIndex((item) => item.id === movedId) + 1;
    savingRef.current = true;
    setSaving(true);
    setOptimisticItems(nextItems);
    setAnnouncement(
      `${getItemLabel(nextItems[nextPosition - 1]!)} verplaatst naar positie ${nextPosition} van ${nextItems.length}.`,
    );
    try {
      const saved = await onReorder(nextItems);
      if (saved === false) {
        setOptimisticItems(null);
        setAnnouncement("De nieuwe volgorde kon niet worden opgeslagen.");
      }
    } catch {
      setOptimisticItems(null);
      setAnnouncement("De nieuwe volgorde kon niet worden opgeslagen.");
    } finally {
      setOptimisticItems(null);
      savingRef.current = false;
      setSaving(false);
    }
  };

  const moveBy = (itemId: string, offset: -1 | 1) => {
    const sourceIndex = orderedItems.findIndex((item) => item.id === itemId);
    const targetIndex = sourceIndex + offset;
    if (
      sourceIndex < 0 ||
      targetIndex < 0 ||
      targetIndex >= orderedItems.length
    )
      return;
    const next = [...orderedItems];
    [next[sourceIndex], next[targetIndex]] = [
      next[targetIndex]!,
      next[sourceIndex]!,
    ];
    void commitOrder(next, itemId);
  };

  const resetPointerDrag = () => {
    pointerDrag.current = null;
    setDraggingId(null);
    setDropTarget(null);
  };

  const handlePointerDown = (
    event: ReactPointerEvent<HTMLButtonElement>,
    id: string,
  ) => {
    if (savingRef.current || event.button !== 0 || event.isPrimary === false)
      return;
    event.preventDefault();
    event.stopPropagation();
    pointerDrag.current = {
      id,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      active: false,
    };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = pointerDrag.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    if (
      !drag.active &&
      Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 6
    )
      return;

    if (!drag.active) {
      drag.active = true;
      setDraggingId(drag.id);
    }

    const elementAtPointer = document
      .elementFromPoint?.(event.clientX, event.clientY)
      ?.closest<HTMLElement>("[data-sortable-id]");
    const eventTarget = (event.target as HTMLElement | null)?.closest?.(
      "[data-sortable-id]",
    );
    const target = elementAtPointer ?? eventTarget;
    const targetId = (target as HTMLElement | null)?.dataset.sortableId;
    if (
      !target ||
      !targetId ||
      !isSortableDropTarget(target, event.currentTarget) ||
      targetId === drag.id
    ) {
      setDropTarget(null);
      return;
    }

    const bounds = target.getBoundingClientRect();
    const isVertical =
      orientation === "vertical" ||
      (orientation === "grid" &&
        Math.abs(event.clientY - (bounds.top + bounds.height / 2)) >
          Math.abs(event.clientX - (bounds.left + bounds.width / 2)));
    const after = isVertical
      ? event.clientY > bounds.top + bounds.height / 2
      : event.clientX > bounds.left + bounds.width / 2;
    setDropTarget({ id: targetId, after });
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = pointerDrag.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const destination = dropTarget;
    resetPointerDrag();
    if (!drag.active || !destination) return;
    const next = moveItem(
      orderedItems,
      drag.id,
      destination.id,
      destination.after,
    );
    if (next.some((item, index) => item.id !== orderedItems[index]?.id))
      void commitOrder(next, drag.id);
  };

  if (items.length === 0) {
    return emptyMessage ? (
      <div className={`${className} sortable-list-empty`} role="status">
        {emptyMessage}
      </div>
    ) : null;
  }

  return (
    <>
      <div
        className={`sortable-list ${className}`}
        role="list"
        aria-label={label}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={resetPointerDrag}
      >
        {orderedItems.map((item, index) => {
          const itemLabel = getItemLabel(item);
          const isDragging = draggingId === item.id;
          const isDropTarget = dropTarget?.id === item.id;
          const handle = (
            <button
              className="sortable-handle"
              type="button"
              aria-label={`Sleep ${itemLabel}; gebruik de knoppen omhoog en omlaag voor toetsenbordbediening`}
              title="Sleep om te verplaatsen"
              disabled={saving}
              onClick={(event) => event.preventDefault()}
              onPointerDown={(event) => handlePointerDown(event, item.id)}
            >
              <GripVertical size={15} aria-hidden="true" />
            </button>
          );
          const moveUpButton = (
            <button
              className="sortable-move-button"
              type="button"
              aria-label={`${itemLabel} omhoog verplaatsen`}
              title="Omhoog verplaatsen"
              disabled={saving || index === 0}
              onClick={() => moveBy(item.id, -1)}
            >
              <ArrowUp size={14} aria-hidden="true" />
            </button>
          );
          const moveDownButton = (
            <button
              className="sortable-move-button"
              type="button"
              aria-label={`${itemLabel} omlaag verplaatsen`}
              title="Omlaag verplaatsen"
              disabled={saving || index === orderedItems.length - 1}
              onClick={() => moveBy(item.id, 1)}
            >
              <ArrowDown size={14} aria-hidden="true" />
            </button>
          );
          const targetPosition =
            isDropTarget && dropTarget
              ? dropTarget.after
                ? "after"
                : "before"
              : "";

          return (
            <div
              className={`sortable-list-item ${isDragging ? "is-dragging" : ""} ${targetPosition ? `drop-${targetPosition}` : ""}`}
              data-sortable-id={item.id}
              data-sortable-index={index}
              aria-busy={saving || undefined}
              role="listitem"
              key={item.id}
            >
              {renderItem(item, index, {
                dragHandle: handle,
                moveDownButton,
                moveUpButton,
                isDragging,
              })}
            </div>
          );
        })}
      </div>
      <span className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </span>
    </>
  );
}
