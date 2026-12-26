// User quotes (pending until you approve them), "my quotes", report button, share card
const communityQuotes = [];
const GOOD_QUOTE = /^[a-z]+( [a-z]+)*$/;
const okQuote = (t) => typeof t === "string" && t.length >= 20 && t.length <= 300 && GOOD_QUOTE.test(t);

// Mix approved user quotes into short, medium and long. Daily stays built-in, so it is the same for everyone
const builtInPick = pickQuote;
pickQuote = (length) => {
  if (length !== "daily") {
    const [min, max] = QUOTE_LENGTHS[length];
    const list = communityQuotes.filter((q) => q.text.length >= min && q.text.length <= max && q.text !== lastQuote);
    const builtIn = QUOTES.filter((q) => q.text.length >= min && q.text.length <= max).length;
    if (Math.random() < list.length / (list.length + builtIn)) {
      const q = list[Math.floor(Math.random() * list.length)];
      const words = q.text.split(" ");
      words.author = q.author;
      lastQuote = q.text;
      return words;
    }
  }
  return builtInPick(length);
};

function make(tag, text, parent, className) {
  const el = document.createElement(tag);
  el.textContent = text;
  if (className) el.className = className;
  parent.appendChild(el);
  return el;
}

async function showMine(list) {
  list.textContent = "Loading...";
  try {
    const snap = await db.collection("quotes").where("uid", "==", uid).get();
    list.textContent = snap.docs.length ? "" : "No quotes yet.";
    snap.docs.forEach((d) => make("p", d.data().status + ": " + d.data().text, list, "muted"));
  } catch (error) {
    list.textContent = "Could not load your quotes.";
  }
}

function shareCard() {
  const css = getComputedStyle(document.documentElement);
  const colour = (name) => css.getPropertyValue(name).trim();
  const canvas = document.createElement("canvas");
  canvas.width = 1000;
  canvas.height = 520;
  const g = canvas.getContext("2d");
  const write = (text, x, y, size, c) => {
    g.fillStyle = colour(c);
    g.font = size + 'px "Spline Sans Mono", monospace';
    g.fillText(text, x, y);
  };
  g.fillStyle = colour("--bg");
  g.fillRect(0, 0, 1000, 520);
  write("0x20", 70, 90, 36, "--ink");
  write(user, 70, 160, 28, "--faint");
  write($("r-wpm").textContent + " wpm", 70, 310, 110, "--accent");
  write($("r-acc").textContent + " accuracy", 70, 390, 34, "--ink");
  write((mode.type === "quote" ? mode.value + " quote" : mode.type + " " + mode.value) + "  " + new Date().toLocaleDateString(), 70, 450, 24, "--faint");
  const a = document.createElement("a");
  a.href = canvas.toDataURL("image/png");
  a.download = "0x20-result.png";
  a.click();
}

let reportButton = null;
function afterResult() {
  if (!reportButton) return;
  reportButton.hidden = !(CLOUD && mode.type === "quote");
  reportButton.textContent = "report quote";
  reportButton.disabled = false;
}

function initCommunity() {
  make("style", "#result #r-author{color:var(--ink);font-size:1rem} #q-text{width:100%;margin-top:1rem;font:inherit;background:none;color:var(--ink);border:1px solid var(--line);border-radius:.5rem;padding:.6rem}", document.head);
  const actions = make("div", "", $("result"), "row");
  const share = make("button", "share card", actions, "secondary");
  share.addEventListener("click", () => { share.blur(); shareCard(); });
  reportButton = make("button", "report quote", actions, "secondary");
  reportButton.hidden = true;
  reportButton.addEventListener("click", async () => {
    reportButton.disabled = true;
    try {
      await db.collection("reports").add({ uid, text: words.join(" "), created: new Date().toISOString() });
      reportButton.textContent = "reported";
    } catch (error) {
      reportButton.textContent = "could not report";
    }
  });
  if (!CLOUD) return;

  const dialog = make("dialog", "", document.body);
  make("h2", "Add a quote", dialog);
  make("p", "Your own words. Lowercase letters and spaces, 20 to 300 characters. It goes public after approval, with your username.", dialog, "muted");
  const box = make("textarea", "", dialog);
  box.id = "q-text";
  box.rows = 4;
  box.maxLength = 300;
  const note = make("p", "", dialog, "error");
  const row = make("div", "", dialog, "row");
  const send = make("button", "Submit", row, "primary");
  make("button", "Close", row, "secondary").addEventListener("click", () => dialog.close());
  make("h3", "My quotes", dialog);
  const list = make("div", "", dialog);

  send.addEventListener("click", async () => {
    const text = box.value.trim().replace(/\s+/g, " ");
    if (!okQuote(text)) { note.textContent = "Use only a to z and spaces, 20 to 300 characters."; return; }
    send.disabled = true;
    try {
      await db.collection("quotes").add({ uid, author: user, text, status: "pending", created: new Date().toISOString() });
      box.value = "";
      note.textContent = "Sent. It is waiting for approval.";
      showMine(list);
    } catch (error) {
      note.textContent = "Could not send. Google accounts cannot submit yet.";
    }
    send.disabled = false;
  });

  make("button", "+ add yours", $("qlens")).addEventListener("click", (e) => {
    e.currentTarget.blur();
    note.textContent = "";
    dialog.showModal();
    showMine(list);
  });

  fbAuth.onAuthStateChanged(async (account) => {
    if (!account) return;
    try {
      const snap = await db.collection("quotes").where("status", "==", "approved").get();
      communityQuotes.length = 0;
      snap.docs.map((d) => d.data()).filter((q) => okQuote(q.text)).forEach((q) => communityQuotes.push({ text: q.text, author: String(q.author).slice(0, 16) }));
    } catch (error) { /* built-in quotes still work */ }
  });
}