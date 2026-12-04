// CHAIN engine: pure game logic, no DOM. Importable in Node for testing.
import { WORDS, WORD_SET } from './words.js';
import { LADDERS } from './ladders.js';
import {
  PRICES, BUDGET, HINT_COST, OVER_PAR_LIMIT, scoreFor,
} from './prices.js';

export { WORDS, WORD_SET, LADDERS, PRICES, BUDGET, HINT_COST, scoreFor };

// ---- word graph (one-letter neighbours via pattern buckets) ----
const bucketsByLen = new Map();
function bucketsFor(n) {
  if (!bucketsByLen.has(n)) {
    const b = new Map();
    for (const w of WORDS) {
      if (w.length !== n) continue;
      for (let i = 0; i < n; i++) {
        const key = w.slice(0, i) + '*' + w.slice(i + 1);
        if (!b.has(key)) b.set(key, []);
        b.get(key).push(w);
      }
    }
    bucketsByLen.set(n, b);
  }
  return bucketsByLen.get(n);
}

export function neighbors(word) {
  const b = bucketsFor(word.length);
  const out = [];
  for (let i = 0; i < word.length; i++) {
    const key = word.slice(0, i) + '*' + word.slice(i + 1);
    for (const v of b.get(key) || []) if (v !== word) out.push(v);
  }
  return out;
}

export function differByOne(a, b) {
  if (a.length !== b.length) return -1;
  let diff = -1;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) {
      if (diff >= 0) return -1;
      diff = i;
    }
  }
  return diff;
}

// ---- shortest path (BFS, unweighted: the par) ----
export function shortestPath(from, to) {
  if (from === to) return [from];
  const prev = new Map([[from, null]]);
  const q = [from];
  for (let h = 0; h < q.length; h++) {
    const u = q[h];
    for (const v of neighbors(u)) {
      if (!prev.has(v)) {
        prev.set(v, u);
        if (v === to) {
          const path = [v];
          let cur = v;
          while (prev.get(cur) !== null) { cur = prev.get(cur); path.unshift(cur); }
          return path;
        }
        q.push(v);
      }
    }
  }
  return null;
}

// ---- cheapest path (Dijkstra; step cost = price of the new letter) ----
export function cheapestPath(from, to) {
  const dist = new Map([[from, 0]]);
  const prev = new Map([[from, null]]);
  const open = [[0, from]];
  while (open.length) {
    open.sort((a, b) => a[0] - b[0]);
    const [c, u] = open.shift();
    if (c > dist.get(u)) continue;
    if (u === to) break;
    for (const v of neighbors(u)) {
      const i = differByOne(u, v);
      const nc = c + PRICES[v[i]];
      if (nc < (dist.get(v) ?? Infinity)) {
        dist.set(v, nc);
        prev.set(v, u);
        open.push([nc, v]);
      }
    }
  }
  if (!dist.has(to)) return null;
  const path = [to];
  let cur = to;
  while (prev.get(cur) !== null) { cur = prev.get(cur); path.unshift(cur); }
  return { cost: dist.get(to), path };
}

export function stepCost(from, to) {
  const i = differByOne(from, to);
  return i < 0 ? null : PRICES[to[i]];
}

// ---- one ladder ----
export class Ladder {
  constructor(ladder) {
    this.start = ladder.s;
    this.target = ladder.e;
    this.par = ladder.par;
    this.cheapest = ladder.cheap;
    this.len = this.start.length;
    this.path = [this.start];
    this.spent = []; // {letter, cost} per step
    this.coins = BUDGET;
    this.status = 'playing'; // playing | won | lost
    this.loseReason = null;
    this.hintsUsed = 0;
  }

  get current() { return this.path[this.path.length - 1]; }
  get steps() { return this.path.length - 1; }
  get coinsLeft() { return this.coins; }

  validate(word) {
    const w = word.toUpperCase();
    if (w.length !== this.len) return { ok: false, reason: `Must be ${this.len} letters.` };
    if (w === this.current) return { ok: false, reason: 'That is the word you are on.' };
    const i = differByOne(this.current, w);
    if (i < 0) return { ok: false, reason: 'Change exactly ONE letter.' };
    if (!WORD_SET.has(w)) return { ok: false, reason: `${w} is not in the word list.` };
    const cost = PRICES[w[i]];
    if (cost > this.coins) return { ok: false, reason: `${w[i]} costs $${cost} — you have $${this.coins}. Undo or pick a cheaper letter.` };
    return { ok: true, cost, pos: i, letter: w[i] };
  }

  // Every legal move the player could make right now, cheapest first.
  affordableMoves() {
    return neighbors(this.current)
      .map((w) => ({ word: w, cost: stepCost(this.current, w) }))
      .filter((m) => m.cost <= this.coins)
      .sort((a, b) => a.cost - b.cost);
  }

  step(word) {
    const v = this.validate(word);
    if (!v.ok) return v;
    this.path.push(word.toUpperCase());
    this.spent.push({ letter: v.letter, cost: v.cost });
    this.coins -= v.cost;
    if (this.current === this.target) {
      this.status = 'won';
    } else if (this.coins <= 0) {
      this.status = 'lost';
      this.loseReason = 'coins';
    } else if (this.steps > this.par + OVER_PAR_LIMIT) {
      this.status = 'lost';
      this.loseReason = 'steps';
    }
    return { ...v, status: this.status };
  }

  undo() {
    if (this.path.length <= 1 || this.status !== 'playing') return false;
    const last = this.spent.pop();
    this.coins += last.cost;
    this.path.pop();
    return true;
  }

  hint() {
    if (this.status !== 'playing') return null;
    if (this.coins < HINT_COST) return { error: `A hint costs $${HINT_COST} — you have $${this.coins}.` };
    const cp = cheapestPath(this.current, this.target);
    if (!cp || cp.path.length < 2) return null;
    this.coins -= HINT_COST;
    this.hintsUsed += 1;
    return { word: cp.path[1], cost: HINT_COST, fullPath: cp.path, fullCost: cp.cost };
  }

  giveUp() {
    if (this.status !== 'playing') return null;
    this.status = 'lost';
    this.loseReason = 'gave-up';
    return this.report();
  }

  // Cheapest way home from here, and whether the player can still afford it.
  // If not, the only moves are Undo (free, refunds) or Give up: never a silent dead end.
  cheapestHome() {
    const cp = cheapestPath(this.current, this.target);
    if (!cp) return null;
    return { cost: cp.cost, path: cp.path, affordable: cp.cost <= this.coins };
  }
  score() {
    return this.status === 'won' ? scoreFor(this.par, this.steps, this.coins) : 0;
  }

  projectedScore() {
    // What finishing right now, from here, would pay if the player walked
    // the cheapest path home: 100 + 10 x coins left after it + par bonus/penalty.
    const cp = cheapestPath(this.current, this.target);
    if (!cp) return null;
    const steps = this.steps + (cp.path.length - 1);
    const coins = this.coins - cp.cost;
    if (coins < 0 || steps > this.par + OVER_PAR_LIMIT) return null;
    return scoreFor(this.par, steps, coins);
  }

  report() {
    const sp = shortestPath(this.start, this.target);
    const cp = cheapestPath(this.start, this.target);
    const byLetter = {};
    for (const s of this.spent) byLetter[s.letter] = (byLetter[s.letter] || 0) + s.cost;
    const priciest = Object.entries(byLetter).sort((a, b) => b[1] - a[1]).slice(0, 3);
    return {
      status: this.status,
      loseReason: this.loseReason,
      steps: this.steps,
      par: this.par,
      coinsLeft: this.coins,
      coinsSpent: BUDGET - this.coins,
      priciest,
      shortestPath: sp,
      cheapestPath: cp ? cp.path : null,
      cheapestCost: cp ? cp.cost : null,
      score: this.score(),
    };
  }
}

// ---- a run: 3 ladders, easy -> medium -> hard ----
export function pickRun(seed) {
  const rnd = mulberry32(seed);
  const byLen = { 4: [], 5: [], 6: [] };
  for (const l of LADDERS) byLen[l.s.length].push(l);
  return [4, 5, 6].map((n) => byLen[n][Math.floor(rnd() * byLen[n].length)]);
}

export function dailyLadder(now = new Date()) {
  const day = Math.floor(now.getTime() / 86400000);
  return LADDERS[((day % LADDERS.length) + LADDERS.length) % LADDERS.length];
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Run {
  constructor(ladders) {
    this.ladders = ladders;
    this.index = 0;
    this.total = 0;
    this.ladder = new Ladder(ladders[0]);
    this.done = false;
  }

  get current() { return this.ladder; }

  finishLadder() {
    this.total += this.ladder.score();
    if (this.index + 1 >= this.ladders.length) {
      this.done = true;
      return null;
    }
    this.index += 1;
    this.ladder = new Ladder(this.ladders[this.index]);
    return this.ladder;
  }
}
