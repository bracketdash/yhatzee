// Does the advice really earn the most? Run with: npm test, or node tests/strategy.test.js
const S = require("../strategy.js");
const VALUES = S.unpack(require("../values.js"));
const Dice = require("playset/utils").dice;
const { check, done } = require("./check.js").suite();

const near = (a, b, by) => Math.abs(a - b) <= by;
const box = (name) => S.NAMES.indexOf(name);
const usedBut = (...names) => names.reduce((bits, n) => bits & ~(1 << box(n)), S.ALL);
const FRESH = { used: 0, upper: 0, fifty: false };
let seed = 7;
const rng = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);

/* ---------- the saved numbers ---------- */

check("an empty card is worth what perfect play is known to average, 254.59", near(VALUES[S.place(0, 0, false)], 254.59, 0.05), VALUES[S.place(0, 0, false)]);
check("a full card is worth nothing more", VALUES[S.place(S.ALL, 63, true)] === 0 && VALUES[S.place(S.ALL, 10, false)] === 0);
{
  // Any card, worked out again from the ones after it, gives the number that was saved.
  let worst = 0;
  for (let k = 0; k < 1500; k++) {
    const used = Math.floor(rng() * S.ALL), most = 5 * S.reach(used & 63);
    const card = { used, upper: Math.min(63, Math.floor(rng() * (most + 1))), fifty: !!(used >> S.YAHTZEE & 1) && rng() < 0.5 };
    worst = Math.max(worst, Math.abs(S.cardWorth(VALUES, card) - VALUES[S.place(card.used, card.upper, card.fifty)]));
  }
  check("1,500 cards worked out again match", worst < 0.07, worst);
}

/* ---------- one turn, the long way ---------- */

{
  // One box left, so a turn is all there is: try all 32 choices of dice to keep and every one of the
  // 6^k ways the rest can land, with no shortcuts, and compare.
  const slow = (dice, left, value) => {
    let best = value(dice);
    if (left) for (let pick = 0; pick < 31; pick++) {
      const keep = dice.filter((_, i) => pick >> i & 1), k = 5 - keep.length;
      let sum = 0;
      for (let r = 0; r < 6 ** k; r++) { const next = keep.slice(); for (let q = r, i = 0; i < k; i++, q = Math.floor(q / 6)) next.push(q % 6 + 1); sum += memo(next, left - 1, value); }
      best = Math.max(best, sum / 6 ** k);
    }
    return best;
  };
  let seen = new Map();
  const memo = (dice, left, value) => { const d = dice.slice().sort(), k = d.join("") + left; if (!seen.has(k)) seen.set(k, slow(d, left, value)); return seen.get(k); };
  for (const [name, upper] of [["YAHTZEE", 40], ["Large Straight", 40], ["Fours", 52], ["Chance", 63], ["Full House", 63]]) {
    seen = new Map();
    const card = { used: usedBut(name), upper, fifty: false };
    const value = (dice) => { const { points } = S.choices(S.handOf(dice), card.used)[0]; return points + (name === "Fours" && upper + points >= 63 ? 35 : 0); };
    let bad = null;
    for (let k = 0; k < 12; k++) {
      const dice = Dice.rollMany(5, 6, rng);
      for (const left of k < 6 ? [0, 1] : [2]) {
        const got = S.advise(VALUES, dice, left, card).worth, want = memo(dice, left, value);
        if (!near(got, want, 1e-6)) bad = { dice, left, got, want };
      }
    }
    check(`only ${name} left: the same as trying everything`, !bad, bad);
  }
}

/* ---------- what it says ---------- */

const advise = (dice, left, card = FRESH) => S.advise(VALUES, dice, left, card);
check("three 1s stay together", String(advise([1, 1, 1, 2, 4], 2).keep) === "1,1,1", advise([1, 1, 1, 2, 4], 2).keep);
check("four 6s stay together", String(advise([6, 6, 6, 6, 1], 1).keep) === "6,6,6,6");
check("a Yahtzee is taken", advise([5, 5, 5, 5, 5], 2).keep === null && advise([5, 5, 5, 5, 5], 2).boxes[0].box === box("YAHTZEE"));
check("a small straight on the first roll tries for the large one, for free", String(advise([1, 2, 3, 4, 6], 2).keep) === "1,2,3,4");
check("nothing to roll on the last roll", advise([1, 1, 1, 2, 4], 0).keep === null);
check("boxes come best first", advise([3, 3, 4, 5, 6], 0).boxes.every((b, i, all) => !i || all[i - 1].worth >= b.worth));
check("the 35 points count: three 4s finish the bonus", advise([4, 4, 4, 6, 6], 0, { used: usedBut("Fours", "3 of a Kind"), upper: 51, fifty: false }).boxes[0].box === box("Fours"));
check("a full card has nothing to do", advise([1, 2, 3, 4, 5], 2, { used: S.ALL, upper: 63, fifty: true }).boxes.length === 0);
{
  // `fifty` says nothing until the Yahtzee box is used, whatever it's set to.
  let differ = 0;
  for (let k = 0; k < 300; k++) {
    const card = { used: Math.floor(rng() * S.ALL) & ~(1 << S.YAHTZEE), upper: 0 }, dice = Array.from({ length: 5 }, () => 1 + Math.floor(rng() * (k % 3 ? 6 : 2)));
    const [yes, no] = [true, false].map((fifty) => JSON.stringify(advise(dice, k % 3, { ...card, fifty })));
    if (yes !== no) differ++;
  }
  check("no 100 for the first Yahtzee", differ === 0, differ);
}
{
  const card = { used: usedBut("Chance"), upper: 63, fifty: true };
  check("another Yahtzee is worth 100 once 50 is in the box", advise([1, 1, 1, 1, 1], 0, card).worth === 105 && advise([1, 1, 1, 1, 1], 0, { ...card, fifty: false }).worth === 5);
}

/* ---------- whole games ---------- */

{
  // Play it out: the average should come out near 254.6 (one game varies by about 60 either way).
  const games = 3000;
  let sum = 0;
  for (let g = 0; g < games; g++) {
    let card = { ...FRESH }, points = 0;
    while (card.used !== S.ALL) {
      let dice = Dice.rollMany(5, 6, rng), left = 2, a;
      while ((a = S.advise(VALUES, dice, left, card)).keep) { dice = [...a.keep, ...Dice.rollMany(5 - a.keep.length, 6, rng)]; left--; }
      const { box: b, points: p } = a.boxes[0], five = dice.every((d) => d === dice[0]);
      points += p + (five && card.fifty ? 100 : 0) + (b < 6 && card.upper < 63 && card.upper + p >= 63 ? 35 : 0);
      card = { used: card.used | 1 << b, upper: b < 6 ? card.upper + p : card.upper, fifty: b === S.YAHTZEE ? p > 0 : card.fifty };
    }
    sum += points;
  }
  check("3,000 games average close to 254.6", near(sum / games, 254.59, 4), sum / games);
}

done();
