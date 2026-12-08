import { Layers3, Pencil, Play, Plus, Trash2, X } from "lucide-react";
import { type FormEvent, useState } from "react";
import type {
  DashboardPayload,
  DashboardProfileSummary,
} from "../../../shared/contracts";
import { dashboardProfileLimit } from "../../../shared/limits";
import { api } from "../../api";
import type { Performer } from "./SettingsShared";
import { SectionHeader } from "./SettingsShared";

export function ProfilesSettings({
  data,
  perform,
}: {
  data: DashboardPayload;
  perform: Performer;
}) {
  const [editingProfileId, setEditingProfileId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const atLimit = data.profiles.length >= dashboardProfileLimit;

  const create = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const name = String(new FormData(form).get("name") ?? "").trim();
    if (!name) return;
    void perform(
      () => api.createDashboardProfile({ name }),
      "Profiel opgeslagen",
    ).then((saved) => saved && form.reset());
  };

  const beginRename = (profile: DashboardProfileSummary) => {
    setEditingProfileId(profile.id);
    setDraftName(profile.name);
  };

  const rename = (event: FormEvent<HTMLFormElement>, profileId: string) => {
    event.preventDefault();
    const name = draftName.trim();
    if (!name) return;
    void perform(
      () => api.updateDashboardProfile(profileId, { name }),
      "Profiel hernoemd",
    ).then((saved) => {
      if (saved) setEditingProfileId(null);
    });
  };

  const apply = (profile: DashboardProfileSummary) => {
    const confirmed = window.confirm(
      `Profiel ${profile.name} toepassen?\n\nDit wijzigt de app- en favorietindeling, widgetinstellingen en presentatievoorkeuren. Integratie-inloggegevens blijven ongewijzigd.`,
    );
    if (!confirmed) return;
    void perform(
      () => api.applyDashboardProfile(profile.id),
      `Profiel ${profile.name} toegepast`,
    );
  };

  const remove = (profile: DashboardProfileSummary) => {
    if (
      !window.confirm(
        `Profiel ${profile.name} verwijderen? Je huidige dashboard blijft ongewijzigd.`,
      )
    )
      return;
    void perform(
      () => api.deleteDashboardProfile(profile.id),
      `Profiel ${profile.name} verwijderd`,
    );
  };

  return (
    <>
      <SectionHeader
        eyebrow="OPGESLAGEN DASHBOARDS"
        title="Profielen"
        copy="Bewaar de huidige dashboardindeling en wissel later terug. Profielen bevatten de app- en favorietindeling, widgets en presentatievoorkeuren."
      />
      <section className="dashboard-profiles" aria-label="Dashboardprofielen">
        <header className="dashboard-profiles-heading">
          <span className="studio-mark">
            <Layers3 size={18} />
          </span>
          <span>
            <strong>Huidig dashboard opslaan</strong>
            <small>
              {data.profiles.length} van {dashboardProfileLimit} profielen
              opgeslagen
            </small>
          </span>
        </header>
        <form className="profile-create-row" onSubmit={create}>
          <input
            name="name"
            aria-label="Naam van nieuw profiel"
            autoComplete="off"
            maxLength={48}
            placeholder="Bijvoorbeeld Werk of Avond"
            required
            disabled={atLimit}
          />
          <button type="submit" className="primary-button" disabled={atLimit}>
            <Plus size={15} /> Huidig dashboard opslaan
          </button>
        </form>
        {atLimit && (
          <p className="profile-limit-note" role="status">
            Je hebt het maximum van {dashboardProfileLimit} profielen bereikt.
            Verwijder eerst een profiel om een nieuwe op te slaan.
          </p>
        )}
        <p className="profile-presentation-note">
          Toepassen wijzigt je huidige app- en favorietindeling,
          widgetinstellingen en presentatievoorkeuren. Integratie-inloggegevens
          blijven ongewijzigd.
        </p>
        <div className="profile-list" aria-label="Opgeslagen profielen">
          {data.profiles.length === 0 && (
            <p>
              Nog geen profielen. Sla je huidige dashboard op om te beginnen.
            </p>
          )}
          {data.profiles.map((profile) => (
            <article key={profile.id} aria-label={`Profiel ${profile.name}`}>
              {editingProfileId === profile.id ? (
                <form
                  className="profile-rename-form"
                  onSubmit={(event) => rename(event, profile.id)}
                >
                  <label>
                    <span>Profielnaam</span>
                    <input
                      aria-label={`Nieuwe naam voor ${profile.name}`}
                      autoFocus
                      maxLength={48}
                      onChange={(event) => setDraftName(event.target.value)}
                      required
                      value={draftName}
                    />
                  </label>
                  <button type="submit" className="primary-button">
                    Naam opslaan
                  </button>
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => setEditingProfileId(null)}
                    aria-label="Hernoemen annuleren"
                  >
                    <X size={14} /> Annuleren
                  </button>
                </form>
              ) : (
                <>
                  <span className="profile-item-copy">
                    <strong>{profile.name}</strong>
                    <small>
                      Bijgewerkt op{" "}
                      {new Date(profile.updatedAt).toLocaleDateString("nl-BE")}
                    </small>
                  </span>
                  <div className="profile-item-actions">
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => apply(profile)}
                      aria-label={`Profiel ${profile.name} toepassen`}
                    >
                      <Play size={14} /> Toepassen
                    </button>
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => beginRename(profile)}
                      aria-label={`Profiel ${profile.name} hernoemen`}
                    >
                      <Pencil size={14} /> Hernoemen
                    </button>
                    <button
                      type="button"
                      className="secondary-button profile-delete-button"
                      onClick={() => remove(profile)}
                      aria-label={`Profiel ${profile.name} verwijderen`}
                    >
                      <Trash2 size={14} /> Verwijderen
                    </button>
                  </div>
                </>
              )}
            </article>
          ))}
        </div>
      </section>
    </>
  );
}
