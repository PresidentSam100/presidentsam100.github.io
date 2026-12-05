// Departures: a name boards on Enter, never as it's typed (the box shows
// "press Enter" meanwhile, on any answer), and the box keeps its focus for
// the next; while paused (the ⏸ button) the desk is shut, so a name typed
// then doesn't board, during the pause or after it; on resume the box is open
// and focused. \ pauses and resumes from the answer box (a symbol, beside the
// [ and ] of sound and Visual FX: the letters are the box's), and = is Final
// call; neither is typed into the box, and both wear their keycaps.
module.exports = async ({ browser, base, check, lib }) => {
  const ctx = await lib.newContext(browser);
  const p = await lib.open(ctx, base, "games/departures/");
  const card = () => p.evaluate(() => { const g = document.querySelector(".gs-pause:not(.gs-dialog)"); return !!g && !g.hidden; });
  const desk = () => p.evaluate(() => ({ found: Departures.found(), box: document.getElementById("answer").value, focused: document.activeElement === document.getElementById("answer") }));

  await p.evaluate(() => Departures.start("continent", "OC")); await p.waitForTimeout(150);
  await p.click(".gs-pause-btn"); await p.waitForTimeout(80);
  const paused = await card();
  // (its R would press the card's Restart: that asks first, as the board has
  // no pause key, and the next letter keeps the game, still paused)
  await p.keyboard.type("Australia"); await p.waitForTimeout(80);
  const during = await desk(), stillPaused = await card(), noBox = await p.evaluate(() => !document.querySelector(".gs-dialog"));
  await p.click(".gs-pause-btn", { force: true }); await p.waitForTimeout(100);
  const after = await desk();
  await p.keyboard.type("Fiji"); await p.keyboard.press("Enter"); await p.waitForTimeout(80);
  const typed = await desk();
  check("departures: names typed while paused don't board, then or after resuming; the box is focused again",
    paused && stillPaused && noBox && during.found === 0 && during.box === "" && after.found === 0 && after.box === "" && after.focused && !(await card()) && typed.found === 1,
    { paused, stillPaused, noBox, during, after, typed });

  // ---- a name boards on Enter, never as it's typed: an exact name typed key
  // by key stays in the box, nothing boarded, "press Enter" showing (on a
  // wrong answer too, so it gives nothing away); Enter boards it, empties the
  // box and keeps it focused for the next. Niger and Nigeria, Antigua and
  // Antigua and Barbuda: each a name and Enter. On a laptop and a phone
  {
    const { devices } = require("@playwright/test");
    const seen = {};
    for (const [label, opts] of [["laptop", {}], ["phone", devices["Pixel 7"]]]) {
      const c = await lib.newContext(browser, opts);
      const q = await lib.open(c, base, "games/departures/");
      const look = () => q.evaluate(() => ({ found: Departures.found(), box: document.getElementById("answer").value, hint: !document.getElementById("hint").hidden, focused: document.activeElement === document.getElementById("answer") }));
      await q.evaluate(() => { Departures.setTarget("countries"); Departures.start("world"); }); await q.waitForTimeout(150);
      await q.focus("#answer");
      const r = seen[label] = { steps: [] };
      for (const name of ["France", "Niger", "Nigeria", "Antigua", "Antigua and Barbuda", "Zzyzx"]) {
        await q.keyboard.type(name, { delay: 10 }); await q.waitForTimeout(60);
        const typed = await look();
        await q.keyboard.press("Enter"); await q.waitForTimeout(60);
        r.steps.push({ name, typed, sent: await look() });
      }
      await q.close(); await c.close();
    }
    const asked = (r) => r.steps.every((s, k) => s.typed.box === s.name && s.typed.hint && s.typed.found === [0, 1, 2, 3, 4, 4][k]);
    const sent = (r) => r.steps.every((s, k) => s.sent.found === [1, 2, 3, 4, 4, 4][k] && s.sent.focused && (s.name === "Zzyzx" || (s.sent.box === "" && !s.sent.hint)));
    check("departures: a name boards on Enter, never as it's typed: typed in full it stays in the box, nothing boarded, \"press Enter\" showing (on a wrong one too); Enter boards it (Niger and Nigeria, Antigua then Antigua and Barbuda, already departed), the box empty and still focused; on a laptop and a phone",
      ["laptop", "phone"].every((k) => asked(seen[k]) && sent(seen[k])), seen);
  }

  // ---- \ pauses from the answer box, and again resumes; = is Final call
  await p.evaluate(() => Departures.start("continent", "OC")); await p.waitForTimeout(150);
  await p.focus("#answer");
  await p.keyboard.type("Fi"); await p.keyboard.press("\\"); await p.waitForTimeout(100);
  const slash = { card: await card(), box: await p.evaluate(() => document.getElementById("answer").value) };
  await p.keyboard.press("\\"); await p.waitForTimeout(100);
  const back = { card: await card(), ...(await desk()) };
  await p.keyboard.type("ji"); await p.keyboard.press("Enter"); await p.waitForTimeout(80);
  const boarded = await desk();
  const caps = await p.evaluate(() => ({
    pause: (document.querySelector(".gs-pause-btn").getAttribute("aria-label") || "") + " | " + (document.querySelector(".gs-pause-btn").innerHTML.match(/<kbd[^>]*>([^<]*)<\/kbd>/) || [])[1],
    final: (document.querySelector("#giveup kbd") || {}).textContent || null
  }));
  await p.keyboard.press("="); await p.waitForTimeout(150);
  const called = await p.evaluate(() => ({ state: Departures.state(), box: document.getElementById("answer").value }));
  check("departures: \\ in the answer box pauses (and isn't typed); \\ again resumes, the box focused, the name typed on boarding",
    slash.card && slash.box === "Fi" && !back.card && back.focused && boarded.found === 1, { slash, back, boarded });
  check("departures: = is Final call, ending the run (and isn't typed); the ⏸ button and Final call wear \\ and =",
    called.state === "over" && !called.box.includes("=") && /\(\\\)/.test(caps.pause) && caps.final === "=", { called, caps });
  check("departures: no page errors", p.errs.length === 0, p.errs);

  // A run's time is when its last name boarded: the save made then stands,
  // however the run ends (Final call, or waiting out the bell), and a tie on
  // names goes to the faster last departure. (Oceania: a 1:30 clock. The
  // same page, fresh runs: one page load fewer on a busy machine.)
  {
    const q = p;
    const best = () => q.evaluate(() => JSON.parse(localStorage.getItem("departures_best") || "{}").OC || null);
    const stats = () => q.evaluate(() => document.getElementById("over-stats").textContent);
    // boarded 10 s in, Final call 50 s later
    await q.evaluate(() => { localStorage.removeItem("departures_best"); Departures.start("continent", "OC"); Departures.setTime(80); Departures.enter("Australia"); Departures.setTime(30); Departures.giveUp(); });
    const call = { best: await best(), stats: await stats() };
    // boarded 10 s in, then the bell
    await q.evaluate(() => { localStorage.removeItem("departures_best"); Departures.start("continent", "OC"); Departures.setTime(80); Departures.enter("Australia"); Departures.setTime(0.1); });
    await q.waitForFunction(() => Departures.state() === "over", null, { timeout: 3000 });
    const bell = await best();
    check("departures: a run's time is when its last name boarded, whether it ends on Final call or the bell",
      !!call.best && call.best.n === 1 && call.best.t === 10000 && /0:10/.test(call.stats) && !!bell && bell.n === 1 && bell.t === 10000, { call, bell });

    // the same one name against a 0:20 record, boarded at 0:15
    await q.evaluate(() => { localStorage.setItem("departures_best", '{"OC":{"n":1,"t":20000}}'); Departures.start("continent", "OC"); Departures.setTime(75); Departures.enter("Australia"); Departures.setTime(10); Departures.giveUp(); });
    const faster = { best: await best(), stats: await stats() };
    check("departures: a tie on names goes to the faster last departure", faster.best.n === 1 && faster.best.t === 15000 && /new record/.test(faster.stats), faster);

    // a slower tie leaves the record be; nor does the end overwrite a better
    // time saved meanwhile (another tab)
    await q.evaluate(() => { localStorage.setItem("departures_best", '{"OC":{"n":1,"t":5000}}'); Departures.start("continent", "OC"); Departures.setTime(75); Departures.enter("Australia"); Departures.setTime(10); Departures.giveUp(); });
    const slower = await best();
    await q.evaluate(() => { localStorage.removeItem("departures_best"); Departures.start("continent", "OC"); Departures.setTime(80); Departures.enter("Australia");
      localStorage.setItem("departures_best", '{"OC":{"n":1,"t":5000}}'); Departures.setTime(30); Departures.giveUp(); });
    const kept = await best();
    check("departures: the end of a run never makes a saved best's time worse", slower.t === 5000 && kept.t === 5000, { slower, kept });
    check("departures timing: no page errors", q.errs.length === 0, q.errs);
    await q.close();
  }
  await ctx.close();

  // the menu's and end card's key shortcuts (1, 2, N, C, Enter) need a
  // keyboard: they show on a desktop and hide on a touch-only device. (Enter
  // in the typing hints stays: a phone's on-screen keyboard has it.)
  const { devices } = require("@playwright/test");
  for (const [label, opts] of [["desktop", {}], ["phone", devices["Pixel 7"]]]) {
    const c = await lib.newContext(browser, opts);
    const q = await lib.open(c, base, "games/departures/");
    const seen = (sel) => q.evaluate((s) => [...document.querySelectorAll(s)].map((k) => k.getClientRects().length > 0), sel);
    const menu = await seen("#pick-mode kbd, #pick-target kbd, #play kbd"), how = await seen("#menu .how kbd");
    await q.evaluate(() => { Departures.start("continent", "OC"); Departures.giveUp(); }); await q.waitForTimeout(100);
    const again = await seen("#again kbd");
    const want = label === "desktop";
    check("departures " + label + ": the menu and end-card key shortcuts " + (want ? "show" : "hide") + "; the typing hint's Enter stays",
      menu.length === 5 && menu.every((v) => v === want) && again.length === 1 && again[0] === want && how.every(Boolean), { menu, again, how });
    await q.close();
    await c.close();
  }

  // ---- the airport's name over its board: SAM LU INTERNATIONAL, a smaller
  // line over the board's own DEPARTURES, inside the screen and clear of the
  // clock, the count, the corner buttons and the board under it; the hall
  // still fits the screen (nothing scrolls), and the page carries no "made
  // by" line. With Visual FX on the name flaps into place once; off, it is
  // simply there
  const mob = (w, h) => ({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
  for (const [label, opts] of [["1280x900", {}], ["1366x657", { viewport: { width: 1366, height: 657 } }], ["1280x600", { viewport: { width: 1280, height: 600 } }],
    ["Pixel 7", devices["Pixel 7"]], ["phone 320x568", mob(320, 568)], ["phone 375x553", mob(375, 553)], ["phone 360x560", mob(360, 560)], ["Pixel 7 sideways", devices["Pixel 7 landscape"]]]) {
    const c = await lib.newContext(browser, opts);
    const q = await lib.open(c, base, "games/departures/");
    await q.evaluate(() => Departures.start("world")); await q.waitForTimeout(150);
    const r = await q.evaluate(() => {
      const a = document.querySelector("#board-top .sign .airport"), n = document.querySelector("#board-top .sign .board-name");
      if (!a || !n) return null;
      const b = a.getBoundingClientRect(), box = (e) => e.getBoundingClientRect();
      const meets = (e) => { const s = box(e); return s.width > 0 && s.left < b.right && s.right > b.left && s.top < b.bottom && s.bottom > b.top; };
      // (the corner buttons: the fixed ones, and those in the shared corner row)
      const corner = [...new Set([...document.querySelectorAll("a, button")].filter((e) => getComputedStyle(e).position === "fixed").concat([...document.querySelectorAll(".gs-corner > *")]))]
        .filter((e) => e.getClientRects().length);
      const hits = [document.getElementById("clock"), document.getElementById("total"), document.getElementById("regions"), document.getElementById("log"), ...corner]
        .filter(meets).map((e) => e.id || e.className);
      return { text: a.textContent.replace(/ /g, " "), board: n.textContent, size: parseFloat(getComputedStyle(a).fontSize), above: b.bottom <= box(n).top + 1,
        inside: b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight, shown: b.width > 0 && getComputedStyle(a).visibility !== "hidden", hits,
        scroll: document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight, madeBy: /made by/i.test(document.body.innerText) };
    });
    check("departures, " + label + ": SAM LU INTERNATIONAL heads the board over DEPARTURES, inside the screen and clear of the clock, the count, the corner buttons and the board",
      !!r && r.text === "SAM LU INTERNATIONAL" && r.board === "DEPARTURES" && r.shown && r.above && r.inside && r.size >= 10 && r.hits.length === 0 && !r.scroll && !r.madeBy, r);
    check("departures (airport name), " + label + ": no page errors", q.errs.length === 0, q.errs);
    await c.close();
  }
  {
    const flap = {};
    for (const off of [false, true]) {
      const c = await lib.newContext(browser);
      const q = await lib.open(c, base, "games/departures/", { before: (pg) => pg.addInitScript((off) => { try { localStorage.setItem("reduceMotion:departures", off ? "1" : "0"); } catch (e) {} }, off) });
      flap[off ? "off" : "on"] = await q.evaluate(() => { const a = document.querySelector("#board-top .sign .airport"); return a ? getComputedStyle(a).animationName : null; });
      await c.close();
    }
    check("departures: with Visual FX on the airport's name flaps into place once; off, it holds still", flap.on === "flapin" && flap.off === "none", flap);
  }

  // ---- the window behind the board: night glass across the hall, a far row
  // of taxiway lights, and a plane climbing away across it, only its
  // navigation lights showing. A layer of its own under everything, taking
  // no clicks, adding no scroll; on a laptop the plane shows from the first
  // moment, beside the board. With Visual FX on it flies, on the menu and in
  // a run; a paused run holds it where it is, and it flies again on resume
  // (and after the pause card's Menu); turned off on the way it stops where
  // it is (its own clock kept, never sent back); with FX off from the start
  // it hangs still, just in from the right.
  {
    const { devices } = require("@playwright/test");
    const touch = (w, h) => ({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
    const fxAt = (off) => ({ before: (pg) => pg.addInitScript((off) => { try { localStorage.setItem("reduceMotion:departures", off ? "1" : "0"); } catch (e) {} }, off) });
    // the layer's look, and the plane's flight: its own clock and where it is
    const look = (q) => q.evaluate(() => {
      const s = document.querySelector(".night"), pl = s && s.querySelector(".plane");
      if (!pl) return { missing: true };
      const cs = getComputedStyle(s), a = pl.getAnimations().find((x) => x.animationName === "dp-climb"), r = pl.getBoundingClientRect();
      const all = s.getAnimations({ subtree: true });
      return { fixed: cs.position, z: cs.zIndex, events: cs.pointerEvents, iso: getComputedStyle(document.body).isolation,
        panes: getComputedStyle(s.querySelector(".panes")).backgroundImage.includes("repeating-linear-gradient"), lights: pl.querySelectorAll("i").length,
        t: a ? a.currentTime : null, x: +r.left.toFixed(1), y: +r.top.toFixed(1), anims: all.length, playing: all.filter((x) => x.playState === "running").length };
    });
    const after = (q, t) => q.waitForFunction((t) => { const p = document.querySelector(".night .plane"), x = p && p.getAnimations()[0]; return !!x && x.currentTime > t + 400; }, t || 0, { timeout: 6000, polling: 100 }).catch(() => {});
    const moves = async (q) => {
      const a = await look(q); await after(q, a.t); const b = await look(q);
      return { a: { t: a.t, x: a.x, y: a.y }, b: { t: b.t, x: b.x, y: b.y }, playing: b.playing, moved: !a.missing && b.t > a.t + 400 && b.x < a.x && b.y < a.y && b.playing === 2 };
    };
    const still = async (q) => {
      await q.waitForFunction(() => { const s = document.querySelector(".night"); return !!s && s.getAnimations({ subtree: true }).every((x) => x.playState !== "running" && !x.pending); }, null, { timeout: 5000 }).catch(() => {});
      const a = await look(q); await q.waitForTimeout(700); const b = await look(q);
      return { a: { t: a.t, x: a.x, y: a.y }, b: { t: b.t, x: b.x, y: b.y }, still: !a.missing && a.t === b.t && a.x === b.x && a.y === b.y && b.playing === 0 && b.anims === 2 };
    };
    for (const [label, opts, laptop] of [["1280x900", {}, true], ["1366x657", { viewport: { width: 1366, height: 657 } }, true], ["1280x600", { viewport: { width: 1280, height: 600 } }, true],
      ["1707x890", { viewport: { width: 1707, height: 890 }, deviceScaleFactor: 1.5 }, true], ["Pixel 7", devices["Pixel 7"]], ["phone 320x568", touch(320, 568)], ["sideways 844x390", touch(844, 390)]]) {
      const c = await lib.newContext(browser, opts);
      const seen = {};
      for (const off of [false, true]) {
        const q = await lib.open(c, base, "games/departures/", fxAt(off));
        await q.evaluate(() => Departures.start("world")); await q.waitForTimeout(200);
        const r = await look(q);
        // (nothing to scroll that wasn't there without it; a press lands on the hall, never the window;
        // on a laptop the plane's lights show, on the screen and clear of the board and the corner buttons)
        const m = await q.evaluate(() => {
          const s = document.querySelector(".night"); if (!s) return null;
          const a = document.documentElement.scrollHeight, w = document.documentElement.scrollWidth; s.style.display = "none"; const b = document.documentElement.scrollHeight, v = document.documentElement.scrollWidth; s.style.display = "";
          const covers = ["#board-top .sign", "#board-top .clockwrap", "#regions", "#log", "#desk", ".nav-back-games", ".gs-corner"].flatMap((k) => [...document.querySelectorAll(k)]).filter((e) => e.offsetWidth).map((e) => e.getBoundingClientRect());
          const lit = [...s.querySelectorAll(".plane i")].filter((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && !covers.some((o) => r.left < o.right && o.left < r.right && r.top < o.bottom && o.top < r.bottom); }).length;
          const through = [[0.5, 0.5], [0.95, 0.4], [0.05, 0.3]].every(([x, y]) => { const e = document.elementFromPoint(innerWidth * x, innerHeight * y); return !e || !s.contains(e); });
          return { noScroll: a === b && w === v, lit, through };
        });
        seen[off ? "off" : "on"] = Object.assign(r, m, { errs: q.errs.length });
        await q.close();
      }
      const ok = (r) => !r.missing && r.fixed === "fixed" && r.z === "-1" && r.events === "none" && r.iso === "isolate" && r.panes && r.lights === 4 && r.noScroll === true && r.through && r.errs === 0;
      check("departures, " + label + ": a night window lies behind the board, under everything, taking no clicks, adding no scroll" + (laptop ? ", a plane's lights showing beside the board from the first moment" : "") + ", with Visual FX on and off",
        ok(seen.on) && ok(seen.off) && (!laptop || seen.off.lit === 4), seen);
      await c.close();
    }
    const sc = await lib.newContext(browser);
    let q = await lib.open(sc, base, "games/departures/", fxAt(false));
    const onMenu = await moves(q);
    await q.evaluate(() => Departures.start("world")); await q.waitForTimeout(150);
    const inRun = await moves(q);
    await q.click(".gs-pause-btn");
    await q.waitForFunction(() => document.body.classList.contains("dp-held"), null, { timeout: 5000 }).catch(() => {});
    const held = await still(q);
    const pausedNow = await q.evaluate(() => { const g = document.querySelector(".gs-pause:not(.gs-dialog)"); return !!g && !g.hidden; });
    await q.click(".gs-pause-btn", { force: true });
    await q.waitForFunction(() => !document.body.classList.contains("dp-held"), null, { timeout: 5000 }).catch(() => {});
    const again = await moves(q);
    // (and leaving a paused run by the card's Menu lets it fly on the menu)
    await q.click(".gs-pause-btn");
    await q.waitForFunction(() => document.body.classList.contains("dp-held"), null, { timeout: 5000 }).catch(() => {});
    await q.evaluate(() => { const b = [...document.querySelectorAll(".gs-pause button")].find((x) => /menu/i.test(x.textContent)); if (b) b.click(); });
    await q.waitForTimeout(200);
    await q.evaluate(() => { const b = [...document.querySelectorAll(".gs-dialog button")].find((x) => /^\s*Quit/.test(x.textContent)); if (b) b.click(); });
    await q.waitForFunction(() => !document.getElementById("menu").hidden && !document.body.classList.contains("dp-held"), null, { timeout: 5000 }).catch(() => {});
    const menuAfter = await moves(q);
    check("departures, Visual FX on: the plane climbs across the window, on the menu and in a run; a paused run holds it where it is, and it flies again on resume and after the pause card's Menu",
      onMenu.moved && inRun.moved && pausedNow && held.still && again.moved && menuAfter.moved, { onMenu, inRun, pausedNow, held, again, menuAfter });
    // FX turned off on the way: judged by the plane's own clock, read in the
    // same moment the switch is pressed (a busy machine may let it fly on a
    // little before the pause lands, but never back)
    const before = await q.evaluate(() => { const a = document.querySelector(".night .plane").getAnimations()[0]; const t = a ? a.currentTime : null; document.querySelector(".rm-toggle").click(); return t; });
    const stopped = await still(q);
    await q.evaluate(() => document.querySelector(".rm-toggle").click());
    const on = await moves(q);
    check("departures, Visual FX turned off on the way: the plane stops where it is, no jump; on again it flies on",
      before > 300 && stopped.b.t >= before && stopped.b.t < before + 3000 && stopped.still && on.moved, { before, stopped, on });
    check("departures (window): no page errors", q.errs.length === 0, q.errs);
    await q.close();
    q = await lib.open(sc, base, "games/departures/", fxAt(true));
    const off = await still(q);
    const vw = await q.evaluate(() => innerWidth);
    check("departures, Visual FX off: the plane hangs still where it starts, just in from the right", off.still && off.b.t === 0 && off.b.x > vw * 0.75 && off.b.x < vw * 0.95, { off, vw });
    await q.close();
    await sc.close();
  }
};
