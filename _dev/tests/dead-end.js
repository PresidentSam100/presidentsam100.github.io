// Dead End (a maze chase on foot, with torches and barricades): the rules of
// the chase, the keys, what a bite and a cleared block do, the maze editor,
// and a maze travelling in a link. The rules are driven on small mazes through
// the engine itself; the page through its keys and its test hook.
module.exports = async ({ browser, base, check, lib }) => {
  const { devices } = require("@playwright/test");
  const ctx = await lib.newContext(browser);
  const box = (p) => p.evaluate(() => (document.querySelector(".gs-dialog h2") || {}).textContent || null);
  const snap = (p) => p.evaluate(() => { const s = DeadEnd.st(); return { ui: DeadEnd.ui(), status: s.status, score: s.score, lives: s.lives, planks: s.planks, boards: s.boards.length, cell: s.player.cell, name: s.lv.name, hard: s.hard }; });

  // ---- the rules, on small mazes (no page in them)
  let p = await lib.open(ctx, base, "games/dead-end/");
  const rules = await p.evaluate(() => {
    const E = DeadEndEngine, bad = [];
    const ok = (name, cond, got) => { if (!cond) bad.push(name + " -> " + JSON.stringify(got)); };
    const seeded = (a) => () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const run = (st, ms, input) => { const seen = []; let first = input; for (let t = 0; t < ms; t += 16) { E.step(st, 16, first); first = null; st.events.forEach((e) => seen.push(e.t)); } return seen; };
    DEAD_END_LEVELS.forEach((lv) => { const q = E.parse(lv); ok(lv.name + " parses, with three of its four dead in the pit", !q.errors.length && q.inPit.join() === "false,true,true,true", q.errors); });
    let st = E.create({ grid: ["#############", "#P....o....Z#", "#############"] }, null, seeded(1));
    run(st, 500); ok("nothing moves until you do", st.status === "ready" && st.dead[0].cell === 24, st.status);
    let seen = run(st, 2200, { dir: 1 });
    ok("tins score, and with a torch lit a touch knocks one of the dead flat", st.tins >= 4 && seen.includes("torch") && seen.includes("knock") && st.lives === 3 && st.score >= 290, { tins: st.tins, score: st.score });
    st = E.create({ grid: ["#########", "#P.....Z#", "#########"] }, null, seeded(2));
    seen = run(st, 4000, { dir: 1 });
    ok("with no torch a touch is a bite: a life gone, everyone back to the start", seen.includes("bitten") && st.lives === 2 && st.status === "ready" && st.player.cell === 10, { lives: st.lives, status: st.status });
    run(st, 4000, { dir: 1 }); run(st, 4000, { dir: 1 });
    ok("the third bite ends it", st.lives === 0 && st.status === "over", st.status);
    st = E.create({ grid: ["#############", "#Z....P.....#", "#############"] }, { planks: 1 }, seeded(3));
    st.dead[0].hold = 1200; run(st, 400, { dir: 1 });
    const up = E.board(st), at = st.boards[0] && st.boards[0].cell;
    ok("a plank goes up across the cell just left, and is spent", up && st.planks === 0 && at === st.player.last && E.board(st) === false, { up, at });
    run(st, 300, { dir: 3 }); ok("your own barricade stops you too", st.player.cell !== at && st.player.to !== at, st.player.cell);
    const t0 = st.clock; seen = [];
    for (let i = 0; i < 700 && st.boards.length; i++) { E.step(st, 16, null); st.events.forEach((e) => seen.push(e.t)); }
    ok("the dead can't pass it, and hammering brings it down early", seen.includes("smash") && st.lives === 3 && st.clock - t0 > 800 && st.clock - t0 < E.TUNE.boardMs, st.clock - t0);
    st = E.create({ grid: ["#######", "#P...##", "####Z=#", "#######"] }, { score: 100, lives: 2, round: 3 }, seeded(5));
    seen = run(st, 1500, { dir: 1 }); run(st, 2500);
    ok("the last tin clears the block (a bonus), and the run carries on to the next", seen.includes("clear") && st.score === 630 && st.lives === 2 && st.status === "next", { score: st.score, status: st.status });
    const errs = (grid) => E.parse({ grid }).errors.join("; ");
    ok("a maze with no start is refused", /needs a start/.test(errs(["#####", "#..Z#", "#...#", "#####"])), 0);
    ok("a tin behind a fence is refused", /can't be reached/.test(errs(["#######", "#P.#.Z#", "#..#..#", "#######"])), errs(["#######", "#P.#.Z#", "#..#..#", "#######"]));
    ok("a walled-in pit is refused", /walled in/.test(errs(["#######", "#P..###", "#...#Z#", "#...###", "#######"])), 0);
    const code = DeadEndCode.encode({ name: "T", grid: ["#####", "#P.Z#", "#####"] }), back = DeadEndCode.decode("https://x/y/#play=" + code);
    ok("a maze survives the trip through a share code", /^d1\./.test(code) && back.name === "T" && back.grid.join() === "#####,#P.Z#,#####", code);
    let threw = ""; try { DeadEndCode.decode("d1.!!!"); } catch (e) { threw = e.message; }
    ok("a damaged code says so", /not a Dead End maze code|damaged/.test(threw), threw);
    return bad;
  });
  check("dead-end rules: tins, torches, bites, barricades that hold until hammered down, a cleared block, refused mazes and share codes", rules.length === 0, rules);

  // ---- the page: nothing moves until a key; a step starts the run; Space nails a plank; P pauses; Esc asks
  await p.keyboard.press("Enter"); await p.waitForTimeout(250);
  const s0 = await snap(p);
  await p.waitForTimeout(500); const s1 = await snap(p);
  await p.keyboard.press("ArrowLeft"); await p.waitForTimeout(900);
  const s2 = await snap(p);
  await p.keyboard.press("Space"); await p.waitForTimeout(200);
  const s3 = await snap(p);
  await p.keyboard.press("p"); await p.waitForTimeout(250);
  const paused = await p.evaluate(() => !!document.querySelector(".gs-pause:not(.gs-dialog)"));
  const s4 = await snap(p); await p.waitForTimeout(500); const s5 = await snap(p);
  await p.keyboard.press("p"); await p.waitForTimeout(250);
  await p.keyboard.press("Escape"); await p.waitForTimeout(300);
  const asked = await box(p);
  await p.keyboard.press("Enter"); await p.waitForTimeout(300);   // (Keep playing)
  const hudText = await p.evaluate(() => ({ score: document.getElementById("hud-score").textContent, hearts: document.querySelectorAll("#hud-lives .heart:not(.gone)").length, planks: document.querySelectorAll("#hud-planks .plk:not(.gone)").length, where: document.getElementById("hud-where").textContent }));
  check("dead-end: Enter starts on Elm Street and nothing moves until an arrow; then tins score, Space nails a plank behind you (one fewer in hand), P pauses the chase, and Esc asks before leaving",
    s0.ui === "run" && s0.status === "ready" && s1.cell === s0.cell && s2.status === "play" && s2.score >= 30 && s3.boards === 1 && s3.planks === s2.planks - 1 && paused && s5.cell === s4.cell && s5.score === s4.score &&
    asked === "Leave this game?" && p.leaves === 0 && hudText.hearts === 3 && hudText.planks === s3.planks && /Elm Street/.test(hudText.where), { s0, s1, s2, s3, paused, s4, s5, asked, hudText });

  // ---- three bites: the end card, with the score, the best kept, Enter to run again and Backspace for the modes
  const end = await p.evaluate(() => {
    const s = DeadEnd.st(); s.lives = 1; s.torch = 0;
    s.dead[0].state = "roam"; s.dead[0].hold = 0; s.dead[0].cell = s.player.cell; s.dead[0].to = -1;
    DeadEnd.advance(3000, null);
    return { ui: DeadEnd.ui(), shown: !document.getElementById("over").hidden, msg: document.getElementById("over-msg").textContent, score: s.score,
      best: localStorage.getItem("deadend_best_shamblers"), caps: [document.getElementById("again").getAttribute("data-gs-key"), document.getElementById("to-menu").getAttribute("data-gs-key")].join(" ") };
  });
  await p.keyboard.press("Enter"); await p.waitForTimeout(250); const again = await snap(p);
  check("dead-end: the last bite brings up the end card with the score, saved as the best; its buttons show Enter and ⌫, and Enter runs again from scratch",
    end.ui === "over" && end.shown && end.score > 0 && end.msg === String(end.score) && end.best === String(end.score) && end.caps === "Enter ⌫" && again.ui === "run" && again.score === 0 && again.lives === 3, { end, again });

  // ---- a cleared block leads to the next street, score and lives carried over
  const next = await p.evaluate(() => {
    const s = DeadEnd.st(); DeadEnd.advance(200, { dir: 3 });
    s.dead.forEach((z) => { z.hold = 1e9; });
    Object.keys(s.items).forEach((k, i) => { if (i > 0) { if (s.items[k] !== "plank") s.left--; delete s.items[k]; } });
    const lastItem = +Object.keys(s.items)[0], was = s.lv.name, score = s.score;
    // (every text the note is given on the way: the observer's records, read at the end)
    const noteObs = new MutationObserver(() => {}); noteObs.observe(document.getElementById("note"), { childList: true });
    s.player.cell = lastItem; s.player.to = -1; s.player.last = -1; s.items[lastItem] = "tin";
    // step onto it from next door
    const E = DeadEndEngine; let from = -1, dir = -1;
    for (let d = 0; d < 4; d++) { const m = E.neighbor(s.lv, lastItem, d); if (!s.lv.wall[m] && !s.lv.gate[m]) { from = m; dir = (d + 2) % 4; break; } }
    s.player.cell = from; s.player.dir = -1;
    DeadEnd.advance(3500, { dir });
    const t = DeadEnd.st();
    const notes = []; noteObs.takeRecords().forEach((m) => m.addedNodes.forEach((n) => notes.push(n.textContent))); noteObs.disconnect();
    return { was, now: t.lv.name, carried: t.score >= score + 500, lives: t.lives, status: t.status, ui: DeadEnd.ui(), notes };
  });
  check("dead-end: the last tin clears the block, and the run moves on to Mill Lane with the score (and a bonus) carried over",
    next.was === "Elm Street" && next.now === "Mill Lane" && next.carried && next.lives === 3 && next.ui === "run", next);
  check("dead-end: the block's clearing says what it's worth, \"Block cleared +500\"", next.notes.includes("Block cleared +500"), next.notes);
  // ---- a torch picked up says what it's worth where it lay
  const torch = await p.evaluate(() => {
    const s = DeadEnd.st(), E = DeadEndEngine;
    s.dead.forEach((z) => { z.hold = 1e9; });
    const at = s.player.cell; let to = -1, dir = -1;
    for (let d = 0; d < 4; d++) { const m = E.neighbor(s.lv, at, d); if (!s.lv.wall[m] && !s.lv.gate[m]) { to = m; dir = d; break; } }
    if (!s.items[to] || s.items[to] === "plank") s.left++;   // (a torch counts toward the block, as a tin does)
    s.items[to] = "torch";
    const s0 = s.score;
    DeadEnd.advance(700, { dir });
    const lv = s.lv, pop = DeadEnd.popups().find((q) => /^TORCH/.test(q.text));
    return { gained: DeadEnd.st().score - s0, text: pop && pop.text, at: !!pop && pop.x === to % lv.cols && pop.y === Math.floor(to / lv.cols) };
  });
  check("dead-end: a torch picked up says \"TORCH! +50\" where it lay", torch.text === "TORCH! +50" && torch.gained >= 50 && torch.at, torch);
  await p.keyboard.press("Escape"); await p.waitForTimeout(250); await p.keyboard.press("Enter"); await p.waitForTimeout(400);
  check("dead-end: no page errors", p.errs.length === 0, p.errs);
  await p.close();

  // ---- Sprinters is its own mode with its own best; Backspace on the end card goes back to the modes
  p = await lib.open(ctx, base, "games/dead-end/");
  await p.keyboard.press("2"); await p.keyboard.press("Enter"); await p.waitForTimeout(250);
  const sp = await snap(p);
  const spEnd = await p.evaluate(() => { const s = DeadEnd.st(); DeadEnd.advance(600, { dir: 3 }); s.lives = 1; s.dead[0].state = "roam"; s.dead[0].hold = 0; s.dead[0].cell = s.player.cell; s.dead[0].to = -1; s.player.to = -1; DeadEnd.advance(3000, null);
    return { ui: DeadEnd.ui(), fast: localStorage.getItem("deadend_best_sprinters"), slow: localStorage.getItem("deadend_best_shamblers") }; });
  await p.keyboard.press("Backspace"); await p.waitForTimeout(250);
  const backTo = await p.evaluate(() => ({ ui: DeadEnd.ui(), menu: !document.getElementById("menu").hidden, bests: document.getElementById("bests").textContent }));
  check("dead-end: 2 then Enter starts Sprinters (the dead a fifth quicker), which keeps its own best; on the end card Backspace goes back to the modes",
    sp.hard === true && spEnd.ui === "over" && +spEnd.fast > 0 && spEnd.slow === null && backTo.ui === "menu" && backTo.menu && /Sprinters/.test(backTo.bests), { sp, spEnd, backTo });
  await p.close();

  // ---- the editor: draw, see whether it can be played, save it, and send it to the game in a link
  p = await lib.open(ctx, base, "games/dead-end/editor.html");
  const ed = await p.evaluate(() => {
    const ed = DeadEndEditor, text = () => document.getElementById("ed-result").textContent, out = {};
    out.fresh = text(); out.dirty0 = ed.dirty();
    const lv = ed.level(), py = lv.grid.findIndex((r) => r.includes("P")), px = lv.grid[py].indexOf("P");
    ed.paint(px, py, "."); out.noStart = text(); out.playOff = document.getElementById("ed-play").disabled;
    ed.paint(2, 2, "P"); ed.paint(3, 2, "P"); out.starts = ed.level().grid.join("").split("P").length - 1; out.ok = text();
    out.fifth = ed.paint(5, 5, "Z"); out.fourth = ed.paint(6, 5, "Z");        // (three in the pit already)
    out.dead = ed.level().grid.join("").split("Z").length - 1;
    out.dirty1 = ed.dirty();
    document.getElementById("ed-name").value = "Test Alley"; document.getElementById("ed-name").dispatchEvent(new Event("input"));
    document.getElementById("ed-save").click();
    out.saved = JSON.parse(localStorage.getItem("deadend_mine") || "[]").map((m) => m.name).join(); out.dirty2 = ed.dirty();
    out.listed = document.querySelectorAll("#ed-mine .mine-row").length;
    out.url = ed.playUrl();
    return out;
  });
  check("dead-end editor: a fresh block can be played; without a start it says so and Play is off; there is one start and at most four dead; a saved maze is listed and the draft is no longer unsaved",
    /can be played/.test(ed.fresh) && !ed.dirty0 && /needs a start/.test(ed.noStart) && ed.playOff && ed.starts === 1 && /can be played/.test(ed.ok) && ed.fifth === true && ed.fourth === false && ed.dead === 4 &&
    ed.dirty1 && ed.saved === "Test Alley" && !ed.dirty2 && ed.listed === 1 && /#play=d1\./.test(ed.url), ed);
  await p.evaluate(() => DeadEndEditor.paint(4, 4, "#"));
  await p.keyboard.press("Escape"); await p.waitForTimeout(300);
  const edAsk = await box(p);
  await p.keyboard.press("Enter"); await p.waitForTimeout(250);   // (Keep playing)
  check("dead-end editor: with unsaved drawing on the block, Esc asks before leaving", edAsk === "Leave this game?" && p.leaves === 0, { edAsk, leaves: p.leaves });
  check("dead-end editor: no page errors", p.errs.length === 0, p.errs);
  const link = ed.url.replace(/^.*\/games\//, "games/");
  await p.close();

  p = await ctx.newPage(); p.errs = []; p.on("pageerror", (e) => p.errs.push(e.message));
  await p.goto(base + link, { waitUntil: "domcontentloaded" }); await p.waitForSelector(".mute-toggle"); await p.waitForTimeout(400);
  const sh0 = await p.evaluate(() => ({ shared: DeadEnd.shared() && DeadEnd.shared().name, note: document.getElementById("shared").textContent, back: !document.getElementById("to-streets").hidden }));
  await p.keyboard.press("Enter"); await p.waitForTimeout(250);
  const sh1 = await snap(p);
  check("dead-end: a maze in a link is loaded and named on the menu, and Enter plays it", sh0.shared === "Test Alley" && /Test Alley/.test(sh0.note) && sh0.back && sh1.ui === "run" && sh1.name === "Test Alley", { sh0, sh1 });
  await p.goto(base + "games/dead-end/#play=d1.bm90IGEgbWF6ZQ", { waitUntil: "domcontentloaded" }); await p.reload({ waitUntil: "domcontentloaded" }); await p.waitForSelector(".mute-toggle"); await p.waitForTimeout(400);
  const badLink = { box: await box(p), shared: await p.evaluate(() => DeadEnd.shared()) };
  check("dead-end: a link that isn't a maze says so in a box, and the streets are still there to play", badLink.box === "That maze won't open" && badLink.shared === null, badLink);
  check("dead-end (links): no page errors", p.errs.length === 0, p.errs);
  await p.close();

  // ---- Visual FX: on, the sign swings on its post; switched off, it stops
  // where it is (not back upright) and hangs there; on again, it swings on
  // from there. With FX off from the start it stands upright and still (the
  // block is drawn the same, just held steady)
  const UPRIGHT = "matrix(0.707107, 0.707107, -0.707107, 0.707107, 0, 0)";
  const sign = (q) => q.evaluate(() => { const e = document.querySelector(".sign"), a = e.getAnimations()[0]; return { name: getComputedStyle(e).animationName, state: a ? a.playState : "none", tf: getComputedStyle(e).transform }; });
  p = await lib.open(ctx, base, "games/dead-end/");
  await p.waitForTimeout(900);   // (into its swing, off upright)
  const swingOn = await sign(p);
  await p.click(".rm-toggle"); await p.waitForTimeout(150);
  const swingOff = await sign(p);
  await p.waitForTimeout(500);
  const swingOffLater = await sign(p);
  await p.click(".rm-toggle"); await p.waitForTimeout(400);
  const swingAgain = await sign(p);
  check("dead-end: with Visual FX on the sign swings on its post; switched off it stops where it is (not back upright) and hangs there; on again it swings on",
    swingOn.name === "de-swing" && swingOn.state === "running" && swingOff.state === "paused" && swingOff.tf !== UPRIGHT && swingOffLater.tf === swingOff.tf &&
    swingAgain.state === "running" && swingAgain.tf !== swingOff.tf, { swingOn, swingOff, swingOffLater, swingAgain });
  await p.close();
  p = await lib.open(ctx, base, "games/dead-end/", { before: (pg) => pg.addInitScript(() => { try { localStorage.setItem("reduceMotion:dead-end", "1"); } catch (e) {} }) });
  const still = await sign(p);
  check("dead-end: with Visual FX off from the start the sign stands upright and still", still.name === "none" && still.tf === UPRIGHT, still);
  await p.close();

  // ---- a phone: the Plank button is there, a swipe runs, nothing is wider than the screen
  {
    const phone = await lib.newContext(browser, devices["Pixel 7"]);
    const q = await lib.open(phone, base, "games/dead-end/");
    await q.tap("#play"); await q.waitForTimeout(300);
    const r = await q.evaluate(() => { const c = document.getElementById("board").getBoundingClientRect(); return { x: c.left + c.width / 2, y: c.top + c.height / 2, wide: document.documentElement.scrollWidth - innerWidth, plank: getComputedStyle(document.getElementById("pad")).display, fits: c.right <= innerWidth && c.left >= 0,
      caps: [...document.querySelectorAll("[data-gs-key]")].filter((e) => e.getClientRects().length && getComputedStyle(e, "::after").display !== "none").length, note: document.getElementById("note").textContent }; });
    await q.evaluate(([x, y]) => { const c = document.getElementById("board"); const ev = (type, dx) => c.dispatchEvent(new PointerEvent(type, { pointerId: 7, clientX: x + dx, clientY: y, bubbles: true })); ev("pointerdown", 0); ev("pointermove", -40); ev("pointerup", -40); }, [r.x, r.y]);
    await q.waitForTimeout(700);
    const moved = await snap(q);
    await q.tap("#plank-btn"); await q.waitForTimeout(200);
    const planked = await snap(q);
    check("dead-end on a phone: the block fits the screen, the hint says to swipe, a swipe starts the run, and the Plank button nails one up; no keycaps show",
      r.wide <= 0 && r.fits && r.plank !== "none" && r.caps === 0 && /Swipe/.test(r.note) && moved.status === "play" && moved.score > 0 && planked.boards === 1, { r, moved, planked });
    check("dead-end (phone): no page errors", q.errs.length === 0, q.errs);
    await q.close();
    await phone.close();
    // the smallest phone, a long street name and a round number: the heads-up line stays one line inside the screen
    const small = await lib.newContext(browser, Object.assign({}, devices["Pixel 7"], { viewport: { width: 320, height: 568 } }));
    const t = await lib.open(small, base, "games/dead-end/");
    await t.tap("#play"); await t.waitForTimeout(300);
    const sm = await t.evaluate(() => {
      DeadEnd.advance(64, { dir: 3 }); DeadEnd.st().score = 123450;
      document.getElementById("hud-where").textContent = "Canal Street · round 12"; DeadEnd.advance(32, null);
      const hud = document.getElementById("hud").getBoundingClientRect(), pl = document.getElementById("plank-btn").getBoundingClientRect();
      return { wide: document.documentElement.scrollWidth - innerWidth, w: innerWidth, h: innerHeight, hudIn: hud.left >= 0 && hud.right <= innerWidth, plankIn: pl.bottom <= innerHeight && pl.top > 0 };
    });
    check("dead-end on a 320 x 568 phone: nothing is wider than the screen, the heads-up line fits, and the Plank button is on screen", sm.wide <= 0 && sm.w === 320 && sm.hudIn && sm.plankIn, sm);
    await t.close();
    await small.close();
    // a slow connection: the page is drawn before game.js has run (held back
    // here), the canvas not yet sized. It is never wider than the phone, at any
    // frame of the load (its 570 px of pixels used to widen the whole page for
    // a moment), and so the block behind the menu is the size the phone gives
    // it, the same as a fresh fit (it used to be fitted to the widened page)
    for (const [name, dev] of [["an iPhone 13", devices["iPhone 13"]], ["a 320 x 568 phone", Object.assign({}, devices["iPhone SE"], { viewport: { width: 320, height: 568 } })]]) {
      const slow = await lib.newContext(browser, dev);
      await slow.route(/\/games\/dead-end\/game\.js$/, async (r) => { await new Promise((ok) => setTimeout(ok, 400)); r.fallback(); });
      const s = await lib.open(slow, base, "games/dead-end/", { before: (pg) => pg.addInitScript(() => {
        // (each frame from the first that has the block in it: before that the
        // page hasn't read its viewport line, and every phone page is 980 px)
        window.__w = [];
        let n = 0;
        (function tick() {
          if (document.getElementById("board")) window.__w.push(Math.max(document.documentElement.scrollWidth, innerWidth));
          if (++n < 120) requestAnimationFrame(tick);
        })();
      }) });
      await s.waitForFunction(() => window.DeadEnd && window.__w.length > 20, null, { timeout: 15000 });
      const ld = await s.evaluate(() => {
        const cv = () => Math.round(document.getElementById("board").getBoundingClientRect().width);
        const menu = cv();
        dispatchEvent(new Event("resize"));
        return { widest: Math.max(...window.__w), frames: window.__w.length, menu, refit: cv() };
      });
      const W = dev.viewport.width;
      check("dead-end on " + name + ", loading slowly: the page is never wider than the screen, and the block behind the menu is sized for the phone",
        ld.frames > 0 && ld.widest <= W && ld.menu === ld.refit, Object.assign({ device: W }, ld));
      await s.close();
      await slow.close();
    }
  }

  await ctx.close();

  // ---- the street's green name blade, SAM LU ST, on the sign's post beside it: on the
  // screen, level with the diamond's left corner, clear of the HUD, the block and the
  // corner buttons, the page no longer for it, on the menu and in a run alike; held
  // still with Visual FX off; a phone (whose sign is small, under the corner row) has none
  {
    const sizes = [
      ["1280x900", { viewport: { width: 1280, height: 900 } }, true], ["1366x657", { viewport: { width: 1366, height: 657 } }, true],
      ["1280x600", { viewport: { width: 1280, height: 600 } }, true], ["800x600", { viewport: { width: 800, height: 600 } }, true],
      ["Pixel 7", devices["Pixel 7"], false], ["320x568", { viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true }, false],
      ["375x553", { viewport: { width: 375, height: 553 }, isMobile: true, hasTouch: true }, false], ["360x560", { viewport: { width: 360, height: 560 }, isMobile: true, hasTouch: true }, false],
      ["sideways", { viewport: { width: 915, height: 412 }, isMobile: true, hasTouch: true }, true],
    ];
    const look = (q) => q.evaluate(() => {
      const bl = document.getElementById("blade");
      if (!bl) return null;
      const box = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
      const meet = (a, z) => a.l < z.r && z.l < a.r && a.t < z.b && z.t < a.b;
      const sh = document.documentElement.scrollHeight;
      if (!bl.offsetWidth) return { shown: false, sh };
      const b = box(bl), sign = box(document.querySelector(".sign"));
      const others = [...document.querySelectorAll("#hud, #stage, #note.show, .nav-back-games, .gs-corner")].filter((e) => e.offsetWidth).map(box);
      bl.style.display = "none"; const sh0 = document.documentElement.scrollHeight; bl.style.display = "";
      return { shown: true, text: bl.textContent.replace(/\s+/g, " ").trim(), size: parseFloat(getComputedStyle(bl.querySelector(".plate")).fontSize),
        b, sign, vw: document.documentElement.clientWidth, vh: innerHeight, hits: others.filter((o) => meet(b, o)).length,
        longer: sh - sh0, clicks: getComputedStyle(bl).pointerEvents };
    });
    for (const [name, opt, want] of sizes) {
      const c = await lib.newContext(browser, opt);
      const q = await lib.open(c, base, "games/dead-end/", { before: (pg) => pg.addInitScript(() => { try { localStorage.setItem("reduceMotion:dead-end", "1"); } catch (e) {} }) });
      const menu = await look(q);
      await q.keyboard.press("Enter"); await q.waitForTimeout(250);
      const run = await look(q);
      await q.waitForTimeout(700);
      const later = await look(q);
      const good = (m) => !!m && (want ? m.shown && m.text === "SAM LU ST" && m.size >= 12 && m.b.l >= 4 && m.b.r <= m.vw - 4 && m.b.t >= 0 && m.b.b <= m.vh &&
        Math.abs(m.b.r - m.sign.l) <= 6 && Math.abs((m.b.t + m.b.b) / 2 - (m.sign.t + m.sign.b) / 2) <= 6 && m.hits === 0 && m.longer === 0 && m.clicks === "none" : !m.shown);
      const still = !want || (!!run && !!later && run.shown && JSON.stringify(run.b) === JSON.stringify(later.b));
      check("dead-end, " + name + ": " + (want ? "SAM LU ST, a green street blade, stands on the sign's post beside it (menu and run), on the screen, clear of the HUD, the block and the corner buttons, the page no longer, held still with FX off"
        : "a phone's small sign carries no street blade"), good(menu) && good(run) && still, { menu, run, later });
      await c.close();
    }
  }

  // ---- moths in the firelight: three circling each fire's glow off to the
  // sides of the street, a layer of their own under everything, taking no
  // clicks, adding no scroll; on a laptop they show beside the block, clear
  // of it and of the sign. With Visual FX on they fly, on the menu and in a
  // run; a paused run holds them where they are, and they fly again on resume
  // (and after the pause card's Menu); turned off on the way they stop where
  // they are (their own clocks kept, never sent back); with FX off from the
  // start they hang still, spread round the light.
  {
    const touch = (w, h) => ({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
    const fxAt = (off) => ({ before: (pg) => pg.addInitScript((off) => { try { localStorage.setItem("reduceMotion:dead-end", off ? "1" : "0"); } catch (e) {} }, off) });
    // the layer's look, and the first moth's flight: its round's own clock and where it is
    const look = (q) => q.evaluate(() => {
      const s = document.querySelector(".moths");
      if (!s) return { missing: true };
      const cs = getComputedStyle(s), moths = [...s.querySelectorAll("span")], rounds = [...s.querySelectorAll("i")];
      const a = rounds[0] && rounds[0].getAnimations().find((x) => x.animationName === "de-round");
      const r0 = moths[0] && moths[0].getBoundingClientRect();
      const all = s.getAnimations({ subtree: true });
      return { fixed: cs.position, z: cs.zIndex, events: cs.pointerEvents, iso: getComputedStyle(document.body).isolation, fires: s.children.length, moths: moths.length,
        painted: moths.filter((m) => getComputedStyle(m).backgroundImage.startsWith('url("data:image/svg+xml')).length,
        t: a ? a.currentTime : null, x: r0 ? +(r0.left + r0.width / 2).toFixed(1) : null, y: r0 ? +(r0.top + r0.height / 2).toFixed(1) : null,
        anims: all.length, playing: all.filter((x) => x.playState === "running").length };
    });
    const after = (q, t) => q.waitForFunction((t) => { const i = document.querySelector(".moths i"), x = i && i.getAnimations()[0]; return !!x && x.currentTime > t + 400; }, t || 0, { timeout: 6000, polling: 100 }).catch(() => {});
    const moves = async (q) => {
      const a = await look(q); await after(q, a.t); const b = await look(q);
      return { a: { t: a.t, x: a.x, y: a.y }, b: { t: b.t, x: b.x, y: b.y }, playing: b.playing, moved: !a.missing && b.t > a.t + 400 && (b.x !== a.x || b.y !== a.y) && b.playing === 18 };
    };
    const still = async (q) => {
      await q.waitForFunction(() => { const s = document.querySelector(".moths"); return !!s && s.getAnimations({ subtree: true }).every((x) => x.playState !== "running" && !x.pending); }, null, { timeout: 5000 }).catch(() => {});
      const a = await look(q); await q.waitForTimeout(700); const b = await look(q);
      return { a: { t: a.t, x: a.x, y: a.y }, b: { t: b.t, x: b.x, y: b.y }, still: !a.missing && a.t === b.t && a.x === b.x && a.y === b.y && b.playing === 0 && b.anims === 18 };
    };
    for (const [label, opts, laptop] of [["1280x900", {}, true], ["1366x657", { viewport: { width: 1366, height: 657 } }, true], ["1280x600", { viewport: { width: 1280, height: 600 } }, true],
      ["1707x890", { viewport: { width: 1707, height: 890 }, deviceScaleFactor: 1.5 }, true], ["Pixel 7", devices["Pixel 7"]], ["phone 320x568", touch(320, 568)], ["sideways 844x390", touch(844, 390)]]) {
      const c = await lib.newContext(browser, opts);
      const seen = {};
      for (const off of [false, true]) {
        const q = await lib.open(c, base, "games/dead-end/", fxAt(off));
        await q.keyboard.press("Enter"); await q.waitForTimeout(250);
        const r = await look(q);
        // (nothing to scroll that wasn't there without them; a press lands on the street, never a moth;
        // on a laptop every moth shows, on the screen and clear of the block, the sign and the HUD)
        const m = await q.evaluate(() => {
          const s = document.querySelector(".moths"); if (!s) return null;
          const a = document.documentElement.scrollHeight, w = document.documentElement.scrollWidth; s.style.display = "none"; const b = document.documentElement.scrollHeight, v = document.documentElement.scrollWidth; s.style.display = "";
          const covers = ["#stage", "#hud", ".sign", "#blade", ".nav-back-games", ".gs-corner"].flatMap((k) => [...document.querySelectorAll(k)]).filter((e) => e.offsetWidth).map((e) => e.getBoundingClientRect());
          const shown = [...s.querySelectorAll("span")].filter((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && !covers.some((o) => r.left < o.right && o.left < r.right && r.top < o.bottom && o.top < r.bottom); }).length;
          const through = [...s.querySelectorAll("span")].every((e) => { const r = e.getBoundingClientRect(), h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !h || !s.contains(h); });
          return { noScroll: a === b && w === v, shown, through };
        });
        seen[off ? "off" : "on"] = Object.assign(r, m, { errs: q.errs.length });
        await q.close();
      }
      const ok = (r) => !r.missing && r.fixed === "fixed" && r.z === "-1" && r.events === "none" && r.iso === "isolate" && r.fires === 2 && r.moths === 6 && r.painted === 6 &&
        r.noScroll === true && r.through && (!laptop || r.shown === 6) && r.errs === 0;
      check("dead-end, " + label + ": moths circle the two fires' glow under everything, taking no clicks, adding no scroll" + (laptop ? ", all six showing beside the block" : "") + ", with Visual FX on and off",
        ok(seen.on) && ok(seen.off), seen);
      await c.close();
    }
    const sc = await lib.newContext(browser);
    let q = await lib.open(sc, base, "games/dead-end/", fxAt(false));
    const onMenu = await moves(q);
    await q.keyboard.press("Enter"); await q.waitForTimeout(250);
    await q.keyboard.press("ArrowLeft"); await q.waitForTimeout(300);
    const inRun = await moves(q);
    await q.keyboard.press("p");
    await q.waitForFunction(() => document.body.classList.contains("de-held"), null, { timeout: 5000 }).catch(() => {});
    const held = await still(q);
    const pausedNow = await q.evaluate(() => !!document.querySelector(".gs-pause:not([hidden]):not(.gs-dialog)"));
    // (the sign on its post holds with them: its swing's clock still across the pause)
    const signClock = () => q.evaluate(() => { const a = document.querySelector(".sign").getAnimations()[0]; return a ? { t: Math.round(a.currentTime), state: a.playState } : null; });
    const sign1 = await signClock(); await q.waitForTimeout(500); const sign2 = await signClock();
    const signHeld = !!sign1 && !!sign2 && sign1.t === sign2.t && sign2.state === "paused";
    await q.keyboard.press("p");
    await q.waitForFunction(() => !document.body.classList.contains("de-held"), null, { timeout: 5000 }).catch(() => {});
    const again = await moves(q);
    const signOn = await signClock();
    // (and leaving a paused run by the card's Menu lets them fly on the menu)
    await q.keyboard.press("p");
    await q.waitForFunction(() => document.body.classList.contains("de-held"), null, { timeout: 5000 }).catch(() => {});
    await q.evaluate(() => { const b = [...document.querySelectorAll(".gs-pause button")].find((x) => /menu/i.test(x.textContent)); if (b) b.click(); });
    await q.waitForTimeout(300);
    // (it asks first, a run under way: Quit)
    await q.evaluate(() => { const b = [...document.querySelectorAll(".gs-dialog button")].find((x) => /^\s*Quit/.test(x.textContent)); if (b) b.click(); });
    await q.waitForFunction(() => DeadEnd.ui() === "menu", null, { timeout: 5000 }).catch(() => {});
    const menuAfter = await moves(q);
    check("dead-end, Visual FX on: the moths circle the firelight, on the menu and in a run; a paused run holds them where they are (and the sign's swing with them), and they fly again on resume and after the pause card's Menu",
      onMenu.moved && inRun.moved && pausedNow && held.still && signHeld && !!signOn && signOn.state === "running" && again.moved && menuAfter.moved,
      { onMenu, inRun, pausedNow, held, sign: [sign1, sign2, signOn], again, menuAfter, ui: await q.evaluate(() => DeadEnd.ui()) });
    // FX turned off on the way: judged by a moth's own clock, read in the
    // same moment the switch is pressed (a busy machine may let it fly on a
    // little before the pause lands, but never back)
    const before = await q.evaluate(() => { const a = document.querySelector(".moths i").getAnimations()[0]; const t = a ? a.currentTime : null; document.querySelector(".rm-toggle").click(); return t; });
    const stopped = await still(q);
    await q.evaluate(() => document.querySelector(".rm-toggle").click());
    const on = await moves(q);
    check("dead-end, Visual FX turned off on the way: the moths stop where they are, no jump; on again they fly on",
      before > 300 && stopped.b.t >= before && stopped.b.t < before + 3000 && stopped.still && on.moved, { before, stopped, on });
    check("dead-end (moths): no page errors", q.errs.length === 0, q.errs);
    await q.close();
    q = await lib.open(sc, base, "games/dead-end/", fxAt(true));
    const off = await still(q);
    // (spread round the light: the six not bunched, each at its own spot on its round)
    const spread = await q.evaluate(() => [...document.querySelectorAll(".moths span")].map((m) => { const r = m.getBoundingClientRect(); return Math.round(r.left) + "," + Math.round(r.top); }));
    check("dead-end, Visual FX off: the moths hang still where they start, spread round the light", off.still && off.b.t === 0 && new Set(spread).size === 6, { off, spread });
    await q.close();
    await sc.close();
  }
};
