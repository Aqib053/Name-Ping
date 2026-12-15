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
// Loose key: consonants only, with look-alike sounds merged (b/p/v/w, d/t, g/k, m/n, s/z/j). Aqib, I kid, Akeep all become "kb"/"kd"-ish and compare by distance.
function skeleton(w) {
  return soundKey(w).replace(/a/g, "").replace(/[bp]/g, "b").replace(/[dt]/g, "d").replace(/[gk]/g, "k").replace(/[mn]/g, "n").replace(/(.)\1+/g, "$1");
}
function sameName(word, name) {
  if (word === name) return true;
  if (name.length >= 4 && word[0] === name[0] && editDistance(word, name) <= (name.length >= 7 ? 2 : 1)) return true;   // same first letter, so Arun is not Varun
  const kw = soundKey(word), kn = soundKey(name);
  if (kn.length < 3) return false;                       // too short to match by sound
  if (kw === kn) return true;
  if (kn.length >= 6 && kw[0] === kn[0] && editDistance(kw, kn) <= 1) return true;
  if (kn.length >= 6 && editDistance(kw, kn) <= 2) return true;
  // Last resort: consonant skeleton. Catches "Aqib" heard as "Akeep" or "I kid".
  const sw = skeleton(word), sn = skeleton(name);
  if (sn.length < 2 || sw.length < 2) return false;
  if (sw === sn) return word.length >= 3 && Math.abs(word.length - name.length) <= 3;
  return sn.length >= 4 && sw[0] === sn[0] && editDistance(sw, sn) <= 1 && Math.abs(word.length - name.length) <= 3;
}
// Returns [{ word, ctx }] for every hit. ctx = the 3 words before it, used to tell repeats apart.
function findNames(text, names) {
  const words = text.toLowerCase().match(/\p{L}+/gu) || [];
  const list = names.split(",").map(n => n.trim().toLowerCase()).filter(Boolean);
  const hits = [];
  for (let i = 0; i < words.length; i++) {
    let used = 0;
    for (let k = 1; k <= 3 && i + k <= words.length && !used; k++)        // "a kib" -> "akib", "i ke eb" -> "ikeeb"
      if (list.some(n => sameName(words.slice(i, i + k).join(""), n))) used = k;
    if (used) { hits.push({ word: words.slice(i, i + used).join(" "), ctx: words.slice(Math.max(0, i - 3), i).join(" ") }); i += used - 1; }
  }
  return hits;
}
function countNames(text, names) { return findNames(text, names).length; }
if (typeof module !== "undefined") module.exports = { countNames, findNames };
