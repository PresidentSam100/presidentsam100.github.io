// Metazac: on the start and game-over cards Enter / Space start a game, but
// not when a focused control acts on the key itself (Space ticks a setting,
// Enter presses a button); a mouse click leaves no button focused; division
// never shows a 0 divisor; the storm button's SPACE tag hides on touch. On a
// phone (no Return key on a number pad) a Pop ✓ button answers, keeping the
// answer box focused, and the key hints name the buttons instead. P pauses,
// typed in the answer box too (it takes digits), and the card wears its
// keys (Resume P, Restart R, Menu ⌫); Esc is the way out, asking mid-run. On
// a laptop's short window the page fits whole, so play never scrolls it.
// 100 lives, a balloon that gets away costing its layers; the dart storm
// recharges in 30 s; V and M work from the answer box; the carnival's pennant.
// The map fills the window's height, sharp at its size, and the start card
// fits over it whole, never scrolling inside. Two modes, Classic and
// Layers (a sum peels a balloon a layer, pink down to red), on tickets.
const HOOK = ["  function endGame() {", "  window.__mz = { end: function () { endGame(); }, make: function () { return makeProblem(); },\n" +
  "    spawn: function () { spawnBloon(); return bloons[bloons.length - 1].ans; }, score: function () { return score; },\n" +
  "    points: function () { return typeof points === 'undefined' ? [] : points.map(function (p) { return { x: p.x, y: p.y, n: p.n, t: p.t }; }); } };\n  function endGame() {"];
// the frames by hand: requestAnimationFrame queues, __frames(n) runs n of 1/60 s
const STEPPED = () => {
  let t = 1000, q = [];
  performance.now = () => t;
  window.requestAnimationFrame = (cb) => { q.push(cb); return q.length; };
  window.__frames = (n) => { for (let i = 0; i < n; i++) { t += 1000 / 60; const run = q; q = []; run.forEach((cb) => cb(t)); } };
};

module.exports = async ({ browser, base, check, lib }) => {
  const ctx = await lib.newContext(browser);
  const open = () => lib.open(ctx, base, "games/metazac/", { before: (pg) => lib.injectScript(pg, "games/metazac/game.js", [HOOK]) });
  const screen = (p) => p.evaluate(() => ({
    start: !document.getElementById("overlay-start").classList.contains("hidden"),
    over: !document.getElementById("overlay-over").classList.contains("hidden"),
  }));

  // ---- keys on the start card
  let p = await open();
  await p.focus("#mul-on");
  await p.keyboard.press(" "); await p.waitForTimeout(100);
  const space = { checked: await p.evaluate(() => document.getElementById("mul-on").checked), screen: await screen(p) };
  check("metazac: Space on a focused setting ticks it and doesn't start a game", space.checked === false && space.screen.start, space);
  await p.reload({ waitUntil: "domcontentloaded" }); await p.waitForTimeout(300);
  await p.click("#sub-on"); await p.keyboard.press("Enter"); await p.waitForTimeout(150);
  const clicked = { sub: await p.evaluate(() => document.getElementById("sub-on").checked), screen: await screen(p) };
  check("metazac: click a setting, then Enter starts the game", clicked.sub === false && !clicked.screen.start, clicked);

  // ---- the game-over card: Enter on a focused Main Menu goes to the menu
  await p.evaluate(() => __mz.end()); await p.waitForTimeout(800);
  await p.focus("#menu-btn"); await p.keyboard.press("Enter"); await p.waitForTimeout(150);
  const menu = await screen(p);
  check("metazac: Enter on a focused Main Menu button goes to the menu, not a new game", menu.start && !menu.over, menu);

  // ---- a mouse click doesn't leave a card button focused (Tab still reaches them)
  const held = await p.evaluate(() => ["start-btn", "retry-btn", "menu-btn"].filter((id) => {
    const e = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
    document.getElementById(id).dispatchEvent(e);
    return !e.defaultPrevented;
  }));
  check("metazac: a mouse click leaves no Start / Play Again / Main Menu button focused", held.length === 0, held);

  // ---- the storm button's key tag is a hint that hides on touch
  check("metazac: the storm button's SPACE tag hides on touch (in .gs-keys)", await p.evaluate(() => !!document.querySelector("#power-btn .gs-keys .power-key")));
  check("metazac: no page errors (keys)", p.errs.length === 0, p.errs);
  await p.close();

  // ---- division with a 0 in the multiplication ranges: never "… / 0"
  p = await open();
  await p.evaluate(() => {
    ["add-on", "sub-on", "mul-on"].forEach((id) => { document.getElementById(id).checked = false; });
    document.getElementById("div-on").checked = true;
    [["mul-min1", 0], ["mul-max1", 0], ["mul-min2", 0], ["mul-max2", 3]].forEach(([id, v]) => { document.getElementById(id).value = v; });
  });
  await p.click("#start-btn"); await p.waitForTimeout(100);
  const bad = await p.evaluate(() => {
    const out = [];
    for (let i = 0; i < 200; i++) {
      const q = __mz.make(), m = /^(\d+) \/ (\d+)$/.exec(q.text);
      if (!m || +m[2] === 0 || +m[1] / +m[2] !== q.ans) out.push(q.text + " = " + q.ans);
    }
    return out;
  });
  check("metazac: division never divides by 0, even with 0 in the multiplication ranges", bad.length === 0, bad.slice(0, 5));
  check("metazac: no page errors (division)", p.errs.length === 0, p.errs);
  await p.close();

  // ---- key hints and the Pop ✓ button: keys on a desktop, buttons on a phone
  const { devices } = require("@playwright/test");
  const shows = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); return e ? getComputedStyle(e).display !== "none" : null; }, sel);
  const hints = async (p) => ({
    pop: await shows(p, "#pop-btn"),
    hintKeys: await shows(p, ".hint .gs-keys"), hintTouch: await shows(p, ".hint .gs-touch"),
    noteKeys: await shows(p, ".power-note .gs-keys"), noteTouch: await shows(p, ".power-note .gs-touch"),
  });
  p = await open();
  const desk = await hints(p);
  check("metazac, desktop: the hints name Enter and Space, and there's no Pop button",
    desk.pop === false && desk.hintKeys && desk.hintTouch === false && desk.noteKeys && desk.noteTouch === false, desk);
  await p.close();

  const phone = await lib.newContext(browser, devices["Pixel 7"]);
  p = await lib.open(phone, base, "games/metazac/", { before: (pg) => lib.injectScript(pg, "games/metazac/game.js", [HOOK]) });
  const ph = await hints(p);
  check("metazac, phone: the hints name the Pop and dart buttons, not keys, and the Pop button shows",
    ph.pop === true && ph.hintKeys === false && ph.hintTouch && ph.noteKeys === false && ph.noteTouch, ph);
  await p.tap("#start-btn"); await p.waitForTimeout(200);
  const ans = await p.evaluate(() => __mz.spawn());
  await p.locator("#answer").fill(String(ans));
  await p.tap("#pop-btn"); await p.waitForTimeout(100);
  const right = await p.evaluate(() => ({ score: __mz.score(), value: document.getElementById("answer").value, focused: document.activeElement && document.activeElement.id }));
  await p.locator("#answer").fill("987654");
  await p.tap("#pop-btn"); await p.waitForTimeout(50);
  const wrong = await p.evaluate(() => ({ red: document.getElementById("answer").classList.contains("wrong"), value: document.getElementById("answer").value, focused: document.activeElement && document.activeElement.id }));
  check("metazac, phone: Pop ✓ answers like Enter (pops a match, flags a miss) and keeps the answer box focused",
    right.score > 0 && right.value === "" && right.focused === "answer" && wrong.red && wrong.value === "" && wrong.focused === "answer", { right, wrong });
  check("metazac, phone: no page errors", p.errs.length === 0, p.errs);
  await p.close();
  await phone.close();

  // ---- P pauses (from the answer box: it takes digits, so P is nobody's
  // letter), the card wearing each button's key; P resumes, the box back in
  // hand; Esc mid-run asks "Leave this game?", the run paused under the box
  {
    const q = await open();
    await q.click("#start-btn"); await q.waitForTimeout(400);
    await q.evaluate(() => __mz.spawn());
    await q.keyboard.type("1"); await q.keyboard.press("p"); await q.waitForTimeout(150);
    const paused = await q.evaluate(() => { const c = document.querySelector(".gs-pause:not(.gs-dialog)"); return { up: !!c && !c.hidden, btns: c ? [...c.querySelectorAll("button")].filter((b) => !b.hidden).map((b) => b.textContent.replace(/\s+/g, " ").trim()).join(" | ") : "", box: document.getElementById("answer").value, shut: document.getElementById("answer").disabled }; });
    await q.keyboard.press("p"); await q.waitForTimeout(150);
    const back = await q.evaluate(() => ({ up: !document.querySelector(".gs-pause:not(.gs-dialog)").hidden, box: document.getElementById("answer").value, focused: document.activeElement.id }));
    await q.evaluate(() => { __mz.spawn(); });
    await q.keyboard.press("Escape"); await q.waitForSelector(".gs-dialog", { timeout: 5000 }).catch(() => {});
    const asked = await q.evaluate(() => ({ dlg: (document.querySelector(".gs-dialog h2") || {}).textContent || null, under: !document.querySelector(".gs-pause:not(.gs-dialog)").hidden }));
    await q.keyboard.press("Enter"); await q.waitForFunction(() => !document.querySelector(".gs-dialog"), null, { timeout: 5000 }).catch(() => {});   // (Keep playing: Enter sends answers here, so it mustn't leave)
    check("metazac: P pauses from the answer box (no p typed), the card wearing Resume P, Restart R, Menu ⌫; P resumes with the box in hand; Esc mid-run asks 'Leave this game?' with the run paused under it",
      paused.up && /Resume P \| .*Restart R \| .*Menu ⌫$/.test(paused.btns) && paused.box === "1" && paused.shut && !back.up && back.box === "1" && back.focused === "answer" &&
      asked.dlg === "Leave this game?" && asked.under && q.leaves === 0, { paused, back, asked, leaves: q.leaves });
    check("metazac (P pauses): no page errors", q.errs.length === 0, q.errs);
    await q.close();
  }

  // ---- a popped balloon's points (+1 to +5) show small over its burst once
  // the dart lands: the number it scored, white, rising as it fades with
  // Visual FX on; with it off the same number in the same place, only
  // fading; gone in 0.8 s; a pause holds it
  for (const off of [false, true]) {
    const q = await lib.open(ctx, base, "games/metazac/", { before: async (pg) => {
      await pg.addInitScript(STEPPED); await pg.addInitScript((o) => localStorage.setItem("reduceMotion:metazac", o ? "1" : "0"), off);
      await lib.injectScript(pg, "games/metazac/game.js", [HOOK]);
    } });
    await q.evaluate(() => __frames(2));
    await q.click("#start-btn");
    const ans = await q.evaluate(() => { __frames(2); return __mz.spawn(); });
    await q.evaluate(() => __frames(150));   // (well along the track, clear of the start and the bunting)
    await q.locator("#answer").fill(String(ans));
    const before = await q.evaluate(() => __mz.score());
    await q.keyboard.press("Enter");
    const r = await q.evaluate(() => {
      const cv = document.getElementById("game"), g = cv.getContext("2d"), k = cv.width / 900, out = { frames: [] };
      const p0 = __mz.points()[0];
      // (pure white pixels round the number, and their middle: the burst is cream, the number white)
      const white = (p) => {
        const x0 = Math.round((p.x - 24) * k), y0 = Math.round((p.y - 40) * k), d = g.getImageData(x0, y0, Math.round(48 * k), Math.round(56 * k)).data, w = Math.round(48 * k);
        let n = 0, sy = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 248 && d[i + 1] > 248 && d[i + 2] > 248) { n++; sy += Math.floor(i / 4 / w); }
        return { n, y: n ? +(y0 / k + sy / n / k).toFixed(1) : null };
      };
      out.made = p0 ? { n: p0.n, t: +p0.t.toFixed(3), count: __mz.points().length } : null;
      if (!p0) return out;
      __frames(3); out.waiting = { t: +__mz.points()[0].t.toFixed(3), ink: white(p0).n };
      __frames(4); out.shown = Object.assign({ t: +__mz.points()[0].t.toFixed(3) }, white(p0));
      __frames(20); out.later = Object.assign({ t: +__mz.points()[0].t.toFixed(3) }, white(p0));
      // a pause holds it
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "p", code: "KeyP", bubbles: true }));
      __frames(60); out.paused = +__mz.points()[0].t.toFixed(3);
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "p", code: "KeyP", bubbles: true }));
      __frames(1); out.resumed = +__mz.points()[0].t.toFixed(3);
      __frames(14); out.fading = white(p0);
      __frames(20); out.gone = { count: __mz.points().length, ink: white(p0).n };
      return out;
    });
    r.scored = (await q.evaluate(() => __mz.score())) - before;
    // (popped the moment it comes in at the start, still off the map's left edge: its points on the map)
    const a2 = await q.evaluate(() => __mz.spawn());
    await q.locator("#answer").fill(String(a2)); await q.keyboard.press("Enter");
    r.edge = await q.evaluate(() => { const p = __mz.points().pop(); return p ? p.x : null; });
    const fx = off ? "Visual FX off" : "Visual FX on";
    check(`metazac, ${fx}: a popped balloon's points show over its burst once the dart lands (not before), the number it scored, in white`,
      !!r.made && r.made.count === 1 && r.made.n === r.scored && r.scored >= 1 && r.made.t < 0 && r.waiting.ink <= r.gone.ink + 3 && r.shown.n > r.gone.ink + 6, r);
    check(`metazac, ${fx}: the points ` + (off ? "stay in one place, only fading" : "rise as they fade") + ", a pause holds them, and they're gone in 0.8 s",
      !!r.made && (off ? Math.abs(r.later.y - r.shown.y) < 1 : r.shown.y - r.later.y > 6) && r.fading.n < r.later.n &&
      r.paused === r.later.t && Math.abs(r.resumed - r.paused - 1 / 60) < 0.001 && r.gone.count === 0, r);
    check(`metazac, ${fx}: a balloon popped as it comes in at the start (half off the map) shows its points on the map`, r.edge === 18, { edge: r.edge });
    check(`metazac (points, ${fx}): no page errors`, q.errs.length === 0, q.errs);
    await q.close();
  }

  // ---- a laptop's short window (the stacked page is 953 px tall): the map
  // stands beside a column with the sign, stats and answer box, so the whole
  // page fits the window. Starting a game (the answer box takes the focus), a
  // wrong answer, a pause and a dart storm never scroll it; the start card
  // fits whole (over the map, or on a small map over the whole window);
  // nothing is under the corner buttons. So too a narrow short window and a
  // touch screen on its side, down to an iPhone SE's (t: touch).
  for (const [w, h, t] of [[1366, 657], [1280, 600], [1024, 600], [800, 600], [1024, 768, 1], [844, 390, 1], [667, 375, 1]]) {
    const c = await lib.newContext(browser, Object.assign({ viewport: { width: w, height: h } }, t ? { hasTouch: true, isMobile: true } : {}));
    const q = await lib.open(c, base, "games/metazac/", { before: (pg) => lib.injectScript(pg, "games/metazac/game.js", [HOOK]) });
    const at = () => q.evaluate(() => ({ y: Math.round(scrollY), tall: document.documentElement.scrollHeight - innerHeight, wide: document.documentElement.scrollWidth - innerWidth }));
    const menu = await q.evaluate(() => {
      const box = (e) => e.getBoundingClientRect(), o = document.getElementById("overlay-start");
      const corner = [...document.querySelectorAll(".nav-back-games, .gs-corner > *")].filter((e) => e.getClientRects().length).map(box);
      const parts = ["#game", ".title", ".stats", "#answer", "#power-btn"].map((s) => document.querySelector(s)).map(box);
      const meet = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      return { cardScroll: o.scrollHeight - o.clientHeight, under: parts.filter((p) => corner.some((k) => meet(p, k))).length, map: Math.round(box(document.getElementById("game")).width) };
    });
    const steps = { menu: await at() };
    if (t) await q.evaluate(() => document.getElementById("start-btn").click()); else await q.keyboard.press("Enter");
    await q.waitForTimeout(400);
    steps.start = await at();
    await q.evaluate(() => __mz.spawn());
    await q.keyboard.type("99999"); await q.keyboard.press("Enter"); await q.waitForTimeout(150);
    steps.wrong = await at();
    await q.keyboard.press("p"); await q.waitForTimeout(150); await q.keyboard.press("p"); await q.waitForTimeout(150);
    steps.resumed = await at();
    await q.keyboard.press(" "); await q.waitForTimeout(300);
    steps.storm = await at();
    const focused = await q.evaluate(() => document.activeElement.id);
    const what = "metazac, a " + w + " x " + h + (t ? " touch screen" : " window");
    check(what + ": the whole page fits, and starting a game, a wrong answer, a pause and a dart storm never scroll it",
      Object.values(steps).every((s) => s.y === 0 && s.tall <= 0 && s.wide <= 0) && focused === "answer", { steps, focused });
    check(what + ": the start card fits whole, and nothing is under the corner buttons",
      menu.cardScroll <= 0 && menu.under === 0 && menu.map >= 400, menu);
    check(what + ": no page errors", q.errs.length === 0, q.errs);
    await c.close();
  }

  // ---- an upright phone's start card: each sum's two ranges on one line,
  // the boxes whole on the card, and a three digit number whole in its box
  const lines = {};
  for (const [w, h] of [[320, 568], [360, 640], [390, 664], [430, 932]]) {
    const c = await lib.newContext(browser, { viewport: { width: w, height: h }, hasTouch: true, isMobile: true });
    const q = await lib.open(c, base, "games/metazac/");
    lines[w] = await q.evaluate(() => [...document.querySelectorAll(".opt .range")].map((rg) => {
      const ins = [...rg.querySelectorAll("input")], box = rg.closest(".settings").getBoundingClientRect();
      const rows = new Set(ins.map((i) => Math.round(i.getBoundingClientRect().top))).size;
      const inside = ins.every((i) => { const r = i.getBoundingClientRect(); return r.left >= box.left && r.right <= box.right; });
      const whole = ins.every((i) => { const v = i.value; i.value = "100"; const ok = i.scrollWidth <= i.clientWidth + 1; i.value = v; return ok; });
      return { rows, inside, whole };
    }));
    await c.close();
  }
  check("metazac, phones 320 to 430 px: each sum's two ranges stay on one line, on the card, a three digit number whole in each box",
    Object.values(lines).every((l) => l.length === 2 && l.every((r) => r.rows === 1 && r.inside && r.whole)), lines);

  // ---- lives: 100 to start, shown as a number; a balloon that gets away
  // costs its layers as in Bloons (red 1, blue 2, green 3, yellow 4, pink 5);
  // at 0 the game is over and the count stays at 0. The dart storm recharges
  // in 30 s on the game's clock: a pause doesn't run it down.
  const HOOK2 = ["  function powerReady() {", "  window.__mz2 = { lives: function () { return lives; }, cd: function () { return power.cd; }, state: function () { return state; },\n" +
    "    leak: function (color) { spawnBloon(); var b = bloons[bloons.length - 1]; b.color = color; b.speed = COLORS[color].speed; b.dist = TOTAL - 0.01; } };\n  function powerReady() {"];
  {
    const c = await lib.newContext(browser);
    const q = await lib.open(c, base, "games/metazac/", { before: async (pg) => { await pg.addInitScript(STEPPED); await lib.injectScript(pg, "games/metazac/game.js", [HOOK, HOOK2]); } });
    const r = await q.evaluate(() => {
      const hud = () => document.getElementById("lives-val").textContent;
      __frames(2); document.getElementById("start-btn").click(); __frames(2);
      const out = { start: [__mz2.lives(), hud()], steps: [] };
      for (const color of ["red", "blue", "green", "yellow", "pink"]) { __mz2.leak(color); __frames(2); out.steps.push(color + " " + __mz2.lives() + " " + hud()); }
      let n = 0;
      while (__mz2.state() === "playing" && n < 40) { __mz2.leak("pink"); __frames(2); n++; }
      out.end = [__mz2.state(), __mz2.lives(), hud(), n];
      out.how = document.querySelector("#overlay-start .board > p").textContent.replace(/\s+/g, " ");
      return out;
    });
    check("metazac: 100 lives to start, a number on the panel; a balloon that gets away costs red 1, blue 2, green 3, yellow 4, pink 5; the game ends at 0 and the panel shows 0; How to play says so",
      r.start[0] === 100 && r.start[1] === "100" && r.steps.join() === "red 99 99,blue 97 97,green 94 94,yellow 90 90,pink 85 85" &&
      r.end[0] === "over" && r.end[1] === 0 && r.end[2] === "0" && r.end[3] === 17 && /100 lives/.test(r.how) && /1 \(red\) to 5 \(pink\)/.test(r.how), r);
    check("metazac (lives): no page errors", q.errs.length === 0, q.errs);
    await c.close();
  }
  {
    const c = await lib.newContext(browser);
    const q = await lib.open(c, base, "games/metazac/", { before: async (pg) => { await pg.addInitScript(STEPPED); await lib.injectScript(pg, "games/metazac/game.js", [HOOK, HOOK2]); } });
    await q.evaluate(() => { __frames(2); document.getElementById("start-btn").click(); __frames(2); });
    await q.keyboard.press(" ");
    const r = await q.evaluate(() => {
      const face = () => document.getElementById("power-num").textContent;
      __frames(3);
      const out = { fired: [+__mz2.cd().toFixed(2), face()] };
      return out;
    });
    await q.keyboard.press("p");
    r.paused = await q.evaluate(() => { __frames(180); return [+__mz2.cd().toFixed(2), document.getElementById("power-num").textContent]; });
    await q.keyboard.press("p");
    r.resumed = await q.evaluate(() => { __frames(60); return [+__mz2.cd().toFixed(2), document.getElementById("power-num").textContent]; });
    r.note = await q.evaluate(() => document.querySelector(".power-note").textContent.replace(/\s+/g, " "));
    check("metazac: the dart storm recharges in 30 s (the button counts 30s down), held while paused (3 s paused: still 30s), and How to play says 30 seconds",
      r.fired[0] > 29.9 && r.fired[0] <= 30 && r.fired[1] === "30s" && r.paused[0] === r.fired[0] && r.paused[1] === "30s" &&
      r.resumed[0] > 28.9 && r.resumed[0] < 29.1 && r.resumed[1] === "29s" && /recharges in 30 seconds/.test(r.note), r);
    check("metazac (storm): no page errors", q.errs.length === 0, q.errs);
    await c.close();
  }

  // ---- V and M (and ] and [) toggle Visual FX and sound everywhere: on the
  // start card, in its number boxes, in play with the answer box focused
  // (nothing typed into it) and while paused; the corner buttons name them
  {
    const c = await lib.newContext(browser);
    const q = await lib.open(c, base, "games/metazac/");
    const st = () => q.evaluate(() => ({ fx: RM_ON(), mute: MUTE_ON(), box: document.getElementById("answer").value }));
    const flips = async () => {
      const out = [];
      for (const k of ["v", "m", "]", "["]) { const a = await st(); await q.keyboard.press(k); const b = await st(); if ((k === "v" || k === "]" ? a.fx === b.fx : a.mute === b.mute) || b.box !== a.box) out.push(k); }
      return out;
    };
    const bad = {};
    bad.menu = await flips();
    await q.click("#add-max1"); bad.numberBox = await flips();
    await q.evaluate(() => document.activeElement.blur());
    await q.evaluate(() => document.getElementById("start-btn").click()); await q.waitForTimeout(300);
    await q.keyboard.type("5");
    bad.play = await flips();
    const typed = await q.evaluate(() => ({ box: document.getElementById("answer").value, focus: document.activeElement.id }));
    await q.keyboard.press("p"); await q.waitForTimeout(150); bad.paused = await flips();
    const titles = await q.evaluate(() => [document.querySelector(".rm-toggle").title, document.querySelector(".mute-toggle").title]);
    check("metazac: V / ] toggle Visual FX and M / [ sound on the start card, in its number boxes, in play from the answer box (5 kept, no letter typed) and while paused; the corner buttons name the keys",
      Object.values(bad).every((x) => !x.length) && typed.box === "5" && typed.focus === "answer" && /V or \]$/.test(titles[0]) && /M or \[$/.test(titles[1]), { bad, typed, titles });
    check("metazac (V and M): no page errors", q.errs.length === 0, q.errs);
    await c.close();
  }

  // ---- the carnival's pennant, "SAM LU'S CARNIVAL", flies from a pole
  // beside the marquee sign, or where the sign's line has no room, at the
  // foot of the side column; on the first screen and in play, inside the
  // window, both lines on the flag, on nothing else (the sign, the subtitle,
  // the stats, the map, the answer box and its buttons, the hint, the corner
  // buttons); no "made by" line
  {
    const T = { hasTouch: true, isMobile: true };
    const SIZES = [[1280, 900], [1366, 657], [1280, 600], [1024, 600], [390, 664, T], [360, 640, T], [320, 568, T], [375, 553, T], [667, 375, T], [844, 390, T]];
    const bad = {}, seen = {}, errs = [];
    for (const [w, h, t] of SIZES) {
      const c = await lib.newContext(browser, Object.assign({ viewport: { width: w, height: h } }, t || {}));
      const q = await lib.open(c, base, "games/metazac/");
      for (const when of ["menu", "play"]) {
        if (when === "play") { await q.evaluate(() => document.getElementById("start-btn").click()); await q.waitForTimeout(400); }
        const m = await q.evaluate(() => {
          const pen = document.getElementById("pennant");
          const made = [...document.querySelectorAll("body *")].filter((e) => !e.children.length && /made by/i.test(e.textContent)).length;
          if (!pen) return { none: true, made };
          const R = (e) => e.getBoundingClientRect(), r = R(pen), flag = R(pen.querySelector(".flag")), foot = pen.classList.contains("foot");
          // (with its pole and the ball on top)
          const box = { l: r.left - 3, r: r.right + 2, t: r.top - 15, b: foot ? r.bottom : r.bottom + 7 };
          const meet = (q) => q.width && q.height && q.left < box.r && q.right > box.l && q.top < box.b && q.bottom > box.t;
          const on = [];
          for (const s of [".title", ".subtitle", ".stats", "#game", ".answer-line", ".hint", ".nav-back-games", ".gs-corner > *"])
            for (const e of document.querySelectorAll(s)) if (e.getClientRects().length && meet(R(e))) on.push(s);
          const lines = [...pen.querySelectorAll(".flag b")].map(R);
          return { text: pen.textContent.replace(/\s+/g, " ").trim(), foot, made, on,
            inside: box.l >= 0 && box.r <= innerWidth && box.t >= 0 && box.b <= innerHeight,
            onFlag: lines.length === 2 && lines.every((x) => x.left >= flag.left && x.right <= flag.right && x.top >= flag.top - 1 && x.bottom <= flag.bottom + 1) };
        });
        const key = w + "x" + h + " " + when;
        seen[key] = m.none ? "none" : m.foot ? "foot" : "beside the sign";
        if (m.none || m.made || m.text !== "SAM LU’S CARNIVAL" || !m.inside || m.on.length || !m.onFlag) bad[key] = m;
      }
      errs.push(...q.errs);
      await c.close();
    }
    check("metazac: \"SAM LU'S CARNIVAL\" flies on a pennant beside the sign (or at the column's foot), on the first screen and in play, inside the window, on nothing else; no \"made by\" line (laptops 1280x900, 1366x657, 1280x600, 1024x600; phones 320 to 390 and on their side)",
      Object.keys(bad).length === 0, Object.keys(bad).length ? bad : seen);
    check("metazac (pennant): no page errors", errs.length === 0, errs);
  }

  // ---- the pennant ripples with Visual FX on (now and then, from the pole),
  // holds still while paused, and stays still with Visual FX off
  {
    const flutter = {};
    for (const off of [false, true]) {
      const c = await lib.newContext(browser);
      const q = await lib.open(c, base, "games/metazac/", { before: async (pg) => { if (off) await pg.addInitScript(() => { try { localStorage.setItem("reduceMotion:metazac", "1"); } catch (e) {} }); } });
      const look = () => q.evaluate(() => { const f = document.querySelector("#pennant .flag"); if (!f) return {}; const cs = getComputedStyle(f); return { name: cs.animationName, state: cs.animationPlayState }; });
      const r = { menu: await look() };
      await q.evaluate(() => document.getElementById("start-btn").click()); await q.waitForTimeout(300);
      await q.keyboard.press("p"); await q.waitForTimeout(150);
      r.paused = await look();
      await q.keyboard.press("p"); await q.waitForTimeout(150);
      r.resumed = await look();
      // (the ripple itself: the flag at 74% of its turn is skewed, at rest at the start)
      r.shape = await q.evaluate(() => {
        const f = document.querySelector("#pennant .flag"), a = f && f.getAnimations()[0];
        if (!f) return null;
        if (!a) return getComputedStyle(f).transform;
        const at = (k) => { a.currentTime = k * 3600; return getComputedStyle(f).transform; };
        return [at(0.3), at(0.74)];
      });
      flutter[off ? "off" : "on"] = r;
      await c.close();
    }
    const on = flutter.on, off = flutter.off;
    check("metazac: with Visual FX on the pennant ripples now and then (still at rest, skewed partway through its turn), held still while paused; with it off it stays still",
      on.menu.name === "mzPennant" && on.menu.state === "running" && on.paused.state === "paused" && on.resumed.state === "running" &&
      Array.isArray(on.shape) && on.shape[0] === "none" && on.shape[1] !== "none" &&
      off.menu.name === "none" && off.paused.name === "none" && off.shape === "none", flutter);
  }

  // ---- the map fills the window's height (on a laptop or a monitor it grows
  // past the 900 x 600 it's drawn in, once its cap, so a big screen's map was
  // a small one in the middle), with as many pixels as the screen shows it
  // with; and the start card fits whole over it (or over the window, a small
  // map's): it never scrolls inside (it did by 20 px over a full-size map).
  // The page itself never scrolls (it did by 12 px on a small Android on its
  // side, 640 x 360), and the card never lies under the corner buttons.
  {
    const T = { hasTouch: true, isMobile: true };
    // [width, height, touch, pixel density, the map as tall as the window lets it]
    const SIZES = [[1707, 890, null, 1.5, true], [1920, 940, null, 1, true], [1920, 1040, null, 1, true], [2560, 1300, null, 1, true],
      [1536, 730, null, 1.25, true], [1440, 780, null, 1, true], [1366, 657, null, 1, true], [1280, 600, null, 1.5, true],
      [1280, 720], [1280, 900], [1024, 768], [1024, 600], [800, 600], [844, 390, T, 2.6], [667, 375, T, 2], [740, 360, T, 2.6], [640, 360, T, 2]];
    const bad = {}, seen = {}, errs = [];
    for (const [w, h, t, dpr, tall] of SIZES) {
      const c = await lib.newContext(browser, Object.assign({ viewport: { width: w, height: h }, deviceScaleFactor: dpr || 1 }, t || {}));
      const q = await lib.open(c, base, "games/metazac/");
      // (each mode's card: Layers' words run longer)
      for (const mode of ["classic", "layers"]) {
        if (mode === "layers") { await q.evaluate(() => { const b = document.getElementById("mode-layers"); if (b) b.click(); }); await q.waitForTimeout(100); }
        const m = await q.evaluate(() => {
          const R = (e) => e.getBoundingClientRect(), o = document.getElementById("overlay-start"), cv = document.getElementById("game");
          const map = R(cv), card = R(o.querySelector(".board")), fixed = getComputedStyle(o).position === "fixed";
          const under = [...document.querySelectorAll(".nav-back-games, .gs-corner > *")].filter((e) => { const r = R(e); return r.width && r.left < card.right && r.right > card.left && r.top < card.bottom && r.bottom > card.top; }).length;
          const room = fixed ? { top: 0, bottom: innerHeight } : map;
          return { map: Math.round(map.width) + "x" + Math.round(map.height), below: Math.round(innerHeight - map.bottom), scroll: o.scrollHeight - o.clientHeight,
            inside: card.top >= room.top - 1 && card.bottom <= room.bottom + 1, over: fixed ? "window" : "map",
            sharp: +(cv.width / (cv.clientWidth * devicePixelRatio)).toFixed(2), page: document.documentElement.scrollHeight - innerHeight, under };
        });
        const key = w + "x" + h + " " + mode;
        seen[key] = m;
        if (m.scroll > 1 || !m.inside || m.page > 0 || m.under || Math.abs(m.sharp - 1) > 0.03 || (tall && m.below > 17)) bad[key] = m;
      }
      errs.push(...q.errs);
      await c.close();
    }
    check("metazac: the map fills the window's height on a laptop or a monitor (1707x890 at 150%, 1920x940, 1920x1040, 2560x1300, 1536x730, 1440x780, 1366x657, 1280x600), drawn sharp at its size; the start card fits whole over it (or the window), below the corner buttons, and never scrolls; the page doesn't scroll (also 1280x720, 1280x900, 1024x768, 1024x600, 800x600, phones on their side down to 640x360)",
      Object.keys(bad).length === 0, Object.keys(bad).length ? bad : seen);
    check("metazac (map size): no page errors", errs.length === 0, errs);
  }

  // ---- two modes, on tickets on the start card: Classic (a sum pops a
  // balloon) and Layers (a sum peels it a layer, pink to yellow, green, blue
  // and red, each slower, then it pops), C and L, the one picked remembered,
  // each with its own best in the Best box. In Layers each colour's sums
  // come from its fifth of the card's ranges (red the bottom, pink the top),
  // a balloon that gets away costs the layers it has left, a storm's dart
  // peels one layer, and balloons come further apart (by the layers a
  // balloon has on average by now)
  {
    const HOOK3 = ["  function endGame() {", "  window.__lz = { make: function (t) { return makeProblem(t); },\n" +
      "    gap: function (t) { var g = gameTime; gameTime = t; var r = spawnGap(); gameTime = g; return r; },\n" +
      "    spawnAs: function (c) { spawnBloon(); var b = bloons[bloons.length - 1]; b.color = c; b.speed = COLORS[c].speed; var p = freshProblem(mode === 'layers' ? TIER[c] : null, b); b.ans = p.ans; b.text = p.text; return b.ans; },\n" +
      "    live: function () { return bloons.filter(function (b) { return !b.popping; }).map(function (b) { return { color: b.color, ans: b.ans, text: b.text, speed: b.speed }; }); },\n" +
      "    bursts: function () { return bursts.length; }, score: function () { return score; }, lives: function () { return lives; },\n" +
      "    toExit: function () { bloons.forEach(function (b) { if (!b.popping) b.dist = TOTAL - 1; }); }, hold: function () { spawnTimer = 1e9; } };\n  function endGame() {"];
    // [low, high] of a colour's fifth of a range (tier 0 red .. 4 pink)
    const fifth = (mn, mx, t) => { const n = mx - mn + 1, lo = Math.min(mx, mn + Math.floor(n * t / 5)); return [lo, Math.max(lo, Math.min(mx, mn + Math.ceil(n * (t + 1) / 5) - 1))]; };
    const inB = (v, b) => v >= b[0] && v <= b[1];
    // is a sum (the card's default ranges) drawn from tier t's fifths?
    const fits = (text, ans, t) => {
      const A = fifth(2, 100, t), M1 = fifth(2, 12, t), M2 = fifth(2, 100, t);
      let m;
      if ((m = /^(\d+) \+ (\d+)$/.exec(text))) return inB(+m[1], A) && inB(+m[2], A);
      if ((m = /^(\d+) − (\d+)$/.exec(text))) return inB(+m[2], A) && inB(ans, A);
      if ((m = /^(\d+) × (\d+)$/.exec(text))) return inB(+m[1], M1) && inB(+m[2], M2);
      if ((m = /^(\d+) \/ (\d+)$/.exec(text))) return (inB(+m[2], M1) && inB(ans, M2)) || (inB(+m[2], M2) && inB(ans, M1));
      return false;
    };
    const c = await lib.newContext(browser);
    const q = await lib.open(c, base, "games/metazac/", { before: async (pg) => {
      await pg.addInitScript(STEPPED);
      await pg.addInitScript(() => { try { if (!sessionStorage.getItem("__lz_seeded")) { sessionStorage.setItem("__lz_seeded", "1"); localStorage.setItem("metazac_best", "50"); localStorage.setItem("metazac_best_layers", "7"); } } catch (e) {} });
      await lib.injectScript(pg, "games/metazac/game.js", [HOOK3]);
    } });
    const menu = () => q.evaluate(() => ({ classic: document.getElementById("mode-classic").getAttribute("aria-pressed"), layers: document.getElementById("mode-layers").getAttribute("aria-pressed"),
      best: document.getElementById("best-val").textContent, cls: document.documentElement.classList.contains("mz-layers"),
      how: document.querySelector("#overlay-start .board > p:not(.power-note)").innerText.replace(/\s+/g, " "), focus: document.activeElement && document.activeElement.id,
      caps: [document.getElementById("mode-classic").getAttribute("data-gs-key"), document.getElementById("mode-layers").getAttribute("data-gs-key")] }));
    const r = { first: await menu() };
    await q.click("#mode-layers"); r.clicked = await menu();
    await q.keyboard.press("c"); r.c = await menu();
    await q.keyboard.press("l"); r.l = await menu();
    await q.reload({ waitUntil: "domcontentloaded" }); await q.waitForSelector(".mute-toggle"); await q.waitForTimeout(300);
    r.reloaded = await menu();
    check("metazac: the start card's tickets pick Classic (the first time) or Layers, by a click or C and L (keycaps on them), the card's words and the Best box following (each mode's own best: 50 and 7), the click leaving no ticket focused; the mode picked is there again next time",
      r.first.classic === "true" && r.first.layers === "false" && r.first.best === "50" && !r.first.cls && /pop the closest/.test(r.first.how) && !/peel/.test(r.first.how) &&
      r.clicked.layers === "true" && r.clicked.classic === "false" && r.clicked.best === "7" && r.clicked.cls && /peels the closest/.test(r.clicked.how) && r.clicked.focus !== "mode-layers" &&
      r.c.classic === "true" && r.c.best === "50" && r.l.layers === "true" && r.l.best === "7" && /^c$/i.test(r.first.caps[0]) && /^l$/i.test(r.first.caps[1]) &&
      r.reloaded.layers === "true" && r.reloaded.best === "7", r);

    // each colour's sums from its fifth of the ranges; Classic's from the whole
    const sums = await q.evaluate(() => { const out = {}; for (const t of [0, 2, 4, "all"]) { out[t] = []; for (let i = 0; i < 300; i++) out[t].push(__lz.make(t === "all" ? undefined : t)); } return out; });
    const offBand = [0, 2, 4].map((t) => sums[t].filter((s) => !fits(s.text, s.ans, t)).slice(0, 3));
    const wide = sums.all.filter((s) => !fits(s.text, s.ans, 0)).length > 50 && sums.all.filter((s) => !fits(s.text, s.ans, 4)).length > 50;
    check("metazac (Layers): each colour's sums come from its fifth of the card's ranges (red 2 to 21 plus 2 to 21, 2 to 4 times 2 to 21; pink 81 to 100, 10 to 12 times 81 to 100), Classic's from the whole ranges",
      offBand.every((x) => !x.length) && wide, { offBand, wide });

    // a pink peeled down to red and popped: a colour down and slower each
    // time, a new sum from that colour's fifth, its points each time, a burst
    // left where the dart hit; the best saved for Layers only
    await q.keyboard.press("Enter"); await q.evaluate(() => { __lz.hold(); __frames(2); });
    let ans = await q.evaluate(() => __lz.spawnAs("pink"));
    await q.evaluate(() => __frames(30));
    const steps = [];
    for (let i = 0; i < 5; i++) {
      await q.keyboard.type(String(ans)); await q.keyboard.press("Enter");
      const s = await q.evaluate(() => { __frames(2); return { live: __lz.live(), score: __lz.score(), bursts: __lz.bursts() }; });
      steps.push(s);
      if (s.live.length) ans = s.live[0].ans;
    }
    const COL = [["yellow", 160, 3], ["green", 125, 2], ["blue", 95, 1], ["red", 70, 0]];
    const peeled = COL.every(([col, sp, t], i) => steps[i].live.length === 1 && steps[i].live[0].color === col && steps[i].live[0].speed === sp && fits(steps[i].live[0].text, steps[i].live[0].ans, t)) &&
      steps[0].bursts === 1 && steps[4].live.length === 0 && steps.map((s) => s.score).join() === "5,9,12,14,15";
    const bests = await q.evaluate(() => [localStorage.getItem("metazac_best"), localStorage.getItem("metazac_best_layers"), document.getElementById("best-val").textContent]);
    check("metazac (Layers): a pink takes five answers: each peels it a colour down (yellow, green, blue, red), slower, with a new sum from that colour's fifth, for that colour's points (5, 4, 3, 2, 1: 15), a burst left where the dart hit; then it pops. The best is saved for Layers alone",
      peeled && bests[0] === "50" && bests[1] === "15" && bests[2] === "15", { steps, bests });

    // one that gets away costs the layers it has left; a storm's dart peels a layer
    const esc = await q.evaluate(() => { __lz.spawnAs("yellow"); __frames(2); const l0 = __lz.lives(); __lz.toExit(); __frames(3); return [l0, __lz.lives()]; });
    const storm = await q.evaluate(() => { __lz.spawnAs("pink"); __frames(2); return __lz.score(); });
    await q.keyboard.press(" ");
    const after = await q.evaluate(() => { __frames(90); return { live: __lz.live().length, score: __lz.score() }; });
    check("metazac (Layers): a yellow that gets away costs 4 lives; a dart storm's five darts peel a lone pink layer by layer till it pops (15 points)",
      esc[1] === esc[0] - 4 && after.live === 0 && after.score === storm + 15, { esc, storm, after });

    // balloons come further apart in Layers; Classic's sums pop at once
    const gaps = await q.evaluate(() => [+__lz.gap(0).toFixed(3), +__lz.gap(70).toFixed(3)]);
    await q.evaluate(() => { localStorage.setItem("metazac_mode", "classic"); });
    await q.reload({ waitUntil: "domcontentloaded" }); await q.waitForSelector(".mute-toggle"); await q.waitForTimeout(300);
    await q.keyboard.press("Enter"); await q.evaluate(() => { __lz.hold(); __frames(2); });
    const cgap = await q.evaluate(() => [+__lz.gap(0).toFixed(3), +__lz.gap(70).toFixed(3)]);
    const cans = await q.evaluate(() => { const a = __lz.spawnAs("pink"); __frames(30); return a; });
    await q.keyboard.type(String(cans)); await q.keyboard.press("Enter");
    const classic = await q.evaluate(() => { __frames(2); return { live: __lz.live().length, score: __lz.score(), bursts: __lz.bursts() }; });
    check("metazac: the next balloon comes 3.2 s on in Classic, in Layers by the layers a balloon has on average by now (4.8 s at first, red and blue; 3 x Classic's once pinks come); in Classic a pink's sum pops it at once (5 points, nothing peeled)",
      gaps[0] === 4.8 && Math.abs(gaps[1] - 3 * cgap[1]) < 0.01 && cgap[0] === 3.2 && classic.live === 0 && classic.score === 5 && classic.bursts === 0, { gaps, cgap, classic });
    check("metazac (modes): no page errors", q.errs.length === 0, q.errs);
    await c.close();
  }

  // ---- on a phone the tickets are tapped (no keycaps), and fit the card
  {
    const { devices } = require("@playwright/test");
    const c = await lib.newContext(browser, Object.assign({}, devices["Pixel 7"], { viewport: { width: 360, height: 640 } }));
    const q = await lib.open(c, base, "games/metazac/");
    await q.tap("#mode-layers"); await q.waitForTimeout(150);
    const m = await q.evaluate(() => {
      const card = document.querySelector("#overlay-start .board").getBoundingClientRect();
      const t = [...document.querySelectorAll(".mode")].map((b) => { const r = b.getBoundingClientRect(); return { l: r.left, r: r.right, h: r.height, cap: getComputedStyle(b, "::after").display }; });
      return { layers: document.getElementById("mode-layers").getAttribute("aria-pressed"), cls: document.documentElement.classList.contains("mz-layers"), t, card: [card.left, card.right] };
    });
    check("metazac (phone): a tap on Layers picks it; the tickets sit inside the card, side by side, no keycaps",
      m.layers === "true" && m.cls && m.t.every((x) => x.l >= m.card[0] && x.r <= m.card[1] && x.cap === "none" && x.h < 50), m);
    check("metazac (phone tickets): no page errors", q.errs.length === 0, q.errs);
    await c.close();
  }

  await ctx.close();

  await bigTop({ browser, base, check, lib });
};

// ---- the big top in the wind: the tent's valance along the top, a scallop
// to every 56 px across the window, and soft folds of light and shade over
// the canvas stripes, behind everything, taking no clicks, adding no scroll,
// there (and showing) with Visual FX on and off, at every size. With FX on
// the scallops swing in a wave along the row and the folds drift; a paused
// game holds them where they are and they move again after; turned off on
// the way they stop where they are (their own clocks kept, never sent back);
// with FX off from the start the valance hangs straight, as it always has,
// and the folds lie still.
async function bigTop({ browser, base, check, lib }) {
  const { devices } = require("@playwright/test");
  const fxAt = (off) => ({ before: (pg) => pg.addInitScript((off) => { try { localStorage.setItem("reduceMotion:metazac", off ? "1" : "0"); } catch (e) {} }, off) });
  const look = (q) => q.evaluate(() => {
    const v = document.getElementById("valance"), f = document.querySelector(".billow");
    if (!v || !f || !v.children.length) return { missing: true };
    const S = [...v.children], A = S.concat(f).map((e) => e.getAnimations()[0]).filter(Boolean), cv = getComputedStyle(v), cf = getComputedStyle(f);
    const row = S.map((e) => e.getBoundingClientRect());
    return {
      scallops: S.length, painted: S.filter((e) => getComputedStyle(e).backgroundImage.startsWith("radial-gradient(")).length,
      across: row.every((r, k) => Math.abs(r.width - 56) < 0.5 || getComputedStyle(S[k]).transform !== "none") && S.length >= Math.ceil(document.documentElement.clientWidth / 56),
      fixed: [cv.position, cf.position], z: [cv.zIndex, cf.zIndex], events: [cv.pointerEvents, cf.pointerEvents],
      t: S[0].getAnimations()[0] ? S[0].getAnimations()[0].currentTime : null, ft: f.getAnimations()[0] ? f.getAnimations()[0].currentTime : null,
      poses: S.slice(0, 16).map((e) => getComputedStyle(e).transform), fold: cf.transform, straight: S.every((e) => ["none", "matrix(1, 0, 0, 1, 0, 0)"].includes(getComputedStyle(e).transform)),
      anims: A.length, playing: A.filter((x) => x.playState === "running").length, held: document.documentElement.classList.contains("mz-paused")
    };
  });
  const changed = (a, b) => a.poses.filter((x, k) => x !== b.poses[k]).length;
  const moves = async (q) => {
    const a = await look(q);
    await q.waitForFunction((t) => { const i = document.querySelector("#valance i"), x = i && i.getAnimations()[0]; return !!x && x.currentTime > t + 400; }, a.t || 0, { timeout: 6000, polling: 100 }).catch(() => {});
    const b = await look(q);
    return { a: [a.t, a.fold], b: [b.t, b.fold], changed: a.missing ? 0 : changed(a, b), playing: b.playing, anims: b.anims,
      moved: !a.missing && b.t > a.t + 400 && changed(a, b) > 0 && b.fold !== a.fold && b.playing === b.anims };
  };
  const still = async (q) => {
    await q.waitForFunction(() => [...document.querySelectorAll("#valance i, .billow")].every((e) => e.getAnimations().every((x) => x.playState !== "running" && !x.pending)), null, { timeout: 5000 }).catch(() => {});
    const a = await look(q); await q.waitForTimeout(700); const b = await look(q);
    return { a: [a.t, a.ft], b: [b.t, b.ft], straight: b.straight, changed: a.missing ? -1 : changed(a, b),
      still: !a.missing && a.t === b.t && a.ft === b.ft && a.fold === b.fold && changed(a, b) === 0 && b.playing === 0 && b.anims === b.scallops + 1 };
  };
  for (const [label, opts] of [["1280x900", {}], ["1366x657", { viewport: { width: 1366, height: 657 } }], ["1280x600", { viewport: { width: 1280, height: 600 } }],
    ["1707x890 at 1.5x", { viewport: { width: 1707, height: 890 }, deviceScaleFactor: 1.5 }], ["Pixel 7", devices["Pixel 7"]],
    ["phone 320x568", { viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true }], ["sideways 844x390", { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true }]]) {
    const c = await lib.newContext(browser, opts);
    const seen = {};
    for (const off of [false, true]) {
      const q = await lib.open(c, base, "games/metazac/", fxAt(off));
      const r = await look(q);
      const sh = await q.evaluate(() => { const v = document.getElementById("valance"), f = document.querySelector(".billow"); if (!v || !f) return null; const a = document.documentElement.scrollHeight, w = document.documentElement.scrollWidth; v.style.display = f.style.display = "none"; const b = document.documentElement.scrollHeight, x = document.documentElement.scrollWidth; v.style.display = f.style.display = ""; return a === b && w === x; });
      // (the folds show: the page with them differs from the page without; FX off, so nothing else moves)
      let shows = null;
      if (off && !r.missing) {
        const a = await q.screenshot();
        await q.evaluate(() => { document.querySelector(".billow").style.visibility = "hidden"; });
        const b = await q.screenshot();
        await q.evaluate(() => { document.querySelector(".billow").style.visibility = ""; });
        shows = !a.equals(b);
      }
      seen[off ? "off" : "on"] = { scallops: r.scallops, painted: r.painted, across: r.across, fixed: r.fixed, z: r.z, events: r.events, straight: r.straight, noScroll: sh, shows, errs: q.errs.length };
      await q.close();
    }
    const ok = (r) => r.scallops > 0 && r.painted === r.scallops && r.across && String(r.fixed) === "fixed,fixed" && String(r.z) === "-1,-1" && String(r.events) === "none,none" && r.noScroll === true && r.errs === 0;
    check("metazac, " + label + ": the valance's scallops run the window's width and the folds lie over the stripes, behind everything, taking no clicks, adding no scroll, with Visual FX on and off (with it off the valance hangs straight)",
      ok(seen.on) && ok(seen.off) && seen.off.straight === true && seen.off.shows === true, seen);
    await c.close();
  }
  const sc = await lib.newContext(browser);
  let q = await lib.open(sc, base, "games/metazac/", fxAt(false));
  const onMenu = await moves(q);
  await q.click("#start-btn");
  await q.waitForTimeout(300);
  await q.keyboard.press("p");
  await q.waitForFunction(() => document.documentElement.classList.contains("mz-paused"), null, { timeout: 5000 }).catch(() => {});
  const held = await still(q);
  await q.keyboard.press("p");
  await q.waitForFunction(() => !document.documentElement.classList.contains("mz-paused"), null, { timeout: 5000 }).catch(() => {});
  const again = await moves(q);
  check("metazac, Visual FX on: the valance flutters in a wave and the folds drift across the stripes; a paused game holds them where they are, and they move again after",
    onMenu.moved && held.still && again.moved, { onMenu, held, again });
  // FX turned off on the way: judged by the scallops' own clock, read in the
  // same moment the switch is pressed (a busy machine may let them swing on
  // a little before the pause lands, but never back)
  const before = await q.evaluate(() => { const i = document.querySelector("#valance i"), a = i && i.getAnimations()[0]; const t = a ? a.currentTime : null; document.querySelector(".rm-toggle").click(); return t; });
  const stopped = await still(q);
  await q.evaluate(() => document.querySelector(".rm-toggle").click());
  const on = await moves(q);
  check("metazac, Visual FX turned off on the way: the valance and the folds stop where they are, no jump; on again they move on",
    before > 300 && stopped.b[0] >= before && stopped.b[0] < before + 3000 && stopped.still && on.moved, { before, stopped, on });
  check("metazac (big top): no page errors", q.errs.length === 0, q.errs);
  await q.close();
  q = await lib.open(sc, base, "games/metazac/", fxAt(true));
  const off = await still(q);
  check("metazac, Visual FX off: the valance hangs straight and the folds lie still", off.still && off.straight && off.b[0] === 0 && off.b[1] === 0, off);
  await q.close();
  await sc.close();
}
