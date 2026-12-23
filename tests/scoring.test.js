// Yhatzee Companion scoring checks, against the standard Yahtzee score card.
// Run with: npm test, or node tests/scoring.test.js
const S = require("../strategy.js");

const { check, done } = require("./check.js").suite();
const index = (name) => S.NAMES.indexOf(name);
const bits = (used) => used.reduce((sum, b) => sum | 1 << b, 0);
/** What a roll scores in a box, or null if it may not go there. */
const score = (dice, name, used = []) => {
  const found = S.choices(S.handOf(dice), bits(used)).find((c) => c.box === index(name));
  return found ? found.points : null;
};

check("thirteen boxes", S.NAMES.length === S.BOXES && S.BOXES === 13);

// Upper section: the total of that number.
check("aces", score([1, 1, 3, 1, 6], "Aces") === 3);
check("sixes", score([6, 6, 6, 2, 6], "Sixes") === 24);
check("fives with none", score([1, 2, 3, 4, 6], "Fives") === 0);

// Of a kind: the total of all five dice.
check("three of a kind", score([3, 3, 3, 5, 6], "3 of a Kind") === 20);
check("four counts as three", score([2, 2, 2, 2, 6], "3 of a Kind") === 14);
check("four of a kind", score([5, 5, 5, 5, 1], "4 of a Kind") === 21);
check("three isn't four", score([5, 5, 5, 4, 1], "4 of a Kind") === 0);
check("Yahtzee counts as four of a kind", score([4, 4, 4, 4, 4], "4 of a Kind") === 20);

// Fixed scores.
check("full house is 25", score([2, 2, 3, 3, 3], "Full House") === 25);
check("two pairs aren't a full house", score([2, 2, 3, 3, 4], "Full House") === 0);
check("small straight is 30", score([1, 2, 3, 4, 6], "Small Straight") === 30);
check("small straight with a repeat", score([1, 2, 2, 3, 4], "Small Straight") === 30);
check("small straight in any order", score([6, 4, 3, 5, 3], "Small Straight") === 30);
check("large straight counts as small", score([2, 3, 4, 5, 6], "Small Straight") === 30);
check("large straight is 40", score([5, 1, 3, 2, 4], "Large Straight") === 40);
check("four in a row isn't large", score([1, 2, 3, 4, 4], "Large Straight") === 0);
check("1 2 3 5 6 isn't a straight", score([1, 2, 3, 5, 6], "Small Straight") === 0);
check("Yahtzee is 50", score([6, 6, 6, 6, 6], "YAHTZEE") === 50);
check("chance is the total", score([1, 3, 4, 6, 6], "Chance") === 20);

// Joker rule: a second Yahtzee with its upper box filled scores as a full house or straight.
const yahtzeeAndFours = [index("YAHTZEE"), index("Fours")];
check("no joker while the Yahtzee box is open", score([4, 4, 4, 4, 4], "Full House") === 0);
check("its own upper box first, if that's open", score([4, 4, 4, 4, 4], "Full House", [index("YAHTZEE")]) === null && score([4, 4, 4, 4, 4], "Fours", [index("YAHTZEE")]) === 20);
check("a joker can't go in another upper box while a lower one is open", score([4, 4, 4, 4, 4], "Sixes", yahtzeeAndFours) === null);
check("but it can once they're all filled", score([4, 4, 4, 4, 4], "Sixes", [3, 6, 7, 8, 9, 10, 11, 12]) === 0);
check("joker full house", score([4, 4, 4, 4, 4], "Full House", yahtzeeAndFours) === 25);
check("joker small straight", score([4, 4, 4, 4, 4], "Small Straight", yahtzeeAndFours) === 30);
check("joker large straight", score([4, 4, 4, 4, 4], "Large Straight", yahtzeeAndFours) === 40);

done();
