// Quote of the day, weak-keys practice, keyboard heatmap, streak calendar
let misses = {};
function noteMiss(ch) {
  const k = String(ch).toLowerCase();
  if (/^[a-z]$/.test(k)) misses[k] = (misses[k] || 0) + 1;
}

// Quote of the day: picked from your calendar date, so everyone gets the same one that day
QUOTE_LENGTHS.daily = [0, 999];
const randomQuote = pickQuote;
pickQuote = (length) => {
  if (length !== "daily") return randomQuote(length);
  const d = new Date();
  const q = QUOTES[(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000) % QUOTES.length];
  const words = q.text.split(" ");
  words.author = q.author;
  return words;
};

const allRecords = () => (CLOUD ? cloudRecords : readArray(RESULTS_KEY)).filter((r) => r && (CLOUD || r.user === user) && r.date);

// Total misses per letter, always recalculated from saved tests
function missTotals() {
  const total = {};
  allRecords().forEach((r) => Object.entries(r.misses || {}).forEach(([k, n]) => {
    if (/^[a-z]$/.test(k) && Number.isFinite(n)) total[k] = (total[k] || 0) + n;
  }));
  return total;
}

function practiceWords() {
  const weak = Object.entries(missTotals()).sort((a, b) => b[1] - a[1]).slice(0, 5).map((e) => e[0]);
  const pool = [...new Set(WORDS.concat(QUOTES.flatMap((q) => q.text.split(" "))))];
  const hard = pool.filter((w) => weak.some((k) => w.includes(k)));
  const list = hard.length > 1 ? hard : pool;
  const out = [];
  while (out.length < 25) {
    const w = list[Math.floor(Math.random() * list.length)];
    if (w !== out[out.length - 1]) out.push(w);
  }
  return out;
}

const dayKey = (d) => d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate();

function drawExtras() {
  const total = missTotals();
  const max = Math.max(1, ...Object.values(total));
  $("heatmap").innerHTML = ["qwertyuiop", "asdfghjkl", "zxcvbnm"].map((row) => "<div>" + [...row].map((k) =>
    '<span title="' + (total[k] || 0) + ' misses" style="background:color-mix(in srgb, var(--wrong) ' +
    Math.round(((total[k] || 0) / max) * 70) + '%, var(--chip))">' + k + "</span>").join("") + "</div>").join("");

  const count = {};
  allRecords().forEach((r) => { const k = dayKey(new Date(r.date)); count[k] = (count[k] || 0) + 1; });
  const today = new Date();
  const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - today.getDay() - 25 * 7);
  let cells = "";
  while (d <= today) {
    const n = count[dayKey(d)] || 0;
    cells += '<i title="' + d.toLocaleDateString() + ": " + n + ' tests" style="background:' +
      (n ? "color-mix(in srgb, var(--accent) " + Math.min(100, 25 + n * 15) + "%, var(--chip))" : "var(--chip)") + '"></i>';
    d.setDate(d.getDate() + 1);
  }
  $("calendar").innerHTML = cells;
}

const baseMarkQuote = markQuote;
markQuote = () => {
  baseMarkQuote();
  $("practice-btn").classList.toggle("active", mode.type === "practice");
};

function initExtras() {
  $("practice-btn").addEventListener("click", (e) => {
    mode = { type: "practice", value: 25 };
    markMode();
    e.currentTarget.blur();
    newTest();
  });
}
