// Work out what every Yahtzee card is worth, and save it as values.js for the page.
//   node tools/values.mjs        (under a minute)
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
const S = createRequire(import.meta.url)("../strategy.js");

const values = new Float64Array(S.COUNT);
const boxesUsed = (used) => { let n = 0; for (; used; used &= used - 1) n++; return n; };
const cards = Array.from({ length: S.ALL + 1 }, (_, used) => used).sort((a, b) => boxesUsed(b) - boxesUsed(a));
// Fuller cards first: a card's worth needs only those with one more box used.
for (const used of cards) {
  if (used === S.ALL) continue; // a full card earns no more
  for (const fifty of used >> S.YAHTZEE & 1 ? [false, true] : [false]) {
    for (let i = 0; i < S.span[used & 63]; i++) {
      const upper = S.low[used & 63] + i;
      values[S.place(used, upper, fifty)] = S.cardWorth(values, { used, upper, fifty });
    }
  }
}
const text = S.pack(values);
writeFileSync(new URL("../values.js", import.meta.url),
  `/* What every Yahtzee card is still worth, played as well as possible: made by tools/values.mjs, read by strategy.js. */\nvar YHATZEE_VALUES = "${text}";\nif (typeof module !== "undefined") module.exports = YHATZEE_VALUES;\n`);
console.log(`An empty card is worth ${values[S.place(0, 0, false)].toFixed(4)} points. ${S.COUNT} cards, ${(text.length / 1024).toFixed(0)} KB.`);
