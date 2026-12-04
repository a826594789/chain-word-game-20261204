// CHAIN ui: DOM rendering + input. All game state lives in the engine (engine.js).
import {
  PRICES, BUDGET, HINT_COST, scoreFor, LADDERS,
} from './engine.js';
import { OVER_PAR_LIMIT } from './prices.js';
import { Run, Ladder, pickRun, dailyLadder, shortestPath, cheapestPath } from './engine.js';

const $ = (s) => document.querySelector(s);
const KEY_ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];

let run = null;
let ladder = null;
let draft = []; // per-position draft letters (null = keep current word's letter)
let sel = 0; // selected slot
let lastHint = null;
let coachDismissed = false; // first-ladder quick-start strip, dismissed for the session

export function boot(opts = {}) {
  const params = new URLSearchParams(location.search);
  const shot = params.get('shot') || opts.shot || null;
  const seed = Number(params.get('seed') || opts.seed || 20261204);
  const ladders = pickRun(seed);
  run = new Run(ladders);
  ladder = run.current;
  resetDraft();
  buildKeyboard();
  bindButtons();
  bindKeys();
  render();
  if (shot === 'start') {
    showHowTo();
  } else if (shot === 'coach') {
    hideHowTo(); // first ladder, no auto-play: the coach strip is visible
  } else if (shot === 'play') {
    hideHowTo();
    playShortest(2);
  } else if (shot === 'end') {
    hideHowTo();
    playShortest(Infinity);
    if (ladder.status === 'won') showEnd(true);
  } else {
    showHowTo();
  }
}

function playShortest(n) {
  const path = shortestPath(ladder.start, ladder.target) || [];
  let count = 0;
  for (const w of path.slice(1)) {
    if (count >= n) break;
    const r = ladder.step(w);
    if (!r.ok) break;
    count++;
  }
  resetDraft();
  render();
}

function resetDraft() {
  draft = ladder.current.split('').map(() => null);
  sel = 0;
  lastHint = null;
}

function draftWord() {
  return ladder.current.split('').map((c, i) => draft[i] ?? c).join('');
}

function changedPositions() {
  const cur = ladder.current;
  const out = [];
  draft.forEach((d, i) => { if (d !== null && d !== cur[i]) out.push(i); });
  return out;
}

// ---- rendering ----
function render() {
  renderHud();
  renderChain();
  renderDraft();
  renderCoach();
  renderMessage(window.__chainMsg || '', window.__chainMsgKind || '');
  renderButtons();
  const warn = $('#warn');
  const home = ladder.status === 'playing' ? ladder.cheapestHome() : null;
  if (home && !home.affordable) {
    warn.innerHTML = `⚠ You can't afford the cheapest way home — it costs <b>$${home.cost}</b> and you have <b>$${ladder.coins}</b>. <b>Undo</b> is free and refunds every coin.`;
    warn.className = 'banner warn show';
  } else {
    warn.className = 'banner warn';
    warn.innerHTML = '';
  }
}

function renderHud() {
  $('#hud-ladder').textContent = `${run.index + 1} / ${run.ladders.length}`;
  $('#hud-ladder-sub').textContent = `${ladder.len} letters`;
  const coinsEl = $('#hud-coins');
  coinsEl.textContent = `$${ladder.coins}`;
  coinsEl.parentElement.classList.toggle('coins-low', ladder.coins <= 5);
  $('#hud-coins-sub').textContent = `of $${BUDGET}`;
  $('#hud-steps').textContent = `${ladder.steps} / ${ladder.par}`;
  $('#hud-steps-sub').textContent = ladder.steps > ladder.par ? `+${ladder.steps - ladder.par} over par` : 'par';
  $('#hud-score').textContent = run.total + (ladder.status === 'won' ? ladder.score() : 0);
  $('#hud-score-sub').textContent = 'total so far';
  const proj = ladder.status === 'playing' ? ladder.projectedScore() : null;
  $('#hud-proj').textContent = proj === null ? '—' : proj;
  $('#hud-proj-sub').textContent = proj === null ? 'finish via cheapest path' : 'if you finish cheapest';
}

function renderChain() {
  const el = $('#chain');
  let html = '';
  ladder.path.forEach((w, idx) => {
    if (idx === 0) {
      html += `<div class="row"><span class="stepno">0</span><span class="word">${w}</span><span class="cost free">START</span></div>`;
    } else {
      const prev = ladder.path[idx - 1];
      const pos = prev.split('').findIndex((c, i) => c !== w[i]);
      const spent = ladder.spent[idx - 1];
      const letters = w.split('').map((c, i) => (i === pos ? `<span class="chg">${c}</span>` : c)).join('');
      html += `<div class="row"><span class="stepno">${idx}</span><span class="word">${letters}</span><span class="cost">−$${spent.cost} · ${spent.letter}</span></div>`;
    }
  });
  html += `<div class="goal"><span class="lbl">Climb to</span><span class="tgt">${ladder.target} <span class="par">par ${ladder.par} · cheapest $${ladder.cheapest}</span></span></div>`;
  el.innerHTML = html;
}

function renderDraft() {
  const cur = ladder.current;
  const changed = changedPositions();
  const slots = $('#slots');
  let html = '';
  for (let i = 0; i < ladder.len; i++) {
    const d = draft[i];
    const isChanged = d !== null && d !== cur[i];
    const price = isChanged ? PRICES[d] : null;
    const letter = d ?? cur[i];
    const cls = d === null ? 'orig' : 'draft';
    html += `<div class="slot${sel === i ? ' sel' : ''}" data-pos="${i}">
      <span class="price${price === 1 ? ' free' : ''}">${price === null ? '' : '$' + price}</span>
      <span class="letter ${cls}">${letter}</span></div>`;
  }
  slots.innerHTML = html;
  slots.querySelectorAll('.slot').forEach((s) => {
    s.addEventListener('click', () => { sel = Number(s.dataset.pos); renderDraft(); });
  });
  const hint = $('#draft-hint');
  if (ladder.status !== 'playing') {
    hint.textContent = '';
  } else if (changed.length === 0) {
    hint.textContent = 'Tap a letter slot, then pick a letter — change exactly one.';
  } else if (changed.length === 1) {
    const i = changed[0];
    hint.textContent = `Changing ${cur[i]} → ${draft[i]} costs $${PRICES[draft[i]]}. Press Enter to climb.`;
  } else {
    hint.textContent = 'Only one letter may change per step — fix the extra slot.';
  }
  if (lastHint) {
    hint.textContent = `Hint: try ${lastHint.word} next (cheapest way home).`;
  }
}

// First-ladder coach strip: visible only on ladder 1 before the first step.
function renderCoach() {
  const el = $('#coach');
  const show = !coachDismissed && run && run.index === 0 && ladder
    && ladder.status === 'playing' && ladder.steps === 0 && ladder.path.length === 1;
  el.classList.toggle('show', show);
}

function renderMessage(msg, kind = '') {
  const el = $('#msg');
  el.textContent = msg;
  el.className = 'msg' + (kind ? ' ' + kind : '');
}

function setMessage(msg, kind = '') {
  window.__chainMsg = msg;
  window.__chainMsgKind = kind;
  renderMessage(msg, kind);
}

function renderButtons() {
  $('#btn-undo').disabled = !(ladder.status === 'playing' && ladder.path.length > 1);
  $('#btn-hint').disabled = !(ladder.status === 'playing' && ladder.coins >= HINT_COST);
  $('#btn-hint').textContent = `Hint −$${HINT_COST}`;
  $('#btn-giveup').disabled = ladder.status !== 'playing';
  $('#btn-submit').disabled = ladder.status !== 'playing';
}

// ---- input ----
function buildKeyboard() {
  const kbd = $('#kbd');
  kbd.innerHTML = '';
  for (const row of KEY_ROWS) {
    const div = document.createElement('div');
    div.className = 'krow';
    for (const ch of row) {
      const b = document.createElement('button');
      b.className = 'key';
      b.innerHTML = `<span class="k">${ch}</span><span class="p p${PRICES[ch]}">$${PRICES[ch]}</span>`;
      b.addEventListener('click', () => typeLetter(ch));
      div.appendChild(b);
    }
    if (row === 'ZXCVBNM') {
      const back = document.createElement('button');
      back.className = 'key wide';
      back.textContent = '⌫';
      back.addEventListener('click', backspace);
      div.appendChild(back);
      const enter = document.createElement('button');
      enter.className = 'key wide';
      enter.textContent = 'ENTER';
      enter.addEventListener('click', submitDraft);
      div.appendChild(enter);
    }
    kbd.appendChild(div);
  }
}

function typeLetter(ch) {
  if (ladder.status !== 'playing') return;
  draft[sel] = ch;
  lastHint = null;
  if (sel < ladder.len - 1) sel++;
  renderDraft();
  renderMessage('');
}

function backspace() {
  if (ladder.status !== 'playing') return;
  draft[sel] = null;
  if (sel > 0) sel--;
  lastHint = null;
  renderDraft();
  renderMessage('');
}

function submitDraft() {
  if (ladder.status !== 'playing') return;
  const changed = changedPositions();
  if (changed.length === 0) {
    setMessage('Change exactly one letter first.', 'err');
    return;
  }
  if (changed.length > 1) {
    setMessage('Only one letter may change per step.', 'err');
    return;
  }
  const word = draftWord();
  const r = ladder.step(word);
  if (!r.ok) {
    setMessage(r.reason, 'err');
    return;
  }
  const pos = changed[0];
  setMessage(`${ladder.path[ladder.path.length - 2]} → ${word}: paid $${r.cost} for ${r.letter}, $${ladder.coins} left.`, 'ok');
  resetDraft();
  render();
  if (ladder.status === 'won') {
    setTimeout(() => showEnd(true), 350);
  } else if (ladder.status === 'lost') {
    setTimeout(() => showEnd(false), 350);
  }
}

function bindButtons() {
  $('#btn-submit').addEventListener('click', submitDraft);
  $('#btn-undo').addEventListener('click', () => {
    if (ladder.undo()) {
      setMessage('Undid one step — coins refunded.', 'ok');
      resetDraft();
      render();
    }
  });
  $('#btn-hint').addEventListener('click', () => {
    const h = ladder.hint();
    if (!h) return;
    if (h.error) { setMessage(h.error, 'err'); return; }
    lastHint = h;
    setMessage(`Hint −$${HINT_COST}: the cheapest way home starts with ${h.word}.`, 'ok');
    render();
  });
  $('#btn-giveup').addEventListener('click', () => {
    ladder.giveUp();
    render();
    showEnd(false);
  });
  $('#btn-new').addEventListener('click', () => {
    const seed = Math.floor(Math.random() * 1e9);
    run = new Run(pickRun(seed));
    ladder = run.current;
    hideEnd();
    resetDraft();
    setMessage('New run — 3 fresh ladders.', 'ok');
    render();
  });
  $('#btn-daily').addEventListener('click', () => {
    const d = dailyLadder();
    // Daily run: today's ladder first, then two more of the same length band.
    const same = LADDERS.filter((x) => x.s.length === d.s.length && x !== d);
    run = new Run([d, same[0], same[1]]);
    ladder = run.current;
    hideEnd();
    resetDraft();
    setMessage(`Daily ladder: ${d.s} → ${d.e}. Same for everyone today.`, 'ok');
    render();
  });
  $('#btn-howto').addEventListener('click', showHowTo);
  $('#btn-close-howto').addEventListener('click', hideHowTo);
  $('#btn-coach-x').addEventListener('click', () => { coachDismissed = true; renderCoach(); });
  const nb = $('#btn-next');
  if (nb) nb.addEventListener('click', () => {
    hideEnd();
    const next = run.finishLadder();
    if (next) {
      ladder = next;
      resetDraft();
      setMessage(`Ladder ${run.index + 1}: ${ladder.start} → ${ladder.target}.`, 'ok');
      render();
    } else {
      showRunEnd();
    }
  });
  const ag = $('#btn-again');
  if (ag) ag.addEventListener('click', () => {
    hideEnd();
    const seed = Math.floor(Math.random() * 1e9);
    run = new Run(pickRun(seed));
    ladder = run.current;
    resetDraft();
    render();
  });
  const sh = $('#btn-share');
  if (sh) sh.addEventListener('click', () => {
    const text = shareText();
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text).then(
        () => setMessage('Copied — paste it anywhere.', 'ok'),
        () => setMessage(text, ''),
      );
    } else {
      setMessage(text, '');
    }
  });
}

function bindKeys() {
  document.addEventListener('keydown', (e) => {
    if (document.querySelector('.overlay.show')) {
      if (e.key === 'Escape') hideHowTo();
      return;
    }
    if (ladder.status !== 'playing') return;
    if (/^[a-zA-Z]$/.test(e.key)) typeLetter(e.key.toUpperCase());
    else if (e.key === 'Backspace') { e.preventDefault(); backspace(); }
    else if (e.key === 'Enter') submitDraft();
    else if (e.key === 'ArrowLeft') { sel = Math.max(0, sel - 1); renderDraft(); }
    else if (e.key === 'ArrowRight') { sel = Math.min(ladder.len - 1, sel + 1); renderDraft(); }
  });
}

// ---- overlays ----
function showHowTo() { $('#howto').classList.add('show'); }
function hideHowTo() { $('#howto').classList.remove('show'); }
function hideEnd() { $('#end').classList.remove('show'); }

function shareGrid(lad) {
  return lad.path.slice(1).map((w) => {
    const prev = lad.path[lad.path.indexOf(w) - 1];
    return w.split('').map((c, i) => (c !== prev[i] ? '🟩' : '⬜')).join('');
  }).join('\n');
}

function shareText() {
  const lad = ladder;
  const lines = [
    `CHAIN — ${lad.start} → ${lad.target} in ${lad.steps} steps (par ${lad.par}), $${lad.coins} left, ${lad.score()} pts`,
    shareGrid(lad),
    'Play CHAIN: 120 ladders · 6,811 words · one letter at a time',
  ];
  return lines.join('\n');
}

function showEnd(won) {
  const rep = ladder.report();
  const panel = $('#end-panel');
  const nextBtn = $('#btn-next');
  if (won) {
    const s = ladder.score();
    const bonus = ladder.steps <= ladder.par ? `+50 clean-run bonus (finished on par ${ladder.par})` : `−$${25 * (ladder.steps - ladder.par)} for ${ladder.steps - ladder.par} step(s) over par`;
    panel.innerHTML = `
      <h2>🎉 Ladder cleared!</h2>
      <p class="big">${ladder.start} → ${ladder.target} in <b>${ladder.steps}</b> steps (par ${ladder.par})</p>
      <div class="score-lines">
        <div>Finish ……………………… 100</div>
        <div>Coins left $${ladder.coins} × 10 …… +${10 * ladder.coins}</div>
        <div>${bonus}</div>
        <div class="tot">Ladder score ………… ${s} pts</div>
        <div>Run total so far …… ${run.total + s} pts</div>
      </div>
      <div class="share-grid">${shareGrid(ladder).replace(/\n/g, '<br>')}</div>
      <div class="center mt">
        <button class="btn primary" id="btn-share">Copy share grid</button>
        <button class="btn" id="btn-next">${run.index + 1 < run.ladders.length ? 'Next ladder →' : 'See run total →'}</button>
      </div>`;
  } else {
    const reason = rep.loseReason === 'coins'
      ? `You ran out of coins — every step buys its new letter, and the till hit $0 before ${ladder.target}.`
      : rep.loseReason === 'steps'
        ? `You went ${ladder.steps - ladder.par} steps over par ${ladder.par} (limit par + ${OVER_PAR_LIMIT}).`
        : 'You gave up this ladder.';
    const priciest = rep.priciest.map(([L, c]) => `${L} ($${c})`).join(', ') || '—';
    panel.innerHTML = `
      <h2>Ladder lost</h2>
      <p class="big">${reason}</p>
      <div class="report">
        <h3>Why it went wrong</h3>
        <p>You spent <b>$${rep.coinsSpent}</b> in ${rep.steps} steps. Priciest letters: <b>${priciest}</b>.
        The cheapest route home from ${ladder.start} costs only <b>$${rep.cheapestCost}</b> — expensive letters are shortcuts you pay for.</p>
        <h3>The shortest path (par ${rep.par})</h3>
        <div class="path">${rep.shortestPath.join(' → ')}</div>
        <p class="small">Undo is free and refunds every coin — a bad buy never has to end the run.</p>
      </div>
      <div class="center mt">
        <button class="btn primary" id="btn-next">${run.index + 1 < run.ladders.length ? 'Next ladder →' : 'See run total →'}</button>
      </div>`;
  }
  $('#end').classList.add('show');
  // rebind buttons inside the freshly written panel
  const share = $('#btn-share');
  if (share) share.addEventListener('click', () => {
    const text = shareText();
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => setMessage('Copied — paste it anywhere.', 'ok'));
  });
  $('#btn-next').addEventListener('click', () => {
    hideEnd();
    const next = run.finishLadder();
    if (next) {
      ladder = next;
      resetDraft();
      setMessage(`Ladder ${run.index + 1}: ${ladder.start} → ${ladder.target}.`, 'ok');
      render();
    } else {
      showRunEnd();
    }
  });
}

function showRunEnd() {
  const panel = $('#end-panel');
  panel.innerHTML = `
    <h2>Run complete</h2>
    <p class="big">3 ladders · total <b>${run.total} pts</b></p>
    <p>Every ladder was winnable — the cheapest route through each one costs $17 at most, against a $30 purse.
    Play again for a new set, or take the daily ladder: the same puzzle for everyone, today only.</p>
    <div class="center mt">
      <button class="btn primary" id="btn-again">Play again</button>
    </div>`;
  $('#end').classList.add('show');
  $('#btn-again').addEventListener('click', () => {
    hideEnd();
    const seed = Math.floor(Math.random() * 1e9);
    run = new Run(pickRun(seed));
    ladder = run.current;
    resetDraft();
    render();
  });
}
