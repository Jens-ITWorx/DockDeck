# Full data recovery

DockDeck stores its persistent state in the `/data` mount. The in-app JSON export is a portable layout export. A host-level snapshot preserves the SQLite database, integration settings stored in `integrations.env`, and the wallpaper when present. Protect the snapshot like credentials. Keep a second copy on separate private storage.

These commands run from the DockDeck checkout on the Docker host. Replace the container name if needed. Choose a backup directory outside the checkout on persistent storage. Run the commands when the wallpaper and integration configuration are idle. SQLite's backup API captures a consistent database while DockDeck is running.

## Create and verify a snapshot

```sh
container=DockDeck
image=$(docker inspect --format '{{.Image}}' "$container")
backup_root="/path/to/private-backups/dockdeck"
install -d -m 0700 "$backup_root"

docker run --rm -i --network none --read-only --tmpfs /tmp   --volumes-from "$container":ro   --mount "type=bind,src=$backup_root,dst=/backup"   --entrypoint node "$image" --input-type=module - snapshot /data /backup   < scripts/dockdeck-data.mjs
```

Record the snapshot name returned by the command and retain the image version used to create it. The snapshot contains a manifest with SHA-256 checksums. The verification command restores a temporary copy, checks SQLite integrity, starts DockDeck with networking isolated and checks record counts and wallpaper content.

```sh
snapshot=dockdeck-REPLACE-WITH-SNAPSHOT-NAME
docker run --rm -i --network none --read-only --tmpfs /tmp:mode=0700   --mount "type=bind,src=$backup_root/$snapshot,dst=/backup,readonly"   --entrypoint node "$image" --input-type=module - verify /backup   < scripts/dockdeck-data.mjs
```

## Restore to a new volume

Use the image version that made the snapshot. The target must be an empty volume. Reapply the deployment's own Compose environment and mount configuration when moving to the restored volume. Variables supplied by the deployment and browser-local pins are managed outside `/data`.

```sh
restore_volume=dockdeck_recovered
docker volume create "$restore_volume"
docker run --rm -i --network none --read-only --tmpfs /tmp   --mount "type=bind,src=$backup_root/$snapshot,dst=/backup,readonly"   --mount "type=volume,src=$restore_volume,dst=/data"   --entrypoint node "$image" --input-type=module - restore /backup /data   < scripts/dockdeck-data.mjs
```

Point the recovery deployment at the new volume and check the dashboard and integrations before switching traffic. Keep the original volume as the rollback point while verifying the recovery.
