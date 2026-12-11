const $ = id => document.getElementById(id);
let savedTimer;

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
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.url?.startsWith("https://meet.google.com/")) throw new Error("Open your Google Meet tab first, then click here.");
    const id = await chrome.tabCapture.getMediaStreamId({ targetTabId: tab.id });
    const win = await chrome.windows.create({ url: "src/listener/listener.html?id=" + id + "&tab=" + tab.id, type: "popup", width: 380, height: 300 });
    await chrome.storage.session.set({ listener: { tabId: tab.id, windowId: win.id } });
    chrome.action.setBadgeText({ tabId: tab.id, text: "" });
    window.close();                                  // started: get out of the way
  } catch (e) { $("msg").textContent = e.message; }
};

refresh();
