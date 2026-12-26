// Quotes mode. Lowercase letters and spaces only. Format: "author|text"
const QUOTES = `William Shakespeare|to be or not to be that is the question
William Shakespeare|brevity is the soul of wit
William Shakespeare|all the world is a stage and all the men and women merely players
William Shakespeare|what is in a name that which we call a rose by any other name would smell as sweet
Charles Dickens|it was the best of times it was the worst of times it was the age of wisdom it was the age of foolishness it was the epoch of belief
Jane Austen|it is a truth universally acknowledged that a single man in possession of a good fortune must be in want of a wife
Abraham Lincoln|four score and seven years ago our fathers brought forth on this continent a new nation conceived in liberty and dedicated to the proposition that all men are created equal
Franklin D Roosevelt|the only thing we have to fear is fear itself
John F Kennedy|ask not what your country can do for you ask what you can do for your country
John F Kennedy|we choose to go to the moon in this decade and do the other things not because they are easy but because they are hard
Neil Armstrong|that is one small step for a man one giant leap for mankind
Rene Descartes|i think therefore i am
Lao Tzu|a journey of a thousand miles begins with a single step
Isaac Newton|if i have seen further it is by standing on the shoulders of giants
Alexander Pope|to err is human to forgive divine
Alfred Tennyson|it is better to have loved and lost than never to have loved at all
Henry David Thoreau|the mass of men lead lives of quiet desperation
Ralph Waldo Emerson|a foolish consistency is the hobgoblin of little minds
Robert Frost|two roads diverged in a wood and i i took the one less traveled by and that has made all the difference
Leo Tolstoy|happy families are all alike every unhappy family is unhappy in its own way
Francis Bacon|knowledge is power
Alan Kay|the best way to predict the future is to invent it
Donald Knuth|premature optimization is the root of all evil
Linus Torvalds|talk is cheap show me the code
George Orwell|all animals are equal but some animals are more equal than others
0x20|slow hands that are sure will beat fast hands that guess
0x20|read the error before you change the code
0x20|one small fix is better than ten big plans
0x20|save your work and then break things
0x20|every expert once searched for the semicolon key
0x20|the bug is often in the line you trust the most
0x20|breathe out and let your fingers find the keys
0x20|a calm typist makes fewer mistakes
0x20|write it simply first and make it clever never
0x20|the space bar is the quietest hero
0x20|practice a little each day and let the days add up
0x20|name things so your future self can understand them
0x20|a test that fails is telling you something useful
0x20|commit small changes often so you can always find your way back
0x20|speed is what you get after you stop chasing it and start caring about each letter
0x20|when the code makes no sense at midnight it is usually time to sleep and look again in the morning
0x20|the keyboard does not care how fast you were yesterday it only knows the letter you press right now
0x20|good programs are not written in one sitting they are shaped slowly by someone who keeps coming back to make each part a little clearer
0x20|if you can explain your code to a friend without waving your hands then you probably understand it well enough to change it safely
0x20|nobody is born knowing how to type or how to program and both are learned the same way which is one patient try after another
0x20|a project feels small on the first day and endless in the middle but if you finish one feature at a time it quietly becomes something real
0x20|mistakes are not a sign that you are bad at this they are the record of you attempting something that you could not do before
0x20|look at the screen and not at your hands and trust that your fingers will remember the way even when you feel unsure about it
0x20|the fastest way through a hard problem is often to stop staring at it take a walk and let your mind arrange the pieces by itself
0x20|clean code is like a tidy desk since you do not notice it much until you work somewhere that does not have it
0x20|ship the plain version first because real people will show you what is missing far better than your guesses ever could
0x20|every line you delete is a line that can never break so be glad when a shorter answer replaces a longer one
0x20|the first draft only has to exist and the second one has to work and after that you can make it kind to whoever reads it next
0x20|keep your shoulders loose and your eyes a word ahead and the rhythm will arrive without being forced
0x20|learning to type well is mostly learning not to panic when one letter goes wrong
0x20|you do not have to be quick to be good you only have to keep going
0x20|a good question saves an hour of confident guessing
0x20|draw the problem on paper before you fight it on the screen
0x20|small steps taken daily travel a long way
0x20|rest is part of practice`.split("\n").map((line) => { const [author, text] = line.split("|"); return { author, text }; });

const QUOTE_LENGTHS = { short: [0, 59], medium: [60, 114], long: [115, 999] };
let quoteLength = "medium";
let lastQuote = "";

function pickQuote(length) {
  const [min, max] = QUOTE_LENGTHS[length];
  const list = QUOTES.filter((q) => q.text.length >= min && q.text.length <= max && q.text !== lastQuote);
  const q = list[Math.floor(Math.random() * list.length)];
  lastQuote = q.text;
  const words = q.text.split(" ");
  words.author = q.author; // stays with the words, so previous/next keeps the right author
  return words;
}

function quoteRecords() {
  return (CLOUD ? cloudRecords : readArray(RESULTS_KEY)).filter((r) =>
    r && (CLOUD || r.user === user) && r.mode === "quote" && QUOTE_LENGTHS[r.target] &&
    [r.wpm, r.rawWpm, r.accuracy, r.seconds, r.wordsTyped].every((n) => Number.isFinite(n)));
}

function quoteRows() {
  const all = quoteRecords();
  return Object.keys(QUOTE_LENGTHS).map((len) => {
    const list = all.filter((r) => r.target === len);
    if (!list.length) return "";
    const avg = list.reduce((t, r) => t + r.wpm, 0) / list.length;
    return "<span><b>" + Math.round(Math.max(...list.map((r) => r.wpm))) + "</b> " + len + " (avg " + Math.round(avg) + ", tests " + list.length + ")</span>";
  }).join("") || "<span>no quote tests yet</span>";
}

function markQuote() {
  const on = mode.type === "quote";
  if (on) quoteLength = mode.value;
  $("quote-btn").classList.toggle("active", on);
  $("qlens").hidden = !on;
  document.querySelectorAll("#qlens button").forEach((b) => b.classList.toggle("active", on && b.dataset.len === mode.value));
}

function initQuotes() {
  const start = (button, length) => {
    mode = { type: "quote", value: length };
    markMode();
    button.blur();
    newTest();
  };
  $("quote-btn").addEventListener("click", (e) => start(e.currentTarget, quoteLength));
  document.querySelectorAll("#qlens button").forEach((b) => b.addEventListener("click", () => start(b, b.dataset.len)));
}