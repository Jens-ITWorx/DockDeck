import { Check, Maximize2, Rows3 } from "lucide-react";
import type { WidgetSize } from "../../shared/contracts";

export interface WidgetSectionOption {
  id: string;
  label: string;
  description: string;
  enabled: boolean;
}

interface WidgetConfiguratorProps {
  label: string;
  size: WidgetSize;
  sections: WidgetSectionOption[];
  onSizeChange: (size: WidgetSize) => void;
  onSectionChange: (id: string, enabled: boolean) => void;
}

const sizes: Array<{
  id: WidgetSize;
  label: string;
  description: string;
}> = [
  { id: "compact", label: "Compact", description: "Snelle blik" },
  { id: "standard", label: "Standaard", description: "Evenwichtig" },
  { id: "wide", label: "Breed", description: "Veel detail" },
];

export function WidgetConfigurator({
  label,
  size,
  sections,
  onSizeChange,
  onSectionChange,
}: WidgetConfiguratorProps) {
  return (
    <div className="widget-configurator">
      <div className="widget-config-heading">
        <span>
          <Maximize2 size={13} /> Paneelformaat
        </span>
        <small>
          {sections.filter((section) => section.enabled).length} content blocks
        </small>
      </div>
      <div
        className="widget-size-picker"
        role="group"
        aria-label={`Paneelgrootte voor ${label}`}
      >
        {sizes.map((option) => (
          <button
            type="button"
            key={option.id}
            className={size === option.id ? "active" : ""}
            aria-pressed={size === option.id}
            onClick={() => onSizeChange(option.id)}
          >
            <strong>{option.label}</strong>
            <small>{option.description}</small>
          </button>
        ))}
      </div>
      <fieldset className="widget-content-picker">
        <legend>
          <Rows3 size={13} /> Zichtbare inhoud
        </legend>
        {sections.map((section) => (
          <button
            type="button"
            key={section.id}
            className={section.enabled ? "active" : ""}
            aria-pressed={section.enabled}
            onClick={() => onSectionChange(section.id, !section.enabled)}
          >
            <span className="widget-content-check" aria-hidden="true">
              {section.enabled && <Check size={12} />}
            </span>
            <span>
              <strong>{section.label}</strong>
              <small>{section.description}</small>
            </span>
          </button>
        ))}
      </fieldset>
    </div>
  );
}
