// Counts how often any of your names appears in a piece of text.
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
function countNames(text, names) {
  const words = text.toLowerCase().match(/\p{L}+/gu) || [];
  const list = names.split(",").map(n => n.trim().toLowerCase()).filter(Boolean);
  // Names of 5+ letters allow one wrong letter; short names must match exactly.
  return words.filter(w => list.some(n => w === n || (n.length >= 5 && editDistance(w, n) <= 1))).length;
}
if (typeof module !== "undefined") module.exports = { countNames };
