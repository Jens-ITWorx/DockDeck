import {
  ArrowLeft,
  ArrowRight,
  EyeOff,
  Maximize2,
  Minimize2,
} from "lucide-react";
import type { WidgetSize } from "../../shared/contracts";

interface WidgetEditToolbarProps {
  label: string;
  size: WidgetSize;
  first: boolean;
  last: boolean;
  disabled: boolean;
  onMove: (direction: -1 | 1) => void;
  onSizeChange: (size: WidgetSize) => void;
  onHide: () => void;
}

const sizes: WidgetSize[] = ["compact", "standard", "wide"];

export function WidgetEditToolbar({
  label,
  size,
  first,
  last,
  disabled,
  onMove,
  onSizeChange,
  onHide,
}: WidgetEditToolbarProps) {
  const nextSize =
    sizes[(sizes.indexOf(size) + 1) % sizes.length] ?? "standard";
  return (
    <div
      className="widget-edit-toolbar"
      role="toolbar"
      aria-label={`${label} bewerken`}
    >
      <button
        type="button"
        disabled={disabled || first}
        onClick={() => onMove(-1)}
        aria-label={`${label} eerder plaatsen`}
      >
        <ArrowLeft size={14} />
      </button>
      <button
        type="button"
        disabled={disabled || last}
        onClick={() => onMove(1)}
        aria-label={`${label} later plaatsen`}
      >
        <ArrowRight size={14} />
      </button>
      <button
        type="button"
        disabled={disabled}
        onClick={() => onSizeChange(nextSize)}
        aria-label={`${label} wijzigen van ${size} naar ${nextSize}`}
      >
        {size === "compact" ? <Maximize2 size={14} /> : <Minimize2 size={14} />}
        <span>{size}</span>
      </button>
      <button
        type="button"
        disabled={disabled}
        onClick={onHide}
        aria-label={`${label} verbergen`}
      >
        <EyeOff size={14} />
      </button>
    </div>
  );
}
