// Poodle Jump: the start card carries the game's own name; with Visual FX off
// a black hole is drawn still (FX on, its spiral and ring turn); a jetpack or
// propeller carries the poodle unstretched (a jump's speed still stretches it),
// and a spring's, a trampoline's or a long fall's stretch lasts about as long
// as a jump's; spent spring shoes come off at once when a jetpack or propeller
// takes over. The page's printed Name: field has Sam Lu written on it and
// scrolls with the page, and no corner button sits over the page.
module.exports = async ({ browser, base, check, lib }) => {
  const ctx = await lib.newContext(browser);
  const done = async (p, what) => { check("poodle-jump " + what + ": no page errors", p.errs.length === 0, p.errs); await p.close(); };

  // ---- the start card's title, as drawn
  let p = await lib.open(ctx, base, "games/poodle-jump/");
  const drawn = await p.evaluate(() => new Promise((res) => {
    const c = __game.ctx, orig = c.fillText, seen = [];
    c.fillText = function (t) { seen.push(String(t)); return orig.apply(this, arguments); };
    requestAnimationFrame(() => requestAnimationFrame(() => { c.fillText = orig; res({ state: __game.state, seen }); }));
  }));
  check("poodle-jump: the start card is titled Poodle Jump", drawn.state === "start" && drawn.seen.includes("Poodle Jump") && !drawn.seen.some((t) => /Doodle/.test(t)), drawn);
  await done(p, "title");

  // ---- a black hole drawn at two moments (0.8 s of its own time apart): the
  // same picture with FX off; with it on its spiral and ring turn
  const still = {};
  for (const off of [true, false]) {
    p = await lib.open(ctx, base, "games/poodle-jump/", { before: (pg) => pg.addInitScript((off) => localStorage.setItem("reduceMotion:poodle-jump", off ? "1" : "0"), off) });
    still[off ? "off" : "on"] = await p.evaluate(() => {
      const cv = document.createElement("canvas"); cv.width = 120; cv.height = 120; const c = cv.getContext("2d");
      const e = new Enemy(30, 30, "blackhole");
      const draw = () => { c.clearRect(0, 0, 120, 120); e.render(c, 0); return cv.toDataURL(); };
      e.update(0.5); const a = draw(); e.update(0.8); return a === draw();
    });
    await done(p, "fx " + (off ? "off" : "on"));
  }
  check("poodle-jump: with Visual FX off a black hole is drawn still; with it on its spiral and ring turn", still.off === true && still.on === false, still);

  // ---- Visual FX turned off on the way stops a black hole's spiral where it
  // is (not back to its first turn), held there; on again it turns on from
  // that spot: drawn as one that turned all the time FX was on
  p = await lib.open(ctx, base, "games/poodle-jump/", { before: (pg) => pg.addInitScript(() => localStorage.setItem("reduceMotion:poodle-jump", "0")) });
  const turned = await p.evaluate(() => {
    const cv = document.createElement("canvas"); cv.width = 120; cv.height = 120; const c = cv.getContext("2d");
    const draw = (e) => { c.clearRect(0, 0, 120, 120); e.render(c, 0); return cv.toDataURL(); };
    const e = new Enemy(30, 30, "blackhole");
    e.update(0.5); const before = draw(e);
    document.querySelector(".rm-toggle").click();
    const off = draw(e); e.update(0.8); const held = draw(e);
    document.querySelector(".rm-toggle").click();
    e.update(0.8); const on = draw(e);
    const ref = new Enemy(30, 30, "blackhole"); ref.update(1.3);
    return { same: before === off, held: off === held, movesOn: on !== held, from: on === draw(ref) };
  });
  check("poodle-jump: Visual FX turned off on the way stops a black hole's spiral where it is, held there; on again it turns on from that spot",
    turned.same && turned.held && turned.movesOn && turned.from, turned);
  await done(p, "fx turned off on the way");

  // ---- the start, pause and game-over notes: keys on a desktop, touch wording on a phone
  const { devices } = require("@playwright/test");
  const phone = await lib.newContext(browser, devices["Pixel 7"]);
  const KEYS = ["←", "→", "A", "D", "Space", "↑", "P"], TOUCH = ["Tap to start", "Tap ▶ to resume", "Tap to play again"];
  const notes = {};
  for (const [label, c] of [["desktop", ctx], ["phone", phone]]) {
    p = await lib.open(c, base, "games/poodle-jump/");
    const drawn = (set) => p.evaluate((set) => new Promise((res) => {
      eval(set);
      const g = __game.ctx, o = g.fillText, seen = [];
      g.fillText = function (t) { seen.push(String(t)); return o.apply(this, arguments); };
      requestAnimationFrame(() => requestAnimationFrame(() => { g.fillText = o; res(seen); }));
    }), set);
    const start = await drawn(""), paused = await drawn("__game.start(); __game.paused = true"), over = await drawn("__game.paused = false; __game.state = 'over'");
    const all = [].concat(start, paused, over);
    notes[label] = { keys: KEYS.filter((k) => all.includes(k)), touch: TOUCH.filter((t) => all.includes(t)), menuKey: over.includes("⌫"), games: all.filter((t) => /Esc|all games/.test(t)) };
    await done(p, label + " notes");
  }
  check("poodle-jump: the start, pause and game-over notes show keys on a desktop and touch wording on a phone",
    notes.desktop.keys.length === KEYS.length && notes.desktop.touch.length === 0 && notes.phone.keys.length === 0 && notes.phone.touch.length === TOUCH.length, notes);
  check("poodle-jump: the game-over note names [⌫] for the menu on a desktop, and not on a phone (no key to press)",
    notes.desktop.menuKey && !notes.phone.menuKey, { desktop: notes.desktop.menuKey, phone: notes.phone.menuKey });
  // (the ← Games button names its own key: the notes used to say it again)
  check("poodle-jump: no note repeats the way out to the games", notes.desktop.games.length === 0 && notes.phone.games.length === 0, { desktop: notes.desktop.games, phone: notes.phone.games });
  await phone.close();

  // ---- Game Over on a touch-only phone: there's no Backspace, so the note has
  // a Menu button; a tap on it goes back to the start card, a tap anywhere
  // else plays again. With a keyboard there's no button, and a click there
  // plays again as it always did.
  {
    const got = {};
    for (const [label, opts] of [["phone", devices["Pixel 7"]], ["desktop", {}]]) {
      const c = await lib.newContext(browser, opts);
      const q = await lib.open(c, base, "games/poodle-jump/");
      const frames = "requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(";
      // a finished run with its result showing (past the beat in which a tap is ignored)
      const over = () => q.evaluate(() => new Promise((res) => {
        __game.start(); __game.score = 7; __game.finishDeath(); __game.overTimer = 0;
        requestAnimationFrame(() => requestAnimationFrame(() => { __game.overTimer = 0; res({ state: __game.state, btn: __game.menuBtn || null, w: CONFIG.W, h: CONFIG.H }); }));
      }));
      // a tap at a point given in the canvas's own units
      const tap = (x, y) => q.evaluate(([x, y]) => new Promise((res) => {
        const cv = __game.ctx.canvas, r = cv.getBoundingClientRect();
        cv.dispatchEvent(new PointerEvent("pointerdown", { clientX: r.left + x * r.width / CONFIG.W, clientY: r.top + y * r.height / CONFIG.H, bubbles: true }));
        requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => res({ state: __game.state, score: __game.score }))));
      }), [x, y]);
      const a = await over();
      const spot = a.btn ? [a.btn.x + a.btn.w / 2, a.btn.y + a.btn.h / 2] : [a.w / 2, a.h / 2 + 90];
      const onButton = await tap(spot[0], spot[1]);
      const b = await over();
      const elsewhere = await tap(a.w / 2, 40);
      got[label] = { over: a.state, btn: a.btn, inside: !!a.btn && a.btn.x >= 0 && a.btn.y >= 0 && a.btn.x + a.btn.w <= a.w && a.btn.y + a.btn.h <= a.h, onButton, again: b.state, elsewhere };
      check("poodle-jump " + label + " (Game Over taps): no page errors", q.errs.length === 0, q.errs);
      await q.close();
      await c.close();
    }
    check("poodle-jump, phone: Game Over's note has a Menu button; a tap on it goes back to the start card, a tap elsewhere plays again",
      got.phone.over === "over" && got.phone.inside && got.phone.onButton.state === "start" && got.phone.onButton.score === 0 && got.phone.again === "over" && got.phone.elsewhere.state === "play", got.phone);
    check("poodle-jump, desktop: no Menu button on Game Over (Backspace is the menu); a click anywhere plays again",
      got.desktop.over === "over" && got.desktop.btn === null && got.desktop.onButton.state === "play" && got.desktop.elsewhere.state === "play", got.desktop);
  }

  // ---- carried by a jetpack or propeller, the poodle isn't stretched by the speed
  // (a jump as fast still is, with Visual FX on); spent spring shoes come off at once
  // when a jetpack takes over the last shoe bounce's climb, not when it runs out
  p = await lib.open(ctx, base, "games/poodle-jump/");
  const gear = await p.evaluate(() => {
    __game.start(); __game.paused = true;
    const pl = __game.player, c = __game.ctx, sc = c.scale, tall = (setup) => {
      setup(); let most = 1;
      c.scale = function (x, y) { most = Math.max(most, y); return sc.apply(this, arguments); };
      try { pl.render(c, __game.cameraY || 0); } finally { c.scale = sc; }
      return Math.round(most * 1000) / 1000;
    };
    const jump = tall(() => { pl.powerup = null; pl.squashT = 0; pl.vy = -1300; });
    const jet = tall(() => { pl.startPowerUp("jetpack", 1300, 4, 0); pl.squashT = 0; pl.vy = -1300; });
    const prop = tall(() => { pl.powerup = null; pl.startPowerUp("propeller", 1300, 4, 0); pl.squashT = 0; pl.vy = -1300; });
    // the shoes' last bounce, still climbing hard, when a jetpack is caught
    pl.powerup = null; pl.springy = 0; pl.springyDropPending = true; pl.vy = -1300;
    const before = __game.gears.length;
    pl.startPowerUp("jetpack", 860, 4, 0);
    __game.handleSpringyDrop();
    return { jump, jet, prop, pending: pl.springyDropPending, shoes: __game.gears.slice(before).map((g) => g.kind).join() };
  });
  check("poodle-jump: a jetpack or propeller carries the poodle unstretched (a jump as fast still stretches it); spent spring shoes come off at once when a jetpack takes over",
    gear.jump > 1 && gear.jet === 1 && gear.prop === 1 && !gear.pending && gear.shoes === "shoes", gear);
  await done(p, "gear");

  // ---- the speed stretch lasts about as long as a jump shows it: a spring or
  // a trampoline is stretched on its way up, then eases back to round (it held
  // the stretch 0.42 s and 0.6 s), and so does a long fall; a jump's fall is
  // stretched as before
  p = await lib.open(ctx, base, "games/poodle-jump/");
  const flight = await p.evaluate(() => {
    __game.start(); __game.paused = true;
    const pl = __game.player, c = __game.ctx, sc = c.scale, input = { left: false, right: false };
    const tall = () => {
      let most = 1;
      c.scale = function (x, y) { most = Math.max(most, y); return sc.apply(this, arguments); };
      try { pl.render(c, __game.cameraY || 0); } finally { c.scale = sc; }
      return Math.round(most * 1000) / 1000;
    };
    // (the poodle's own update, a 60th of a second at a time, read at each time)
    const fly = (start, times) => {
      pl.powerup = null; pl.flipping = false; pl.spin = 0; start();
      const out = {}; let t = 0;
      for (const at of times) { while (t < at - 1e-9) { pl.update(1 / 60, input); t += 1 / 60; } out[at] = tall(); }
      return out;
    };
    return {
      spring: fly(() => pl.bounce(CONFIG.SPRING_V), [0.2, 0.4]),
      trampoline: fly(() => pl.bounce(CONFIG.TRAMPOLINE_V), [0.2, 0.4]),
      fall: fly(() => { pl.squashT = 0; pl.vy = 0; pl.downT = 0; }, [0.3, 0.6]),
    };
  });
  check("poodle-jump: a spring's or trampoline's stretch on the way up eases back to round by 0.4 s, and a long fall's after a jump's worth (a jump's fall still stretches)",
    flight.spring[0.2] > 1 && flight.spring[0.4] === 1 && flight.trampoline[0.2] > 1 && flight.trampoline[0.4] === 1 && flight.fall[0.3] > 1 && flight.fall[0.6] === 1, flight);
  await done(p, "stretch");

  // ---- Game Over: Backspace goes back to the start card, but not in its first
  // second (a key held from the run); Esc still leaves for the games page
  p = await lib.open(ctx, base, "games/poodle-jump/");
  await p.evaluate(() => { __game.start(); __game.score = 42; __game.finishDeath(); });
  await p.keyboard.press("Backspace"); await p.waitForTimeout(100);
  const early = await p.evaluate(() => __game.state);
  await p.waitForTimeout(1300);
  await p.waitForFunction(() => !(__game.menuGrace > 0), null, { timeout: 5000 });   // (game time: slower than the clock on a busy machine)
  await p.keyboard.press("Backspace"); await p.waitForTimeout(150);
  const back = await p.evaluate(() => ({ state: __game.state, score: __game.score }));
  await p.keyboard.press("Space"); await p.waitForTimeout(150);
  const play = await p.evaluate(() => __game.state);
  check("poodle-jump: on Game Over, Backspace goes back to the start card (not in the first second), and Space plays from there",
    early === "over" && back.state === "start" && back.score === 0 && play === "play" && p.leaves === 0, { early, back, play, leaves: p.leaves });
  await p.evaluate(() => { __game.finishDeath(); });
  await p.waitForTimeout(200);
  await p.keyboard.press("Escape"); await p.waitForTimeout(300);
  await lib.leftBy(p, 1);   // (counted when its request arrives: later on a busy machine)
  check("poodle-jump: on Game Over, Esc still leaves for the games page", p.leaves === 1, p.leaves);
  await done(p, "game over keys");

  // ---- the propeller turns steadily: grabbed, its blades carry on from
  // where they stood on the platform; worn, they turn the same small step
  // each frame of game time (by the wall clock, a fifth of a turn a frame and
  // more on a late one, they juddered); dropped, they carry on again. The
  // game's own frames, taken by hand (60 a second).
  p = await lib.open(ctx, base, "games/poodle-jump/");
  const prop = await p.evaluate(() => {
    const g = __game, pl = g.player;
    g.start();
    const plat = g.platforms.reduce((a, b) => (Math.abs(b.y - pl.y) < Math.abs(a.y - pl.y) ? b : a));
    const it = new PowerUp(plat, "propeller");
    plat.powerup = it;
    it.spin = 1.234;
    pl.x = it.x; pl.y = it.y; pl.vy = 0;                         // (on it)
    g.update(1 / 60);
    const spinOf = () => (typeof pl.propSpin === "number" ? pl.propSpin : NaN);   // (none to read: NaN, and the check fails)
    const grabbed = { kind: pl.powerup && pl.powerup.kind, at: spinOf(), was: 1.234 };
    const steps = [];
    for (let i = 0; i < 90; i++) { const a = spinOf(); g.update(1 / 60); g.render(); steps.push(+(spinOf() - a).toFixed(4)); }
    const before = spinOf();
    pl.powerup.timer = 0.00001;
    g.update(1 / 60); g.update(1 / 60);
    const gear = g.gears.find((x) => x.kind === "propeller");
    return { grabbed, steps: [Math.min(...steps), Math.max(...steps)], dropped: gear ? { spin: +gear.spin.toFixed(3), before: +before.toFixed(3) } : null };
  });
  check("poodle-jump: a grabbed propeller's blades carry on from where they stood, turn the same small step each frame while worn, and carry on as it falls off",
    prop.grabbed.kind === "propeller" && Math.abs(prop.grabbed.at - prop.grabbed.was) < 0.2 && prop.steps[0] > 0.1 && prop.steps[1] < 0.2 && prop.steps[1] - prop.steps[0] < 0.01 &&
      !!prop.dropped && Math.abs(prop.dropped.spin - prop.dropped.before) < 0.5, prop);
  await done(p, "propeller");

  // ---- Visual FX on: a landing dips the platform, and the spring, trampoline
  // or gear on it dips with it (it used to stay put, the platform dropping
  // away under it); with Visual FX off neither moves
  p = await lib.open(ctx, base, "games/poodle-jump/", { before: (pg) => pg.addInitScript(() => localStorage.setItem("reduceMotion:poodle-jump", "0")) });
  const dips = await p.evaluate(() => {
    const c = document.createElement("canvas"), g = c.getContext("2d"), out = {};
    c.width = CONFIG.W; c.height = 200;
    // (the first and the last row anything is drawn on: the item's top, the platform's bottom)
    const rows = (pl) => {
      g.clearRect(0, 0, c.width, c.height); pl.render(g, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data; let top = -1, bottom = -1;
      for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 40) { if (top < 0) top = y; bottom = y; break; }
      return [top, bottom];
    };
    // (halfway through its 0.2 s, the dip is at its deepest: 5 px)
    const dip = (kind) => {
      const pl = new Platform(120, 120, PT.GREEN);
      if (kind === "spring" || kind === "trampoline") pl.booster = new Booster(pl, kind); else pl.powerup = new PowerUp(pl, kind);
      const rest = rows(pl); pl.dipT = 0.1; const deep = rows(pl);
      return (deep[0] - rest[0]) + "," + (deep[1] - rest[1]);
    };
    for (const kind of ["spring", "trampoline", "jetpack", "propeller", "springy"]) out[kind] = dip(kind);
    const rm = window.RM_ON;
    window.RM_ON = () => true;
    try { out.off = dip("spring"); } finally { window.RM_ON = rm; }
    return out;
  });
  check("poodle-jump, Visual FX on: a spring, trampoline, jetpack, propeller or spring shoes dip with the platform they sit on (5 px at the deepest, as far as the platform); Visual FX off: neither moves",
    ["spring", "trampoline", "jetpack", "propeller", "springy"].every((k) => dips[k] === "5,5") && dips.off === "0,0", dips);
  await done(p, "dip");

  // ---- the hint line under the game names moving and shooting, and not the
  // pause (the ⏸ button in the corner row wears its key)
  p = await lib.open(ctx, base, "games/poodle-jump/");
  const hintLine = await p.evaluate(() => document.getElementById("hint").textContent.replace(/\s+/g, " ").trim());
  check("poodle-jump: the hint line names Move and Shoot, and leaves the pause to the corner's ⏸ button", /Move/.test(hintLine) && /Shoot/.test(hintLine) && !/Pause/i.test(hintLine), hintLine);
  await done(p, "hint line");

  // ---- the maker's name on the page: a printed "Name:" field at the top
  // right of the sheet where the climb starts, "Sam Lu" written on it, clear
  // of the score; and on every screen the page sits clear of the corner
  // buttons (a short phone drew the score under "Games")
  const SIZES = [
    ["1280x900", { viewport: { width: 1280, height: 900 } }],
    ["1366x657", { viewport: { width: 1366, height: 657 } }],
    ["1280x600", { viewport: { width: 1280, height: 600 } }],
    ["Pixel 7", devices["Pixel 7"]],
    ["360x560", Object.assign({}, devices["Pixel 7"], { viewport: { width: 360, height: 560 } })],
    ["320x568", Object.assign({}, devices["Pixel 7"], { viewport: { width: 320, height: 568 } })],
    ["1024x600", { viewport: { width: 1024, height: 600 } }],
    ["800x600", { viewport: { width: 800, height: 600 } }],
    ["844x390 sideways", Object.assign({}, devices["Pixel 7"], { viewport: { width: 844, height: 390 } })],
    ["667x375 sideways", Object.assign({}, devices["Pixel 7"], { viewport: { width: 667, height: 375 } })],
  ];
  // (where the corner buttons stay beside the page it keeps its full size:
  // 92% of the height, up to 600 px, as wide as the window allows)
  const ROOMY = ["1280x900", "1366x657", "1280x600", "1024x600", "844x390 sideways"];
  const named = {}, under = {};
  for (const [label, opts] of SIZES) {
    const c = await lib.newContext(browser, opts);
    p = await lib.open(c, base, "games/poodle-jump/");
    const r = await p.evaluate(() => new Promise((res) => {
      const g = __game.ctx, o = g.fillText, seen = [];
      g.fillText = function (t) { seen.push(String(t)); return o.apply(this, arguments); };
      requestAnimationFrame(() => requestAnimationFrame(() => {
        g.fillText = o;
        const cv = g.canvas.getBoundingClientRect(), k = cv.width / CONFIG.W;
        const corner = Array.from(document.querySelectorAll(".nav-back-games, .gs-corner > *")).filter((x) => x.getClientRects().length).map((x) => x.getBoundingClientRect());
        const box = window.PoodleJump && PoodleJump.nameLine ? PoodleJump.nameLine() : null;
        res({
          state: __game.state, written: seen.includes("Name:") && seen.includes("Sam Lu"),
          inside: !!box && box.x >= cv.left && box.x + box.w <= cv.right + 0.5 && box.y >= cv.top && box.y + box.h <= cv.top + 90 * k,
          clearOfScore: !!box && box.x > cv.left + 110 * k,     // (the score and best take the top left)
          size: box ? Math.round(box.size * 10) / 10 : 0,
          under: corner.filter((b) => cv.left < b.right && cv.right > b.left && cv.top < b.bottom && cv.bottom > b.top).length,
          h: Math.round(cv.height), full: Math.round(Math.min(0.92 * innerHeight, 600, (innerWidth - 24) * 1.5)),
        });
      }));
    }));
    named[label] = r;
    if (r.under) under[label] = r.under;
    await done(p, "name line " + label);
    await c.close();
  }
  check("poodle-jump: the start page has a printed Name: field with Sam Lu written on it, top right, clear of the score, at every size",
    // (12 px letters; on a phone on its side the whole page is small, and the
    // name scales with it, as all the page's writing does)
    Object.entries(named).every(([k, r]) => r.state === "start" && r.written && r.inside && r.clearOfScore && r.size >= (/sideways/.test(k) ? 9 : 12)), named);
  check("poodle-jump: no corner button sits over the page, at every size (on a short phone the score was drawn under Games)", Object.keys(under).length === 0, under);
  check("poodle-jump: where the corner buttons stay beside the page (laptops, small windows, a phone on its side) it keeps its full size; it only drops below them where they would sit over it",
    ROOMY.every((k) => named[k] && Math.abs(named[k].h - named[k].full) <= 1), Object.fromEntries(ROOMY.map((k) => [k, named[k] && { h: named[k].h, full: named[k].full }])));

  // ---- the field is printed on the page: it scrolls with the grid, the climb
  // leaves it behind, and it holds still while nothing moves
  p = await lib.open(ctx, base, "games/poodle-jump/");
  const scroll = await p.evaluate(() => new Promise((res) => {
    const look = () => (window.PoodleJump && PoodleJump.nameLine ? PoodleJump.nameLine() : null);
    const frames = (n, f) => (n ? requestAnimationFrame(() => frames(n - 1, f)) : f());
    frames(2, () => {
      const at0 = look();
      frames(10, () => {
        const still = look();
        __game.cameraY = -150;
        frames(2, () => {
          const down = look();
          __game.cameraY = -900;
          frames(2, () => { const gone = look(); __game.cameraY = 0; res({ at0, still, down, gone }); });
        });
      });
    });
  }));
  check("poodle-jump: the Name field scrolls with the page (150 down when the view climbs 150), holds still meanwhile, and is gone once the climb has left it",
    !!(scroll.at0 && scroll.still && scroll.down) && scroll.still.y === scroll.at0.y && Math.abs(scroll.down.y - scroll.at0.y - 150 * scroll.at0.scale) < 1 && scroll.gone === null, scroll);
  await done(p, "name scroll");


  // ---- now and then a paper plane glides across the desk: drawn (the plane
  // and its shadow), under the notebook and everything on the desk, taking
  // no clicks, adding no scroll, with Visual FX on and off; with FX off it
  // hangs from the start on the desk, in the window and clear of the
  // notebook. With FX on it flies (judged by its own clock: between flights
  // it waits out of sight); a paused climb holds it, and it flies on after;
  // turned off on the way it stops where it is (its clock kept, never sent
  // back).
  {
    const { devices } = require("@playwright/test");
    const fxAt = (off) => ({ before: (pg) => pg.addInitScript((off) => { try { localStorage.setItem("reduceMotion:poodle-jump", off ? "1" : "0"); } catch (e) {} }, off) });
    const look = (q) => q.evaluate(() => {
      const s = document.querySelector(".plane"), i = s && s.querySelector("i");
      if (!i) return { missing: true };
      const cs = getComputedStyle(s), fly = s.getAnimations().find((x) => /fly/.test(x.animationName));
      const anims = s.getAnimations().concat(i.getAnimations());
      const r = s.getBoundingClientRect(), book = document.getElementById("game-container").getBoundingClientRect();
      const meet = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      return {
        plane: getComputedStyle(i, "::after").backgroundImage.startsWith('url("data:image/svg'), shadow: getComputedStyle(i, "::before").backgroundImage.startsWith('url("data:image/svg'),
        fixed: cs.position, z: cs.zIndex, events: cs.pointerEvents, iso: getComputedStyle(document.body).isolation,
        inWindow: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, onBook: meet(r, { left: book.left - 20, right: book.right + 6, top: book.top - 6, bottom: book.bottom + 6 }),
        t: fly ? fly.currentTime : null, x: +new DOMMatrix(getComputedStyle(s).transform).m41.toFixed(2), parked: r.left >= innerWidth,
        playing: anims.filter((x) => x.playState === "running").length, anims: anims.length
      };
    });
    const moves = async (q) => {
      const a = await look(q);
      await q.waitForFunction((t) => { const s = document.querySelector(".plane"), x = s && s.getAnimations().find((y) => /fly/.test(y.animationName)); return !!x && x.currentTime > t + 400; }, a.t || 0, { timeout: 6000, polling: 100 }).catch(() => {});
      const b = await look(q);
      return { a: { t: a.t, x: a.x }, b: { t: b.t, x: b.x }, playing: b.playing, moved: !a.missing && b.t > a.t + 400 && (b.x !== a.x || a.parked) && b.playing === 2 };
    };
    const still = async (q) => {
      await q.waitForFunction(() => { const s = document.querySelector(".plane"); return !!s && s.getAnimations().concat(s.querySelector("i").getAnimations()).every((x) => x.playState !== "running" && !x.pending); }, null, { timeout: 5000 }).catch(() => {});
      const a = await look(q); await q.waitForTimeout(700); const b = await look(q);
      return { a: { t: a.t, x: a.x }, b: { t: b.t, x: b.x }, still: !a.missing && a.t === b.t && a.x === b.x && b.playing === 0 && b.anims === 2 };
    };
    for (const [label, opts] of [["1280x900", {}], ["1366x657", { viewport: { width: 1366, height: 657 } }], ["1280x600", { viewport: { width: 1280, height: 600 } }],
      ["1707x890 at 1.5", { viewport: { width: 1707, height: 890 }, deviceScaleFactor: 1.5 }],
      ["Pixel 7", devices["Pixel 7"]], ["phone 320x568", { viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true }], ["sideways 844x390", { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true }]]) {
      const c = await lib.newContext(browser, opts);
      const seen = {};
      for (const off of [false, true]) {
        const q = await lib.open(c, base, "games/poodle-jump/", fxAt(off));
        const r = await look(q);
        const sh = await q.evaluate(() => { const s = document.querySelector(".plane"); if (!s) return null; const a = document.documentElement.scrollHeight, w = document.documentElement.scrollWidth; s.style.display = "none"; const b = document.documentElement.scrollHeight, v = document.documentElement.scrollWidth; s.style.display = ""; return a === b && w === v; });
        seen[off ? "off" : "on"] = Object.assign(r, { noScroll: sh, errs: q.errs.length });
        await q.close();
      }
      const ok = (r) => !r.missing && r.plane && r.shadow && r.fixed === "fixed" && r.z === "-1" && r.iso === "isolate" && r.events === "none" && r.noScroll === true && r.errs === 0;
      check("poodle-jump, " + label + ": a paper plane (and its shadow) flies over the desk under the notebook, taking no clicks, adding no scroll, with Visual FX on and off; with FX off it hangs in the window, on the desk clear of the notebook",
        ok(seen.on) && ok(seen.off) && seen.off.inWindow && !seen.off.onBook, seen);
      await c.close();
    }
    const sc = await lib.newContext(browser);
    let q = await lib.open(sc, base, "games/poodle-jump/", fxAt(false));
    const onStart = await moves(q);
    await q.evaluate(() => __game.start());
    const inClimb = await moves(q);
    await q.click(".gs-pause-btn");
    await q.waitForFunction(() => document.body.classList.contains("plane-held"), null, { timeout: 5000 }).catch(() => {});
    const pausedNow = await q.evaluate(() => __game.paused);
    const held = await still(q);
    await q.click(".gs-pause-btn");
    await q.waitForFunction(() => !document.body.classList.contains("plane-held"), null, { timeout: 5000 }).catch(() => {});
    const again = await moves(q);
    check("poodle-jump, Visual FX on: the paper plane flies on the start card and in a climb; a pause holds it where it is, and it flies on after",
      onStart.moved && inClimb.moved && pausedNow && held.still && again.moved, { onStart, inClimb, pausedNow, held, again });
    // FX turned off on the way: judged by the plane's own clock, read in the
    // same moment the switch is pressed (a busy machine may let it fly on a
    // little before the pause lands, but never back)
    const before = await q.evaluate(() => { const s = document.querySelector(".plane"), a = s && s.getAnimations().find((x) => /fly/.test(x.animationName)); const t = a ? a.currentTime : null; document.querySelector(".rm-toggle").click(); return t; });
    const stopped = await still(q);
    await q.evaluate(() => document.querySelector(".rm-toggle").click());
    const on = await moves(q);
    check("poodle-jump, Visual FX turned off on the way: the paper plane stops where it is, no jump; on again it flies on",
      before > 300 && stopped.b.t >= before && stopped.b.t < before + 3000 && stopped.still && on.moved, { before, stopped, on });
    check("poodle-jump (plane): no page errors", q.errs.length === 0, q.errs);
    await q.close();
    q = await lib.open(sc, base, "games/poodle-jump/", fxAt(true));
    const off = await still(q);
    check("poodle-jump, Visual FX off: the paper plane hangs still where it starts", off.still && off.b.t === 0, off);
    // and it is drawn on the desk: the middle of the plane changes with it hidden
    const mid = await q.evaluate(() => { const s = document.querySelector(".plane i"); if (!s) return null; const b = s.getBoundingClientRect(); return [Math.round(b.left + b.width * 0.55), Math.round(b.top + b.height * 0.42)]; });
    const clip = mid && { x: mid[0] - 4, y: mid[1] - 3, width: 8, height: 6 };
    const lit = clip && (await q.screenshot({ clip })).toString("base64");
    await q.evaluate(() => { const s = document.querySelector(".plane"); if (s) s.style.display = "none"; });
    const bare = clip && (await q.screenshot({ clip })).toString("base64");
    check("poodle-jump, 1280x900: the paper plane is drawn on the desk", !!clip && lit !== bare, { mid });
    await q.close();
    await sc.close();
  }

  await ctx.close();
};
