const POMODORO_ALARM = "pt-pomodoro-focus-end";
const HELPER_URL = "http://127.0.0.1:47831/focus";
let alarmShortcutName = "focus";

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
    if (typeof message.shortcutName === "string" && message.shortcutName.trim()) {
      alarmShortcutName = message.shortcutName.trim();
    }
    if (typeof message.endAt === "number" && message.endAt > Date.now()) {
      chrome.alarms.create(POMODORO_ALARM, { when: message.endAt });
    } else {
      chrome.alarms.clear(POMODORO_ALARM);
    }
  }
});

// Đánh thức tab Personal Tracker đúng giây hết phiên Focus; nếu tab đã đóng thì tắt thẳng qua Local Helper.
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== POMODORO_ALARM) return;
  const appUrl = chrome.runtime.getURL("index.html");
  const tabs = await chrome.tabs.query({ url: appUrl });
  if (tabs.length > 0) {
    for (const tab of tabs) {
      if (tab.id !== undefined) {
        chrome.tabs.sendMessage(tab.id, { type: "POMODORO_ALARM_FIRED" }).catch(() => {});
      }
    }
    return;
  }
  fetch(HELPER_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ shortcut: alarmShortcutName, state: "off" }),
  }).catch(() => {});

  if (chrome.notifications?.create) {
    chrome.notifications.create("pt-pomodoro-done", {
      type: "basic",
      iconUrl: "icons/icon-128.png",
      title: "Hết giờ tập trung",
      message: "Phiên Focus đã hoàn tất — mở tab mới để bắt đầu giờ nghỉ.",
    });
  }
});
