// Road Bird with Visual FX off: the menu, the pause card, the eagle's swoop
// and the game-over card draw the same at any moment (no bob, pulse, ripple,
// coin spin or wing flap, the art still all there); with FX on the menu moves.
// On a phone a tap on the skin turntable changes the skin (C still does on a
// desktop), and the hints say tap / swipe instead of naming keys. The canvas
// is drawn at the screen's own resolution, and clicks still land on target.
// The menu: a click or a number picks a mode, the arrows that move the pick
// ride on it, and Play (Space or Enter) sits under the modes, above the skin.
// The how-to line lies inside the board's rim, and rows meet on hairlines;
// a road's dashed line runs between two lanes, not down the middle of one.
// Normal or Insane (N / I) under the modes: Insane has no grass or lily pads
// to rest on, and keeps bests of its own. A symbol keycap's ink (the menu's
// arrows) sits in the middle of its cap. A hop onto a moving log comes down on
// the middle of one of its cells and rides there; a crossing's warning light
// glows only inside its black square; a slow load's out-of-order first frame
// doesn't step the clock back.
const HOOK = ["window.__game = {", "window.__game = {\n  render: render,\n  rowTop: rowTopY,\n  get rows() { return rows; },\n  eagle: function () { triggerEagle(); },\n  get mode() { return gameMode; },\n  get skin() { return skinSel; },"];
const W = 704, H = 768;   // the canvas's logical size (11 × 12 tiles of 64)
// the first mode's top, one mode to the next, a mode's height, Normal and
// Insane's top, Play's, the turntable's floor
const MENU_Y = 250, STEP = 58, BH = 48, LEVEL_Y = MENU_Y + 3 * STEP + BH + 12, PLAY_Y = LEVEL_Y + 42 + 12, SKIN_Y = 640;

module.exports = async ({ browser, base, check, lib }) => {
  const { devices } = require("@playwright/test");
  const ctx = await lib.newContext(browser);
  const p = await lib.open(ctx, base, "games/road-bird/", { before: (pg) => lib.injectScript(pg, "games/road-bird/game.js", [HOOK]) });
  // the same moment of play drawn twice, 0.7 s of clock apart: the pixels that differ
  const moved = (eagle) => p.evaluate((eagle) => {
    const c = document.getElementById("game"), g = c.getContext("2d"), now = performance.now;
    if (eagle) __game.eagle();
    const shot = (t) => { performance.now = () => t; __game.render(); return g.getImageData(0, 0, c.width, c.height).data; };
    try {
      const a = shot(10000), b = shot(10700);
      let n = 0;
      for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) n++;
      return n;
    } finally { performance.now = now; }
  }, eagle);
  const fxOff = (off) => p.evaluate((off) => { if (window.RM_ON() !== off) document.querySelector(".rm-toggle").click(); }, off);

  await fxOff(false);
  const menuOn = await moved();
  await fxOff(true);
  const menuOff = await moved();
  check("road-bird: the menu moves with FX on, and holds still with FX off", menuOn > 0 && menuOff === 0, { menuOn, menuOff });

  await p.keyboard.press("Space"); await p.waitForTimeout(200);
  await p.keyboard.press("ArrowUp"); await p.waitForTimeout(300);
  await p.keyboard.press("p"); await p.waitForTimeout(100);
  const paused = await moved();
  check("road-bird, FX off: the pause card and the scene under it hold still", paused === 0, paused);

  await p.keyboard.press("p"); await p.waitForTimeout(100);
  const swoop = await moved(true);
  check("road-bird, FX off: the eagle's wings hold still as it swoops", swoop === 0, swoop);

  await p.waitForFunction(() => __game.state === "dead", null, { timeout: 20000 });   // (the swoop runs on game time: slower on a busy machine)
  const over = await moved();
  check("road-bird, FX off: the game-over card (with its NEW BEST) holds still", over === 0, over);

  // ---- the menu's arrow keycaps, in its own face: each arrow's ink sits in
  // the middle of its cap (an arrow hangs lower than a capital in this face,
  // and its tip ran into the cap's darker bottom edge, a line under it)
  const ink = await p.evaluate(() => {
    const g = document.createElement("canvas").getContext("2d");
    g.font = "bold 15px 'Trebuchet MS', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    const out = {};
    for (const k of ["↑", "↓"]) {
      let top = null, bottom = null, at = null;
      const mt = g.moveTo, fr = g.fillRect, ft = g.fillText;
      g.moveTo = function (x, y) { if (top == null) top = y; return mt.apply(this, arguments); };
      g.fillRect = function (x, y, w, h) { bottom = y + h / 1.6; return fr.apply(this, arguments); };   // (the bottom edge: lw * 1.6 tall, lw up from the cap's foot)
      g.fillText = function (s, x, y) { if (s === k) at = y; return ft.apply(this, arguments); };
      GameShell.drawKeys(g, "[" + k + "]", 100, 50);
      Object.assign(g, { moveTo: mt, fillRect: fr, fillText: ft });
      const m = g.measureText(k);
      out[k] = { above: +(at - m.actualBoundingBoxAscent - top).toFixed(1), below: +(bottom - at - m.actualBoundingBoxDescent).toFixed(1) };
    }
    return out;
  });
  check("road-bird: the menu's arrows sit in the middle of their keycaps, clear of the bottom edge",
    Object.values(ink).every((v) => Math.abs(v.above - v.below) <= 1 && v.below >= 1.5), ink);

  check("road-bird: no page errors", p.errs.length === 0, p.errs);
  await p.close();

  // ---- the strings a render draws, and a tap / click at a logical point
  const drawn = (pg) => pg.evaluate(() => {
    const g = document.getElementById("game").getContext("2d"), out = [];
    g.fillText = function (s) { out.push(String(s)); return CanvasRenderingContext2D.prototype.fillText.apply(this, arguments); };
    try { __game.render(); } finally { delete g.fillText; }
    return out.join(" | ");
  });
  const at = async (pg, x, y, tap) => {
    const b = await pg.locator("#game").boundingBox(), px = b.x + x * b.width / W, py = b.y + y * b.height / H;
    if (tap) await pg.touchscreen.tap(px, py); else await pg.mouse.click(px, py);
  };
  // ...the same, with where each string is drawn (the canvas's logical points)
  const drawnAt = (pg) => pg.evaluate(() => {
    const g = document.getElementById("game").getContext("2d"), out = [];
    g.fillText = function (s, x, y) { out.push({ s: String(s), x: Math.round(x), y: Math.round(y) }); return CanvasRenderingContext2D.prototype.fillText.apply(this, arguments); };
    try { __game.render(); } finally { delete g.fillText; }
    return out;
  });
  const shows = (pg, sel) => pg.evaluate((s) => { const e = document.querySelector(s); return e ? getComputedStyle(e).display !== "none" : null; }, sel);
  const unlocked = (pg) => pg.addInitScript(() => { try { localStorage.setItem("crossy_high_classic", "300"); } catch (e) {} });   // every skin

  // desktop: C changes the skin, the hints name the keys
  let d = await lib.open(ctx, base, "games/road-bird/", { before: async (pg) => { await unlocked(pg); await lib.injectScript(pg, "games/road-bird/game.js", [HOOK]); } });
  const s0 = await d.evaluate(() => __game.skin); await d.keyboard.press("c"); const s1 = await d.evaluate(() => __game.skin);
  const deskMenu = await drawn(d);
  const deskHint = { keys: await shows(d, "#hint .gs-keys"), touch: await shows(d, "#hint .gs-touch") };
  check("road-bird, desktop (guard): C changes the skin", s1 !== s0, { s0, s1 });
  check("road-bird, desktop: the hints name the keys", deskHint.keys && deskHint.touch === false && deskMenu.split(" | ").includes("C") && /SPACE/.test(deskMenu), { deskHint, deskMenu });
  // the menu: ↑ and ↓ ride on the picked mode and go with it, Play wears Space
  // or Enter between the modes and the skin, and no line of keys is left
  const named = (list, s) => list.filter((t) => t.s === s);
  const onMode = (t, i) => !!t && t.y > MENU_Y + i * STEP && t.y < MENU_Y + i * STEP + BH && t.x > (W + 380) / 2;
  const menuAt = await drawnAt(d);
  await d.keyboard.press("3"); await d.waitForTimeout(100);
  const menu3 = await drawnAt(d);
  const arrows = { up0: named(menuAt, "↑"), down0: named(menuAt, "↓"), up3: named(menu3, "↑"), down3: named(menu3, "↓") };
  check("road-bird, desktop: one ↑ and one ↓ ride beside the picked mode and go with it; no line of keys says select or tap to play",
    Object.keys(arrows).every((k) => arrows[k].length === 1) && onMode(arrows.up0[0], 0) && onMode(arrows.down0[0], 0) && onMode(arrows.up3[0], 2) && onMode(arrows.down3[0], 2) &&
    !/ select {2}•|tap to play/.test(deskMenu), { arrows, deskMenu });
  const playKey = named(menuAt, "SPACE or ENTER"), skinAt = menuAt.find((t) => /^Skin: /.test(t.s));
  check("road-bird, desktop: Play wears Space or Enter, under the four modes and above the skin",
    playKey.length === 1 && playKey[0].y > PLAY_Y && playKey[0].y < PLAY_Y + 48 && menuAt.some((t) => t.s === "Play") && !!skinAt && skinAt.y > PLAY_Y + 48 + 60, { playKey, skinAt });
  // a click picks a mode, as its number does; Play starts the picked one
  await at(d, W / 2, MENU_Y + STEP + 24); await d.waitForTimeout(150);        // Cars & Trucks
  const clicked = await d.evaluate(() => ({ state: __game.state, sel: __game.menuSel }));
  // the how-to line lies inside the board, clear of its rim, whatever the window
  const hintBox = (pg) => pg.evaluate(() => {
    const h = document.getElementById("hint").getBoundingClientRect(), c = document.getElementById("game").getBoundingClientRect();
    // (oneLine: on a short window's small board it wrapped, onto the menu's last line)
    const oneLine = h.height < 2 * parseFloat(getComputedStyle(document.getElementById("hint")).fontSize);
    return { top: Math.round(h.top), bottom: Math.round(h.bottom), board: Math.round(c.bottom), boardH: Math.round(c.height), over: Math.round(Math.max(c.left - h.left, h.right - c.right)), oneLine, win: innerHeight };
  });
  const hintAt = {};
  for (const [w, h] of [[1280, 900], [1366, 657], [1280, 600]]) {
    await d.setViewportSize({ width: w, height: h }); await d.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    hintAt[w + "x" + h] = await hintBox(d);
  }
  await d.setViewportSize({ width: 1280, height: 900 }); await d.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  check("road-bird, desktop: the how-to line lies inside the board, clear of its rim, on one line (1280 x 900, 1366 x 657, 1280 x 600)",
    Object.keys(hintAt).every((k) => { const b = hintAt[k]; return b.bottom <= b.board - 10 && b.top >= b.board - b.boardH * 0.08 && b.over <= 0 && b.oneLine; }), hintAt);
  // the keys that are on the corner buttons already (Esc for the games page,
  // M for the sound) aren't listed again on the board; on the game-over card
  // Space and Backspace ride on their own buttons, with no line of keys under
  // them; and the how-to-play line along the foot of the page is lettered
  // like the board's captions (white, with a dark outline)
  await at(d, W / 2, PLAY_Y + 25); await d.waitForTimeout(300);                // Play
  const played = await d.evaluate(() => ({ state: __game.state, mode: __game.mode }));
  check("road-bird, desktop: a click picks a mode without starting it, and Play starts the picked one",
    clicked.state === "menu" && clicked.sel === 1 && played.state === "playing" && played.mode === "cars", { clicked, played });
  await d.evaluate(() => __game.death("runover"));
  await d.waitForFunction(() => __game.state === "dead", null, { timeout: 15000 });
  const overAt = await drawnAt(d), overAll = overAt.map((t) => t.s).join(" | ");
  const on = (s, y0) => overAt.some((t) => t.s === s && t.y > y0 && t.y < y0 + 50 && t.x > (W - 300) / 2 && t.x < (W + 300) / 2);
  const hintLook = await d.evaluate(() => { const c = getComputedStyle(document.getElementById("hint")); return { color: c.color, outlined: c.textShadow !== "none" && /rgba?\(0, 0, 0/.test(c.textShadow) }; });
  check("road-bird, desktop: Esc and M aren't listed again on the menu or the game-over card; Space or Enter rides on Play Again and ⌫ on Main Menu, with no line of keys under them",
    !/ESC/i.test(deskMenu) && !/ESC|mute|play again|menu  /i.test(overAll.replace(/Play Again|Main Menu/g, "")) && on("SPACE or ENTER", H * 0.60) && on("⌫", H * 0.60 + 64), { deskMenu, overAll });
  check("road-bird, desktop: the how-to-play line is lettered like the board's captions (white, dark outline)", hintLook.color === "rgb(255, 255, 255)" && hintLook.outlined, hintLook);
  await d.close();

  // ---- rows meet on hairlines: no band across the board deeper than 2 px (they
  // were 4 to 15, and a river's near bank a brown one 7 deep), on the menu and
  // in River, where water meets the grass in front of it
  d = await lib.open(ctx, base, "games/road-bird/", { before: (pg) => lib.injectScript(pg, "games/road-bird/game.js", [HOOK]) });
  const bands = (pg) => pg.evaluate((W) => {
    const g = document.getElementById("game").getContext("2d"), fr = g.fillRect, out = {};
    g.fillRect = function (x, y, w, h) { if (w >= W && h > 2.5 && h < 40) out[Math.round(h)] = (out[Math.round(h)] || 0) + 1; return fr.apply(this, arguments); };
    try { __game.render(); } finally { delete g.fillRect; }
    return out;
  }, W);
  const bandsMenu = await bands(d);
  // a road two lanes deep, grass on either side, just ahead of the chicken: one dashed
  // line, on the seam between the two lanes, none down the middle of either or at its edges
  const lanes = await d.evaluate(() => {
    const R = __game.rows, gy = __game.player.gy;
    let road = null;
    for (let r = gy + 1; r < gy + 400 && !road; r++) { __game.rowTypes(r, r); if (R[r] && R[r].type === "road") road = R[r]; }
    const grass = R[gy], a = gy + 2;
    R[a - 1] = grass; R[a] = road; R[a + 1] = road; R[a + 2] = grass;
    const g = document.getElementById("game").getContext("2d"), sld = g.setLineDash, mt = g.moveTo, ys = [];
    let dashed = false;
    g.setLineDash = function (d) { dashed = d.length > 0; return sld.apply(this, arguments); };
    g.moveTo = function (x, y) { if (dashed) ys.push(y); return mt.apply(this, arguments); };
    try { __game.render(); } finally { delete g.setLineDash; delete g.moveTo; }
    const at = (y) => ys.some((v) => Math.abs(v - y) < 1), t0 = __game.rowTop(a), t1 = __game.rowTop(a + 1);
    return { seam: at(t0 + 1.5), middles: at(t0 + 32) || at(t1 + 32), edges: at(t1 + 1.5) || at(t0 + 64 - 1.5), road: !!road };
  });
  check("road-bird: a road's dashed line runs on the seam between two lanes, not down the middle of either, and not along the road's edges",
    lanes.road && lanes.seam && !lanes.middles && !lanes.edges, lanes);
  await d.keyboard.press("4"); await d.keyboard.press("Enter"); await d.waitForTimeout(300);
  const bandsRiver = await bands(d);
  check("road-bird: rows meet on hairlines, on the menu and in River (no band across the board deeper than 2 px)",
    Object.keys(bandsMenu).length === 0 && Object.keys(bandsRiver).length === 0 && (await d.evaluate(() => __game.mode)) === "river", { bandsMenu, bandsRiver });
  check("road-bird (seams): no page errors", d.errs.length === 0, d.errs);
  await d.close();

  // ---- a hop onto a log lands on the middle of one of its cells and stays
  // there as it rides (it sat a frame's drift off, for the whole ride), and
  // comes down there rather than sliding into place once it has touched down
  // (it had up to a third of a cell left to slide)
  {
    const LOGHOOK = ["window.__game = {", "window.__game = {\n  get renderGx() { return renderGx; }, get rows() { return rows; }, get hopTimer() { return hopTimer; }, itemCol, move, startCurrentMode, setMode: (m, ins) => { gameMode = m; insane = ins; },"];
    const q = await lib.open(ctx, base, "games/road-bird/", { before: (pg) => lib.injectScript(pg, "games/road-bird/game.js", [LOGHOOK]) });
    const rides = await q.evaluate(async () => {
      const G = __game, frame = () => new Promise((r) => requestAnimationFrame(r)), out = [];
      // (the cell of a log in this row nearest the chicken, from where it is drawn and where it is)
      const cellOff = (row, x) => { let d = null; for (const it of row.items) { const c = G.itemCol(row, it); for (let k = 0; k < it.len; k++) if (d == null || Math.abs(x - c - k) < Math.abs(d)) d = x - c - k; } return d; };
      for (let tries = 0; tries < 30 && out.length < 8; tries++) {
        G.setMode("river", true); G.startCurrentMode();   // (Insane River: every row ahead is logs)
        for (let hop = 0; hop < 4 && out.length < 8; hop++) {
          const pl = G.player, row = G.rows[pl.gy + 1];
          if (!row || row.type !== "river") break;
          let ok = false;   // wait for a log to come under the chicken by the time it lands
          for (let f = 0; f < 300 && !ok; f++) {
            await frame();
            const ahead = row.dir * row.speed * 0.17, cx = pl.gx + 0.5;
            ok = row.items.some((it) => { const c = G.itemCol(row, it) + ahead; return cx > c + 0.35 && cx < c + it.len - 0.35; });
          }
          if (!ok || G.state !== "playing") break;
          G.move(0, 1);
          // (the landing frame's length too: the log drifts on through it before
          // the landing's snap, so a long frame on a busy machine leaves that much)
          let tPrev = performance.now(), fdt = 0;
          while (G.hopTimer > 0) { const t = await frame(); fdt = t - tPrev; tPrev = t; }
          const slide = Math.abs(G.renderGx - pl.gx), allow = 0.03 + Math.abs(row.speed) * Math.min(0.05, fdt / 1000);
          for (let f = 0; f < 20; f++) await frame();
          if (G.state !== "playing") break;
          out.push({ slide: +slide.toFixed(3), allow: +allow.toFixed(3), off: +cellOff(G.rows[pl.gy], pl.gx).toFixed(3), drawn: +cellOff(G.rows[pl.gy], G.renderGx).toFixed(3) });
        }
      }
      return out;
    });
    check("road-bird: a hop onto a moving log lands on the middle of a cell and rides there, drawn there too, with nothing left to slide once it has landed",
      rides.length >= 5 && rides.every((r) => Math.abs(r.off) < 0.002 && Math.abs(r.drawn) < 0.005 && r.slide <= r.allow), rides);
    check("road-bird (logs): no page errors", q.errs.length === 0, q.errs);
    await q.close();
  }

  // ---- a first frame stamped before the game read its clock (a slow load) is
  // a step back: served here with the clock read 3 s late, so it always is.
  // The step the game is handed is never below 0.
  {
    const q = await lib.open(ctx, base, "games/road-bird/", { before: (pg) => lib.injectScript(pg, "games/road-bird/game.js", [HOOK,
      ["let last = performance.now();", "let last = performance.now() + 3000;"],
      ["    updateFx(dt);", "    (window.__dts = window.__dts || []).push(dt); updateFx(dt);"]]) });
    const dts = await q.evaluate(() => new Promise((r) => { let k = 0; (function f() { if (++k < 10) requestAnimationFrame(f); else r(window.__dts || []); })(); }));
    check("road-bird: a slow load's out-of-order first frame doesn't step the game's clock back", dts.length > 0 && Math.min(...dts) >= 0, { steps: dts.length, least: Math.min(...dts) });
    check("road-bird (first frame): no page errors", q.errs.length === 0, q.errs);
    await q.close();
  }

  // ---- a crossing's warning light: lit, its glow tints the black square of
  // the signal but stops at its edge (it spilled 2 px past it all round)
  {
    const q = await lib.open(ctx, base, "games/road-bird/", { before: (pg) => lib.injectScript(pg, "games/road-bird/game.js", [HOOK]) });
    await q.evaluate(() => { if (!window.RM_ON()) document.querySelector(".rm-toggle").click(); });   // (FX off: the light shows steady while it warns)
    await q.keyboard.press("3"); await q.keyboard.press("Enter");
    await q.waitForFunction(() => __game.state === "playing", null, { timeout: 8000 });
    const glow = await q.evaluate(() => {
      const c = document.getElementById("game"), g = c.getContext("2d"), R = __game.rows, now = performance.now;
      // the nearest crossing ahead (a run of Trains is mostly crossings, but
      // it starts on grass and a grass row or two can follow)
      let rail = null;
      for (let r = __game.player.gy + 1; r < __game.player.gy + 9 && !rail; r++) if (R[r] && R[r].type === "rail") rail = R[r];
      if (!rail) return null;
      Object.assign(rail, { state: "idle", timer: 99 });
      // every other crossing held dark for the two pictures: one whose train
      // had begun to come (a busy machine gives them the time) is lit in both,
      // and its glow was caught in place of this one's
      const others = Object.values(R).filter((row) => row && row.type === "rail" && row !== rail).map((row) => ({ row, state: row.state, timer: row.timer }));
      const dark = () => others.forEach((o) => { o.row.state = "idle"; o.row.timer = 99; });
      // the light's middle and the transform it's drawn through (its glow is the arc of radius 10)
      let at = null;
      const arc = g.arc;
      g.arc = function (x, y, r) { if (r === 10 && !at && /255, 60, 60/.test(g.fillStyle)) { const t = g.getTransform(); at = { x, y, t: [t.a, t.d, t.e, t.f] }; } return arc.apply(this, arguments); };
      const shot = (state) => { dark(); rail.state = state; performance.now = () => 5000; try { __game.render(); } finally { performance.now = now; } return g.getImageData(0, 0, c.width, c.height); };
      const off = shot("idle"), on = shot("warn");
      delete g.arc;
      others.forEach((o) => { o.row.state = o.state; o.row.timer = o.timer; });
      if (!at) return { noGlow: true };
      const red = (img, lx, ly) => { const px = Math.round(at.t[0] * (at.x + lx) + at.t[2]), py = Math.round(at.t[1] * (at.y + ly) + at.t[3]), i = (py * c.width + px) * 4; return img.data[i] - img.data[i + 1]; };
      // just outside the square (it spans 8 either way of the light) and just inside a corner
      const outside = [[-9.5, 0], [9.5, 0], [0, -9.5], [0, 9.5]].map(([x, y]) => red(on, x, y) - red(off, x, y));
      const inside = red(on, -6, -6) - red(off, -6, -6);
      return { outside, inside };
    });
    check("road-bird: a crossing's lit warning light tints its black square and no further",
      !!glow && !glow.noGlow && glow.outside.every((d) => Math.abs(d) <= 2) && glow.inside > 20, glow);
    check("road-bird (warning light): no page errors", q.errs.length === 0, q.errs);
    await q.close();
  }

  // phone: a tap on the turntable changes the skin; the hints say tap / swipe
  const phone = await lib.newContext(browser, devices["Pixel 7"]);
  let m = await lib.open(phone, base, "games/road-bird/", { before: async (pg) => { await unlocked(pg); await lib.injectScript(pg, "games/road-bird/game.js", [HOOK]); } });
  const t0 = await m.evaluate(() => __game.skin);
  await at(m, W / 2, SKIN_Y - 10, true); await m.waitForTimeout(100);
  const t1 = await m.evaluate(() => ({ skin: __game.skin, state: __game.state }));
  const phoneMenu = await drawn(m);
  const phoneHint = { keys: await shows(m, "#hint .gs-keys"), touch: await shows(m, "#hint .gs-touch") };
  check("road-bird, phone: a tap on the skin turntable changes the skin (and doesn't start a game)", t1.skin !== t0 && t1.state === "menu", { t0, t1 });
  // (the how-to line is under the board there: the page has the room)
  const phoneLine = await m.evaluate(() => { const h = document.getElementById("hint").getBoundingClientRect(), c = document.getElementById("game").getBoundingClientRect(); return { top: Math.round(h.top), bottom: Math.round(h.bottom), board: Math.round(c.bottom), win: innerHeight }; });
  check("road-bird, phone: the how-to line sits just under the board, on the page", phoneLine.top >= phoneLine.board + 4 && phoneLine.top <= phoneLine.board + 24 && phoneLine.bottom <= phoneLine.win, phoneLine);
  await at(m, W / 2, MENU_Y + 3 * STEP + 24, true); await m.waitForTimeout(150); // River: a tap picks it
  const tapped = await m.evaluate(() => ({ state: __game.state, sel: __game.menuSel }));
  await at(m, W / 2, PLAY_Y + 25, true); await m.waitForTimeout(200);            // Play
  const tapPlay = await m.evaluate(() => ({ state: __game.state, mode: __game.mode }));
  check("road-bird, phone: a tap picks a mode, and a tap on Play starts it", tapped.state === "menu" && tapped.sel === 3 && tapPlay.state === "playing" && tapPlay.mode === "river", { tapped, tapPlay });
  await m.tap(".gs-pause-btn"); await m.waitForTimeout(100);
  const phonePause = await drawn(m);
  await m.tap(".gs-pause-btn"); await m.waitForTimeout(100);
  await m.evaluate(() => __game.eagle()); await m.waitForFunction(() => __game.state === "dead", null, { timeout: 20000 });   // (the swoop runs on game time: slower on a busy machine)
  const phoneOver = await drawn(m);
  check("road-bird, phone: the hints say tap / swipe, not keys (menu, skin, pause card, game over, page)",
    phoneHint.keys === false && phoneHint.touch && /tap to change/.test(phoneMenu) && !/\bC\b/.test(phoneMenu) && !/SPACE|ESC/.test(phoneMenu) &&
    /tap to resume/.test(phonePause) && !/\bP\b|Esc/.test(phonePause) && !/SPACE|ESC|⌫/.test(phoneOver),
    { phoneHint, phoneMenu, phonePause, phoneOver });
  check("road-bird, phone: no page errors", m.errs.length === 0, m.errs);
  await m.close();
  await phone.close();

  // ---- a 2× screen: the canvas has two pixels for every page pixel of the
  // board (it had W × H times 2, under that where the board is shown larger),
  // drawn in the game's units, before and after a resize; clicks land on target
  const retina = await lib.newContext(browser, { deviceScaleFactor: 2 });
  const r = await lib.open(retina, base, "games/road-bird/", { before: (pg) => lib.injectScript(pg, "games/road-bird/game.js", [HOOK]) });
  const fitted = () => r.evaluate(([W, H]) => {
    const c = document.getElementById("game"), t = c.getContext("2d").getTransform();
    return { k: +(c.width / c.clientWidth).toFixed(2), kh: +(c.height / c.clientHeight).toFixed(2), sx: +(t.a / (c.width / W)).toFixed(3), sy: +(t.d / (c.height / H)).toFixed(3) };
  }, [W, H]);
  const size = await fitted();
  await at(r, W / 2, MENU_Y + 2 * STEP + 24); await r.waitForTimeout(150);   // the Trains button
  await at(r, W / 2, PLAY_Y + 25); await r.waitForTimeout(300);              // Play
  const picked = await r.evaluate(() => ({ mode: __game.mode, state: __game.state }));
  await r.setViewportSize({ width: 900, height: 600 }); await r.waitForTimeout(300);
  const small = await fitted();
  const sharp = (s) => s.k >= 1.95 && s.kh >= 1.95 && s.sx === 1 && s.sy === 1;
  check("road-bird, 2× screen: the canvas is drawn at the screen's own resolution in the game's units (also after a resize), and a click picks the mode under it (Play then starts it)",
    sharp(size) && sharp(small) && picked.mode === "trains" && picked.state === "playing", { size, small, picked });
  check("road-bird, 2× screen: frames draw with no page errors", r.errs.length === 0, r.errs);
  await r.close();
  await retina.close();

  // ---- Normal or Insane, side by side under the modes: N and I (or a click)
  // pick one, and it is remembered, each keycap on its button's outer side.
  // Insane has no grass after the row you start on, in every mode, and no
  // lily pads (Normal keeps its rests); each keeps its own bests, shown on the modes and in
  // play, and the game-over card says which it was.
  {
    const seed = (pg) => pg.addInitScript(() => { try { localStorage.setItem("crossy_high_classic", "42"); localStorage.setItem("crossy_high_classic_insane", "7"); } catch (e) {} });
    const q = await lib.open(ctx, base, "games/road-bird/", { before: async (pg) => { await seed(pg); await lib.injectScript(pg, "games/road-bird/game.js", [HOOK]); } });
    const ins = () => q.evaluate(() => ({ ins: __game.insane, saved: localStorage.getItem("crossy_insane"), state: __game.state }));
    const at0 = await drawnAt(q), normalMenu = at0.map((t) => t.s).join(" | ");
    const capN = named(at0, "N"), capI = named(at0, "I"), mid = (t) => !!t && t.y > LEVEL_Y && t.y < LEVEL_Y + 42;
    const picks = { start: await ins() };
    await q.keyboard.press("i"); picks.i = await ins();
    const insaneMenu = await drawn(q);
    await q.keyboard.press("n"); picks.n = await ins();
    await at(q, (W + 380) / 2 - 60, LEVEL_Y + 21); await q.waitForTimeout(150); picks.click = await ins();
    await q.reload({ waitUntil: "domcontentloaded" }); await q.waitForSelector(".mute-toggle"); await q.waitForTimeout(300);
    picks.reloaded = await ins();
    check("road-bird: Normal and Insane sit under the modes, N and I on their outer sides; I, N and a click pick (nothing starts), and the pick is remembered",
      capN.length === 1 && capI.length === 1 && mid(capN[0]) && mid(capI[0]) && capN[0].x < (W - 380) / 2 && capI[0].x > (W + 380) / 2 &&
      /Normal/.test(normalMenu) && /Insane/.test(normalMenu) && /no grass/.test(normalMenu) &&
      picks.start.ins === false && picks.i.ins === true && picks.i.saved === "1" && picks.i.state === "menu" && picks.n.ins === false && picks.n.saved === "0" &&
      picks.click.ins === true && picks.click.state === "menu" && picks.reloaded.ins === true, { capN, capI, picks });
    check("road-bird: each keeps its own bests (Classic shows 42 on Normal, 7 on Insane)", /BEST 42/.test(normalMenu) && !/BEST 7\b/.test(normalMenu) && /BEST 7\b/.test(insaneMenu) && !/BEST 42/.test(insaneMenu), { normalMenu, insaneMenu });
    // the rows ahead in each mode, both ways
    const grass = {};
    for (const [n, mode] of [["1", "classic"], ["2", "cars"], ["3", "trains"], ["4", "river"]]) {
      for (const level of ["n", "i"]) {
        await q.keyboard.press(n); await q.keyboard.press(level); await q.keyboard.press("Enter");
        await q.waitForFunction(() => __game.state === "playing", null, { timeout: 8000 });
        const got = await q.evaluate(() => {
          const t = __game.rowTypes(0, 400), R = __game.rows;
          let pads = 0;
          for (let r = 1; r <= 400; r++) if (R[r] && R[r].type === "river" && R[r].variant === "pads") pads++;
          return { start: t[0], ahead: t.slice(1).filter((x) => x === "grass").length, pads, mode: __game.mode };
        });
        if (mode === "classic" && level === "i") got.hud = await drawn(q);
        await q.evaluate(() => __game.death("runover"));
        await q.waitForFunction(() => __game.state === "dead", null, { timeout: 15000 });
        if (mode === "classic" && level === "i") got.over = await drawn(q);
        await q.keyboard.press("Backspace"); await q.waitForFunction(() => __game.state === "menu", null, { timeout: 8000 });
        grass[mode + (level === "i" ? " insane" : "")] = got;
      }
    }
    check("road-bird: in Insane not one grass row comes after the one you start on, in every mode; Normal still has its rests",
      ["classic", "cars", "trains", "river"].every((m) => grass[m].mode === m && grass[m + " insane"].mode === m && grass[m].ahead > 3 && grass[m + " insane"].ahead === 0 && grass[m + " insane"].start === "grass"),
      Object.fromEntries(Object.entries(grass).map(([k, v]) => [k, { start: v.start, ahead: v.ahead, mode: v.mode }])));
    check("road-bird: in Insane no river has lily pads to stand on (its rivers are all logs); Normal's Classic and River still have them",
      ["classic", "cars", "trains", "river"].every((m) => grass[m + " insane"].pads === 0) && grass.classic.pads > 0 && grass.river.pads > 0,
      Object.fromEntries(Object.entries(grass).map(([k, v]) => [k, v.pads])));
    const ci = grass["classic insane"];
    check("road-bird: an Insane run says so beside its best (7), and its game-over card names it",
      /INSANE {2}· {2}BEST 7\b/.test(ci.hud) && /Classic, Insane {2}· {2}Score/.test(ci.over), { hud: ci.hud, over: ci.over });
    check("road-bird (Normal and Insane): no page errors", q.errs.length === 0, q.errs);
    await q.close();
  }

  // ---- a truck is one vehicle: no road shows between its box and its cab,
  // along its side or across its roof, whichever way it drives (the lane is
  // drawn with the truck and without it: where the truck is, a pixel still
  // the empty lane's is road showing through)
  {
    const q = await lib.open(ctx, base, "games/road-bird/", { before: (pg) => lib.injectScript(pg, "games/road-bird/game.js", [HOOK]) });
    await q.keyboard.press("2"); await q.keyboard.press("Enter");
    await q.waitForFunction(() => __game.state === "playing", null, { timeout: 8000 });
    const truck = await q.evaluate(() => {
      const c = document.getElementById("game"), g = c.getContext("2d"), R = __game.rows, gy = __game.player.gy, now = performance.now;
      // a lane with another lane in front of it (so nothing nearer stands over the truck), clear of the bird
      let r = null;
      for (let k = gy + 2; k < gy + 9 && r === null; k++) if (R[k] && R[k].type === "road" && R[k - 1] && R[k - 1].type === "road") r = k;
      if (r === null) return { noLane: true };
      const row = R[r], near = R[r - 1], keep = { items: row.items, dir: row.dir, coin: row.coin, pol: row.police.state, nearItems: near.items, nearPol: near.police.state };
      let t = null;
      const tr = g.translate;
      g.translate = function () { const out = tr.apply(this, arguments); if (!t) t = g.getTransform(); return out; };
      const shot = () => { performance.now = () => 5000; try { __game.render(); } finally { performance.now = now; } return g.getImageData(0, 0, c.width, c.height).data; };
      const out = {};
      try {
        row.coin = null; row.police.state = "none"; near.items = []; near.police.state = "none";
        for (const dir of [1, -1]) {
          row.dir = dir;
          row.items = []; const empty = shot();
          row.items = [{ x: 3, len: 2.8, type: "truck", color: "#d94f4f" }]; const full = shot();
          const x = 3 * 64, w = 2.8 * 64, y0 = __game.rowTop(r) + 64 * 0.24, d = 32;
          const lines = {};
          for (const [name, wy] of [["side", y0 + d - 10], ["roof", y0 - 8]]) {
            let road = 0, drawn = 0, first = null;
            for (let wx = x + 6; wx <= x + w - 6; wx++) {
              const px = Math.round(t.a * wx + t.e), py = Math.round(t.d * wy + t.f), i = (py * c.width + px) * 4;
              const same = Math.max(Math.abs(full[i] - empty[i]), Math.abs(full[i + 1] - empty[i + 1]), Math.abs(full[i + 2] - empty[i + 2])) <= 8;
              if (same) { road++; if (first === null) first = Math.round(wx - x); } else drawn++;
            }
            lines[name] = { road, drawn, first };
          }
          // the truck's foot, just over its wheels: none of the dark grey rail that ran its whole length
          let dark = 0;
          for (let wx = x + 6; wx <= x + w - 6; wx++) {
            const px = Math.round(t.a * wx + t.e), py = Math.round(t.d * (y0 + d - 4) + t.f), i = (py * c.width + px) * 4;
            if (Math.abs(full[i] - 44) <= 14 && Math.abs(full[i + 1] - 44) <= 14 && Math.abs(full[i + 2] - 51) <= 14) dark++;
          }
          lines.foot = { dark };
          out[dir > 0 ? "right" : "left"] = lines;
        }
      } finally {
        Object.assign(row, { items: keep.items, dir: keep.dir, coin: keep.coin }); row.police.state = keep.pol;
        near.items = keep.nearItems; near.police.state = keep.nearPol;
        g.translate = tr;
      }
      return out;
    });
    check("road-bird: a truck is one vehicle: no road shows between its box and its cab, along its side or over its roof, driving either way",
      !!truck && !truck.noLane && ["right", "left"].every((s) => ["side", "roof"].every((l) => truck[s][l].road === 0 && truck[s][l].drawn > 150)), truck);
    check("road-bird: a truck has no dark grey line along its foot over the wheels, driving either way",
      !!truck && !truck.noLane && ["right", "left"].every((s) => truck[s].foot.dark === 0), truck && !truck.noLane ? { right: truck.right.foot, left: truck.left.foot } : truck);
    check("road-bird (truck): no page errors", q.errs.length === 0, q.errs);
    await q.close();
  }

  // ---- the eagle's warning ring and a splash aren't cut off at the edge of
  // the chicken's row: the ring reaches into the rows in front of it (below
  // on the screen), and the splash's ripples into the rows on both sides.
  // Each is drawn with the effect and without it (a switch added for the
  // test): rows away from the chicken's, a pixel the effect leaves alone is
  // one it was cut off from. (Both used to stop dead at the row's edge.)
  {
    const RING = ["ctx.beginPath(); ctx.arc(sx, baseY, 26 + 26 * p, 0, 7); ctx.fill();", "if (!window.__noFx) { ctx.beginPath(); ctx.arc(sx, baseY, 26 + 26 * p, 0, 7); ctx.fill(); }"];
    const SPLASH = ["function drawSplash(sx, sy, t, face) {", "function drawSplash(sx, sy, t, face) {\n  if (window.__noFx) return;"];
    const MORE = ["window.__game = {", "window.__game = {\n  render: render,\n  rowTop: rowTopY,\n  get rows() { return rows; },\n  get cam() { return cameraY; },\n  set cam(v) { cameraY = v; },\n  get da() { return deathAnim; },\n  get rgx() { return renderGx; },\n  get rgy() { return renderGy; },"];
    const q = await lib.open(ctx, base, "games/road-bird/", { before: (pg) => lib.injectScript(pg, "games/road-bird/game.js", [MORE, RING, SPLASH]) });
    await q.keyboard.press("2"); await q.keyboard.press("Enter");
    await q.waitForFunction(() => __game.state === "playing", null, { timeout: 8000 });
    const seen = await q.evaluate(() => {
      const c = document.getElementById("game"), g = c.getContext("2d"), now = performance.now, G = __game;
      let t = null; const tr = g.translate;
      g.translate = function () { const o = tr.apply(this, arguments); if (!t) t = g.getTransform(); return o; };
      const shot = (off) => { window.__noFx = off; performance.now = () => 5000; try { G.render(); } finally { performance.now = now; window.__noFx = false; } return g.getImageData(0, 0, c.width, c.height).data; };
      // how many pixels along a line across the effect it changes, at a world y
      const changed = (a, b, sx, wy, half) => {
        let n = 0;
        for (let wx = sx - half; wx <= sx + half; wx++) {
          const px = Math.round(t.a * wx + t.e), py = Math.round(t.d * wy + t.f), i = (py * c.width + px) * 4;
          if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > 6) n++;
        }
        return n;
      };
      const out = {};
      try {
        // the ring, with the chicken two thirds of a row from where the eagle strikes
        G.cam = -G.rgy * 64 - (768 - 32 - 40);
        const sx = (G.rgx + 0.5) * 64, by = -G.rgy * 64 - G.cam, r = Math.round(G.rgy), bottom = G.rowTop(r) + 64;
        const on = shot(false), off = shot(true);
        out.ring = { inRow: changed(on, off, sx, by + 20, 10), below: changed(on, off, sx, bottom + 6, 14) };
        // the splash, its outer ripple a little wider than the row: into the
        // lanes beside it where they are water, never over a bank of grass
        G.death("water");
        G.da.t = 0.6;
        const dx = (G.da.gx + 0.5) * 64, rr = Math.round(G.da.gy), top = G.rowTop(rr);
        const river = () => ({ type: "river", variant: "pads", dir: 1, speed: 0, cycle: 20, items: [], shift: 0 });
        const grass = () => ({ type: "grass", trees: [], decos: [] });
        G.rows[rr] = river(); G.rows[rr + 1] = river(); G.rows[rr - 1] = river();
        let s1 = shot(false), s0 = shot(true);
        out.splash = { above: changed(s1, s0, dx, top - 1.5, 6), below: changed(s1, s0, dx, top + 64 + 1.5, 6), inRow: changed(s1, s0, dx, top + 6, 30) };
        G.rows[rr + 1] = grass(); G.rows[rr - 1] = grass();
        s1 = shot(false); s0 = shot(true);
        out.banks = { above: changed(s1, s0, dx, top - 1.5, 6) + changed(s1, s0, dx, top - 8, 20), below: changed(s1, s0, dx, top + 64 + 1.5, 6) + changed(s1, s0, dx, top + 64 + 8, 20), inRow: changed(s1, s0, dx, top + 6, 30) };
      } finally { g.translate = tr; }
      return out;
    });
    check("road-bird: the eagle's warning ring isn't cut off at the chicken's row: it reaches over the row in front, drawn on top of it",
      seen.ring.inRow > 10 && seen.ring.below > 20, seen.ring);
    check("road-bird: a splash isn't cut off at the water's row: where the lanes above and below are water too, its ripple reaches into them",
      seen.splash.above > 0 && seen.splash.below > 0, seen.splash);
    check("road-bird: a splash's ripples stay on the water: beside a grass lane above or below, none is drawn over the grass (still drawn on the water)",
      seen.banks.above === 0 && seen.banks.below === 0 && seen.banks.inRow > 0, seen.banks);
    check("road-bird (ring and splash): no page errors", q.errs.length === 0, q.errs);
    await q.close();
  }

  await ctx.close();

  // ---- the haulage company's livery: only its own lorries, the black-and-
  // white ones (a minority), carry SAM LU HAULAGE in white on a black band
  // along the side of the box, inside the box and never mirrored, whichever
  // way it drives; where the board is shown so small that the words would
  // come out under 9 page pixels, the band says SAM LU alone, at 9 or more.
  // The coloured lorries are plain. The lorries keep their length (their hit
  // box) and drawing them changes nothing about them; no "made by" line.
  const mob = (w, h) => ({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
  for (const [label, opts] of [["1280x900", {}], ["1366x657", { viewport: { width: 1366, height: 657 } }], ["1280x600", { viewport: { width: 1280, height: 600 } }],
    ["Pixel 7", devices["Pixel 7"]], ["phone 320x568", mob(320, 568)], ["phone 375x553", mob(375, 553)], ["phone 360x560", mob(360, 560)], ["Pixel 7 sideways", devices["Pixel 7 landscape"]]]) {
    const c = await lib.newContext(browser, opts);
    // (the company's lorries made common here, one lorry in two rather than
    // one in five or six, so both kinds are on the board well before the
    // eagle ends an idle run, however busy the machine)
    const q = await lib.open(c, base, "games/road-bird/", { before: (pg) => lib.injectScript(pg, "games/road-bird/game.js", [HOOK, ["const FLEET_CHANCE = 0.18,", "const FLEET_CHANCE = 0.5,"]]) });
    await q.evaluate(() => { __game.render(); });
    // (a run of Cars & Trucks, all roads, until a lorry is on the board)
    await q.keyboard.press("2"); await q.waitForTimeout(80);
    await q.keyboard.press("Enter");
    // (until both a company lorry and a coloured one are on the board)
    await q.waitForFunction(() => { __game.render(); return (__game.liveries || []).length > 0 && (__game.trucks || []).some((t) => !t.fleet); }, null, { timeout: 20000, polling: 200 }).catch(() => {});
    const r = await q.evaluate(() => {
      const items = () => JSON.stringify(Object.keys(__game.rows).map((k) => __game.rows[k]).filter((row) => row.type === "road").map((row) => row.items.map((it) => [it.x, it.len, it.type])));
      const before = items();
      __game.render();
      const after = items(), liveries = __game.liveries || [];
      const lens = [];
      Object.keys(__game.rows).forEach((k) => { const row = __game.rows[k]; if (row.type === "road") row.items.forEach((it) => lens.push(it.type + ":" + it.len)); });
      const trucks = __game.trucks || [];
      return { liveries, same: before === after, lens: [...new Set(lens)], madeBy: /made by/i.test(document.body.innerText),
        fleet: trucks.filter((t) => t.fleet).length, plain: trucks.filter((t) => !t.fleet).length, fleetCab: [...new Set(trucks.filter((t) => t.fleet).map((t) => t.color))] };
    });
    const bad = r.liveries.filter((l) => {
      const words = l.text === "SAM LU HAULAGE" ? l.px >= 9 : l.text === "SAM LU" ? l.fullPx < 9 && l.px >= 9 : false;
      const inBox = l.x >= l.box.x - 0.5 && l.x + l.w <= l.box.x + l.box.w + 0.5 && l.y >= l.box.y - 0.5 && l.y + l.h <= l.box.y + l.box.h + 0.5;
      return !words || !inBox || l.mirrored || l.len !== 2.8 || !l.fleet;
    });
    check("road-bird, " + label + ": only the company's black-and-white lorries carry the livery (SAM LU HAULAGE, or SAM LU where the board is too small for the words), readable, inside the box, never mirrored; the coloured lorries are plain",
      r.liveries.length > 0 && bad.length === 0 && r.liveries.length === r.fleet && r.plain > 0 && r.fleetCab.every((c) => c === "#232328") && !r.madeBy,
      bad.length ? bad.slice(0, 3) : { n: r.liveries.length, fleet: r.fleet, plain: r.plain, cab: r.fleetCab, texts: [...new Set(r.liveries.map((l) => l.text + " " + l.px.toFixed(1) + "px"))] });
    check("road-bird, " + label + ": the lorries and cars keep their lengths (their hit boxes), and drawing them changes nothing about them",
      r.same && r.lens.every((s) => s === "truck:2.8" || s === "car:1.5"), { same: r.same, lens: r.lens });
    check("road-bird (livery), " + label + ": no page errors", q.errs.length === 0, q.errs);
    await c.close();
  }

  // ---- a hop's landing puff of dust and a crash's burst of feathers are
  // Visual FX: with it on they show; with it off neither does (the hop and the
  // crash play out the same)
  {
    const parts = async (off) => {
      const c = await lib.newContext(browser);
      const q = await lib.open(c, base, "games/road-bird/", { before: (pg) => pg.addInitScript((off) => { try { localStorage.setItem("reduceMotion:road-bird", off ? "1" : "0"); } catch (e) {} }, off) });
      await q.keyboard.press("Space");
      await q.waitForFunction(() => __game.state === "playing", null, { timeout: 8000 });
      // (the most puffs at once over a few hops and their landings: a tree may stop one)
      await q.evaluate(() => { window.__most = 0; (function f() { window.__most = __game.particles ? Math.max(window.__most, __game.particles.dust) : -1; requestAnimationFrame(f); })(); });
      for (const k of ["ArrowUp", "ArrowLeft", "ArrowRight", "ArrowUp"]) { await q.keyboard.press(k); await q.waitForTimeout(350); }
      const dust = await q.evaluate(() => window.__most);
      await q.evaluate(() => __game.death("runover"));
      const feathers = await q.evaluate(() => __game.particles ? __game.particles.feathers : -1);
      const errs = q.errs; await c.close();
      return { dust, feathers, errs };
    };
    const on = await parts(false), off = await parts(true);
    check("road-bird, Visual FX on: a landing kicks up a puff of dust and a crash throws feathers", on.dust > 0 && on.feathers > 0, on);
    check("road-bird, Visual FX off: no dust when the bird lands and no feathers on a crash", off.dust === 0 && off.feathers === 0, off);
    check("road-bird (dust and feathers): no page errors", on.errs.length === 0 && off.errs.length === 0, [on.errs, off.errs]);
  }

  // ---- the page's sky round the board (#sky: a far bank of clouds, a near
  // one, the sun's glow and its rays): with Visual FX on the clouds drift
  // east, the far bank slower, the glow swells and the rays turn; paused
  // (P) it all holds, and moves again on resume and after Restart from the
  // pause card; FX turned off on the way holds it where it is, and on again
  // it carries on from there. With FX off from the start it is the sky as
  // drawn, lying still.
  {
    const sctx = await lib.newContext(browser);
    const open = (off) => lib.open(sctx, base, "games/road-bird/", { before: (pg) => pg.addInitScript((off) => { try { localStorage.setItem("reduceMotion:road-bird", off ? "1" : "0"); } catch (e) {} }, off) });
    const sky = (q) => q.evaluate(() => [...document.querySelectorAll("#sky i")].map((e) => {
      const t = getComputedStyle(e).transform, m = new DOMMatrix(t === "none" ? undefined : t);
      return { part: e.className, x: +m.m41.toFixed(3), a: +m.a.toFixed(5), b: +m.b.toFixed(5) };
    }));
    const span = async (q, ms) => { const a = await sky(q); await q.waitForTimeout(ms); return { a, b: await sky(q) }; };
    const same = (p, r) => p.x === r.x && p.a === r.a && p.b === r.b;
    const moved = (s) => s.a.length === 4 && s.a.every((p, i) => !same(p, s.b[i]));
    const still = (s) => s.a.length === 4 && s.a.every((p, i) => same(p, s.b[i]));
    const east = (s) => s.b[0].x > s.a[0].x && s.b[1].x - s.a[1].x > s.b[0].x - s.a[0].x;   // (far, near)
    const pauseUp = (q, up) => q.waitForFunction((up) => { const r = document.querySelector(".gs-pause-more"); return !!r && r.hidden === !up; }, up, { timeout: 5000 }).catch(() => {});
    let q = await open(false);
    const menu = await span(q, 700);
    await q.keyboard.press("Enter");
    await q.waitForFunction(() => __game.state === "playing", null, { timeout: 5000 }).catch(() => {});
    await q.keyboard.press("p"); await pauseUp(q, true);
    const paused = await span(q, 700);
    await q.keyboard.press("p"); await pauseUp(q, false);
    const resumed = await span(q, 700);
    await q.keyboard.press("p"); await pauseUp(q, true);
    await q.keyboard.press("r");   // (no question: nothing scored yet)
    await pauseUp(q, false);
    await q.waitForFunction(() => __game.state === "playing", null, { timeout: 5000 }).catch(() => {});
    const restarted = await span(q, 700);
    check("road-bird, Visual FX on: the sky round the board moves (the clouds drift east, the far bank slower; the glow swells; the rays turn), held while paused, moving again on resume and after Restart",
      moved(menu) && east(menu) && still(paused) && moved(resumed) && moved(restarted) && east(restarted), { menu, paused, resumed, restarted });
    await q.evaluate(() => document.querySelector(".rm-toggle").click());
    const turnedOff = await span(q, 700);
    await q.evaluate(() => document.querySelector(".rm-toggle").click());
    const turnedOn = await span(q, 700);
    check("road-bird, Visual FX turned off on the way: the sky holds where it is (no jump back), and on again carries on from there",
      still(turnedOff) && turnedOff.a[1].x > 0 && moved(turnedOn) && turnedOn.a.every((p, i) => Math.abs(p.x - turnedOff.b[i].x) < 3), { turnedOff, turnedOn });
    check("road-bird (sky, FX on): no page errors", q.errs.length === 0, q.errs);
    await q.close();
    q = await open(true);
    const off = await span(q, 700);
    check("road-bird, Visual FX off: the sky is as drawn (clouds, glow and rays all there) and lies still",
      still(off) && off.a.every((p) => p.x === 0 && p.a === 1 && p.b === 0), off);
    check("road-bird (sky, FX off): no page errors", q.errs.length === 0, q.errs);
    await q.close();
    await sctx.close();
  }
  // ---- the traffic's few finishing touches are Visual FX: with it on, every
  // car has the door pillar between its windows and the doors' seam, every
  // lorry its cab door's outline, and the company's own a thin red line over
  // its name; with it off they are the plain blocks (the same shapes,
  // colours and hit boxes)
  {
    const traffic = async (off) => {
      const c = await lib.newContext(browser);
      const q = await lib.open(c, base, "games/road-bird/", { before: async (pg) => {
        await pg.addInitScript((off) => { try { localStorage.setItem("reduceMotion:road-bird", off ? "1" : "0"); } catch (e) {} }, off);
        // (the company's lorries made common, as for the livery above)
        await lib.injectScript(pg, "games/road-bird/game.js", [HOOK, ["const FLEET_CHANCE = 0.18,", "const FLEET_CHANCE = 0.5,"]]);
      } });
      await q.keyboard.press("2"); await q.waitForTimeout(80);
      await q.keyboard.press("Enter");
      await q.waitForFunction(() => { __game.render(); return (__game.cars || []).length > 0 && (__game.trucks || []).some((t) => !t.fleet) && (__game.liveries || []).length > 0; }, null, { timeout: 20000, polling: 200 }).catch(() => {});
      const r = await q.evaluate(() => {
        __game.render();
        const cars = __game.cars || [], trucks = __game.trucks || [], liv = __game.liveries || [];
        return { cars: cars.length, carsFine: cars.filter((x) => x.fine).length, trucks: trucks.length, trucksFine: trucks.filter((x) => x.fine).length,
          liveries: liv.length, stripes: liv.filter((x) => x.pinstripe).length };
      });
      r.errs = q.errs.slice();
      await c.close();
      return r;
    };
    const on = await traffic(false), off = await traffic(true);
    check("road-bird, Visual FX on: every car has its door pillar and seam, every lorry its cab door, and each company lorry a thin red line over its name",
      on.cars > 0 && on.carsFine === on.cars && on.trucks > 0 && on.trucksFine === on.trucks && on.liveries > 0 && on.stripes === on.liveries, on);
    check("road-bird, Visual FX off: the cars and lorries are the plain blocks, with none of those touches (the company's name band still there)",
      off.cars > 0 && off.carsFine === 0 && off.trucks > 0 && off.trucksFine === 0 && off.liveries > 0 && off.stripes === 0, off);
    check("road-bird (traffic touches): no page errors", on.errs.length === 0 && off.errs.length === 0, [on.errs, off.errs]);
  }
};
