import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmodSync,
  constants,
  chownSync,
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const require = createRequire(join(process.cwd(), "package.json"));
const Database = require("better-sqlite3");
const databaseName = "dockdeck.db";
const integrationsName = "integrations.env";
const wallpapers = ["wallpaper.png", "wallpaper.jpg", "wallpaper.webp"];
const knownFiles = [databaseName, integrationsName, ...wallpapers];

class DataOperationError extends Error {}

function digest(content) {
  return createHash("sha256").update(content).digest("hex");
}

function checksum(path) {
  if (!lstatSync(path).isFile())
    throw new DataOperationError("Expected a regular file.");
  return digest(readFileSync(path));
}

function checkDatabase(directory) {
  const db = new Database(join(directory, databaseName), {
    readonly: true,
    fileMustExist: true,
  });
  try {
    if (db.pragma("integrity_check", { simple: true }) !== "ok")
      throw new DataOperationError("SQLite integrity check failed.");
    return Object.fromEntries(
      Object.entries({
        apps: "apps",
        categories: "categories",
        favorites: "favorites",
        profiles: "dashboard_profiles",
        layoutPresets: "layout_presets",
      }).map(([field, table]) => [
        field,
        db.prepare(`SELECT count(*) AS total FROM ${table}`).get().total,
      ]),
    );
  } finally {
    db.close();
  }
}

async function snapshot(source, backupRoot) {
  const staging = mkdtempSync(join(backupRoot, ".pending-"));
  try {
    const databasePath = join(staging, databaseName);
    const db = new Database(join(source, databaseName), {
      readonly: true,
      fileMustExist: true,
    });
    try {
      await db.backup(databasePath);
    } finally {
      db.close();
    }

    const clone = new Database(databasePath, { fileMustExist: true });
    try {
      clone.pragma("journal_mode = DELETE");
    } finally {
      clone.close();
    }
    const files = [databaseName];
    for (const name of [integrationsName, ...wallpapers]) {
      const file = join(source, name);
      if (!existsSync(file)) continue;
      if (!lstatSync(file).isFile())
        throw new DataOperationError("Expected a regular file.");
      copyFileSync(file, join(staging, name));
      files.push(name);
    }

    checkDatabase(staging);
    for (const file of files) chmodSync(join(staging, file), 0o600);
    const hashes = Object.fromEntries(
      files.map((name) => [name, checksum(join(staging, name))]),
    );
    writeFileSync(
      join(staging, "manifest.json"),
      JSON.stringify({ version: 1, hashes }),
      {
        mode: 0o600,
      },
    );
    const date = new Date().toISOString().replaceAll(":", "-");
    const name = `dockdeck-${date}-${basename(staging).slice(-6)}`;
    renameSync(staging, join(backupRoot, name));
    console.log(JSON.stringify({ snapshot: name, files: files.length }));
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

function restore(source, target) {
  const manifest = JSON.parse(
    readFileSync(join(source, "manifest.json"), "utf8"),
  );
  const files = Object.keys(manifest.hashes ?? {});
  if (
    manifest.version !== 1 ||
    !files.includes(databaseName) ||
    files.some(
      (name) =>
        !knownFiles.includes(name) ||
        checksum(join(source, name)) !== manifest.hashes[name],
    )
  ) {
    throw new DataOperationError("Snapshot validation failed.");
  }
  mkdirSync(target, { recursive: true, mode: 0o700 });
  if (readdirSync(target).length !== 0)
    throw new DataOperationError("The restore directory must be empty.");
  const { uid, gid } = statSync(target);
  for (const name of files) {
    const targetFile = join(target, name);
    copyFileSync(join(source, name), targetFile, constants.COPYFILE_EXCL);
    chmodSync(targetFile, 0o600);
    const ownership = statSync(targetFile);
    if (ownership.uid !== uid || ownership.gid !== gid)
      chownSync(targetFile, uid, gid);
  }
  return files;
}

async function rehearse(source) {
  const temporary = mkdtempSync(join(tmpdir(), "dockdeck-recovery-"));
  let server;
  try {
    const files = restore(source, temporary);
    const counts = checkDatabase(temporary);
    const origin = "http://127.0.0.1:3018";
    server = spawn(process.execPath, ["dist/server/index.js"], {
      env: {
        ...process.env,
        NODE_ENV: "production",
        HOST: "127.0.0.1",
        PORT: "3018",
        DATABASE_PATH: join(temporary, databaseName),
        INTEGRATION_ENV_PATH: join(temporary, integrationsName),
        WALLPAPER_DIRECTORY: temporary,
        MOCK_DISCOVERY: "false",
        MOCK_WEATHER: "false",
      },
      stdio: "ignore",
    });
    let dashboard;
    const deadline = Date.now() + 60_000;
    while (Date.now() < deadline) {
      if (server.exitCode !== null) break;
      try {
        const response = await fetch(`${origin}/api/dashboard`, {
          signal: AbortSignal.timeout(1000),
        });
        if (response.ok) {
          dashboard = await response.json();
          break;
        }
      } catch {
        // Wait for the isolated process to listen.
      }
      await delay(250);
    }
    if (
      !dashboard ||
      Object.entries(counts).some(
        ([field, count]) => dashboard[field]?.length !== count,
      )
    )
      throw new DataOperationError(
        "The recovered dashboard did not match the snapshot.",
      );

    const wallpaper = wallpapers.find((name) => files.includes(name));
    if (wallpaper) {
      const response = await fetch(`${origin}/api/wallpaper`);
      if (
        !response.ok ||
        digest(Buffer.from(await response.arrayBuffer())) !==
          checksum(join(source, wallpaper))
      )
        throw new DataOperationError(
          "The recovered wallpaper did not match the snapshot.",
        );
    }
    console.log(
      JSON.stringify({
        status: "verified",
        counts,
        integrationSettings: files.includes(integrationsName),
        wallpaper: Boolean(wallpaper),
      }),
    );
  } finally {
    if (server?.exitCode === null) {
      const stopped = new Promise((resolve) => server.once("exit", resolve));
      server.kill("SIGKILL");
      await stopped;
    }
    rmSync(temporary, { recursive: true, force: true });
  }
}

const [command, source, target] = process.argv.slice(2);
try {
  if (command === "snapshot" && source && target)
    await snapshot(source, target);
  else if (command === "restore" && source && target)
    console.log(
      JSON.stringify({
        status: "restored",
        files: restore(source, target).length,
      }),
    );
  else if (command === "verify" && source && !target) await rehearse(source);
  else
    throw new DataOperationError(
      "Use snapshot SOURCE BACKUP_ROOT, restore SNAPSHOT EMPTY_TARGET, or verify SNAPSHOT.",
    );
} catch (error) {
  console.error(
    error instanceof DataOperationError
      ? error.message
      : "DockDeck data operation failed. Check the directories, permissions and snapshot.",
  );
  process.exitCode = 1;
}
