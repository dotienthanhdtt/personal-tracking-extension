import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const DATA_DIR =
  process.env.PT_SYNC_DIR || path.join(os.homedir(), ".personal-tracker");
const STATE_FILE = path.join(DATA_DIR, "state.json");
const BACKUP_DIR = path.join(DATA_DIR, "backups");
const MAX_BACKUPS = 10;

/** Only sync canonical `pt.*` app keys; never sync local-only `pt._*` metadata. */
export function isSyncableKey(key) {
  return (
    typeof key === "string" &&
    key.startsWith("pt.") &&
    !key.startsWith("pt._") &&
    key.length <= 128
  );
}

export function createLocalSyncStore() {
  let state = { version: 1, revision: 0, updatedAt: 0, keys: {} };
  const sseClients = new Set();
  let writeChain = Promise.resolve();
  let loaded = false;

  async function ensureLoaded() {
    if (loaded) return;
    await fs.mkdir(DATA_DIR, { recursive: true });
    try {
      const parsed = JSON.parse(await fs.readFile(STATE_FILE, "utf8"));
      if (parsed && typeof parsed.revision === "number" && parsed.keys) {
        state = {
          version: 1,
          revision: parsed.revision,
          updatedAt: typeof parsed.updatedAt === "number" ? parsed.updatedAt : 0,
          keys: parsed.keys,
        };
      }
    } catch {
      // Fresh install or missing file — keep empty revision 0 state.
    }
    loaded = true;
  }

  function persistStateSnapshot(snapshotJson) {
    writeChain = writeChain
      .catch(() => {})
      .then(async () => {
        await fs.mkdir(DATA_DIR, { recursive: true });
        const tmpPath = `${STATE_FILE}.tmp-${process.pid}-${Date.now()}`;
        await fs.writeFile(tmpPath, snapshotJson, "utf8");
        await fs.rename(tmpPath, STATE_FILE);
      });
    return writeChain;
  }

  async function getSnapshot() {
    await ensureLoaded();
    const keys = {};
    for (const [k, meta] of Object.entries(state.keys)) {
      if (isSyncableKey(k)) keys[k] = typeof meta?.value === "string" ? meta.value : null;
    }
    return { revision: state.revision, updatedAt: state.updatedAt, keys };
  }

  function broadcastPatch(payload) {
    const frame = `event: patch\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const res of sseClients) {
      try {
        res.write(frame);
      } catch {
        sseClients.delete(res);
      }
    }
  }

  async function applyPatch(clientId, entries) {
    await ensureLoaded();
    if (!entries || typeof entries !== "object") {
      return { revision: state.revision, changed: false };
    }
    const actor = typeof clientId === "string" && clientId ? clientId.slice(0, 64) : "unknown";
    const now = Date.now();
    const changedEntries = {};
    let changedCount = 0;

    for (const [key, rawVal] of Object.entries(entries)) {
      if (!isSyncableKey(key)) continue;
      const nextVal = typeof rawVal === "string" ? rawVal : null;
      const prevVal = state.keys[key]?.value;
      if (prevVal === nextVal) continue;
      if (prevVal === undefined && nextVal === null && state.revision === 0) continue;
      state.keys[key] = { value: nextVal, updatedAt: now, clientId: actor };
      changedEntries[key] = nextVal;
      changedCount++;
    }

    if (changedCount === 0) return { revision: state.revision, changed: false };

    state.revision += 1;
    state.updatedAt = now;
    const rev = state.revision;
    await persistStateSnapshot(JSON.stringify(state, null, 2));
    broadcastPatch({ revision: rev, updatedAt: now, clientId: actor, entries: changedEntries });
    return { revision: rev, changed: true };
  }

  async function saveProfileBackup(clientId, entries) {
    await ensureLoaded();
    if (!entries || typeof entries !== "object") return null;
    await fs.mkdir(BACKUP_DIR, { recursive: true });
    const safeId = String(clientId || "profile").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 24) || "profile";
    const fileName = `pre-sync-${safeId}-${Date.now()}.json`;
    await fs.writeFile(
      path.join(BACKUP_DIR, fileName),
      JSON.stringify({ createdAt: new Date().toISOString(), clientId: safeId, entries }, null, 2),
      "utf8",
    );
    try {
      const files = (await fs.readdir(BACKUP_DIR))
        .filter((f) => f.startsWith("pre-sync-") && f.endsWith(".json"))
        .sort();
      while (files.length > MAX_BACKUPS) {
        const oldest = files.shift();
        if (oldest) await fs.unlink(path.join(BACKUP_DIR, oldest)).catch(() => {});
      }
    } catch {
      // Ignore cleanup errors.
    }
    return fileName;
  }

  async function attachSseClient(req, res) {
    await ensureLoaded();
    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    });
    res.write(`event: hello\ndata: ${JSON.stringify({ revision: state.revision, updatedAt: state.updatedAt })}\n\n`);
    sseClients.add(res);
    const heartbeat = setInterval(() => {
      try {
        res.write(": ping\n\n");
      } catch {
        clearInterval(heartbeat);
        sseClients.delete(res);
      }
    }, 25_000);
    req.on("close", () => {
      clearInterval(heartbeat);
      sseClients.delete(res);
    });
  }

  return {
    stateFile: STATE_FILE,
    getSnapshot,
    applyPatch,
    saveProfileBackup,
    attachSseClient,
    flush: () => writeChain.catch(() => {}),
  };
}
