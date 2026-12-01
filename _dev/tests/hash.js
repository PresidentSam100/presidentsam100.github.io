// Hash: a hint stays lit through the re-renders that picking cards causes,
// so the next hint shows a second card instead of charging again for the
// first; Enter or Space on a card keeps keyboard focus on that card. The
// clock runs from the moment the deal is down (FX on and off), a press while
// it is coming in landing it first, and a deal in a hidden tab starts paused; P / Esc
// / a hidden tab pause it, with the cards blank under the pause card; leaving
// or ↻ New game mid-deck asks first with the game paused; a best time leaves
// the paused time out and keeps the hint penalty in. A hint glows blue, not
// the gold of a picked card, and isn't a pick; a claimed Hash flies to its
// row in Found (in Set-Chain to the Last Hash beside the table) and the new
// cards come from the pile, with Visual FX on (face down, turning up on the
// way) and off (face up, no turn) alike. The page opens on its menu, where
// the way to play is picked before the deal; the deck's back carries SAM LU
// PLAYING CARD CO., and the table lies face down while play is hidden.
const END = "  renderBest();\n  toMenu();\n})();";
const HOOK = [END, "  renderBest();\n  toMenu();\n  window.__h = { get board() { return board; }, findSet: findSet, emptyDeck: function () { deck = []; }, clock: clockMs };\n})();"];
// (in the page) whether a deal's cards are still coming in from the pile
const COMING = "!!document.querySelector('#board .card.arriving, .flyer')";

module.exports = async ({ browser, base, check, lib }) => {
  const ctx = await lib.newContext(browser);
  const p = await lib.open(ctx, base, "games/hash/", { before: (pg) => lib.injectScript(pg, "games/hash/game.js", [HOOK]) });
  await p.evaluate(() => Hash.start());
  const lit = () => p.evaluate(() => [...document.querySelectorAll("#board .card.hint")].map((c) => +c.dataset.idx));
  // a new deal, saying yes if it asks first (mid-deck it does), and down
  const deal = async () => {
    await p.click("#newBtn"); await p.waitForTimeout(100);
    if (await p.evaluate(() => !!document.querySelector(".gs-dialog"))) { await p.keyboard.press("Enter"); await p.waitForTimeout(100); }
    await p.waitForFunction("!" + COMING, null, { timeout: 8000 });
  };

  // hint, pick the glowing card, put it back, hint again
  await p.click("#hintBtn");
  const h1 = await lit();
  const card = '.card[data-idx="' + h1[0] + '"]';
  await p.click(card);
  const picked = await p.evaluate((s) => { const c = document.querySelector(s); return { selected: c.classList.contains("selected"), hint: c.classList.contains("hint") }; }, card);
  await p.click(card);
  const h2 = await lit();
  await p.click("#hintBtn");
  const h3 = await lit(), msg = await p.evaluate(() => document.getElementById("msg").textContent);
  check("hash: a hinted card glows again once it's picked and put back, and the next hint lights a second card",
    h1.length === 1 && picked.selected && !picked.hint && h2.join() === h1.join() && h3.length === 2 && h3.includes(h1[0]) && /two cards/.test(msg), { h1, picked, h2, h3, msg });

  // keyboard: Enter picks a card and focus stays on it; Space puts it back
  await deal();
  await p.focus('.card[data-idx="4"]');
  await p.keyboard.press("Enter");
  const k1 = await p.evaluate(() => { const a = document.activeElement; return { idx: a.dataset ? a.dataset.idx : null, selected: a.classList.contains("selected") }; });
  await p.keyboard.press(" ");
  const k2 = await p.evaluate(() => { const a = document.activeElement; return { idx: a.dataset ? a.dataset.idx : null, selected: a.classList.contains("selected") }; });
  check("hash: Enter or Space on a card keeps keyboard focus on that card", k1.idx === "4" && k1.selected && k2.idx === "4" && !k2.selected, { k1, k2 });

  // and through a claim: focus on the last card of a found Hash stays in its slot
  await deal();
  const set = await p.evaluate(() => __h.findSet(__h.board));
  const before = await p.evaluate((i) => document.querySelector('#board .card[data-idx="' + i + '"]').dataset.id, set[2]);
  for (const i of set) { await p.focus('.card[data-idx="' + i + '"]'); await p.keyboard.press("Enter"); }
  // (the refill is in: a new card in that slot, landed)
  await p.waitForFunction(({ i, was }) => { const c = document.querySelector('#board .card[data-idx="' + i + '"]'); return c && c.dataset.id !== was && !document.querySelector("#board .card.arriving"); }, { i: set[2], was: before }, { timeout: 8000 });
  const k3 = await p.evaluate(() => { const a = document.activeElement; return a.closest("#board") ? a.dataset.idx : a.tagName; });
  check("hash: after a Hash claimed by keyboard, focus stays in that card's slot", k3 === String(set[2]), { k3, set });
  check("hash: no page errors", p.errs.length === 0, p.errs);
  await p.close();

  // (dealt from the menu, the first deal down before anything is pressed)
  const open = async () => {
    const q = await lib.open(ctx, base, "games/hash/", { before: (pg) => lib.injectScript(pg, "games/hash/game.js", [HOOK]) });
    await q.evaluate(() => Hash.start());
    await q.waitForFunction("!" + COMING, null, { timeout: 8000 });
    return q;
  };
  const time = (q) => q.evaluate(() => document.getElementById("statTime").textContent);
  // how many cards show their faces; whether the pause card is up
  const look = (q) => q.evaluate(() => ({
    faces: [...document.querySelectorAll("#board .card")].filter((c) => { const s = c.querySelector(".sym"); return s && getComputedStyle(s).visibility !== "hidden"; }).length,
    paused: !!document.querySelector(".gs-pause:not(.gs-dialog):not([hidden])"),
  }));

  // ---- a deal in a hidden tab (dealt from the menu of a page in the
  // background, or New game while hidden) starts paused, cards face down,
  // clock at 0:00
  const hidden = await lib.open(ctx, base, "games/hash/", { before: async (pg) => {
    await lib.injectScript(pg, "games/hash/game.js", [HOOK]);
    await pg.addInitScript(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" }); });
  } });
  await hidden.evaluate(() => Hash.start());
  await hidden.waitForTimeout(1300);
  const opened = Object.assign(await look(hidden), { time: await time(hidden) });
  await hidden.keyboard.press("p"); await hidden.waitForTimeout(100);   // resumed by hand
  const resumed = await look(hidden);
  await hidden.click("#newBtn"); await hidden.waitForTimeout(100);       // (a fresh deal: no question)
  const redealt = await look(hidden);
  check("hash: a deal in a hidden tab starts paused, cards face down and the clock held, whether dealt from the menu or after New game",
    opened.paused && opened.faces === 0 && opened.time === "0:00" && !resumed.paused && redealt.paused && redealt.faces === 0, { opened, resumed, redealt });
  await hidden.close();

  // ---- the clock waits for the deal: none while a new game's cards are still
  // coming in from the pile, running once the last is down (FX on and off); a
  // press on a card meanwhile lands the deal at once, the clock starting then,
  // and picks the card
  for (const off of [false, true]) {
    const r = await lib.open(ctx, base, "games/hash/", { before: async (pg) => {
      await lib.injectScript(pg, "games/hash/game.js", [HOOK]);
      if (off) await pg.addInitScript(() => { try { localStorage.setItem("reduceMotion:hash", "1"); } catch (e) {} });
    } });
    await r.evaluate(() => Hash.start());
    await r.waitForFunction("!" + COMING, null, { timeout: 8000 });
    const waited = await r.evaluate((coming) => new Promise((res) => {
      const still = new Function("return " + coming);
      document.getElementById("newBtn").click();   // (an untouched game: it deals at once)
      let most = 0, seen = 0;
      (function look() {
        if (still()) { most = Math.max(most, __h.clock()); seen++; return setTimeout(look, 10); }
        setTimeout(() => res({ most, seen, later: __h.clock() }), 300);
      })();
    }), COMING);
    const pressed = await r.evaluate((coming) => new Promise((res) => {
      const still = new Function("return " + coming);
      document.getElementById("newBtn").click();
      const was = still();
      document.querySelector("#board .card").click();
      const now = { was, still: still(), picked: document.querySelectorAll("#board .card.selected").length };
      setTimeout(() => res(Object.assign(now, { clock: __h.clock() })), 300);
    }), COMING);
    check("hash, FX " + (off ? "off" : "on") + ": the clock stays at nothing while a new game's deal is coming in and runs once it is down",
      waited.seen > 0 && waited.most === 0 && waited.later >= 150, waited);
    check("hash, FX " + (off ? "off" : "on") + ": a press on a card while the deal is coming in lands it at once, the clock starting then, and picks the card",
      pressed.was && !pressed.still && pressed.picked === 1 && pressed.clock >= 150, pressed);
    check("hash (the clock and the deal, FX " + (off ? "off" : "on") + "): no page errors", r.errs.length === 0, r.errs);
    await r.close();
  }

  // ---- on a visible tab the clock runs once the deal is down
  let q = await open();
  await q.waitForTimeout(2300);
  const after = await time(q);
  check("hash: on a visible tab the clock runs once the deal is down", after !== "0:00", { after });
  await q.click('.card[data-idx="0"]');

  // ---- P pauses: the clock holds, the cards go blank and take no picks; P resumes;
  // a hidden tab (its blur) pauses too
  await q.keyboard.press("p"); await q.waitForTimeout(100);
  const p0 = await look(q), t0 = await time(q);
  await q.focus('.card[data-idx="3"]'); await q.keyboard.press("Enter");
  await q.waitForTimeout(2300);
  const p1 = await look(q), t1 = await time(q), picks = await q.evaluate(() => document.querySelectorAll("#board .card.selected").length);
  await q.keyboard.press("p"); await q.waitForTimeout(100);
  const r0 = await look(q);
  await q.waitForTimeout(1200);
  const t2 = await time(q);
  await q.evaluate(() => window.dispatchEvent(new Event("blur"))); await q.waitForTimeout(100);
  const b0 = await look(q);
  check("hash: P pauses (cards blank, clock held, no picks) and resumes (cards back, clock on); losing focus pauses too",
    p0.paused && p0.faces === 0 && p1.paused && p1.faces === 0 && t1 === t0 && picks === 1 && !r0.paused && r0.faces >= 12 && t2 !== t1 && b0.paused && b0.faces === 0,
    { p0, p1, t0, t1, picks, r0, t2, b0 });
  check("hash (pause): no page errors", q.errs.length === 0, q.errs);
  await q.close();

  // ---- leaving mid-deck (a hint taken) asks first, the game paused underneath
  q = await open();
  await q.click("#hintBtn"); await q.waitForTimeout(100);
  await q.keyboard.press("Home"); await q.waitForTimeout(300);
  const asked = await q.evaluate(() => !!document.querySelector(".gs-dialog")), under = await look(q);
  const ta = await time(q); await q.waitForTimeout(1200); const tb = await time(q);
  await q.keyboard.press("Enter"); await q.waitForTimeout(250);   // (Keep playing)
  const kept = await look(q);
  check("hash: leaving mid-deck asks first, with the clock held and the cards blank underneath; Keep playing brings them back",
    asked && under.faces === 0 && ta === tb && q.leaves === 0 && !kept.paused && kept.faces >= 12, { asked, under, ta, tb, kept, leaves: q.leaves });

  // ---- ↻ New game mid-deck asks "Start a new game?" (paused underneath):
  // Esc keeps the game, Enter deals; on a fresh deal it deals at once
  const st = () => q.evaluate(() => {
    const d = document.querySelector(".gs-dialog");
    return { dlg: d && d.querySelector("h2").textContent, ok: d && [...d.querySelectorAll("button")].pop().textContent, deck: document.getElementById("statDeck").textContent,
      hint: document.querySelectorAll("#board .card.hint").length, faces: [...document.querySelectorAll("#board .card .sym")].filter((s) => getComputedStyle(s).visibility !== "hidden").length };
  });
  await q.click("#newBtn"); await q.waitForTimeout(150);
  const n0 = await st();
  await q.keyboard.press("Escape"); await q.waitForTimeout(150);
  const n1 = await st();
  await q.click("#newBtn"); await q.waitForTimeout(150);
  // every time the clock shows from here on is recorded (read after a fixed
  // wait, a busy machine can already be at 0:01): Enter's deal must reset it
  await q.evaluate(() => { const el = document.getElementById("statTime"); window.__times = []; new MutationObserver(() => __times.push(el.textContent)).observe(el, { childList: true, characterData: true, subtree: true }); });
  await q.keyboard.press("Enter"); await q.waitForTimeout(150);
  const n2 = Object.assign(await st(), { time: await q.evaluate(() => __times.includes("0:00") ? "0:00" : __times.join(" ") || "unchanged"), paused: (await look(q)).paused });
  await q.click("#newBtn"); await q.waitForTimeout(150);
  const n3 = await st();
  check("hash: mid-deck, New game asks \"Start a new game?\" first (game paused); Esc keeps the game, Enter deals unpaused; a fresh deal deals at once",
    n0.dlg === "Start a new game?" && n0.ok.indexOf("New game") === 0 && n0.faces === 0 && !n1.dlg && n1.hint === 1 && n1.faces > 0 &&
    !n2.dlg && n2.hint === 0 && n2.faces > 0 && !n2.paused && n2.time === "0:00" && !n3.dlg, { n0, n1, n2, n3 });
  check("hash (asking): no page errors", q.errs.length === 0, q.errs);
  await q.close();

  // ---- a cleared deck's best time: the play time without the pause, plus 30s for the hint
  q = await open();
  const run = await q.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const card = (i) => document.querySelector('#board .card[data-idx="' + i + '"]');
    document.getElementById("newBtn").click();         // a fresh deal: the clock starts once it is down
    while (document.querySelector("#board .card.arriving, .flyer")) await wait(10);
    const t0 = performance.now();
    await wait(400);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "p", bubbles: true }));
    await wait(3000);                                  // paused: not counted
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "p", bubbles: true }));
    document.getElementById("hintBtn").click();        // +30s
    __h.emptyDeck();
    let t1 = 0;
    for (let n = 0; n < 8 && document.getElementById("overlay").hidden; n++) {
      const s = __h.findSet(__h.board);
      if (!s) break;
      s.forEach((i) => card(i).click());
      t1 = performance.now();
      await wait(800);
    }
    return { best: +localStorage.getItem("set_best_time"), play: Math.round(t1 - t0 - 3000), body: document.getElementById("ovBody").textContent };
  });
  check("hash: a cleared deck's best time is the play time without the pause, plus 30s for the hint",
    Math.abs(run.best - (run.play + 30000)) < 900 && /30s for 1 hint/.test(run.body), run);
  check("hash (best): no page errors", q.errs.length === 0, q.errs);

  // ---- a card clicked with the mouse isn't left focused: H for a hint then
  // lights only the hint (the card last clicked used to get a black focus
  // outline from the key press); Tab still reaches the cards
  {
    const r = await open();
    const ids = await r.evaluate(() => { const t = __h.findSet(__h.board); return t; });
    const pickIdx = await r.evaluate(() => { const t = __h.findSet(__h.board), all = __h.board.map((_, i) => i); return all.find((i) => t.indexOf(i) === -1); });
    await r.click('.card[data-idx="' + pickIdx + '"]');
    await r.click('.card[data-idx="' + pickIdx + '"]');            // (and put it back)
    await r.keyboard.press("h"); await r.waitForTimeout(150);
    const after = await r.evaluate(() => ({
      focusedCard: !!(document.activeElement && document.activeElement.classList.contains("card")),
      ringed: [...document.querySelectorAll("#board .card")].filter((c) => c.matches(":focus-visible")).length,
      hinted: document.querySelectorAll("#board .card.hint").length
    }));
    await r.keyboard.press("Tab");
    const tabbed = await r.evaluate(() => !!(document.activeElement && (document.activeElement.classList.contains("card") || document.activeElement.tagName === "BUTTON")));
    check("hash: after a card is clicked, H lights only the hint, with no focus outline on the card clicked; Tab still reaches the cards",
      !!ids && !after.focusedCard && after.ringed === 0 && after.hinted >= 1 && tabbed, Object.assign({ tabbed }, after));
    check("hash (hint after a click): no page errors", r.errs.length === 0, r.errs);
    await r.close();
  }
  // ======================================================================
  // The modes: Normal, Set-Chain and UltraSet (1 2 3), the Junior switch (J)
  // and the Daily (D), picked on the menu, their keys on their buttons; each
  // of the six ways to play has its own best and its own Daily; a log of
  // what's been found.
  const HOOK2 = [END, "  renderBest();\n  toMenu();\n" +
    "  window.__h = { get board() { return board; }, get deck() { return deck; }, get tray() { return tray; }, get log() { return log; }, get mode() { return mode; }, get locked() { return locked; },\n" +
    "    findSet: findSet, findAny: findAny, emptyDeck: function () { deck = []; }, table: function (codes) { board = codes.map(function (s) { return cardOf(s.split('').map(Number)); }); selected = []; hintIds = []; render(); } };\n})();"];
  // (dealt from the menu, the first deal down before anything is pressed;
  // menu: left on the menu)
  const openM = async (c, seed, menu) => {
    const q = await lib.open(c || ctx, base, "games/hash/", { before: async (pg) => {
      await lib.injectScript(pg, "games/hash/game.js", [HOOK2]);
      if (seed) await pg.addInitScript((s) => { try { localStorage.setItem("hash_prefs", s); } catch (e) {} }, JSON.stringify(seed));
    } });
    if (!menu) await q.evaluate(() => Hash.start());
    await q.waitForFunction("!" + COMING, null, { timeout: 8000 });
    return q;
  };
  // from play back to the menu (yes to the question, if asked), the keys
  // pressed there, then Enter deals, and the deal down
  const redeal = async (q, keys) => {
    if (await q.evaluate(() => Hash.state() !== "menu")) {
      await q.evaluate(() => { if (!document.getElementById("overlay").hidden) document.getElementById("ovMenu").click(); else document.getElementById("menuBtn").click(); });
      await q.waitForTimeout(120);
      if (await q.evaluate(() => !!document.querySelector(".gs-dialog"))) { await q.keyboard.press("Enter"); await q.waitForTimeout(120); }
    }
    for (const k of keys) { await q.keyboard.press(k); await q.waitForTimeout(60); }
    await q.keyboard.press("Enter");
    await q.waitForFunction("Hash.state() === 'play' && !" + COMING, null, { timeout: 8000 });
  };
  const code = (s) => s.split("").map(Number);
  const third = (a, b) => a.map((v, f) => (6 - v - b[f]) % 3);
  const isUltra = (cs) => [[0, 1, 2, 3], [0, 2, 1, 3], [0, 3, 1, 2]].some((o) => third(cs[o[0]], cs[o[1]]).join() === third(cs[o[2]], cs[o[3]]).join());
  const state = (q) => q.evaluate(() => ({
    state: Hash.state(), mode: __h.mode, found: +document.getElementById("statSets").textContent, msg: document.getElementById("msg").textContent,
    tray: __h.tray.map((c) => c.id), log: __h.log.length, board: __h.board.length,
    pressed: [...document.querySelectorAll("#menu .opt[aria-pressed=true]")].map((b) => b.dataset.mode || b.id),
    named: document.getElementById("modeName").textContent,
    dlg: (document.querySelector(".gs-dialog h2") || {}).textContent || null,
  }));
  const click = (q, sel) => q.evaluate((s) => document.querySelector(s).click(), sel);
  const idx = (i) => '#board .card[data-idx="' + i + '"]';
  // every claim open on the table, claimed by clicks, until the end card is up (the deck emptied first)
  const playOut = (q) => q.evaluate(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    __h.emptyDeck();
    for (let n = 0; n < 40 && document.getElementById("overlay").hidden; n++) {
      // (a deal or a claim's cards still on their way first)
      for (let k = 0; k < 300 && document.querySelector("#board .card.arriving, .flyer"); k++) await wait(10);
      const f = __h.findAny();
      if (!f) break;
      for (const c of f) {
        const t = __h.tray.indexOf(c);
        document.querySelector(t >= 0 ? '#trayCards [data-tray="' + t + '"]' : '#board .card[data-idx="' + __h.board.indexOf(c) + '"]').click();
      }
      await wait(700);
    }
    return { over: !document.getElementById("overlay").hidden, title: document.getElementById("ovTitle").textContent, body: document.getElementById("ovBody").textContent };
  });

  // ---- the menu: the page opens on it, no clock and nothing dealt, the
  // table face down behind it; the modes and switches wear their keys (1 2 3,
  // J, D) and only pick; Space or Enter deals the way picked. In play ☰ Menu
  // (Backspace) goes back, asking first mid-deck (Esc keeps the game, Enter
  // goes); the cleared-deck card's Modes goes back too. The way picked last
  // comes back on the next visit.
  {
    const r = await openM(null, null, true);
    const opening = await r.evaluate(() => ({ state: Hash.state(), menu: !document.getElementById("menu").hidden, time: document.getElementById("statTime").textContent,
      down: document.querySelectorAll("#board .card.facedown").length, faces: document.querySelectorAll("#board .card .sym").length, deck: __h.deck.length, leave: GameShell.leaveActive(),
      caps: [...document.querySelectorAll("#pickMode .opt, #juniorBtn, #dailyBtn")].map((b) => b.querySelector("b").textContent.trim() + " " + b.querySelector("b").getAttribute("data-gs-key")).join(", "),
      play: document.getElementById("playBtn").getAttribute("data-gs-key") }));
    check("hash: the page opens on its menu (nothing dealt, no clock, the table face down behind it); Normal 1, Set-Chain 2, UltraSet 3, Junior J and Daily D each wear their key, Deal the cards Space or Enter",
      opening.state === "menu" && opening.menu && opening.time === "0:00" && opening.down === 12 && opening.faces === 0 && opening.deck === 0 && !opening.leave &&
      opening.caps === "Normal 1, Set-Chain 2, UltraSet 3, Junior J, Daily D" && opening.play === "Space or Enter", opening);

    // 2 picks Set-Chain and deals nothing; Enter deals it, the tray showing the last Hash's three empty places
    await r.keyboard.press("2"); await r.waitForTimeout(120);
    const s2 = await state(r);
    await r.keyboard.press("Enter");
    await r.waitForFunction("Hash.state() === 'play' && !" + COMING, null, { timeout: 8000 });
    const s2b = await state(r);
    const slots = await r.evaluate(() => ({ shown: !document.getElementById("tray").hidden, slots: document.querySelectorAll("#trayCards .slot").length }));
    // mid-deck (a hint taken) Backspace asks first: Esc keeps the game, Backspace and Enter go to the menu
    await r.keyboard.press("h"); await r.waitForTimeout(100);
    await r.keyboard.press("Backspace"); await r.waitForTimeout(200);
    const s3a = await state(r);
    await r.keyboard.press("Escape"); await r.waitForTimeout(150);
    const s3b = await state(r);
    await r.keyboard.press("Backspace"); await r.waitForTimeout(200);
    await r.keyboard.press("Enter"); await r.waitForTimeout(200);
    const s3c = await state(r);
    // 3 then Space deals UltraSet
    await r.keyboard.press("3"); await r.waitForTimeout(100);
    await r.keyboard.press("Space");
    await r.waitForFunction("Hash.state() === 'play' && !" + COMING, null, { timeout: 8000 });
    const s4 = await state(r);
    check("hash: on the menu 2 picks Set-Chain and deals nothing; Enter deals it (the tray's three empty places); mid-deck Backspace asks \"Quit this game?\", Esc keeps the game, Enter goes to the menu; 3 then Space deals UltraSet",
      s2.state === "menu" && s2.pressed.join() === "chain" && s2.board === 0 && s2b.state === "play" && s2b.mode === "chain" && s2b.board >= 12 && /^Set-Chain/.test(s2b.named) && slots.shown && slots.slots === 3 &&
      s3a.dlg === "Quit this game?" && s3b.state === "play" && !s3b.dlg && s3b.mode === "chain" && s3c.state === "menu" && !s3c.dlg &&
      s4.state === "play" && s4.mode === "ultra" && /^UltraSet/.test(s4.named), { s2, s2b, slots, s3a, s3b, s3c, s4 });
    // the pause card has Menu (an untouched game: no question); the end card has Modes, Backspace
    await r.keyboard.press("p"); await r.waitForTimeout(150);
    const card = await r.evaluate(() => [...document.querySelectorAll(".gs-pause:not(.gs-dialog) button")].map((b) => b.textContent.replace(/\s+/g, " ").trim()).join(" | "));
    await r.keyboard.press("Backspace"); await r.waitForTimeout(200);
    const fromPause = await state(r);
    await r.keyboard.press("Enter");
    await r.waitForFunction("Hash.state() === 'play' && !" + COMING, null, { timeout: 8000 });
    const out = await playOut(r);
    const modesKey = await r.evaluate(() => document.getElementById("ovMenu").getAttribute("data-gs-key"));
    await r.keyboard.press("Backspace"); await r.waitForTimeout(200);
    const fromEnd = await state(r);
    check("hash: the pause card offers Resume, Restart and Menu, and Backspace there goes to the menu; the cleared-deck card's Modes (Backspace) goes to the menu",
      /Resume/.test(card) && /Restart/.test(card) && /Menu/.test(card) && fromPause.state === "menu" && out.over && modesKey === "⌫" && fromEnd.state === "menu" && !fromEnd.dlg,
      { card, fromPause, out, modesKey, fromEnd });
    await r.reload({ waitUntil: "domcontentloaded" }); await r.waitForSelector(".mute-toggle"); await r.waitForTimeout(300);
    const back = await state(r);
    check("hash: the way played last is picked on the menu on the next visit", back.state === "menu" && back.mode === "ultra" && back.pressed.join() === "ultra", back);
    check("hash (modes): no page errors", r.errs.length === 0, r.errs);
    await r.close();
  }

  // ---- Set-Chain: the first Hash is free and moves aside; after it, a Hash
  // of table cards alone is turned away, and one with a card from the last
  // Hash counts, its three cards the new last Hash; the log rings the carried card
  {
    const r = await openM(null, { mode: "chain" });
    // A B C a Hash; T1 T2 T3 a Hash of table cards; A D E a Hash with A
    await r.evaluate((codes) => __h.table(codes), ["0000", "1111", "2222", "0120", "1201", "2012", "0011", "0022", "2100", "1020", "2210", "0201"]);
    // (each step waits for the table to take clicks again, by the game's own lock: a busy machine runs its timers late)
    const ready = () => r.waitForFunction(() => !__h.locked && !document.querySelector(".flyer"), null, { timeout: 15000 });
    for (const i of [0, 1, 2]) await click(r, idx(i));
    await ready();
    const c1 = await state(r);
    for (const i of [3, 4, 5]) await click(r, idx(i));
    await r.waitForTimeout(100);
    const c2 = await state(r);
    await ready();
    await click(r, '#trayCards [data-tray="0"]'); await click(r, idx(6)); await click(r, idx(7));
    await ready();
    const c3 = await state(r);
    const logged = await r.evaluate(() => [...document.querySelectorAll("#logList li")].map((li) => li.querySelectorAll(".mini").length + "/" + li.querySelectorAll(".mini.carried").length).join(" "));
    check("hash, Set-Chain: the first Hash is free and moves aside; three table cards alone are turned away, even as a Hash; a Hash with a card from the last one counts and becomes the last Hash",
      c1.found === 1 && c1.tray.join() === "0000,1111,2222" && c1.board === 12 &&
      c2.found === 1 && /needs one card from the last Hash/.test(c2.msg) &&
      c3.found === 2 && c3.tray.join() === "0000,0011,0022" && c3.board >= 12, { c1, c2, c3 });   // (more than 12 when no Hash goes with the new last one: more cards came in)
    check("hash, Set-Chain: the log lists both Hashes, newest first, the carried card ringed", logged === "3/1 3/0", logged);
    check("hash (Set-Chain): no page errors", r.errs.length === 0, r.errs);
    await r.close();
  }

  // ---- UltraSet: four cards count when two pairs need the same third card,
  // whichever order they're picked in; the extra card shows in the tray and
  // the log; the table stays at 12; four that don't are turned away
  {
    const r = await openM(null, { mode: "ultra" });
    const fill = ["2101", "0211", "1201", "2012", "0102", "1122", "2200", "0021"];
    // a + b and c + d both need 2220; picked a, c, b, d
    await r.evaluate((codes) => __h.table(codes), ["0000", "0120", "1110", "1020"].concat(fill));
    for (const i of [0, 1, 2, 3]) await click(r, idx(i));
    await r.waitForTimeout(100);
    const u0 = await state(r);
    await r.waitForTimeout(650);
    const u1 = await state(r);
    const shown = await r.evaluate(() => ({
      tray: (document.querySelector("#trayCards .card.extra") || { getAttribute: () => null }).getAttribute("aria-label"),
      log: [...document.querySelectorAll("#logList li")].map((li) => li.querySelectorAll(".pair .mini").length + "+" + li.querySelectorAll(".mini.extra").length).join(" "),
    }));
    // four of the rest that make no UltraSet
    let four = null;
    for (let a = 4; a < 12 && !four; a++) for (let b = a + 1; b < 12 && !four; b++) for (let c = b + 1; c < 12 && !four; c++) for (let d = c + 1; d < 12 && !four; d++)
      if (!isUltra([a, b, c, d].map((i) => code(fill[i - 4])))) four = [a, b, c, d];
    for (const i of four) await click(r, idx(i));
    await r.waitForTimeout(100);
    const u2 = await state(r);
    check("hash, UltraSet: four cards picked in any order count when two pairs need the same third card; the table stays at 12",
      /UltraSet/.test(u0.msg) && u1.found === 1 && u1.board === 12 && u1.log === 1, { u0, u1 });
    check("hash, UltraSet: the extra card (here 3 red open ovals) shows in the tray, and the log has the two pairs and it",
      /^3 red open ovals/.test(shown.tray || "") && shown.log === "4+1", shown);
    check("hash, UltraSet: four cards with no two pairs needing the same card are turned away", !!four && u2.found === 1 && /Not an UltraSet/.test(u2.msg), { four, u2 });
    check("hash (UltraSet): no page errors", r.errs.length === 0, r.errs);
    await r.close();
  }

  // ---- Junior: the 27 solid cards (in any mode), shading gone from the rule line
  {
    const r = await openM(null, null, true);
    await redeal(r, ["j"]);
    const j = await r.evaluate(() => ({
      pressed: document.getElementById("juniorBtn").getAttribute("aria-pressed"),
      total: __h.board.length + __h.deck.length, deckShown: +document.getElementById("statDeck").textContent, deck: __h.deck.length,
      solid: [...__h.board, ...__h.deck].every((c) => c.shading === "solid"), rule: document.getElementById("subtitle").textContent.replace(/\s+/g, " ").trim(),
    }));
    await redeal(r, ["2"]);
    const j2 = await r.evaluate(() => ({ mode: __h.mode, total: __h.board.length + __h.deck.length, solid: __h.board.every((c) => c.shading === "solid") }));
    check("hash, Junior: J plays with the 27 solid cards (the Deck count follows), and the rule line leaves shading out; Set-Chain can be Junior too",
      j.pressed === "true" && j.total === 27 && j.deckShown === j.deck && j.solid && !/shading/.test(j.rule) && j2.mode === "chain" && j2.total === 27 && j2.solid, { j, j2 });
    await r.close();
  }

  // ---- the Daily: the same deal on every load that day, a different one in
  // each way to play; its clear is recorded as today's (not as the best)
  {
    const r = await openM(null, { mode: "normal", daily: true });
    const ids = () => r.evaluate(() => __h.board.map((c) => c.id).join(" ") + " | " + __h.deck.map((c) => c.id).join(" "));
    const d1 = await ids();
    const hud = await r.evaluate(() => document.getElementById("statBestK").textContent + " " + document.getElementById("statBest").textContent);
    await r.reload({ waitUntil: "domcontentloaded" }); await r.waitForSelector(".mute-toggle"); await r.waitForTimeout(300);
    await redeal(r, []);
    const d2 = await ids();
    await redeal(r, ["2"]);
    const d3 = await ids();
    check("hash, Daily: the deal is the same on a second load, and Set-Chain's Daily is another deal", d1 === d2 && d3 !== d1, { d1: d1.slice(0, 60), d2: d2.slice(0, 60), d3: d3.slice(0, 60) });
    await redeal(r, ["1"]);
    const out = await playOut(r);
    const rec = await r.evaluate(() => ({ daily: JSON.parse(localStorage.getItem("hash_daily") || "null"), best: localStorage.getItem("set_best_time"), hud: document.getElementById("statBestK").textContent + " " + document.getElementById("statBest").textContent }));
    check("hash, Daily: the HUD shows Today's time in place of Best; a clear is recorded as today's Normal Daily and named on the end card, and leaves the best alone",
      hud === "Today none" && out.over && /Normal, Daily No\. \d+/.test(out.body) && rec.daily && typeof rec.daily.done.normal === "number" && rec.best === null && /^Today \d+:\d\d$/.test(rec.hud), { hud, out, rec });
    check("hash (Daily): no page errors", r.errs.length === 0, r.errs);
    await r.close();
  }

  // ---- each way to play keeps its own best: a Set-Chain clear and a Junior
  // UltraSet clear each save their own, not Normal's
  {
    const r = await openM(null, { mode: "chain" });
    const o1 = await playOut(r);
    await redeal(r, ["3", "j"]);   // (by the cleared-deck card's Modes)
    const o2 = await playOut(r);
    const keys = await r.evaluate(() => Object.keys(localStorage).filter((k) => /^set_best_time/.test(k)).sort().join(" "));
    const logs = await r.evaluate(() => document.querySelectorAll("#logList li").length);
    check("hash: a Set-Chain clear and a Junior UltraSet clear each save a best of their own, Normal's untouched; the end card names the mode",
      o1.over && /^Set-Chain/.test(o1.body) && o2.over && /^UltraSet, Junior/.test(o2.body) && keys === "set_best_time_chain set_best_time_ultra_junior", { o1, o2, keys });
    check("hash: the log has every one found", logs >= 1, logs);
    check("hash (bests): no page errors", r.errs.length === 0, r.errs);
    await r.close();
  }

  // ---- fit: on phones and laptops the Menu row, the HUD, the tray, the
  // table and the buttons are all on the first screen, nothing wider than it;
  // on a laptop the log stands beside the table, on a phone below the page.
  // And the menu card fits the screen whole, below the corner buttons, with
  // nothing to scroll and nothing wider than the screen.
  {
    const sizes = [[320, 568, true], [360, 640, true], [390, 664, true], [375, 553, true], [360, 560, true], [1280, 900, false], [1366, 657, false], [1280, 600, false]];
    const bad = [], seen = {};
    for (const [w, h, phone] of sizes) {
      const c = await lib.newContext(browser, phone ? Object.assign({}, require("@playwright/test").devices["Pixel 7"], { viewport: { width: w, height: h } }) : { viewport: { width: w, height: h } });
      for (const seed of [{ mode: "normal" }, { mode: "chain", junior: true, daily: true }]) {
        const q = await openM(c, seed, true);
        const m = await q.evaluate((w) => {
          const card = document.querySelector(".menu-card").getBoundingClientRect(), ov = document.getElementById("menu");
          const corner = Math.max(...[...document.querySelectorAll(".nav-back-games, .rm-toggle, .mute-toggle, .gs-pause-btn")].map((e) => e.getBoundingClientRect().bottom));
          const out = [...document.querySelectorAll(".menu-card *")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.left < card.left - 0.5 || r.right > card.right + 0.5); }).map((e) => e.id || e.className || e.tagName);
          return { top: Math.round(card.top), bottom: Math.round(card.bottom), corner: Math.round(corner), vh: innerHeight, scroll: ov.scrollHeight - ov.clientHeight, over: Math.max(document.documentElement.scrollWidth, innerWidth) - w, out };
        }, w);
        seen[w + "x" + h] = m.top + ".." + m.bottom;
        if (m.top < m.corner + 4 || m.bottom > m.vh || m.scroll > 0 || m.over > 0 || m.out.length) bad.push(w + "x" + h + " " + JSON.stringify(seed) + ": " + JSON.stringify(m));
        await q.close();
      }
      await c.close();
    }
    check("hash: the menu card fits the screen whole below the corner buttons, nothing to scroll and nothing past its edges, at 320 x 568, 360 x 640, 390 x 664, 375 x 553, 360 x 560 and on 1280 x 900, 1366 x 657 and 1280 x 600 laptops",
      bad.length === 0, bad.length ? bad : seen);
  }
  {
    // (a phone on its side is too short for the whole table: there the cards
    // keep a playable size and the page scrolls to the buttons)
    const sizes = [[320, 568, true], [360, 640, true], [390, 664, true], [375, 553, true], [1280, 800, false], [1366, 657, false], [1280, 600, false], [844, 390, true, true], [667, 375, true, true]];
    const bad = [], seen = {};
    for (const [w, h, phone, side] of sizes) {
      const c = await lib.newContext(browser, phone ? Object.assign({}, require("@playwright/test").devices["Pixel 7"], { viewport: { width: w, height: h } }) : { viewport: { width: w, height: h } });
      for (const mode of ["normal", "chain", "ultra"]) {
        const q = await openM(c, { mode });
        // (a deal with no Hash in its first twelve has fifteen: measured on twelve)
        for (let k = 0; k < 6 && await q.evaluate(() => __h.board.length > 12); k++) { await q.evaluate(() => document.getElementById("newBtn").click()); await q.waitForTimeout(100); }
        const m = await q.evaluate((w) => {
          const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { t: Math.round(b.top), b: Math.round(b.bottom), l: Math.round(b.left), r: Math.round(b.right), h: Math.round(b.height) }; };
          const card = r("#board .card");
          return { over: Math.max(document.documentElement.scrollWidth, innerWidth) - w, vh: innerHeight, modes: r(".modes"), hud: r(".hud"), tray: document.getElementById("tray").hidden ? null : r("#tray"),
            board: r("#board"), controls: r(".controls"), log: r("#log"), card: card && card.h, logAfter: !document.querySelector(".wrap").contains(document.getElementById("log")) };
        }, w);
        const key = w + "x" + h + " " + mode;
        seen[key] = "card " + m.card + "px";
        const low = [m.modes, m.hud, m.tray, m.board, m.controls].filter(Boolean).filter((b) => b.t < 0 || b.b > m.vh + 1).length;
        if (side) { if (m.over > 0 || m.card < 40) bad.push(key + ": " + JSON.stringify(m)); }
        else if (m.over > 0 || low || m.card < 34) bad.push(key + ": " + JSON.stringify(m));
        else if (phone && !m.logAfter) bad.push(key + ": the log isn't below the page");
        else if (!phone && (m.logAfter || m.log.l < m.board.r || m.log.b > m.vh || m.log.h < 120)) bad.push(key + ": the log isn't beside the table " + JSON.stringify(m.log));
        await q.close();
      }
      await c.close();
    }
    check("hash: at 320 x 568, 360 x 640, 390 x 664, 375 x 553 and on 1280 x 800, 1366 x 657 and 1280 x 600 laptops, every mode's row, HUD, tray, table and buttons fit the first screen (cards at least 34 px tall), the log beside the table on a laptop and below the page on a phone; on a phone on its side (844 x 390, 667 x 375) the cards stay at least 40 px tall",
      bad.length === 0, bad.length ? bad : seen);
  }

  // ---- a hint glows blue, not the gold of a picked card, and isn't a pick
  {
    const r = await openM();
    await r.waitForFunction(() => !document.querySelector("#board .card.arriving"), null, { timeout: 8000 });
    await r.click("#hintBtn"); await r.waitForTimeout(80);
    const hint = await r.evaluate(() => {
      const h = document.querySelector("#board .card.hint"), cs = h && getComputedStyle(h);
      return { border: cs && cs.borderTopColor, picked: document.querySelectorAll("#board .card.selected").length, gold: getComputedStyle(document.documentElement).getPropertyValue("--gold").trim() };
    });
    check("hash: a hint glows blue (not the gold of a picked card) and picks nothing", hint.border === "rgb(74, 168, 255)" && hint.picked === 0, hint);
    check("hash (hint colour): no page errors", r.errs.length === 0, r.errs);
    await r.close();
  }

  // ---- a claimed Hash flies to its row in Found (Normal), or to the Last Hash
  // beside the table (Set-Chain); the new cards come from the pile. With
  // Visual FX on or off alike (where a card goes is play): FX on the new
  // cards fly face down and turn up on the way, FX off they come face up.
  for (const [mode, off] of [["normal", false], ["chain", false], ["normal", true], ["chain", true]]) {
    const r = await openM(null, { mode });
    if (off) { await r.evaluate(() => { localStorage.setItem("reduceMotion:hash", "1"); }); await r.reload({ waitUntil: "domcontentloaded" }); await r.waitForSelector(".mute-toggle"); await r.evaluate(() => Hash.start()); }
    await r.waitForFunction(() => !document.querySelector("#board .card.arriving"), null, { timeout: 8000 });
    // (a deal with no Hash in its first twelve has fifteen, and a claim there
    // shrinks the table with no refill: dealt again until it has twelve)
    for (let k = 0; k < 8 && await r.evaluate(() => __h.board.length > 12); k++) {
      await r.evaluate(() => document.getElementById("newBtn").click());
      await r.waitForFunction(() => !document.querySelector("#board .card.arriving, .flyer"), null, { timeout: 8000 });
    }
    const flown = await r.evaluate(() => new Promise((res) => {
      const t = __h.findAny(), b = __h.board, ids = t.map((c) => c.id);
      t.forEach((c) => { const i = b.indexOf(c); document.querySelector('#board .card[data-idx="' + i + '"]').click(); });
      const where = __h.mode === "chain" ? "#trayCards .card" : "#logList li:first-child .mini";
      // every card that flies, as it's sent: a claimed one, or a new one (face down and turning, or face up)
      const sent = { claimed: 0, backs: 0, faces: 0, turns: 0 };
      new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => {
        if (n.nodeType !== 1 || !n.classList.contains("flyer")) return;
        if (ids.includes(n.dataset.id)) sent.claimed++; else if (n.classList.contains("dealt-card")) sent.backs++; else sent.faces++;
        const tr = n.querySelector(".turn");
        if ((tr ? tr.getAnimations() : n.getAnimations()).some((a) => a.effect.getKeyframes().some((k) => /rotateY/.test(k.transform || "")))) sent.turns++;
      }))).observe(document.body, { childList: true });
      let mid = null;
      // (looked at once the cards are on their way, by the page's own clock)
      (function look(n) {
        const fl = document.querySelectorAll(".flyer:not(.back)").length;
        if (fl && !mid) mid = { flying: fl, waiting: ids.filter((id) => { const e = document.querySelector(where + '[data-id="' + id + '"]'); return e && e.classList.contains("landing"); }).length };
        if (n < 200 && (!mid || document.querySelector(".flyer"))) return setTimeout(() => look(n + 1), 15);
        res({ mid, sent, fxOff: RM_ON(), kept: ids.filter((id) => { const e = document.querySelector(where + '[data-id="' + id + '"]'); return e && !e.classList.contains("landing"); }).length,
          left: document.querySelectorAll(".flyer, #board .card.arriving, .landing").length, pile: !document.getElementById("pile").hidden });
      })(0);
    }));
    const s = flown.sent;
    check("hash, FX " + (off ? "off" : "on") + " (" + mode + "): a claimed Hash's three cards fly to " + (mode === "chain" ? "the Last Hash beside the table" : "their row in Found") + ", shown there as they land; the refill comes from the pile beside the table, " +
      (off ? "face up, with no turn" : "face down, turning up on the way"),
      flown.fxOff === off && flown.mid && flown.mid.flying === 3 && flown.mid.waiting === 3 && flown.kept === 3 && flown.left === 0 && flown.pile && s.claimed === 3 &&
      (off ? s.faces >= 3 && s.backs === 0 && s.turns === 0 : s.backs >= 3 && s.faces === 0 && s.turns === s.backs), flown);
    check("hash (claim flights, " + mode + ", FX " + (off ? "off" : "on") + "): no page errors", r.errs.length === 0, r.errs);
    await r.close();
  }

  // (in the page) each face-down card's brand: SAM over LU large in its top
  // part, PLAYING CARD CO. small under them, both inside the card
  const BRANDS = (sel) => [...document.querySelectorAll(sel)].filter((c) => c.getClientRects().length).slice(0, 4).map((c) => {
    const cr = c.getBoundingClientRect(), b = c.querySelector(".brand");
    if (!b || getComputedStyle(b).display === "none") return { card: c.className, shown: false };
    // (each text's ink: its box across, and from the face's own metrics top to bottom)
    const cv = document.createElement("canvas").getContext("2d");
    const ink = (e) => {
      const rg = document.createRange(); rg.selectNodeContents(e); const r = rg.getBoundingClientRect(), cs = getComputedStyle(e);
      cv.font = cs.fontWeight + " " + cs.fontSize + " " + cs.fontFamily;
      const m = cv.measureText(e.textContent), base = r.top + m.fontBoundingBoxAscent;
      return { t: base - m.actualBoundingBoxAscent - cr.top, b: cr.bottom - (base + m.actualBoundingBoxDescent), l: r.left - cr.left, r: cr.right - r.right, h: m.actualBoundingBoxAscent + m.actualBoundingBoxDescent };
    };
    const [sam, lu] = [...b.querySelectorAll("b span")].map(ink), small = ink(b.querySelector("small"));
    const words = [...b.querySelectorAll("b span, small")].map((e) => e.textContent).join(" ");
    const inside = [sam, lu, small].every((x) => x.t >= 0 && x.b >= 0 && x.l >= 0 && x.r >= 0);
    const faces = [...c.querySelectorAll(".sym")].filter((s) => getComputedStyle(s).visibility !== "hidden").length;
    const H = cr.height, luTo = H - lu.b, smallFrom = small.t;
    return { card: c.className, shown: true, h: Math.round(H), words, inside, faces, samFrom: Math.round(sam.t), samTo: Math.round(H - sam.b), luFrom: Math.round(lu.t), luTo: Math.round(luTo), smallFrom: Math.round(smallFrom), smallTo: Math.round(H - small.b),
      // SAM over LU, from near the top to two thirds down at least; PLAYING CARD CO. under them, smaller
      ok: words === "SAM LU PLAYING CARD CO." && inside && faces === 0 && H - sam.b <= lu.t && sam.t <= 0.2 * H && luTo >= 0.62 * H && smallFrom > luTo && small.h < lu.h / 2 };
  });

  // ---- the deck's back: SAM LU PLAYING CARD CO., SAM over LU filling the
  // top of the card and PLAYING CARD CO. small under them, inside the card
  // at every size: the deck's pile beside the table (a laptop), the table
  // paused, the menu's table; and no "made by" line on the page
  {
    const bad = [], seen = {};
    for (const [w, h, phone] of [[1280, 900, false], [1280, 600, false], [1366, 657, false], [390, 664, true], [320, 568, true], [375, 553, true]]) {
      const c = await lib.newContext(browser, phone ? Object.assign({}, require("@playwright/test").devices["Pixel 7"], { viewport: { width: w, height: h } }) : { viewport: { width: w, height: h } });
      const q = await openM(c, { mode: "chain" }, true);
      const menu = await q.evaluate(BRANDS, "#board .card.facedown");
      await q.evaluate(() => Hash.start());
      await q.waitForFunction("!" + COMING, null, { timeout: 8000 });
      const pile = phone ? [] : await q.evaluate(BRANDS, "#pile .back:last-child");
      // (a Hash claimed, so the Set-Chain tray holds cards too)
      await q.evaluate(async () => { const t = __h.findAny(); t.forEach((x) => document.querySelector('#board .card[data-idx="' + __h.board.indexOf(x) + '"]').click()); });
      await q.waitForFunction(() => !__h.locked && !document.querySelector(".flyer, .landing"), null, { timeout: 8000 });
      await q.keyboard.press("p"); await q.waitForTimeout(150);
      const table = await q.evaluate(BRANDS, "#board .card"), tray = await q.evaluate(BRANDS, "#trayCards .card:not(.slot)");
      const made = await q.evaluate(() => [...document.querySelectorAll("body *")].filter((e) => !e.children.length && /made by/i.test(e.textContent)).length);
      const all = menu.concat(pile, table, tray);
      seen[w + "x" + h] = all.filter((x) => x.ok).length + " backs, cards " + [...new Set(all.map((x) => x.h))].join("/") + "px";
      const wrong = all.filter((x) => !x.ok);
      if (wrong.length || !menu.length || (!phone && !pile.length) || !table.length || !tray.length || made) bad.push(w + "x" + h + ": " + JSON.stringify({ wrong: wrong.slice(0, 3), menu: menu.length, pile: pile.length, table: table.length, tray: tray.length, made }));
      await c.close();
    }
    check("hash: the deck's back reads SAM over LU large in the top of the card and PLAYING CARD CO. small under them, both inside the card, on the pile, the paused table and tray and the menu's table, at 1280 x 900, 1280 x 600, 1366 x 657, 390 x 664, 320 x 568 and 375 x 553; no \"made by\" line",
      bad.length === 0, bad.length ? bad : seen);
  }

  // ---- while play is hidden the table's cards lie face down, showing the
  // deck's back (not blank): paused by P, under the "Leave this game?" box
  // mid-deck, and when the tab loses focus; their faces come back on resume
  {
    const q = await open();
    const look2 = () => q.evaluate(() => ({
      backs: [...document.querySelectorAll("#board .card")].filter((c) => { const b = c.querySelector(".brand"); return b && getComputedStyle(b).display !== "none" && !/rgb\(2[0-9][0-9], 2[0-9][0-9]/.test(getComputedStyle(c).backgroundImage); }).length,
      faces: [...document.querySelectorAll("#board .card .sym")].filter((s) => getComputedStyle(s).visibility !== "hidden").length,
      cards: document.querySelectorAll("#board .card").length }));
    await q.keyboard.press("p"); await q.waitForTimeout(150);
    const byP = await look2();
    await q.keyboard.press("p"); await q.waitForTimeout(150);
    const back1 = await look2();
    await q.click("#hintBtn"); await q.waitForTimeout(100);
    await q.keyboard.press("Home"); await q.waitForTimeout(250);
    const byLeave = Object.assign(await look2(), { asked: await q.evaluate(() => !!document.querySelector(".gs-dialog")) });
    await q.keyboard.press("Enter"); await q.waitForTimeout(200);   // (Keep playing)
    await q.evaluate(() => window.dispatchEvent(new Event("blur"))); await q.waitForTimeout(150);
    const byBlur = await look2();
    await q.keyboard.press("p"); await q.waitForTimeout(150);
    const back2 = await look2();
    const allDown = (x) => x.cards >= 12 && x.backs === x.cards && x.faces === 0, allUp = (x) => x.cards >= 12 && x.backs === 0 && x.faces > 0;
    check("hash: while play is hidden the table's cards lie face down, showing the deck's back: paused by P, under the \"Leave this game?\" box, and on losing focus; the faces come back on resume",
      allDown(byP) && allUp(back1) && byLeave.asked && allDown(byLeave) && allDown(byBlur) && allUp(back2), { byP, back1, byLeave, byBlur, back2 });
    check("hash (face down): no page errors", q.errs.length === 0, q.errs);
    await q.close();
  }

  // ---- a deal comes off the top of the deck: the cards wait over the pile
  // stacked in the order they go, the first dealt on top. With Visual FX on
  // each flies face down and turns over on the way, the turn beginning a
  // third of the way there and ending as it lands, face up (nothing turns
  // after it's down); with it off each flies face up, with no turn. On a
  // phone, where the pile has no room (just off the screen's left edge), the
  // same order.
  {
    const got = {};
    for (const [name, opts, off] of [["laptop", { viewport: { width: 1280, height: 900 } }, false], ["laptop", { viewport: { width: 1280, height: 900 } }, true],
      ["phone", Object.assign({}, require("@playwright/test").devices["Pixel 7"], { viewport: { width: 390, height: 664 } }), false]]) {
      const c = await lib.newContext(browser, opts);
      const q = await lib.open(c, base, "games/hash/", { before: async (pg) => {
        await lib.injectScript(pg, "games/hash/game.js", [HOOK]);
        if (off) await pg.addInitScript(() => { try { localStorage.setItem("reduceMotion:hash", "1"); } catch (e) {} });
        // (every turn given to a card on the table, as it's given)
        await pg.addInitScript(() => {
          window.__turned = 0;
          const an = Element.prototype.animate;
          Element.prototype.animate = function (k) { if (this.closest && this.closest("#board") && JSON.stringify(k).includes("rotateY")) window.__turned++; return an.apply(this, arguments); };
        });
      } });
      const m = await q.evaluate(() => {
        Hash.start();
        const pile = document.getElementById("pile").getBoundingClientRect();
        const fl = [...document.querySelectorAll(".flyer")];
        return { pileShown: !document.getElementById("pile").hidden, flyers: fl.map((f) => {
          const a = f.getAnimations()[0], t = f.querySelector(".turn"), ta = t && t.getAnimations()[0], tk = ta ? ta.effect.getKeyframes() : [];
          return { z: +getComputedStyle(f).zIndex, delay: a.effect.getTiming().delay, dur: a.effect.getTiming().duration, atPile: Math.abs(f.getBoundingClientRect().left - pile.left) < 1.5 && Math.abs(f.getBoundingClientRect().top - pile.top) < 1.5,
            down: !!t && /rotateY\(180deg\)/.test(tk[0] && tk[0].transform) && tk[1] && /rotateY\(180deg\)/.test(tk[1].transform) && tk[1].offset >= 0.25 && tk[1].offset <= 0.5 && /rotateY\(0deg\)/.test(tk[tk.length - 1].transform),
            sameTime: !!ta && ta.effect.getTiming().duration === a.effect.getTiming().duration && ta.effect.getTiming().delay === a.effect.getTiming().delay, back: !!f.querySelector(".back .brand"),
            plain: !t && !f.getAnimations().some((x) => JSON.stringify(x.effect.getKeyframes()).includes("rotateY")) };
        }) };
      });
      await q.waitForFunction("!" + COMING, null, { timeout: 8000 });
      await q.waitForTimeout(300);
      m.turnedOnTable = await q.evaluate(() => window.__turned);
      const f = m.flyers;
      m.order = f.length >= 12 && f.every((x, i) => i === 0 || (x.z < f[i - 1].z && x.delay > f[i - 1].delay));
      m.summary = { n: f.length, z: f.slice(0, 3).map((x) => x.z), delays: f.slice(0, 3).map((x) => x.delay), dur: f[0] && f[0].dur, ends: f.length ? Math.max(...f.map((x) => x.delay + x.dur)) : 0 };
      got[name + (off ? " off" : " on")] = m;
      if (q.errs.length) m.errs = q.errs;
      await c.close();
    }
    const on = got["laptop on"], offL = got["laptop off"], ph = got["phone on"];
    check("hash: a deal comes off the top of the deck: the cards wait over the pile in the order they go, the first dealt on top (laptop, FX on and off), and in the same order on a phone, where the pile has no room",
      on.order && on.pileShown && on.flyers.every((x) => x.atPile) && offL.order && ph.order && !ph.pileShown, { on: on.summary, off: offL.summary, phone: ph.summary });
    check("hash, FX on: each dealt card flies face down (the deck's back) and turns over on the way, the turn ending as it lands, face up; nothing turns once it's down; the deal is all down within 0.8 s",
      on.flyers.every((x) => x.down && x.sameTime && x.back) && on.turnedOnTable === 0 && ph.flyers.every((x) => x.down && x.sameTime) && ph.turnedOnTable === 0 && on.summary.ends <= 800,
      { flyers: on.flyers.slice(0, 2), turned: on.turnedOnTable, phoneTurned: ph.turnedOnTable, ends: on.summary.ends });
    check("hash, FX off: each dealt card flies face up with no turn, before or after it lands", offL.flyers.every((x) => x.plain) && offL.turnedOnTable === 0, { flyers: offL.flyers.slice(0, 2), turned: offL.turnedOnTable });
    check("hash (the deal off the deck): no page errors", !on.errs && !offL.errs && !ph.errs, [on.errs, offL.errs, ph.errs]);
  }

  // ---- the felt: with Visual FX on its lamplight and sheen drift slowly
  // (CSS animations on transform and opacity only); with it off the same
  // light and sheen hold still; paused, they hold still too
  {
    const got = {};
    for (const off of [false, true]) {
      const q = await lib.open(ctx, base, "games/hash/", { before: async (pg) => {
        await lib.injectScript(pg, "games/hash/game.js", [HOOK]);
        await pg.addInitScript((o) => { try { localStorage.setItem("reduceMotion:hash", o ? "1" : "0"); } catch (e) {} }, off);
      } });
      // (each layer's transform and opacity, now and 1.5 s later by the page's clock)
      const sample = () => q.evaluate(() => new Promise((res) => {
        const layers = [...document.querySelectorAll(".felt > *")];
        const read = () => layers.map((e) => getComputedStyle(e).transform + " " + getComputedStyle(e).opacity);
        const a = read();
        setTimeout(() => res({ layers: layers.length, moved: read().some((v, i) => v !== a[i]),
          anims: layers.map((e) => e.getAnimations().map((x) => x.playState).join(",")),
          props: [...new Set(layers.flatMap((e) => e.getAnimations().flatMap((x) => x.effect.getKeyframes().flatMap((k) => Object.keys(k).filter((p) => !/^(offset|easing|composite|computedOffset)$/.test(p))))))] }), 1500);
      }));
      const s = { menu: await sample() };
      await q.evaluate(() => Hash.start());
      await q.waitForFunction("!" + COMING, null, { timeout: 8000 });
      await q.keyboard.press("p"); await q.waitForTimeout(100);
      s.paused = await sample();
      await q.keyboard.press("p"); await q.waitForTimeout(100);
      s.resumed = await sample();
      s.errs = q.errs;
      got[off ? "off" : "on"] = s;
      await q.close();
    }
    const on = got.on, off = got.off;
    check("hash, FX on: the felt's lamplight and sheen drift slowly (transform and opacity only), and hold still while paused",
      on.menu.layers === 2 && on.menu.moved && on.menu.props.every((p) => p === "transform" || p === "opacity") && on.menu.props.length > 0 &&
      !on.paused.moved && on.paused.anims.every((a) => /paused/.test(a)) && on.resumed.moved, on);
    check("hash, FX off: the same lamplight and sheen are there, held still", off.menu.layers === 2 && !off.menu.moved && off.menu.anims.every((a) => a === "") && !off.resumed.moved, off);
    check("hash (the felt): no page errors", on.errs.length === 0 && off.errs.length === 0, [on.errs, off.errs]);
  }

  // ---- How to play opens as a card laid over the table: every card keeps
  // its place and size (the rules once opened under the table and took its
  // height, the cards shrinking to nothing on a laptop and the page growing
  // past a short window), the card lies over the table inside the window and
  // covers it, and it shuts again: I (as it opened), Esc (staying in the
  // game), Got it (Space or Enter), or a click beside it. The clock runs on while it is open
  // and the in-play keys wait (H gives no hint).
  {
    const { devices } = require("@playwright/test");
    const phone = (w, h) => Object.assign({}, devices["Pixel 7"], { viewport: { width: w, height: h } });
    const SIZES = [
      ["1707x900", { viewport: { width: 1707, height: 900 } }, false],
      ["1366x657", { viewport: { width: 1366, height: 657 } }, false],
      ["1280x600", { viewport: { width: 1280, height: 600 } }, false],
      ["phone 390x664", phone(390, 664), true],
      ["phone 320x568", phone(320, 568), true],
      ["phone on its side 844x390", phone(844, 390), true],
    ];
    for (const [name, opts, touch] of SIZES) {
      const c = await lib.newContext(browser, opts);
      const q = await lib.open(c, base, "games/hash/", { before: (pg) => lib.injectScript(pg, "games/hash/game.js", [HOOK]) });
      await q.evaluate(() => Hash.start());
      await q.waitForFunction("!" + COMING, null, { timeout: 8000 });
      // (each card's box on the page, scrolling counted: a phone scrolls down to the rules' line)
      const read = () => q.evaluate(() => {
        const box = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
        const cards = [...document.querySelectorAll("#board .card")].map((el) => { const r = el.getBoundingClientRect(); return [r.left + scrollX, r.top + scrollY, r.width, r.height].map(Math.round).join(","); });
        const card = document.querySelector(".rules-card"), board = box(document.getElementById("board"));
        const cb = card && card.getClientRects().length ? box(card) : null;
        // a spot on the table that the card covers, and what a press there meets
        let under = null;
        if (cb && board) {
          const x = Math.max(cb.l, board.l) + 6, y = Math.max(cb.t, board.t) + 6;
          const at = document.elementFromPoint(x, y);
          under = { onTable: x < board.r && y < board.b, veiled: !!(at && at.closest(".rules-veil")) };
        }
        return { cards, open: document.querySelector(".rules").open, card: cb, board, under, w: innerWidth, h: innerHeight, pageH: document.documentElement.scrollHeight,
          hints: document.querySelectorAll("#board .card.hint").length, focus: document.activeElement && document.activeElement.id };
      });
      const shut = () => q.evaluate(() => !document.querySelector(".rules").open);
      const before = await read();
      const t0 = await q.evaluate(() => __h.clock());
      if (touch) await q.tap(".rules > summary"); else await q.keyboard.press("i");
      await q.waitForTimeout(150);
      const open = await read();
      if (!touch) { await q.keyboard.press("h"); await q.waitForTimeout(100); }
      await q.waitForTimeout(1000);
      const later = await read();
      const t1 = await q.evaluate(() => __h.clock());
      const c1 = open.card;
      check("hash (" + name + "): How to play opens as a card over the table, every card keeping its place and size, the card inside the window" + (touch ? "" : " and the page no taller"),
        open.open && c1 && before.cards.length >= 12 && JSON.stringify(open.cards) === JSON.stringify(before.cards) &&
        c1.l >= 0 && c1.t >= 0 && c1.r <= open.w + 0.5 && c1.b <= open.h + 0.5 && open.under && open.under.onTable && open.under.veiled &&
        (touch || open.pageH <= open.h), { before: before.cards.slice(0, 2), open: open.cards.slice(0, 2), card: c1, board: open.board, under: open.under, w: open.w, h: open.h, pageH: open.pageH });
      const how = [];
      if (!touch) {
        await q.keyboard.press("i"); await q.waitForTimeout(150); how.push(["I", await shut()]);
        await q.keyboard.press("i"); await q.waitForTimeout(150);
        await q.keyboard.press("Escape"); await q.waitForTimeout(200); how.push(["Esc", await shut(), q.leaves]);
        await q.keyboard.press("i"); await q.waitForTimeout(150);
        await q.keyboard.press("Enter"); await q.waitForTimeout(150); how.push(["Enter on Got it", await shut()]);
        await q.keyboard.press("i"); await q.waitForTimeout(150);
        await q.keyboard.press(" "); await q.waitForTimeout(150); how.push(["Space on Got it", await shut()]);
        await q.click(".rules > summary"); await q.waitForTimeout(150);
        await q.click("#rulesClose"); await q.waitForTimeout(150); how.push(["Got it", await shut()]);
        await q.click(".rules > summary"); await q.waitForTimeout(150);
        await q.mouse.click(6, open.h - 6); await q.waitForTimeout(150); how.push(["beside", await shut()]);
      } else {
        await q.tap("#rulesClose"); await q.waitForTimeout(150); how.push(["Got it", await shut()]);
        await q.tap(".rules > summary"); await q.waitForTimeout(150);
        await q.touchscreen.tap(4, open.h - 4); await q.waitForTimeout(150); how.push(["beside", await shut()]);
      }
      const after = await read();
      check("hash (" + name + "): How to play shuts again" + (touch ? " (Got it, a tap beside it)" : " (I, Esc staying in the game, Enter or Space on Got it, Got it, a click beside it)") + ", the cards as they were" + (touch ? "" : "; the clock runs on while it is open and H gives no hint"),
        how.every((x) => x[1] === true) && how.every((x) => x[2] === undefined || x[2] === 0) && !after.open && JSON.stringify(after.cards) === JSON.stringify(before.cards) &&
        (touch || (later.open && later.hints === 0 && open.focus === "rulesClose" && t1 - t0 >= 1000)) && q.errs.length === 0,
        { how, hints: later.hints, focus: open.focus, ran: t1 - t0, errs: q.errs });
      await c.close();
    }
  }

  await ctx.close();
};
