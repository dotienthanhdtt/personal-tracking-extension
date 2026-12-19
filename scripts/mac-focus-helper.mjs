#!/usr/bin/env node
import { execFile } from "node:child_process";
import { unlink, writeFile } from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const HOST = "127.0.0.1";
const PORT = Number(process.env.MAC_FOCUS_PORT || 47831);
const SHORTCUTS_BIN = "/usr/bin/shortcuts";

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
    /^chrome-extension:\/\/[a-p]{32}$/i.test(origin)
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
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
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

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 8192) reject(new Error("Payload too large"));
    });
    req.on("end", () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", reject);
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
    return sendJson(res, 200, { ok: true, active: currentActive });
  }

  if (req.method === "POST" && url.pathname === "/focus") {
    try {
      const body = await readJsonBody(req);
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

server.listen(PORT, HOST, () => {
  console.log(`[mac-focus-helper] listening on http://${HOST}:${PORT}`);
});
