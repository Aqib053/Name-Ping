async function note(tabId, text) {
  if (!tabId) {
    const { listener } = await chrome.storage.session.get("listener");
    tabId = listener?.tabId;
  }
  if (!tabId) tabId = (await chrome.tabs.query({ url: "https://meet.google.com/*", active: true }))[0]?.id;
  if (tabId) chrome.tabs.sendMessage(tabId, { type: "note", text }).catch(() => {});
}
const SNOOZE_MS = 2 * 60 * 1000;
chrome.notifications.onButtonClicked.addListener((id, i) => {
  if (i === 0) { chrome.storage.session.set({ snoozeUntil: Date.now() + SNOOZE_MS }); chrome.notifications.clear(id); }
});
async function ping(source, text, tabId) {
  try { await doPing(source, text, tabId); }
  catch (e) { note(tabId, "error: " + e.message); }
}
async function doPing(source, text, tabId) {
  // "Yes, I'm here" silences alerts for 2 minutes. Test pings always go through.
  const { snoozeUntil = 0 } = await chrome.storage.session.get("snoozeUntil");
  if (source !== "test" && Date.now() < snoozeUntil) {
    return note(tabId, "skipped, quiet for " + Math.ceil((snoozeUntil - Date.now()) / 1000) + "s (you pressed Yes)");
  }
  // One alert per 3 seconds, so captions and audio do not both ring.
  const { lastPing = 0 } = await chrome.storage.session.get("lastPing");
  if (Date.now() - lastPing < 3000) return note(tabId, "skipped, another alert just rang");
  await chrome.storage.session.set({ lastPing: Date.now() });
  chrome.notifications.create({
    type: "basic", iconUrl: chrome.runtime.getURL("icons/icon128.png"), priority: 2, requireInteraction: true,
    title: "Someone said your name (" + source + ")", message: text,
    buttons: [{ title: "Yes, I'm here (quiet for 2 min)" }]
  }).catch(() => {});   // never let a notification problem stop the beep
  askOnTab(tabId);
  if (await chrome.offscreen.hasDocument()) chrome.runtime.sendMessage({ type: "beep" });
  else await chrome.offscreen.createDocument({ url: "src/sound/sound.html", reasons: ["AUDIO_PLAYBACK"], justification: "Play alert sound" });
}
// Ask on the meeting tab: "Are you listening?"
async function askOnTab(tabId) {
  if (!tabId) {
    const { listener } = await chrome.storage.session.get("listener");
    tabId = listener?.tabId;
  }
  if (!tabId) tabId = (await chrome.tabs.query({ url: "https://meet.google.com/*", active: true }))[0]?.id;
  if (!tabId) return note(null, "banner not shown: no Meet tab found");
  chrome.tabs.sendMessage(tabId, { type: "ask" }).then(
    r => note(tabId, r?.shown ? "rang, banner shown" : "rang, banner not shown"),
    e => note(tabId, "rang, banner failed: " + e.message));
}
chrome.runtime.onMessage.addListener((m, sender) => {
  if (m.type === "heard") ping(m.source, m.text, m.tabId ?? sender.tab?.id);   // audio alerts come from the helper window, so the message names the Meet tab
  if (m.type === "snooze") chrome.storage.session.set({ snoozeUntil: Date.now() + SNOOZE_MS });
});

// Remind on join; stop the listener on leave or tab close.
async function joined(tabId) {
  chrome.action.setBadgeText({ tabId, text: "ON?" });
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function listenerPages(tabId) {
  const pages = await chrome.tabs.query({ url: chrome.runtime.getURL("src/listener/*") });
  return pages.filter(p => new URL(p.url).searchParams.get("tab") === String(tabId));
}
async function isCaptured(tabId) {
  const infos = await chrome.tabCapture.getCapturedTabs().catch(() => []);
  return infos.some(i => i.tabId === tabId && (i.status === "active" || i.status === "pending"));
}
// Close every listener window for this Meet tab (also finds ones the stored record lost).
async function closeListeners(tabId) {
  const { listener } = await chrome.storage.session.get("listener");
  if (listener?.tabId === tabId) {
    await chrome.storage.session.remove("listener");
    await chrome.windows.remove(listener.windowId).catch(() => {});
  }
  for (const p of await listenerPages(tabId)) await chrome.windows.remove(p.windowId).catch(() => {});
}
const left = closeListeners;

// Keyboard shortcut: Chrome treats it like a click on the icon, so tab capture is allowed.
chrome.commands.onCommand.addListener(async cmd => {
  if (cmd !== "start-listening") return;
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  try {
    if (!tab || !/^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}/.test(tab.url || "")) throw new Error("Open your Google Meet call first.");
    await startListening(tab.id);
    chrome.action.openPopup().catch(() => {});      // show Listening and Stop
  } catch (e) {
    chrome.notifications.create({ type: "basic", iconUrl: chrome.runtime.getURL("icons/icon128.png"), title: "Name Ping", message: e.message }).catch(() => {});
  }
});

// Start listening to a Meet tab. Used by the popup button and by the banner on the page.
async function startListening(tabId) {
  const { names = "" } = await chrome.storage.local.get("names");
  if (!names.trim()) throw new Error("Add your name in the Name Ping popup first.");
  // Already listening to this tab? Keep that one, never open a second window.
  const pages = await listenerPages(tabId);
  if (pages.length === 1 && await isCaptured(tabId)) {
    await chrome.storage.session.set({ listener: { tabId, windowId: pages[0].windowId } });
    return;
  }
  await closeListeners(tabId);                         // clear failed or duplicate windows
  for (let i = 0; i < 10 && await isCaptured(tabId); i++) await sleep(300);   // let Chrome release the tab audio
  if (await isCaptured(tabId)) throw new Error("An old capture still holds this tab. Refresh the Meet tab (Cmd+R) and try again.");
  let id;
  try { id = await chrome.tabCapture.getMediaStreamId({ targetTabId: tabId }); }
  catch (e) { throw new Error(/invoked/i.test(e.message) ? "Click the Name Ping icon once, then press Start listening." : "Chrome would not capture this tab: " + e.message); }
  const win = await chrome.windows.create({
    url: "src/listener/listener.html?id=" + id + "&tab=" + tabId,
    type: "popup", width: 380, height: 300, focused: false   // stay on the meeting
  });
  await chrome.storage.session.set({ listener: { tabId, windowId: win.id } });
  chrome.action.setBadgeText({ tabId, text: "" });
}
chrome.runtime.onMessage.addListener((m, sender, reply) => {
  if (m.type === "newStreamId") {
    chrome.tabCapture.getMediaStreamId({ targetTabId: m.tabId }).then(id => reply({ id }), e => reply({ error: e.message }));
    return true;
  }
  if (m.type === "stop") { closeListeners(sender.tab.id); return; }
  if (m.type === "wantStart") { chrome.storage.session.set({ wantStart: Date.now() }); return; }
  if (m.type === "start") {
    startListening(m.tabId ?? sender.tab?.id).then(() => reply({ ok: true }), e => reply({ ok: false, error: e.message }));
    return true;
  }
  if (m.type === "openPopup") {
    chrome.action.openPopup().then(() => reply({ ok: true }), () => reply({ ok: false }));
    return true;
  }
  if (m.type === "status") {
    chrome.storage.session.get("listener").then(({ listener }) => {
      if (listener) chrome.tabs.sendMessage(listener.tabId, m).catch(() => {});
    });
    return;
  }
  if (m.type === "joined") joined(sender.tab.id);
  if (m.type === "left") { chrome.action.setBadgeText({ tabId: sender.tab.id, text: "" }); left(sender.tab.id); }
});
chrome.tabs.onRemoved.addListener(left);

// First install: open a small setup window so the user can type their name.
chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  // After a reload, Meet tabs that are already open keep an orphaned old script. Give them fresh ones.
  for (const tab of await chrome.tabs.query({ url: "https://meet.google.com/*" })) {
    chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["src/lib/matcher.js", "src/content/content.js"] }).catch(() => {});
  }
  if (reason === "install")
    chrome.windows.create({ url: "src/setup/setup.html", type: "popup", width: 480, height: 560 });
});
