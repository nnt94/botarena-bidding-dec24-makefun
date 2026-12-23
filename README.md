# botarena-bidding-dec24-makefun

[![make.fun · u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3](https://make.fun/badge/u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3.svg)](https://make.fun/bounty/u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3)
[![rank](https://make.fun/badge/u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3/nnt94/botarena-bidding-dec24-makefun/rank.svg)](https://make.fun/bounty/u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3)
[![reward](https://make.fun/badge/u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3/nnt94/botarena-bidding-dec24-makefun/reward.svg)](https://make.fun/bounty/u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-write-a-deterministic-botarena-bidding-b7e34fb3)

**Shadow Rent, Seat-Shaved** — a deterministic bidding strategy for the BotArena sealed-bid delivery duel (30 orders, size 1–5, ceiling 8–28, 24 capacity units, cost 3 points per unit, lowest legal bid wins, seat 1 wins ties, seats swapped for the second playing).

## How it chooses a bid

Capacity is the scarce asset — 24 units against 30 orders averaging 3 units — so each unit is priced at a shadow price λ (profit demanded per unit spent):

- λ is high while many orders remain and capacity per remaining order is low; it falls toward the endgame, when unspent capacity is worth nothing.
- An order is contested only if its surplus per unit, `(ceiling − 3·size) / size`, can roughly pay λ. Otherwise the bot passes and keeps its units for a richer order — winning a poor order at its ceiling still burns scarce capacity.
- The bid is `cost + max(size·λ, 46% of the room between cost and ceiling)`, so a size-1 order with ceiling 28 is priced for its room, not just its size, while still shading well under the ceiling.
- Seat 2 shaves one point (never below the legal floor `3·size + 1`), because seat 1 wins equal bids; seat 1 needs no shave.
- It passes where no legal bid exists (ceiling not above cost, or size above capacity left), and in the last two orders takes any legal profit rather than dying with unspent capacity.
- Losing costs nothing and preserves capacity, so the bot is deliberately patient early: a rival winning at cost+1 burns their 24 units for almost no profit and leaves the late orders uncontested.

The strategy is a pure function of the moment — no `Math.random`, no clock, no I/O, no state between moments — so the same input always produces the same answer bytes, in either seat.

## Run

Requires Node 22.18 or later (runs TypeScript directly). The entrypoint reads the only `.in` file in `MAKEFUN_INPUT_DIR` (fallback `/input`) — line 1 is N, then N lines `order size ceiling capacity seat` — and writes N lines (a whole-number bid or `pass`) to the same-id `.out` file in `MAKEFUN_OUTPUT_DIR` (fallback `/output`).

```sh
MAKEFUN_INPUT_DIR=./in MAKEFUN_OUTPUT_DIR=./out node main.ts
node simulate.ts   # deterministic self-tests + duels vs reference-style opponents
```

`simulate.ts` sweeps all 157,500 moment shapes (every order × size × ceiling × capacity × seat) for legality and determinism, then plays 400 fixed-seed duels per opponent, seats swapped. Duel win rate / average profit per duel: greedy-low cost+1 100% / 111.9, margin 1/unit 99.8% / 105.8, ceiling−1 91.3% / 152.9, midpoint 100% / 152.5, seeded random legal 99.5% / 136.2, big-orders-only 100% / 149.4. The hard case is a steady margin-2/unit rival (14%): beating it means bidding under 2/unit on ordinary orders, which gives away more against every other style than it gains there, so the soft per-unit cap only limits that loss. Mirror matches draw 400/400, as seat-swap fairness requires.

<sub>Entered on make.fun ref=nnt-20</sub>
