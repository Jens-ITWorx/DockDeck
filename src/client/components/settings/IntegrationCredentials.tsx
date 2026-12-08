import { KeyRound } from "lucide-react";
import { type FormEvent, useState } from "react";
import type { IntegrationState } from "../../../shared/contracts";
import { api } from "../../api";
import type { Performer } from "./SettingsShared";

export function IntegrationCredentials({
  integration,
  perform,
}: {
  integration: IntegrationState;
  perform: Performer;
}) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState(false);
  const required = new Set(integration.requiredEnvironment ?? []);
  const fields =
    integration.state === "disabled"
      ? (integration.credentialFields ?? [])
      : integration.state === "degraded" || editing
        ? (integration.credentialFields ?? [])
        : [];
  if (fields.length === 0)
    return integration.state === "connected" &&
      (integration.credentialFields?.length ?? 0) > 0 ? (
      <button
        className="credential-reconfigure"
        type="button"
        onClick={() => setEditing(true)}
      >
        <KeyRound size={12} /> Koppeling opnieuw instellen
      </button>
    ) : null;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const payload = Object.fromEntries(
      fields.flatMap((field) => {
        if (!Object.hasOwn(values, field.key)) return [];
        return [[field.key, values[field.key]?.trim() ?? ""]];
      }),
    );
    const saved = await perform(
      () => api.updateIntegrationCredentials(integration.id, payload),
      `Inloggegevens voor ${integration.label} opgeslagen`,
    );
    if (saved) {
      setValues({});
      setEditing(false);
    }
  };

  return (
    <form className="credential-form" onSubmit={(event) => void submit(event)}>
      <span className="credential-heading">
        <KeyRound size={13} />
        <span>
          <strong>Provider-API koppelen</strong>
          <small>
            Wordt op de server opgeslagen en daarna niet meer getoond. Gebruik
            een vertrouwd LAN of HTTPS.
          </small>
        </span>
      </span>
      <div className="credential-fields">
        {fields.map((field) => (
          <label key={field.key}>
            <span>{field.label}</span>
            <input
              name={field.key}
              type={field.type}
              value={values[field.key] ?? ""}
              placeholder={field.placeholder}
              autoComplete={field.type === "password" ? "new-password" : "off"}
              spellCheck={false}
              required={field.required !== false && required.has(field.key)}
              onChange={(event) =>
                setValues((current) => ({
                  ...current,
                  [field.key]: event.target.value,
                }))
              }
            />
          </label>
        ))}
      </div>
      <button className="secondary-button credential-save" type="submit">
        <KeyRound size={14} /> Koppeling opslaan en testen
      </button>
    </form>
  );
}
