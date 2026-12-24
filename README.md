# Yhatzee Companion

A helper for the classic dice game (usually spelled Yahtzee): tell it your dice, and it says which to keep and which to roll again, or which box to score, to finish with the most points.

1. Go here: https://bracketdash.github.io/yhatzee/
2. Type your five dice. Each face moves you on to the next die; the arrow keys move around, and Backspace or Delete clears one.
3. Read the advice. The dice to keep are filled in. Roll the others, tap **Enter the new roll**, and type what they landed on. It moves on to the 2nd and 3rd roll by itself, and you can tap another if it's off.
4. When it says to score, tap **Score it**: the box is crossed off, its points are added up, and the next turn starts. Rather put it somewhere else? Tap a box under **Score it now**. The last column is what each one costs you by the end of the game, on average.
5. Starting partway through a game? Tap the boxes you've used on **Your score card**, then set your points in Aces to Sixes and whether your Yahtzee box holds 50. They change what's best: 63 in Aces to Sixes earns 35 more, and each extra Yahtzee earns 100. A box you mark by hand counts as three of its number until you say otherwise.

No dice handy? **Virtual Roll** rolls them for you: all five to start a turn, then the ones the advice says to roll again. To roll different ones, clear those dice first, and set which roll it is. It turns off when it's time to score.

**Undo** takes back a roll, a score or a change to the card, and the game is saved in your browser.

## How it works

The advice is the best there is, not a rule of thumb: it follows the choices that earn the most points by the end of the game on average, which is about 254.6 for a whole game.

Every score card is worth something: the points it can still be expected to earn. A full card is worth nothing more, and the worth of any other comes from the ones with one more box filled, by going through every roll, every set of dice to keep and every way the rest can land. `tools/values.mjs` works out all 404,352 cards that differ, once, and packs them into `values.js` (about 270 KB to download). On the page, one turn is then a quick sum in `strategy.js`.

It plays by the usual score card: 35 points for 63 in Aces to Sixes, 100 for each extra Yahtzee once 50 is in that box, and the joker rule (an extra Yahtzee goes in its own number's box, or, if that's filled, scores full points in any lower box). If you play without the extra 100, turn off **50 in the Yahtzee box**. It plays for the best average, so it doesn't know if you're behind and need to gamble.

## Built with

[Playset](https://bracketdash.github.io/playset/) draws the page: its stylesheet, the help window and the light / dark / system switch. Its utils plugin saves the game and its Undo steps. All of it loads from jsDelivr, so the folder is just the page, `app.js` (the page's code), `strategy.js` (the scoring and the advice), `values.js` (what every card is worth), `tools/values.mjs` (which makes it) and `styles.css`. Open `index.html` straight from disk, or see it live.

Tests: `npm install`, then `npm test`. `tests/scoring.test.js` checks the scoring against the standard score card and the joker rules. `tests/strategy.test.js` works cards out again, compares single turns with trying every choice and every roll, and plays 3,000 games to see that they average what perfect play should. (With the extra 100 and jokers left out, `tools/values.mjs` gives 245.87, the published figure.) `tests/page.test.js` checks that `index.html` asks for the newest copy of each file. Run `npm run stamp` after changing one, so nobody's browser mixes the new page with an old file it had saved.
