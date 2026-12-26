// ===== Word list: the 100 most common English words, all lowercase =====
const WORDS = ("the be to of and a in that have i it for not on with he as you do at this but his by from " +
  "they we say her she or an will my one all would there their what so up out if about who get which go " +
  "me when make can like time no just him know take people into year your good some could them see other " +
  "than then now look only come its over think also back after use two how our work first well way even " +
  "new want because any these give day most us").split(" ");

// ===== Storage helpers (every read and write is wrapped so it can never crash the app) =====
const USERS_KEY = "justtype-users";
const CURRENT_KEY = "justtype-current";
const RESULTS_KEY = "justtype-results";
const THEME_KEY = "justtype-theme";
const SOUND_KEY = "justtype-sound";
const MODE_KEY = "justtype-mode";
const LANG_KEY = "justtype-lang";
const LANGS = { python: "python", java: "java", c: "c", cpp: "c++", javascript: "javascript" };

const $ = (id) => document.getElementById(id);
const round2 = (n) => Math.round(n * 100) / 100;

function readArray(key) {
  try {
    const data = JSON.parse(localStorage.getItem(key));
    return Array.isArray(data) ? data : [];
  } catch (error) {
    return [];
  }
}
function writeJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (error) { return false; }
}
function getItem(key) {
  try { return localStorage.getItem(key); } catch (error) { return null; }
}
function setItem(key, value) {
  try { localStorage.setItem(key, value); } catch (error) { /* ignore */ }
}

const textBox = $("text");
const stage = $("stage");
const caret = $("caret");
const statusBox = $("status");
const hintBox = $("hint");
const resultBox = $("result");
const modeButtons = document.querySelectorAll("#modes button[data-type]");

// ===== Theme (light / dark) =====
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  $("theme-btn").textContent = theme === "dark" ? "light mode" : "dark mode";
  setItem(THEME_KEY, theme);
}
// Switching theme: the new colours spread out from the button like a ripple (browsers without support just switch)
function switchTheme(next, button) {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!document.startViewTransition || still || !button.getBoundingClientRect) { applyTheme(next); return; }
  const r = button.getBoundingClientRect();
  const x = r.left + r.width / 2;
  const y = r.top + r.height / 2;
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  const transition = document.startViewTransition(() => applyTheme(next));
  transition.ready.then(() => document.documentElement.animate(
    { clipPath: ["circle(0px at " + x + "px " + y + "px)", "circle(" + radius + "px at " + x + "px " + y + "px)"] },
    { duration: 650, easing: "ease-in-out", pseudoElement: "::view-transition-new(root)" }
  )).catch(() => {});
}
$("theme-btn").addEventListener("click", (event) => {
  switchTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark", event.currentTarget);
  event.currentTarget.blur();
});
applyTheme(getItem(THEME_KEY) || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));

// ===== Keyboard sound: a synthesized "click" plus a low "thock" =====
let soundOn = getItem(SOUND_KEY) === "on";
let audioCtx = null;
let noise = null;

function showSoundState() {
  const button = $("sound-btn");
  button.textContent = soundOn ? "sound: on" : "sound: off";
  button.classList.toggle("on", soundOn);
  button.setAttribute("aria-pressed", soundOn);
}

function playClick(deep) {
  if (!soundOn) return;
  try {
    if (!audioCtx) {
      audioCtx = new AudioContext();
      noise = audioCtx.createBuffer(1, Math.floor(audioCtx.sampleRate * 0.05), audioCtx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (audioCtx.state === "suspended") audioCtx.resume();
    const t = audioCtx.currentTime;
    const jitter = 0.9 + Math.random() * 0.2; // every key sounds a little different

    const click = audioCtx.createBufferSource();
    click.buffer = noise;
    const filter = audioCtx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = (deep ? 1800 : 3000) * jitter;
    filter.Q.value = 1.1;
    const clickGain = audioCtx.createGain();
    clickGain.gain.setValueAtTime(0.5, t);
    clickGain.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
    click.connect(filter);
    filter.connect(clickGain);
    clickGain.connect(audioCtx.destination);
    click.start(t);

    const osc = audioCtx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime((deep ? 120 : 180) * jitter, t);
    osc.frequency.exponentialRampToValueAtTime(55, t + 0.09);
    const thump = audioCtx.createGain();
    thump.gain.setValueAtTime(0.4, t);
    thump.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    osc.connect(thump);
    thump.connect(audioCtx.destination);
    osc.start(t);
    osc.stop(t + 0.11);
  } catch (error) { /* sound is optional, never break typing */ }
}

$("sound-btn").addEventListener("click", (event) => {
  soundOn = !soundOn;
  setItem(SOUND_KEY, soundOn ? "on" : "off");
  showSoundState();
  playClick(false); // a sample so you can hear it
  event.currentTarget.blur();
});

// ===== Accounts =====
// With a Firebase config in firebase-config.js: real accounts (username + password) and stats saved online.
// Without it: profiles saved in this browser only.
const FB = window.JUSTTYPE_FIREBASE;
const CLOUD = typeof firebase !== "undefined" && !!FB && !!FB.apiKey;
let fbAuth = null, db = null, uid = null;
let cloudRecords = [];
let statsLoadFailed = false;
if (CLOUD) {
  firebase.initializeApp(FB);
  fbAuth = firebase.auth();
  db = firebase.firestore();
}

let user = null;
let loginMode = "create"; // "create" or "login"
let busy = false;

const allUsers = () => readArray(USERS_KEY).filter((u) => typeof u === "string");

function renderUser() {
  const button = $("user-btn");
  button.innerHTML = "";
  button.hidden = !user;
  if (!user) return;
  const avatar = document.createElement("span");
  avatar.className = "avatar";
  avatar.textContent = user[0].toUpperCase();
  button.append(avatar, user);
}

// --- Browser-only profiles (used when accounts are not set up) ---
function setCurrent(name) {
  user = name;
  setItem(CURRENT_KEY, name);
  renderUser();
  newTest();
}

function createUser(name) {
  if (!/^\w{3,16}$/.test(name)) return "Use 3 to 16 letters, numbers or underscores.";
  if (allUsers().some((u) => u.toLowerCase() === name.toLowerCase())) return "That username is already taken.";
  if (!writeJSON(USERS_KEY, [...allUsers(), name])) return "Could not save: your browser is blocking storage.";
  setCurrent(name);
  return "";
}

function loginUser(name) {
  const found = allUsers().find((u) => u.toLowerCase() === name.toLowerCase());
  if (!found) return "No profile with that name yet. Create it instead.";
  setCurrent(found);
  return "";
}

// --- Real accounts (Firebase). The username becomes a hidden email, so Firebase itself keeps names unique ---
const emailFor = (name) => name + "@justtype.app";

function cloudError(error) {
  const code = error && error.code;
  if (code === "auth/email-already-in-use") return "That username is already taken.";
  if (code === "auth/weak-password") return "Use a password with at least 6 characters.";
  if (["auth/invalid-credential", "auth/wrong-password", "auth/user-not-found", "auth/invalid-login-credentials"].includes(code)) {
    return "Wrong username or password.";
  }
  if (code === "auth/too-many-requests") return "Too many attempts. Wait a moment and try again.";
  if (code === "auth/network-request-failed") return "No connection. Check your internet.";
  return "Something went wrong. Please try again.";
}

async function cloudAuth(action, name, password) {
  if (!/^[a-z0-9_]{3,16}$/.test(name)) return "Use 3 to 16 lowercase letters, numbers or underscores.";
  if (action !== "login" && password.length < 6) return "Use a password with at least 6 characters.";
  try {
    if (action === "login") await fbAuth.signInWithEmailAndPassword(emailFor(name), password);
    else await fbAuth.createUserWithEmailAndPassword(emailFor(name), password);
    return "";
  } catch (error) {
    return cloudError(error);
  }
}

async function loadCloudRecords() {
  try {
    const snapshot = await db.collection("results").where("uid", "==", uid).get();
    cloudRecords = snapshot.docs.map((d) => d.data()).sort((a, b) => String(a.date).localeCompare(String(b.date)));
    return true;
  } catch (error) {
    cloudRecords = [];
    return false;
  }
}

if (CLOUD) {
  // Runs on page load (stays logged in) and after every log in or log out
  fbAuth.onAuthStateChanged(async (account) => {
    if (account) {
      uid = account.uid;
      const isGoogle = account.providerData.some((p) => p.providerId === "google.com");
      user = (isGoogle && account.displayName ? account.displayName : account.email.split("@")[0]).slice(0, 16);
      statsLoadFailed = !(await Promise.race([loadCloudRecords(), new Promise((done) => setTimeout(() => done(false), 4000))])); // never wait on slow stats
      renderUser();
      newTest();
      document.body.classList.remove("loading");
      if ($("login").open) $("login").close();
    } else {
      uid = null;
      user = null;
      cloudRecords = [];
      renderUser();
      newTest();
      document.body.classList.remove("loading");
      openLogin();
    }
  });
}

// --- The login popup ---
function setLoginMode(mode) {
  loginMode = mode;
  $("tab-create").classList.toggle("active", mode === "create");
  $("tab-login").classList.toggle("active", mode === "login");
  $("login-submit").textContent = mode === "login" ? "Log in" : "Create account";
  $("login-pass").autocomplete = mode === "login" ? "current-password" : "new-password";
  $("login-error").textContent = "";
}

function openLogin() {
  $("login-error").textContent = "";
  $("login-name").value = "";
  $("login-pass").value = "";
  if (!$("login").open) $("login").showModal();
  $("login-name").focus();
}

async function submitLogin() {
  if (busy) return;
  const raw = $("login-name").value.trim();
  const name = CLOUD ? raw.toLowerCase() : raw;
  busy = true;
  $("login-submit").disabled = true;
  $("login-error").textContent = "";
  const error = CLOUD
    ? await cloudAuth(loginMode, name, $("login-pass").value)
    : (loginMode === "login" ? loginUser(name) : createUser(name));
  $("login-error").textContent = error;
  busy = false;
  $("login-submit").disabled = false;
  if (!error && !CLOUD) $("login").close(); // with accounts, the sign-in listener closes it
}

$("login-form").addEventListener("submit", (event) => { event.preventDefault(); submitLogin(); });
$("tab-create").addEventListener("click", () => setLoginMode("create"));
$("tab-login").addEventListener("click", () => setLoginMode("login"));
if (CLOUD) {
  $("google-btn").hidden = false;
  $("google-btn").addEventListener("click", async () => {
    $("login-error").textContent = "";
    try {
      await fbAuth.signInWithPopup(new firebase.auth.GoogleAuthProvider());
    } catch (error) {
      const code = error && error.code;
      if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") return;
      $("login-error").textContent =
        code === "auth/unauthorized-domain" ? "This website is not allowed for Google sign-in yet (see setup steps)." :
        code === "auth/popup-blocked" ? "Your browser blocked the Google popup. Allow popups and try again." :
        code === "auth/operation-not-allowed" ? "Google sign-in is not turned on in Firebase yet." : cloudError(error);
    }
  });
}
$("login").addEventListener("cancel", (event) => { if (!user) event.preventDefault(); }); // login is required

// ===== Stats (always calculated from the saved list of tests) =====
function userRecords() {
  return (CLOUD ? cloudRecords : readArray(RESULTS_KEY)).filter((r) =>
    r && (CLOUD || r.user === user) && (r.mode === "time" || r.mode === "words") &&
    [r.wpm, r.rawWpm, r.accuracy, r.seconds, r.wordsTyped, r.target].every((n) => Number.isFinite(n)));
}

// Code tests are kept apart from word tests: speeds are not comparable
function codeRecords() {
  return (CLOUD ? cloudRecords : readArray(RESULTS_KEY)).filter((r) =>
    r && (CLOUD || r.user === user) && r.mode === "code" && LANGS[r.target] &&
    [r.wpm, r.rawWpm, r.accuracy, r.seconds, r.wordsTyped].every((n) => Number.isFinite(n)));
}

function codeRows() {
  const rows = {};
  codeRecords().forEach((r) => {
    const row = rows[r.target] = rows[r.target] || { tests: 0, best: 0, total: 0 };
    row.tests++;
    row.best = Math.max(row.best, r.wpm);
    row.total += r.wpm;
  });
  const one = (n) => Math.round(n * 10) / 10;
  return Object.keys(rows).map((k) => "<tr><td>" + LANGS[k] + "</td><td>" + rows[k].tests + "</td><td>" + one(rows[k].best) +
    "</td><td>" + one(rows[k].total / rows[k].tests) + "</td></tr>").join("");
}

function computeStats(records) {
  const sum = (key) => records.reduce((total, r) => total + r[key], 0);
  const avg = (key) => (records.length ? sum(key) / records.length : null);
  return {
    tests: records.length,
    words: sum("wordsTyped"),
    seconds: sum("seconds"),
    best: records.length ? Math.max(...records.map((r) => r.wpm)) : null,
    avgWpm: avg("wpm"),
    avgRaw: avg("rawWpm"),
    avgAcc: avg("accuracy")
  };
}

function fmtTime(total) {
  const sec = Math.round(total);
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return (h ? h + "h " : "") + (h || m ? m + "m " : "") + (sec % 60) + "s";
}

// Days in a row with at least one test (today may still be empty if yesterday had one)
function streakDays(records) {
  const key = (d) => d.getFullYear() + "-" + d.getMonth() + "-" + d.getDate();
  const days = new Set(records.map((r) => key(new Date(r.date))));
  const d = new Date();
  if (!days.has(key(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (days.has(key(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

function openStats() {
  const records = userRecords();
  const s = computeStats(records);
  const one = (n) => (n === null ? "—" : Math.round(n * 10) / 10);
  const items = [
    ["tests completed", s.tests],
    ["words typed", s.words],
    ["highest wpm", one(s.best)],
    ["average wpm", one(s.avgWpm)],
    ["average raw wpm", one(s.avgRaw)],
    ["average accuracy", s.avgAcc === null ? "—" : one(s.avgAcc) + "%"],
    ["time typing", fmtTime(s.seconds)],
    ["day streak", streakDays(allRecords())]
  ];
  $("stats-title").textContent = user + "'s stats" + (statsLoadFailed ? " (some saved tests could not be loaded)" : "");
  $("stats-grid").innerHTML = items.map((i) => "<div><dt>" + i[0] + "</dt><dd>" + i[1] + "</dd></div>").join("");
  const best = {};
  records.forEach((r) => {
    const k = (r.mode === "time" ? r.target + "s" : r.target + " words") + (r.caps ? " Aa" : "") + (r.punct ? " ,." : "");
    best[k] = Math.max(best[k] || 0, r.wpm);
  });
  $("stats-best").innerHTML = Object.keys(best).length
    ? Object.entries(best).map(([k, v]) => "<span><b>" + Math.round(v) + "</b> " + k + "</span>").join("") : "<span>no tests yet</span>";
  drawGraph(records.slice(-100).map((r) => ({ wpm: r.wpm })), "stats-graph");
  $("quote-best").innerHTML = quoteRows();
  drawExtras();
  const recent = records.slice(-8).reverse();
  $("stats-rows").innerHTML = recent.length
    ? recent.map((r) => "<tr><td>" + new Date(r.date).toLocaleDateString() + "</td><td>" +
        (r.mode === "time" ? r.target + "s" : r.target + " words") + (r.caps ? " Aa" : "") + (r.punct ? " ,." : "") + "</td><td>" + r.wpm + "</td><td>" +
        r.rawWpm + "</td><td>" + r.accuracy + "%</td></tr>").join("")
    : '<tr><td colspan="5">No tests yet. Finish one to see it here.</td></tr>';
  $("code-rows").innerHTML = codeRows() || '<tr><td colspan="4">No code tests yet.</td></tr>';
  $("stats").showModal();
}

$("user-btn").addEventListener("click", openStats);
$("stats-close").addEventListener("click", () => $("stats").close());
$("logout").addEventListener("click", () => {
  $("stats").close();
  if (CLOUD) { fbAuth.signOut(); return; } // the sign-in listener shows the login popup
  user = null;
  setItem(CURRENT_KEY, "");
  renderUser();
  newTest();
  openLogin();
});

// ===== Options: capitals and punctuation =====
const OPTS_KEY = "justtype-opts";
let opts = { caps: false, punct: false };
try { const s = JSON.parse(getItem(OPTS_KEY)); opts = { caps: !!s.caps, punct: !!s.punct }; } catch (error) { /* keep defaults */ }
function markOpts() {
  $("opt-caps").classList.toggle("active", opts.caps);
  $("opt-punct").classList.toggle("active", opts.punct);
}
["caps", "punct"].forEach((key) => $("opt-" + key).addEventListener("click", (event) => {
  opts[key] = !opts[key];
  setItem(OPTS_KEY, JSON.stringify(opts));
  markOpts();
  event.currentTarget.blur();
  newTest();
}));

// ===== Settings: accent colour, font size, caret style, live wpm =====
const SETTINGS_KEY = "justtype-settings";
const CHOICES = { accent: ["blue", "green", "purple", "orange"], size: ["small", "medium", "large"], caret: ["line", "block", "underline"] };
let settings = { accent: "blue", size: "medium", caret: "line", live: false };
try {
  const saved = JSON.parse(getItem(SETTINGS_KEY));
  for (const key in CHOICES) if (CHOICES[key].includes(saved[key])) settings[key] = saved[key];
  settings.live = saved.live === true;
} catch (error) { /* keep the defaults */ }
function applySettings() {
  const root = document.documentElement;
  root.dataset.accent = settings.accent;
  root.dataset.size = settings.size;
  root.dataset.caret = settings.caret;
  document.querySelectorAll("#settings .chips").forEach((group) => {
    const key = group.dataset.setting;
    const current = key === "live" ? (settings.live ? "on" : "off") : settings[key];
    group.querySelectorAll("button").forEach((b) => b.classList.toggle("active", b.dataset.v === current));
  });
}
document.querySelectorAll("#settings .chips button").forEach((button) => button.addEventListener("click", () => {
  const key = button.parentElement.dataset.setting;
  if (key === "live") settings.live = button.dataset.v === "on"; else settings[key] = button.dataset.v;
  setItem(SETTINGS_KEY, JSON.stringify(settings));
  applySettings();
  window.dispatchEvent(new Event("resize")); // re-measure the caret after a size change
}));
$("settings-btn").addEventListener("click", (event) => { $("settings").showModal(); event.currentTarget.blur(); });
$("settings-close").addEventListener("click", () => $("settings").close());
applySettings();

// ===== The typing test =====
let mode = { type: "time", value: 30 }; // "time" = seconds, "words" = word count
let words = [], target = "", wordEnds = [], letters = [];
let activeWord = null;
let pos = 0;          // characters typed so far
let totalKeys = 0;    // every key pressed, right or wrong, even if fixed later (for raw wpm)
let correctKeys = 0;  // key presses that were right when pressed (for accuracy)
let startTime = null; // set on the first key press
let lastKeyTime = 0;  // when you last pressed a key
const IDLE_SECONDS = 10; // the test ends if you stop typing for this long
let timerId = null;
let finished = false;
let restartReady = false; // true after Tab, waiting for Enter
let testLog = [];  // the tests you have seen, so you can go back to one
let logIndex = -1; // which entry of testLog is on screen
let lastRow = -1;  // line the caret was on
let caretTimer = null;
let samples = [], lastSampleKeys = 0; // one point per second, for the results graph

function randomWords(n) {
  const list = [];
  while (list.length < n) {
    const w = WORDS[Math.floor(Math.random() * WORDS.length)];
    if (w !== list[list.length - 1]) list.push(w); // no word twice in a row
  }
  return decorate(list);
}

// Capitals (the first word and some others) and punctuation (commas, sentence ends, quotes)
function decorate(list) {
  let cap = true;
  return list.map((w) => {
    if (opts.caps && (cap || Math.random() < 0.12)) w = w[0].toUpperCase() + w.slice(1);
    cap = false;
    if (opts.punct) {
      const r = Math.random();
      if (r < 0.12) w += ",";
      else if (r < 0.2) { w += [".", "?", "!"][Math.floor(Math.random() * 3)]; cap = true; }
      else if (r < 0.25) w = "\"" + w + "\"";
      else if (r < 0.28) w += ";";
    }
    return w;
  });
}

function idleHint() {
  return finished ? "Press Tab, then Enter, to go again." : "Start typing to begin. Tab, then Enter, restarts.";
}

// Bring back the mode you used last time (only if the saved value is valid)
function restoreMode() {
  try {
    const savedMode = JSON.parse(getItem(MODE_KEY));
    const okTime = savedMode.type === "time" && [15, 30, 60].includes(savedMode.value);
    const okWords = savedMode.type === "words" && Number.isInteger(savedMode.value) && savedMode.value >= 10 && savedMode.value <= 500;
    const okCode = savedMode.type === "code" && Object.keys(LANGS).includes(savedMode.value);
    const okQuote = savedMode.type === "quote" && Object.keys(QUOTE_LENGTHS).includes(savedMode.value);
    if (okQuote || okTime || okWords || okCode) mode = { type: savedMode.type, value: savedMode.value };
  } catch (error) { /* keep the default */ }
  markMode();
}

// Plain words: every word gets a box so the current word can be tracked
function buildWords(list) {
  words = list;
  target = words.join(" ");
  // wordEnds[i] = characters that must be typed for word i to count as finished (the word plus its space)
  wordEnds = [];
  let running = 0;
  words.forEach((w, i) => {
    running += w.length + (i < words.length - 1 ? 1 : 0);
    wordEnds.push(running);
  });
  words.forEach((w, i) => {
    const box = document.createElement("span");
    box.className = "word";
    for (const char of (i < words.length - 1 ? w + " " : w)) {
      const span = document.createElement("span");
      span.textContent = char;
      if (char === " ") span.dataset.space = "1";
      box.appendChild(span);
      letters.push(span);
    }
    textBox.appendChild(box);
  });
}

// Code: one row per line. Indentation is shown but not typed, and Enter types the line break.
function buildCode(snippet) {
  words = [];
  wordEnds = [];
  target = "";
  const rows = snippet.split("\n");
  rows.forEach((row, r) => {
    const line = document.createElement("div");
    line.className = "line";
    line.style.setProperty("--indent", row.length - row.trimStart().length);
    const tokens = row.trim().split(" ");
    tokens.forEach((token, k) => {
      const separator = k < tokens.length - 1 ? " " : r < rows.length - 1 ? "\n" : "";
      const box = document.createElement("span");
      box.className = "word";
      for (const char of token + separator) {
        const span = document.createElement("span");
        span.textContent = char === "\n" ? "\u21b5" : char;
        if (char === " ") span.dataset.space = "1";
        box.appendChild(span);
        letters.push(span);
        target += char;
      }
      words.push(token);
      wordEnds.push(target.length);
      line.appendChild(box);
    });
    textBox.appendChild(line);
  });
}

function pickSnippet(lang) {
  const list = (window.JUSTTYPE_SNIPPETS || {})[lang] || [];
  return list.length ? list[Math.floor(Math.random() * list.length)] : "print(1)";
}

function newTest(reuse) {
  setItem(MODE_KEY, JSON.stringify(mode)); // remember the mode for next time
  clearInterval(timerId);
  finished = false;
  restartReady = false;
  document.body.classList.remove("restart-ready");
  startTime = null;
  pos = 0;
  totalKeys = 0;
  correctKeys = 0;
  activeWord = null;
  lastRow = -1;
  samples = [];
  lastSampleKeys = 0;
  misses = {};
  document.body.classList.remove("typing");

  const isCode = mode.type === "code";
  stage.classList.toggle("code", isCode);
  let source = reuse; // set when coming back to an earlier test
  if (!source) {
    source = isCode ? pickSnippet(mode.value) : mode.type === "practice" ? practiceWords() : mode.type === "quote" ? pickQuote(mode.value) : randomWords(mode.type === "time" ? 300 : mode.value);
    testLog.push({ type: mode.type, value: mode.value, words: source, caps: opts.caps, punct: opts.punct });
    if (testLog.length > 50) testLog.shift();
    logIndex = testLog.length - 1;
  }
  textBox.innerHTML = "";
  letters = [];
  if (isCode) buildCode(source);
  else buildWords(source);
  letters[0].classList.add("current");

  stage.hidden = false;
  resultBox.hidden = true;
  document.querySelectorAll(".confetti").forEach((c) => c.remove());
  hintBox.textContent = idleHint();
  $("prev-btn").disabled = logIndex <= 0;
  $("next-btn").className = "secondary";
  scrollToCaret();
  showStatus();
}

function countFinishedWords() {
  let n = 0;
  while (n < wordEnds.length && pos >= wordEnds[n]) n++;
  return n;
}

function showStatus() {
  let text;
  if (mode.type === "time") {
    const used = startTime === null ? 0 : (performance.now() - startTime) / 1000;
    text = Math.max(0, Math.ceil(mode.value - used)) + "s";
  } else {
    text = countFinishedWords() + " / " + words.length;
  }
  if (settings.live && startTime !== null && !finished) {
    const minutes = (performance.now() - startTime) / 60000;
    if (minutes > 0.03) text += "   " + Math.round(textBox.querySelectorAll("span.correct").length / 5 / minutes) + " wpm";
  }
  statusBox.textContent = text;
}

function timeIsUp() {
  return mode.type === "time" && performance.now() - startTime >= mode.value * 1000;
}

function sample() {
  const sec = Math.floor((performance.now() - startTime) / 1000);
  if (sec < 1 || sec <= samples.length) return;
  const correct = textBox.querySelectorAll("span.correct").length;
  samples.push({ wpm: correct / 5 / (sec / 60), raw: (totalKeys - lastSampleKeys) * 12 });
  lastSampleKeys = totalKeys;
}

function drawGraph(points, id) {
  const svg = $(id || "r-graph");
  if (points.length < 2) { svg.hidden = true; return; }
  const W = 600, H = 160, P = 10;
  const top = Math.max(10, ...points.map((p) => Math.max(p.wpm, p.raw || 0))) * 1.1;
  const line = (key) => points.map((p, i) =>
    (P + (i / (points.length - 1)) * (W - 2 * P)).toFixed(1) + "," +
    (H - P - (Math.min(p[key], top) / top) * (H - 2 * P)).toFixed(1)).join(" ");
  svg.innerHTML = (points[0].raw === undefined ? "" : '<polyline class="g-raw" points="' + line("raw") + '"/>') + '<polyline class="g-wpm" points="' + line("wpm") +
    '"/><text x="' + P + '" y="12">' + Math.round(top) + " wpm</text>";
  svg.hidden = false;
}

function showPB(isPB, gain) {
  const box = $("r-pb");
  box.hidden = !isPB;
  if (!isPB) return;
  box.textContent = "New personal best! +" + gain + " wpm";
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  for (let i = 0; i < 30; i++) {
    const c = document.createElement("i");
    c.className = "confetti";
    c.style.left = Math.random() * 100 + "%";
    c.style.background = ["var(--accent)", "var(--wrong)", "var(--ink)"][i % 3];
    c.style.animationDelay = Math.random() * 0.4 + "s";
    c.style.setProperty("--dx", Math.random() * 160 - 80 + "px");
    resultBox.appendChild(c);
  }
  setTimeout(() => document.querySelectorAll(".confetti").forEach((c) => c.remove()), 2600);
}

function tick() {
  if (timeIsUp()) finish();
  else if (performance.now() - lastKeyTime >= IDLE_SECONDS * 1000) finish(true); // you stopped typing
  else { sample(); showStatus(); }
}

// Scroll so the current line is in the middle, highlight the current word, and move the caret
function scrollToCaret() {
  if (finished || !letters[pos]) return;
  const l = letters[pos];
  const line = parseFloat(getComputedStyle(textBox).lineHeight);
  const row = Math.round(l.offsetTop / line);
  textBox.scrollTop = Math.max(0, (row - 1) * line);

  const word = l.parentElement;
  if (word !== activeWord) {
    if (activeWord) activeWord.classList.remove("active");
    word.classList.add("active");
    activeWord = word;
  }

  // Glide the caret to the letter (it also glides to the next line, like Monkeytype)
  caret.style.transform = "translate(" + (textBox.offsetLeft + l.offsetLeft) + "px," +
    (textBox.offsetTop + l.offsetTop - textBox.scrollTop) + "px)";
  caret.classList.add("typing"); // solid while you type, pulses when you pause
  clearTimeout(caretTimer);
  caretTimer = setTimeout(() => caret.classList.remove("typing"), 700);
}

function saveResult(record) {
  if (!CLOUD) return writeJSON(RESULTS_KEY, [...readArray(RESULTS_KEY), record]);
  cloudRecords.push(record); // show it in your stats right away
  return db.collection("results").add({ ...record, uid }).then(
    () => true,
    () => { cloudRecords = cloudRecords.filter((r) => r !== record); return false; });
}

function finish(stoppedTyping) {
  if (finished) return; // a test can only be finished and saved once
  finished = true;
  clearInterval(timerId);
  document.body.classList.remove("typing");

  // Time mode lasts exactly the chosen time; words mode uses the real time taken
  // Time mode lasts exactly the chosen time. If you stopped typing, only the time you actually typed counts.
  const seconds = stoppedTyping ? Math.max((lastKeyTime - startTime) / 1000, 1)
    : mode.type === "time" ? mode.value : Math.max((performance.now() - startTime) / 1000, 1);
  const minutes = seconds / 60;

  const correctChars = textBox.querySelectorAll("span.correct").length;
  const wpm = correctChars / 5 / minutes;
  const rawWpm = totalKeys / 5 / minutes;
  const accuracy = totalKeys > 0 ? (correctKeys / totalKeys) * 100 : 0;

  // A word counts once you have typed all of it plus the space after it
  const wordsTyped = countFinishedWords();
  let correctWords = 0;
  let start = 0;
  for (let i = 0; i < wordsTyped; i++) {
    const end = start + words[i].length;
    if (letters.slice(start, end).every((l) => l.classList.contains("correct")) && !(letters[end] && letters[end].dataset.extra)) correctWords++;
    start = wordEnds[i];
  }

  // Results that do not count: too many mistakes, or a speed that is not humanly possible
  const invalidReason = accuracy < 50 ? "accuracy was under 50%." : rawWpm > 350 ? "the speed was unrealistically high." : "";

  // Personal best: compared with your earlier tests of the same mode and options
  const isCode = mode.type === "code";
  const sameKind = (r) => r.mode === mode.type && r.target === mode.value && !!r.caps === (!isCode && mode.type !== "quote" && opts.caps) && !!r.punct === (!isCode && mode.type !== "quote" && opts.punct);
  const earlier = user ? (isCode ? codeRecords() : mode.type === "quote" ? quoteRecords() : userRecords()).filter(sameKind) : [];
  const prevBest = earlier.length ? Math.max(...earlier.map((r) => r.wpm)) : null;
  const isPB = !stoppedTyping && !invalidReason && prevBest !== null && round2(wpm) > prevBest;

  const saved = user && !stoppedTyping && !invalidReason && saveResult({
    user,
    date: new Date().toISOString(),
    mode: mode.type,
    target: mode.value,
    wpm: round2(wpm),
    rawWpm: round2(rawWpm),
    accuracy: round2(accuracy),
    seconds: round2(seconds),
    wordsTyped,
    correctWords,
    misses,
    caps: !isCode && mode.type !== "quote" && opts.caps,
    punct: !isCode && mode.type !== "quote" && opts.punct
  });

  $("r-wpm").textContent = Math.round(wpm);
  $("r-raw").textContent = Math.round(rawWpm);
  $("r-acc").textContent = Math.round(accuracy) + "%";
  $("r-time").textContent = (mode.type === "time" ? seconds : seconds.toFixed(1)) + "s";
  $("r-words").textContent = wordsTyped + " (" + correctWords + " correct)";
  showPB(isPB, isPB ? round2(wpm - prevBest) : 0);
  $("r-author").textContent = mode.type === "quote" ? "\u2014 " + words.author : "";
  drawGraph(samples.concat({ wpm, raw: rawWpm }));
  const noteFor = (ok) => (ok
    ? "Saved to " + user + "'s stats."
    : "Could not save this result. Check that you are logged in and connected.");
  if (stoppedTyping) {
    $("r-note").textContent = "The test ended because you stopped typing for " + IDLE_SECONDS + " seconds, so it was not saved.";
  } else if (invalidReason) {
    $("r-note").textContent = "Not saved: " + invalidReason;
  } else if (saved && typeof saved.then === "function") {
    $("r-note").textContent = "Saving...";
    saved.then((ok) => { $("r-note").textContent = noteFor(ok); });
  } else {
    $("r-note").textContent = noteFor(saved);
  }

  stage.hidden = true;
  resultBox.hidden = false;
  $("next-btn").className = "primary";
  statusBox.textContent = "";
  hintBox.textContent = idleHint();
}

// Backspace. Like Monkeytype, you can only go back into the previous word if it has a mistake
// Extra letters typed after the end of a word are shown in red after it; Backspace removes the last one first
function clearExtra() {
  const l = letters[pos];
  if (!l || !l.dataset.extra) return false;
  const extras = l.parentElement.querySelectorAll(".extra");
  if (extras.length) extras[extras.length - 1].remove();
  if (extras.length <= 1) delete l.dataset.extra;
  return true;
}

function eraseOne() {
  if (clearExtra() || pos === 0) return;
  if (mode.type !== "code" && target[pos - 1] === " ") {
    const previous = Array.from(letters[pos - 1].parentElement.children);
    if (previous.every((l) => l.classList.contains("correct") && !l.dataset.extra)) return; // that word is done
  }
  letters[pos].classList.remove("current");
  pos--;
  letters[pos].className = ""; // clears right/wrong
  // Stepping back over a skipped word's space returns to where you pressed space
  while (pos > 0 && letters[pos - 1].classList.contains("skipped")) {
    pos--;
    letters[pos].className = "";
  }
  letters[pos].className = "current";
}
function eraseWord() {
  while (pos > 0 && target[pos - 1] !== " " && target[pos - 1] !== "\n") eraseOne();
}

// Warn when Caps Lock is on, because the words are lowercase
function updateCaps(event) {
  if (!event.getModifierState) return;
  const on = event.getModifierState("CapsLock");
  $("caps").hidden = !on || (opts.caps && mode.type !== "quote");
  $("pw-caps").hidden = !on;
}
document.addEventListener("keyup", updateCaps);

document.addEventListener("keydown", (event) => {
  updateCaps(event);
  if (document.querySelector("dialog[open]")) return; // typing inside a popup

  // Tab, then Enter, starts a new test
  if (event.key === "Tab") {
    event.preventDefault();
    restartReady = true;
    document.body.classList.remove("typing"); // show the hint
    document.body.classList.add("restart-ready"); // text goes out of focus, "next test" is highlighted
    hintBox.textContent = "Press Enter to start a new test.";
    return;
  }
  if (restartReady) {
    if (event.key === "Enter") {
      event.preventDefault();
      nextTest();
      return;
    }
    restartReady = false; // any other key cancels
    document.body.classList.remove("restart-ready");
    hintBox.textContent = idleHint();
  }
  if (finished || !user) return;

  if (event.key === "Backspace") {
    event.preventDefault();
    if (event.ctrlKey || event.altKey) eraseWord();
    else eraseOne();
    lastKeyTime = performance.now();
    playClick(true);
    scrollToCaret();
    showStatus();
    return;
  }
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const key = mode.type === "code" && event.key === "Enter" ? "\n" : event.key; // in code mode Enter types a line break
  if (key.length !== 1) return; // only letters, numbers, punctuation, space
  event.preventDefault();
  typeKey(key);
});

// Type one character (from the keyboard handler above, or from a phone keyboard below)
function typeKey(key) {
  if (finished || !user || document.querySelector("dialog[open]")) return;

  // w = the word you are on, start = its first letter, wordEnd = where its letters stop
  const w = countFinishedWords();
  const start = w > 0 ? wordEnds[w - 1] : 0;
  const wordEnd = start + words[w].length;
  const code = mode.type === "code";
  const isSpace = key === " " && !code; // in code mode the space bar is an ordinary key

  if (isSpace && pos === start) return; // a space before typing anything in a word does nothing

  if (startTime === null) {
    startTime = performance.now(); // the first key starts the clock
    document.body.classList.add("typing"); // fade the rest of the page
    timerId = setInterval(tick, 100);
  }
  if (timeIsUp()) { finish(); return; } // too late: ignore this key
  lastKeyTime = performance.now();

  const isExtra = !code && !isSpace && pos === wordEnd && wordEnd < target.length;
  if (isExtra && letters[pos].parentElement.querySelectorAll(".extra").length >= 10) return; // too many extras: ignore

  playClick(isSpace);
  totalKeys++;

  if (isExtra) {
    // An extra letter after the end of the word: a mistake, shown in red after the word. Press space to move on.
    const extra = document.createElement("span");
    extra.className = "extra";
    extra.textContent = key;
    letters[pos].parentElement.insertBefore(extra, letters[pos]);
    letters[pos].dataset.extra = "1";
    scrollToCaret();
    showStatus();
    return;
  }

  letters[pos].classList.remove("current", "wrong");
  if (isSpace && pos < wordEnd) {
    // Space in the middle of a word skips the rest of it, like Monkeytype
    correctKeys++;
    for (let i = pos; i < wordEnd; i++) letters[i].classList.add("skipped");
    if (wordEnd < target.length) letters[wordEnd].classList.add("correct");
    pos = Math.min(wordEnd + 1, target.length);
  } else {
    const right = key === target[pos];
    if (right) correctKeys++;
    else noteMiss(target[pos]);
    letters[pos].classList.add(right ? "correct" : "wrong");
    pos++;
  }

  if (pos === target.length) { finish(); return; }
  letters[pos].classList.add("current");
  scrollToCaret();
  showStatus();
}

// Phones: a hidden input opens the keyboard, and what it receives is typed like key presses.
// It always holds one dummy character so the Backspace key has something to delete.
const kb = $("kb");
function resetKb() { kb.value = "."; try { kb.setSelectionRange(1, 1); } catch (error) { /* ignore */ } }
stage.addEventListener("pointerdown", () => {
  if (matchMedia("(pointer: coarse)").matches) { kb.focus(); resetKb(); }
});
kb.addEventListener("input", (event) => {
  if (event.inputType && event.inputType.startsWith("delete")) {
    if (!finished && user && !document.querySelector("dialog[open]")) {
      eraseOne();
      lastKeyTime = performance.now();
      playClick(true);
      scrollToCaret();
      showStatus();
    }
  } else if (event.data) {
    for (const ch of event.data) typeKey(ch);
  }
  resetKb();
});

modeButtons.forEach((button) => {
  button.addEventListener("click", () => {
    let value = button.dataset.value;
    if (value === "custom") {
      const answer = parseInt(prompt("How many words? (10 to 500)"), 10);
      if (!(answer >= 10 && answer <= 500)) { button.blur(); return; }
      value = answer;
    }
    mode = { type: button.dataset.type, value: Number(value) };
    markMode();
    button.blur(); // so the space bar doesn't "click" the button again
    newTest();
  });
});

// ===== Previous / next test =====
function markMode() {
  let matched = false;
  modeButtons.forEach((b) => {
    const on = b.dataset.type === mode.type && Number(b.dataset.value) === mode.value;
    b.classList.toggle("active", on);
    matched = matched || on;
  });
  const isCode = mode.type === "code";
  $("code-btn").classList.toggle("active", isCode);
  $("langs").hidden = !isCode;
  $("opt-caps").hidden = $("opt-punct").hidden = $("opts-divider").hidden = isCode || mode.type === "quote";
  markQuote(); // these only apply to words
  document.querySelectorAll("#langs button").forEach((b) => b.classList.toggle("active", b.dataset.lang === mode.value));
  const custom = [...modeButtons].find((b) => b.dataset.value === "custom");
  if (!matched && custom && !isCode && mode.type !== "quote" && mode.type !== "practice") {
    custom.classList.add("active");
    custom.textContent = "custom " + mode.value;
  }
}

function loadEntry(entry) {
  opts = { caps: !!entry.caps, punct: !!entry.punct };
  markOpts();
  mode = { type: entry.type, value: entry.value };
  markMode();
  newTest(entry.words);
}

// Next: go forward if you stepped back, otherwise start a brand new test
function nextTest() {
  if (logIndex < testLog.length - 1) loadEntry(testLog[++logIndex]);
  else newTest();
}

// Previous: bring back the text of the test before this one
function previousTest() {
  if (logIndex > 0) loadEntry(testLog[--logIndex]);
}

$("next-btn").addEventListener("click", (event) => { nextTest(); event.currentTarget.blur(); });
$("prev-btn").addEventListener("click", (event) => { previousTest(); event.currentTarget.blur(); });

document.addEventListener("mousemove", () => document.body.classList.remove("typing"));

let lastLang = LANGS[getItem(LANG_KEY)] ? getItem(LANG_KEY) : "python";
$("code-btn").addEventListener("click", (event) => {
  mode = { type: "code", value: lastLang };
  markMode();
  event.currentTarget.blur();
  newTest();
});
document.querySelectorAll("#langs button").forEach((button) => {
  button.addEventListener("click", () => {
    lastLang = button.dataset.lang;
    setItem(LANG_KEY, lastLang);
    mode = { type: "code", value: lastLang };
    markMode();
    button.blur();
    newTest();
  });
});

// A pill that glides to whichever button you hover, focus or tap
function addGlide(group) {
  const pill = document.createElement("span");
  pill.className = "glide";
  group.appendChild(pill);
  const move = (button) => {
    const g = group.getBoundingClientRect();
    const b = button.getBoundingClientRect();
    if (!pill.classList.contains("on")) pill.classList.add("snap"); // first appearance: no sliding in from the corner
    pill.style.width = b.width + "px";
    pill.style.height = b.height + "px";
    pill.style.transform = "translate(" + (b.left - g.left) + "px, " + (b.top - g.top) + "px)";
    void pill.offsetWidth;
    pill.classList.remove("snap");
    pill.classList.add("on");
  };
  const hide = () => pill.classList.remove("on");
  group.querySelectorAll("button").forEach((button) => {
    button.addEventListener("pointerenter", () => move(button));
    button.addEventListener("pointerdown", () => move(button));
    button.addEventListener("focus", () => { if (button.matches(":focus-visible")) move(button); });
    button.addEventListener("blur", () => { if (!group.matches(":hover")) hide(); });
    // a button's text can change when clicked (light mode / dark mode), so measure again
    button.addEventListener("click", () => requestAnimationFrame(() => requestAnimationFrame(() => { if (pill.classList.contains("on")) move(button); })));
  });
  group.addEventListener("pointerleave", hide);
  group.addEventListener("pointerup", (event) => { if (event.pointerType && event.pointerType !== "mouse") setTimeout(hide, 280); });
}
addGlide($("tools"));
addGlide($("nav"));

// ===== Start =====
$("ver").textContent += " \u00b7 code v26";
window.addEventListener("resize", scrollToCaret);
document.fonts.ready.then(scrollToCaret);

showSoundState();
restoreMode();
markOpts();
setLoginMode("create");
initQuotes();
initExtras();
$("pw-field").hidden = !CLOUD;
$("login-note").textContent = CLOUD
  ? "Your account and stats work on any device. Usernames are lowercase."
  : "Accounts are not connected yet, so profiles are saved in this browser only.";
if (CLOUD) {
  newTest(); // hidden behind the loading screen until the sign-in check finishes
  setTimeout(() => document.body.classList.remove("loading"), 6000); // never get stuck, e.g. when offline
} else {
  document.body.classList.remove("loading");
  const savedName = getItem(CURRENT_KEY);
  user = allUsers().includes(savedName) ? savedName : null;
  renderUser();
  newTest();
  if (!user) openLogin();
}