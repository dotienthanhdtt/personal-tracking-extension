#!/usr/bin/env node
import { execFile } from "node:child_process";
import { unlink, writeFile } from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { createLocalSyncStore } from "./local-sync-store.mjs";

const execFileAsync = promisify(execFile);
const HOST = "127.0.0.1";
const PORT = Number(process.env.MAC_FOCUS_PORT || 47831);
const SHORTCUTS_BIN = "/usr/bin/shortcuts";
const FOCUS_BODY_LIMIT = 8192;
const SYNC_BODY_LIMIT = 10 * 1024 * 1024;

const syncStore = createLocalSyncStore();

let currentActive = false;
let queue = Promise.resolve();
let autoOffTimer = null;

function clearAutoOff() {
  if (autoOffTimer !== null) {
    clearTimeout(autoOffTimer);
    autoOffTimer = null;
  }
}

function scheduleAutoOff(endAt, shortcut) {
  clearAutoOff();
  if (typeof endAt !== "number" || !Number.isFinite(endAt)) return;
  const delayMs = endAt - Date.now();
  if (delayMs <= 0 || delayMs > 24 * 60 * 60 * 1000) return;
  autoOffTimer = setTimeout(() => {
    autoOffTimer = null;
    queue = queue.catch(() => {}).then(async () => {
      if (!currentActive) return;
      await executeShortcut(shortcut, "off");
      currentActive = false;
    });
  }, delayMs);
}

function isAllowedOrigin(origin) {
  if (!origin) return true;
  return (
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin) ||
    /^(chrome-extension|extension):\/\/[a-p]{32}$/i.test(origin)
  );
}

function setCorsHeaders(req, res) {
  const origin = req.headers.origin;
  if (origin && isAllowedOrigin(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  } else if (!origin) {
    res.setHeader("Access-Control-Allow-Origin", "*");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Access-Control-Allow-Private-Network", "true");
}

async function resolveShortcutName(requested) {
  const target = (requested || "focus").trim();
  try {
    const { stdout } = await execFileAsync(SHORTCUTS_BIN, ["list"], {
      timeout: 5000,
    });
    const names = stdout
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    const exact = names.find((n) => n === target);
    if (exact) return exact;
    const insensitive = names.find(
      (n) => n.toLowerCase() === target.toLowerCase(),
    );
    if (insensitive) return insensitive;
  } catch {
    // Fall back to requested name if listing fails.
  }
  return target;
}

async function executeShortcut(requestedName, inputText) {
  const name = await resolveShortcutName(requestedName);
  const tmpFile = path.join(
    os.tmpdir(),
    `pt-focus-${process.pid}-${Date.now()}.txt`,
  );
  await writeFile(tmpFile, inputText, "utf8");
  try {
    await execFileAsync(SHORTCUTS_BIN, ["run", name, "--input-path", tmpFile], {
      timeout: 15000,
    });
    return name;
  } finally {
    await unlink(tmpFile).catch(() => {});
  }
}

function readJsonBody(req, maxBytes = FOCUS_BODY_LIMIT) {
  return new Promise((resolve, reject) => {
    let raw = "";
    let failed = false;
    req.on("data", (chunk) => {
      if (failed) return;
      raw += chunk;
      if (Buffer.byteLength(raw, "utf8") > maxBytes) {
        failed = true;
        reject(new Error("Payload too large"));
        req.destroy();
      }
    });
    req.on("end", () => {
      if (failed) return;
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", (err) => {
      if (!failed) reject(err);
    });
  });
}

function sendJson(res, status, payload) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

const server = http.createServer(async (req, res) => {
  setCorsHeaders(req, res);

  if (!isAllowedOrigin(req.headers.origin)) {
    return sendJson(res, 403, { ok: false, error: "Forbidden origin" });
  }

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    return res.end();
  }

  const url = new URL(req.url || "/", `http://${HOST}:${PORT}`);

  if (req.method === "GET" && url.pathname === "/health") {
    const snap = await syncStore.getSnapshot();
    return sendJson(res, 200, {
      ok: true,
      active: currentActive,
      sync: true,
      revision: snap.revision,
    });
  }

  if (req.method === "GET" && url.pathname === "/sync/state") {
    const snap = await syncStore.getSnapshot();
    return sendJson(res, 200, { ok: true, ...snap });
  }

  if (req.method === "GET" && url.pathname === "/sync/events") {
    return syncStore.attachSseClient(req, res);
  }

  if (req.method === "POST" && url.pathname === "/sync/patch") {
    try {
      const body = await readJsonBody(req, SYNC_BODY_LIMIT);
      const out = await syncStore.applyPatch(body.clientId, body.entries);
      return sendJson(res, 200, { ok: true, ...out });
    } catch (err) {
      return sendJson(res, 400, {
        ok: false,
        error: err instanceof Error ? err.message : "Invalid sync patch",
      });
    }
  }

  if (req.method === "POST" && url.pathname === "/sync/backup") {
    try {
      const body = await readJsonBody(req, SYNC_BODY_LIMIT);
      const file = await syncStore.saveProfileBackup(body.clientId, body.entries);
      return sendJson(res, 200, { ok: true, file });
    } catch (err) {
      return sendJson(res, 400, {
        ok: false,
        error: err instanceof Error ? err.message : "Backup failed",
      });
    }
  }

  if (req.method === "POST" && url.pathname === "/focus") {
    try {
      const body = await readJsonBody(req, FOCUS_BODY_LIMIT);
      const state = body.state === "on" || body.state === "off" ? body.state : "toggle";
      const shortcut = typeof body.shortcut === "string" ? body.shortcut : "focus";
      const endAt = typeof body.endAt === "number" ? body.endAt : null;

      const result = await (queue = queue.catch(() => {}).then(async () => {
        clearAutoOff();
        if (state === "on" && currentActive) {
          scheduleAutoOff(endAt, shortcut);
          return { ok: true, active: true, skipped: true };
        }
        if (state === "off" && !currentActive) {
          return { ok: true, active: false, skipped: true };
        }
        const nextActive = state === "toggle" ? !currentActive : state === "on";
        const executed = await executeShortcut(shortcut, nextActive ? "on" : "off");
        currentActive = nextActive;
        if (currentActive) scheduleAutoOff(endAt, shortcut);
        return { ok: true, active: currentActive, shortcut: executed };
      }));

      return sendJson(res, 200, result);
    } catch (err) {
      return sendJson(res, 500, {
        ok: false,
        error: err instanceof Error ? err.message : "Failed to run shortcut",
      });
    }
  }

  return sendJson(res, 404, { ok: false, error: "Not found" });
});

async function gracefulShutdown(signal) {
  console.log(`[mac-focus-helper] received ${signal}, flushing sync state...`);
  clearAutoOff();
  await syncStore.flush();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1500).unref();
}

process.on("SIGTERM", () => void gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => void gracefulShutdown("SIGINT"));

server.listen(PORT, HOST, () => {
  console.log(
    `[mac-focus-helper] listening on http://${HOST}:${PORT} (sync file: ${syncStore.stateFile})`,
  );
});
