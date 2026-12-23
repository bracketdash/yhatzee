/* Yhatzee Companion's page. strategy.js says what to do, from the numbers in values.js. */
(() => {
  "use strict";

  const S = YhatzeeStrategy, VALUES = S.unpack(YHATZEE_VALUES);
  const KEY = "yhatzee", PAR = 3; // a box marked by hand counts as three of its number, until told otherwise
  const $ = (id) => document.getElementById(id);
  const dice = [...document.querySelectorAll(".dice > input")];
  const WORDS = ["", "one", "two", "three", "four", "five"];

  /* ---------- the card ---------- */

  const isUpper = (box) => box < 6;
  const anyUpper = (used) => used.slice(0, 6).some(Boolean);
  const mostUpper = (used) => used.slice(0, 6).reduce((sum, on, f) => sum + (on ? 5 * (f + 1) : 0), 0);

  /** A saved card, or a fresh one. Older saves had only the dice and the boxes used. */
  function normalize(s) {
    const ok = (list, length, good) => s && Array.isArray(list) && list.length === length && list.every(good);
    const used = ok(s && s.used, S.BOXES, (v) => typeof v === "boolean") ? s.used.slice() : new Array(S.BOXES).fill(false);
    const guess = used.slice(0, 6).reduce((sum, on, f) => sum + (on ? PAR * (f + 1) : 0), 0);
    return {
      dice: ok(s && s.dice, 5, (v) => Number.isInteger(v) && v >= 0 && v <= 6) ? s.dice.slice() : [0, 0, 0, 0, 0],
      used,
      roll: s && [1, 2, 3].includes(s.roll) ? s.roll : 1,
      upper: s && Number.isInteger(s.upper) && s.upper >= 0 && s.upper <= mostUpper(used) ? s.upper : guess,
      fifty: s && typeof s.fifty === "boolean" ? s.fifty : true,
    };
  }

  const saved = Playset.store.read(KEY);
  let state = normalize(saved);
  const history = Playset.store.history(60, saved && saved.history, normalize);
  const save = () => Playset.store.write(KEY, { ...state, history: history.list });

  /** Make a change that Undo can take back. */
  function change(next) {
    typing = false;
    history.push(state);
    state = normalize({ ...state, ...next });
    render();
  }

  const card = () => ({ used: state.used.reduce((bits, on, b) => bits | (on ? 1 << b : 0), 0), upper: state.upper, fifty: state.fifty });
  const finished = () => state.used.every(Boolean);
  const advice = () => (state.dice.every(Boolean) && !finished() ? S.advise(VALUES, state.dice, 3 - state.roll, card()) : null);

  /** Put this roll in a box and start the next turn. */
  function score(box) {
    const found = advice();
    const pick = found && found.boxes.find((b) => b.box === box);
    if (!pick) return;
    const used = state.used.slice();
    used[box] = true;
    change({ used, roll: 1, dice: [0, 0, 0, 0, 0], upper: state.upper + (isUpper(box) ? pick.points : 0), fifty: box === S.YAHTZEE ? pick.points > 0 : state.fifty });
    focusEmpty();
  }

  /** Which of the five dice are the ones to keep. */
  function kept(keep) {
    const left = keep.slice();
    return state.dice.map((v) => { const i = left.indexOf(v); if (i < 0) return false; left.splice(i, 1); return true; });
  }

  /** Clear the dice being rolled again, ready for what they land on. */
  function rollAgain(keep) {
    const stay = kept(keep);
    change({ roll: state.roll + 1, dice: state.dice.map((v, i) => (stay[i] ? v : 0)) });
    focusEmpty();
  }

  /** Which dice Virtual Roll would roll: the empty ones, or with none empty, the ones the advice isn't keeping. */
  function toRoll(found = advice()) {
    if (finished()) return [];
    const all = [0, 1, 2, 3, 4], empty = all.filter((i) => !state.dice[i]);
    if (empty.length || !found || !found.keep) return empty;
    const stay = kept(found.keep);
    return all.filter((i) => !stay[i]);
  }

  /** Roll dice on the page, for playing without any. Rolling again after a full roll is the next roll of the turn. */
  function virtualRoll() {
    const rolling = toRoll();
    if (!rolling.length) return;
    const again = state.dice.every(Boolean);
    change({ roll: state.roll + (again ? 1 : 0), dice: state.dice.map((v, i) => (rolling.includes(i) ? 1 + Math.floor(Math.random() * 6) : v)) });
    if ($("virtual-roll").disabled) $("do-it").focus({ preventScroll: true }); // nothing left to roll, so the keyboard goes on to Score it
  }

  const focusEmpty = () => { const next = dice.find((el) => !el.value); if (next) next.focus({ preventScroll: true }); };

  /* ---------- drawing ---------- */

  const rolls = Playset.choice($("rolls"), {
    label: "Which roll is this?",
    options: [{ id: 1, name: "1st roll" }, { id: 2, name: "2nd roll" }, { id: 3, name: "3rd roll" }],
    value: state.roll,
    onPick: (roll) => { state.roll = roll; render(); },
  });

  const points = (n) => `${n} point${n === 1 ? "" : "s"}`;
  const about = (n) => (n < 0.1 ? "less than 0.1 points" : `about ${n.toFixed(1)} points`);

  function render() {
    save();
    const found = advice(), best = found && found.boxes[0];
    dice.forEach((el, i) => { el.value = state.dice[i] || ""; });
    const stay = found && found.keep ? kept(found.keep) : null;
    dice.forEach((el, i) => {
      el.classList.toggle("keep", !!stay && stay[i]);
      el.classList.toggle("again", !!stay && !stay[i]);
    });
    rolls.set(state.roll);

    let say, why = "", act = "";
    if (finished()) say = "Every box is filled: the game is over.";
    else if (!found) say = state.dice.some(Boolean) ? "Fill in all five dice." : "Type your five dice to see what to do.";
    else if (found.keep) {
      const k = found.keep.length;
      say = !k ? "Roll all five dice again." : `Keep ${found.keep.join(" ")} and roll the other ${k === 4 ? "one" : WORDS[5 - k]}.`;
      why = `Worth ${about(found.worth - best.worth)} more by the end than scoring now.`;
      act = "Enter the new roll";
    } else {
      const name = S.NAMES[best.box];
      say = best.points ? `Take ${name} for ${points(best.points)}.` : `Take a zero in ${name}.`;
      const second = found.boxes[1];
      if (second) why = `${about(best.worth - second.worth).replace(/^./, (c) => c.toUpperCase())} better by the end than ${S.NAMES[second.box]}.`;
      act = "Score it";
    }
    $("advice").textContent = say;
    $("why").textContent = why;
    $("do-it").textContent = act;
    $("do-it").hidden = !act;
    $("suggestion").classList.toggle("is-waiting", !found);

    $("now").hidden = !found;
    $("boxes").innerHTML = found ? found.boxes.map(({ box, points: p, worth }) => {
      const cost = found.worth - worth, isBest = !found.keep && box === best.box;
      return `<tr class="${isBest ? "is-best" : ""}"><td><button type="button" class="ps-plain" data-box="${box}" aria-label="Score ${S.NAMES[box]}">${S.NAMES[box]}</button></td><td>${p}</td><td>${isBest ? "best" : cost.toFixed(1)}</td></tr>`;
    }).join("") : "";

    $("used").querySelectorAll("input").forEach((el, i) => { el.checked = state.used[i]; });
    const upper = anyUpper(state.used), yahtzee = state.used[S.YAHTZEE];
    $("card-options").hidden = !upper && !yahtzee;
    $("upper-row").hidden = !upper;
    $("fifty-row").hidden = !yahtzee;
    if (document.activeElement !== $("upper")) $("upper").value = state.upper;
    $("upper").max = mostUpper(state.used);
    $("fifty").checked = state.fifty;
    $("virtual-roll").disabled = !toRoll(found).length;
    $("undo").disabled = !history.canUndo();
    $("start-over").disabled = !state.dice.some(Boolean) && !state.used.some(Boolean) && state.roll === 1;
  }

  /* ---------- typing the dice ---------- */

  // On a phone, put the keyboard away once the dice are in, so it doesn't cover the advice.
  const touch = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
  function setDie(i, value, next) {
    state.dice[i] = value;
    render();
    if (next === undefined) return;
    if (value && state.dice.every(Boolean)) { if (touch) dice[i].blur(); else if (next < 5) dice[next].focus(); return; }
    if (next >= 0 && next < 5) dice[next].focus();
  }

  /** After a die is typed: on to the next empty one, or just the next. */
  const after = (i) => { const empty = dice.findIndex((el, j) => j > i && !state.dice[j]); return empty > 0 ? empty : i + 1; };

  function onKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return; // leave the browser's own shortcuts alone
    const i = dice.indexOf(e.target);
    if (/^[1-6]$/.test(e.key)) { e.preventDefault(); setDie(i, Number(e.key), after(i)); }
    else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      const to = dice[i + (e.key === "ArrowRight" ? 1 : -1)];
      if (to) to.focus();
    } else if (e.key === "Backspace") {
      e.preventDefault();
      if (state.dice[i]) setDie(i, 0);
      else if (i) setDie(i - 1, 0, i - 1);
    } else if (e.key === "Delete") { e.preventDefault(); setDie(i, 0, i + 1); }
    else if (e.key === "Enter" && !$("do-it").hidden) { e.preventDefault(); $("do-it").click(); }
    else if (e.key.length === 1) e.preventDefault();
  }

  // Phone keyboards often send no usable key; the digit arrives as input instead.
  function onInput(e) {
    const i = dice.indexOf(e.target), face = Number(e.target.value.replace(/[^1-6]/g, "").slice(-1)) || 0;
    setDie(i, face, face ? after(i) : undefined);
  }

  dice.forEach((el) => {
    el.addEventListener("keydown", onKey);
    el.addEventListener("input", onInput);
    el.addEventListener("focus", () => el.select());
  });

  /* ---------- the rest of the page ---------- */

  $("used").innerHTML = S.NAMES.map((name, i) => `<label><input type="checkbox" data-box="${i}" /> ${name}</label>`).join("");

  $("do-it").addEventListener("click", () => {
    const found = advice();
    if (found.keep) rollAgain(found.keep); else score(found.boxes[0].box);
  });
  $("boxes").addEventListener("click", (e) => {
    const b = e.target.closest("[data-box]");
    if (b) score(Number(b.dataset.box));
  });
  $("used").addEventListener("change", (e) => {
    const box = Number(e.target.dataset.box), used = state.used.slice();
    used[box] = e.target.checked;
    const guess = isUpper(box) ? PAR * (box + 1) * (used[box] ? 1 : -1) : 0;
    change({ used, upper: Math.min(mostUpper(used), Math.max(0, state.upper + guess)), fifty: box === S.YAHTZEE ? true : state.fifty });
  });
  let typing = false; // is a number being typed in there?
  $("upper").addEventListener("input", (e) => {
    const n = Math.round(Number(e.target.value)), good = e.target.value !== "" && n >= 0 && n <= mostUpper(state.used);
    e.target.classList.toggle("is-invalid", !good);
    if (!good || n === state.upper) return;
    if (!typing) history.push(state); // one step for Undo, however many digits it takes
    typing = true;
    state = { ...state, upper: n };
    render();
  });
  $("upper").addEventListener("blur", (e) => { typing = false; e.target.classList.remove("is-invalid"); render(); });
  $("fifty").addEventListener("change", (e) => change({ fifty: e.target.checked }));
  $("virtual-roll").addEventListener("click", virtualRoll);
  $("undo").addEventListener("click", () => { if (history.canUndo()) { state = normalize(history.undo()); render(); } });
  $("start-over").addEventListener("click", () => { change(normalize(null)); focusEmpty(); });

  render();
  focusEmpty();
  window.YhatzeeApp = { get state() { return state; }, set(s) { change(normalize(s)); } };
})();
