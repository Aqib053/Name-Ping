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

async function refresh() {
  const on = !!(await ask("inPageStatus").catch(() => null))?.on;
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
    const status = await ask("inPageStatus");
    if (status?.on) { await ask("stopInPage"); return refresh(); }
    if (!$("names").value.trim()) throw new Error("Add at least one name first.");
    await save();
    const r = await ask("startInPage");
    if (!r?.ok) throw new Error(r?.error || "Could not start listening.");
    await refresh();                                 // stay open: shows Listening and Stop
  } catch (e) { $("msg").textContent = e.message; }
};

refresh();
