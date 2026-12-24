// Keepy Uppy: the modes take 1 and 2 (shown on them, the pick kept) and
// Space or Enter starts the show; held, the arrows and WASD steer the
// trampoline (left and right in 2D, all four ways in 3D, up away from the
// stands); a juggler who goes straight to each landing at the trampoline's
// own speed never drops one, with the act full, in either mode and at a slow
// frame rate too, and the landings come one at a time, evenly spread, each
// in reach of the one before; a bounce scores the props in the air and a
// new best is kept the moment it's passed; a prop joins after the bounces
// it should; a drop costs a nose, and the third ends the show; the end card
// ignores Space for a moment, then plays again, and Backspace goes to the
// modes; the spotlights switch (L) turns the landing marks off, kept, and a
// show without them keeps a best of its own; a prop casts one shadow (on
// the floor in 2D, on the trampoline's mat in 3D while over it), touches the
// mat at each bounce without sinking into it, and in 3D is drawn in front of
// the trampoline while over it; paused, the show holds still and the keys
// steer nothing; a finger
// (or the mouse, held) on the ring sends the trampoline there; with Visual
// FX off the props don't turn, and turned off on the menu the act behind it
// stops where it is.
module.exports = async ({ browser, base, check, lib }) => {
  const ctx = await lib.newContext(browser);
  const open = (c, opts) => lib.open(c || ctx, base, "games/keepy-uppy/", opts);
  const done = async (p, what) => { check("keepy-uppy " + what + ": no page errors", p.errs.length === 0, p.errs); await p.close(); };
  const wait = (p, ms) => p.evaluate((ms) => new Promise((r) => setTimeout(r, ms)), ms);

  // ---- the menu
  let p = await open();
  const caps = await p.evaluate(() => [...document.querySelectorAll("#pick-mode button, #play")].map((b) => b.getAttribute("data-gs-key")));
  await p.keyboard.press("2"); await p.waitForTimeout(80);
  const kept = await p.evaluate(() => localStorage.getItem("keepyuppy_mode"));
  await p.keyboard.press("1"); await p.keyboard.press("Space"); await p.waitForTimeout(200);
  const began = await p.evaluate(() => ({ state: KeepyUppy.state(), mode: KeepyUppy.mode(), lives: KeepyUppy.lives(), score: KeepyUppy.score(), hud: document.getElementById("hud").hidden, noses: document.querySelectorAll("#hud-lives i:not(.lost)").length }));
  check("keepy-uppy: the modes wear 1 and 2, the start Space or Enter; 2 picks 3D (kept), 1 2D, and Space starts a 2D show with three noses and no score",
    caps.join() === "1,2,Space or Enter" && kept === "3d" && began.state === "play" && began.mode === "2d" && began.lives === 3 && began.score === 0 && !began.hud && began.noses === 3,
    { caps, kept, began });

  // ---- held, the keys steer: 2D left and right only; 3D all four ways, up away from the stands
  const steer = async (mode, key, ms) => {
    await p.evaluate((m) => { KeepyUppy.start(m, 3); KeepyUppy.place(0, 0); }, mode);
    await p.keyboard.down(key); await p.waitForTimeout(ms); await p.keyboard.up(key);
    return p.evaluate(() => KeepyUppy.tramp());
  };
  const s2r = await steer("2d", "ArrowRight", 250), s2a = await steer("2d", "a", 250), s2w = await steer("2d", "w", 250);
  const s3w = await steer("3d", "w", 250), s3down = await steer("3d", "ArrowDown", 250), s3d = await steer("3d", "d", 250);
  check("keepy-uppy: held, → and A steer the 2D trampoline right and left (W does nothing there); in 3D W goes away from the stands, ↓ back toward them, D right",
    s2r.x > 0.8 && s2a.x < -0.8 && Math.abs(s2w.x) < 1e-9 && Math.abs(s2w.z) < 1e-9 && s3w.z > 0.6 && Math.abs(s3w.x) < 1e-9 && s3down.z < -0.6 && s3d.x > 0.6 && Math.abs(s3d.z) < 1e-9,
    { s2r, s2a, s2w, s3w, s3down, s3d });

  // ---- a juggler at the trampoline's own speed, going straight to each
  // landing, never drops one, the act full, in both modes and at 20 frames a
  // second as well as 60; the landings come one at a time, evenly spread, and
  // each is in reach of the one before
  const bot = await p.evaluate(() => {
    const J = KeepyUppy.juggle, out = [];
    KeepyUppy.silent(true);
    for (const mode of ["2d", "3d"]) for (const dt of [1 / 60, 1 / 20]) for (const seed of [5, 6]) {
      KeepyUppy.start(mode, seed);
      const M = J.MODES[mode];
      let last = null, minGap = Infinity, far = 0, steps = Math.round(150 / dt), gaps = [];
      for (let i = 0; i < steps && KeepyUppy.state() === "play"; i++) {
        const n = KeepyUppy.next(), t = KeepyUppy.tramp();
        let vel = { x: 0, z: 0 };
        if (n) { const dx = n.x - t.x, dz = n.z - t.z, d = Math.hypot(dx, dz), v = Math.min(M.speed, d / dt); if (d > 1e-9) vel = { x: dx / d * v, z: dz / d * v }; }
        const b0 = KeepyUppy.bounces(), prev = n;
        KeepyUppy.step(dt, vel);
        if (KeepyUppy.bounces() > b0 && prev) {
          if (last) { const gap = prev.t - last.t; gaps.push(gap); minGap = Math.min(minGap, gap); far = Math.max(far, Math.hypot(prev.x - last.x, prev.z - last.z) - J.reach(M, gap)); }
          last = prev;
        }
      }
      gaps.sort((a, b) => a - b);
      out.push({ mode, dt: +dt.toFixed(3), lives: KeepyUppy.lives(), most: KeepyUppy.most(), max: M.max, bounces: KeepyUppy.bounces(), minGap: +minGap.toFixed(3), median: +gaps[gaps.length >> 1].toFixed(3), far: +far.toFixed(4) });
    }
    KeepyUppy.silent(false);
    return out;
  });
  check("keepy-uppy: a juggler going straight to each landing at the trampoline's speed drops none in 150 seconds, the act full (7 props in 2D, 6 in 3D), at 60 and at 20 frames a second",
    bot.every((r) => r.lives === 3 && r.most === r.max), bot);
  check("keepy-uppy: with the act full the landings come one at a time, evenly spread (none within 0.15 s of the last, half at least 0.3 s apart), and each is in reach of the one before",
    bot.every((r) => r.minGap >= 0.15 && r.median >= 0.3 && r.far <= 1e-6), bot);

  // ---- a player a moment slow (moving off a bounce 0.15 s after it, seeing
  // a new landing 0.15 s after it's thrown) who stops as soon as the mat
  // would catch it, near its edge, drops nothing until the act is all but
  // full (the end of a show is meant to come there); and the planner's
  // promise holds in both modes: a landing with no time to spare is inside
  // the mat's own reach
  const slow = await p.evaluate(() => {
    const J = KeepyUppy.juggle, out = [];
    KeepyUppy.silent(true);
    for (const mode of ["2d", "3d"]) for (const seed of [5, 6]) {
      KeepyUppy.start(mode, seed);
      const M = J.MODES[mode], dt = 1 / 60, LAG = 0.15, seen = {};
      let lastBounce = -1e9, drops = [];
      for (let i = 0; i < 150 * 60 && KeepyUppy.state() === "play"; i++) {
        const now = KeepyUppy.now(), L = KeepyUppy.landings();
        for (const l of L) { const k = l.id + ":" + l.t.toFixed(4); if (!(k in seen)) seen[k] = now; }
        let vel = { x: 0, z: 0 };
        const ready = L.filter((l) => now - seen[l.id + ":" + l.t.toFixed(4)] >= LAG);
        if (now - lastBounce >= LAG && ready.length) {
          const g = ready[0], t = KeepyUppy.tramp(), dx = g.x - t.x, dz = g.z - t.z, d = Math.hypot(dx, dz), stop = 0.8 * M.catchR;
          if (d > stop) { const v = Math.min(M.speed, (d - stop * 0.999) / dt); vel = { x: dx / d * v, z: dz / d * v }; }
        }
        const b = KeepyUppy.bounces(), l0 = KeepyUppy.lives(), n = KeepyUppy.alive();
        KeepyUppy.step(dt, vel);
        if (KeepyUppy.bounces() > b) lastBounce = KeepyUppy.now();
        if (KeepyUppy.lives() < l0) drops.push(n);
        if (KeepyUppy.lives() < 2) break;
      }
      out.push({ mode, seed, drops, most: KeepyUppy.most(), bounces: KeepyUppy.bounces() });
    }
    KeepyUppy.silent(false);
    const promise = ["2d", "3d"].map((m) => { const M = J.MODES[m]; return { m, lag: +(J.LAG * M.speed * J.REACH).toFixed(3), free: +(J.FREE * M.catchR).toFixed(3) }; });
    return { out, promise };
  });
  check("keepy-uppy: a player a moment slow, stopping at the mat's edge, drops none until six or more props are up, in either mode; with no time to spare a landing is within the mat's own reach",
    slow.out.every((r) => r.drops.every((n) => n >= 6) && r.most >= 6) && slow.promise.every((q) => q.lag <= q.free), slow);

  // ---- a bounce scores the props in the air; a new best is kept as it's
  // passed; a prop joins after the bounces it should, fired from a cannon
  const scoring = await p.evaluate(() => {
    localStorage.removeItem("keepyuppy_best_2d");
    KeepyUppy.start("2d", 9); KeepyUppy.silent(true);
    const first = KeepyUppy.catchNext(), s1 = KeepyUppy.score(), kept1 = Number(localStorage.getItem("keepyuppy_best_2d"));
    const need = KeepyUppy.juggle.joinAfter(1);
    let joined = -1;
    for (let i = 1; i < need + 3 && KeepyUppy.state() === "play"; i++) { KeepyUppy.catchNext(); if (joined < 0 && KeepyUppy.alive() === 2) joined = KeepyUppy.bounces(); }
    KeepyUppy.silent(false);
    return { first, s1, kept1, need, joined, target: KeepyUppy.target(), score: KeepyUppy.score(), kept: Number(localStorage.getItem("keepyuppy_best_2d")), hud: document.getElementById("hud-props").textContent };
  });
  check("keepy-uppy: a bounce scores the props in the air and a new best is kept at once; after " + scoring.need + " bounces a second prop is fired in (the HUD says 2 props)",
    scoring.first && scoring.s1 === 1 && scoring.kept1 === 1 && scoring.joined === scoring.need && scoring.target === 2 && scoring.kept === scoring.score && scoring.hud === "2 props", scoring);

  // ---- a drop costs a nose; the third ends the show; the end card says
  // what's done, ignores Space for a moment, then plays again; Backspace goes to the modes
  const drops = await p.evaluate(() => {
    localStorage.setItem("keepyuppy_best_3d", "999999");
    KeepyUppy.start("3d", 4);
    KeepyUppy.catchNext(); KeepyUppy.catchNext();
    const d1 = KeepyUppy.dropNext(), l1 = KeepyUppy.lives(), noses = document.querySelectorAll("#hud-lives i.lost").length;
    KeepyUppy.dropNext(); KeepyUppy.dropNext();
    const atThird = KeepyUppy.state();
    for (let i = 0; i < 200 && KeepyUppy.state() === "play"; i++) KeepyUppy.step(1 / 60, { x: 0, z: 0 });
    document.dispatchEvent(new KeyboardEvent("keydown", { key: " ", code: "Space", bubbles: true }));
    return { d1, l1, noses, atThird, state: KeepyUppy.state(), title: document.getElementById("over-title").textContent, msg: document.getElementById("over-msg").textContent, stats: document.getElementById("over-stats").textContent };
  });
  await wait(p, 900);
  await p.keyboard.press("Space"); await p.waitForTimeout(200);
  const again = await p.evaluate(() => ({ state: KeepyUppy.state(), mode: KeepyUppy.mode(), lives: KeepyUppy.lives() }));
  await p.evaluate(() => { for (let k = 0; k < 3; k++) KeepyUppy.dropNext(); for (let i = 0; i < 200 && KeepyUppy.state() === "play"; i++) KeepyUppy.step(1 / 60, { x: 0, z: 0 }); });
  await wait(p, 900);
  await p.keyboard.press("Backspace"); await p.waitForTimeout(200);
  const back = await p.evaluate(() => ({ state: KeepyUppy.state(), menu: !document.getElementById("menu").hidden }));
  check("keepy-uppy: a drop costs a nose (shown); the third ends the show a moment later, the card giving the score and the bounces, no record under a high best; it ignores Space for a moment, then plays again; Backspace goes to the modes",
    drops.d1 && drops.l1 === 2 && drops.noses === 1 && drops.atThird === "play" && drops.state === "over" && drops.title === "The show is over" && drops.msg === "2" &&
      /^2 bounces · 1 prop in the air at once/.test(drops.stats) && /best: 999999/.test(drops.stats) && again.state === "play" && again.mode === "3d" && again.lives === 3 && back.state === "menu" && back.menu,
    { drops, again, back });
  await done(p, "play");

  // ---- the spotlights switch: it wears L and starts on; L turns it off (kept,
  // the label saying so) and the landing marks go from the ring; a show
  // without them keeps a best of its own, the plain best as it was
  p = await open();
  const sw0 = await p.evaluate(() => { const e = document.getElementById("opt-spots"); return { cap: e.getAttribute("data-gs-key"), on: e.getAttribute("aria-pressed"), spots: KeepyUppy.spots() }; });
  const markOf = async (mode) => {
    await p.evaluate((m) => { KeepyUppy.start(m, 12); KeepyUppy.silent(true); let n = null; for (let i = 0; i < 300 && !(n = KeepyUppy.next()); i++) KeepyUppy.step(1 / 60, { x: 0, z: 0 }); }, mode);
    await p.waitForTimeout(120);
    const d = await p.evaluate(() => KeepyUppy.drawn());
    await p.evaluate(() => { KeepyUppy.silent(false); KeepyUppy.toMenu(); });
    return d.marks;
  };
  const marksOn = [await markOf("2d"), await markOf("3d")];
  await p.keyboard.press("l"); await p.waitForTimeout(80);
  const sw1 = await p.evaluate(() => ({ on: document.getElementById("opt-spots").getAttribute("aria-pressed"), label: document.getElementById("spots-state").textContent, stored: localStorage.getItem("keepyuppy_spots"), spots: KeepyUppy.spots() }));
  const marksOff = [await markOf("2d"), await markOf("3d")];
  const own = await p.evaluate(() => {
    localStorage.removeItem("keepyuppy_best_2d"); localStorage.removeItem("keepyuppy_best_2d_nospot");
    KeepyUppy.start("2d", 3); KeepyUppy.silent(true); KeepyUppy.catchNext(); KeepyUppy.catchNext();
    for (let k = 0; k < 3; k++) KeepyUppy.dropNext();
    for (let i = 0; i < 200 && KeepyUppy.state() === "play"; i++) KeepyUppy.step(1 / 60, { x: 0, z: 0 });
    KeepyUppy.silent(false);
    return { nospot: localStorage.getItem("keepyuppy_best_2d_nospot"), plain: localStorage.getItem("keepyuppy_best_2d"), card: document.getElementById("over-stats").textContent };
  });
  await p.evaluate(() => KeepyUppy.toMenu());
  const bestsLine = await p.evaluate(() => document.getElementById("bests").textContent);
  check("keepy-uppy: the spotlights switch wears L and starts on; L turns it off (kept, the label says so) and the landing marks leave the ring in 2D and 3D",
    sw0.cap === "L" && sw0.on === "true" && sw0.spots && marksOn.every((n) => n >= 1) && sw1.on === "false" && sw1.label === "off" && sw1.stored === "0" && !sw1.spots && marksOff.every((n) => n === 0),
    { sw0, sw1, marksOn, marksOff });
  check("keepy-uppy: a show without spotlights keeps a best of its own (the plain best as it was), and the card and the menu say so",
    own.nospot === "2" && own.plain === null && /no spotlights/.test(own.card) && /new 2D record without spotlights/.test(own.card) && bestsLine === "best shows without spotlights: 2D 2", { own, bestsLine });
  await p.keyboard.press("l"); await p.waitForTimeout(80);
  await done(p, "spotlights");

  // ---- one shadow a prop: in 2D always on the floor (under the trampoline
  // too, where the floor shows between its legs), in 3D on the trampoline's mat
  // while it's over it (the floor there is hidden); the trampoline put under
  // the next landing, the frame or two before it comes down (when the prop is
  // over the mat's middle, not crossing its edge, where its shadow is split)
  p = await open();
  const shade = {};
  for (const mode of ["2d", "3d"]) {
    shade[mode] = await p.evaluate((m) => { KeepyUppy.start(m, 21); KeepyUppy.silent(true); let n = null; for (let i = 0; i < 300 && !(n = KeepyUppy.next()); i++) KeepyUppy.step(1 / 60, { x: 0, z: 0 });
      KeepyUppy.place(n.x, n.z); while (KeepyUppy.now() < n.t - 0.04) KeepyUppy.step(1 / 60, { x: 0, z: 0 });
      KeepyUppy.frame(); const s = KeepyUppy.shadows(); KeepyUppy.silent(false); KeepyUppy.toMenu();
      return { onMat: s.mat.includes(n.id), onFloor: s.floor.includes(n.id) }; }, mode);
  }
  check("keepy-uppy: a prop coming down on the trampoline casts one shadow: on the floor in 2D, on the mat in 3D",
    shade["2d"].onFloor && !shade["2d"].onMat && shade["3d"].onMat && !shade["3d"].onFloor, shade);
  await done(p, "one shadow");

  // ---- the bounce's contact: a bot catches every prop somewhere on the mat,
  // a frame drawn each step. In 2D a prop never sinks into the mat (its bottom
  // stays on or over the mat's top, the mat giving under it), and at every
  // bounce one frame has it touching; here and on a phone (the ring stretched
  // tall). In 3D, a prop over the trampoline is always drawn after it.
  const contact = async (page, m, frames) => page.evaluate(([m, frames]) => {
    KeepyUppy.start(m, 7); KeepyUppy.silent(true);
    let rnd = 12345; const rand = () => (rnd = (rnd * 16807) % 2147483647) / 2147483647;
    const offs = {}, seen = [], bounces = [];
    let b0 = KeepyUppy.bounces(), next = null, early = 0;
    for (let f = 0; f < frames && KeepyUppy.state() === "play"; f++) {
      const n = KeepyUppy.next();
      if (n) {
        const key = n.id + ":" + n.t;
        if (!(key in offs)) offs[key] = { x: (rand() - 0.5) * (m === "2d" ? 1.2 : 0.9), z: m === "2d" ? 0 : (rand() - 0.5) * 0.9 };
        KeepyUppy.place(n.x + offs[key].x, n.z + offs[key].z); next = n;
      }
      KeepyUppy.step(1 / 60, { x: 0, z: 0 });
      if (KeepyUppy.bounces() > b0) { bounces.push({ t: next.t, id: next.id }); b0 = KeepyUppy.bounces(); }
      KeepyUppy.frame();
      const tc = KeepyUppy.touch();
      early += tc.filter((x) => x.early).length;
      seen.push({ t: KeepyUppy.now(), tc: tc.filter((x) => !x.early) });
    }
    let sink = 0, worst = 0, touched = 0;
    seen.forEach((fr) => fr.tc.forEach((x) => { const d = x.bottom - x.top; if (d > 1.5) { sink++; worst = Math.max(worst, d); } }));
    bounces.forEach((b) => {
      let best = 1e9;
      seen.forEach((fr) => { if (Math.abs(fr.t - b.t) <= 1 / 60 + 1e-9) fr.tc.forEach((x) => { if (x.id === b.id) best = Math.min(best, Math.abs(x.bottom - x.top)); }); });
      if (best <= 2) touched++;
    });
    KeepyUppy.silent(false); KeepyUppy.toMenu();
    return { bounces: bounces.length, touched, sink, worst: +worst.toFixed(1), early };
  }, [m, frames]);
  p = await open();
  const c2 = await contact(p, "2d", 900), c3 = await contact(p, "3d", 900);
  await done(p, "contact");
  const phoneCtx = await lib.newContext(browser, { viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true });
  p = await open(phoneCtx);
  const c2p = await contact(p, "2d", 900);
  await done(p, "contact on a phone");
  await phoneCtx.close();
  check("keepy-uppy: in 2D a prop never sinks into the mat and touches it at every bounce, here and on a phone",
    c2.bounces >= 6 && c2.touched === c2.bounces && c2.sink === 0 && c2p.bounces >= 6 && c2p.touched === c2p.bounces && c2p.sink === 0, { c2, c2p });
  check("keepy-uppy: in 3D a prop over the trampoline is never drawn behind it", c3.bounces >= 6 && c3.early === 0, c3);

  // ---- paused, the show holds still and the keys steer nothing
  p = await open();
  await p.evaluate(() => { KeepyUppy.start("2d", 2); KeepyUppy.place(0, 0); }); await p.waitForTimeout(150);
  await p.keyboard.press("p"); await p.waitForTimeout(100);
  const t0 = await p.evaluate(() => KeepyUppy.now());
  await p.keyboard.down("ArrowRight"); await p.waitForTimeout(400); await p.keyboard.up("ArrowRight");
  const held = await p.evaluate(() => ({ t: KeepyUppy.now(), x: KeepyUppy.tramp().x }));
  await p.keyboard.press("p"); await p.waitForTimeout(100);
  await p.keyboard.down("ArrowRight"); await p.waitForTimeout(300); await p.keyboard.up("ArrowRight");
  const moved = await p.evaluate(() => ({ t: KeepyUppy.now(), x: KeepyUppy.tramp().x }));
  check("keepy-uppy: paused, the show holds still and → steers nothing; resumed, it steers", held.t === t0 && held.x === 0 && moved.t > t0 + 0.2 && moved.x > 0.5, { t0, held, moved });
  await done(p, "pause");

  // ---- a finger (here the mouse, held) on the ring sends the trampoline there, at its own speed
  p = await open();
  const drag = {};
  for (const mode of ["2d", "3d"]) {
    await p.evaluate((m) => { KeepyUppy.start(m, 8); KeepyUppy.place(0, 0); }, mode);
    const want = mode === "2d" ? { x: 3, z: 0 } : { x: -2.5, z: 2 };
    const s = await p.evaluate((w) => KeepyUppy.screenOf(w.x, w.z), want);
    await p.mouse.move(s.x, s.y); await p.mouse.down();
    // (the page's own frames run on while the button is down: the step is measured from where it is)
    const r = await p.evaluate(() => { const tg = KeepyUppy.finger(), from = KeepyUppy.tramp(); KeepyUppy.step(0.1); const mid = KeepyUppy.tramp(); for (let i = 0; i < 60; i++) KeepyUppy.step(1 / 60); return { tg, from, mid, end: KeepyUppy.tramp(), speed: KeepyUppy.juggle.MODES[KeepyUppy.mode()].speed }; });
    await p.mouse.up();
    const after = await p.evaluate(() => KeepyUppy.finger());
    drag[mode] = Object.assign(r, { want, after });
  }
  const near = (a, b, e) => Math.hypot(a.x - b.x, a.z - b.z) <= e;
  check("keepy-uppy: a finger on the ring (the mouse, held) sends the trampoline there at no more than its own speed, in 2D and in 3D, and lifted, lets it be",
    ["2d", "3d"].every((m) => { const d = drag[m]; return near(d.tg, d.want, 0.05) && Math.hypot(d.mid.x - d.from.x, d.mid.z - d.from.z) <= d.speed * 0.1 + 1e-6 && near(d.end, d.want, 0.05) && d.after === null; }), drag);
  await done(p, "finger");

  // ---- Visual FX off: the props don't turn (on, they do)
  const turn = {};
  for (const off of [false, true]) {
    const q = await open(null, { before: (pg) => pg.addInitScript((off) => { try { localStorage.setItem("reduceMotion:keepy-uppy", off ? "1" : "0"); } catch (e) {} }, off) });
    turn[off ? "off" : "on"] = await q.evaluate(() => {
      KeepyUppy.start("2d", 1);
      let n = null; for (let i = 0; i < 300 && !(n = KeepyUppy.next()); i++) KeepyUppy.step(1 / 60, { x: 0, z: 0 });
      const a = KeepyUppy.spin(n.id); for (let i = 0; i < 20; i++) KeepyUppy.step(1 / 60, { x: 0, z: 0 });
      return [a, KeepyUppy.spin(n.id)];
    });
    await done(q, "FX " + (off ? "off" : "on"));
  }
  check("keepy-uppy: with Visual FX on a prop turns in the air; with it off it holds still",
    turn.on[0] !== undefined && turn.on[1] !== turn.on[0] && turn.off[0] === undefined && turn.off[1] === undefined, turn);

  // ---- the crowd: with Visual FX on it's never quite still (a member moves
  // between two moments, a little: under a head's height) and a bounce lifts
  // its cheer; with FX off it holds where it is and a bounce lifts nothing
  const crowd = {};
  for (const off of [false, true]) {
    const q = await open(null, { before: (pg) => pg.addInitScript((off) => { try { localStorage.setItem("reduceMotion:keepy-uppy", off ? "1" : "0"); } catch (e) {} }, off) });
    const a = await q.evaluate(() => { KeepyUppy.start("2d", 1); KeepyUppy.silent(true); const c0 = KeepyUppy.crowd(); KeepyUppy.catchNext(); return { c0, c1: KeepyUppy.crowd() }; });
    const lifts = [];
    for (let i = 0; i < 6; i++) { await q.waitForTimeout(90); lifts.push(await q.evaluate(() => KeepyUppy.crowd().lift)); }
    crowd[off ? "off" : "on"] = { cheer0: a.c0.cheer, cheer1: a.c1.cheer, spread: +(Math.max(...lifts) - Math.min(...lifts)).toFixed(3), most: +Math.max(...lifts).toFixed(3) };
    await q.evaluate(() => KeepyUppy.silent(false));
    await done(q, "crowd, FX " + (off ? "off" : "on"));
  }
  check("keepy-uppy: with Visual FX on the crowd moves a little (never still, never above a head's height) and cheers a bounce; with it off it holds still",
    crowd.on.spread > 0.02 && crowd.on.most < 1.2 && crowd.on.cheer1 > crowd.on.cheer0 && crowd.off.spread === 0 && crowd.off.cheer1 === 0, crowd);

  // ---- Visual FX turned off on the menu: the act behind the card stops where
  // it is (the same picture as the frame before), held there; on again it
  // goes on. The page's clock is run by hand
  {
    const c = await lib.newContext(browser);
    const q = await lib.open(c, base, "games/keepy-uppy/", { before: async (pg) => { await pg.clock.install(); await pg.addInitScript(() => { try { localStorage.setItem("reduceMotion:keepy-uppy", "0"); } catch (e) {} }); } });
    await q.clock.pauseAt(await q.evaluate(() => Date.now()) + 500);
    const shot = () => q.evaluate(() => ({ img: document.getElementById("stage").toDataURL(), demo: KeepyUppy.demo() }));
    const flip = () => q.evaluate(() => document.querySelector(".rm-toggle").click());
    await q.clock.runFor(1500);
    const a = await shot();
    await flip(); await q.clock.runFor(100);
    const b = await shot();
    await q.clock.runFor(1500);
    const still = await shot();
    await flip(); await q.clock.runFor(1500);
    const on = await shot();
    check("keepy-uppy: Visual FX turned off on the menu stops the act behind the card where it is (the same picture as the frame before), held there; on again it goes on",
      a.demo.alive > 0 && a.img === b.img && b.img === still.img && still.demo.t === b.demo.t && on.img !== still.img && on.demo.t > still.demo.t + 1,
      { same: a.img === b.img, held: b.img === still.img, t: [a.demo.t, b.demo.t, still.demo.t, on.demo.t], alive: a.demo.alive });
    check("keepy-uppy (FX on the menu): no page errors", q.errs.length === 0, q.errs);
    await c.close();
  }
};
