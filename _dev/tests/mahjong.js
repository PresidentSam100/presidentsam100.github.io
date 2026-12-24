// Mahjong: Enter on a focused mode button only picks the mode, and a mode
// clicked with the mouse doesn't take over the run Enter then starts (a
// Classic deal used to be recorded as the Daily); Ctrl+Z does nothing while
// paused; a reshuffle drops the old selection, and one that can't re-deal
// costs nothing and points at Undo, and so does the no-pairs nudge when no
// reshuffle can fit, which also offers New deal (and on the Daily, giving
// up), asking first; the keycaps hide on a phone. Eight layouts, each a valid
// board of 144 tiles, all listed on the menu in a grid of pictures, picked
// with a press or the arrows; each deals the full
// set, can be cleared, fits the screen and keeps its own fastest clear; the
// Daily's is the day's own, at random, every layout once in each round of
// days and never the same two days running; the games page's reset clears
// every layout's.
// Motion, with Visual FX as its one switch (the menu has no Animations option
// of its own, and an old visit's choice from it is ignored): with FX on a
// deal's tiles drop in from above, a matched pair comes together and is gone,
// a shuffle's tiles travel from where their faces lay; with it off the deal
// and the pair are told by fading, and a shuffle's tiles still travel, only
// straight; the switch takes effect mid-game; a press, a pause or the switch
// lands whatever is on its way, and a pair still drawn on its way out is deaf
// to the mouse, which plays straight on; no time comes off the clock for any
// of it. The end card comes up once the last pair has gone (its flight, or
// its fade with FX off).
// The HUD keeps clear of the corner buttons at every window width.
// Tiles on one layer lie level, and none's side or shadow is drawn over the
// face of the tile beside it.
const HOOK = ["    toMenu: toMenu\n  };\n})();", `    toMenu: toMenu,
    pos: function () { return pos; },
    setLive: function (a, k) { live = new Set(a); if (k) a.forEach(function (i, j) { kinds[i] = k[j]; }); undoStack = [[0, 1]]; selected = -1; buildBoard(); hud(); },
    nudge: function () { hint(true); },
    dailyOf: function (n) { return dailyLayout(n == null ? today().n : n).id; }
  };
})();`];
// (the dead-board checks build their desk on the turtle's middle stack, so
// they hold the Daily to the turtle)
const DAILY_TURTLE = ["function layoutNow() { return mode === \"daily\" ? dailyLayout(today().n)", "function layoutNow() { return mode === \"daily\" ? LAYOUTS[0]"];

module.exports = async ({ browser, base, check, lib }) => {
  // (the checks of the rules run on a served script whose tiles are never
  // drawn on their way, each movement done the moment it is asked for:
  // nothing is on its way, and a desk cleared in no time keeps a time.
  // `moving` serves the game's own motion; `more` are further edits to the
  // served script; `off` opens with Visual FX off.)
  const STILL = ["  function play(list, el, frames, opts, done) {", "  function play(list, el, frames, opts, done) {\n    if (done) { done(); return; }"];
  const FX_OFF = () => { try { localStorage.setItem("reduceMotion:mahjong", "1"); } catch (e) {} };
  // (what the old Animations option kept for a visitor who had turned it off)
  const OLD_OFF = () => { try { localStorage.setItem("mahjong_anim", "0"); } catch (e) {} };
  const open = (ctx, moving, more, off) => lib.open(ctx, base, "games/mahjong/", { before: async (pg) => {
    if (moving) await pg.addInitScript(OLD_OFF);
    if (off) await pg.addInitScript(FX_OFF);
    await lib.injectScript(pg, "games/mahjong/game.js", [HOOK].concat(moving ? [] : [STILL], more || []));
  } });
  const done = async (p, what) => { check("mahjong " + what + ": no page errors", p.errs.length === 0, p.errs); await p.close(); };
  // clear the desk by free pairs (reshuffling when stuck)
  const clearDesk = (p) => p.evaluate(() => { for (let n = 0; n < 500 && Mahjong.tilesLeft(); n++) if (!Mahjong.removeOnePair()) Mahjong.shuffleNow(); return Mahjong.tilesLeft(); });
  let ctx = await lib.newContext(browser);

  // ---- Enter on a focused mode button picks that mode and starts nothing
  let p = await open(ctx);
  await p.keyboard.press("1");
  await p.evaluate(() => document.querySelector('#pick-mode button[data-v="daily"]').focus());
  await p.keyboard.press("Enter"); await p.waitForTimeout(150);
  const menu = await p.evaluate(() => ({ state: Mahjong.state(), mode: localStorage.getItem("mahjong_mode") }));
  check("mahjong: Enter on the focused Daily button picks it, without dealing a Classic turtle", menu.state === "menu" && menu.mode === "daily", menu);
  await done(p, "menu Enter");

  // ---- Daily clicked, then Classic picked by key: the deal Enter starts is a
  // Classic one all the way to its record
  p = await open(ctx);
  await p.click('#pick-mode button[data-v="daily"]');
  await p.keyboard.press("1");
  await p.keyboard.press("Enter"); await p.waitForTimeout(150);
  const started = await p.evaluate(() => Mahjong.state());
  // (cleared by taking any free pair, shuffling when stuck, which can end on a
  // board no shuffle fits: then a fresh Classic deal is tried)
  let left = started === "play" ? await clearDesk(p) : -1;
  for (let n = 0; n < 3 && left > 0; n++) { await p.evaluate(() => Mahjong.start("classic")); await p.waitForTimeout(150); left = await clearDesk(p); }
  await p.waitForTimeout(100);
  const rec = await p.evaluate(() => ({ state: Mahjong.state(), daily: Mahjong.daily().done, classic: localStorage.getItem("mahjong_best_classic") }));
  check("mahjong: after clicking Daily then pressing 1, Enter deals a Classic turtle, recorded as Classic and not as today's Daily",
    started === "play" && left === 0 && rec.state === "over" && !rec.daily && Number(rec.classic) > 0, Object.assign({ started, left }, rec));
  await done(p, "mouse then Enter");

  // ---- paused, Ctrl+Z takes nothing back; resumed, it does
  p = await open(ctx);
  await p.evaluate(() => { Mahjong.start("classic"); Mahjong.removeOnePair(); });
  const t0 = await p.evaluate(() => Mahjong.tilesLeft());
  await p.keyboard.press("p"); await p.waitForTimeout(80);
  await p.keyboard.press("Control+z"); await p.waitForTimeout(80);
  const paused = await p.evaluate(() => Mahjong.tilesLeft());
  await p.keyboard.press("p"); await p.waitForTimeout(80);
  await p.keyboard.press("Control+z"); await p.waitForTimeout(80);
  const resumed = await p.evaluate(() => Mahjong.tilesLeft());
  check("mahjong: Ctrl+Z while paused takes nothing back; after resuming it undoes", t0 === 142 && paused === 142 && resumed === 144, { t0, paused, resumed });

  // ---- a reshuffle drops the selection along with the old faces
  await p.evaluate(() => Mahjong.click(Mahjong.freeIdx()[0]));
  const selBefore = await p.evaluate(() => document.querySelectorAll(".tile.sel").length);
  await p.keyboard.press("s"); await p.waitForTimeout(80);
  const selAfter = await p.evaluate(() => document.querySelectorAll(".tile.sel").length);
  check("mahjong: a reshuffle leaves no tile looking selected", selBefore === 1 && selAfter === 0, { selBefore, selAfter });

  // ---- a reshuffle that can't re-deal (only the four-high stack under the
  // apex left) charges nothing, says so and points at Undo
  const stack = await p.evaluate(() => Mahjong.pos().map((q, i) => (q[0] === 12 && q[1] === 6 ? i : -1)).filter((i) => i >= 0));
  await p.evaluate((s) => Mahjong.setLive(s), stack);
  const before = await p.evaluate(() => ({ t: Mahjong.timeNow(), board: Mahjong.boardHash() }));
  await p.keyboard.press("s"); await p.waitForTimeout(80);
  const after = await p.evaluate(() => ({ t: Mahjong.timeNow(), board: Mahjong.boardHash(), note: document.getElementById("hud-pairs").textContent, undo: document.getElementById("btn-undo").style.outline }));
  check("mahjong: a reshuffle that can't re-deal adds no time, says so and points at Undo",
    stack.length === 4 && after.board === before.board && after.t - before.t < 2000 && /undo/i.test(after.note) && /solid/.test(after.undo), { before, after });
  await done(p, "pause and shuffle");

  // ---- the no-pairs nudge points the way on: at Undo when no reshuffle can
  // fit what's left (the four-high stack), at Shuffle when one can (a row of
  // four whose free ends don't match)
  const nudge = async (where, k) => {
    const pg = await open(ctx);
    await pg.evaluate(() => Mahjong.start("classic"));
    const idx = await pg.evaluate((where) => Mahjong.pos().map((q, i) => (where === "stack" ? q[0] === 12 && q[1] === 6 : q[1] === 0 && q[2] === 0 && q[0] >= 2 && q[0] <= 8) ? i : -1).filter((i) => i >= 0), where);
    await pg.evaluate((a) => { Mahjong.setLive(a[0], a[1]); Mahjong.nudge(); }, [idx, k]);
    const r = await pg.evaluate(() => ({ undo: document.getElementById("btn-undo").style.outline, shuffle: document.getElementById("btn-shuffle").style.outline, note: document.getElementById("hud-pairs").textContent, pairs: Mahjong.freePairsCount() }));
    await done(pg, "nudge " + where);
    return Object.assign({ n: idx.length }, r);
  };
  const dead = await nudge("stack", ["d1", "d2", "d1", "d2"]);
  check("mahjong: with no pairs and no reshuffle that fits, the nudge says so and points at Undo, not Shuffle",
    dead.n === 4 && dead.pairs === 0 && /solid/.test(dead.undo) && !dead.shuffle && /undo/i.test(dead.note), dead);
  const row = await nudge("row", ["d1", "d2", "d1", "d2"]);
  check("mahjong: with no pairs but a reshuffle that fits, the nudge still points at Shuffle (guard)",
    row.n === 4 && row.pairs === 0 && /solid/.test(row.shuffle) && !row.undo, row);

  // ---- a dead board (no pairs, no reshuffle fits) offers a way out after
  // Undo: New deal (asking first), and on the Daily, giving up (asking first,
  // recording nothing: the Daily keeps only a clear)
  const stuck = async (mode) => {
    const pg = await open(ctx, false, [DAILY_TURTLE]);
    await pg.evaluate((m) => Mahjong.start(m), mode);
    const idx = await pg.evaluate(() => Mahjong.pos().map((q, i) => (q[0] === 12 && q[1] === 6 ? i : -1)).filter((i) => i >= 0));
    await pg.evaluate((a) => { Mahjong.setLive(a, ["d1", "d2", "d1", "d2"]); Mahjong.nudge(); }, idx);
    const bar = await pg.evaluate(() => {
      const shown = (id) => { const e = document.getElementById(id); return !!e && !!e.offsetParent; };
      return { note: document.getElementById("hud-pairs").textContent, deal: shown("btn-newdeal"), giveUp: shown("btn-giveup") };
    });
    return { pg, bar };
  };
  const ask = (pg) => pg.evaluate(() => (document.querySelector(".gs-dialog h2") || {}).textContent || null);
  // Classic: Undo first, then New deal; Esc on its ask keeps the board, Enter deals afresh
  let s = await stuck("classic");
  await s.pg.evaluate(() => document.getElementById("btn-newdeal") && document.getElementById("btn-newdeal").click());
  const dealAsk = await ask(s.pg);
  await s.pg.keyboard.press("Escape"); await s.pg.waitForTimeout(80);
  const keptN = await s.pg.evaluate(() => Mahjong.tilesLeft());
  await s.pg.evaluate(() => document.getElementById("btn-newdeal") && document.getElementById("btn-newdeal").click());
  await s.pg.keyboard.press("Enter"); await s.pg.waitForTimeout(150);
  const dealt = await s.pg.evaluate(() => ({ state: Mahjong.state(), left: Mahjong.tilesLeft(), bar: !!(document.getElementById("hud-stuck") || {}).offsetParent }));
  check("mahjong: a dead Classic board says undo a pair, or New deal; New deal asks \"Start a new game?\", Esc keeps the board, Enter deals a fresh turtle",
    /undo a pair/.test(s.bar.note) && s.bar.deal && !s.bar.giveUp && dealAsk === "Start a new game?" && keptN === 4 && dealt.state === "play" && dealt.left === 144 && !dealt.bar && s.pg.leaves === 0,
    { bar: s.bar, dealAsk, keptN, dealt });
  await done(s.pg, "dead classic");
  // Undo takes the way-out bar away again
  s = await stuck("classic");
  await s.pg.evaluate(() => Mahjong.undoNow());
  const afterUndo = await s.pg.evaluate(() => ({ bar: !!(document.getElementById("hud-stuck") || {}).offsetParent, note: document.getElementById("hud-pairs").textContent }));
  check("mahjong: after Undo on a dead board, the way-out actions go and the pairs count is back",
    s.bar.deal && !afterUndo.bar && /^\d+ pairs? open/.test(afterUndo.note), { before: s.bar, afterUndo });
  await done(s.pg, "dead undo");
  // Daily: New deal is today's deal again, so it asks "Start over?" (Esc keeps
  // the board); give up asks "Quit this game?", Enter goes to the menu and records nothing
  s = await stuck("daily");
  await s.pg.evaluate(() => document.getElementById("btn-newdeal").click());
  const again = await s.pg.evaluate(() => ({ title: (document.querySelector(".gs-dialog h2") || {}).textContent || null, text: (document.querySelector(".gs-dialog p") || {}).textContent || "", ok: [...document.querySelectorAll(".gs-dialog button")].map((b) => b.textContent).join("|") }));
  await s.pg.keyboard.press("Escape"); await s.pg.waitForTimeout(80);
  check("mahjong: on a dead Daily, New deal asks \"Start over?\", saying today's layout is dealt again from the start",
    again.title === "Start over?" && /^Today's turtle is dealt again, from the start/.test(again.text) && /Start over/.test(again.ok) && (await s.pg.evaluate(() => Mahjong.tilesLeft())) === 4, again);
  await s.pg.evaluate(() => document.getElementById("btn-giveup") && document.getElementById("btn-giveup").click());
  const quitAsk = await ask(s.pg);
  await s.pg.keyboard.press("Enter"); await s.pg.waitForTimeout(150);
  const gaveUp = await s.pg.evaluate(() => ({ state: Mahjong.state(), done: Mahjong.daily().done, stored: localStorage.getItem("mahjong_daily") }));
  check("mahjong: a dead Daily also offers Daily: give up, which asks \"Quit this game?\" and goes to the menu, recording nothing",
    s.bar.deal && s.bar.giveUp && quitAsk === "Quit this game?" && gaveUp.state === "menu" && !gaveUp.done && gaveUp.stored === null && s.pg.leaves === 0,
    { bar: s.bar, quitAsk, gaveUp });
  await done(s.pg, "dead daily");
  await ctx.close();

  // ---- the layouts: five boards of 144 tiles in one footprint, nothing
  // overlapping on a layer, every raised tile held up by the layer under it
  ctx = await lib.newContext(browser);
  p = await open(ctx);
  const lays = await p.evaluate(() => (Mahjong.layouts ? Mahjong.layouts() : []).map((l) => {
    const P = l.pos, bad = [];
    const over = (a, b) => Math.abs(a[0] - b[0]) < 2 && Math.abs(a[1] - b[1]) < 2;
    P.forEach((t, i) => {
      if (t[0] < 0 || t[0] > 28 || t[1] < 0 || t[1] > 14 || t[2] < 0 || t[2] > 4) bad.push("outside " + t);
      P.forEach((q, j) => { if (j > i && q[2] === t[2] && over(t, q)) bad.push("overlap " + t + " and " + q); });
      // (each quarter of a raised tile rests on a tile one layer down)
      if (t[2] > 0) for (let dx = 0; dx < 2; dx++) for (let dy = 0; dy < 2; dy++) {
        const cx = t[0] + dx, cy = t[1] + dy;
        if (!P.some((q) => q[2] === t[2] - 1 && cx >= q[0] && cx < q[0] + 2 && cy >= q[1] && cy < q[1] + 2)) bad.push("unheld " + t);
      }
    });
    return { id: l.id, name: l.name, best: l.best, n: P.length, bad: bad.slice(0, 4) };
  }));
  const NAMES = ["Turtle", "Fortress", "Pyramid", "Cross", "Twin Peaks", "Butterfly", "Crown", "Spider"], N = NAMES.length;
  check("mahjong: eight layouts (the turtle first, its fastest clear under the old name), each 144 tiles inside the turtle's footprint, none overlapping, every raised tile resting wholly on the layer under it",
    lays.map((l) => l.name).join() === NAMES.join() && lays[0].id === "turtle" && lays[0].best === "mahjong_best_classic" && new Set(lays.map((l) => l.id)).size === N && new Set(lays.map((l) => l.best)).size === N &&
    lays.every((l) => l.n === 144 && l.bad.length === 0), lays);

  // ---- the menu lists all eight layouts in a grid, each its own little
  // picture: a click picks one (remembered); the arrow keys walk the grid
  // (shown beside the note), the pick going along; Enter deals the one
  // picked; the name, its place, the deal button and the fastest clear follow
  const menuNow = () => p.evaluate(() => {
    const t = (id) => (document.getElementById(id) || {}).textContent || "";
    const tiles = [...document.querySelectorAll("#pick-layout .lt")];
    const inkOf = (cv) => { let ink = 0, sum = 0; if (cv) { const d = cv.getContext("2d").getImageData(0, 0, cv.width, cv.height).data; for (let i = 3; i < d.length; i += 4) if (d[i] > 200) { ink++; sum = (sum + i * 7) % 1000003; } } return { ink, sum }; };
    return { name: t("lay-name"), note: t("lay-note"), play: t("play-what"), bests: t("bests"), stored: localStorage.getItem("mahjong_layout"),
      tiles: tiles.length, shown: tiles.filter((b) => b.getClientRects().length > 0).length, on: tiles.findIndex((b) => b.classList.contains("on")),
      pics: tiles.map((b) => inkOf(b.querySelector("canvas"))), keys: [...document.querySelectorAll("#lay-keys kbd")].map((k) => k.textContent).join(" "),
      off: tiles.map((b) => b.getAttribute("aria-disabled") === "true") };
  });
  const pick = async (name) => { await p.evaluate((i) => document.querySelectorAll("#pick-layout .lt")[i].click(), NAMES.indexOf(name)); await p.waitForTimeout(40); };
  const seen = [await menuNow()];
  for (let i = 0; i < N; i++) { await p.keyboard.press("ArrowRight"); await p.waitForTimeout(60); seen.push(await menuNow()); }
  await p.keyboard.press("ArrowRight"); await p.waitForTimeout(60);
  const end = await menuNow();
  await p.keyboard.press("ArrowLeft"); await p.waitForTimeout(60);
  const back = await menuNow();
  await p.evaluate(() => document.querySelectorAll("#pick-layout .lt")[0].click()); await p.waitForTimeout(60);
  const clicked = await menuNow();
  check("mahjong: the menu lists all eight layouts in a grid; the arrow keys (shown beside the note) walk it, the pick going along, and a click picks one; the pick is remembered",
    seen[0].tiles === N && seen[0].shown === N && seen.map((s) => s.name).join() === ["Turtle"].concat(NAMES).join() && seen.every((s) => s.on === NAMES.indexOf(s.name)) &&
    seen[0].keys === "← ↑ ↓ →" && seen[2].stored === "fortress" && end.name === "Spider" && back.name === "Crown" && clicked.name === "Turtle" && clicked.stored === "turtle" && clicked.on === 0,
    { names: seen.map((s) => s.name), on: seen.map((s) => s.on), keys: seen[0].keys, end: end.name, back: back.name, clicked: [clicked.name, clicked.stored, clicked.on] });
  check("mahjong: each layout in the grid shows its own picture; the one picked has its name on the deal button and its place among the eight",
    new Set(seen[0].pics.map((s) => s.sum)).size === N && seen[0].pics.every((s) => s.ink > 100) &&
    seen.slice(1).every((s, i) => s.play === "Deal the " + s.name.toLowerCase() && s.note === "layout " + (i + 1) + " of " + N),
    { pics: seen[0].pics, plays: seen.map((s) => [s.name, s.play, s.note]) });
  // ...Enter with the ring up deals the layout picked; on the Daily the grid
  // is the day's own (the others faded), the arrows pick nothing and a press
  // on another layout says why
  // (the ring on Butterfly, then a click on Fortress: the pick is Fortress)
  await p.keyboard.press("ArrowLeft"); await p.waitForTimeout(40);
  const ringed = await menuNow();
  await p.evaluate(() => document.querySelectorAll("#pick-layout .lt")[1].click()); await p.waitForTimeout(40);
  await p.keyboard.press("Enter"); await p.waitForTimeout(300);
  const enterDealt = await p.evaluate(() => ({ state: Mahjong.state(), layout: Mahjong.layout() }));
  await p.evaluate(() => Mahjong.toMenu()); await p.keyboard.press("2"); await p.waitForTimeout(60);
  const daily = await menuNow();
  const other = (daily.on + 1) % N;
  await p.keyboard.press("ArrowRight"); await p.waitForTimeout(60);
  await p.evaluate((i) => document.querySelectorAll("#pick-layout .lt")[i].click(), other); await p.waitForTimeout(60);
  const dailyAfter = await menuNow();
  const faded = await p.evaluate(() => [...document.querySelectorAll("#pick-layout .lt")].filter((b) => b.getAttribute("aria-disabled") === "true").length);
  await p.keyboard.press("1"); await p.waitForTimeout(60);
  check("mahjong: Enter with the ring up deals the layout picked; on the Daily the grid shows the day's own (the rest faded), and neither the arrows nor a press pick another, a press saying why",
    ringed.name === "Butterfly" && enterDealt.state === "play" && enterDealt.layout === "fortress" && /today's Daily layout/.test(daily.note) && daily.on >= 0 && faded === N - 1 &&
    dailyAfter.on === daily.on && /the Daily deals the day's own/.test(dailyAfter.note), { enterDealt, daily: [daily.name, daily.on, daily.note], dailyAfter: [dailyAfter.on, dailyAfter.note], faded });

  // ---- each layout deals its own 144 tiles (the full set, all on the screen),
  // can be cleared, and keeps its own fastest clear
  for (const l of lays) {
    await p.evaluate(() => Mahjong.toMenu());
    await pick(l.name);
    await p.keyboard.press("Enter"); await p.waitForTimeout(450);
    const dealt = await p.evaluate((id) => {
      const want = Mahjong.layouts().find((x) => x.id === id).pos, c = Mahjong.kindCounts(), kinds = Object.keys(c);
      const honours = (k) => k[0] === "f" || k[0] === "s";
      const tiles = [...document.querySelectorAll("#board .tile")].map((e) => e.getBoundingClientRect());
      return { layout: Mahjong.layout(), left: Mahjong.tilesLeft(), same: JSON.stringify(want) === JSON.stringify(Mahjong.pos()), pairs: Mahjong.freePairsCount(),
        set: kinds.length === 42 && kinds.every((k) => c[k] === (honours(k) ? 1 : 4)), onBoard: tiles.length,
        inside: tiles.every((r) => r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight) };
    }, l.id);
    // (cleared by taking any free pair, shuffling when stuck: a deal that way can
    // end on a board no shuffle fits, so a few deals are tried)
    let left = -1;
    for (let n = 0; n < 4 && left !== 0; n++) {
      if (n) { await p.evaluate(() => Mahjong.start("classic")); await p.waitForTimeout(450); }
      left = await clearDesk(p);
    }
    await p.waitForTimeout(80);
    const end = await p.evaluate((key) => ({ state: Mahjong.state(), best: Number(localStorage.getItem(key)), keys: Object.keys(localStorage).filter((k) => /^mahjong_best_/.test(k)).sort().join() }), l.best);
    const want = lays.slice(0, lays.indexOf(l) + 1).map((x) => x.best).sort().join();
    check("mahjong, " + l.name + ": Enter deals it, 144 tiles in its own places, the full set of faces, all on the screen, with pairs to take",
      dealt.layout === l.id && dealt.left === 144 && dealt.same && dealt.set && dealt.onBoard === 144 && dealt.inside && dealt.pairs > 0, dealt);
    check("mahjong, " + l.name + ": the desk can be cleared, and its fastest clear is kept under its own name", left === 0 && end.state === "over" && end.best > 0 && end.keys === want, { left, end, want });
  }
  await p.evaluate(() => Mahjong.toMenu());
  const afterAll = [await menuNow()];
  await pick("Turtle");
  afterAll.push(await menuNow());
  check("mahjong: the menu shows the picked layout's own fastest clear", new RegExp("^fastest " + NAMES[N - 1].toLowerCase() + " clear: \\d+:\\d\\d$").test(afterAll[0].bests) && /^fastest turtle clear: \d+:\d\d$/.test(afterAll[1].bests), afterAll.map((s) => s.bests));

  // ---- the Daily's layout is the day's own: any layout at random, the same
  // for everyone, every one of them once in each round of days (so each as
  // often as any other: a layout added joins the rounds), never the same two
  // days running. Days 1 to 20 had the first five, all there were then, and
  // keep them; from day 21 the rounds are of all eight.
  const days = await p.evaluate(() => { const a = [], b = []; for (let n = -9; n <= 600; n++) { a.push(Mahjong.dailyOf(n)); b.push(Mahjong.dailyOf(n)); } return { a, same: a.join() === b.join() }; });
  const day = (n) => days.a[n + 9];
  const early = [], rounds = [], runs = [];
  for (let n = 1; n + 5 <= 21; n += 5) early.push(new Set(days.a.slice(n + 9, n + 14)).size);
  for (let n = 21; n + N <= 601; n += N) rounds.push(new Set(days.a.slice(n + 9, n + 9 + N)).size);
  for (let i = 1; i < days.a.length; i++) if (days.a[i] === days.a[i - 1]) runs.push(i - 9);
  const firsts = new Set(rounds.map((r, k) => day(21 + k * N)));
  const count = {};
  days.a.slice(21 + 9).forEach((id) => { count[id] = (count[id] || 0) + 1; });
  check("mahjong: the Daily's layout is the day's own: the same each time it is asked, from day 21 every layout once in each round of eight days (days 1 to 20 kept their rounds of the first five), never the same two days running, and the rounds in orders of their own",
    days.same && early.every((r) => r === 5) && rounds.length >= 70 && rounds.every((r) => r === N) && runs.length === 0 && firsts.size >= 6 && Object.keys(count).length === N &&
      Math.max(...Object.values(count)) - Math.min(...Object.values(count)) <= 1 && day(20) === "turtle",
    { same: days.same, early, notAll: rounds.filter((r) => r !== N).length, runs: runs.slice(0, 5), firsts: [...firsts], count, from21: days.a.slice(30, 30 + N) });
  // ...on the menu: today's is shown, the grid's others off, whatever is
  // picked for Classic, which is still picked afterwards; Enter deals it
  await pick("Fortress");
  await p.keyboard.press("2"); await p.waitForTimeout(60);
  const todays = await p.evaluate(() => Mahjong.dailyOf());
  const todaysName = lays.find((l) => l.id === todays).name;
  const onDaily = await menuNow();
  const dailySmall = await p.evaluate(() => document.getElementById("daily-small").textContent);
  await p.keyboard.press("ArrowRight"); await p.waitForTimeout(60);
  const onDaily2 = await menuNow();
  await p.keyboard.press("Enter"); await p.waitForTimeout(200);
  const dailyDeal = await p.evaluate(() => ({ layout: Mahjong.layout ? Mahjong.layout() : null, left: Mahjong.tilesLeft() }));
  await p.evaluate(() => Mahjong.toMenu());
  await p.keyboard.press("1"); await p.waitForTimeout(60);
  const onClassic = await menuNow();
  check("mahjong: the Daily shows today's layout by name on the menu, the grid's others off (the arrow key changes nothing), and deals it; back on Classic the Fortress is still picked",
    onDaily.name === todaysName && onDaily.note === "today's Daily layout" && onDaily.off.length === N && onDaily.off.filter(Boolean).length === N - 1 && !onDaily.off[onDaily.on] && onDaily.play === "Deal the " + todaysName.toLowerCase() &&
    dailySmall.startsWith("today's " + todaysName.toLowerCase() + ", shareable") && onDaily2.name === todaysName && onDaily2.stored === "fortress" &&
    dailyDeal.layout === todays && dailyDeal.left === 144 && onClassic.name === "Fortress" && !onClassic.off.some(Boolean),
    { todays, dailySmall, onDaily: [onDaily.name, onDaily.note, onDaily.off, onDaily.play], onDaily2: [onDaily2.name, onDaily2.stored], dailyDeal, onClassic: [onClassic.name, onClassic.off] });
  // ...and the cleared Daily's card and shared result name it
  // (cleared by taking any free pair, shuffling when stuck, a few tries as above)
  let shared = null;
  for (let n = 0; n < 4 && !(shared && shared.left === 0); n++) {
    await p.evaluate(() => Mahjong.start("daily"));
    shared = { left: await clearDesk(p) };
  }
  await p.waitForTimeout(80);
  Object.assign(shared, await p.evaluate(async () => {
    let text = null;
    try { Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: (t) => { text = t; return Promise.resolve(); } } }); } catch (e) {}
    const card = document.getElementById("over-stats").textContent;
    document.getElementById("share").click();
    await new Promise((r) => setTimeout(r, 50));
    return { card, text };
  }));
  check("mahjong: a cleared Daily's card and its shared result name the day's layout",
    shared.left === 0 && new RegExp("^Daily No\\. \\d+, the " + todaysName.toLowerCase()).test(shared.card) && new RegExp("^Mahjong · Daily No\\. \\d+, the " + todaysName.toLowerCase() + " \\(").test(shared.text || ""),
    Object.assign({ todays }, shared));
  await done(p, "layouts");

  // ---- the games page's reset clears every layout's fastest clear, and leaves the picked layout alone
  {
    const hub = await lib.open(ctx, base, "games/", { waitCorner: false, before: (pg) => pg.addInitScript(() => {
      try { ["mahjong_best_classic", "mahjong_best_fortress", "mahjong_best_peaks"].forEach((k) => localStorage.setItem(k, "90000")); localStorage.setItem("mahjong_layout", "fortress"); } catch (e) {}
    }) });
    // (the mark that old bests were dropped is no best: left out)
    const keys = () => hub.evaluate(() => Object.keys(localStorage).filter((k) => /^mahjong_/.test(k) && k !== "mahjong_clock_v2").sort().join());
    const had = await keys();
    await hub.click("#reset-scores"); await hub.waitForTimeout(150);
    await hub.keyboard.press("Escape"); await hub.waitForTimeout(250);   // (Esc in the box resets)
    const kept = await keys();
    check("mahjong: the games page's reset clears every layout's fastest clear and keeps the picked layout", had === "mahjong_best_classic,mahjong_best_fortress,mahjong_best_peaks,mahjong_layout" && kept === "mahjong_layout", { had, kept });
    await hub.close();
  }
  await ctx.close();

  // ---- bests set while a pair took a second off the clock go, once: the first
  // five layouts' (a save doesn't say when it was set); the last three's stay
  ctx = await lib.newContext(browser);
  {
    const OLD = ["classic", "fortress", "pyramid", "cross", "peaks"], NEW = ["butterfly", "crown", "spider"];
    const q = await open(ctx, false, [], false);
    // (as a browser that kept bests from that time: set before the game's code runs, no mark yet)
    const seeded = await q.evaluate(({ OLD, NEW }) => { localStorage.removeItem("mahjong_clock_v2"); OLD.concat(NEW).forEach((k) => localStorage.setItem("mahjong_best_" + k, "90000")); return true; }, { OLD, NEW });
    await q.reload(); await q.waitForFunction(() => window.Mahjong, null, { timeout: 15000 });
    const after = await q.evaluate(() => Object.keys(localStorage).filter((k) => /^mahjong_best_/.test(k)).sort().join() + " " + localStorage.getItem("mahjong_clock_v2"));
    // ...and once only: a best set now stays through the next visit
    await q.evaluate(() => localStorage.setItem("mahjong_best_classic", "80000"));
    await q.reload(); await q.waitForFunction(() => window.Mahjong, null, { timeout: 15000 });
    const again = await q.evaluate(() => localStorage.getItem("mahjong_best_classic"));
    check("mahjong: the bests of the first five layouts, set while a pair took a second off, are dropped once (the last three's stay); a best set after that stays",
      seeded && after === "mahjong_best_butterfly,mahjong_best_crown,mahjong_best_spider 1" && again === "80000", { after, again });
    await done(q, "old bests");
  }
  await ctx.close();

  // ---- Visual FX is the one switch for the motion: the menu has no
  // Animations option (no button, no word of it, no key on it), and the
  // choice an old visit made with it (off, kept on this page) holds nothing back
  ctx = await lib.newContext(browser);
  p = await open(ctx, true);
  const menuOpt = async () => {
    const seen = await p.evaluate(() => ({ button: !!document.getElementById("opt-anim"), word: /animation/i.test(document.getElementById("menu").textContent),
      caps: [...document.querySelectorAll("#menu [data-gs-key]")].map((e) => e.getAttribute("data-gs-key").toLowerCase()), menu: document.getElementById("menu").innerHTML.length }));
    await p.keyboard.press("a"); await p.waitForTimeout(60);
    return Object.assign(seen, await p.evaluate(() => ({ state: Mahjong.state(), after: document.getElementById("menu").innerHTML.length })));
  };
  const opt = await menuOpt();
  check("mahjong: the menu has no Animations option (Visual FX is the switch for the motion): no such button or word on it, no A key, and A on the menu changes nothing",
    !opt.button && !opt.word && !opt.caps.includes("a") && opt.state === "menu" && opt.after === opt.menu, opt);

  // ---- a deal drops in (Visual FX on): every tile starts above the screen and
  // falls to its place, the bottom layer first; no clock runs meanwhile
  const drop = await p.evaluate(() => new Promise((res) => {
    const t0 = performance.now(), going = () => !!(Mahjong.dealing && Mahjong.dealing());
    const tiles = () => [...document.querySelectorAll("#board .tile")], z = (e) => Math.floor(+e.style.zIndex / 1000);
    document.getElementById("play").click();
    const first = { dealing: going(), n: tiles().length, above: tiles().filter((e) => e.getBoundingClientRect().bottom <= 0).length, flying: tiles().filter((e) => e.getAnimations().length === 1).length };
    let mid = null;
    (function tick() {
      const ts = tiles();
      if (!mid && going() && performance.now() - t0 > 250) {
        const seen = ts.filter((e) => e.getBoundingClientRect().bottom > 0), above = ts.filter((e) => e.getBoundingClientRect().bottom <= 0);
        if (seen.length && above.length) mid = { seen: seen.length, above: above.length, order: Math.max(...seen.map(z)) <= Math.min(...above.map(z)), time: Mahjong.timeNow() };
      }
      if (going()) return setTimeout(tick, 10);
      res({ first, mid, took: Math.round(performance.now() - t0), last: { n: ts.length, moving: ts.filter((e) => e.getAnimations().length).length, shifted: ts.filter((e) => getComputedStyle(e).transform !== "none").length,
        time: Mahjong.timeNow(), inside: ts.every((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }) } });
    })();
  }));
  check("mahjong, Visual FX on: a deal starts with all 144 tiles above the screen, each on its way down",
    drop.first.dealing && drop.first.n === 144 && drop.first.above === 144 && drop.first.flying === 144, drop.first);
  check("mahjong, Visual FX on: the tiles drop in a layer at a time from the bottom one up, over most of a second, and land in their places; no clock runs until they have",
    !!drop.mid && drop.mid.order && drop.mid.time === 0 && drop.took >= 600 && drop.last.n === 144 && drop.last.moving === 0 && drop.last.shifted === 0 && drop.last.inside && drop.last.time <= 250, drop);

  // ---- a matched pair comes together and is gone (out of the game at once,
  // deaf to the pointer, only still drawn), and takes nothing off the clock
  const match = await p.evaluate(() => new Promise((res) => {
    const leaving = () => (Mahjong.leaving ? Mahjong.leaving() : -1);
    Mahjong.hintNow();                                  // (+30 s on the clock, so a second taken off would show)
    const free = Mahjong.freeIdx(), fam = (k) => (k[0] === "f" || k[0] === "s" ? k[0] : k);
    let a = -1, b = -1;
    for (let i = 0; i < free.length && a < 0; i++) for (let j = i + 1; j < free.length; j++) if (fam(Mahjong.kindOf(free[i])) === fam(Mahjong.kindOf(free[j]))) { a = free[i]; b = free[j]; break; }
    const ra = Mahjong.tileRect(a), rb = Mahjong.tileRect(b), t0 = Mahjong.timeNow();
    Mahjong.click(a); Mahjong.click(b);
    const gone = [...document.querySelectorAll("#board .tile.gone")];
    // where each of the two ends up: its place, moved by its last keyframe
    const meet = gone.map((e) => {
      const an = e.getAnimations()[0], k = an ? an.effect.getKeyframes().pop() : {}, m = /translate\(([-\d.e]+)px,\s*([-\d.e]+)px\)/.exec(k.transform || "") || [0, 0, 0], r = e.getBoundingClientRect();
      return { x: r.left + +m[1], y: r.top + +m[2], opacity: +k.opacity, deaf: getComputedStyle(e).pointerEvents === "none" };
    });
    const now = { left: Mahjong.tilesLeft(), gone: gone.length, leaving: leaving(), still: [Mahjong.tileRect(a), Mahjong.tileRect(b)].filter(Boolean).length,
      took: t0 - Mahjong.timeNow(), chip: !!document.getElementById("hud-off"), sel: document.querySelectorAll(".tile.sel").length };
    setTimeout(() => res({ far: Math.round(Math.hypot(ra.left - rb.left, ra.top - rb.top)), meet, now,
      after: { tiles: document.querySelectorAll("#board .tile").length, gone: document.querySelectorAll(".tile.gone").length, leaving: leaving() } }), 750);
  }));
  check("mahjong, Visual FX on: a matched pair is out of the game at once (142 left, neither one selectable or pressable) and still drawn, on its way out",
    match.now.left === 142 && match.now.gone === 2 && match.now.leaving === 2 && match.now.still === 0 && match.now.sel === 0 && match.meet.every((m) => m.deaf), match.now);
  check("mahjong, Visual FX on: the two tiles of a pair come together, fade there, and are gone from the desk within a second",
    match.meet.length === 2 && Math.abs(match.meet[0].x - match.meet[1].x) < 1.5 && Math.abs(match.meet[0].y - match.meet[1].y) < 1.5 && match.meet.every((m) => m.opacity === 0) && match.far > 10 &&
    match.after.tiles === 142 && match.after.gone === 0 && match.after.leaving === 0, { far: match.far, meet: match.meet, after: match.after });
  check("mahjong, Visual FX on: a pair takes no time off the clock, and there is no time-off chip over it", match.now.took === 0 && !match.now.chip, match.now);

  // ---- a shuffle's tiles travel: each starts where a tile of its face lay
  // before, one for one, and ends in its place; a press meanwhile lands them
  // and is the press it was
  const shuf = await p.evaluate(() => new Promise((res) => {
    const moving = () => (Mahjong.moving ? Mahjong.moving() : 0);
    Mahjong.start("classic");
    const ids = [...Array(144).keys()], before = {};
    ids.forEach((i) => { const r = Mahjong.tileRect(i); before[i] = { x: r.left, y: r.top, kind: Mahjong.kindOf(i) }; });
    const t0 = Mahjong.timeNow();
    Mahjong.shuffleNow();
    const src = ids.map((j) => { const r = Mahjong.tileRect(j); return ids.find((i) => Math.abs(before[i].x - r.left) < 1 && Math.abs(before[i].y - r.top) < 1); });
    const now = { sameFace: src.every((i, n) => i != null && before[i].kind === Mahjong.kindOf(ids[n])), oneForOne: new Set(src).size === 144, moved: src.filter((i, n) => i !== ids[n]).length,
      moving: moving(), raised: document.querySelectorAll(".tile.moving").length, cost: Mahjong.timeNow() - t0 };
    (function tick() {
      if (moving()) return setTimeout(tick, 20);
      res({ now, after: { raised: document.querySelectorAll(".tile.moving").length, shifted: [...document.querySelectorAll("#board .tile")].filter((e) => getComputedStyle(e).transform !== "none").length,
        home: ids.every((i) => { const r = Mahjong.tileRect(i); return Math.abs(r.left - before[i].x) < 1 && Math.abs(r.top - before[i].y) < 1; }) } });
    })();
  }));
  check("mahjong, Visual FX on: on a shuffle each tile starts where a tile of its face lay before, one for one, nearly all of them moving, and each ends in its own place; the shuffle still costs its minute",
    shuf.now.sameFace && shuf.now.oneForOne && shuf.now.moved >= 100 && shuf.now.moving === shuf.now.moved && shuf.now.raised === shuf.now.moved && shuf.now.cost === 60000 &&
    shuf.after.raised === 0 && shuf.after.shifted === 0 && shuf.after.home, shuf);
  const pressed = await p.evaluate(() => { const moving = () => (Mahjong.moving ? Mahjong.moving() : 0); Mahjong.shuffleNow(); const was = moving(); Mahjong.click(Mahjong.freeIdx()[0]); return { was, moving: moving(), sel: document.querySelectorAll(".tile.sel").length }; });
  check("mahjong, Visual FX on: a press while a shuffle is travelling lands it and picks the tile pressed", pressed.was > 0 && pressed.moving === 0 && pressed.sel === 1, pressed);
  // ---- a desk cleared at 0:00 is a record like any other (a zero is not taken for no best)
  const nil = await p.evaluate(() => {
    Mahjong.start("classic");
    Mahjong.setLive(Mahjong.freeIdx().slice(0, 2), ["d1", "d1"]);
    Mahjong.removeOnePair();
    const card = { state: Mahjong.state(), time: document.getElementById("over-msg").textContent, note: document.getElementById("over-stats").textContent };
    Mahjong.toMenu();
    return { card, stored: localStorage.getItem("mahjong_best_classic"), menu: document.getElementById("bests").textContent };
  });
  check("mahjong, Visual FX on: a desk cleared at 0:00 is kept as the fastest clear, and the menu shows it as one",
    nil.card.state === "over" && nil.card.time === "0:00" && /new fastest clear/.test(nil.card.note) && nil.stored === "0" && nil.menu === "fastest turtle clear: 0:00", nil);
  // ---- the end card waits for the last pair to be gone: once their flight is
  // over with Visual FX on, their fade with it off (it used to come up with
  // the last pair still on its way out), and Space in the meantime doesn't
  // deal again
  const lastPair = (pg) => pg.evaluate(() => new Promise((res) => {
    Mahjong.start("classic");
    Mahjong.setLive(Mahjong.freeIdx().slice(0, 2), ["d1", "d1"]);
    Mahjong.removeOnePair();
    const t0 = performance.now(), card = document.getElementById("over");
    const at0 = { state: Mahjong.state(), up: !card.hidden, leaving: Mahjong.leaving() };
    document.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true }));
    (function look() {
      if (card.hidden && performance.now() - t0 < 3000) return requestAnimationFrame(look);
      res({ at0, wait: Math.round(performance.now() - t0), leavingThen: Mahjong.leaving(), state: Mahjong.state(), up: !card.hidden });
    })();
  }));
  const endOn = await lastPair(p);
  check("mahjong, Visual FX on: the end card comes up once the last pair has gone, not while it is still leaving (and Space before it deals nothing)",
    endOn.at0.state === "over" && !endOn.at0.up && endOn.at0.leaving === 2 && endOn.up && endOn.leavingThen === 0 && endOn.wait >= 430 && endOn.wait < 1500 && endOn.state === "over", endOn);
  await done(p, "motion");
  {
    const q = await open(ctx, true, null, true);
    const endOff = await lastPair(q);
    check("mahjong, Visual FX off: the end card comes up once the last pair has faded, not while it is still fading (and Space before it deals nothing)",
      endOff.at0.state === "over" && !endOff.at0.up && endOff.at0.leaving === 2 && endOff.up && endOff.leavingThen === 0 && endOff.wait >= 260 && endOff.wait < 1500 && endOff.state === "over", endOff);
    await done(q, "end card wait");
  }

  // ---- a matched pair still drawn on its way out is deaf to the mouse, which
  // plays straight on: a press on the pair where nothing lies under it picks
  // nothing, a press on a tile under it picks that tile, and that tile's match
  // takes a second pair while the first is still leaving. The desk is set: the
  // turtle's top tile and a tile on the floor make the pair, and the four the
  // top tile lay on (two pairs) are free once it goes. (The send-off is slowed
  // to 8 s, so every press comes while it is on its way.)
  for (const fxOff of [false, true]) {
    const what = "mahjong, Visual FX " + (fxOff ? "off" : "on");
    const q = await open(ctx, true, [["{ duration: flying ? OFF_MS : FADE_MS,", "{ duration: 8000,"]], fxOff);
    const set = await q.evaluate(() => {
      Mahjong.start("classic");
      const pos = Mahjong.pos(), top = Math.max(...pos.map((t) => t[2])), ids = pos.map((t, i) => i);
      const cap = ids.find((i) => pos[i][2] === top);
      const under = ids.filter((i) => pos[i][2] === top - 1 && Math.abs(pos[i][0] - pos[cap][0]) < 2 && Math.abs(pos[i][1] - pos[cap][1]) < 2);
      const floor = ids.filter((i) => pos[i][2] === 0).sort((i, j) => Math.abs(pos[j][0] - pos[cap][0]) - Math.abs(pos[i][0] - pos[cap][0]))[0];
      Mahjong.setLive([cap, floor].concat(under), ["d1", "d1", "b1", "b1", "c1", "c1"]);
      // a point in rect r, the middle first, where ok(the element the mouse would hit there) holds
      window.__at = (r, ok) => {
        const pts = [], mx = r.left + r.width / 2, my = r.top + r.height / 2;
        for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) pts.push([r.left + r.width * i / 12, r.top + r.height * j / 12]);
        pts.sort((a, b) => Math.hypot(a[0] - mx, a[1] - my) - Math.hypot(b[0] - mx, b[1] - my));
        for (const [x, y] of pts) if (ok(document.elementFromPoint(x, y))) return { x, y };
        return null;
      };
      window.__tile = (i) => { const r = Mahjong.tileRect(i); return (e) => !!e && e.classList.contains("tile") && Math.abs(e.getBoundingClientRect().left - r.left) < 0.5 && Math.abs(e.getBoundingClientRect().top - r.top) < 0.5; };
      const a = __at(Mahjong.tileRect(cap), __tile(cap)), b = __at(Mahjong.tileRect(floor), __tile(floor));
      return { cap, floor, under, a, b, free: Mahjong.freeIdx().sort((i, j) => i - j), top };
    });
    const now = () => q.evaluate(() => ({ left: Mahjong.tilesLeft(), leaving: Mahjong.leaving(), sel: document.querySelectorAll("#board .tile.sel").length }));
    let s1 = null, s2 = null, s3 = null, s4 = null, empty = null, pick = null, other = null;
    if (set.a && set.b && set.under.length === 4) {
      await q.mouse.click(set.a.x, set.a.y); await q.mouse.click(set.b.x, set.b.y);
      s1 = await q.evaluate((u) => ({ left: Mahjong.tilesLeft(), leaving: Mahjong.leaving(), freeUnder: u.every((i) => Mahjong.isFree(i)) }), set.under);
      // the two leaving, as drawn: the top tile is the one from the highest
      // layer (its own z-index, under the leaving tiles' shared one)
      await q.evaluate(() => { window.__gone = () => [...document.querySelectorAll("#board .tile.gone")].sort((e, f) => +f.style.zIndex - +e.style.zIndex).map((e) => e.getBoundingClientRect()); });
      // the middle of the floor tile as it is drawn leaving, with nothing under it
      empty = await q.evaluate(() => { const g = __gone()[1]; return g && { x: Math.round(g.left + g.width / 2), y: Math.round(g.top + g.height / 2) }; });
      if (empty) { await q.mouse.click(empty.x, empty.y); s2 = await now(); }
      // a tile the top tile lay on, pressed well inside where the top tile is
      // drawn over it (not in its rounded corners, which the mouse misses anyway)
      pick = await q.evaluate((u) => {
        const g = __gone()[0];
        if (!g) return null;
        const inner = { left: g.left + g.width * 0.2, top: g.top + g.height * 0.2, width: g.width * 0.6, height: g.height * 0.6 };
        for (const i of u) { const s = __at(inner, __tile(i)); if (s) return Object.assign(s, { i, kind: Mahjong.kindOf(i) }); }
        return null;
      }, set.under);
      if (pick) {
        await q.mouse.click(pick.x, pick.y);
        s3 = await q.evaluate((s) => ({ left: Mahjong.tilesLeft(), leaving: Mahjong.leaving(), sel: document.querySelectorAll("#board .tile.sel").length, picked: document.elementFromPoint(s.x, s.y).classList.contains("sel") }), pick);
        other = await q.evaluate((s) => { const i = s.u.find((j) => j !== s.i && Mahjong.kindOf(j) === s.kind); const at = __at(Mahjong.tileRect(i), __tile(i)); return at && Object.assign(at, { i }); }, { u: set.under, i: pick.i, kind: pick.kind });
        if (other) { await q.mouse.click(other.x, other.y); s4 = await now(); }
      }
    }
    check(what + ": with a pair just matched by the mouse and still drawn on its way out, a press on it where nothing lies under it picks nothing",
      !!s1 && s1.left === 4 && s1.leaving === 2 && s1.freeUnder && !!s2 && s2.sel === 0 && s2.left === 4 && s2.leaving === 2, { set, s1, empty, s2 });
    check(what + ": a press on a tile the leaving pair is drawn over picks that tile at once, and its match takes a second pair while the first is still leaving",
      !!s3 && s3.sel === 1 && s3.picked && s3.leaving === 2 && !!s4 && s4.left === 2 && s4.sel === 0 && s4.leaving === 4, { pick, s3, other, s4 });
    await done(q, "play on " + (fxOff ? "calm" : "moving"));
  }

  // ---- a slowed deal (a tile every 0.12 s), so a press, a pause and the FX
  // switch are sure to come while it is dropping in
  {
    const q = await open(ctx, true, [["var DROP_MS = 330, DROP_STEP = 6;", "var DROP_MS = 330, DROP_STEP = 120;"]]);
    const state = () => q.evaluate(() => ({ going: Mahjong.dealing(), moving: Mahjong.moving(), sel: document.querySelectorAll(".tile.sel").length, left: Mahjong.tilesLeft(),
      shifted: [...document.querySelectorAll("#board .tile")].filter((e) => getComputedStyle(e).transform !== "none").length }));
    await q.keyboard.press("Enter"); await q.waitForTimeout(600);
    // (a free tile's own place, pressed with the mouse)
    const spot = await q.evaluate(() => { const b = document.getElementById("board").getBoundingClientRect(), e = [...document.querySelectorAll("#board .tile.free")].pop(); return { x: b.left + e.offsetLeft + e.offsetWidth / 2, y: b.top + e.offsetTop + e.offsetHeight / 2, going: Mahjong.dealing() }; });
    await q.mouse.click(spot.x, spot.y); await q.waitForTimeout(80);
    const landed = await state();
    await q.mouse.click(spot.x, spot.y); await q.waitForTimeout(80);
    const picked = await state();
    check("mahjong: a press while the deal is dropping in lands every tile at once and does no more; the next press picks the tile",
      spot.going && !landed.going && landed.moving === 0 && landed.sel === 0 && landed.shifted === 0 && landed.left === 144 && picked.sel === 1, { spot, landed, picked });
    await q.evaluate(() => Mahjong.toMenu()); await q.keyboard.press("Enter"); await q.waitForTimeout(400);
    const g1 = await state();
    await q.keyboard.press("p"); await q.waitForTimeout(120);
    const paused = await state();
    await q.keyboard.press("p"); await q.waitForTimeout(120);
    await q.evaluate(() => Mahjong.toMenu()); await q.keyboard.press("Enter"); await q.waitForTimeout(400);
    const g2 = await state();
    await q.evaluate(() => document.querySelector(".rm-toggle").click()); await q.waitForTimeout(120);
    const flipped = await state();
    check("mahjong: a pause, or Visual FX switched off, while the deal is dropping in lands every tile",
      g1.going && !paused.going && paused.moving === 0 && paused.shifted === 0 && g2.going && !flipped.going && flipped.moving === 0 && flipped.shifted === 0, { g1, paused, g2, flipped });
    await done(q, "slowed deal");
  }

  // ---- Visual FX off: the deal and the pair told by fading,
  // a shuffle's tiles travelling straight (where a tile goes is play), and no
  // time comes off for the pair
  {
    const q = await open(ctx, true, null, true);
    const calm = await q.evaluate(() => {
      const tiles = () => [...document.querySelectorAll("#board .tile")];
      const flat = (es) => es.every((e) => e.getAnimations().every((a) => a.effect.getKeyframes().every((k) => !k.transform || k.transform === "none")));
      document.getElementById("play").click();
      const deal = { fxOff: window.RM_ON(), dealing: Mahjong.dealing(), fading: tiles().filter((e) => e.getAnimations().length === 1).length, flat: flat(tiles()), inPlace: tiles().every((e) => e.getBoundingClientRect().top >= 0) };
      Mahjong.settle();
      Mahjong.shuffleNow();
      // (each travelling tile: from where its face was, through the halfway point with no lift, never larger)
      const trips = tiles().map((e) => e.getAnimations().map((a) => a.effect.getKeyframes()).find((ks) => ks.some((k) => k.transform && k.transform !== "none"))).filter(Boolean);
      const xy = (t) => { const m = /translate\(([-\d.]+)px, ([-\d.]+)px\) scale\(([\d.]+)\)/.exec(t); return m ? [+m[1], +m[2], +m[3]] : null; };
      const straight = trips.every((ks) => { const a = xy(ks[0].transform), h = xy(ks[1].transform);
        return a && h && Math.hypot(a[0], a[1]) > 1 && Math.abs(h[0] - a[0] / 2) < 0.5 && Math.abs(h[1] - a[1] / 2) < 0.5 && ks.every((k) => xy(k.transform)[2] === 1); });
      const shuffle = { moving: Mahjong.moving(), trips: trips.length, straight, raised: document.querySelectorAll(".tile.moving").length };
      Mahjong.settle();
      const t0 = Mahjong.timeNow();
      Mahjong.removeOnePair();
      const gone = [...document.querySelectorAll(".tile.gone")];
      return { deal, shuffle, pair: { gone: gone.length, fading: gone.filter((e) => e.getAnimations().length === 1).length, flat: flat(gone), took: t0 - Mahjong.timeNow() } };
    });
    check("mahjong, Visual FX off: the deal and a matched pair are told by fading; a shuffle's tiles travel to their places, straight and no larger, over the rest; the pair takes no time off",
      calm.deal.fxOff && calm.deal.dealing && calm.deal.fading === 144 && calm.deal.flat && calm.deal.inPlace &&
      calm.shuffle.trips > 50 && calm.shuffle.moving === calm.shuffle.trips && calm.shuffle.straight && calm.shuffle.raised === calm.shuffle.trips &&
      calm.pair.gone === 2 && calm.pair.fading === 2 && calm.pair.flat && calm.pair.took === 0, calm);
    await done(q, "calm");
  }

  // ---- the Visual FX switch, pressed mid-game, has its way at once: a game
  // begun with it off sends the next pair flying and lifts the next shuffle's
  // tiles once it is on, and fades and slides them again once it is off
  {
    const q = await open(ctx, true, null, true);
    await q.evaluate(() => { document.getElementById("play").click(); Mahjong.settle(); });
    const look = () => q.evaluate(() => {
      const tiles = () => [...document.querySelectorAll("#board .tile")];
      const moved = (ks) => ks.some((k) => k.transform && k.transform !== "none");
      const big = (ks) => ks.some((k) => /scale\((1\.0[1-9]|1\.[1-9])/.test(k.transform || ""));
      Mahjong.removeOnePair();
      const pair = [...document.querySelectorAll(".tile.gone")].filter((e) => e.getAnimations().length).map((e) => e.getAnimations().map((a) => a.effect.getKeyframes()));
      Mahjong.settle();
      Mahjong.shuffleNow();
      const trips = tiles().map((e) => e.getAnimations().map((a) => a.effect.getKeyframes()).find(moved)).filter(Boolean);
      Mahjong.settle();
      return { fxOn: !window.RM_ON(), pair: pair.length, flies: pair.length === 2 && pair.every((ka) => ka.some(moved)), trips: trips.length, lifted: trips.filter(big).length };
    });
    const flip = () => q.evaluate(() => document.querySelector(".rm-toggle").click()).then(() => q.waitForTimeout(80));
    const off1 = await look();
    await flip();
    const on = await look();
    await flip();
    const off2 = await look();
    const calmNow = (s) => !s.fxOn && s.pair === 2 && !s.flies && s.trips > 50 && s.lifted === 0;
    check("mahjong: Visual FX switched on mid-game sends the next pair flying and lifts the next shuffle's tiles; switched off again, they fade and slide flat once more",
      calmNow(off1) && on.fxOn && on.flies && on.trips > 50 && on.lifted === on.trips && calmNow(off2), { off1, on, off2 });
    await done(q, "switch mid-game");
  }
  await ctx.close();

  // ---- the HUD keeps clear of the corner buttons at every window width (it
  // goes under their row where the window is too narrow for it to sit between
  // them), on one line, and the whole board is on the screen under it
  {
    const at = {};
    for (const w of [700, 820, 1024, 1099, 1100, 1199, 1200, 1280, 1329, 1330, 1440]) {
      const c = await lib.newContext(browser, { viewport: { width: w, height: 800 } });
      const q = await open(c);
      await q.evaluate(() => Mahjong.start("classic")); await q.waitForTimeout(150);
      at[w] = await q.evaluate(() => {
        const r = (e) => e.getBoundingClientRect();
        const hud = [...document.querySelectorAll("#hudline > *")].filter((e) => e.getClientRects().length).map(r);
        const corners = [...document.querySelectorAll(".nav-back-games, .gs-pause-btn, .mute-toggle, .rm-toggle")].map(r);
        const hit = (a, b) => a.left < b.right + 4 && b.left < a.right + 4 && a.top < b.bottom + 2 && b.top < a.bottom + 2;
        const tiles = [...document.querySelectorAll("#board .tile")].map(r), mids = hud.map((h) => (h.top + h.bottom) / 2);
        return { clear: hud.length >= 4 && corners.length === 4 && hud.every((h) => corners.every((k) => !hit(h, k))), oneLine: Math.max(...mids) - Math.min(...mids) < 10,
          under: Math.min(...tiles.map((t) => t.top)) >= Math.max(...hud.map((h) => h.bottom)) - 2,
          inside: tiles.length === 144 && tiles.every((t) => t.left >= 0 && t.right <= innerWidth && t.top >= 0 && t.bottom <= innerHeight) };
      });
      at[w].errs = q.errs.length;
      await c.close();
    }
    const bad = Object.keys(at).filter((w) => !(at[w].clear && at[w].oneLine && at[w].under && at[w].inside && at[w].errs === 0));
    check("mahjong: at window widths from 700 to 1440 px the HUD is on one line clear of the corner buttons, with the whole board on the screen under it", bad.length === 0, bad.map((w) => [w, at[w]]));
  }

  // ---- ...and so is a dead board's, far wider with its message, New deal
  // and (on the Daily) give up: where it would reach a corner button it goes
  // under their row (it ran under them from 1100 to 1199 px and from 1330 to
  // 1600), and the board, the whole deal still on it, takes the height left
  {
    const DEAD = ["    nudge: function () { hint(true); },", "    nudge: function () { hint(true); },\n    forceDead: function () { dead = true; hud(); },"];
    const at = {};
    for (const w of [390, 820, 1100, 1150, 1199, 1280, 1330, 1366, 1440, 1536, 1600]) {
      const c = await lib.newContext(browser, w < 641 ? { viewport: { width: w, height: 664 }, hasTouch: true, isMobile: true } : { viewport: { width: w, height: 800 } });
      const q = await open(c, false, [DEAD]);
      await q.evaluate(() => { Mahjong.start("daily"); Mahjong.forceDead(); }); await q.waitForTimeout(150);
      at[w] = await q.evaluate(() => {
        const r = (e) => e.getBoundingClientRect();
        const hud = [...document.querySelectorAll("#hudline > span, #hudline button")].filter((e) => e.getClientRects().length && r(e).width > 0).map(r);
        const corners = [...document.querySelectorAll(".nav-back-games, .gs-corner > *")].filter((e) => e.getClientRects().length).map(r);
        const hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
        const tiles = [...document.querySelectorAll("#board .tile")].map(r);
        return { bar: !!document.getElementById("hud-stuck").offsetParent && !!document.getElementById("btn-giveup").offsetParent,
          clear: hud.every((h) => corners.every((k) => !hit(h, k))), onScreen: hud.every((h) => h.left >= 0 && h.right <= innerWidth),
          under: Math.min(...tiles.map((t) => t.top)) >= Math.max(...hud.map((h) => h.bottom)) - 2,
          inside: tiles.length === 144 && tiles.every((t) => t.left >= 0 && t.right <= innerWidth && t.top >= 0 && t.bottom <= innerHeight) };
      });
      at[w].errs = q.errs.length;
      await c.close();
    }
    const bad = Object.keys(at).filter((w) => !(at[w].bar && at[w].clear && at[w].onScreen && at[w].under && at[w].inside && at[w].errs === 0));
    check("mahjong: a dead board's HUD, New deal and give up and all, keeps clear of the corner buttons at every width, with the whole board on the screen under it", bad.length === 0, bad.map((w) => [w, at[w]]));
  }

  // ---- on a small phone every layout is on the screen whole, and the menu
  // card with its layouts is too (nothing cut off above or below)
  ctx = await lib.newContext(browser, { viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true });
  p = await open(ctx, true);
  const card = await p.evaluate(() => { const r = document.querySelector("#menu .card").getBoundingClientRect(), h = document.querySelector("#menu h1").getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), h1: Math.round(h.top), H: innerHeight, W: innerWidth, right: Math.round(r.right) }; });
  check("mahjong: on a 320 x 568 phone the menu card, the layouts and all, is on the screen whole, its heading below the corner buttons' row", card.top >= 0 && card.bottom <= card.H && card.right <= 320 && card.h1 >= 44, card);
  const small = {};
  for (let i = 0; i < 5; i++) {
    small[await p.evaluate(() => (document.getElementById("lay-name") || {}).textContent || "none")] = await p.evaluate(() => {
      Mahjong.start("classic");
      const tiles = [...document.querySelectorAll("#board .tile")].map((e) => e.getBoundingClientRect());
      const ok = tiles.length === 144 && tiles.every((r) => r.left >= 0 && r.right <= 320 && r.top >= 0 && r.bottom <= innerHeight);
      Mahjong.toMenu();
      return ok;
    });
    await p.tap("#pick-layout .lt:nth-child(" + (i + 2) + ")");
    await p.waitForTimeout(60);
  }
  check("mahjong: on a 320 x 568 phone each of the five layouts is on the screen whole", Object.keys(small).length === 5 && Object.values(small).every(Boolean), small);
  await done(p, "small phone");
  await ctx.close();

  // ---- on a touch-only phone every keycap of the game's own is hidden (the
  // shared pause card's are game-shell.js's): menu, HUD, end card
  ctx = await lib.newContext(browser, require("@playwright/test").devices["Pixel 7"]);
  p = await open(ctx);
  const caps = () => p.evaluate(() => [...document.querySelectorAll("kbd")].filter((k) => !k.closest(".gs-pause")).map((k) => { const s = k.closest(".gs-keys"); return k.textContent + ":" + (s ? getComputedStyle(s).display : "unwrapped"); }));
  const onMenu = await caps();
  await p.evaluate(() => Mahjong.start("classic"));
  const inPlay = await caps();
  await clearDesk(p);
  const onCard = await caps();
  const hidden = (c) => c.length > 0 && c.every((x) => /:none$/.test(x));
  check("mahjong: on a touch-only phone every keycap is hidden, on the menu, the HUD and the end card", hidden(onMenu) && hidden(inPlay) && hidden(onCard), { onMenu, inPlay, onCard });
  await done(p, "touch keycaps");
  await ctx.close();

  // ---- tiles on one layer lie level: side by side, their tops on one line,
  // one over the other, their left edges; and no tile's side or shadow is
  // drawn over a face beside it on its layer (a tile's right neighbour used to
  // paint its side and shadow over that tile's right edge, so each looked a
  // step lower than the next). Read from the picture, the faces made plain:
  // every face clear of a higher layer's reach is one even ivory to within 3
  // px of each edge. Laptop (Turtle, Fortress) and phone (with FX off).
  {
    const seen = [];
    for (const [dev, opts, off] of [["laptop", {}, false], ["Pixel 7", require("@playwright/test").devices["Pixel 7"], true]]) {
      const c = await lib.newContext(browser, opts);
      for (const li of [0, 1]) {
        const q = await open(c, false, [], off);
        await q.click("#pick-layout .lt >> nth=" + li);
        await q.evaluate(() => Mahjong.start("classic"));
        await q.addStyleTag({ content: "button.tile { background-image: none !important; background-color: #f8f2e2 !important; filter: none !important; }" });
        await q.waitForTimeout(150);
        const g = await q.evaluate(() => {
          const pos = Mahjong.pos(), tiles = [];
          pos.forEach((t, i) => { const r = Mahjong.tileRect(i); if (r) tiles.push({ x: t[0], y: t[1], z: t[2], l: r.left, t: r.top, r: r.right, b: r.bottom }); });
          let beside = 0, under = 0, off = 0;
          for (const a of tiles) for (const b of tiles) {
            if (a.z !== b.z) continue;
            if (b.x === a.x + 2 && b.y === a.y) { beside++; if (Math.abs(a.t - b.t) > 0.01) off++; }
            if (b.y === a.y + 2 && b.x === a.x) { under++; if (Math.abs(a.l - b.l) > 0.01) off++; }
          }
          const br = document.getElementById("board").getBoundingClientRect();
          return { tiles, beside, under, off, board: { l: br.left, t: br.top, r: br.right, b: br.bottom }, w: innerWidth, h: innerHeight, dpr: devicePixelRatio, layout: Mahjong.layout() };
        });
        const clip = { x: Math.max(0, Math.floor(g.board.l - 20)), y: Math.max(0, Math.floor(g.board.t - 20)) };
        clip.width = Math.min(g.w, Math.ceil(g.board.r + 20)) - clip.x; clip.height = Math.min(g.h, Math.ceil(g.board.b + 20)) - clip.y;
        const png = (await q.screenshot({ clip })).toString("base64");
        const faces = await q.evaluate(async ({ png, g, clip }) => {
          const img = new Image(); img.src = "data:image/png;base64," + png; await img.decode();
          const cv = document.createElement("canvas"); cv.width = img.width; cv.height = img.height;
          const x = cv.getContext("2d"); x.drawImage(img, 0, 0);
          const d = x.getImageData(0, 0, cv.width, cv.height).data, W = cv.width;
          const lum = (px, py) => { const n = (Math.round((py - clip.y) * g.dpr) * W + Math.round((px - clip.x) * g.dpr)) * 4; return 0.3 * d[n] + 0.59 * d[n + 1] + 0.11 * d[n + 2]; };
          // (a higher tile's side and shadow reach 12 px to its left and 15 below it)
          const clear = g.tiles.filter((a) => !g.tiles.some((o) => o.z > a.z && o.l - 12 < a.r && a.l < o.r && o.t < a.b && a.t < o.b + 15));
          let worst = 0, at = null;
          clear.forEach((a) => {
            const mx = (a.l + a.r) / 2, my = (a.t + a.b) / 2, mid = lum(mx, my);
            [[a.r - 3, my], [a.l + 3, my], [mx, a.t + 3], [mx, a.b - 3], [a.r - 3, a.t + 3], [a.r - 3, a.b - 3], [a.l + 3, a.t + 3], [a.l + 3, a.b - 3]].forEach(([px, py]) => {
              const dk = mid - lum(px, py);
              if (dk > worst) { worst = dk; at = { gx: a.x, gy: a.y, z: a.z, dx: Math.round(px - a.l), dy: Math.round(py - a.t) }; }
            });
          });
          return { faces: clear.length, worst: +worst.toFixed(1), at };
        }, { png, g, clip });
        seen.push(Object.assign({ dev, layout: g.layout, beside: g.beside, under: g.under, off: g.off }, faces));
        await done(q, "level tiles " + dev + " " + g.layout);
      }
      await c.close();
    }
    check("mahjong: tiles on one layer lie level (side by side, tops on one line; one over the other, left edges on one line), laptop and phone",
      seen.length === 4 && seen.every((s) => s.beside > 100 && s.under > 80 && s.off === 0), seen.map((s) => ({ dev: s.dev, layout: s.layout, beside: s.beside, under: s.under, off: s.off })));
    check("mahjong: no tile's side or shadow is drawn over the face of the tile beside it or below it on its layer: each face is even to its edges (Turtle and Fortress, laptop and phone)",
      seen.every((s) => s.faces >= 10 && s.worst <= 6), seen);
  }

  // the blossom branch in the corner: with Visual FX on, petals let go and
  // drift down out of it (they move over time, and hold while paused); with
  // FX off the branch is as it always was, no petals in the air
  {
    const petals = async (off) => {
      const c = await lib.newContext(browser, { viewport: { width: 1280, height: 900 } });
      const q = await lib.open(c, base, "games/mahjong/", { before: (pg) => pg.addInitScript((off) => { try { localStorage.setItem("reduceMotion:mahjong", off ? "1" : "0"); } catch (e) {} }, off) });
      const read = () => q.evaluate(() => [...document.querySelectorAll(".blossom i")].map((e) => { const cs = getComputedStyle(e); return { shown: cs.display !== "none", name: cs.animationName, state: cs.animationPlayState, at: cs.transform + " " + cs.opacity }; }));
      const a = await read(); await q.waitForTimeout(1500); const b = await read();
      let held = null;
      if (!off) {
        await q.evaluate(() => Mahjong.start("classic"));
        await q.waitForTimeout(400); await q.keyboard.press("p"); await q.waitForTimeout(300);
        const h1 = await read(); await q.waitForTimeout(900); const h2 = await read();
        held = { paused: h1.every((p) => p.state === "paused"), still: h1.map((p) => p.at).join() === h2.map((p) => p.at).join() };
      }
      const errs = q.errs; await c.close();
      return { a, b, held, errs };
    };
    const on = await petals(false), off = await petals(true);
    check("mahjong, Visual FX on: petals drift down from the blossom branch, moving over time, held while paused",
      on.a.length >= 3 && on.a.every((p) => p.shown && p.name === "mj-petal") && on.a.map((p) => p.at).join() !== on.b.map((p) => p.at).join() && !!on.held && on.held.paused && on.held.still, { a: on.a, held: on.held });
    check("mahjong, Visual FX off: no petals in the air, the branch as it was", off.a.length >= 3 && off.a.every((p) => !p.shown), off.a);
    check("mahjong (petals): no page errors", on.errs.length === 0 && off.errs.length === 0, [on.errs, off.errs]);
  }

  // ---- a deal stands on the middle of the room between the HUD and the foot
  // of the window: as much desk above its tiles as below them (the bottom
  // row's side, about 6 px, counted with its tile), on a laptop, a desktop,
  // a phone and a short window, for the Turtle and for Twin Peaks, the one
  // shorter than the grid
  {
    const { devices } = require("@playwright/test");
    const sizes = [["1707x870", { viewport: { width: 1707, height: 870 } }], ["1280x900", { viewport: { width: 1280, height: 900 } }],
      ["1280x600", { viewport: { width: 1280, height: 600 } }], ["Pixel 7", devices["Pixel 7"]]];
    const bad = [], seen = [];
    for (const [name, opt] of sizes) {
      const c = await lib.newContext(browser, opt);
      const q = await lib.open(c, base, "games/mahjong/");
      for (const id of ["turtle", "peaks"]) {
        // (picked on the menu, then dealt)
        await q.evaluate((id) => { Mahjong.toMenu(); document.querySelectorAll("#pick-layout .lt")[Mahjong.layouts().findIndex((l) => l.id === id)].click(); Mahjong.start("classic"); }, id);
        await q.waitForTimeout(250);
        const m = await q.evaluate(() => {
          const tiles = [...document.querySelectorAll("#board .tile")].map((e) => e.getBoundingClientRect());
          const hud = document.getElementById("hudline").getBoundingClientRect();
          const top = Math.min(...tiles.map((t) => t.top)), bot = Math.max(...tiles.map((t) => t.bottom)) + 6;
          return { layout: Mahjong.layout(), above: Math.round(top - hud.bottom), below: Math.round(innerHeight - bot), scroll: document.documentElement.scrollHeight > innerHeight + 1 };
        });
        seen.push(name + " " + m.layout + " " + m.above + "/" + m.below);
        if (Math.abs(m.above - m.below) > 8 || m.above < 6 || m.scroll) bad.push({ name, m });
      }
      await c.close();
    }
    check("mahjong: a deal stands on the middle of the room under the HUD, as much desk above it as below, no scroll: " + seen.join(", "), bad.length === 0, bad);
  }

  // the desk maker's gilt stamp, SAM LU, at the desk's near edge (bottom
  // left): on the screen, readable, clear of the whole grid the layouts are
  // drawn on (so of every layout's tiles), of the blossom branch, the HUD and
  // the corner buttons, adding no scroll; left off only where that grid
  // reaches its corner
  {
    const { devices } = require("@playwright/test");
    const touch = (w, h) => ({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
    const sizes = [["1280x900", { viewport: { width: 1280, height: 900 } }], ["1366x657", { viewport: { width: 1366, height: 657 } }],
      ["1280x600", { viewport: { width: 1280, height: 600 } }], ["800x600", { viewport: { width: 800, height: 600 } }], ["Pixel 7", devices["Pixel 7"]],
      ["320x568", touch(320, 568)], ["375x553", touch(375, 553)], ["360x560", touch(360, 560)], ["sideways", touch(915, 412)]];
    const bad = [], seen = [];
    for (const [name, opt] of sizes) {
      const c = await lib.newContext(browser, opt);
      const q = await lib.open(c, base, "games/mahjong/");
      await q.evaluate(() => Mahjong.start("classic")); await q.waitForTimeout(200);
      const m = await q.evaluate(() => {
        const st = document.getElementById("stamp");
        if (!st) return { none: true };
        const box = (r) => ({ l: r.left, t: r.top, r: r.right, b: r.bottom });
        const meet = (a, z) => a.l < z.r && z.l < a.r && a.t < z.b && z.t < a.b;
        const board = document.getElementById("board"), br = board.getBoundingClientRect();
        const grid = { l: br.left, t: br.top, r: br.left + parseFloat(board.style.width), b: br.top + parseFloat(board.style.height) };
        const reaches = (s) => meet({ l: s.l - 8, t: s.t - 8, r: s.r + 8, b: s.b + 8 }, grid);
        if (st.hidden) { st.hidden = false; const would = box(st.getBoundingClientRect()); st.hidden = true; return { hidden: true, reaches: reaches(would) }; }
        const s = box(st.getBoundingClientRect());
        const others = [...document.querySelectorAll(".blossom, #hudline > span, #hudline button, .nav-back-games, .gs-corner > *, button.tile")]
          .filter((e) => e.getClientRects().length && getComputedStyle(e).display !== "none").map((e) => box(e.getBoundingClientRect()));
        const sh0 = document.documentElement.scrollHeight; st.style.display = "none"; const sh1 = document.documentElement.scrollHeight; st.style.display = "";
        return { text: st.textContent, size: parseFloat(getComputedStyle(st).fontSize), s, vw: innerWidth, vh: innerHeight,
          grid: reaches(s), hits: others.filter((o) => meet(s, o)).length, grows: sh0 - sh1 };
      });
      seen.push(name + (m.hidden ? " (left off)" : ""));
      const ok = !m.none && (m.hidden ? m.reaches : m.text === "SAM LU" && m.size >= 11 && !m.grid && m.hits === 0 && m.grows === 0 && m.s.l >= 0 && m.s.r <= m.vw && m.s.b <= m.vh);
      if (!ok) bad.push({ name, m });
      await c.close();
    }
    check("mahjong: a gilt SAM LU stamp at the desk's near edge (bottom left), readable, clear of every layout's tiles, the blossom, the HUD and the corner buttons, no scroll; left off only where the tile grid reaches it: " + seen.join(", "),
      bad.length === 0 && seen.filter((x) => !/left off/.test(x)).length >= 7, bad);
  }
};
