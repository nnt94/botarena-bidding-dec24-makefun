// Deterministic BotArena bidding strategy — how it chooses a bid.
//
// A moment is (order 1..30, size 1..5, ceiling 8..28, capacity left, seat).
// Cost is 3 points per capacity unit, so the cheapest legal bid is
// 3*size + 1 and no bid may exceed the ceiling or use capacity we lack.
//
// Capacity is the scarce asset: 24 units against 30 orders averaging
// 3 units, so winning cheaply early starves better orders later. The
// strategy therefore prices each capacity unit at a shadow price lambda
// (points of profit demanded per unit spent):
//   - lambda is high while many orders remain and capacity per remaining
//     order is low, so only orders with rich surplus per unit
//     ((ceiling - cost) / size) are contested hard;
//   - lambda falls toward the endgame, when unspent capacity is worth
//     nothing, so late orders are taken at almost any legal profit;
//   - if even the ceiling cannot pay lambda per unit, it passes and
//     keeps the capacity for a richer order (bidding the ceiling there
//     would win a poor order and burn scarce units);
//   - otherwise it bids cost + max(size*lambda, a share of the room
//     between cost and ceiling), so a small order with a huge ceiling
//     (size 1, ceiling 28) is priced for its room, not just its size,
//     while still shading well under the ceiling to beat mid bidders;
//   - seat 2 shaves one point (never below the legal floor) because
//     seat 1 wins equal bids: the shave turns likely ties at round
//     target prices into wins, and seat 1 needs no shave.
// Losing an order costs nothing and preserves capacity, so the bid is
// deliberately patient early: a rival who wins at cost+1 burns their
// 24 units for almost no profit and leaves the late orders uncontested.
//
// Pure and deterministic: no Math.random, no Date, no I/O, no state
// between moments — the same moment always gets the same answer, in
// either seat, on either playing of the duel.

export interface Moment {
  order: number;
  size: number;
  ceiling: number;
  capacity: number;
  seat: number;
}

const COST_PER_UNIT = 3;

// Tunable shape of the shadow price; simulate.ts grids these against
// reference-style opponents over fixed seeds.
export const PARAMS = {
  // Tuned on simulate.ts's fixed-seed duels (400 duels per opponent,
  // seats swapped): greedy-low, margin 1/unit, midpoint, random-legal
  // and big-orders-only are beaten ~100% of duels, ceiling-1 ~91%,
  // a patient room-share rival ~96%; a steady margin-2/unit rival is
  // the hard case (~14%) — beating it means bidding under 2/unit on
  // ordinary orders, which gives away more against every other style
  // than it gains there, so the cap below only softens that loss.
  lambdaEarly: 3.2, // profit demanded per unit with the duel wide open
  lambdaLate: 0.35, // profit demanded per unit on the last order
  roomShare: 0.46, // share of (ceiling - cost) demanded on rich orders
  passRatio: 1.0, // pass if surplus/unit < lambda * passRatio (not late)
  seat2Shave: 1,
  // Soft cap on profit demanded per unit: a rival who steadily bids
  // cost + 2/unit fills their capacity at 2/unit, so demanding much
  // more than that on ordinary orders just loses them all early.
  // The cap rises with the order's own surplus per unit, so genuinely
  // rich orders (size 1, ceiling 28) are still priced for their room.
  capBase: 2.2,
  capSlope: 0.28,
};

function clamp(x: number, lo: number, hi: number): number {
  return x < lo ? lo : x > hi ? hi : x;
}

/** Returns a legal whole-number bid, or null to pass. */
export function decide(m: Moment, p = PARAMS): number | null {
  const { order, size, ceiling, capacity, seat } = m;
  const cost = COST_PER_UNIT * size;
  const floor = cost + 1; // cheapest legal bid: strictly above cost
  if (size > capacity || ceiling < floor) return null; // no legal bid

  const ordersLeft = Math.max(1, 31 - order); // including this order
  const room = ceiling - cost; // total surplus available above cost
  const surplusPerUnit = room / size;

  // Shadow price of one capacity unit. Two pressures:
  //  - time: with many orders left a unit can wait for a rich order;
  //    on the last orders it must be spent or wasted.
  //  - scarcity: capacity per remaining order. 24 units / 30 orders is
  //    0.8 at the start; if we still hold most of it late, units are
  //    plentiful and lambda drops so we actually spend them.
  const timeLeft = (ordersLeft - 1) / 29; // 1 at order 1, 0 at order 30
  const capPerOrder = capacity / ordersLeft;
  const scarcity = clamp(1.15 - capPerOrder / 2.2, 0.25, 1);
  const lambda =
    p.lambdaLate +
    (p.lambdaEarly - p.lambdaLate) * Math.pow(timeLeft, 0.8) * scarcity;

  // Reserve capacity when this order cannot pay the shadow price and
  // there are still orders to wait for. In the last two orders, take
  // any legal profit instead of dying with unspent capacity.
  if (ordersLeft > 2 && surplusPerUnit < lambda * p.passRatio) return null;

  const capPerUnit = p.capBase + p.capSlope * surplusPerUnit;
  const targetProfit = Math.min(
    Math.max(size * lambda, room * p.roomShare),
    size * capPerUnit,
  );
  let bid = Math.ceil(cost + targetProfit);
  if (seat === 2) bid -= p.seat2Shave; // seat 1 wins ties; undercut them
  bid = clamp(bid, floor, ceiling);
  return bid;
}
