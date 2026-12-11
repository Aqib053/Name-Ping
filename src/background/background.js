async function ping(source, text) {
  // One alert per 8 seconds, so captions and audio do not both ring.
  const { lastPing = 0 } = await chrome.storage.session.get("lastPing");
  if (Date.now() - lastPing < 8000) return;
  await chrome.storage.session.set({ lastPing: Date.now() });
  chrome.notifications.create({
    type: "basic", iconUrl: "icons/icon128.png", priority: 2, requireInteraction: true,
    title: "Someone said your name (" + source + ")", message: text
  });
  if (await chrome.offscreen.hasDocument()) chrome.runtime.sendMessage({ type: "beep" });
  else await chrome.offscreen.createDocument({ url: "src/sound/sound.html", reasons: ["AUDIO_PLAYBACK"], justification: "Play alert sound" });
}
chrome.runtime.onMessage.addListener(m => { if (m.type === "heard") ping(m.source, m.text); });

// Remind on join; stop the listener on leave or tab close.
async function joined(tabId) {
  chrome.action.setBadgeText({ tabId, text: "ON?" });
  chrome.notifications.create("join", {
    type: "basic", iconUrl: "icons/icon128.png", title: "Meeting started",
    message: "Click the Name Ping icon, then 'Listen to audio'."
  });
}
async function left(tabId) {
  const { listener } = await chrome.storage.session.get("listener");
  if (!listener || listener.tabId !== tabId) return;
  await chrome.storage.session.remove("listener");
  chrome.windows.remove(listener.windowId).catch(() => {});
}
chrome.runtime.onMessage.addListener((m, sender) => {
  if (m.type === "joined") joined(sender.tab.id);
  if (m.type === "left") { chrome.action.setBadgeText({ tabId: sender.tab.id, text: "" }); left(sender.tab.id); }
});
chrome.tabs.onRemoved.addListener(left);

// First install: open a small setup window so the user can type their name.
chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === "install")
    chrome.windows.create({ url: "src/setup/setup.html", type: "popup", width: 480, height: 560 });
});
