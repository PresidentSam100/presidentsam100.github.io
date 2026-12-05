// Ping: the ball covers the same ground per second on a 144 Hz screen as on a
// 60 Hz one; a key held when the window loses focus isn't stuck down after.
// Frames are driven by the test (a stand-in requestAnimationFrame), so any
// refresh rate can be played back exactly.
const FRAMES = (pg) => pg.addInitScript(() => {
  let queue = [], t = 0;
  window.requestAnimationFrame = (cb) => { queue.push(cb); return queue.length; };
  window.cancelAnimationFrame = () => {};
  window.__frames = (n, ms) => { for (let i = 0; i < n; i++) { t += ms; const run = queue; queue = []; run.forEach((cb) => cb(t)); } };
});

module.exports = async ({ browser, base, check, lib }) => {
  const ctx = await lib.newContext(browser);
  const p = await lib.open(ctx, base, "games/ping/", { before: FRAMES });
  await p.click('#menu .btn[data-mode="1"]');
  // skip the 3-second countdown straight to a rally
  await p.evaluate(() => { clearInterval(countdownTimer); countdownEl.classList.add("hidden"); state = "playing"; __frames(2, 1000 / 60); });

  // a quarter of a second, the ball flying flat at 6 px a 60 Hz step: 90 px
  const run = (hz) => p.evaluate((hz) => {
    ball.x = 394; ball.y = 244; ball.vx = 6; ball.vy = 0;
    __frames(1, 1000 / hz);
    const x0 = ball.x;
    __frames(Math.round(hz / 4), 1000 / hz);
    return Math.round(ball.x - x0);
  }, hz);
  const d60 = await run(60), d144 = await run(144);
  check("ping: the ball moves as far per second at 144 Hz as at 60 Hz", Math.abs(d60 - 90) <= 8 && Math.abs(d144 - 90) <= 8, { d60, d144 });

  // hold S, lose focus (the game pauses itself), come back and resume
  const held = await p.evaluate(() => {
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "s", bubbles: true }));
    window.dispatchEvent(new Event("blur"));
    const paused = PAUSE.isPaused();
    PAUSE.resume();
    const y0 = left.y;
    __frames(20, 1000 / 60);
    return { paused, moved: left.y - y0 };
  });
  check("ping: a key held as the window lost focus doesn't keep the paddle moving after resuming", held.paused && held.moved === 0, held);
  check("ping: no page errors", p.errs.length === 0, p.errs);
  await p.close();

  // a 2× screen: the tube has twice the pixels, drawn to its far edge; a click on the menu still starts a game
  const retina = await lib.newContext(browser, { deviceScaleFactor: 2 });
  const r = await lib.open(retina, base, "games/ping/");
  const size = await r.evaluate(() => ({ w: canvas.width, h: canvas.height }));
  await r.click('#menu .btn[data-mode="1"]'); await r.waitForTimeout(500);
  const shown = await r.evaluate(() => {
    const d = ctx.getImageData(0, 0, canvas.width, canvas.height).data, wd = canvas.width;
    let lit = 0;   // the right paddle, 768-780 px across in the tube's own 800 × 500
    for (let y = Math.round(canvas.height * 0.4); y < canvas.height * 0.6; y++) for (let x = Math.round(wd * 0.962); x < wd * 0.972; x++) if (d[(y * wd + x) * 4] > 150) lit++;
    return { state: state, lit: lit };
  });
  check("ping, 2× screen: the tube has twice the pixels and is drawn to its far edge; the menu click starts a game",
    size.w === 1600 && size.h === 1000 && shown.state !== "menu" && shown.lit > 0, { size, shown });
  check("ping, 2× screen: frames draw with no page errors", r.errs.length === 0, r.errs);
  await r.close();
  await retina.close();

  await ctx.close();

  // ---- a lava lamp in the room: drawn (base, glass, cap, the pool of wax and
  // three blobs), beside the set with its foot level with the set's (on top of
  // the set on a phone held upright), in the window, never over the screen or
  // the corner buttons (nor, on a touch screen, the paddle buttons, both pairs
  // shown in a two-player rally), taking no clicks, adding no scroll, with Visual FX on and off. With
  // FX on its wax rises and falls; a paused rally holds it where it is, and it
  // moves on after; turned off on the way it stops where it is (its own clock
  // kept, never sent back); with FX off from the start it hangs still.
  {
    const { devices } = require("@playwright/test");
    const fxAt = (off) => ({ before: (pg) => pg.addInitScript((off) => { try { localStorage.setItem("reduceMotion:ping", off ? "1" : "0"); } catch (e) {} }, off) });
    const look = (q) => q.evaluate(() => {
      const lamp = document.querySelector(".lava");
      if (!lamp) return { missing: true };
      const cs = getComputedStyle(lamp), box = (e) => e.getBoundingClientRect();
      const r = box(lamp), cab = box(document.querySelector(".cabinet")), tv = box(document.querySelector(".tv")), scr = box(document.getElementById("screen"));
      const meet = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
      const parts = [".base", ".cap", ".globe"].filter((s) => getComputedStyle(lamp.querySelector(s)).backgroundImage.includes("gradient")).length;
      const wax = [...lamp.querySelectorAll(".globe i")].filter((i) => getComputedStyle(i).backgroundImage.includes("gradient")).length;
      const corner = [...document.querySelectorAll(".nav-back-games, .gs-corner > *")].filter((e) => e.getClientRects().length && meet(r, box(e))).length;
      const shownPads = [...document.querySelectorAll(".pong-ctrl")].filter((e) => getComputedStyle(e).display !== "none"), pads = shownPads.filter((e) => meet(r, box(e))).length;
      const beside = r.left >= cab.right - 12 && Math.abs(r.bottom - tv.bottom) <= 1;
      const onTop = Math.abs(r.bottom - cab.top) <= 1 && r.left >= cab.left && r.right <= cab.right;
      const i = lamp.querySelector(".globe i:nth-child(2)"), a = i && i.getAnimations().find((x) => /rise/.test(x.animationName));
      return { parts, wax, padsShown: shownPads.length, fixed: cs.position, z: cs.zIndex, events: cs.pointerEvents, h: Math.round(r.height),
        inWindow: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, onScreen: meet(r, scr), corner, pads, beside, onTop,
        t: a ? a.currentTime : null, y: i ? +new DOMMatrix(getComputedStyle(i).transform).m42.toFixed(2) : null,
        playing: [...lamp.querySelectorAll(".globe i")].flatMap((x) => x.getAnimations()).filter((x) => x.playState === "running").length };
    });
    const moves = async (q) => {
      const a = await look(q);
      await q.waitForFunction((t) => { const i = document.querySelector(".lava .globe i:nth-child(2)"), x = i && i.getAnimations().find((y) => /rise/.test(y.animationName)); return !!x && x.currentTime > t + 400; }, a.t || 0, { timeout: 6000, polling: 100 }).catch(() => {});
      const b = await look(q);
      return { a: { t: a.t, y: a.y }, b: { t: b.t, y: b.y }, playing: b.playing, moved: !a.missing && b.t > a.t + 400 && b.y !== a.y && b.playing === 4 };
    };
    const still = async (q) => {
      await q.waitForFunction(() => { const l = document.querySelector(".lava"); return !!l && [...l.querySelectorAll(".globe i")].every((i) => i.getAnimations().every((x) => x.playState !== "running" && !x.pending)); }, null, { timeout: 5000 }).catch(() => {});
      const a = await look(q); await q.waitForTimeout(700); const b = await look(q);
      return { a: { t: a.t, y: a.y }, b: { t: b.t, y: b.y }, still: !a.missing && a.t === b.t && a.y === b.y && b.playing === 0 };
    };
    // the rally under way at once (the countdown is skipped)
    const rally = (q, mode) => q.evaluate((mode) => { document.querySelector('#menu .btn[data-mode="' + mode + '"]').click(); clearInterval(countdownTimer); countdownEl.classList.add("hidden"); state = "playing"; }, mode);
    for (const [label, opts, upright] of [["1280x900", {}], ["1366x657", { viewport: { width: 1366, height: 657 } }], ["1280x600", { viewport: { width: 1280, height: 600 } }],
      ["1707x890 at 1.5", { viewport: { width: 1707, height: 890 }, deviceScaleFactor: 1.5 }],
      ["Pixel 7", devices["Pixel 7"], true], ["phone 320x568", { viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true }, true], ["sideways 844x390", { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true }]]) {
      const c = await lib.newContext(browser, opts);
      const seen = {};
      for (const off of [false, true]) {
        const q = await lib.open(c, base, "games/ping/", fxAt(off));
        const r = await look(q);
        const sh = await q.evaluate(() => { const s = document.querySelector(".lava"); if (!s) return null; const a = document.documentElement.scrollHeight, w = document.documentElement.scrollWidth; s.style.display = "none"; const b = document.documentElement.scrollHeight, v = document.documentElement.scrollWidth; s.style.display = ""; return a === b && w === v; });
        // and in a two-player rally, where a touch screen shows both pairs of paddle buttons
        await rally(q, 2);
        await q.waitForTimeout(200);
        const inPlay = await look(q);
        seen[off ? "off" : "on"] = Object.assign(r, { noScroll: sh, padsInPlay: inPlay.pads, padsShownInPlay: inPlay.padsShown, placeInPlay: upright ? inPlay.onTop : inPlay.beside, errs: q.errs.length });
        await q.close();
      }
      const ok = (r) => !r.missing && r.parts === 3 && r.wax === 4 && r.fixed === "fixed" && r.z === "-1" && r.events === "none" && r.h >= 50 &&
        r.inWindow && !r.onScreen && r.corner === 0 && r.pads === 0 && r.padsInPlay === 0 && (!opts.isMobile || r.padsShownInPlay === 2) && (upright ? r.onTop : r.beside) && r.placeInPlay && r.noScroll === true && r.errs === 0;
      check("ping, " + label + ": a lava lamp (base, glass, cap and its wax) stands " + (upright ? "on top of the set" : "beside the set, its foot level with the set's") + ", in the window, clear of the screen, the corner buttons and the paddle buttons (on a touch screen both pairs shown, in a two-player rally), taking no clicks, adding no scroll, with Visual FX on and off",
        ok(seen.on) && ok(seen.off), seen);
      await c.close();
    }
    const sc = await lib.newContext(browser);
    let q = await lib.open(sc, base, "games/ping/", fxAt(false));
    const onMenu = await moves(q);
    await rally(q, 1);
    const inRally = await moves(q);
    await q.keyboard.press("p");
    await q.waitForFunction(() => document.body.classList.contains("lamp-held"), null, { timeout: 5000 }).catch(() => {});
    const pausedNow = await q.evaluate(() => PAUSE.isPaused());
    const held = await still(q);
    await q.keyboard.press("p");
    await q.waitForFunction(() => !document.body.classList.contains("lamp-held"), null, { timeout: 5000 }).catch(() => {});
    const again = await moves(q);
    check("ping, Visual FX on: the lava lamp's wax rises and falls on the menu and in a rally; a pause holds it where it is, and it moves on after",
      onMenu.moved && inRally.moved && pausedNow && held.still && again.moved, { onMenu, inRally, pausedNow, held, again });
    // FX turned off on the way: judged by the wax's own clock, read in the
    // same moment the switch is pressed (a busy machine may let it move on a
    // little before the pause lands, but never back)
    const before = await q.evaluate(() => { const i = document.querySelector(".lava .globe i:nth-child(2)"), a = i && i.getAnimations().find((x) => /rise/.test(x.animationName)); const t = a ? a.currentTime : null; document.querySelector(".rm-toggle").click(); return t; });
    const stopped = await still(q);
    await q.evaluate(() => document.querySelector(".rm-toggle").click());
    const on = await moves(q);
    check("ping, Visual FX turned off on the way: the lava lamp's wax stops where it is, no jump; on again it moves on",
      before > 300 && stopped.b.t >= before && stopped.b.t < before + 3000 && stopped.still && on.moved, { before, stopped, on });
    check("ping (lava lamp): no page errors", q.errs.length === 0, q.errs);
    await q.close();
    q = await lib.open(sc, base, "games/ping/", fxAt(true));
    const off = await still(q);
    check("ping, Visual FX off: the lava lamp's wax hangs still where it starts", off.still && off.b.t === 0, off);
    // and it is drawn in the room: the middle of its glass changes with the lamp hidden
    const g = await q.evaluate(() => { const r = document.querySelector(".lava .globe"); if (!r) return null; const b = r.getBoundingClientRect(); return [Math.round(b.left + b.width / 2), Math.round(b.top + b.height / 2)]; });
    const clip = g && { x: g[0] - 4, y: g[1] - 4, width: 8, height: 8 };
    const lit = clip && (await q.screenshot({ clip })).toString("base64");
    await q.evaluate(() => { const s = document.querySelector(".lava"); if (s) s.style.display = "none"; });
    const bare = clip && (await q.screenshot({ clip })).toString("base64");
    check("ping, 1280x900: the lava lamp is drawn in the room (its glass is there to see)", !!clip && lit !== bare, { g });
    await q.close();
    await sc.close();
  }
};
