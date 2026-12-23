// Deterministic self-tests and duel simulator (test code only; the
// strategy itself uses no randomness). Fixed seeds throughout, so
// `node simulate.ts` prints the same table on every run.
//
// Opponents are reference-style bots: greedy-low (cost+1), fixed margin
// per unit, ceiling-minus-1, the midpoint reference shape, a seeded
// random legal bidder, and a big-orders-only bidder. Each duel is 30
// orders played twice with seats swapped, exactly as the brief says;
// score is total profit (bid - 3*size over orders won) across both
// playings, and a duel is won on higher total profit.

import { decide, PARAMS, type Moment } from "./strategy.ts";

// --- validity + determinism sweep over every reachable moment shape ---
let checked = 0;
let bids = 0;
for (let order = 1; order <= 30; order++)
  for (let size = 1; size <= 5; size++)
    for (let ceiling = 8; ceiling <= 28; ceiling++)
      for (let capacity = 0; capacity <= 24; capacity++)
        for (const seat of [1, 2]) {
          const m: Moment = { order, size, ceiling, capacity, seat };
          const a = decide(m);
          const b = decide(m);
          if (a !== b) throw new Error(`nondeterministic at ${JSON.stringify(m)}`);
          const legal = size <= capacity && ceiling > 3 * size;
          if (a === null) {
            // passing is always legal
          } else {
            bids++;
            if (!legal || !Number.isInteger(a) || a <= 3 * size || a > ceiling)
              throw new Error(`illegal bid ${a} at ${JSON.stringify(m)}`);
          }
          if (!legal && a !== null)
            throw new Error(`bid where none is legal at ${JSON.stringify(m)}`);
          checked++;
        }
console.log(`validity sweep: ${checked} moments, ${bids} bids, all legal, deterministic`);

// --- seeded duel simulator ---
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Bot = (m: Moment) => number | null;
const legal = (m: Moment, bid: number) =>
  m.size <= m.capacity && bid > 3 * m.size && bid <= m.ceiling ? bid : null;

export const opponents: Record<string, (seed: number) => Bot> = {
  "greedy-low cost+1": () => (m) => legal(m, 3 * m.size + 1),
  "margin 1/unit": () => (m) => legal(m, 4 * m.size),
  "margin 2/unit": () => (m) => legal(m, 5 * m.size),
  "ceiling-1": () => (m) => legal(m, m.ceiling - 1) ?? legal(m, m.ceiling),
  midpoint: () => (m) =>
    legal(m, 3 * m.size + 1 + Math.floor((m.ceiling - 3 * m.size) / 2)),
  "random legal": (seed) => {
    const r = rng(seed * 7919 + 13);
    return (m) => {
      const lo = 3 * m.size + 1;
      if (m.size > m.capacity || m.ceiling < lo || r() < 0.2) return null;
      return lo + Math.floor(r() * (m.ceiling - lo + 1));
    };
  },
  "big orders only": () => (m) => (m.size >= 3 ? legal(m, 4 * m.size) : null),
  "mirror (self)": () => (m) => decide(m),
};

function playDuel(orders: { size: number; ceiling: number }[], me: Bot, opp: Bot, mySeat: number) {
  let myCap = 24;
  let oppCap = 24;
  let myProfit = 0;
  let oppProfit = 0;
  let myWins = 0;
  orders.forEach((o, i) => {
    const order = i + 1;
    const myBid = me({ order, size: o.size, ceiling: o.ceiling, capacity: myCap, seat: mySeat });
    const oppBid = opp({
      order,
      size: o.size,
      ceiling: o.ceiling,
      capacity: oppCap,
      seat: mySeat === 1 ? 2 : 1,
    });
    const mine =
      myBid !== null &&
      (oppBid === null || myBid < oppBid || (myBid === oppBid && mySeat === 1));
    const theirs =
      oppBid !== null &&
      (myBid === null || oppBid < myBid || (oppBid === myBid && mySeat === 2));
    if (mine && myBid !== null) {
      myCap -= o.size;
      myProfit += myBid - 3 * o.size;
      myWins++;
    } else if (theirs && oppBid !== null) {
      oppCap -= o.size;
      oppProfit += oppBid - 3 * o.size;
    }
  });
  return { myProfit, oppProfit, myWins, capLeft: myCap };
}

export function runMatch(makeOpp: (seed: number) => Bot, duels = 400, me: Bot = (m) => decide(m)) {
  let duelWins = 0;
  let draws = 0;
  let profit = 0;
  let oppProfit = 0;
  let wins = 0;
  let capLeft = 0;
  for (let seed = 1; seed <= duels; seed++) {
    const r = rng(seed * 104729 + 7);
    const orders = Array.from({ length: 30 }, () => ({
      size: 1 + Math.floor(r() * 5),
      ceiling: 8 + Math.floor(r() * 21),
    }));
    const a = playDuel(orders, me, makeOpp(seed), 1);
    const b = playDuel(orders, me, makeOpp(seed), 2);
    const mine = a.myProfit + b.myProfit;
    const theirs = a.oppProfit + b.oppProfit;
    if (mine > theirs) duelWins++;
    else if (mine === theirs) draws++;
    profit += mine;
    oppProfit += theirs;
    wins += a.myWins + b.myWins;
    capLeft += a.capLeft + b.capLeft;
  }
  return {
    duelWinPct: (100 * duelWins) / duels,
    draws,
    avgProfit: profit / duels,
    avgOppProfit: oppProfit / duels,
    avgOrdersWon: wins / (2 * duels),
    avgCapLeft: capLeft / (2 * duels),
  };
}

const isMain = process.argv[1]?.endsWith("simulate.ts");
if (isMain) console.log(`params ${JSON.stringify(PARAMS)}`);
for (const [name, make] of isMain ? Object.entries(opponents) : []) {
  const r = runMatch(make);
  console.log(
    `${name.padEnd(18)} duel wins ${r.duelWinPct.toFixed(1)}% (draws ${r.draws}) ` +
      `profit/duel ${r.avgProfit.toFixed(1)} vs ${r.avgOppProfit.toFixed(1)} ` +
      `orders won/playing ${r.avgOrdersWon.toFixed(1)} capacity left ${r.avgCapLeft.toFixed(1)}`,
  );
}
