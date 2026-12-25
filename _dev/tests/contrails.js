// Contrails. The rules (sky.js, run here in Node as well as in the page):
// every jet moves on the same tick, so two jets flying at each other from
// next door both go down (no passing through), as do two entering one cell;
// both down at once with no one left is a drawn round; a turn back the way
// a jet (or its last kept turn) heads is no turn, two quick turns make a
// U-turn a row over; in Fade the oldest contrail clears after its time and
// in Linger never; a seed flies the same match again; Normal and Hard
// rivals never fly into a wall or a contrail with an open way beside them,
// Hard beats Normal and Normal beats Easy, and every match ends.
// The page: it opens on the menu (keys C T, None to Three, E N H, L F, kept
// across a reload) and takes off on Space; alone the arrows and W A S D
// both fly your jet, two pilots Red has W A S D and Gold the arrows, a held
// key's repeats turn nothing; a countdown, then the round, and leaving only
// asks once it's flying; paused, the sky holds still; a swipe turns your
// jet, and with two pilots each half of the sky is a pilot's; the sky's box
// sits in the middle of the room under the score strip, clear of it, with
// no page scroll on a laptop or a phone; a round's result goes on the
// strip, the match ends at 3 with the end card and the record kept, which
// ignores keys for a moment and then flies again on Space and goes to the
// menu on Backspace; with Visual FX off the menu's sky stops where it is.
const path = require("path");
module.exports = async ({ browser, base, check, lib }) => {
  const Sky = require(path.join(lib.ROOT, "games", "contrails", "sky.js"));

  // ---- the rules, in Node
  // a round on a small sky with jets set where a check wants them
  const setUp = (jets, o) => {
    const M = new Sky.Match(Object.assign({ cols: 20, rows: 12, pilots: 2, rivals: 0, seed: 1 }, o || {}));
    const R = M.round;
    R.owner.fill(0);
    jets.forEach((s, i) => {
      const j = R.jets[i], c = s.y * R.cols + s.x;
      Object.assign(j, { cell: c, prev: c, dir: s.dir, trail: [c], ticks: [0], tail: 0 });
      R.owner[c] = i + 1;
    });
    return M;
  };
  {
    const swap = setUp([{ x: 5, y: 5, dir: 1 }, { x: 6, y: 5, dir: 3 }]); swap.tick();
    const meet = setUp([{ x: 5, y: 5, dir: 1 }, { x: 7, y: 5, dir: 3 }]); meet.tick();
    const r1 = swap.round, r2 = meet.round;
    check("contrails rules: two jets flying at each other from next door both go down (no passing through), and so do two entering one cell; with no one left the round is drawn and scores nothing",
      r1.jets.every((j) => !j.alive) && r1.over && r1.winner === "draw" && r2.jets.every((j) => !j.alive && j.crash.cause === "jet") && r2.winner === "draw" &&
      swap.score.p1 === 0 && swap.score.p2 === 0,
      { swap: r1.jets.map((j) => j.crash), meet: r2.jets.map((j) => j.crash), winner: [r1.winner, r2.winner] });
  }
  {
    const M = setUp([{ x: 5, y: 5, dir: 1 }, { x: 15, y: 9, dir: 3 }]), R = M.round;
    const back = R.press(0, 3), up = R.press(0, 0), sneak = R.press(0, 2), q = R.jets[0].queue.slice();
    const M2 = setUp([{ x: 5, y: 5, dir: 1 }, { x: 15, y: 9, dir: 3 }]), R2 = M2.round;
    R2.press(0, 0); R2.press(0, 3); M2.tick(); M2.tick();
    const j = R2.jets[0];
    check("contrails rules: a turn back the way the jet heads is no turn, nor one back from its last kept turn (right, up, down can't sneak a U-turn), and two quick turns (up, then left) make a U-turn a row over",
      back === false && up === true && sneak === false && q.join() === "0" && j.alive && j.dir === 3 && j.cell === 4 * 20 + 4,
      { back, up, sneak, q, dir: j.dir, at: [j.cell % 20, Math.floor(j.cell / 20)] });
  }
  {
    const fade = setUp([{ x: 1, y: 2, dir: 1 }, { x: 1, y: 8, dir: 1 }], { fade: true, cols: 200, level: "normal" });
    const linger = setUp([{ x: 1, y: 2, dir: 1 }, { x: 1, y: 8, dir: 1 }], { cols: 200, level: "normal" });
    const first = 2 * 200 + 1, life = fade.round.lifeAt(0), later = fade.round.lifeAt(100);
    let clearedAt = -1;
    for (let t = 1; t <= life + 2; t++) { fade.tick(); linger.tick(); if (clearedAt < 0 && fade.round.owner[first] === 0) clearedAt = fade.round.t; }
    check("contrails rules: in Fade the oldest contrail clears once its time is up (5 s at the start of a round, a little longer each second flown), and in Linger it never does",
      life === 50 && later === 80 && clearedAt === 50 && linger.round.owner[first] === 1 && fade.round.jets.every((j) => j.alive),
      { life, later, clearedAt, linger: linger.round.owner[first] });
  }
  // whole matches between rivals: the same seed flies the same match, and every match ends
  const playOut = (ais, seed, fade, watch) => {
    const M = new Sky.Match({ cpuOnly: true, ais, rivals: ais.length, seed, fade, cols: 40, rows: 24, level: "normal" });
    let rounds = 0, ticks = 0;
    while (!M.over && rounds < 30) {
      while (!M.round.over && ticks < 200000) { if (watch) watch(M.round); M.tick(); ticks++; }
      if (watch) watch(M.round, true);
      rounds++;
      if (!M.over) M.newRound();
    }
    return { M, rounds, ticks };
  };
  {
    const a = playOut(["hard", "normal", "easy", "hard"], 7, false), b = playOut(["hard", "normal", "easy", "hard"], 7, false);
    const sig = (r) => JSON.stringify({ w: r.M.winner, s: r.M.score, t: r.ticks, n: r.rounds });
    check("contrails rules: a seed flies the same match again, the rivals' choices and all", sig(a) === sig(b) && a.M.over, { a: sig(a), b: sig(b) });
  }
  {
    // before each tick, which Normal or Hard jets have an open way; after it,
    // none of those went down by a wall or a contrail (two entering one cell is a gamble, not a blunder)
    const blunders = [];
    let had = null;
    const watch = (R, end) => {
      if (had) R.jets.forEach((j) => { if (had[j.id] && !j.alive && j.diedAt === R.t && j.crash.cause !== "jet") blunders.push({ ai: j.ai, cause: j.crash.cause, t: R.t }); });
      if (end) { had = null; return; }
      had = R.jets.map((j) => j.alive && (j.ai === "normal" || j.ai === "hard") && [0, 1, 2, 3].some((d) => d !== (j.dir + 2) % 4 && R.free(R.step(j.cell, d))));
    };
    const ends = [];
    for (let s = 1; s <= 4; s++) {
      for (const fade of [false, true]) {
        const r = playOut(s % 2 ? ["hard", "normal", "normal", "hard"] : ["normal", "hard", "hard", "normal"], s, fade, watch);
        ends.push(r.M.over);
      }
    }
    check("contrails rules: Normal and Hard rivals never fly into a wall or a contrail while an open way is beside them, and every match ends", blunders.length === 0 && ends.every(Boolean), { blunders: blunders.slice(0, 5), ends });
  }
  {
    const duel = (x, y, n) => {
      let wins = 0;
      for (let s = 1; s <= n; s++) { const ais = s % 2 ? [x, y] : [y, x], r = playOut(ais, 100 + s, s % 3 === 0); if (r.M.winner === "j" + ais.indexOf(x)) wins++; }
      return wins;
    };
    const hn = duel("hard", "normal", 6), ne = duel("normal", "easy", 6);
    check("contrails rules: Hard beats Normal and Normal beats Easy, nearly every match (of 6, each from both sides)", hn >= 5 && ne >= 5, { hardOverNormal: hn, normalOverEasy: ne });
  }

  // ---- the page
  const ctx = await lib.newContext(browser, { viewport: { width: 1707, height: 870 } });
  const open = (c, opts) => lib.open(c || ctx, base, "games/contrails/", opts);
  const done = async (p, what) => { check("contrails " + what + ": no page errors", p.errs.length === 0, p.errs); await p.close(); };

  // the menu, its keys and the pick kept
  let p = await open();
  const first = await p.evaluate(() => ({ state: Contrails.state(), menu: !document.getElementById("menu").hidden, hud: document.getElementById("hud").hidden,
    caps: [...document.querySelectorAll("#menu .seg button")].filter((b) => b.getClientRects().length).map((b) => b.textContent.trim() + ":" + b.getAttribute("data-gs-key")),
    play: document.getElementById("play").getAttribute("data-gs-key") }));
  for (const k of ["t", "2", "h", "f"]) { await p.keyboard.press(k); await p.waitForTimeout(40); }
  const set1 = await p.evaluate(() => Contrails.setup());
  await p.reload({ waitUntil: "domcontentloaded" }); await p.waitForSelector(".mute-toggle"); await p.waitForTimeout(300);
  const set2 = await p.evaluate(() => ({ s: Contrails.setup(), on: [...document.querySelectorAll("#menu .seg button.on")].map((b) => b.textContent.trim()), lbl: document.getElementById("level-lbl").textContent }));
  check("contrails: it opens on the menu (no score strip); the choices wear C T, One to Three, E N H, L F and Take off Space or Enter; T, 2, H, F pick two pilots with two rival jets, Hard and Fade, kept across a reload",
    first.state === "menu" && first.menu && first.hud && first.play === "Space or Enter" &&
    first.caps.join() === "vs CPU:C,2 pilots:T,One:1,Two:2,Three:3,Easy:E,Normal:N,Hard:H,Linger:L,Fade:F" &&
    set1.pilots === 2 && set1.rivals2 === 2 && set1.level === "hard" && set1.trails === "fade" &&
    JSON.stringify(set2.s) === JSON.stringify(set1) && set2.on.join() === "2 pilots,Two,Hard,Fade" && set2.lbl === "CPU",
    { first, set1, set2 });
  // two pilots and no rivals: the row is the pace, not the CPU
  await p.keyboard.press("0"); await p.waitForTimeout(40);
  const pace = await p.evaluate(() => ({ lbl: document.getElementById("level-lbl").textContent, none: !document.querySelector('#pick-rivals [data-v="0"]').hidden, three: document.querySelector('#pick-rivals [data-v="3"]').hidden }));
  await p.keyboard.press("c"); await p.waitForTimeout(40);
  const solo = await p.evaluate(() => ({ lbl: document.getElementById("level-lbl").textContent, none: document.querySelector('#pick-rivals [data-v="0"]').hidden, rivals: Contrails.setup().rivals1 }));
  check("contrails: two pilots with no rivals call the level row Pace (None shown, Three not); back to vs CPU it's CPU again, None hidden and the count alone kept",
    pace.lbl === "Pace" && pace.none && pace.three && solo.lbl === "CPU" && solo.none && solo.rivals === 1, { pace, solo });
  await p.keyboard.press("Space"); await p.waitForTimeout(150);
  const took = await p.evaluate(() => ({ state: Contrails.state(), phase: Contrails.phase(), hud: !document.getElementById("hud").hidden, menu: document.getElementById("menu").hidden, guard: GameShell.leaveActive() }));
  await p.evaluate(() => { Contrails.silent(true); Contrails.go(); Contrails.tick(1); });
  const flying = await p.evaluate(() => GameShell.leaveActive());
  check("contrails: Space takes off into the countdown with the score strip up; leaving doesn't ask in the countdown, and does once the round is flying",
    took.state === "play" && took.phase === "count" && took.hud && took.menu && took.guard === false && flying === true, { took, flying });
  await done(p, "menu");

  // the keys: alone both sets fly your jet; two pilots each has their own; a repeat turns nothing
  p = await open();
  const keys = async (pilots, key, repeat) => {
    await p.evaluate((n) => { Contrails.silent(true); Contrails.seed(3); Contrails.start({ pilots: n, rivals: n === 1 ? 1 : 0, level: "easy" }); }, pilots);
    await p.evaluate(([key, repeat]) => document.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, repeat })), [key, !!repeat]);
    return p.evaluate(() => Contrails.jets().map((j) => j.queue.join("")));
  };
  const k1 = await keys(1, "ArrowUp"), k2 = await keys(1, "w"), k3 = await keys(2, "w"), k4 = await keys(2, "ArrowUp"), k5 = await keys(1, "ArrowUp", true);
  check("contrails: alone, ↑ and W both turn your jet; two pilots, W turns Red and ↑ turns Gold only; a held key's repeat turns nothing",
    k1.join() === "0," && k2.join() === "0," && k3.join() === "0," && k4.join() === ",0" && k5.join() === ",", { k1, k2, k3, k4, k5 });
  // paused, the sky holds still
  await p.evaluate(() => { Contrails.start({ pilots: 1, rivals: 1, level: "easy" }); Contrails.go(); });
  await p.keyboard.press("p");
  const t0 = await p.evaluate(() => Contrails.round().t);
  await p.waitForTimeout(600);
  const t1 = await p.evaluate(() => Contrails.round().t);
  await p.keyboard.press("p");
  await p.waitForFunction((t) => Contrails.round().t > t || Contrails.phase() !== "fly", t1, { timeout: 8000 }).catch(() => {});
  const t2 = await p.evaluate(() => Contrails.round().t);
  check("contrails: paused, the sky holds still, and resumed it flies on", t1 === t0 && (t2 > t1 || t2 === 0), { t0, t1, t2 });
  await done(p, "keys");

  // a swipe turns your jet; two pilots, each half of the sky is a pilot's
  p = await open();
  const swipe = async (x, y, dx, dy) => {
    await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + dx / 2, y + dy / 2); await p.mouse.move(x + dx, y + dy); await p.mouse.up();
    return p.evaluate(() => Contrails.jets().map((j) => j.queue.join("")));
  };
  await p.evaluate(() => { Contrails.silent(true); Contrails.start({ pilots: 1, rivals: 1, level: "easy" }); });
  const sw1 = await swipe(1400, 600, 0, -80);
  await p.evaluate(() => { Contrails.start({ pilots: 2, rivals: 0, level: "easy" }); });
  const sw2 = await swipe(400, 400, 0, 80), sw3 = await swipe(1300, 400, 0, -80);
  check("contrails: a swipe turns your jet (wherever it starts); with two pilots one on the left half turns Red, one on the right Gold",
    sw1.join() === "0," && sw2.join() === "2," && sw3.join() === "2,0", { sw1, sw2, sw3 });
  await done(p, "swipes");

  // the sky's box: in the middle of the room under the score strip, clear of it, no page scroll
  const fit = async (opts, name) => {
    const c = await lib.newContext(browser, opts);
    const q = await open(c);
    const menuScroll = await q.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    await q.evaluate(() => { Contrails.silent(true); Contrails.start({ pilots: 1, rivals: 3 }); });
    await q.waitForTimeout(100);
    const r = await q.evaluate(() => {
      const b = Contrails.box(), hud = document.getElementById("hud").getBoundingClientRect();
      return { b, hudBottom: hud.bottom, above: b.y - b.padT, below: b.H - 12 - (b.y + b.h), left: b.x, right: b.W - b.x - b.w,
        scroll: [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight] };
    });
    check("contrails " + name + ": the sky's box is in the middle of the room under the score strip and clear of it, as wide or as tall as fits, with no page scroll on the menu or in play",
      Math.abs(r.above - r.below) <= 1 && Math.abs(r.left - r.right) <= 1 && r.hudBottom <= r.b.y && r.b.y + r.b.h <= r.b.H && (r.above <= 1 || r.left <= 13) &&
      r.scroll[0] <= 0 && r.scroll[1] <= 0 && menuScroll <= 0,
      Object.assign(r, { menuScroll }));
    await q.close(); await c.close();
  };
  const { devices } = require("@playwright/test");
  await fit({ viewport: { width: 1707, height: 870 } }, "laptop 1707x870");
  await fit({ viewport: { width: 1280, height: 600 } }, "short laptop 1280x600");
  await fit(devices["Pixel 7"], "Pixel 7");
  await fit({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, "phone 320x568");

  // a round's result goes on the strip; the match ends at 3, the record kept; the end card's keys
  p = await open();
  await p.evaluate(() => { Contrails.silent(true); Contrails.seed(21); Contrails.start({ pilots: 1, rivals: 1, level: "normal" }); });
  const rounds = [];
  let early = null;
  for (let i = 0; i < 12 && (await p.evaluate(() => Contrails.state())) === "play"; i++) {
    const r = await p.evaluate(() => {
      Contrails.go();
      // you fly straight on; the rival's own choices take it from there
      const w = Contrails.finishRound();
      const out = { w, score: Contrails.score(), strip: [...document.querySelectorAll("#hud .side b")].map((b) => b.textContent).join(":") };
      Contrails.next();
      // (a Space the moment the end card comes up, as from a key held through the last round)
      if (Contrails.state() === "over") { document.dispatchEvent(new KeyboardEvent("keydown", { key: " ", code: "Space", bubbles: true, cancelable: true })); out.early = Contrails.state(); }
      return out;
    });
    rounds.push(r);
    if (r.early) early = r.early;
  }
  const over = await p.evaluate(() => ({ state: Contrails.state(), card: !document.getElementById("over").hidden, title: document.getElementById("over-title").textContent,
    score: document.getElementById("over-score").textContent, rec: localStorage.getItem("contrails_record_normal"), pill: (document.querySelector("#over-stats .best") || {}).textContent }));
  const fin = rounds[rounds.length - 1] || {};
  check("contrails: each round's result goes on the score strip, the match ends when a side has 3, and the end card shows it with the record against Normal kept",
    rounds.length >= 3 && rounds.every((r) => r.strip === r.score.you + ":" + r.score.rivals) && over.state === "over" && over.card &&
    (fin.score.you === 3 || fin.score.rivals === 3) && over.score === fin.score.you + " : " + fin.score.rivals &&
    over.title === (fin.score.you === 3 ? "Match won" : "Match lost") && JSON.parse(over.rec || "{}")[fin.score.you === 3 ? "w" : "l"] === 1 && /^vs Normal: /.test(over.pill || ""),
    { rounds, over });
  await p.waitForTimeout(800);
  await p.keyboard.press("Backspace"); await p.waitForTimeout(100);
  const back = await p.evaluate(() => ({ state: Contrails.state(), menu: !document.getElementById("menu").hidden, rec: document.getElementById("rec").textContent }));
  await p.keyboard.press("Space"); await p.waitForTimeout(100);
  const again = await p.evaluate(() => Contrails.state());
  check("contrails: the end card ignores a key pressed as it comes up, then Backspace goes to the menu (the record shown there) and Space takes off again",
    early === "over" && back.state === "menu" && back.menu && /^Against Normal: \d W · \d L$/.test(back.rec) && again === "play", { early, back, again });
  await done(p, "match");

  // drawn: every jet in the air and its contrail; with Visual FX off the menu's sky stops where it is
  p = await open(null, { before: (q) => q.addInitScript(() => { try { localStorage.setItem("reduceMotion:contrails", "0"); } catch (e) {} }) });
  await p.evaluate(() => { Contrails.silent(true); Contrails.start({ pilots: 1, rivals: 3, level: "easy" }); Contrails.go(); Contrails.tick(6); Contrails.frame(); });
  const drew = await p.evaluate(() => ({ d: Contrails.drawn(), alive: Contrails.jets().filter((j) => j.alive).length }));
  await p.evaluate(() => Contrails.toMenu());
  const sig = () => p.evaluate(() => { const d = Contrails.demo(); return d.roundNo * 100000 + d.round.t + (d.round.over ? 0.5 : 0); });
  const m0 = await sig();
  const moved = await p.waitForFunction((m) => { const d = Contrails.demo(); return d.roundNo * 100000 + d.round.t + (d.round.over ? 0.5 : 0) !== m; }, m0, { timeout: 8000 }).then(() => true, () => false);
  await p.keyboard.press("v"); await p.waitForTimeout(100);
  const off0 = await sig();
  await p.waitForTimeout(700);
  const off1 = await sig();
  check("contrails: every jet in the air is drawn with its contrail; the menu's sky flies on behind the card, and with Visual FX off it stops where it is",
    drew.d.jets.length === drew.alive && drew.d.trails >= drew.alive && moved && off1 === off0, { drew, m0, moved, off0, off1 });
  await done(p, "drawn");

  await ctx.close();
};
