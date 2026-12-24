// Quick Minute: lane changes while paused don't count; after resuming they do.
module.exports = async ({ browser, base, check, lib }) => {
  const ctx = await lib.newContext(browser);
  const p = await lib.open(ctx, base, "games/quick-minute/");
  const card = () => p.evaluate(() => { const g = document.querySelector(".gs-pause:not(.gs-dialog)"); return !!g && !g.hidden; });
  const lane = () => p.evaluate(() => __game.player.lane);
  // a car put right in the player's way: the run ends, the crash card comes up
  const crash = async (pg) => {
    await pg.evaluate(() => __game.obstacles.push({ lane: __game.player.lane, y: 566, w: 44, h: 84, type: "car", color: "#bcc0c6", cx: __game.player.x, pending: false, merging: false, mergeDir: 0, mergeTo: -1, mergeStartY: 0, wc: 0 }));
    await pg.waitForFunction(() => !__game.running && !!document.getElementById("btn-menu"), null, { timeout: 5000 });
  };

  await p.evaluate(() => __game.start("day")); await p.waitForTimeout(100);
  await p.keyboard.press("p"); await p.waitForTimeout(60);
  const paused = await card(), l0 = await lane();
  await p.keyboard.press("ArrowLeft"); await p.keyboard.press("a");
  const l1 = await lane();
  await p.keyboard.press("p"); await p.waitForTimeout(60);
  await p.keyboard.press("ArrowLeft");
  const l2 = await lane();
  check("quick-minute: lane changes while paused don't count; after resuming they do", paused && l0 === 2 && l1 === 2 && l2 === 1, { paused, l0, l1, l2 });

  // the crash card: Esc leaves for the games page, Backspace goes back to the
  // mode menu (Change mode)
  await crash(p);
  await p.keyboard.press("Escape"); await p.waitForTimeout(250);
  await lib.leftBy(p, 1);   // (counted when its request arrives: later on a busy machine)
  const escLeft = p.leaves === 1 && (await p.evaluate(() => !!document.getElementById("btn-menu")));
  await p.keyboard.press("Backspace"); await p.waitForTimeout(100);
  const toModes = await p.evaluate(() => !!document.getElementById("m-day") && document.getElementById("overlay").classList.contains("show"));
  check("quick-minute: on the crash card Esc leaves, Backspace goes back to the mode menu", escLeft && toModes && p.leaves === 1, { escLeft, toModes, leaves: p.leaves });

  // Change mode rebuilds the card: the switches wear their keys as the script
  // ends, before a frame can be drawn (they used to come a frame or two late)
  await p.evaluate(() => __game.start("day")); await p.waitForTimeout(100);
  await crash(p);
  const capsBack = await p.evaluate(async () => {
    document.getElementById("btn-menu").click();
    await Promise.resolve();
    return ["#m-day .t", "#m-night .t", "#m-cycle .t"].map((s) => { const e = document.querySelector(s); return e && e.getAttribute("data-gs-key"); });
  });
  check("quick-minute: Change mode brings the menu back with its keycaps on, with no frame in between",
    capsBack.every(Boolean) && capsBack.indexOf("Space or Enter") >= 0, capsBack);
  check("quick-minute: no page errors", p.errs.length === 0, p.errs);
  await p.close();
  await ctx.close();

  const { devices } = require("@playwright/test");

  // the card over the windscreen: all of it inside (its top isn't cut off),
  // nothing to scroll, and what shows on it: how many of the three how-to-play
  // rules, the three switches (day, night, cycle) and their bests, its name,
  // its buttons, and the two lines that say what night and cycle are
  const cardOf = (pg) => pg.evaluate(() => {
    const r = (e) => e.getBoundingClientRect(), stage = document.getElementById("stage"), card = document.getElementById("card"), ov = document.getElementById("overlay");
    if (!ov.classList.contains("show")) return null;
    const shown = (sel) => Array.from(card.querySelectorAll(sel)).filter((e) => r(e).height > 0);
    return {
      top: Math.round(r(card).top - r(stage).top), gap: Math.round(r(stage).bottom - r(card).bottom), scrolls: ov.scrollHeight - ov.clientHeight,
      rules: shown(".rules li").length, switches: shown(".mode-btn").length,
      bests: shown(".mode-btn .b").filter((b) => /best \d/.test(b.textContent)).length,
      name: shown("h2.nm").length === 1, buttons: shown(".btn").length,
      note: shown("p.note").map((e) => e.textContent).join(" "),
    };
  });
  const inside = (c) => !!c && c.top >= 0 && c.gap >= 0 && c.scrolls <= 0;
  const whole = (c) => inside(c) && c.rules === 3 && c.switches === 3 && /headlights alone.*day and night/.test(c.note);

  // the driver's seat: the dashboard sits under the windscreen and both fit
  // on the screen (a phone's too, nothing wider than it); the speedometer's
  // needle rests at 0 and swings round with the MPH; night mode lights the
  // dials, and going back to the menu puts them out
  for (const [label, opts] of [["desktop", {}], ["phone", devices["iPhone 13"]], ["small phone", Object.assign({}, devices["iPhone 13"], { viewport: { width: 320, height: 568 } })]]) {
    const c = await lib.newContext(browser, opts);
    const q = await lib.open(c, base, "games/quick-minute/");
    const read = () => q.evaluate(() => {
      const r = (e) => e.getBoundingClientRect(), dash = document.getElementById("dash"), stage = document.getElementById("stage");
      const needle = dash && dash.querySelector(".needle"), sp = document.getElementById("value-speed");
      const m = needle ? new DOMMatrix(getComputedStyle(needle).transform) : null;
      return {
        under: !!dash && r(dash).top >= r(stage).bottom - 1, fits: !!dash && r(dash).bottom <= innerHeight + 1, over: document.documentElement.scrollWidth - innerWidth,
        mph: +sp.textContent, set: +sp.parentNode.style.getPropertyValue("--mph"), angle: m ? Math.round(Math.atan2(m.b, m.a) * 180 / Math.PI) : null,
        night: document.body.classList.contains("night"),
      };
    });
    // the speedometer stands up over the dash's top edge, and that part of
    // it is there to see (not trimmed off with the dash's spread of vinyl):
    // just inside its rim at the top, the dial is what's there
    const dial = () => q.evaluate(() => {
      const s = document.getElementById("speedo"), r = s.getBoundingClientRect(), d = document.getElementById("dash").getBoundingClientRect();
      const e = document.elementFromPoint(r.left + r.width / 2, r.top + 4);
      return { above: Math.round(d.top - r.top), shown: !!e && s.contains(e), at: e ? e.id || e.className || e.tagName : null };
    });
    const menu = await read(), menuCard = await cardOf(q), menuDial = await dial();
    // (the first reading a run shows, caught as it is written: a busy machine's
    // late look could find the needle already further on)
    await q.evaluate(() => {
      const sp = document.getElementById("value-speed");
      window.__firstMph = null;
      new MutationObserver((list, ob) => { if (+sp.textContent > 0) { window.__firstMph = +sp.textContent; ob.disconnect(); } }).observe(sp, { childList: true, characterData: true, subtree: true });
      __game.start("night");
    });
    await q.waitForFunction(() => window.__firstMph !== null, null, { timeout: 8000 });
    const first = { mph: await q.evaluate(() => window.__firstMph) };
    await q.waitForFunction((f) => +document.getElementById("value-speed").textContent >= f + 2, first.mph, { timeout: 30000 });   // (it climbs: two mph on)
    await q.evaluate(() => new Promise((r) => setTimeout(r, 500)));   // (the needle eases to its place)
    const drive = await read(), driveDial = await dial();
    await q.evaluate(() => __game.showMenu && __game.showMenu());
    const back = await read();
    check("quick-minute " + label + ": the dashboard is under the windscreen and on the screen, nothing wider than it",
      menu.under && menu.fits && menu.over <= 0 && drive.under && drive.fits && drive.over <= 0, { menu, drive });
    check("quick-minute " + label + ": the needle rests at 0 and swings round with the MPH",
      menu.angle === -135 && drive.mph >= 52 && drive.set === drive.mph && drive.angle > -70 && drive.angle < 100, { menu, drive });
    check("quick-minute " + label + ": a run's speedometer starts at about 50 mph (it read 94), and climbs from there",
      first.mph >= 50 && first.mph <= 53 && drive.mph > first.mph, { first: first.mph, drive: drive.mph });
    // (on the menu the card's dark overlay lies over the bit of it that rises
    // into the windscreen, on purpose: the card's foot is never under the dial)
    check("quick-minute " + label + ": the speedometer stands up over the dash's top edge whole in play, not cut off by the windscreen",
      menuDial.above >= 10 && driveDial.shown, { menuDial, driveDial });
    check("quick-minute " + label + ": night mode lights the dials, the menu puts them out", !menu.night && drive.night && !back.night, { menu: menu.night, drive: drive.night, back: back.night });
    check("quick-minute " + label + ": the whole menu card is inside the windscreen (all three rules, the three switches and what night and cycle mean showing, nothing to scroll)",
      whole(menuCard), menuCard);
    check("quick-minute " + label + " (dashboard): no page errors", q.errs.length === 0, q.errs);
    await q.close();
    await c.close();
  }

  // short screens: a phone's browser bars leave about 550 px, and a laptop's
  // window is often 600 to 700 px tall (the desktop above is 900). The
  // windscreen is at or near its smallest there, and the menu still shows
  // everything on it, for a player with a best saved in every mode (the
  // tallest card): its name, the three rules, the three switches and their bests
  // (a phone's menu went without its name once, to fit). Nothing is left out
  // or cut off to make it fit. The crash card is whole too.
  const bests = (pg) => pg.addInitScript(() => { try { localStorage.setItem("rushhour_best_day", "12345"); localStorage.setItem("rushhour_best_night", "23456"); localStorage.setItem("rushhour_best_cycle", "34567"); } catch (e) {} });
  for (const [w, h, phone] of [[375, 553, true], [360, 560, true], [320, 568, true], [320, 480, true], [320, 664, true], [1366, 657, false], [1280, 600, false], [1280, 500, false]]) {
    const c = await lib.newContext(browser, Object.assign({}, phone ? devices["iPhone 13"] : {}, { viewport: { width: w, height: h } }));
    const q = await lib.open(c, base, "games/quick-minute/", { before: bests });
    const label = "quick-minute, a " + w + " x " + h + (phone ? " phone" : " window");
    const card = await cardOf(q);
    check(label + ": the menu keeps its name, all three rules, the three switches and their bests, and what night and cycle mean, whole inside the windscreen",
      whole(card) && card.bests === 3 && card.name, card);
    await q.evaluate(() => __game.start("day")); await q.waitForTimeout(120);
    await crash(q);
    const over = await cardOf(q);
    check(label + ": the crash card is whole inside the windscreen, both its buttons showing", inside(over) && over.buttons === 2, over);
    await q.close();
    await c.close();
  }

  // the menu's rule names the keys with a keyboard; on a touch-only device it
  // says to tap the left or right side instead. It's the one place: no line
  // under the dash says it again, and the windscreen has that room
  for (const [label, opts] of [["desktop", {}], ["phone", devices["Pixel 7"]]]) {
    const c = await lib.newContext(browser, opts);
    const q = await lib.open(c, base, "games/quick-minute/");
    const t = await q.evaluate(() => ({ hint: !!document.querySelector(".hint"), rule: document.querySelector("#card .rules li").innerText.replace(/\s+/g, " "),
      under: innerHeight - document.getElementById("dash").getBoundingClientRect().bottom, scroll: document.documentElement.scrollHeight > innerHeight + 1,
      // (the windscreen stops at 1.55 times as tall as it is wide: past that the room is left under the dash)
      tallest: (() => { const s = document.getElementById("stage"); return s.offsetHeight >= s.clientWidth * 1.55 - 2; })() }));
    const ok = !t.hint && t.under >= 8 && (t.under <= 30 || t.tallest) && !t.scroll && (label === "desktop"
      ? /^←→ or A \/ D to change lanes \(tap left\/right on mobile\)/.test(t.rule)
      : t.rule === "Tap left or right to change lanes.");
    check("quick-minute " + label + ": the menu's rule " + (label === "desktop" ? "names the keys" : "says to tap left or right, no keys") + ", and no line under the dash says it again (the windscreen has the room, no scroll)", ok, t);
    await q.close();
    await c.close();
  }

  // The cars' lamps. A lamp is painted on a face of the car and shows only
  // when that face does: from behind (a run's camera) a signalling car shows
  // its tail lamp, and the mark round the corner where its side faces the
  // camera, never the lamp on its hidden nose (that one used to be drawn
  // through the car). And at night every car drives with its headlamps on: a
  // beam on the road ahead of each. Read from what one frame fills: the
  // signal's amber, the beams' pale yellow. (Visual FX off: the signals stay
  // lit and the camera stays behind.)
  {
    const c = await lib.newContext(browser);
    const q = await lib.open(c, base, "games/quick-minute/", { before: (pg) => pg.addInitScript(() => { try { localStorage.setItem("reduceMotion:quick-minute", "1"); } catch (e) {} }) });
    // cars: [how many lanes to the side of you, how far up the road, which way it signals]
    const frame = (mode, cars) => q.evaluate(([mode, cars]) => new Promise((res) => {
      const g = __game;
      g.start(mode);
      g.obstacles.length = 0;
      for (const [by, y, dir] of cars) g.obstacles.push({ lane: g.player.lane + by, y: y, w: 44, h: 84, type: "car", color: "#bcc0c6", cx: g.player.x + by * 72, pending: !!dir, merging: false, mergeDir: dir, mergeTo: -1, mergeStartY: 0, wc: 0 });
      const P = CanvasRenderingContext2D.prototype, fill = P.fill, seen = [];
      requestAnimationFrame(() => {
        P.fill = function () { seen.push(String(this.fillStyle)); return fill.apply(this, arguments); };
        requestAnimationFrame(() => { P.fill = fill; res({ amber: seen.filter((s) => s === "#ffb12e").length, beams: seen.filter((s) => /^rgba\(255, 243, 196/.test(s)).length }); });
      });
    }), [mode, cars]);
    const ahead = await frame("day", [[0, 300, 1]]);        // dead ahead: only its tail faces the camera
    const sideOn = await frame("day", [[-1, 300, 1]]);      // a lane to the left, signalling right: that side faces the camera too
    const sideOff = await frame("day", [[-1, 300, -1]]);    // ... signalling left: that side is hidden
    const quiet = await frame("day", [[0, 300, 0]]);
    check("quick-minute: a signalling car shows its lamp only where it can be seen (the tail from behind, round the corner where its side shows), never on its hidden nose",
      ahead.amber === 1 && sideOn.amber === 3 && sideOff.amber === 1 && quiet.amber === 0, { ahead, sideOn, sideOff, quiet });
    const day = await frame("day", [[-2, 250, 0], [2, 250, 0]]), night = await frame("night", [[-2, 250, 0], [2, 250, 0]]);
    // (your own beam is two fills; each of the two cars adds two more)
    check("quick-minute: at night the other cars drive with their headlamps on, a beam on the road ahead of each; by day there are none",
      day.beams === 0 && night.beams >= 6, { day, night });
    check("quick-minute (lamps): no page errors", q.errs.length === 0, q.errs);
    await q.close();
    await c.close();
  }

  // ---- what covers what, on a laptop and on a phone. Two cars level in the
  // lanes beside yours: the outer one is painted first and the one between it
  // and you over it (they were painted by depth alone, so the outer one could
  // cover the inner one). At night your beam is laid on the road before your
  // car is painted (it was painted after, over the car's nose). Read from the
  // order of the frame's fills: the outer cars magenta, the inner ones orange,
  // the beam pale yellow, the tail lamps red.
  for (const [label, dev] of [["laptop", {}], ["phone", Object.assign({}, devices["iPhone 13"], { viewport: { width: 390, height: 664 } })]]) {
    const c = await lib.newContext(browser, dev);
    const q = await lib.open(c, base, "games/quick-minute/", { before: (pg) => pg.addInitScript(() => { try { localStorage.setItem("reduceMotion:quick-minute", "1"); } catch (e) {} }) });
    const order = (mode, cars) => q.evaluate(([mode, cars]) => new Promise((res) => {
      const g = __game;
      g.start(mode);
      g.obstacles.length = 0;
      // (the inner car goes in first: painted by depth alone, it came out under the outer one)
      for (const [by, y, color] of cars) g.obstacles.push({ lane: g.player.lane + by, y: y, w: 44, h: 84, type: "car", color: color, cx: g.player.x + by * 72, pending: false, merging: false, mergeDir: 0, mergeTo: -1, mergeStartY: 0, wc: 0 });
      const P = CanvasRenderingContext2D.prototype, fill = P.fill, seen = [];
      const hue = (css) => {
        const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(css) || [];
        let [r, gr, b] = [+m[1], +m[2], +m[3]];
        if (/^#/.test(css)) { const n = parseInt(css.slice(1), 16); r = n >> 16; gr = (n >> 8) & 255; b = n & 255; }
        const mx = Math.max(r, gr, b), mn = Math.min(r, gr, b);
        if (!(mx - mn > 60)) return null;
        let h = mx === r ? (gr - b) / (mx - mn) : mx === gr ? 2 + (b - r) / (mx - mn) : 4 + (r - gr) / (mx - mn);
        return ((h * 60) + 360) % 360;
      };
      requestAnimationFrame(() => {
        P.fill = function () {
          const f = String(this.fillStyle), h = hue(f);
          seen.push(/^rgba\(255, 243, 196/.test(f) ? "beam" : h === null ? "" : h > 280 && h < 320 ? "outer" : h > 22 && h < 45 ? "inner" : (h < 12 || h > 350) ? "tail" : "");
          return fill.apply(this, arguments);
        };
        requestAnimationFrame(() => {
          P.fill = fill;
          const first = (k) => seen.indexOf(k), last = (k) => seen.lastIndexOf(k);
          res({ outerLast: last("outer"), innerFirst: first("inner"), beamLast: last("beam"), tailFirst: first("tail"), beams: seen.filter((k) => k === "beam").length });
        });
      });
    }), [mode, cars]);
    for (const y of [480, 430]) {
      const o = await order("day", [[1, y, "#ff8c00"], [2, y, "#cc33cc"], [-1, y, "#ff8c00"], [-2, y, "#cc33cc"]]);
      check("quick-minute " + label + ": two cars level beside you (" + Math.round((566 - y) * 0.05) + " m ahead), the one nearer you is painted over the outer one, on both sides",
        o.outerLast >= 0 && o.innerFirst >= 0 && o.outerLast < o.innerFirst, o);
    }
    const n = await order("night", []);
    check("quick-minute " + label + ": at night your beam is laid on the road before your car is painted, not over it",
      n.beams >= 2 && n.tailFirst >= 0 && n.beamLast < n.tailFirst, n);
    check("quick-minute " + label + " (what covers what): no page errors", q.errs.length === 0, q.errs);
    await q.close();
    await c.close();
  }

  // ---- CYCLE: the run starts at any hour, a whole day passes each minute of
  // driving, and the look goes from day to night and back through a dusk and a
  // dawn that are both scenes at once. Its best is its own.
  {
    const c = await lib.newContext(browser);
    const q = await lib.open(c, base, "games/quick-minute/", { before: (pg) => pg.addInitScript(() => { try { localStorage.setItem("rushhour_best_cycle", "5"); } catch (e) {} }) });
    const hours = [];
    for (let i = 0; i < 4; i++) hours.push(await q.evaluate(() => { __game.start("cycle"); return __game.hour; }));
    // the sky's top pixel and whether the dials are lit, at an hour (the road kept clear)
    const at = (h) => q.evaluate((h) => new Promise((res) => {
      __game.setHour(h); __game.obstacles.length = 0;
      let n = 0;
      (function tick() {
        __game.obstacles.length = 0;
        if (++n < 3) return requestAnimationFrame(tick);
        const cv = document.getElementById("cv"), px = cv.getContext("2d").getImageData(Math.floor(cv.width / 2), 3, 1, 1).data;
        res({ dark: Math.round(__game.dark * 100) / 100, sky: [px[0], px[1], px[2]], dials: document.body.classList.contains("night"), running: __game.running });
      })();
    }), h);
    const noon = await at(0.5), midnight = await at(0.0), dusk = await at(0.75), dawn = await at(0.25);
    // the hour moves on as you drive: a sixtieth of a day each second (counted in frames, as the game's clock is)
    const moved = await q.evaluate(() => new Promise((res) => {
      __game.setHour(0.4); const t0 = performance.now(); let n = 0;
      (function tick() { __game.obstacles.length = 0; if (++n < 60) return requestAnimationFrame(tick); res({ hour: __game.hour, secs: (performance.now() - t0) / 1000 }); })();
    }));
    await q.evaluate(() => __game.addScore(600)); await q.waitForTimeout(450);
    const saved = await q.evaluate(() => ({ cycle: localStorage.getItem("rushhour_best_cycle"), day: localStorage.getItem("rushhour_best_day"), night: localStorage.getItem("rushhour_best_night") }));
    const between = (v, a, b) => v > Math.min(a, b) + 8 && v < Math.max(a, b) - 8;
    check("quick-minute, CYCLE: a run starts at any hour (four starts, four hours)", hours.every((h) => h >= 0 && h < 1) && new Set(hours.map((h) => h.toFixed(4))).size === 4, hours);
    check("quick-minute, CYCLE: noon is the day's look and midnight the night's (the dials lit), and dusk and dawn are between the two",
      noon.dark === 0 && !noon.dials && midnight.dark === 1 && midnight.dials && noon.sky[2] > midnight.sky[2] + 100 &&
      [dusk, dawn].every((t) => t.dark > 0.3 && t.dark < 0.7 && between(t.sky[2], noon.sky[2], midnight.sky[2])) && dawn.running, { noon, midnight, dusk, dawn });
    check("quick-minute, CYCLE: the hour moves on as you drive, a whole day to the minute at most", moved.hour > 0.4 && moved.hour <= 0.4 + moved.secs / 60 + 0.002, moved);
    check("quick-minute, CYCLE: its best is saved under its own name, the other two left alone", Number(saved.cycle) >= 600 && saved.day === null && saved.night === null, saved);
    check("quick-minute (cycle): no page errors", q.errs.length === 0, q.errs);
    await q.close();
    await c.close();
  }

  // ---- switching Visual FX mid-run: the camera glides to the view the switch
  // gives (off: the chase view; on: the run's own angle), where it used to
  // cut. From each of the side and high angles the eye's largest step in any
  // one frame stays small, and it ends where it should. (Counted in frames:
  // the game caps the time a frame may cover, so a late frame is no bigger.)
  {
    const c = await lib.newContext(browser);
    const q = await lib.open(c, base, "games/quick-minute/");
    await q.evaluate(() => __game.start("day"));
    // the eye followed for `frames` frames, the switch pressed first if asked
    // (the road kept clear and the score at 0 meanwhile: no crash, no milestone)
    const follow = (frames, press) => q.evaluate(([frames, press]) => new Promise((res) => {
      const cam = __game.cam, out = { step: 0 }; let prev = null, n = 0;
      if (press) document.querySelector(".rm-toggle").click();
      (function tick() {
        __game.obstacles.length = 0; __game.addScore(-__game.score);
        const cur = [cam.ex, cam.ey, cam.ez];
        if (prev) out.step = Math.max(out.step, Math.hypot(cur[0] - prev[0], cur[1] - prev[1], cur[2] - prev[2]));
        prev = cur;
        if (++n > frames) { out.step = Math.round(out.step * 100) / 100; out.eye = cur.map((v) => Math.round(v * 10) / 10); out.running = __game.running; res(out); }
        else requestAnimationFrame(tick);
      })();
    }), [frames, press]);
    const EYES = { 1: [4.6, 5.2, -6.8], 2: [0, 9.5, -10.5], 3: [-4.6, 5.2, -6.8] }, CHASE = [0, 4.6, -7.5];
    const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 0.25);
    const seen = {};
    let glides = true;
    for (const i of [1, 2, 3]) {
      await q.evaluate((i) => __game.setPreset(i), i);
      const there = await follow(130, false);          // (the swing to the new angle, 1.6 s)
      const off = await follow(90, true), on = await follow(90, true);
      seen[i] = { there: there.eye, off, on };
      if (!(near(there.eye, EYES[i]) && off.step < 1.2 && near(off.eye, CHASE) && on.step < 1.2 && near(on.eye, EYES[i]) && on.running)) glides = false;
    }
    check("quick-minute: switching Visual FX mid-run glides the camera (to the chase view when off, back to the run's angle when on) from the right, high and left angles, never a cut", glides, seen);
    check("quick-minute (camera): no page errors", q.errs.length === 0, q.errs);
    await q.close();
    await c.close();
  }

  // ---- one scene at every hour: the street lamps and the trees stand by day
  // and by night (CYCLE used to lay the night's scene over the day's, so the
  // lamps faded in and out, and the trees under the night's darkness); the
  // lights come up as gradually as it darkens (they used to go on at once at
  // half way, too sudden to miss), the dashboard's with them
  {
    const c = await lib.newContext(browser, { viewport: { width: 900, height: 800 } });
    const q = await lib.open(c, base, "games/quick-minute/");
    // (the lamp posts and the tree trunks as drawn: a post is the scene's
    // only stroked line, a trunk a filled rectangle; each counted)
    const look = (m, h) => q.evaluate(([m, h]) => new Promise((ok) => {
      __game.start(m);
      const cx = document.getElementById("cv").getContext("2d"), stroke = cx.stroke, fillRect = cx.fillRect;
      let posts = 0, trunks = 0;
      cx.stroke = function () { posts++; return stroke.apply(this, arguments); };
      cx.fillRect = function () { trunks++; return fillRect.apply(this, arguments); };
      const hold = () => { if (h !== null) __game.setHour(h); };
      hold();
      requestAnimationFrame(() => { hold(); posts = 0; trunks = 0; requestAnimationFrame(() => {
        cx.stroke = stroke; cx.fillRect = fillRect;
        ok({ dark: +__game.dark.toFixed(2), night: document.body.classList.contains("night"), posts, trunks });
      }); });
    }), [m, h]);
    const day = await look("day", null), dusk = await look("cycle", 0.735), after = await look("cycle", 0.76), night = await look("night", null);
    check("quick-minute: the street lamps and the trees stand in the day, at dusk and at night alike (they used to come and go with the dark)",
      [day, dusk, after, night].every((s) => s.posts >= 2 && s.trunks >= 2), { day, dusk, after, night });
    // (dusk, an hour at a time, two frames each: how far on the lights are, and the dials)
    const fade = await q.evaluate(() => new Promise((ok) => {
      __game.start("cycle");
      const hours = [], out = [];
      for (let h = 0.68; h <= 0.82; h += 0.0025) hours.push(h);
      const next = () => {
        if (!hours.length) return ok(out);
        const h = hours.shift();
        __game.setHour(h);
        requestAnimationFrame(() => requestAnimationFrame(() => {
          out.push({ h: +h.toFixed(4), dark: __game.dark, lights: __game.lights, dash: parseFloat(document.body.style.getPropertyValue("--dash")) });
          next();
        }));
      };
      next();
    }));
    const lt = fade.map((f) => f.lights), steps = lt.slice(1).map((v, i) => v - lt[i]);
    const between = lt.filter((v) => v > 0.05 && v < 0.95).length, jump = Math.max(...steps);
    check("quick-minute: the lights come up as gradually as it darkens through dusk (off by day, on at night, no jump), the dials with them",
      lt[0] === 0 && lt[lt.length - 1] === 1 && steps.every((d) => d >= -1e-9) && jump < 0.1 && between >= 10 &&
      fade.every((f) => typeof f.lights === "number" && Math.abs(f.dash - f.lights) <= 0.02) && !day.night && night.night,
      { jump, between, sample: fade.filter((f, i) => i % 8 === 0) });
    check("quick-minute (one scene): no page errors", q.errs.length === 0, q.errs);
    await q.close();
    await c.close();
  }

  // ---- a light is hidden by a car nearer to the eye: a truck right behind a
  // signalling car, at night, covers its amber light (the lights were laid
  // over everything, so it shone through the truck)
  {
    const c = await lib.newContext(browser, { viewport: { width: 900, height: 800 }, deviceScaleFactor: 2 });
    const q = await lib.open(c, base, "games/quick-minute/", { before: (pg) => pg.addInitScript(() => { try { localStorage.setItem("reduceMotion:quick-minute", "1"); } catch (e) {} }) });
    const amber = (withTruck) => q.evaluate((withTruck) => new Promise((ok) => {
      __game.start("night");
      const obs = __game.obstacles, p = __game.player, carH = 60;
      const lane = 3;
      const lay = () => {
        const a = obs[0] && obs[0].__mine ? obs[0] : null;
        const A = { __mine: true, lane: lane, y: 300, w: 34, h: carH, type: "car", color: "#9aa3ad", cx: 0, pending: true, merging: false, mergeDir: 1, mergeTo: lane + 1, mergeStartY: 0, wc: 0 };
        const B = { __mine: true, lane: lane, y: 300 + carH / 2 + 60 + 6, w: 34, h: 120, type: "truck", color: "#5a6b7c", cx: 0, pending: false, merging: false, mergeDir: 0, mergeTo: -1, mergeStartY: 0, wc: 0 };
        A.cx = B.cx = p.x + 2 * 84;                       // (two lanes over from you)
        obs.length = 0; obs.push(A); if (withTruck) obs.push(B);
      };
      lay();
      requestAnimationFrame(() => { lay(); requestAnimationFrame(() => {
        const cv = document.getElementById("cv"), d = cv.getContext("2d").getImageData(0, 0, cv.width, cv.height).data;
        let n = 0;
        // (amber: red-orange, bright enough to read as a lamp; not the red taillights, nor the street lamps' pale gold)
        for (let i = 0; i < d.length; i += 4) { const r = d[i], g = d[i + 1], bl = d[i + 2]; if (r > 120 && bl < 70 && g > r * 0.5 && g < r * 0.8) n++; }
        ok(n);
      }); });
    }), withTruck);
    const alone = await amber(false), behind = await amber(true);
    check("quick-minute: at night a truck right behind a signalling car hides its amber light (the light no longer shines through it)",
      alone >= 20 && behind <= alone * 0.25, { alone, behind });
    check("quick-minute (lights behind cars): no page errors", q.errs.length === 0, q.errs);
    await q.close();
    await c.close();
  }

  // the menu's three switches (day, night, cycle, with long bests) stay inside
  // the card at every width: side by side where they fit, else each sign over
  // its name in thirds of the row; nothing spills a switch, and the card still
  // fits the windscreen
  {
    const { devices } = require("@playwright/test");
    const touch = (w, h) => ({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
    const sizes = [["320x568", touch(320, 568)], ["360x640", touch(360, 640)], ["375x553", touch(375, 553)], ["390x664", touch(390, 664)], ["Pixel 7", devices["Pixel 7"]],
      ["keyboard 360x640", { viewport: { width: 360, height: 640 } }], ["keyboard 400x700", { viewport: { width: 400, height: 700 } }], ["1280x900", { viewport: { width: 1280, height: 900 } }]];
    const bad = [];
    for (const [name, opt] of sizes) {
      const c = await lib.newContext(browser, opt);
      const q = await lib.open(c, base, "games/quick-minute/", { before: (pg) => pg.addInitScript(() => { try { ["day", "night", "cycle"].forEach((m) => localStorage.setItem("rushhour_best_" + m, "98765")); } catch (e) {} }) });
      await q.evaluate(() => document.fonts.ready);
      const m = await q.evaluate(() => {
        const card = document.getElementById("card"), cr = card.getBoundingClientRect(), cs = getComputedStyle(card);
        const inL = cr.left + parseFloat(cs.paddingLeft) - 0.5, inR = cr.right - parseFloat(cs.paddingRight) + 0.5;
        const spill = (b) => [...b.children].some((k) => { const r = k.getBoundingClientRect(), br = b.getBoundingClientRect(); return r.width > 0 && (r.left < br.left - 0.5 || r.right > br.right + 0.5); });
        const btns = [...document.querySelectorAll(".mode-btn")];
        return { inside: btns.every((b) => { const r = b.getBoundingClientRect(); return r.left >= inL && r.right <= inR; }), spill: btns.filter(spill).map((b) => b.id),
          bests: btns.filter((b) => /best 98765/.test(b.textContent)).length };
      });
      const card = await cardOf(q);
      if (!(m.inside && m.spill.length === 0 && m.bests === 3 && whole(card))) bad.push({ name, m, card });
      await c.close();
    }
    check("quick-minute: the menu's three switches and their bests stay inside the card at phone, narrow window and laptop widths (side by side, or each sign over its name), and the card fits the windscreen", bad.length === 0, bad);
  }

  // the maker's chrome badge on the dash: on the glovebox past the instruments
  // where the dash reaches that far, else over the trip meter; on the screen,
  // on the dash's vinyl, clear of the dials, and the dash no taller for it
  {
    const { devices } = require("@playwright/test");
    const sizes = [
      ["1280x900", { viewport: { width: 1280, height: 900 } }, true],
      ["1366x657", { viewport: { width: 1366, height: 657 } }, true],
      ["1280x600", { viewport: { width: 1280, height: 600 } }, true],
      ["800x600", { viewport: { width: 800, height: 600 } }, true],
      ["Pixel 7", devices["Pixel 7"], false],
      ["320x568", { viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true }, false],
      ["375x553", { viewport: { width: 375, height: 553 }, isMobile: true, hasTouch: true }, false],
      ["360x560", { viewport: { width: 360, height: 560 }, isMobile: true, hasTouch: true }, false],
    ];
    for (const [name, opt, glovebox] of sizes) {
      const c = await lib.newContext(browser, opt);
      const q = await lib.open(c, base, "games/quick-minute/");
      const b = await q.evaluate(() => {
        const box = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
        const badge = document.getElementById("badge");
        if (!badge) return null;
        const dash = document.getElementById("dash"), h1 = dash.offsetHeight;
        badge.style.display = "none"; const h0 = dash.offsetHeight; badge.style.display = "";
        const meet = (a, z) => a.l < z.r && z.l < a.r && a.t < z.b && z.t < a.b;
        const bb = box(badge), others = ["#speedo", ".stat.odo .value", "#value-best", ".stat .label", "#stage"].flatMap((s) => [...document.querySelectorAll(s)].map(box));
        return { text: badge.textContent.trim(), bb, dash: box(dash), vw: document.documentElement.clientWidth, vh: innerHeight,
          visible: getComputedStyle(badge).visibility === "visible" && bb.r - bb.l > 40, grows: h1 - h0, hits: others.filter((o) => meet(bb, o)).length };
      });
      const ok = !!b && b.text === "SAM LU" && b.visible && b.grows === 0 && b.hits === 0 &&
        b.bb.l >= 4 && b.bb.r <= b.vw - 4 && b.bb.b <= b.vh && b.bb.t >= b.dash.t + 6 && b.bb.b <= b.dash.b &&
        (glovebox ? b.bb.l >= b.dash.r + 16 : b.bb.r <= b.dash.r);
      check("quick-minute, " + name + ": a SAM LU chrome badge on the dash's passenger side (" + (glovebox ? "on the glovebox past the instruments" : "over the trip meter") + "), on the screen, clear of the dials, the dash no taller for it", ok, b);
      await c.close();
    }
  }

  // ---- light through the side windows: soft slanted bands slide down the
  // cabin's lining with Visual FX on, under everything and taking no clicks;
  // held while the run is paused, moving again on resume and after Restart.
  // FX turned off on the way holds them where they are (never back towards
  // where they started), on again they carry on; with FX off from the start
  // they lie still. Read as the layer's place down the page, which loops
  // every 1342.86 px (so how far it has come is counted round that loop).
  {
    const LOOP = 1342.86;
    const lc = await lib.newContext(browser);
    const look = (q) => q.evaluate(() => {
      const cs = getComputedStyle(document.body, "::before");
      return { y: new DOMMatrix(cs.transform === "none" ? undefined : cs.transform).m42, drawn: /repeating-linear-gradient/.test(cs.backgroundImage) && cs.pointerEvents === "none" && cs.zIndex === "-1" && cs.position === "fixed" };
    });
    const ahead = (a, b) => ((b - a) % LOOP + LOOP) % LOOP;   // how far on from a to b, round the loop
    const still = async (q, ms) => { const a = await look(q); await q.waitForTimeout(ms); const b = await look(q); return { drawn: a.drawn, from: a.y, to: b.y }; };
    // (moving is waited for, up to a few seconds: a busy machine can give a
    // page few frames, and a fixed window then sees too little of it)
    const moves = async (q) => {
      const a = await look(q);
      await q.waitForFunction(([y0, loop]) => { const cs = getComputedStyle(document.body, "::before"), y = new DOMMatrix(cs.transform === "none" ? undefined : cs.transform).m42, d = ((y - y0) % loop + loop) % loop; return d > 2 && d < loop / 2; }, [a.y, LOOP], { timeout: 6000, polling: 100 }).catch(() => {});
      const b = await look(q);
      return { drawn: a.drawn, from: a.y, to: b.y, on: +ahead(a.y, b.y).toFixed(2) };
    };
    const held = (q) => q.waitForFunction(() => document.body.classList.contains("qm-held"), null, { timeout: 5000 }).then(() => q.waitForTimeout(150), () => {});   // (a CSS pause lands on the next frame)
    const open = (off) => lib.open(lc, base, "games/quick-minute/", { before: (pg) => pg.addInitScript((off) => { try { localStorage.setItem("reduceMotion:quick-minute", off ? "1" : "0"); } catch (e) {} }, off) });
    let q = await open(false);
    const menu = await moves(q);
    await q.evaluate(() => __game.start("day"));
    const run = await moves(q);
    await q.keyboard.press("p"); await held(q);
    const paused = await still(q, 800);
    await q.keyboard.press("p");
    await q.waitForFunction(() => !document.body.classList.contains("qm-held"), null, { timeout: 5000 }).catch(() => {});
    const resumed = await moves(q);
    // Restart from the pause card (Enter on its question, if it asks one)
    await q.keyboard.press("p"); await held(q);
    await q.keyboard.press("r"); await q.waitForTimeout(150);
    if (await q.evaluate(() => !!document.querySelector(".gs-dialog"))) await q.keyboard.press("Enter");
    await q.waitForFunction(() => !document.body.classList.contains("qm-held") && __game.running, null, { timeout: 5000 }).catch(() => {});
    const restarted = await moves(q);
    check("quick-minute, Visual FX on: soft bands of light slide down the cabin's lining (a fixed layer under everything, taking no clicks), on the menu and in a run; held while paused, moving again on resume and after Restart",
      menu.drawn && menu.on > 2 && run.on > 2 && paused.from === paused.to && resumed.on > 2 && restarted.on > 2, { menu, run, paused, resumed, restarted });
    // FX turned off on the way
    const before = await look(q);
    await q.evaluate(() => document.querySelector(".rm-toggle").click());
    await q.waitForFunction(() => document.documentElement.classList.contains("fx-off"), null, { timeout: 5000 }).catch(() => {});
    await q.waitForTimeout(150);
    const stopped = await still(q, 700);
    await q.evaluate(() => document.querySelector(".rm-toggle").click());
    await q.waitForFunction(() => document.documentElement.classList.contains("fx-on"), null, { timeout: 5000 }).catch(() => {});
    const on = await moves(q);
    const stoppedAt = ahead(before.y, stopped.from);
    check("quick-minute, Visual FX turned off on the way: the bands stop where they are, never back towards where they started; on again they carry on from there",
      stopped.from === stopped.to && stoppedAt < 200 && ahead(stopped.to, on.from) < 200 && on.on > 2, { before, stopped, stoppedAt: +stoppedAt.toFixed(2), on });
    check("quick-minute (light bands): no page errors", q.errs.length === 0, q.errs);
    await q.close();
    // FX off from the start
    q = await open(true);
    const off = await still(q, 900);
    check("quick-minute, Visual FX off: the bands of light lie still on the lining", off.drawn && off.from === 0 && off.to === 0, off);
    await q.close();
    await lc.close();
  }
};
