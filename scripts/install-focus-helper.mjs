#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const LABEL = "com.personal-tracker.mac-focus";
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const helperScript = path.resolve(__dirname, "mac-focus-helper.mjs");
const agentsDir = path.join(os.homedir(), "Library", "LaunchAgents");
const plistPath = path.join(agentsDir, `${LABEL}.plist`);
const logPath = path.join(os.homedir(), "Library", "Logs", `${LABEL}.log`);
const uid = process.getuid ? process.getuid() : 501;

const action = process.argv[2] || "install";

if (action === "uninstall") {
  try {
    execFileSync("launchctl", ["bootout", `gui/${uid}`, plistPath], {
      stdio: "ignore",
    });
  } catch {
    // Already unloaded.
  }
  if (fs.existsSync(plistPath)) fs.unlinkSync(plistPath);
  console.log(`Uninstalled LaunchAgent: ${plistPath}`);
  process.exit(0);
}

fs.mkdirSync(agentsDir, { recursive: true });

const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${LABEL}</string>
  <key>ProgramArguments</key>
  <array>
    <string>${process.execPath}</string>
    <string>${helperScript}</string>
  </array>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <true/>
  <key>StandardOutPath</key>
  <string>${logPath}</string>
  <key>StandardErrorPath</key>
  <string>${logPath}</string>
</dict>
</plist>
`;

fs.writeFileSync(plistPath, plist, "utf8");

try {
  execFileSync("launchctl", ["bootout", `gui/${uid}`, plistPath], {
    stdio: "ignore",
  });
} catch {
  // Not loaded yet.
}

execFileSync("launchctl", ["bootstrap", `gui/${uid}`, plistPath], {
  stdio: "inherit",
});

console.log(`Installed & started LaunchAgent: ${LABEL} (http://127.0.0.1:47831)`);
