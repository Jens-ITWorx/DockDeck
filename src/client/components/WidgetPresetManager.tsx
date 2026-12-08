import { Download, Layers3, Play, Plus, Trash2, Upload } from "lucide-react";
import { type ChangeEvent, type FormEvent, useRef } from "react";
import type { LayoutPreset, LayoutPresetImport } from "../../shared/contracts";
import { api } from "../api";

type Performer = (
  action: () => Promise<unknown>,
  message: string,
) => Promise<boolean>;

interface WidgetPresetManagerProps {
  presets: LayoutPreset[];
  perform: Performer;
}

export function WidgetPresetManager({
  presets,
  perform,
}: WidgetPresetManagerProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const create = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const name = String(new FormData(form).get("name"));
    void perform(
      () => api.createLayoutPreset(name),
      "Indelingspreset opgeslagen",
    ).then((saved) => saved && form.reset());
  };
  const importPreset = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const payload = JSON.parse(await file.text()) as LayoutPresetImport;
      await perform(
        () => api.importLayoutPreset(payload),
        "Indelingspreset geïmporteerd",
      );
    } catch {
      await perform(
        () =>
          Promise.reject(
            new Error("Dit indelingsbestand bevat geen geldige JSON."),
          ),
        "",
      );
    } finally {
      event.target.value = "";
    }
  };
  return (
    <section
      className="widget-presets"
      aria-labelledby="widget-presets-heading"
    >
      <header>
        <span className="studio-mark">
          <Layers3 size={18} />
        </span>
        <span>
          <strong id="widget-presets-heading">Indelingspresets</strong>
          <small>
            Wissel in één handeling tussen volledige paneelindelingen.
          </small>
        </span>
      </header>
      <form onSubmit={create} className="preset-create-row">
        <input
          name="name"
          required
          maxLength={48}
          placeholder="Ochtend, Media, Onderhoud…"
          aria-label="Naam van nieuwe indelingspreset"
        />
        <button type="submit" className="primary-button">
          <Plus size={15} /> Huidige indeling opslaan
        </button>
        <button type="button" onClick={() => fileRef.current?.click()}>
          <Upload size={15} /> Importeren
        </button>
        <input
          name="layoutPresetFile"
          className="sr-only"
          ref={fileRef}
          type="file"
          accept="application/json"
          onChange={(event) => void importPreset(event)}
        />
      </form>
      <div className="preset-list">
        {presets.length === 0 && (
          <p>
            Nog geen presets. Sla de huidige indeling op om je eerste te maken.
          </p>
        )}
        {presets.map((preset) => (
          <article key={preset.id}>
            <span>
              <strong>{preset.name}</strong>
              <small>
                {preset.configuration.apps.length} app-panelen · bijgewerkt{" "}
                {new Date(preset.updatedAt).toLocaleDateString()}
              </small>
            </span>
            <button
              type="button"
              onClick={() =>
                void perform(async () => {
                  await api.applyLayoutPreset(preset.id);
                  await api.sync();
                }, `Indeling ${preset.name} toegepast`)
              }
            >
              <Play size={14} /> Toepassen
            </button>
            <a
              href={`/api/layout-presets/${encodeURIComponent(preset.id)}/export`}
              aria-label={`${preset.name} exporteren`}
            >
              <Download size={14} /> Exporteren
            </a>
            <button
              type="button"
              className="danger-icon"
              onClick={() =>
                void perform(
                  () => api.deleteLayoutPreset(preset.id),
                  `${preset.name} verwijderd`,
                )
              }
              aria-label={`${preset.name} verwijderen`}
            >
              <Trash2 size={14} />
            </button>
          </article>
        ))}
      </div>
    </section>
  );
}
