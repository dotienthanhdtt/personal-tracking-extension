#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const LABEL = "com.personal-tracker.mac-focus";
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const launcherScript = path.resolve(__dirname, "run-local-helper.sh");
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

fs.chmodSync(launcherScript, 0o755);
fs.mkdirSync(agentsDir, { recursive: true });

const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${LABEL}</string>
  <key>ProgramArguments</key>
  <array>
    <string>/bin/sh</string>
    <string>${launcherScript}</string>
  </array>
  <key>WorkingDirectory</key>
  <string>${repoRoot}</string>
  <key>EnvironmentVariables</key>
  <dict>
    <key>PREFERRED_NODE_BIN</key>
    <string>${process.execPath}</string>
    <key>PATH</key>
    <string>/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin</string>
  </dict>
  <key>ProcessType</key>
  <string>Background</string>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <true/>
  <key>ThrottleInterval</key>
  <integer>3</integer>
  <key>StandardOutPath</key>
  <string>${logPath}</string>
  <key>StandardErrorPath</key>
  <string>${logPath}</string>
</dict>
</plist>
`;

fs.writeFileSync(plistPath, plist, "utf8");

// Ensure launchd's persistent override DB never leaves this job disabled across reboots.
try {
  execFileSync("launchctl", ["enable", `gui/${uid}/${LABEL}`], {
    stdio: "ignore",
  });
} catch {
  // Ignore if not registered yet.
}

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

try {
  execFileSync("launchctl", ["kickstart", "-k", `gui/${uid}/${LABEL}`], {
    stdio: "ignore",
  });
} catch {
  // Already started via RunAtLoad.
}

console.log(
  `Installed & started LaunchAgent: ${LABEL} (http://127.0.0.1:47831 — auto-starts on macOS boot/login)`,
);
