import { ArrowDownToLine, DatabaseBackup, Upload } from "lucide-react";
import { type DragEvent, useRef, useState } from "react";
import { maxBackupBytes } from "../../../shared/limits";
import { api } from "../../api";
import type { Performer } from "./SettingsShared";
import { SectionHeader } from "./SettingsShared";

export function BackupSettings({ perform }: { perform: Performer }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [lastImportedFile, setLastImportedFile] = useState<string | null>(null);
  const importFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > maxBackupBytes) {
      await perform(
        () =>
          Promise.reject(
            new Error("De back-up mag maximaal 10 MB groot zijn."),
          ),
        "",
      );
      return;
    }
    let payload: unknown;
    try {
      payload = JSON.parse(await file.text()) as unknown;
    } catch {
      await perform(
        () => Promise.reject(new Error("Dit bestand bevat geen geldige JSON.")),
        "",
      );
      return;
    }
    if (
      !window.confirm(
        "Deze back-up vervangt je huidige categorieën, favorieten en instellingen. Doorgaan?",
      )
    )
      return;
    const restored = await perform(
      () => api.importBackup(payload),
      "Back-up hersteld",
    );
    if (restored) setLastImportedFile(file.name);
  };
  const dropFile = (event: DragEvent<HTMLButtonElement>) => {
    event.preventDefault();
    setDragging(false);
    void importFile(event.dataTransfer.files[0]);
  };
  return (
    <>
      <SectionHeader
        eyebrow="DRAAGBARE CONFIGURATIE"
        title="Back-up en herstel"
        copy="Exporteer een versieerbare JSON-back-up van je indeling en opgeslagen profielen. Secrets en inloggegevens van integraties worden nooit opgenomen."
      />
      <div className="backup-grid">
        <article>
          <span className="backup-icon">
            <ArrowDownToLine size={23} />
          </span>
          <h3>Configuratie exporteren</h3>
          <p>
            Download categorieën, aangepaste app-instellingen, favorieten,
            vormgevingsvoorkeuren en opgeslagen profielen.
          </p>
          <a className="secondary-button" href="/api/export" download>
            <ArrowDownToLine size={16} /> Back-up downloaden
          </a>
        </article>
        <article className="backup-import-card">
          <input
            name="backupFile"
            ref={inputRef}
            type="file"
            accept="application/json"
            hidden
            onChange={(event) => void importFile(event.target.files?.[0])}
          />
          <button
            className={`backup-dropzone ${dragging ? "dragging" : ""}`}
            type="button"
            onClick={() => inputRef.current?.click()}
            onDragEnter={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragOver={(event) => event.preventDefault()}
            onDragLeave={() => setDragging(false)}
            onDrop={dropFile}
          >
            <span className="backup-icon">
              <Upload size={23} />
            </span>
            <strong>Configuratie importeren</strong>
            <span>Sleep een bestand hierheen of klik om te uploaden</span>
            <small>JSON · maximaal 10 MB</small>
          </button>
          <p>
            DockDeck valideert de back-up voor herstel. Gevonden runtimegegevens
            en integratiesecrets blijven intact.
          </p>
          {lastImportedFile && (
            <small className="backup-success">
              Laatst hersteld: {lastImportedFile}
            </small>
          )}
        </article>
      </div>
      <div className="privacy-note">
        <DatabaseBackup size={18} />
        <span>
          <strong>Lokaal opgeslagen in SQLite</strong>
          <small>
            Maak een volledige gegevensback-up op de host. Die bevat ook de
            wallpaper en lokaal opgeslagen integratie-instellingen.
          </small>
        </span>
      </div>
    </>
  );
}
