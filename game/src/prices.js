// CHAIN pricing + scoring constants. The whole economy lives here:
// one mechanic (letter prices) drives both the puzzle and the score.
export const PRICES = {
  A: 1, E: 1, I: 1, O: 1, N: 1, R: 1, T: 1, L: 1, S: 1, U: 1,
  D: 2, G: 2,
  B: 3, C: 3, M: 3, P: 3,
  F: 4, H: 4, V: 4, W: 4, Y: 4,
  K: 5,
  J: 8, X: 8,
  Q: 10, Z: 10,
};
export const BUDGET = 30; // coins per ladder, reset each ladder
export const HINT_COST = 3; // a hint shows the next word on the cheapest path
export const BASE_SCORE = 100; // finishing a ladder
export const COIN_VALUE = 10; // each unspent coin at the finish
export const UNDER_PAR_BONUS = 50; // per step under par
export const OVER_PAR_PENALTY = 25; // per step over par
export const OVER_PAR_LIMIT = 3; // steps beyond par+3 lose the ladder
export const PRICE_TIERS = [
  { price: 1, letters: 'AEIONRTLSU' },
  { price: 2, letters: 'DG' },
  { price: 3, letters: 'BCMP' },
  { price: 4, letters: 'FHVWY' },
  { price: 5, letters: 'K' },
  { price: 8, letters: 'JX' },
  { price: 10, letters: 'QZ' },
];

export function scoreFor(par, steps, coinsLeft) {
  // par is the BFS shortest path, so steps can never be UNDER par:
  // the +50 is a clean-run bonus for finishing exactly on par.
  // (Gemini design review 2026-12-04 caught the unreachable +50x(par-steps) term.)
  const base = BASE_SCORE + COIN_VALUE * coinsLeft;
  if (steps <= par) return base + UNDER_PAR_BONUS;
  return base - OVER_PAR_PENALTY * (steps - par);
}
