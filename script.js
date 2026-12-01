// Sentences to practise with. Add your own!
const sentences = [
  "The quick brown fox jumps over the lazy dog while the sun sets slowly.",
  "Good code is written for people to read and only sometimes for machines.",
  "Practice a little every day and the keys will start to feel like home.",
  "A small project that works is better than a big idea that never ships."
];

const textBox = document.getElementById("text");
const hint = document.getElementById("hint");

let target = "";    // the sentence we are typing
let pos = 0;        // how many characters have been typed so far
let letters = [];   // one <span> for each character of the sentence
let lastIndex = -1; // remembers the previous sentence so it doesn't repeat

function newSentence() {
  // Pick a random sentence, but not the same one twice in a row
  let index;
  do {
    index = Math.floor(Math.random() * sentences.length);
  } while (index === lastIndex);
  lastIndex = index;

  target = sentences[index];
  pos = 0;
  letters = [];
  textBox.innerHTML = "";

  // Wrap every character in its own <span> so we can color it separately
  for (const char of target) {
    const span = document.createElement("span");
    span.textContent = char;
    textBox.appendChild(span);
    letters.push(span);
  }

  letters[0].classList.add("current");
  hint.textContent = "Start typing. Backspace fixes mistakes.";
}

document.addEventListener("keydown", (event) => {
  // Sentence finished? Enter loads a new one.
  if (pos === target.length) {
    if (event.key === "Enter") newSentence();
    return;
  }

  // Ignore shortcuts like Ctrl+R so the browser still works normally
  if (event.ctrlKey || event.metaKey || event.altKey) return;

  // Backspace: step back one letter and reset it
  if (event.key === "Backspace") {
    if (pos > 0) {
      letters[pos].classList.remove("current");
      pos--;
      letters[pos].className = "current";
    }
    return;
  }

  // Only react to single characters (letters, numbers, punctuation, space)
  if (event.key.length !== 1) return;

  event.preventDefault(); // stops the space bar from scrolling the page

  // Mark the letter right or wrong, then move on to the next one
  letters[pos].classList.remove("current");
  letters[pos].classList.add(event.key === target[pos] ? "correct" : "wrong");
  pos++;

  if (pos === target.length) {
    hint.textContent = "Done. Press Enter for a new sentence.";
  } else {
    letters[pos].classList.add("current");
  }
});

newSentence();