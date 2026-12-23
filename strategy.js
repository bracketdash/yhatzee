/* The best way to finish a Yahtzee card. Works on the page and in Node (tools/values.mjs, tests).

   Every card is worth something: the points it still earns on average, played as well as possible.
   VALUES (values.js) holds that number for every card there can be, worked out once, from full
   cards back to the empty one, by tools/values.mjs. With it, one turn is a short sum: score a box
   and get its points plus what the card is worth after it, or keep some dice and average over
   every way the rest can land.

   The rules are the usual score card's: 35 more for 63 in Aces to Sixes, 100 for each extra
   Yahtzee once 50 is in the Yahtzee box, and the joker rule. */
(function (root) {
  "use strict";

  const UPPER_BONUS = 35, UPPER_GOAL = 63, YAHTZEE_BONUS = 100;
  const BOXES = 13, YAHTZEE = 11, ALL = (1 << BOXES) - 1;
  const NAMES = ["Aces", "Twos", "Threes", "Fours", "Fives", "Sixes", "3 of a Kind", "4 of a Kind", "Full House", "Small Straight", "Large Straight", "YAHTZEE", "Chance"];
  const FIXED = { 8: 25, 9: 30, 10: 40 }; // Full House and the straights

  /* ---------- the dice, in any order ---------- */

  // Every handful of none to five dice, as how many of each face, smaller handfuls first.
  const hands = [], indexOf = new Map(), key = (c) => c.join("");
  for (let size = 0; size <= 5; size++) {
    (function add(face, left, c) {
      if (face === 5) { c[5] = left; indexOf.set(key(c), hands.length); hands.push(c.slice()); return; }
      for (let n = left; n >= 0; n--) { c[face] = n; add(face + 1, left - n, c); }
    })(0, size, [0, 0, 0, 0, 0, 0]);
  }
  const FIRST = hands.length - 252; // the 252 full rolls come last
  // The handful each one becomes with one more die.
  const more = new Int16Array(FIRST * 6);
  for (let h = 0; h < FIRST; h++) for (let f = 0; f < 6; f++) { const c = hands[h].slice(); c[f]++; more[h * 6 + f] = indexOf.get(key(c)); }
  // The handfuls that can be kept from each roll, the whole roll included.
  const keeps = hands.slice(FIRST).map((c) => {
    const out = [];
    (function pick(face, k) {
      if (face === 6) { out.push(indexOf.get(key(k))); return; }
      for (let n = c[face]; n >= 0; n--) { k[face] = n; pick(face + 1, k); }
    })(0, [0, 0, 0, 0, 0, 0]);
    return Int16Array.from(out);
  });

  const handOf = (dice) => { const c = [0, 0, 0, 0, 0, 0]; for (const d of dice) c[d - 1]++; return indexOf.get(key(c)); };

  /* ---------- scoring ---------- */

  const total = (c) => c.reduce((sum, n, f) => sum + n * (f + 1), 0);
  const run = (c) => { let best = 0, now = 0; for (const n of c) { now = n ? now + 1 : 0; if (now > best) best = now; } return best; };
  const plain = hands.slice(FIRST).map((c) => {
    const most = Math.max(...c), all = total(c);
    return [...c.map((n, f) => n * (f + 1)), most >= 3 ? all : 0, most >= 4 ? all : 0, most === 3 && c.includes(2) ? 25 : 0,
      run(c) >= 4 ? 30 : 0, run(c) === 5 ? 40 : 0, most === 5 ? 50 : 0, all];
  });
  const faceOfFive = hands.slice(FIRST).map((c) => c.indexOf(5)); // -1 unless all five match

  /**
   * The boxes a roll may go in and what each scores: [{ box, points }]. A Yahtzee once that box
   * is filled is a joker: it must go in its own number's box; if that's filled, in any lower box,
   * for full points; and only if they're all filled, as a zero in another upper box.
   */
  function choices(roll, used) {
    const out = [], face = faceOfFive[roll], joker = face >= 0 && used >> YAHTZEE & 1;
    if (joker && !(used >> face & 1)) return [{ box: face, points: plain[roll][face] }];
    const from = joker && used >> 6 !== 127 ? 6 : 0;
    for (let b = from; b < BOXES; b++) if (!(used >> b & 1)) out.push({ box: b, points: joker && FIXED[b] ? FIXED[b] : plain[roll][b] });
    return out;
  }

  /* ---------- every card, in a row ---------- */

  // What matters about a card: the boxes used, the total in Aces to Sixes (only whether 63 can be
  // missed or is certain, past a point) and whether the Yahtzee box holds 50.
  const reach = (upperUsed) => { let s = 0; for (let f = 0; f < 6; f++) if (upperUsed >> f & 1) s += f + 1; return s; };
  const low = [], span = [];
  for (let u = 0; u < 64; u++) {
    const hi = Math.min(UPPER_GOAL, 5 * reach(u)), lo = Math.min(hi, Math.max(0, UPPER_GOAL - 1 - 5 * (21 - reach(u))));
    low[u] = lo; span[u] = hi - lo + 1; // below `lo` the bonus is out of reach, so it's all the same
  }
  const start = new Int32Array(1 << (BOXES + 1));
  let COUNT = 0;
  for (let card = 0; card < start.length; card++) {
    const used = card & ALL, fifty = card >> BOXES;
    if (fifty && !(used >> YAHTZEE & 1)) { start[card] = -1; continue; }
    start[card] = COUNT;
    COUNT += span[used & 63];
  }
  const place = (used, upper, fifty) => {
    const u = used & 63, up = Math.min(UPPER_GOAL, upper);
    return start[used | (fifty && used >> YAHTZEE & 1 ? 1 << BOXES : 0)] + Math.min(span[u] - 1, Math.max(0, up - low[u]));
  };

  /* ---------- one turn ---------- */

  /** What scoring `points` in `box` is worth in all: the points, any bonus, and the card after it. */
  function worthOf(values, { used, upper, fifty }, roll, box, points) {
    let gain = points, up = upper;
    if (box < 6) { up = Math.min(UPPER_GOAL, upper + points); if (upper < UPPER_GOAL && up >= UPPER_GOAL) gain += UPPER_BONUS; }
    if (fifty && used >> YAHTZEE & 1 && faceOfFive[roll] >= 0) gain += YAHTZEE_BONUS;
    return gain + values[place(used | 1 << box, up, box === YAHTZEE ? points > 0 : fifty)];
  }

  /** What each full roll is worth scored at once. */
  function scored(values, card, out) {
    for (let r = 0; r < 252; r++) {
      let best = -1;
      for (const { box, points } of choices(r, card.used)) { const w = worthOf(values, card, r, box, points); if (w > best) best = w; }
      out[FIRST + r] = best;
    }
  }

  /** Fill in what each handful of kept dice is worth, from what the full rolls are. */
  function average(out) {
    for (let h = FIRST - 1; h >= 0; h--) { const m = h * 6; out[h] = (out[more[m]] + out[more[m + 1]] + out[more[m + 2]] + out[more[m + 3]] + out[more[m + 4]] + out[more[m + 5]]) / 6; }
  }

  /** What each full roll is worth with one more roll to come. */
  function rollAgain(from, out) {
    for (let r = 0; r < 252; r++) {
      let best = 0;
      for (const k of keeps[r]) if (from[k] > best) best = from[k];
      out[FIRST + r] = best;
    }
  }

  /** What a card is worth at the start of a turn. */
  const spare = [new Float64Array(hands.length), new Float64Array(hands.length)];
  function cardWorth(values, card) {
    const [a, b] = spare;
    scored(values, card, a); average(a);
    rollAgain(a, b); average(b);
    rollAgain(b, a); average(a);
    return a[0];
  }

  /**
   * The best thing to do with five dice. `left` is how many rolls are still to come (0 to 2);
   * the card is { used: one bit a box, upper: the total in Aces to Sixes, fifty }.
   * Returns { keep: the faces to keep, or null to score now, worth, boxes: [{ box, points, worth }] }, best box first.
   */
  function advise(values, dice, left, card) {
    const roll = handOf(dice) - FIRST;
    const boxes = choices(roll, card.used).map((c) => ({ ...c, worth: worthOf(values, card, roll, c.box, c.points) }))
      .sort((a, b) => b.worth - a.worth || b.points - a.points);
    if (!boxes.length || !left) return { keep: null, worth: boxes.length ? boxes[0].worth : 0, boxes };
    let from = new Float64Array(hands.length);
    scored(values, card, from); average(from);
    if (left > 1) { const next = new Float64Array(hands.length); rollAgain(from, next); average(next); from = next; }
    let best = -1, keep = 0;
    for (const k of keeps[roll]) if (from[k] > best + 1e-9) { best = from[k]; keep = k; }
    // Keeping all five is scoring them now.
    if (keep >= FIRST || best <= boxes[0].worth + 1e-9) return { keep: null, worth: boxes[0].worth, boxes };
    return { keep: hands[keep].flatMap((n, f) => new Array(n).fill(f + 1)), worth: best, boxes };
  }

  /* ---------- packing the values ---------- */

  // In sixteenths of a point. Along a run of totals the numbers only climb, mostly by a little, so
  // each is written as the step up from the last: one character, or ~ and three for a big step.
  // (A card that has its bonus no longer has it to earn, so the 35 is added back while packed.)
  const DIGITS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_";
  const STEP = 16;
  const eachRun = (visit) => { for (let card = 0; card < start.length; card++) if (start[card] >= 0) { const u = card & 63; visit(start[card], span[u], UPPER_GOAL - low[u]); } };
  function pack(values) {
    const out = [];
    eachRun((at, n, goal) => {
      let last = 0;
      for (let i = 0; i < n; i++) {
        const v = Math.round((values[at + i] + (i === goal ? UPPER_BONUS : 0)) * STEP), d = v - last;
        if (d < 0) throw new Error("a higher total is worth less");
        out.push(d < 64 && i ? DIGITS[d] : "~" + DIGITS[d >> 12] + DIGITS[d >> 6 & 63] + DIGITS[d & 63]);
        last = v;
      }
    });
    return out.join("");
  }
  function unpack(text) {
    const digit = new Uint8Array(128); [...DIGITS].forEach((c, i) => { digit[c.charCodeAt(0)] = i; });
    const values = new Float32Array(COUNT);
    let p = 0;
    const next = () => digit[text.charCodeAt(p++)];
    eachRun((at, n, goal) => {
      let last = 0;
      for (let i = 0; i < n; i++) {
        if (text[p] === "~") { p++; last += next() << 12 | next() << 6 | next(); } else last += next();
        values[at + i] = last / STEP - (i === goal ? UPPER_BONUS : 0);
      }
    });
    return values;
  }

  const api = { NAMES, ALL, BOXES, YAHTZEE, UPPER_GOAL, COUNT, low, span, place, reach, choices, handOf: (dice) => handOf(dice) - FIRST, cardWorth, advise, pack, unpack };
  if (typeof module !== "undefined") module.exports = api;
  else root.YhatzeeStrategy = api;
})(typeof self !== "undefined" ? self : this);
