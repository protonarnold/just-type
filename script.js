// The 100 most common English words, all lowercase
const WORDS = ("the be to of and a in that have i it for not on with he as you do at this but his by from " +
  "they we say her she or an will my one all would there their what so up out if about who get which go " +
  "me when make can like time no just him know take people into year your good some could them see other " +
  "than then now look only come its over think also back after use two how our work first well way even " +
  "new want because any these give day most us").split(" ");

const STORAGE_KEY = "justtype-results";
const $ = (id) => document.getElementById(id);
const textBox = $("text");
const stage = $("stage");
const spot = $("spot");
const statusBox = $("status");
const hintBox = $("hint");
const resultBox = $("result");
const modeButtons = document.querySelectorAll("#modes button");
const round2 = (n) => Math.round(n * 100) / 100;

let mode = { type: "time", value: 30 }; // "time" = seconds, "words" = word count

// State of the current test
let words = [], target = "", wordEnds = [], letters = [];
let pos = 0;          // characters typed so far
let totalKeys = 0;    // every key pressed, right or wrong, even if fixed later (for raw wpm)
let correctKeys = 0;  // key presses that were right when pressed (for accuracy)
let startTime = null; // set on the first key press
let timerId = null;
let finished = false;
let restartReady = false; // true after Tab, waiting for Enter

function randomWords(n) {
  const list = [];
  while (list.length < n) {
    const w = WORDS[Math.floor(Math.random() * WORDS.length)];
    if (w !== list[list.length - 1]) list.push(w); // no word twice in a row
  }
  return list;
}

function idleHint() {
  return finished ? "Press Tab, then Enter, to go again." : "Start typing to begin. Tab, then Enter, restarts.";
}

function newTest() {
  clearInterval(timerId);
  finished = false;
  restartReady = false;
  startTime = null;
  pos = 0;
  totalKeys = 0;
  correctKeys = 0;

  words = randomWords(mode.type === "time" ? 300 : mode.value);
  target = words.join(" ");

  // wordEnds[i] = how many characters must be typed for word i to count as finished
  // (the word plus the space after it; the last word has no space)
  wordEnds = [];
  let running = 0;
  words.forEach((w, i) => {
    running += w.length + (i < words.length - 1 ? 1 : 0);
    wordEnds.push(running);
  });

  textBox.innerHTML = "";
  letters = [];
  for (const char of target) {
    const span = document.createElement("span");
    span.textContent = char;
    textBox.appendChild(span);
    letters.push(span);
  }
  letters[0].classList.add("current");
  stage.hidden = false;
  resultBox.hidden = true;
  hintBox.textContent = idleHint();
  scrollToCaret();
  showStatus();
}

function countFinishedWords() {
  let n = 0;
  while (n < wordEnds.length && pos >= wordEnds[n]) n++;
  return n;
}

function showStatus() {
  if (mode.type === "time") {
    const used = startTime === null ? 0 : (performance.now() - startTime) / 1000;
    statusBox.textContent = Math.max(0, Math.ceil(mode.value - used)) + "s";
  } else {
    statusBox.textContent = countFinishedWords() + " / " + words.length;
  }
}

function timeIsUp() {
  return mode.type === "time" && performance.now() - startTime >= mode.value * 1000;
}

function tick() {
  if (timeIsUp()) finish();
  else showStatus();
}

// Keep the current line in the middle of the 3-line window
function scrollToCaret() {
  if (finished || !letters[pos]) return;
  const line = parseFloat(getComputedStyle(textBox).lineHeight);
  const row = Math.round(letters[pos].offsetTop / line);
  textBox.scrollTop = Math.max(0, (row - 1) * line);

  // Move the spotlight to the letter you are on
  const l = letters[pos];
  spot.style.setProperty("--sx", textBox.offsetLeft + l.offsetLeft + l.offsetWidth / 2 + "px");
  spot.style.setProperty("--sy", textBox.offsetTop + l.offsetTop - textBox.scrollTop + l.offsetHeight / 2 + "px");
}

function loadResults() {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(data) ? data : [];
  } catch (error) {
    return [];
  }
}

function saveResult(record) {
  try {
    const all = loadResults();
    all.push(record);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
    return true;
  } catch (error) {
    return false;
  }
}

function finish() {
  if (finished) return; // a test can only be finished and saved once
  finished = true;
  clearInterval(timerId);

  // Time mode lasts exactly the chosen time; words mode uses the real time taken
  const seconds = mode.type === "time" ? mode.value : Math.max((performance.now() - startTime) / 1000, 1);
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
    if (letters.slice(start, end).every((l) => l.classList.contains("correct"))) correctWords++;
    start = wordEnds[i];
  }

  const saved = saveResult({
    date: new Date().toISOString(),
    mode: mode.type,
    target: mode.value,
    wpm: round2(wpm),
    rawWpm: round2(rawWpm),
    accuracy: round2(accuracy),
    seconds: round2(seconds),
    wordsTyped,
    correctWords
  });

  $("r-wpm").textContent = Math.round(wpm);
  $("r-raw").textContent = Math.round(rawWpm);
  $("r-acc").textContent = Math.round(accuracy) + "%";
  $("r-time").textContent = (mode.type === "time" ? seconds : seconds.toFixed(1)) + "s";
  $("r-words").textContent = wordsTyped + " (" + correctWords + " correct)";
  $("r-note").textContent = saved
    ? "Saved to your stats."
    : "Could not save this result: your browser is blocking or has full storage.";

  stage.hidden = true;
  resultBox.hidden = false;
  statusBox.textContent = "";
  hintBox.textContent = idleHint();
}

function eraseOne() {
  if (pos === 0) return;
  letters[pos].classList.remove("current");
  pos--;
  letters[pos].className = "current"; // clears right/wrong
}

// Ctrl+Backspace: erase back to the start of the word (or the previous word)
function eraseWord() {
  while (pos > 0 && target[pos - 1] === " ") eraseOne();
  while (pos > 0 && target[pos - 1] !== " ") eraseOne();
}

document.addEventListener("keydown", (event) => {
  // Tab, then Enter, starts a new test
  if (event.key === "Tab") {
    event.preventDefault();
    restartReady = true;
    hintBox.textContent = "Press Enter to start a new test.";
    return;
  }
  if (restartReady) {
    if (event.key === "Enter") {
      event.preventDefault();
      newTest();
      return;
    }
    restartReady = false; // any other key cancels
    hintBox.textContent = idleHint();
  }
  if (finished) return;

  if (event.key === "Backspace") {
    if (event.ctrlKey || event.altKey) eraseWord();
    else eraseOne();
    scrollToCaret();
    showStatus();
    return;
  }
  if (event.ctrlKey || event.metaKey || event.altKey) return;

  if (event.key.length !== 1) return; // only letters, numbers, punctuation, space
  event.preventDefault();

  if (startTime === null) {
    startTime = performance.now(); // the first key starts the clock
    timerId = setInterval(tick, 100);
  }
  if (timeIsUp()) { finish(); return; } // too late: ignore this key

  totalKeys++;
  const right = event.key === target[pos];
  if (right) correctKeys++;
  letters[pos].classList.remove("current");
  letters[pos].classList.add(right ? "correct" : "wrong");
  pos++;

  if (pos === target.length) { finish(); return; }
  letters[pos].classList.add("current");
  scrollToCaret();
  showStatus();
});

modeButtons.forEach((button) => {
  button.addEventListener("click", () => {
    let value = button.dataset.value;
    if (value === "custom") {
      const answer = parseInt(prompt("How many words? (10 to 500)"), 10);
      if (!(answer >= 10 && answer <= 500)) { button.blur(); return; }
      value = answer;
      button.textContent = "custom " + answer;
    }
    mode = { type: button.dataset.type, value: Number(value) };
    modeButtons.forEach((b) => b.classList.toggle("active", b === button));
    button.blur(); // so the space bar doesn't "click" the button again
    newTest();
  });
});

window.addEventListener("resize", scrollToCaret);
document.fonts.ready.then(scrollToCaret);

newTest();