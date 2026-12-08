import type { DockApp } from "../shared/contracts";

export function statusLabel(status: DockApp["status"]) {
  return status === "online"
    ? "Online"
    : status === "offline"
      ? "Offline"
      : "Status onbekend";
}

export function getInventoryStatusCheck(lastChecked: string | null) {
  if (!lastChecked) return null;

  const checkedAt = new Date(lastChecked);
  const checkedAtMs = checkedAt.getTime();
  const now = Date.now();
  if (!Number.isFinite(checkedAtMs) || checkedAtMs > now) {
    return null;
  }

  const ageMinutes = Math.floor(Math.max(0, now - checkedAtMs) / 60_000);
  let spokenAge: string;

  if (ageMinutes < 1) {
    spokenAge = "minder dan een minuut geleden";
  } else if (ageMinutes < 60) {
    spokenAge =
      ageMinutes + (ageMinutes === 1 ? " minuut" : " minuten") + " geleden";
  } else if (ageMinutes < 1_440) {
    const hours = Math.floor(ageMinutes / 60);
    spokenAge = hours + " uur geleden";
  } else {
    const days = Math.floor(ageMinutes / 1_440);
    spokenAge = days + (days === 1 ? " dag" : " dagen") + " geleden";
  }

  const exactTime = new Intl.DateTimeFormat("nl-BE", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(checkedAt);

  return {
    ageMs: now - checkedAtMs,
    dateTime: checkedAt.toISOString(),
    spokenAge,
    exactTime,
  };
}
