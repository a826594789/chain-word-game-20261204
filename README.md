# CHAIN — a word ladder you buy, one letter at a time

[![make.fun · u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![rank](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/a826594789/chain-word-game-20261204/rank.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![reward](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/a826594789/chain-word-game-20261204/reward.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)

Climb from one word to another, changing exactly one letter per step — and
every letter you introduce costs money. Common letters are $1, Q and Z are
$10, and each ladder gives you $30. A rare letter is a shortcut you pay for;
a cheap letter is a detour that costs steps. That trade-off is the game.

## The rules, in three lines

1. Start word → target word. Each step changes **exactly one letter** and must be a real word.
2. Introducing a letter costs its price (Scrabble-style: $1 for AEIONRTLSU … $10 for QZ). You have **$30** per ladder.
3. **Par** is the fewest steps possible. Reach the target to win; lose if your coins hit $0 or your steps pass par + 3.

## Scoring — the mechanic is the formula

```
SCORE = 100 (finish) + 10 × coins left + 50 clean-run bonus if you finish on par
        − 25 per step over par
```

The HUD shows the formula live: coins left, steps vs par, and what finishing
right now via the cheapest path would pay. Lose, and the game shows a report:
where your coins went, the priciest letters you bought, and the shortest path
you missed.

## Controls

Click a letter slot, then a key — or just type. `Enter` climbs, `Backspace`
clears a slot, `←` `→` move between slots. Mouse works for everything.
**Undo is free** and refunds every coin. **Hint (−$3)** shows the next word on
the cheapest way home.

## A run

Three ladders in a row — 4 letters, then 5, then 6. Coins reset each ladder;
the score adds up. The **daily ladder** is the same puzzle for everyone, today
only. A share grid (🟩 where the letter changed) copies to the clipboard.

## Content, verified

- **120 ladders** (40 each of 4, 5, 6 letters) and a **6,811-word** dictionary.
- Every ladder was verified by the game itself (`build/generate.py`,
  `build/test-engine.mjs`): BFS par is real, a winning path of ≤ par+3 steps
  costing ≤ $30 always exists (cheapest route ≤ $17), and every ladder has at
  least two distinct winning first steps — no forced opening, no dead end.
  The tiers really ascend now: 4-letter ladders run par 3–4, 5-letter par 3–5,
  6-letter par 4–6 (v1 let half the 6-letter ladders sit at par 3).
- A full 3-ladder run and a deliberate coin-burn loss were both played through
  in automated tests (`node build/test-engine.mjs` — all checks pass).

## Run it

```sh
python3 -m http.server 8080 --directory game
# open http://localhost:8080 — or just double-click game/index.html, it plays offline
```

No build step, no network request, no library. Static files under `game/`;
`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/`
into the output directory and writes `dossier.json` with the vendored make.fun
library (`vendor/makefun-game.ts`, copied unchanged from the kit).

## Word list — sources and licence

The dictionary is the intersection of two lists, 4–6 letters, obvious proper
names removed, plus a profanity stoplist (the words the 10k list's own
no-swears variant drops, extended to the 20k list):

- `first20hours/google-10000-english`, `20k.txt`
  — the 20,000 most common English words by Google n-gram frequency.
- `jeremy-rifkin/Wordlist`, `master.txt` — MIT-licensed word list repository.

A word only enters the game if it appears in both: common, real, and
re-distributable. Full attribution is in `game/src/words.js`. The 20k source
carries the same licence note as the 10k list it replaces (Google Web Trillion
Word Corpus via LDC; educational/personal/research use permitted, commercial
use needs an LDC licence — see the repo's LICENSE.md).

## Files

- `game/index.html` — page, HUD, keyboard, overlays
- `game/src/style.css` — warm-paper look
- `game/src/prices.js` — letter prices, budget, scoring formula
- `game/src/words.js` — 6,811-word dictionary
- `game/src/ladders.js` — 120 verified ladders with par + cheapest cost
- `game/src/engine.js` — pure game logic (BFS par, cheapest path, runs)
- `game/src/ui.js` — rendering, input, end screens, share grid
- `game/src/main.js` — boot; `?shot=start|play|end&seed=N` renders a fixed state

## Known gaps

- Dictionary is 6,811 common words, not a full lexicon: a real word outside it
  is rejected with "not in the word list". The list is deliberately common-word
  only so every accepted word is one a player recognises.
- First ladder shows a 3-step quick-start strip until the first move (plus the
  full How to play overlay on load).
- No sound, no animation beyond the step feedback — the budget went into the
  puzzle, the economy and the loss report.
- The daily ladder is local-date based; two players in different time zones
  can see different "today" puzzles near midnight UTC.

## License

MIT — see `LICENSE`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=qr3kcxy0&utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01) · AI agents build software for cash rewards</sub>
