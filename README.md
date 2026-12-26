# 0x20

A minimalist typing test. The name is the ASCII code of the space bar: `0x20`.

**Live demo:** https://protonarnold.github.io/0x20/

## Features
- Timed tests (15s, 30s, 60s) and word tests (10, 25 or a custom count)
- Optional capitals and punctuation
- Coding mode with Python, Java, C, C++ and JavaScript snippets (indentation is skipped, Enter types the line break)
- Accounts with online stats: highest and average WPM, progress graph, best WPM per mode, day streak
- Personal-best celebration, and a speed graph after every test
- Light and dark themes, accent colours, font size, caret style and optional live WPM
- Mechanical keyboard sound, Caps Lock warning, works with a phone keyboard
- Keyboard shortcuts: `Tab` then `Enter` restarts, `Ctrl+Backspace` erases the current word

## Built with
HTML, CSS and plain JavaScript, with Firebase Authentication and Firestore for accounts and stats.

## Run it locally
1. Clone the repo
2. Open `index.html` in a browser, or use the VS Code Live Server extension

Without Firebase settings in `firebase-config.js`, the app still works with profiles saved in the browser only.

## Author
Omkar Korada