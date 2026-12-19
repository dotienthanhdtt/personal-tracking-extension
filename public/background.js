const FOCUS_END_PREFIX = "pt-pomodoro-focus-end::";
const DELAYED_NOTIFY_PREFIX = "pt-pomodoro-notify::";
const HELPER_URL = "http://127.0.0.1:47831/focus";
const POST_DND_NOTIFY_DELAY_MS = 30_000;

async function clearAlarmsByPrefix(prefix) {
  const all = await chrome.alarms.getAll();
  await Promise.all(
    all
      .filter((a) => a.name.startsWith(prefix) || a.name === "pt-pomodoro-focus-end")
      .map((a) => chrome.alarms.clear(a.name)),
  );
}

function showBrowserNotification(title, message) {
  if (!chrome.notifications?.create) return;
  chrome.notifications.create(`pt-pomodoro-done-${Date.now()}`, {
    type: "basic",
    iconUrl: "icons/icon-128.png",
    title,
    message,
    priority: 2,
  });
}

async function scheduleDelayedNotification(delayMs, title, message) {
  await clearAlarmsByPrefix(DELAYED_NOTIFY_PREFIX);
  if (delayMs <= 0) {
    showBrowserNotification(title, message);
    return;
  }
  const payload = JSON.stringify({ title, message });
  chrome.alarms.create(`${DELAYED_NOTIFY_PREFIX}${payload}`, {
    when: Date.now() + delayMs,
  });
}

// Mở (hoặc chuyển tới) tab Personal Tracker khi bấm vào icon extension trên thanh công cụ.
chrome.action.onClicked.addListener(async () => {
  const url = chrome.runtime.getURL("index.html");
  const existing = await chrome.tabs.query({ url });
  if (existing.length > 0 && existing[0].id !== undefined) {
    await chrome.tabs.update(existing[0].id, { active: true });
    if (existing[0].windowId !== undefined) {
      await chrome.windows.update(existing[0].windowId, { focused: true });
    }
    return;
  }
  await chrome.tabs.create({ url });
});

chrome.runtime.onMessage.addListener((message) => {
  if (!message || typeof message !== "object") return;

  if (message.type === "SYNC_POMODORO_ALARM") {
    void (async () => {
      await clearAlarmsByPrefix(FOCUS_END_PREFIX);
      if (typeof message.endAt === "number" && message.endAt > Date.now()) {
        const meta = JSON.stringify({
          phase: message.phase === "break" ? "break" : "focus",
          shortcut:
            typeof message.shortcutName === "string" && message.shortcutName.trim()
              ? message.shortcutName.trim()
              : "focus",
          macFocusEnabled: message.macFocusEnabled !== false,
          focusMinutes:
            typeof message.focusMinutes === "number" ? message.focusMinutes : 25,
          breakMinutes:
            typeof message.breakMinutes === "number" ? message.breakMinutes : 5,
        });
        chrome.alarms.create(`${FOCUS_END_PREFIX}${meta}`, {
          when: message.endAt,
        });
      }
    })();
    return;
  }

  if (message.type === "SCHEDULE_POMODORO_NOTIFY") {
    const delayMs =
      typeof message.delayMs === "number" ? message.delayMs : POST_DND_NOTIFY_DELAY_MS;
    const title =
      typeof message.title === "string" ? message.title : "Hết giờ tập trung";
    const body =
      typeof message.message === "string"
        ? message.message
        : "Phiên Pomodoro đã kết thúc.";
    void scheduleDelayedNotification(delayMs, title, body);
    return;
  }

  if (message.type === "CANCEL_POMODORO_NOTIFY") {
    void clearAlarmsByPrefix(DELAYED_NOTIFY_PREFIX);
  }
});

// Đánh thức tab Personal Tracker đúng giây hết phiên; hoặc tự tắt Focus Mode rồi đợi 30s mới bắn thông báo.
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name.startsWith(DELAYED_NOTIFY_PREFIX)) {
    try {
      const { title, message } = JSON.parse(
        alarm.name.slice(DELAYED_NOTIFY_PREFIX.length),
      );
      showBrowserNotification(title, message);
    } catch {
      showBrowserNotification(
        "Hết giờ tập trung",
        "Phiên Focus đã hoàn tất — đến giờ nghỉ ngơi nhé.",
      );
    }
    return;
  }

  if (
    !alarm.name.startsWith(FOCUS_END_PREFIX) &&
    alarm.name !== "pt-pomodoro-focus-end"
  ) {
    return;
  }

  let meta = {
    phase: "focus",
    shortcut: "focus",
    macFocusEnabled: true,
    focusMinutes: 25,
    breakMinutes: 5,
  };
  if (alarm.name.startsWith(FOCUS_END_PREFIX)) {
    try {
      meta = { ...meta, ...JSON.parse(alarm.name.slice(FOCUS_END_PREFIX.length)) };
    } catch {
      // keep defaults
    }
  }

  const appUrl = chrome.runtime.getURL("index.html");
  const tabs = await chrome.tabs.query({ url: appUrl });
  if (tabs.length > 0) {
    for (const tab of tabs) {
      if (tab.id !== undefined) {
        chrome.tabs
          .sendMessage(tab.id, { type: "POMODORO_ALARM_FIRED" })
          .catch(() => {});
      }
    }
    return;
  }

  // Không còn tab nào mở: nếu kết thúc phiên Focus thì tắt Do Not Disturb ngay và đợi 30s mới bắn thông báo.
  if (meta.phase === "break") {
    showBrowserNotification(
      "Hết giờ nghỉ",
      `Quay lại tập trung ${meta.focusMinutes} phút nhé.`,
    );
    return;
  }

  if (meta.macFocusEnabled) {
    fetch(HELPER_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ shortcut: meta.shortcut, state: "off" }),
    }).catch(() => {});
  }

  await scheduleDelayedNotification(
    POST_DND_NOTIFY_DELAY_MS,
    "Hết giờ tập trung",
    `Nghỉ ${meta.breakMinutes} phút nhé.`,
  );
});
