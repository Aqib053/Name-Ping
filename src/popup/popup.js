const $ = id => document.getElementById(id);
let savedTimer;

// Audio comes from the Meet tab's own sound, played into a small helper window.
// Chrome only allows that after this popup is opened by a click, so Start lives here.
async function meetTab() {
  const tabs = await chrome.tabs.query({ url: "https://meet.google.com/*" });
  const inCall = t => /^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}/.test(t.url || "");
  return tabs.find(t => t.active && inCall(t)) || tabs.find(inCall) || null;
}
async function getListener() {
  const { listener } = await chrome.storage.session.get("listener");
  if (!listener) return null;
  try { await chrome.windows.get(listener.windowId); return listener; }
  catch { await chrome.storage.session.remove("listener"); return null; }   // window was closed by hand
}

async function refresh() {
  const on = !!(await getListener());
  $("status").className = "status " + (on ? "on" : "off");
  $("statusText").textContent = on ? "Listening to this meeting" : "Not listening";
  $("listen").textContent = on ? "Stop listening" : "Start listening";
  $("listen").classList.toggle("stop", on);
}

async function save() {
  const names = [...new Set($("names").value.split(",").map(n => n.trim()).filter(Boolean))].join(", ");
  await chrome.storage.local.set({ names });
  $("saved").textContent = "Saved ✓";
  clearTimeout(savedTimer);
  savedTimer = setTimeout(() => ($("saved").textContent = ""), 1500);
}

chrome.storage.local.get("names").then(d => ($("names").value = d.names || ""));
$("names").addEventListener("input", () => { clearTimeout($("names")._t); $("names")._t = setTimeout(save, 400); });
$("test").onclick = () => chrome.runtime.sendMessage({ type: "heard", source: "test", text: "Test alert" });

$("listen").onclick = async () => {
  $("msg").textContent = "";
  try {
    const current = await getListener();
    if (current) {                                   // stop
      await chrome.storage.session.remove("listener");
      await chrome.windows.remove(current.windowId).catch(() => {});
      return refresh();
    }
    if (!$("names").value.trim()) throw new Error("Add at least one name first.");
    await save();
    const tab = await meetTab();
    if (!tab) throw new Error("Open your Google Meet call first, then click here.");
    const r = await chrome.runtime.sendMessage({ type: "start", tabId: tab.id });
    if (!r?.ok) throw new Error(r?.error || "Could not start listening.");
    await refresh();                                 // stay open: shows Listening and Stop
  } catch (e) { $("msg").textContent = e.message; }
};

refresh().then(async () => {
  // The banner's Start listening asks for this: opening the popup by a click is what lets Chrome capture the tab.
  const { wantStart = 0 } = await chrome.storage.session.get("wantStart");
  await chrome.storage.session.remove("wantStart");
  if (Date.now() - wantStart < 90000 && !(await getListener())) $("listen").click();
});
