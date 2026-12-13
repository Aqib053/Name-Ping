// Finds your names in text, tolerating how speech-to-text mishears them.
function editDistance(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++)
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}
// Sound-alike key: Aqib, Akib, Aakib, Aquib, Aqeeb all become "akab"; Varun, Warun, Varoon become "baran".
function soundKey(w) {
  return w.toLowerCase()
    .replace(/qu|ck|q|c/g, "k").replace(/ph/g, "f").replace(/x/g, "ks")
    .replace(/sh/g, "s").replace(/th/g, "t").replace(/[zj]/g, "s")      // Shiva/Siva, Zunita/Sunita
    .replace(/[vw]/g, "b")                                                // Varun/Warun/Barun
    .replace(/h/g, "").replace(/[aeiouy]+/g, "a").replace(/(.)\1+/g, "$1");
}
function sameName(word, name) {
  if (word === name) return true;
  if (name.length >= 5 && word[0] === name[0] && editDistance(word, name) <= 1) return true;   // same first letter, so Arun is not Varun
  const kw = soundKey(word), kn = soundKey(name);
  if (kn.length < 3) return false;                       // too short to match by sound
  return kw === kn || (kn.length >= 6 && kw[0] === kn[0] && editDistance(kw, kn) <= 1);
}
// Returns [{ word, ctx }] for every hit. ctx = the 3 words before it, used to tell repeats apart.
function findNames(text, names) {
  const words = text.toLowerCase().match(/\p{L}+/gu) || [];
  const list = names.split(",").map(n => n.trim().toLowerCase()).filter(Boolean);
  const hits = [];
  for (let i = 0; i < words.length; i++) {
    const pair = i + 1 < words.length ? words[i] + words[i + 1] : "";   // "a kib" -> "akib"
    let hit = list.some(n => sameName(words[i], n));
    let used = 1;
    if (!hit && pair && list.some(n => sameName(pair, n))) { hit = true; used = 2; }
    if (hit) { hits.push({ word: words.slice(i, i + used).join(" "), ctx: words.slice(Math.max(0, i - 3), i).join(" ") }); i += used - 1; }
  }
  return hits;
}
function countNames(text, names) { return findNames(text, names).length; }
if (typeof module !== "undefined") module.exports = { countNames, findNames };
