const $ = id => document.getElementById(id);
chrome.storage.local.get("names").then(d => ($("names").value = d.names || ""));
const save = () => chrome.storage.local.set({ names: $("names").value });
$("save").onclick = async () => { await save(); $("msg").textContent = "Saved"; };
$("test").onclick = () => chrome.runtime.sendMessage({ type: "heard", source: "test", text: "Test alert" });
$("listen").onclick = async () => {
  try {
    await save();
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab.url?.startsWith("https://meet.google.com/")) throw new Error("Open your Google Meet tab first.");
    const { listener } = await chrome.storage.session.get("listener");
    if (listener) await chrome.windows.remove(listener.windowId).catch(() => {});
    const id = await chrome.tabCapture.getMediaStreamId({ targetTabId: tab.id });
    const win = await chrome.windows.create({ url: "listener.html?id=" + id, type: "popup", width: 380, height: 300 });
    await chrome.storage.session.set({ listener: { tabId: tab.id, windowId: win.id } });
    chrome.action.setBadgeText({ tabId: tab.id, text: "" });
  } catch (e) { $("msg").textContent = e.message; }
};
