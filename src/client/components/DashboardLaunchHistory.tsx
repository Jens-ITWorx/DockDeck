import { Clock3, Eye, EyeOff, History, Trash2 } from "lucide-react";
import { useState } from "react";
import type { LaunchHistoryEntry, LaunchKey } from "../launch-history";
import { ServiceIcon } from "./ServiceIcon";

export interface LaunchHistoryItem extends LaunchHistoryEntry {
  name: string;
  href: string;
  icon: string | null;
  hint?: string;
}

interface Props {
  recent: LaunchHistoryItem[];
  mostUsed: LaunchHistoryItem[];
  hasHistory: boolean;
  onLaunch: (key: LaunchKey) => void;
  onClear: () => void;
}

function formatLastOpened(timestamp: number) {
  const minutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60_000));
  if (minutes < 1) return "Zojuist geopend";
  if (minutes < 60) return `${minutes} min geleden`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} uur geleden`;

  const days = Math.floor(hours / 24);
  return `${days} ${days === 1 ? "dag" : "dagen"} geleden`;
}

export function DashboardLaunchHistory({
  recent,
  mostUsed,
  hasHistory,
  onLaunch,
  onClear,
}: Props) {
  const [expanded, setExpanded] = useState(true);
  const [mode, setMode] = useState<"recent" | "most-used">("recent");
  const items = mode === "recent" ? recent : mostUsed;

  // Without history the controls do nothing, so show one quiet hint line.
  if (!hasHistory)
    return (
      <section
        className="dashboard-launch-history is-empty"
        aria-labelledby="launch-history-title"
        data-testid="launch-history"
      >
        <h2 id="launch-history-title">
          <History size={17} aria-hidden="true" /> Snel opnieuw openen
        </h2>
        <p className="launch-history-empty">
          Je geopende apps en favorieten verschijnen hier.
        </p>
      </section>
    );

  return (
    <section
      className="dashboard-launch-history"
      aria-labelledby="launch-history-title"
      data-testid="launch-history"
    >
      <header className="launch-history-header">
        <div className="launch-history-heading">
          <h2 id="launch-history-title">
            <History size={19} aria-hidden="true" /> Snel opnieuw openen
          </h2>
          <small>
            <Clock3 size={13} aria-hidden="true" /> Alleen in deze browser
          </small>
        </div>
        <div className="launch-history-actions">
          <div
            className="launch-history-tabs"
            role="group"
            aria-label="Snelstartvolgorde"
          >
            <button
              type="button"
              aria-pressed={mode === "recent"}
              onClick={() => setMode("recent")}
            >
              Recent
            </button>
            <button
              type="button"
              aria-pressed={mode === "most-used"}
              onClick={() => setMode("most-used")}
            >
              Veel gebruikt
            </button>
          </div>
          <button
            className="launch-history-action"
            type="button"
            onClick={onClear}
            disabled={!hasHistory}
            aria-label="Recente geschiedenis wissen"
            title="Geschiedenis wissen"
          >
            <Trash2 size={15} aria-hidden="true" />
            <span>Wissen</span>
          </button>
          <button
            className="launch-history-action launch-history-toggle"
            type="button"
            onClick={() => setExpanded((value) => !value)}
            aria-expanded={expanded}
          >
            {expanded ? (
              <EyeOff size={15} aria-hidden="true" />
            ) : (
              <Eye size={15} aria-hidden="true" />
            )}
            <span>{expanded ? "Verbergen" : "Tonen"}</span>
          </button>
        </div>
      </header>
      {expanded && (
        <div id="launch-history-items">
          {items.length > 0 ? (
            <div className="launch-history-grid">
              {items.map((item, index) => (
                <a
                  key={item.key}
                  className="launch-history-card"
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-launch-key={item.key}
                  onClick={() => onLaunch(item.key)}
                  aria-label={`${item.name}, ${item.count} keer geopend`}
                >
                  <ServiceIcon
                    name={item.name}
                    icon={item.icon}
                    hint={item.hint}
                    index={index}
                    className="launch-history-icon"
                  />
                  <span className="launch-history-copy">
                    <strong>{item.name}</strong>
                    <small>
                      {mode === "most-used"
                        ? `${item.count} keer geopend`
                        : formatLastOpened(item.lastOpenedAt)}
                    </small>
                  </span>
                </a>
              ))}
            </div>
          ) : (
            <p className="launch-history-empty">
              Je geopende apps en favorieten verschijnen hier.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
