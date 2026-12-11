export function RefreshFailure({
  message,
  syncing,
  onSync,
}: {
  message: string;
  syncing: boolean;
  onSync: () => Promise<void>;
}) {
  return (
    <div className="degraded-banner refresh-failure">
      <span className="status-pulse" aria-hidden="true" />
      <span role="status">
        <strong>Verversen mislukt.</strong> Je ziet de laatst geladen gegevens.{" "}
        {message}
      </span>
      <button type="button" disabled={syncing} onClick={() => void onSync()}>
        {syncing ? "Bezig met vernieuwen…" : "Opnieuw proberen"}
      </button>
    </div>
  );
}
