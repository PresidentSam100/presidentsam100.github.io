// 24: the keyboard legend under the phone shows with a keyboard and hides on
// a touch-only phone, where the phone's own labelled keys are the controls.
// On the Paused screen (P), C (Backspace, or the phone's C key) asks before
// it quits a run in progress, with the run still paused and its cards hidden.
module.exports = async ({ browser, base, check, lib }) => {
  const { devices } = require("@playwright/test");
  for (const [label, opts] of [["desktop", {}], ["phone", devices["Pixel 7"]]]) {
    const ctx = await lib.newContext(browser, opts);
    const p = await lib.open(ctx, base, "games/24/");
    const shown = await p.evaluate(() => document.querySelector(".keys-help").getClientRects().length > 0);
    check("24: the keyboard legend " + (label === "phone" ? "is hidden on a touch-only phone" : "shows with a keyboard"), shown === (label !== "phone"), shown);
    check("24 (" + label + "): no page errors", p.errs.length === 0, p.errs);
    await ctx.close();
  }

  const ctx = await lib.newContext(browser);
  const p = await lib.open(ctx, base, "games/24/");
  const now = () => p.evaluate(() => {
    const d = document.querySelector(".gs-dialog");
    return { screen: TwentyFour.state().screen, dlg: d && { title: d.querySelector("h2").textContent, ok: [...d.querySelectorAll("button")].pop().textContent } };
  });
  // a Time attack run with a step made (something to lose), paused with P
  const pausedRun = async (menuKey, work) => {
    await p.evaluate((k) => { if (TwentyFour.state().screen !== "menu") { TwentyFour.press("C"); } TwentyFour.press(k); TwentyFour.press("navi"); }, menuKey);
    await p.waitForTimeout(150);
    if (work) await p.evaluate(() => { TwentyFour.press("1"); TwentyFour.press("5"); TwentyFour.press("2"); });
    await p.keyboard.press("p"); await p.waitForTimeout(100);
  };
  await pausedRun("2", true);
  const before = await now();
  await p.keyboard.press("Backspace"); await p.waitForTimeout(150);
  const asked = await now();
  check("24: on the Paused screen, Backspace asks \"Quit this game?\" first, the cards staying hidden underneath",
    before.screen === "paused" && !!asked.dlg && asked.dlg.title === "Quit this game?" && /^Quit/.test(asked.dlg.ok) && asked.screen === "paused", { before, asked });
  await p.keyboard.press("Escape"); await p.waitForTimeout(150);
  const kept = await now();
  check("24: Esc on that box keeps the run paused (it doesn't resume it)", !kept.dlg && kept.screen === "paused" && p.leaves === 0, { kept, leaves: p.leaves });
  await p.click('[data-key="C"]'); await p.waitForTimeout(150);
  const asked2 = await now();
  await p.keyboard.press("Enter"); await p.waitForTimeout(150);
  const quit = await now();
  check("24: the phone's C key on the Paused screen asks the same, and Enter quits to the menu",
    !!asked2.dlg && asked2.dlg.title === "Quit this game?" && asked2.screen === "paused" && !quit.dlg && quit.screen === "menu", { asked2, quit });

  // (guards: nothing asked before either) nothing to lose quits at once: a
  // Time attack run with nothing done, and a Daily (it saves its clock)
  await pausedRun("2", false);
  await p.keyboard.press("Backspace"); await p.waitForTimeout(150);
  const fresh = await now();
  check("24: (guard) C on the Paused screen of an untouched Time attack run quits at once", fresh.screen === "menu" && !fresh.dlg, fresh);
  await pausedRun("3", true);
  const dPaused = await now();
  await p.keyboard.press("Backspace"); await p.waitForTimeout(150);
  const daily = await now();
  check("24: (guard) C on a paused Daily quits at once (the Daily resumes where it was left)", dPaused.screen === "paused" && daily.screen === "menu" && !daily.dlg, { dPaused, daily });

  // Options' "Main menu" asks the same; Esc returns to Options with the run
  // still there (the run waits paused, cards hidden, under the box: Classic
  // pauses too)
  const mainMenuItem = async (menuKey, work) => {
    await p.evaluate((k) => { TwentyFour.press(k); TwentyFour.press("navi"); }, menuKey); await p.waitForTimeout(150);
    await p.evaluate((work) => {
      if (work) { TwentyFour.press("1"); TwentyFour.press("5"); TwentyFour.press("2"); }
      TwentyFour.press("navi"); TwentyFour.press("up");   // Options, and up from the top: round to the last, "Main menu"
    }, work);
    await p.keyboard.press("Enter"); await p.waitForTimeout(150);
  };
  for (const [name, key, under] of [["Classic", "1", "paused"], ["Time attack", "2", "paused"]]) {
    await mainMenuItem(key, true);
    const ask = await now();
    await p.keyboard.press("Escape"); await p.waitForTimeout(150);
    const back = await p.evaluate(() => { const s = TwentyFour.state(); return { screen: s.screen, run: !!s.G && s.G.hist.length === 1, dlg: !!document.querySelector(".gs-dialog") }; });
    await p.keyboard.press("Enter"); await p.waitForTimeout(150);   // "Main menu" again
    await p.keyboard.press("Enter"); await p.waitForTimeout(150);   // Quit
    const out = await now();
    check("24: " + name + ", Options' Main menu asks \"Quit this game?\" first; Esc returns to Options with the run there, Enter quits",
      !!ask.dlg && ask.dlg.title === "Quit this game?" && /^Quit/.test(ask.dlg.ok) && ask.screen === under && !back.dlg && back.screen === "options" && back.run && !out.dlg && out.screen === "menu",
      { ask, back, out });
  }
  await mainMenuItem("1", false);
  const untouched = await now();
  check("24: (guard) Options' Main menu on an untouched run quits at once", untouched.screen === "menu" && !untouched.dlg, untouched);
  await mainMenuItem("3", true);
  const dMenu = await now();
  check("24: (guard) Options' Main menu in a Daily quits at once", dMenu.screen === "menu" && !dMenu.dlg, dMenu);

  // Restart, on the Paused screen's list and in Options: the same mode again
  // with nothing solved, asking first with something to lose; a Daily has none
  const said = () => p.evaluate(() => document.getElementById("lcd-live").textContent);
  const run = () => p.evaluate(() => { const s = TwentyFour.state(); return { screen: s.screen, mode: s.G && s.G.mode, solved: s.G && s.G.solved, hist: s.G && s.G.hist.length, dlg: !!document.querySelector(".gs-dialog") && document.querySelector(".gs-dialog h2").textContent }; });
  await pausedRun("2", true);
  const list0 = await said();
  await p.evaluate(() => TwentyFour.press("down")); await p.waitForTimeout(50);
  const list1 = await said();
  await p.keyboard.press("Enter"); await p.waitForTimeout(150);
  const rAsk = await run();
  await p.keyboard.press("x"); await p.waitForTimeout(150);          // any other key: keep playing, still paused
  const rKept = await run();
  await p.keyboard.press("Enter"); await p.waitForTimeout(150);      // Restart again
  await p.keyboard.press("Enter"); await p.waitForTimeout(150);      // Start over
  const rDone = await run();
  check("24: the Paused screen is a list (Resume, Restart, Main menu); Restart asks \"Start over?\" with a step made, any other key keeps the run paused, Enter starts Time attack again with nothing done",
    /Resume$/.test(list0) && /Restart$/.test(list1) && rAsk.dlg === "Start over?" && rAsk.screen === "paused" && !rKept.dlg && rKept.screen === "paused" && rKept.hist === 1 &&
    !rDone.dlg && rDone.screen === "game" && rDone.mode === "timed" && rDone.hist === 0 && rDone.solved === 0, { list0, list1, rAsk, rKept, rDone });
  // Options' Restart in Classic: one up from "Main menu"
  await p.evaluate(() => { TwentyFour.press("navi"); TwentyFour.press("up"); TwentyFour.press("navi"); }); await p.waitForTimeout(150);   // (the fresh run has nothing to lose: Main menu goes at once)
  await p.evaluate(() => { TwentyFour.press("1"); TwentyFour.press("navi"); }); await p.waitForTimeout(150);
  await p.evaluate(() => { TwentyFour.press("1"); TwentyFour.press("5"); TwentyFour.press("2"); TwentyFour.press("navi"); TwentyFour.press("up"); TwentyFour.press("up"); });
  const oList = await said();
  await p.keyboard.press("Enter"); await p.waitForTimeout(150);
  const oAsk = await run();
  await p.keyboard.press("Enter"); await p.waitForTimeout(150);
  const oDone = await run();
  check("24: Options has Restart above Main menu; in Classic it asks first, then deals a fresh Classic game",
    /Restart$/.test(oList) && oAsk.dlg === "Start over?" && !oDone.dlg && oDone.screen === "game" && oDone.mode === "classic" && oDone.hist === 0, { oList, oAsk, oDone });
  // a Daily's Paused screen: Resume and Main menu only
  await p.evaluate(() => { TwentyFour.press("navi"); TwentyFour.press("up"); TwentyFour.press("navi"); }); await p.waitForTimeout(150);
  await pausedRun("3", false);
  const d0 = await said();
  await p.evaluate(() => TwentyFour.press("down")); await p.waitForTimeout(50);
  const d1 = await said();
  await p.evaluate(() => TwentyFour.press("down")); await p.waitForTimeout(50);
  const d2 = await said();
  check("24: a paused Daily lists Resume and Main menu, no Restart (it is today's one hand)", /Resume$/.test(d0) && /Main menu$/.test(d1) && /Resume$/.test(d2), { d0, d1, d2 });
  check("24: no page errors (Paused)", p.errs.length === 0, p.errs);
  await ctx.close();

  // ---- pixel snow behind the phone, as on an old phone's wallpaper: three
  // painted layers on the page under the phone, taking no clicks, adding no
  // scroll, there with Visual FX on and off. With FX on it falls (and sways);
  // a paused run holds it where it is and it falls again after; turned off on
  // the way it stops where it is (its own clock kept, never sent back); with
  // FX off from the start it lies still.
  {
    const fxAt = (off) => ({ before: (pg) => pg.addInitScript((off) => { try { localStorage.setItem("reduceMotion:24", off ? "1" : "0"); } catch (e) {} }, off) });
    // each layer's look, and its fall (the far layer's) by its own clock and place
    const look = (q) => q.evaluate(() => {
      const s = document.getElementById("snow");
      if (!s) return { missing: true };
      const cs = getComputedStyle(s), L = [...s.children];
      const far = L[0], fall = far && far.getAnimations().find((x) => /fall/.test(x.animationName));
      return {
        layers: L.length, painted: L.filter((i) => getComputedStyle(i).backgroundImage.startsWith('url("data:image/png')).length,
        fixed: cs.position, z: cs.zIndex, events: cs.pointerEvents,
        t: fall ? fall.currentTime : null, y: far ? +new DOMMatrix(getComputedStyle(far).transform).m42.toFixed(2) : null,
        playing: L.flatMap((i) => i.getAnimations()).filter((x) => x.playState === "running").length,
        anims: L.flatMap((i) => i.getAnimations()).length, held: document.body.classList.contains("snow-held")
      };
    });
    const moves = async (q) => {
      const a = await look(q);
      await q.waitForFunction((t) => { const i = document.querySelector("#snow i"), x = i && i.getAnimations().find((y) => /fall/.test(y.animationName)); return !!x && x.currentTime > t + 400; }, a.t || 0, { timeout: 6000, polling: 100 }).catch(() => {});
      const b = await look(q);
      return { a: { t: a.t, y: a.y }, b: { t: b.t, y: b.y }, playing: b.playing, moved: !a.missing && b.t > a.t + 400 && b.y !== a.y && b.playing === 6 };
    };
    const still = async (q) => {
      await q.waitForFunction(() => { const s = document.getElementById("snow"); return !!s && [...s.children].every((i) => i.getAnimations().every((x) => x.playState !== "running" && !x.pending)); }, null, { timeout: 5000 }).catch(() => {});
      const a = await look(q); await q.waitForTimeout(700); const b = await look(q);
      return { a: { t: a.t, y: a.y }, b: { t: b.t, y: b.y }, still: !a.missing && a.t === b.t && a.y === b.y && b.playing === 0 && b.anims === 6 };
    };
    for (const [label, opts] of [["1280x900", {}], ["1366x657", { viewport: { width: 1366, height: 657 } }], ["1280x600", { viewport: { width: 1280, height: 600 } }],
      ["Pixel 7", devices["Pixel 7"]], ["phone 320x568", { viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true }], ["sideways 844x390", { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true }]]) {
      const c = await lib.newContext(browser, opts);
      const seen = {};
      for (const off of [false, true]) {
        const q = await lib.open(c, base, "games/24/", fxAt(off));
        const r = await look(q);
        const sh = await q.evaluate(() => { const s = document.getElementById("snow"); if (!s) return null; const a = document.documentElement.scrollHeight, w = document.documentElement.scrollWidth; s.style.display = "none"; const b = document.documentElement.scrollHeight, v = document.documentElement.scrollWidth; s.style.display = ""; return a === b && w === v; });
        seen[off ? "off" : "on"] = Object.assign(r, { noScroll: sh, errs: q.errs.length });
        await q.close();
      }
      const ok = (r) => !r.missing && r.layers === 3 && r.painted === 3 && r.fixed === "fixed" && r.z === "-1" && r.events === "none" && r.noScroll === true && r.errs === 0;
      check("24, " + label + ": pixel snow (three painted layers) lies on the page under the phone, taking no clicks, adding no scroll, with Visual FX on and off",
        ok(seen.on) && ok(seen.off), seen);
      await c.close();
    }
    const sc = await lib.newContext(browser);
    let q = await lib.open(sc, base, "games/24/", fxAt(false));
    const onMenu = await moves(q);
    await q.evaluate(() => { TwentyFour.press("1"); TwentyFour.press("navi"); });
    await q.waitForTimeout(150);
    await q.keyboard.press("p");
    await q.waitForFunction(() => document.body.classList.contains("snow-held"), null, { timeout: 5000 }).catch(() => {});
    const held = await still(q);
    const pausedOn = await q.evaluate(() => TwentyFour.state().screen);
    await q.keyboard.press("p");
    await q.waitForFunction(() => !document.body.classList.contains("snow-held"), null, { timeout: 5000 }).catch(() => {});
    const again = await moves(q);
    check("24, Visual FX on: the snow falls behind the phone; a paused run holds it where it is, and it falls again after",
      onMenu.moved && pausedOn === "paused" && held.still && again.moved, { onMenu, pausedOn, held, again });
    // FX turned off on the way: judged by the snow's own clock, read in the
    // same moment the switch is pressed (a busy machine may let it fall on a
    // little before the pause lands, but never back)
    const before = await q.evaluate(() => { const i = document.querySelector("#snow i"), a = i && i.getAnimations().find((x) => /fall/.test(x.animationName)); const t = a ? a.currentTime : null; document.querySelector(".rm-toggle").click(); return t; });
    const stopped = await still(q);
    await q.evaluate(() => document.querySelector(".rm-toggle").click());
    const on = await moves(q);
    check("24, Visual FX turned off on the way: the snow stops where it is, no jump; on again it falls on",
      before > 300 && stopped.b.t >= before && stopped.b.t < before + 3000 && stopped.still && on.moved, { before, stopped, on });
    check("24 (snow): no page errors", q.errs.length === 0, q.errs);
    await q.close();
    q = await lib.open(sc, base, "games/24/", fxAt(true));
    const off = await still(q);
    check("24, Visual FX off: the snow lies still where it starts", off.still && off.b.t === 0, off);
    await q.close();
    await sc.close();
  }
};
