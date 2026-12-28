# TypeQuest — Keyboard Typing Trainer for Kids 🎮

> A keyboard typing trainer for kids aged 10–12 — four game modes + a shared finger-coach + real WPM / accuracy.
> **Fully offline, zero-dependency, zero-network**: just double-click `index.html` to play. Works from a USB drive too.

<p align="center">
  <a href="https://wingwangsz.github.io/TypeQuest/"><img alt="▶ Play Online" src="https://img.shields.io/badge/%E2%96%B6%20Play%20Online-00C853?style=for-the-badge&logo=googlechrome&logoColor=white"></a>
  &nbsp;&nbsp;
  <a href="./README.md"><img alt="中文 README" src="https://img.shields.io/badge/%E4%B8%AD%E6%96%87%20README-1f6feb?style=for-the-badge"></a>
</p>

> 📘 [家长使用说明 (中文)](./docs/parent-guide.html)

---

## ✨ Features

- 🎯 **Four game modes**: Balloon Pop / Monster Rush / Pet Feeding / Turtle & Rabbit Race — covering the full progression from letters → words → sentences
- 🧑‍🏫 **Shared finger-coach**: real-time target-key highlight + finger-zone hints, so even beginners learn proper fingering
- 📊 **Real metrics**: live WPM (words per minute), accuracy and combo stats, with each segment timed independently
- 🏅 **Achievements**: 4 badges to motivate consistent practice
- 👨‍👩‍👧 **Parent panel**: long-press the main menu to enter; view practice time, WPM trend and the achievement wall
- 🌐 **Cross-browser**: works on Chrome / Edge / Safari / Firefox
- 📦 **Zero dependencies**: pure HTML / CSS / JS; graphics drawn with SVG and sound synthesized with Web Audio — no image or audio files

## 🎮 Game Modes

| Mode | Gameplay | Focus |
|------|----------|-------|
| 🎈 Balloon Pop | Letter balloons drift down; pop them by pressing the right key | Key recognition |
| 👾 Monster Rush | Type to repel approaching monsters; Bosses need a full word | Keys + words |
| 🐣 Pet Feeding | Type the right word to feed your pet; it hatches and evolves | Word spelling |
| 🐢 Turtle & Rabbit Race | Race the rabbit by typing sentences; typos stumble you | Sentence flow |

**Five difficulty levels, globally linked**: L1 home row → L2 all letters → L3 short words → L4 common words → L5 short sentences.

## 🚀 How to Play

**Option 1: Open directly**
Double-click `index.html` in the project — no install, no network, no server needed.

**Option 2: Clone the repo**
```bash
git clone https://github.com/wingwangsz/TypeQuest.git
cd TypeQuest
# double-click index.html
```

## 🧩 Project Structure

```
├── index.html              entry point
├── css/                    styles (base global / scenes / per-mode)
├── js/                     logic (app scene manager / storage / game modes)
├── docs/                   requirements and iteration notes
├── tests/                  unit tests and acceptance checklists
├── README.md               Chinese docs
└── README_EN.md            English docs
```

## 🛠 Tech Highlights

- Pure HTML / CSS / JS — **no framework, no dependencies, no network requests**
- All graphics drawn with SVG, all sound synthesized with Web Audio — no image or audio files
- Progress is saved in the browser `localStorage` and survives closing the tab (with in-memory fallback)
- Plain `<script>` tags (not ES modules) so it runs straight from `file://`

## 🧪 Tests & Acceptance

```bash
node tests/run.js        # unit tests: PASS 142 / FAIL 0 (words / scoring / levels / storage / achievements / game options)
node tests/dom-smoke.js  # DOM smoke: PASS 67 / FAIL 0 (headless Chrome via CDP, auto-detected, skips if absent)
```

`dom-smoke.js` needs no npm packages: it speaks the Chrome DevTools Protocol over Node's built-in `WebSocket`,
opens `file://index.html` and asserts keycap-highlight ownership, coach-toggle isolation, background-freeze,
scene hand-off, achievement ordering, progress reset, the lock-on input model, and a zero-error run.

Acceptance checklist and three-browser compatibility audit live in `tests/manual-checklist.md` and `tests/browser-compat.md`.

## 🤝 Contributing

Issues and PRs are welcome! To preview locally, just clone and double-click `index.html` — no build step required.

> During development this project used [libra](https://github.com/libra-tools/libra) (a git-compatible, AI-native version-control system) to manage versions and iteration context. On GitHub it is a standard git repository, so contributors can participate with plain git.

## 📄 License

[MIT License](./LICENSE) © 2026 hyman wang
