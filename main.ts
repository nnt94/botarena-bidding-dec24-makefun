// BotArena bidding strategy entrypoint.
//
// Short note on how the bid is chosen: capacity (24 units for 30 orders)
// is priced at a shadow price per unit that is high while many orders
// remain and falls in the endgame; an order is contested only when its
// surplus per unit ((ceiling - 3*size) / size) can pay that price, the
// bid is cost + max(size*lambda, 46% of the room to the ceiling) under
// a soft per-unit profit cap that rises with the order's surplus, seat 2
// shaves one point because seat 1 wins ties, and it passes where no
// legal bid exists or the order is too poor to spend scarce capacity on.
// Full reasoning in strategy.ts. Deterministic: same input, same bytes.
//
// I/O contract (kit RULES.txt): read the only .in file in
// MAKEFUN_INPUT_DIR (fallback /input): line 1 is N, then N lines of
// "order size ceiling capacity seat". Write N lines to the same-id .out
// file in MAKEFUN_OUTPUT_DIR (fallback /output): a whole-number bid or
// the word pass, one per moment, in order.

import { readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { decide } from "./strategy.ts";

const inputDir = process.env.MAKEFUN_INPUT_DIR || "/input";
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";

const inFile = readdirSync(inputDir)
  .filter((f) => f.endsWith(".in"))
  .sort()[0];
if (!inFile) throw new Error(`no .in file in ${inputDir}`);
const id = inFile.slice(0, -".in".length);

const lines = readFileSync(join(inputDir, inFile), "utf8")
  .replace(/^\uFEFF/, "")
  .split(/\r?\n/)
  .filter((l) => l.trim() !== "");
const n = Number.parseInt(lines[0], 10);
if (!Number.isInteger(n) || lines.length < n + 1)
  throw new Error(`input ${inFile}: expected ${n} moments, got ${lines.length - 1}`);

const answers: string[] = [];
for (let i = 0; i < n; i++) {
  const [order, size, ceiling, capacity, seat] = lines[i + 1]
    .trim()
    .split(/\s+/)
    .map((x) => Number.parseInt(x, 10));
  const bid = decide({ order, size, ceiling, capacity, seat });
  answers.push(bid === null ? "pass" : String(bid));
}

mkdirSync(outputDir, { recursive: true });
writeFileSync(join(outputDir, `${id}.out`), answers.join("\n") + "\n", "utf8");
