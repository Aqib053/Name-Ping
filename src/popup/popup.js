const $ = id => document.getElementById(id);
let savedTimer;

// Listening now runs inside the Meet page, so the popup just asks that tab.
async function meetTab() {
  const tabs = await chrome.tabs.query({ url: "https://meet.google.com/*" });
  const inCall = t => /^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}/.test(t.url || "");
  return tabs.find(t => t.active && inCall(t)) || tabs.find(inCall) || null;
}
async function ask(type) {
  const tab = await meetTab();
  if (!tab) throw new Error("Open your Google Meet call first, then click here.");
  try { return await chrome.tabs.sendMessage(tab.id, { type }); }
  catch { throw new Error("Refresh the Meet tab (Cmd+R) and try again."); }
}

// The older way: capture the tab's own audio in a small helper window. It needs this popup click (Chrome's rule).
async function tabListener() {
  const { listener } = await chrome.storage.session.get("listener");
  if (!listener) return null;
  try { await chrome.windows.get(listener.windowId); return listener; }
  catch { await chrome.storage.session.remove("listener"); return null; }
}

async function refresh() {
  const on = !!(await ask("inPageStatus").catch(() => null))?.on || !!(await tabListener());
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
    const status = await ask("inPageStatus").catch(() => null);
    const tabOn = await tabListener();
    if (status?.on || tabOn) {                       // stop whichever one is running
      if (status?.on) await ask("stopInPage");
      if (tabOn) { await chrome.storage.session.remove("listener"); await chrome.windows.remove(tabOn.windowId).catch(() => {}); }
      return refresh();
    }
    if (!$("names").value.trim()) throw new Error("Add at least one name first.");
    await save();
    const r = await ask("startInPage");
    if (!r?.ok) throw new Error(r?.error || "Could not start listening.");
    await refresh();                                 // stay open: shows Listening and Stop
  } catch (e) { $("msg").textContent = e.message; }
};

$("tab").onclick = async () => {
  $("msg").textContent = "";
  try {
    if (!$("names").value.trim()) throw new Error("Add at least one name first.");
    await save();
    const tab = await meetTab();
    if (!tab) throw new Error("Open your Google Meet call first, then click here.");
    await ask("stopInPage").catch(() => {});         // never run both at once
    const r = await chrome.runtime.sendMessage({ type: "start", tabId: tab.id });
    if (!r?.ok) throw new Error(r?.error || "Could not start tab audio.");
    await refresh();
  } catch (e) { $("msg").textContent = e.message; }
};

refresh();
