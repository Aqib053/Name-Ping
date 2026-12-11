const $ = id => document.getElementById(id);
const clean = s => [...new Set(s.split(",").map(n => n.trim()).filter(Boolean))].join(", ");
chrome.storage.local.get("names").then(d => ($("names").value = d.names || ""));
async function done() {
  const names = clean($("names").value);
  if (!names) { $("msg").textContent = "Type at least one name."; return; }
  await chrome.storage.local.set({ names });
  window.close();   // works when opened as the small window after install
  $("msg").textContent = "Saved. You can close this tab.";   // reached only when opened as a normal tab
}
$("done").onclick = done;
$("names").addEventListener("keydown", e => { if (e.key === "Enter") done(); });
