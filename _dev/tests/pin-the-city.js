// Pin the City. The data (places.js and land.js, built from Natural Earth
// by tools/pin-the-city-build-data.js) and the rules (globe.js), run here in
// Node: every country in Passport's atlas has its capital, plus 120 big
// cities, each name and country pair once, tidy, in range; the land, lakes
// and borders are all there; the distance is the great circle's, the points
// fall from 1,000 within 25 km; a point turned into view and back lands where
// it started; a game's ten cities climb the level's ladder (famous capitals
// first, big cities last), none twice, and a seed asks the same ten again.
// The page: it opens on the menu (E N H and B, kept across a reload) and
// starts on Space; leaving asks once there's a pin; a point's place on the
// screen and the point under it agree; a click puts the pin there and a drag
// turns the globe instead; the arrows turn it while held (a key's repeats
// alone do nothing) and + and − zoom; Space with no pin pins the crosshair,
// scored from the middle of the view; ten cities make a game, the end card's
// total is their sum, the best is kept for the level (and apart with no
// borders), and the card ignores a key pressed as it comes up, then goes to
// the menu on Backspace and plays again on Space; the globe sits between the
// city strip and the dock with no page scroll on a laptop or a phone, and is
// painted; with Visual FX off the menu's globe stops, and an answer's arc and
// turn are there at once.
const path = require("path");
module.exports = async ({ browser, base, check, lib }) => {
  const DIR = path.join(lib.ROOT, "games", "pin-the-city");
  const G = require(path.join(DIR, "globe.js"));
  const P = require(path.join(DIR, "places.js"));
  const L = require(path.join(DIR, "land.js"));

  // ---- the data, in Node
  {
    const vm = require("vm"), fs = require("fs");
    const sb = { window: {} }; vm.createContext(sb);
    vm.runInContext(fs.readFileSync(path.join(lib.ROOT, "games", "passport", "data.js"), "utf8"), sb);
    const atlas = sb.window.FlagData;
    const caps = P.filter((r) => r[5]), big = P.filter((r) => !r[5]);
    const pairs = new Set(P.map((r) => r[0] + "|" + r[1]));
    const countries = new Set(atlas.map((r) => r[1]));
    const capCountries = new Set(caps.map((r) => r[1]));
    const DASHES = new RegExp("\\s\\s|[" + String.fromCharCode(8211, 8212) + "]");   // (two spaces, or an en or em dash)
    const bad = P.filter((r) => typeof r[0] !== "string" || r[0] !== r[0].trim() || DASHES.test(r[0] + r[1]) || !countries.has(r[1]) ||
      !(r[2] >= -90 && r[2] <= 90) || !(r[3] >= -180 && r[3] <= 180) || [1, 2, 3].indexOf(r[4]) < 0);
    check("pin-the-city data: every country in Passport's atlas has its capital (" + atlas.length + "), with 120 big cities, each name and country pair once, tidy and in range",
      caps.length === atlas.length && capCountries.size === atlas.length && big.length === 120 && pairs.size === P.length && bad.length === 0,
      { caps: caps.length, atlas: atlas.length, big: big.length, pairs: pairs.size, bad: bad.slice(0, 5) });
    // the land: rings that close near where they start, inside the map
    const ringsOk = (list, closed) => list.every((r) => {
      if (r.length < (closed ? 8 : 4) || r.length % 2) return false;
      let lon = r[0] / L.q, lat = r[1] / L.q, lo = lon, la = lat, ok = lon >= -180.01 && lon <= 180.01 && lat >= -90.01 && lat <= 90.01;
      for (let i = 2; i < r.length; i += 2) { lon += r[i] / L.q; lat += r[i + 1] / L.q; ok = ok && lon >= -180.01 && lon <= 180.01 && lat >= -90.01 && lat <= 90.01; }
      return ok && (!closed || Math.hypot(lon - lo, lat - la) < 1);
    });
    check("pin-the-city data: the land (" + L.land.length + " rings), the big lakes (" + L.lakes.length + ") and the borders (" + L.borders.length + ") are all there, inside the map, the rings closed",
      L.q === 50 && L.land.length > 500 && L.lakes.length >= 10 && L.borders.length > 300 && ringsOk(L.land, true) && ringsOk(L.lakes, true) && ringsOk(L.borders, false));
  }

  // ---- the rules, in Node
  {
    const lp = G.km(51.5074, -0.1278, 48.8566, 2.3522), pl = G.km(48.8566, 2.3522, 51.5074, -0.1278);
    const pts = [0, 25, 26, 100, 500, 1000, 2000, 20000].map(G.points);
    const falls = pts.every((v, i) => i === 0 || v <= pts[i - 1]);
    check("pin-the-city rules: London to Paris is about 344 km either way; 1,000 points within 25 km, then fewer the further off (about 412 at 1,000 km, none at the far side of the world)",
      Math.abs(lp - 343.6) < 2 && Math.abs(lp - pl) < 1e-9 && pts[0] === 1000 && pts[1] === 1000 && pts[2] < 1000 && falls && Math.abs(pts[5] - 412) <= 2 && pts[7] === 0, { lp, pts });
    let worst = 0, mid = null;
    const rnd = G.rng(5);
    for (let k = 0; k < 40; k++) {
      const v = G.view((rnd() * 360 - 180) * G.D2R, (rnd() * 160 - 80) * G.D2R);
      for (let i = 0; i < 50; i++) {
        const lat = rnd() * 170 - 85, lon = rnd() * 360 - 180, q = G.toView(v, lat, lon);
        if (q[2] < 0.05) continue;
        const back = G.fromView(v, q[0], q[1]);
        worst = Math.max(worst, Math.abs(back.lat - lat) + Math.abs(G.wrapLon(back.lon - lon)));
      }
    }
    { const v = G.view(30 * G.D2R, 40 * G.D2R); mid = G.toView(v, 40, 30); }
    check("pin-the-city rules: a point turned into view and back lands where it started, and the view's own middle faces the viewer",
      worst < 1e-9 && Math.abs(mid[0]) < 1e-12 && Math.abs(mid[1]) < 1e-12 && Math.abs(mid[2] - 1) < 1e-12, { worst, mid });
    // the ladder
    const ladder = Object.keys(G.LEVELS).map((lv) => {
      const g = new G.Game(P, lv, 99), slots = G.LEVELS[lv].slots;
      const ok = g.cities.length === 10 && slots.length === 10 && g.cities.every((c, i) => (c.capital ? "C" : "B") + c.tier === slots[i]) &&
        new Set(g.cities.map((c) => c.name + c.country)).size === 10;
      return { lv, ok, first: g.cities[0].name, last: g.cities[9].name };
    });
    const a = new G.Game(P, "hard", 1234).cities.map((c) => c.name).join(), b = new G.Game(P, "hard", 1234).cities.map((c) => c.name).join(), c2 = new G.Game(P, "hard", 1235).cities.map((c) => c.name).join();
    const easyFirst = G.LEVELS.easy.slots.slice(0, 7).every((s) => s === "C1") && G.LEVELS.hard.slots.slice(-2).every((s) => s[0] === "B");
    check("pin-the-city rules: a game's ten cities climb its level's ladder (famous capitals first, big cities last), none twice, and a seed asks the same ten again",
      ladder.every((x) => x.ok) && a === b && a !== c2 && easyFirst, { ladder, a, c2 });
    const g = new G.Game(P, "easy", 3);
    const c = g.city(), r = g.guess(c.lat, c.lon), twice = g.guess(0, 0);
    let n = 1; while (g.next()) { const cc = g.city(); g.guess(cc.lat + 1, cc.lon); n++; }
    check("pin-the-city rules: a pin on the city scores 1,000, a second guess at the same city counts for nothing, and ten cities answered end the game with the points summed",
      r.points === 1000 && r.km < 1e-6 && twice === null && n === 10 && g.over && g.total === g.guesses.reduce((s, x) => s + x.points, 0) && g.guesses.length === 10,
      { r, n, total: g.total });
  }

  // ---- the page
  const ctx = await lib.newContext(browser, { viewport: { width: 1707, height: 870 } });
  const open = (c, opts) => lib.open(c || ctx, base, "games/pin-the-city/", opts);
  const done = async (p, what) => { check("pin-the-city " + what + ": no page errors", p.errs.length === 0, p.errs); await p.close(); };

  // the menu, its keys and the setup kept
  let p = await open();
  const first = await p.evaluate(() => ({ state: PinCity.state(), menu: !document.getElementById("menu").hidden,
    hidden: ["ask", "dock", "zoom"].every((id) => document.getElementById(id).hidden),
    caps: [...document.querySelectorAll("#pick-level button")].map((b) => b.textContent.trim() + ":" + b.getAttribute("data-gs-key")).join(),
    borders: document.getElementById("opt-borders").getAttribute("data-gs-key"), play: document.getElementById("play").getAttribute("data-gs-key"),
    rec: document.getElementById("rec").textContent }));
  for (const k of ["n", "b"]) { await p.keyboard.press(k); await p.waitForTimeout(40); }
  const set1 = await p.evaluate(() => PinCity.setup());
  await p.reload({ waitUntil: "domcontentloaded" }); await p.waitForSelector(".mute-toggle"); await p.waitForTimeout(300);
  const set2 = await p.evaluate(() => ({ s: PinCity.setup(), on: [...document.querySelectorAll("#pick-level button.on")].map((b) => b.textContent.trim()).join(),
    bs: document.getElementById("borders-state").textContent, rec: document.getElementById("rec").textContent }));
  check("pin-the-city: it opens on the menu (no city strip, no dock); the cities wear E N H, Borders B and Start Space or Enter; N and B pick Normal with no borders, kept across a reload",
    first.state === "menu" && first.menu && first.hidden && first.caps === "Easy:E,Normal:N,Hard:H" && first.borders === "B" && first.play === "Space or Enter" &&
    first.rec === "No games on Easy yet" && set1.level === "normal" && set1.borders === false && JSON.stringify(set2.s) === JSON.stringify(set1) &&
    set2.on === "Normal" && set2.bs === "off" && set2.rec === "No games on Normal, no borders yet", { first, set1, set2 });
  await p.keyboard.press("e"); await p.keyboard.press("b"); await p.waitForTimeout(40);

  // Space starts; the strip names the city; leaving asks only once there's a pin
  await p.evaluate(() => PinCity.silent(true));
  await p.keyboard.press("Space"); await p.waitForTimeout(150);
  const play = await p.evaluate(() => ({ state: PinCity.state(), phase: PinCity.phase(), c: PinCity.city(), count: document.getElementById("ask-count").textContent,
    name: document.getElementById("ask-name").textContent, cty: document.getElementById("ask-country").textContent, guard: GameShell.leaveActive(),
    dock: !document.getElementById("dock").hidden && !document.getElementById("confirm").hidden && document.getElementById("next").hidden && document.getElementById("result").hidden }));
  check("pin-the-city: Space starts a game on Easy: the strip asks for city 1 of 10 by name and country, Pin it is up, and leaving doesn't ask yet",
    play.state === "play" && play.phase === "aim" && play.count === "City 1 of 10" && play.name === play.c.name && play.cty === ", " + play.c.country && play.dock && !play.guard, play);

  // the screen and the globe agree; a click pins, a drag turns
  await p.evaluate(() => { PinCity.look(35, 20, 1.3); PinCity.settle(); });
  const trip = await p.evaluate(() => {
    const v = PinCity.view(); let worst = 0, n = 0;
    for (let i = 0; i < 60; i++) {
      const a = (i * 2.39996) % (2 * Math.PI), r = Math.sqrt((i + 0.5) / 60) * v.R * 0.9;
      const x = v.gx + Math.cos(a) * r, y = v.gy + Math.sin(a) * r, g = PinCity.geoAt(x, y);
      if (!g) continue;
      const s = PinCity.screenOf(g.lat, g.lon); worst = Math.max(worst, Math.hypot(s.x - x, s.y - y)); n++;
    }
    const mid = PinCity.geoAt(v.gx, v.gy);
    return { worst, n, mid, v, off: PinCity.geoAt(v.gx + v.R * 1.05, v.gy) };
  });
  check("pin-the-city: the point under a place on the globe is drawn back at that place, the globe's middle is the view's own spot, and off the edge there's no point",
    trip.n === 60 && trip.worst < 0.01 && Math.abs(trip.mid.lat - 35) < 1e-6 && Math.abs(trip.mid.lon - 20) < 1e-6 && trip.off === null, trip);
  const v0 = trip.v;
  const aimAt = await p.evaluate((v) => PinCity.geoAt(v.gx + 60, v.gy - 40), v0);
  await p.mouse.click(v0.gx + 60, v0.gy - 40); await p.waitForTimeout(80);
  const pinned = await p.evaluate(() => ({ pin: PinCity.pin(), guard: GameShell.leaveActive() }));
  await p.mouse.move(v0.gx - 100, v0.gy + 20); await p.mouse.down();
  for (let i = 1; i <= 8; i++) await p.mouse.move(v0.gx - 100 + i * 15, v0.gy + 20 + i * 2);
  await p.mouse.up(); await p.waitForTimeout(80);
  const dragged = await p.evaluate(() => ({ pin: PinCity.pin(), v: PinCity.view() }));
  check("pin-the-city: a click puts the pin on the point under it (and leaving asks from then on); a drag turns the globe west and leaves the pin where it was",
    pinned.pin && Math.abs(pinned.pin.lat - aimAt.lat) < 1e-6 && Math.abs(pinned.pin.lon - aimAt.lon) < 1e-6 && pinned.guard &&
    dragged.pin && dragged.pin.lat === pinned.pin.lat && dragged.pin.lon === pinned.pin.lon && dragged.v.lon < v0.lon - 5,
    { aimAt, pinned, dragged: dragged.v.lon, was: v0.lon });
  await done(p, "menu and pins");

  // the arrows turn the globe while held (a repeat alone does nothing); + and − zoom a step
  p = await open();
  await p.evaluate(() => { PinCity.silent(true); PinCity.start({ level: "easy" }); PinCity.look(10, 0, 1); });
  await p.evaluate(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", code: "ArrowRight", repeat: true, bubbles: true, cancelable: true })));
  await p.waitForTimeout(300);
  const rep = await p.evaluate(() => PinCity.view().lon);
  await p.keyboard.down("ArrowRight"); await p.waitForTimeout(500); await p.keyboard.up("ArrowRight");
  const held = await p.evaluate(() => PinCity.view().lon);
  await p.waitForTimeout(250);
  const after = await p.evaluate(() => PinCity.view().lon);
  await p.keyboard.press("="); await p.waitForTimeout(450);
  const zin = await p.evaluate(() => PinCity.view().zoom);
  await p.keyboard.press("-"); await p.waitForTimeout(450);
  const zout = await p.evaluate(() => PinCity.view().zoom);
  check("pin-the-city: a held → turns the globe east and stops when let go; a key's repeat alone turns nothing; + zooms in a step and − back out",
    rep === 0 && held > 5 && held < 90 && after === held && Math.abs(zin - 1.6) < 0.02 && Math.abs(zout - 1) < 0.02, { rep, held, after, zin, zout });

  // Space with no pin pins the crosshair: scored from the middle of the view
  await p.evaluate(() => { PinCity.look(20, 30, 1); PinCity.settle(); });
  const mid = await p.evaluate(() => ({ v: PinCity.view(), c: PinCity.city() }));
  await p.keyboard.press("Space"); await p.waitForTimeout(150);
  const shown = await p.evaluate(() => ({ phase: PinCity.phase(), r: PinCity.result(), pin: PinCity.pin(), km: document.getElementById("res-km").textContent,
    pts: document.getElementById("res-pts").textContent, score: document.getElementById("ask-score").textContent,
    next: !document.getElementById("next").hidden && document.getElementById("confirm").hidden, cap: document.getElementById("next").getAttribute("data-gs-key") }));
  const want = G.km(mid.v.lat, mid.v.lon, mid.c.lat, mid.c.lon);
  check("pin-the-city: Space with no pin pins the crosshair, scored from the middle of the view: the distance, the points and the running score shown, and Next wears Space or Enter",
    shown.phase === "reveal" && Math.abs(shown.pin.lat - mid.v.lat) < 1e-6 && Math.abs(shown.pin.lon - mid.v.lon) < 1e-6 && Math.abs(shown.r.km - want) < 0.01 &&
    shown.r.points === G.points(want) && shown.km.indexOf(Math.round(want).toLocaleString("en-US") + " km off") >= 0 && shown.pts === "+" + shown.r.points.toLocaleString("en-US") &&
    shown.next && shown.cap === "Space or Enter" && new RegExp("^" + shown.r.points.toLocaleString("en-US") + " points?$").test(shown.score), { mid, shown, want });
  await p.waitForTimeout(300);   // (Next takes keys a moment after the answer, so a double press can't skip it)
  await p.keyboard.press("Enter"); await p.waitForTimeout(100);
  const nxt = await p.evaluate(() => ({ phase: PinCity.phase(), round: PinCity.round(), count: document.getElementById("ask-count").textContent, pin: PinCity.pin() }));
  check("pin-the-city: Enter goes on to city 2, with no pin yet", nxt.phase === "aim" && nxt.round.no === 1 && nxt.count === "City 2 of 10" && nxt.pin === null, nxt);
  await done(p, "keys");

  // ten cities: the total, the best kept; the end card's keys
  const game = async (borders) => {
    const q = await open();
    const r = await q.evaluate((borders) => {
      PinCity.silent(true); PinCity.start({ level: "hard", borders, seed: 77 });
      const pts = [];
      for (let i = 0; i < 10; i++) { const c = PinCity.city(); PinCity.pinAt(c.lat + i * 0.6, c.lon - i * 0.9); pts.push(PinCity.confirm().points); PinCity.next(); }
      // (a Space the moment the end card comes up, as from a key held through the last answer)
      document.dispatchEvent(new KeyboardEvent("keydown", { key: " ", code: "Space", bubbles: true, cancelable: true }));
      return { pts, state: PinCity.state(), total: PinCity.total(), shown: document.getElementById("over-total").textContent,
        log: [...document.querySelectorAll("#over-log li")].map((li) => li.textContent).length, pill: (document.querySelector("#over-stats .best") || {}).textContent,
        best: localStorage.getItem("pinthecity_best_hard"), bare: localStorage.getItem("pinthecity_best_hard_bare") };
    }, borders);
    return { q, r };
  };
  let { q, r } = await game(true);
  const sum = r.pts.reduce((s, x) => s + x, 0);
  check("pin-the-city: ten cities make a game; the end card's total is their sum, each city listed, and the best is kept for Hard (and not for Hard without borders)",
    r.state === "over" && r.total === sum && r.shown === sum.toLocaleString("en-US") && r.log === 10 && +r.best === sum && r.bare === null &&
    /^First game on Hard: your best$/.test(r.pill || ""), r);
  await q.waitForTimeout(800);
  await q.keyboard.press("Backspace"); await q.waitForTimeout(100);
  const back = await q.evaluate(() => ({ state: PinCity.state(), menu: !document.getElementById("menu").hidden, rec: document.getElementById("rec").textContent }));
  await q.keyboard.press("Space"); await q.waitForTimeout(100);
  const again = await q.evaluate(() => ({ state: PinCity.state(), no: PinCity.round().no }));
  check("pin-the-city: the end card ignores a key pressed as it comes up, then Backspace goes to the menu (the best shown there) and Space plays again",
    r.state === "over" && back.state === "menu" && back.menu && back.rec === "Best on Hard: " + sum.toLocaleString("en-US") + " of 10,000" && again.state === "play" && again.no === 0,
    { back, again });
  await done(q, "a game");
  ({ q, r } = await game(false));
  check("pin-the-city: with no borders the best is kept apart (on a fresh page: none kept with borders)", +r.bare === r.total && r.best === null, { bare: r.bare, best: r.best });
  await done(q, "a game with no borders");

  // where the globe sits, and no page scroll, on a laptop and a phone; it's painted
  const fit = async (opts, name) => {
    const c = await lib.newContext(browser, opts);
    const s = await open(c);
    const menuScroll = await s.evaluate(() => [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight]);
    await s.evaluate(() => { PinCity.silent(true); PinCity.start({ level: "easy" }); PinCity.settle(); });
    await s.waitForTimeout(150);
    const m = await s.evaluate(() => {
      const v = PinCity.view(), ask = document.getElementById("ask").getBoundingClientRect(), pin = document.getElementById("confirm").getBoundingClientRect();
      const corner = Math.max(...[...document.querySelectorAll(".nav-back-games, .gs-corner > *")].filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect().bottom));
      return { v, askTop: ask.top, askBottom: ask.bottom, corner, dockTop: pin.top, top: v.gy - v.R, bottom: v.gy + v.R, left: v.gx - v.R, right: v.gx + v.R,
        scroll: [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight] };
    });
    // the longest names, fitted on the strip: one line, whole, clear of the corner buttons and the globe
    const longest = P.map((r) => [r[0], r[1]]).sort((a, b) => (b[0] + b[1]).length - (a[0] + a[1]).length).slice(0, 3);
    const strips = [];
    for (const [nm, cty] of longest) {
      strips.push(await s.evaluate(([nm, cty]) => {
        PinCity.ask(nm, cty);
        const ask = document.getElementById("ask"), city = ask.querySelector(".city"), a = ask.getBoundingClientRect(), v = PinCity.view();
        const hit = [...document.querySelectorAll(".nav-back-games, .gs-corner > *")].filter((e) => e.getClientRects().length).some((e) => {
          const r = e.getBoundingClientRect(); return r.left < a.right && r.right > a.left && r.top < a.bottom && r.bottom > a.top; });
        const cs = getComputedStyle(ask), c = city.getBoundingClientRect();
        return { nm, fits: c.left >= a.left + parseFloat(cs.paddingLeft) - 1 && c.right <= a.right - parseFloat(cs.paddingRight) + 1, size: getComputedStyle(city).fontSize, left: a.left, right: a.right, bottom: a.bottom, globeTop: v.gy - v.R, W: innerWidth, hit };
      }, [nm, cty]));
    }
    const stripOk = strips.every((x) => x.fits && x.left >= 0 && x.right <= x.W && !x.hit && x.bottom <= x.globeTop + 0.5);
    await s.evaluate(() => { PinCity.confirm(); PinCity.settle(); });
    await s.waitForTimeout(150);
    const rv = await s.evaluate(() => {
      const d = document.getElementById("dock").getBoundingClientRect(), z = document.getElementById("zoom").getBoundingClientRect();
      return { left: d.left, right: d.right, bottom: d.bottom, W: innerWidth, H: innerHeight, zoomClear: z.right <= d.left || z.left >= d.right || z.bottom <= d.top || z.top >= d.bottom,
        scroll: [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight] };
    });
    check("pin-the-city " + name + ": the globe sits in the middle across, between the city strip (itself under the corner buttons) and Pin it; the longest names fit the strip on one line, clear of the corner buttons and the globe; the answer's dock fits the screen, clear of the zoom buttons; no page scroll",
      Math.abs((m.left + m.right) / 2 - m.v.W / 2) < 1 && m.askBottom <= m.top + 0.5 && m.bottom <= m.dockTop + 0.5 && m.askTop >= m.corner - 0.5 - (m.v.W > 640 ? 60 : 0) &&
      m.right - m.left > Math.min(m.v.W, m.v.H) * 0.55 && stripOk && rv.left >= 0 && rv.right <= rv.W && rv.bottom <= rv.H && rv.zoomClear &&
      [menuScroll, m.scroll, rv.scroll].every((x) => x[0] <= 0 && x[1] <= 0), { m, rv, menuScroll, strips });
    await s.close(); await c.close();
  };
  const { devices } = require("@playwright/test");
  await fit({ viewport: { width: 1707, height: 870 } }, "laptop 1707x870");
  await fit({ viewport: { width: 1280, height: 600 } }, "short laptop 1280x600");
  await fit(devices["Pixel 7"], "Pixel 7");
  await fit({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, "phone 320x568");

  // painted: the globe's middle is lit, space dark; with Visual FX off the menu's globe stops, and an answer is there at once
  p = await open(null, { before: (q) => q.addInitScript(() => { try { localStorage.setItem("reduceMotion:pin-the-city", "0"); } catch (e) {} }) });
  await p.evaluate(() => { PinCity.silent(true); PinCity.start({ level: "easy" }); PinCity.look(0, 20, 1); PinCity.settle(); });
  await p.waitForFunction(() => PinCity.perf().sharp, null, { timeout: 8000 }).catch(() => {});
  const px = await p.evaluate(() => {
    const cv = document.getElementById("globe"), g = cv.getContext("2d"), d = devicePixelRatio || 1, v = PinCity.view();
    const at = (x, y) => [...g.getImageData(Math.round(x * d), Math.round(y * d), 1, 1).data];
    return { mid: at(v.gx - v.R * 0.3, v.gy - v.R * 0.3), space: [at(6, v.H - 6), at(v.W - 6, v.H - 6), at(v.W - 6, v.H / 2)], drawn: PinCity.drawn() };
  });
  const lum = (c) => c[0] + c[1] + c[2];
  await p.evaluate(() => PinCity.toMenu());
  const lon = () => p.evaluate(() => PinCity.view().lon);
  const l0 = await lon();
  const turned = await p.waitForFunction((l) => Math.abs(PinCity.view().lon - l) > 0.3, l0, { timeout: 8000 }).then(() => true, () => false);
  await p.keyboard.press("v"); await p.waitForTimeout(100);
  const o0 = await lon(); await p.waitForTimeout(700); const o1 = await lon();
  await p.evaluate(() => { PinCity.start({ level: "easy" }); PinCity.look(0, 0, 1); const c = PinCity.city(); PinCity.pinAt(c.lat - 20, c.lon + 30); PinCity.confirm(); });
  const inst = await p.evaluate(() => ({ arc: PinCity.arc(), moving: PinCity.view().moving }));
  check("pin-the-city: the globe is painted (lit where it faces, space dark round it); the menu's globe turns behind the card, and with Visual FX off it stops, and an answer's arc and turn are there at once",
    px.drawn.globe > 0 && lum(px.mid) > 60 && Math.min(...px.space.map(lum)) < 40 && turned && o1 === o0 && inst.arc === 1 && !inst.moving, { px, l0, turned, o0, o1, inst });
  await done(p, "painted");

  await ctx.close();
};
