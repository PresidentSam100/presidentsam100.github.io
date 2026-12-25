// The way out: Home and Esc leave any game for the games page, asking first
// mid-game ("Leave this game?": Esc again leaves, any other key, Enter among
// them, keeps playing). Esc is the way out and never a pause key, in any game (P pauses,
// or the ⏸ button where no letter is free), so the only Esc that stays is one
// the game used to close a panel. End screens send Esc to
// the games page and Backspace to the game's own menu. Trips to the games
// page are counted, not followed (page.leaves, see lib.newContext).
module.exports = async ({ browser, base, check, lib }) => {
  const ctx = await lib.newContext(browser);
  const EDITORS = ["slither/editor.html", "tile-maze/editor.html", "toy-tanks/editor.html"];   // Esc never leaves (it would lose work)
  // After a key: the shared handler decides after the key's dispatch, and a
  // trip to the games page is counted when its request arrives (p.leaves),
  // which on a busy machine can be well after a fixed wait. So settle waits
  // 250 ms on the page's own clock (the handler has run by then), and if the
  // page started to leave (beforeunload, flagged below) waits for that trip to
  // be counted. A key that doesn't leave settles as quickly as before.
  await ctx.addInitScript(() => addEventListener("beforeunload", () => { window.__leaving = true; }));
  const settle = async (p) => {
    let leaving = false;
    try { leaving = await p.evaluate(() => new Promise((r) => setTimeout(() => { const v = !!window.__leaving; window.__leaving = false; r(v); }, 250))); }
    catch (e) { await p.waitForTimeout(250); }   // (a link that really went to another page)
    if (leaving) { const n = p.__lv || 0, t0 = Date.now(); while (p.leaves <= n && Date.now() - t0 < 8000) await p.waitForTimeout(50); }
    p.__lv = p.leaves;
  };

  // ---- every page: Home leaves; Esc on the opening screen leaves (not in an editor)
  const homeBad = [], escBad = [];
  for (const g of lib.gamePages()) {
    for (const key of ["Home", "Escape"]) {
      const p = await lib.open(ctx, base, "games/" + g, { settle: 300 });
      await p.mouse.move(5, 300);
      await p.keyboard.press(key); await settle(p);
      const want = key === "Escape" && EDITORS.includes(g) ? 0 : 1;
      // (nothing is in progress on an opening screen, so nothing asks first)
      const asked = await p.evaluate(() => !!document.querySelector(".gs-dialog"));
      if (p.leaves !== want || asked) (key === "Home" ? homeBad : escBad).push(g + " " + p.leaves + (asked ? " (asked)" : ""));
      if (p.errs.length) (key === "Home" ? homeBad : escBad).push(g + " errors: " + p.errs[0]);
      await p.close();
    }
  }
  check("Home leaves every game for the games page", homeBad.length === 0, homeBad);
  check("Esc on a game's opening screen leaves for the games page (editors excepted)", escBad.length === 0, escBad);

  // ---- leaving mid-game asks first ("Leave this game?"), pausing the game
  {
    const p = await lib.open(ctx, base, "games/abyss/");
    const st = () => p.evaluate(() => { const c = document.querySelector(".gs-pause:not(.gs-dialog)");
      return { dlg: (document.querySelector(".gs-dialog h2") || {}).textContent || null, paused: !c.hidden, cardSeen: !c.hidden && getComputedStyle(c).visibility === "visible" }; });
    await p.keyboard.press("Enter"); await p.waitForTimeout(400);
    await p.keyboard.press("Home"); await settle(p);
    const asked = await st();
    await p.keyboard.press("Enter"); await settle(p);
    const kept = await st();
    // Esc asks the same way (it's the way out, not the pause key), and Enter keeps playing
    await p.keyboard.press("Escape"); await settle(p);
    const askedEsc = await st();
    await p.keyboard.press("Enter"); await settle(p);
    const keptEsc = await st();
    // an Esc held down asks once, and its repeats don't answer the box
    await p.keyboard.down("Escape"); await settle(p);
    await p.keyboard.down("Escape"); await p.keyboard.down("Escape"); await p.keyboard.up("Escape"); await settle(p);
    const held = await st();
    await p.keyboard.press("Enter"); await settle(p);
    // only Esc leaves (the way out, pressed again): any other ordinary key
    // keeps playing, Enter among them (a play key in many games: an answer
    // sent, a guess, a drop), a letter, a digit, an arrow, Backspace; P too,
    // without leaving a pause card behind. The Keep playing button says so in
    // words where its keycap would be. Keys that aren't an answer leave the
    // box up: Tab (it moves between the buttons), Shift alone, a browser
    // shortcut, F2
    const anyKey = {};
    for (const k of ["Enter", "a", "7", "ArrowLeft", "Backspace", "p"]) {
      await p.keyboard.press("Escape"); await settle(p);
      const up = (await st()).dlg;
      await p.keyboard.press(k); await settle(p);
      const s = await st();
      anyKey[k] = up === "Leave this game?" && !s.dlg && !s.paused;
    }
    await p.keyboard.press("Escape"); await settle(p);
    const says = await p.evaluate(() => {
      const bs = [...document.querySelectorAll(".gs-dialog button")].map((b) => ({ text: b.textContent.replace(/\s+/g, " ").trim(), caps: [...b.querySelectorAll("kbd")].map((k) => k.textContent) }));
      return { keep: bs.find((b) => /^Keep playing/.test(b.text)), leave: bs.find((b) => /^Leave/.test(b.text)) };
    });
    for (const k of ["Shift", "Control+a", "F2", "Tab"]) { await p.keyboard.press(k); await p.waitForTimeout(60); }
    const notAnswers = { box: (await st()).dlg, focus: await p.evaluate(() => document.activeElement.textContent.replace(/\s+/g, " ").trim()) };
    await p.keyboard.press("Shift+Tab"); await p.waitForTimeout(60);
    await p.keyboard.press("x"); await settle(p);
    const keptAny = await st();
    check("in 'Leave this game?' only Esc leaves: any other key keeps playing (Enter, a letter, a digit, an arrow, Backspace, P), and the button says \"any other key\"; Tab, Shift alone, Ctrl+A and F2 answer nothing",
      Object.values(anyKey).every(Boolean) && says.keep && /any other key$/.test(says.keep.text) && says.keep.caps.length === 0 && says.leave && says.leave.caps.join() === "Esc" &&
      notAnswers.box === "Leave this game?" && /^Leave/.test(notAnswers.focus) && !keptAny.dlg && !keptAny.paused && p.leaves === 0,
      { anyKey, says, notAnswers, keptAny, leaves: p.leaves });
    check("an Esc held down asks 'Leave this game?' once, and its repeats don't leave", held.dlg === "Leave this game?" && held.paused && p.leaves === 0, { held, leaves: p.leaves });
    // the box is the only card up: the game is paused under it, its pause card
    // out of sight; paused by P first, the card is back once the box goes
    await p.keyboard.press("p"); await settle(p);
    const byP = await st();
    await p.keyboard.press("Escape"); await settle(p);
    const overP = await st();
    await p.keyboard.press("Enter"); await settle(p);
    const backP = await st();
    await p.keyboard.press("p"); await settle(p);
    check("under 'Leave this game?' only the box shows (the game paused, its pause card out of sight); paused by P first, the card is back after Keep playing",
      !asked.cardSeen && !askedEsc.cardSeen && byP.cardSeen && overP.dlg === "Leave this game?" && overP.paused && !overP.cardSeen && !backP.dlg && backP.paused && backP.cardSeen && p.leaves === 0,
      { asked, askedEsc, byP, overP, backP, leaves: p.leaves });
    await p.click(".nav-back-games"); await settle(p);
    const askedLink = await st();
    await p.keyboard.press("Escape"); await settle(p);
    check("mid-game, Home, Esc and ← Games ask 'Leave this game?' (game paused); Enter keeps playing, Esc again leaves",
      asked.dlg === "Leave this game?" && asked.paused && !kept.dlg && !kept.paused && askedEsc.dlg === "Leave this game?" && askedEsc.paused && !keptEsc.dlg && !keptEsc.paused &&
      askedLink.dlg === "Leave this game?" && p.leaves === 1,
      { asked, kept, askedEsc, keptEsc, askedLink, leaves: p.leaves });
    // Leave keeps its box up until the page has gone, so the game (sitting
    // paused under its card) never shows in between. Here the page stays (the
    // trip is only counted), so the box is still up; coming back to a page the
    // browser kept (pageshow) clears it, with the game still waiting paused.
    const leaving = await st();
    await p.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
    const cameBack = await st();
    check("after Leave the box stays up until the page goes (no paused game in between); back on the page it's gone and the game waits paused",
      leaving.dlg === "Leave this game?" && cameBack.dlg === null && cameBack.paused, { leaving, cameBack });
    await p.close();
  }
  // ...and if the page never does go (the trip stalls), the box clears itself after a few seconds
  {
    const p = await lib.open(ctx, base, "games/abyss/");
    await p.keyboard.press("Enter"); await p.waitForTimeout(400);
    await p.keyboard.press("Home"); await settle(p);
    await p.keyboard.press("Escape"); await settle(p);
    const up = await p.evaluate(() => !!document.querySelector(".gs-dialog"));
    await p.evaluate(() => new Promise((r) => setTimeout(r, 4200)));
    const after = await p.evaluate(() => ({ dlg: !!document.querySelector(".gs-dialog"), paused: !document.querySelector(".gs-pause:not(.gs-dialog)").hidden }));
    check("a Leave that never leaves: its box clears after a few seconds, the game still paused", up && !after.dlg && after.paused && p.leaves === 1, { up, after, leaves: p.leaves });
    await p.close();
  }

  // ---- the "← Games" button shows Home on wide screens
  {
    const p = await lib.open(ctx, base, "games/abyss/");
    const cap = await p.evaluate(() => { const b = document.querySelector(".nav-back-games"); return { key: (b.querySelector(".gs-kbd") || {}).textContent, ks: b.getAttribute("aria-keyshortcuts") }; });
    check("the ← Games button shows a Home keycap", cap.key === "Home" && /Home/.test(cap.ks), cap);
    await p.close();
  }

  // ---- text fields keep Home for the caret; a game's own answer box doesn't
  {
    const p = await lib.open(ctx, base, "games/slither/editor.html");
    await p.click("#ed-name"); await p.keyboard.press("Home"); await settle(p);
    check("Home in an editor's text field stays put", p.leaves === 0, p.leaves);
    await p.close();
  }
  {
    const p = await lib.open(ctx, base, "games/metazac/");
    await p.click("#start-btn"); await p.waitForTimeout(400);
    await p.focus("#answer"); await p.keyboard.press("Home"); await settle(p);
    // (mid-game, so it asks first: Home still works from the answer box)
    const title = () => p.evaluate(() => (document.querySelector(".gs-dialog h2") || {}).textContent || null);
    const asked = await title();
    // Enter sends an answer here: one pressed by reflex keeps playing
    await p.keyboard.press("Enter"); await settle(p);
    const kept = { box: await title(), leaves: p.leaves, focus: await p.evaluate(() => document.activeElement.id) };
    await p.keyboard.press("Escape"); await settle(p);
    const askedEsc = await title();
    await p.keyboard.press("Escape"); await settle(p);
    check("Home in a typing game's answer box works (asks mid-game); a reflex Enter there keeps playing, back in the box; Esc, Esc leaves",
      asked === "Leave this game?" && kept.box === null && kept.leaves === 0 && kept.focus === "answer" && askedEsc === "Leave this game?" && p.leaves === 1, { asked, kept, askedEsc, leaves: p.leaves });
    await p.close();
  }

  // ---- a dialog holds the keys: Home waits, Esc closes it
  {
    const p = await lib.open(ctx, base, "games/lights-out/");
    await p.evaluate(() => { GameShell.copyBox({ text: "x" }); });
    await p.keyboard.press("Home"); await settle(p);
    const l1 = p.leaves;
    await p.keyboard.press("Escape"); await settle(p);
    const open = await p.evaluate(() => !!document.querySelector(".gs-dialog"));
    check("with a dialog up, Home doesn't leave and Esc only closes it", l1 === 0 && p.leaves === 0 && !open, { l1, l2: p.leaves, open });
    await p.close();
  }

  // ---- during play Esc is the way out, never a bare pause: with a game to
  // lose it asks first (the game paused under the box, and Enter plays on);
  // with nothing to lose yet (a fresh Mahjong deal, Ping at 0-0) it just
  // goes. [start, what Esc does]
  const cardUp = (p) => p.evaluate(() => { const c = document.querySelector(".gs-pause:not(.gs-dialog)"); return !!c && !c.hidden; });
  const boxUp = (p) => p.evaluate(() => (document.querySelector(".gs-dialog h2") || {}).textContent || null);
  const starts = {
    "abyss/": [async (p) => { await p.keyboard.press("Enter"); await p.waitForTimeout(400); }, "asks"],
    "mahjong/": [async (p) => { await p.keyboard.press("Enter"); await p.waitForTimeout(500); }, "leaves"],
    "ping/": [async (p) => { await p.click('#menu .btn[data-mode="1"]'); await p.waitForFunction(() => state === "playing", null, { timeout: 15000 }); }, "leaves"],
    "tall-order/": [async (p) => { await p.evaluate(() => TallOrder.start("bakery")); await p.waitForFunction(() => TallOrder.sliderReady(), null, { timeout: 8000 });
      await p.evaluate(() => TallOrder.placeAndDrop(0)); await p.waitForFunction(() => GameShell.leaveActive(), null, { timeout: 15000 }); }, "asks"],
    "sunset-slice/": [async (p) => { await p.evaluate(() => SunsetSlice.start("calm")); await p.waitForTimeout(300); }, "asks"],
    "stone-garden/": [async (p) => { await p.evaluate(() => { StoneGarden.start(); StoneGarden.play(19); }); await p.waitForFunction(() => GameShell.leaveActive(), null, { timeout: 8000 }); }, "asks"],
    "sowing/": [async (p) => { await p.evaluate(() => { Sowing.start(); Sowing.play(2); }); await p.waitForFunction(() => GameShell.leaveActive(), null, { timeout: 8000 }); }, "asks"],
    "mesa-drift/": [async (p) => { await p.evaluate(() => { MesaDrift.start("calm"); MesaDrift.hold("burn", true); }); await p.waitForFunction(() => GameShell.leaveActive(), null, { timeout: 8000 }); await p.evaluate(() => MesaDrift.hold("burn", false)); }, "asks"],
    "contrails/": [async (p) => { await p.evaluate(() => { Contrails.silent(true); Contrails.start({ pilots: 1, rivals: 1, level: "easy" }); Contrails.go(); Contrails.tick(1); }); await p.waitForFunction(() => GameShell.leaveActive(), null, { timeout: 8000 }); }, "asks"],
    "pin-the-city/": [async (p) => { await p.evaluate(() => { PinCity.silent(true); PinCity.start({ level: "easy" }); PinCity.confirm(); }); await p.waitForFunction(() => GameShell.leaveActive(), null, { timeout: 8000 }); }, "asks"],
    "keepy-uppy/": [async (p) => { await p.evaluate(() => { KeepyUppy.start("2d"); KeepyUppy.catchNext(); }); await p.waitForFunction(() => GameShell.leaveActive(), null, { timeout: 8000 }); }, "asks"],
    "rose-window/": [async (p) => { await p.evaluate(() => { RoseWindow.start("pilgrimage"); RoseWindow.launch(); }); await p.waitForFunction(() => GameShell.leaveActive(), null, { timeout: 8000 }); }, "asks"],
    "buzz-wire/": [async (p) => { await p.evaluate(() => BuzzWire.start(0)); await p.waitForTimeout(150); const pt = await p.evaluate(() => { const r = BuzzWire.run(); return BuzzWire.screen(r.x, r.y); }); await p.mouse.move(pt[0], pt[1]); await p.mouse.down(); await p.mouse.up(); await p.waitForFunction(() => GameShell.leaveActive(), null, { timeout: 8000 }); }, "asks"],
    "dr-mr/": [async (p) => { await p.evaluate(() => DrMr.start("levels")); await p.waitForFunction(() => DrMr.players()[0] && DrMr.players()[0].phase === "fall", null, { timeout: 8000 }); await p.keyboard.press("Space"); await p.waitForFunction(() => GameShell.leaveActive(), null, { timeout: 8000 }); }, "asks"],
    "orbits/": [async (p) => { await p.evaluate(() => { Orbits.start(0); Orbits.restart(); Orbits.setPush(1150, 130); Orbits.launch(); }); await p.waitForFunction(() => GameShell.leaveActive(), null, { timeout: 8000 }); }, "asks"],
    "potting-shed/": [async (p) => { await p.evaluate(() => { PottingShed.start(0); PottingShed.step(-1, 0); }); await p.waitForFunction(() => GameShell.leaveActive(), null, { timeout: 8000 }); }, "asks"],
    "spice-blend/": [async (p) => { await p.evaluate(() => { SpiceBlend.start("stall"); SpiceBlend.setBlend([1, 2, 3, 4]); [0, 0, 0, 0].forEach((s) => SpiceBlend.add(s)); SpiceBlend.taste(); }); await p.waitForFunction(() => GameShell.leaveActive(), null, { timeout: 8000 }); }, "asks"],
    "patchword/": [async (p) => { await p.evaluate(() => { Patchword.start("quick"); Patchword.stitchAny(); }); await p.waitForFunction(() => GameShell.leaveActive(), null, { timeout: 8000 }); }, "asks"],
    "tide-pool/": [async (p) => { await p.evaluate(() => { TidePool.start("pool"); const m = TidePool.rules.anyMove(TidePool.board()); TidePool.swap(m[0], m[1]); }); await p.waitForFunction(() => GameShell.leaveActive(), null, { timeout: 8000 }); }, "asks"],
    "page-turner/": [async (p) => { await p.evaluate(() => { PageTurner.start("party", "normal"); PageTurner.advance(0.2, [1, 0]); PageTurner.freeze(true); }); await p.waitForFunction(() => GameShell.leaveActive(), null, { timeout: 8000 }); }, "asks"],
    "road-bird/": [async (p) => { await p.keyboard.press("Space"); await p.waitForTimeout(300); await p.keyboard.press("ArrowUp"); await p.waitForFunction(() => GameShell.leaveActive(), null, { timeout: 8000 }); }, "asks"],
    "poodle-jump/": [async (p) => { await p.evaluate(() => __game.start()); await p.waitForTimeout(150); await p.evaluate(() => { __game.bestY -= 1000; }); await p.waitForFunction(() => GameShell.leaveActive(), null, { timeout: 8000 }); }, "asks"],
  };
  for (const g of Object.keys(starts)) {
    const p = await lib.open(ctx, base, "games/" + g);
    await starts[g][0](p);
    await p.keyboard.press("Escape"); await settle(p);
    const first = { box: await boxUp(p), card: await cardUp(p), leaves: p.leaves };
    if (starts[g][1] === "asks") {
      // (in each game's own look of the box, "any other key" sits whole inside
      // its button, and the two buttons inside the card)
      const any = await p.evaluate(() => {
        const r = (e) => e.getBoundingClientRect(), inside = (a, b) => a.left >= b.left - 0.5 && a.right <= b.right + 0.5 && a.top >= b.top - 0.5 && a.bottom <= b.bottom + 0.5;
        const s = document.querySelector(".gs-dialog .gs-anykey"), card = document.querySelector(".gs-dialog .gs-dialog-card");
        if (!s) return null;
        return { text: s.textContent, shown: r(s).height > 6, inButton: inside(r(s), r(s.closest("button"))), inCard: [...card.querySelectorAll("button")].every((b) => inside(r(b), r(card))) };
      });
      await p.keyboard.press("Enter"); await settle(p);
      const kept = { box: await boxUp(p), card: await cardUp(p), leaves: p.leaves };
      check(g + " play: Esc asks 'Leave this game?' (not a bare pause); Enter plays on, never leaving",
        first.box === "Leave this game?" && first.leaves === 0 && !kept.box && !kept.card && kept.leaves === 0, { first, kept });
      check(g + " play: the box's Keep playing button says \"any other key\", whole inside the button", !!any && any.text === "any other key" && any.shown && any.inButton && any.inCard, any);
    } else {
      check(g + " play, nothing to lose yet: Esc leaves at once (no pause card, no question)", !first.box && !first.card && first.leaves === 1, first);
    }
    check(g + ": no page errors", p.errs.length === 0, p.errs);
    await p.close();
  }

  // ---- a typing game too, with no letter to spare for a pause (its pause is
  // the ⏸ button): Esc in play, with a name boarded, asks "Leave this game?",
  // the run paused under the box, and Enter (the key that sends a name),
  // pressed by reflex, plays on; the name typed so far is still there
  {
    const p = await lib.open(ctx, base, "games/departures/");
    await p.evaluate(() => Departures.start("world")); await p.waitForTimeout(300);
    await p.keyboard.type("France"); await p.keyboard.press("Enter"); await p.waitForFunction(() => Departures.found() > 0, null, { timeout: 5000 }).catch(() => {});
    await p.keyboard.type("Nige");
    await p.keyboard.press("Escape"); await settle(p);
    const ask = await p.evaluate(() => (document.querySelector(".gs-dialog h2") || {}).textContent || null), under = await cardUp(p);
    await p.keyboard.press("Enter"); await settle(p);
    const back = { box: await p.evaluate(() => !!document.querySelector(".gs-dialog")), card: await cardUp(p), found: await p.evaluate(() => Departures.found()), typed: await p.evaluate(() => document.getElementById("answer").value) };
    check("departures play: Esc asks 'Leave this game?' with the run paused under it; a reflex Enter plays on, never leaving, and boards nothing",
      ask === "Leave this game?" && under && !back.box && !back.card && back.found === 1 && back.typed === "Nige" && p.leaves === 0, { ask, under, back, leaves: p.leaves });
    check("departures: no page errors", p.errs.length === 0, p.errs);
    await p.close();
  }

  // ---- a game's own pause card is out of sight under the box too (Sunset
  // Slice by P, Demolition Row by its ⏸ button), and back after Keep playing
  for (const [g, start, pause] of [
    ["sunset-slice", (p) => p.evaluate(() => { SunsetSlice.start("calm"); SunsetSlice.hold(); }), (p) => p.keyboard.press("p")],
    ["demolition-row", async (p) => { await p.click("#play-btn"); await p.waitForTimeout(400); }, (p) => p.click(".gs-pause-btn")],
  ]) {
    const p = await lib.open(ctx, base, "games/" + g + "/");
    await start(p); await pause(p); await settle(p);
    const seen = () => p.evaluate(() => { const c = document.getElementById("pause"); return { dlg: !!document.querySelector(".gs-dialog"), card: !c.hidden && !c.classList.contains("hidden") && getComputedStyle(c).visibility === "visible" }; });
    const a = await seen();
    await p.keyboard.press("Escape"); await settle(p);
    const b = await seen();
    await p.keyboard.press("Enter"); await settle(p);
    const c = await seen();
    check(g + ": paused, Esc's 'Leave this game?' is the only card up (its own pause card out of sight); after Keep playing the card is back",
      a.card && !a.dlg && b.dlg && !b.card && !c.dlg && c.card && p.leaves === 0, { a, b, c, leaves: p.leaves });
    check(g + " (own card under the box): no page errors", p.errs.length === 0, p.errs);
    await p.close();
  }

  // ---- end screens: Esc leaves; Backspace goes back to the game's own menu
  // [game, toEnd(p), state(p) -> string, menu state, before(pg)?]
  const ends = [
    ["abyss", async (p) => { await p.evaluate(() => { Abyss.start("descent"); }); await p.waitForTimeout(200); await p.evaluate(() => Abyss.gameOver()); },
      (p) => p.evaluate(() => Abyss.state()), "menu",
      (pg) => lib.injectScript(pg, "games/abyss/game.js", [["start: startRun,", "start: startRun, gameOver: gameOver,"]])],
    ["departures", async (p) => { await p.evaluate(() => { Departures.start("world"); }); await p.waitForTimeout(200); await p.evaluate(() => Departures.giveUp()); },
      (p) => p.evaluate(() => Departures.state()), "menu"],
    ["fish-a-fish", async (p) => { await p.evaluate(() => { FishAFish.start("daybreak"); FishAFish.setTime(0); }); await p.waitForTimeout(900); },
      (p) => p.evaluate(() => FishAFish.state().state), "menu"],
    ["flappy-world", async (p) => { await p.keyboard.press("Space"); await p.waitForTimeout(200); await p.evaluate(() => game.die()); await p.waitForTimeout(100); },
      (p) => p.evaluate(() => game.gameState), "MENU"],
    ["demolition-row", async (p) => { await p.click("#play-btn"); await p.waitForTimeout(300); await p.evaluate(() => GAME.end("t", "m")); await p.waitForTimeout(100); },
      (p) => p.evaluate(() => (typeof GAME === "undefined" || !GAME) ? "menu" : GAME.state), "menu"],
    ["road-bird", async (p) => { await p.keyboard.press("Space"); await p.waitForTimeout(300); await p.evaluate(() => __game.death("runover")); await p.waitForFunction(() => __game.state === "dead", null, { timeout: 15000 }); },
      (p) => p.evaluate(() => __game.state), "menu"],
    ["sunset-slice", async (p) => { await p.evaluate(() => { SunsetSlice.start("lastlight"); SunsetSlice.setTime(0.01); }); await p.waitForFunction(() => SunsetSlice.state().state === "over", null, { timeout: 15000 }); },
      (p) => p.evaluate(() => SunsetSlice.state().state), "menu"],
    ["24", async (p) => { await p.keyboard.press("2"); await p.keyboard.press("Enter"); await p.waitForTimeout(300); await p.evaluate(() => { TwentyFour.state().G.timeLeft = 1; }); await p.waitForFunction(() => TwentyFour.state().screen === "timeup", null, { timeout: 15000 }); },
      (p) => p.evaluate(() => TwentyFour.state().screen), "menu"],
    ["lanterns", async (p) => { await p.evaluate(() => Lanterns.start("festival")); await p.waitForTimeout(300); await p.evaluate(() => Lanterns.gameOver()); await p.waitForTimeout(900); },
      (p) => p.evaluate(() => Lanterns.state()), "menu",
      (pg) => lib.injectScript(pg, "games/lanterns/game.js", [["start: startRun,", "start: startRun, gameOver: gameOver,"]])],
    ["science-fair", async (p) => { await p.evaluate(() => { ScienceFair.fast(); ScienceFair.start(); }); await p.waitForFunction(() => ScienceFair.state() === "input", null, { timeout: 8000 });
        await p.evaluate(() => { const s = ScienceFair.seq(); ScienceFair.press((s[0] + 1) % 4); }); await p.waitForFunction(() => ScienceFair.state() === "over", null, { timeout: 8000 }); },
      (p) => p.evaluate(() => ScienceFair.state()), "menu"],
    ["lights-out", async (p) => { await p.evaluate(() => LightsOut.start("zen")); await p.waitForTimeout(300); await p.evaluate(() => LightsOut.solution().forEach((i) => LightsOut.press(i)));
        await p.waitForFunction(() => !document.getElementById("over").hidden, null, { timeout: 8000 }); },
      (p) => p.evaluate(() => LightsOut.state()), "menu"],
    ["tall-order", async (p) => { await p.evaluate(() => TallOrder.start("bakery")); await p.waitForFunction(() => TallOrder.sliderReady(), null, { timeout: 8000 });
        await p.evaluate(() => TallOrder.placeAndDrop(1000)); await p.waitForFunction(() => TallOrder.state() === "over", null, { timeout: 8000 }); },
      (p) => p.evaluate(() => TallOrder.state()), "menu"],
    ["typetwo", async (p) => { await p.click('.mode[data-mode="hard"]'); await p.keyboard.press("Enter"); await p.waitForTimeout(150); await p.keyboard.press("q");
        await p.waitForFunction(() => __game.state === "over", null, { timeout: 8000 });
        await p.evaluate(() => new Promise((r) => setTimeout(r, 1100))); },   // (past the moment its keys wait, below; on the page's clock)
      (p) => p.evaluate(() => __game.state), "start"],
    ["metazac", async (p) => { await p.click("#start-btn"); await p.waitForTimeout(400); await p.evaluate(() => window.__end()); await p.waitForTimeout(900); },
      (p) => p.evaluate(() => !document.getElementById("overlay-start").classList.contains("hidden") ? "menu" : !document.getElementById("overlay-over").classList.contains("hidden") ? "over" : "play"), "menu",
      (pg) => lib.injectScript(pg, "games/metazac/game.js", [["  function endGame() {", "  window.__end = function () { endGame(); };\n  function endGame() {"]])],
    ["slither", async (p) => { await p.click("#play-btn"); await p.waitForFunction(() => !document.getElementById("result").classList.contains("hidden"), null, { timeout: 15000 }); await p.waitForTimeout(200); },
      (p) => p.evaluate(() => !document.getElementById("menu").classList.contains("hidden") ? "menu" : "result"), "menu"],
  ];
  for (const [g, toEnd, state, menu, before] of ends) {
    const p = await lib.open(ctx, base, "games/" + g + "/", before ? { before } : undefined);
    await toEnd(p);
    const s0 = await state(p);
    await p.keyboard.press("Escape"); await settle(p);
    const l1 = p.leaves;
    await p.keyboard.press("Backspace"); await settle(p);
    const s1 = await state(p);
    check(g + " end screen: Esc leaves, Backspace goes to the game's menu", s0 !== menu && l1 === 1 && s1 === menu && p.leaves === 1, { s0, l1, s1, leaves: p.leaves });
    check(g + " end screen: no page errors", p.errs.length === 0, p.errs);
    await p.close();
  }

  // ---- Typetwo: a Backspace or Enter pressed as the run ends doesn't skip the results
  // (the reflex keys go in from the page itself the moment the run ends: sent
  // from here, a busy machine could deliver them after the second's grace)
  {
    const p = await lib.open(ctx, base, "games/typetwo/");
    await p.click('.mode[data-mode="hard"]'); await p.keyboard.press("Enter"); await p.waitForTimeout(150);
    const reflex = p.evaluate(() => new Promise((done) => {
      const t = setInterval(() => {
        if (__game.state !== "over") return;
        clearInterval(t);
        for (const key of ["Backspace", "Enter"]) document.body.dispatchEvent(new KeyboardEvent("keydown", { key, code: key, bubbles: true, cancelable: true }));
        setTimeout(() => done(__game.state), 100);
      }, 2);
      setTimeout(() => { clearInterval(t); done("not over"); }, 30000);
    }));
    await p.keyboard.press("q");
    const s0 = await reflex;
    await p.evaluate(() => new Promise((r) => setTimeout(r, 1100)));   // (past the grace, on the page's clock)
    await p.keyboard.press("Backspace");
    await p.waitForFunction(() => __game.state === "start", null, { timeout: 10000 }).catch(() => {});
    const s1 = await p.evaluate(() => __game.state);
    check("typetwo: a reflex Backspace / Enter at game over keeps the results; a second later Backspace goes to the menu", s0 === "over" && s1 === "start", { s0, s1 });
    check("typetwo reflex: no page errors", p.errs.length === 0, p.errs);
    await p.close();
  }

  // ---- Esc on a short banner asks "Leave this game?", as Home does, with the game paused under the box
  {
    // 24, Time attack: Esc in the "24!" flash; the next hand is dealt and the clock stops while it asks
    let p = await lib.open(ctx, base, "games/24/");
    await p.keyboard.press("2"); await p.keyboard.press("Enter"); await p.waitForTimeout(300);
    const hand0 = await p.evaluate(() => {
      const G = TwentyFour.state().G;
      G.cards = TwentyFourSolver.fromInts([12, 12]);
      ["1", "5", "2"].forEach((k) => TwentyFour.press(k));   // 12 + 12
      return G.hand.join();
    });
    await p.keyboard.press("Escape"); await p.waitForTimeout(150);
    const a = await p.evaluate(() => { const s = TwentyFour.state(); return { screen: s.screen, hand: s.G.hand.join(), t: s.G.timeLeft, dlg: !!document.querySelector(".gs-dialog") }; });
    await p.waitForTimeout(900);   // past the flash's own deal
    const t2 = await p.evaluate(() => TwentyFour.state().G.timeLeft);
    await p.keyboard.press("Enter"); await settle(p);   // (Keep playing)
    const b = await p.evaluate(() => { const s = TwentyFour.state(); return { screen: s.screen, hand: s.G.hand.join(), dlg: !!document.querySelector(".gs-dialog") }; });
    check("24: Esc in the '24!' flash asks, paused with the next hand dealt; Keep playing returns to it",
      a.dlg && a.screen === "paused" && a.hand !== hand0 && t2 === a.t && !b.dlg && b.screen === "game" && b.hand === a.hand && p.leaves === 0, { hand0, a, t2, b, leaves: p.leaves });
    check("24 flash: no page errors", p.errs.length === 0, p.errs);
    await p.close();
    // Spacer: Esc on the READY banner, once the run has scored
    p = await lib.open(ctx, base, "games/spacer/");
    await p.evaluate(() => { game.startGame(); game.addScore(100); }); await p.waitForTimeout(150);
    await p.keyboard.press("Escape"); await settle(p);
    const m1 = await p.evaluate(() => ({ mode: game.mode, prev: game.prevMode, dlg: !!document.querySelector(".gs-dialog") }));
    await p.keyboard.press("Enter"); await settle(p);   // (Keep playing)
    const m2 = await p.evaluate(() => game.mode);
    check("spacer: Esc on the READY banner asks with the game paused; Keep playing returns to it", m1.dlg && m1.mode === "paused" && m1.prev === "ready" && m2 === "ready" && p.leaves === 0, { m1, m2, leaves: p.leaves });
    check("spacer banner: no page errors", p.errs.length === 0, p.errs);
    await p.close();
  }

  // ---- Flappy World's guide: Esc closes it (and stays)
  {
    const p = await lib.open(ctx, base, "games/flappy-world/");
    await p.keyboard.press("i"); await p.waitForTimeout(200);
    const s0 = await p.evaluate(() => game.gameState);
    await p.keyboard.press("Escape"); await settle(p);
    const s1 = await p.evaluate(() => game.gameState);
    check("flappy-world: Esc closes the guide, without leaving", s0 === "INFO" && s1 === "MENU" && p.leaves === 0, { s0, s1, leaves: p.leaves });
    await p.close();
  }

  // ---- Spacer: Esc closes the guide (stays); in a run that has scored it asks to leave (paused under the box)
  {
    const p = await lib.open(ctx, base, "games/spacer/");
    await p.keyboard.press("e"); await p.waitForTimeout(200);
    const m0 = await p.evaluate(() => game.mode);
    await p.keyboard.press("Escape"); await settle(p);
    const m1 = await p.evaluate(() => game.mode);
    await p.keyboard.press("Enter");
    await p.waitForFunction(() => game.mode === "playing", null, { timeout: 10000 }).catch(() => {});   // (past the READY banner)
    await p.evaluate(() => game.addScore(100));
    await p.keyboard.press("Escape"); await settle(p);
    const m2 = await p.evaluate(() => ({ mode: game.mode, box: (document.querySelector(".gs-dialog h2") || {}).textContent || null }));
    await p.keyboard.press("Enter"); await settle(p);
    const m3 = await p.evaluate(() => game.mode);
    check("spacer: Esc closes the guide (staying); in play it asks 'Leave this game?', and Enter plays on",
      m0 === "gallery" && m1 !== "gallery" && m2.mode === "paused" && m2.box === "Leave this game?" && m3 === "playing" && p.leaves === 0, { m0, m1, m2, m3, leaves: p.leaves });
    await p.close();
  }

  // ---- Poodle Jump: P pauses a run (its loop reads the key); a first-second Esc, with no score yet, leaves
  {
    const p = await lib.open(ctx, base, "games/poodle-jump/");
    await p.keyboard.press("Space"); await p.waitForTimeout(400);
    await p.keyboard.press("p"); await settle(p);
    const r = await p.evaluate(() => ({ state: __game.state, paused: __game.paused, score: __game.score }));
    check("poodle-jump: P pauses a run without leaving", r.paused && p.leaves === 0, { r, leaves: p.leaves });
    await p.close();
  }

  // ---- Esc that keeps you in place: Steamfitter's level editor, Tile Maze's guide,
  // Klondike's How to play
  {
    let p = await lib.open(ctx, base, "games/steamfitter/");
    await p.evaluate(() => __game.startEditor(null)); await p.waitForTimeout(200);
    await p.keyboard.press("Escape"); await settle(p);
    const sf = await p.evaluate(() => __game.state);
    check("steamfitter: Esc in the level editor keeps your work (doesn't leave)", sf === "edit" && p.leaves === 0, { sf, leaves: p.leaves });
    await p.close();
    p = await lib.open(ctx, base, "games/tile-maze/");
    await p.click("#guideBtn"); await p.waitForTimeout(150);
    await p.keyboard.press("Escape"); await settle(p);
    const tm = await p.evaluate(() => document.getElementById("guideOverlay").hidden);
    check("tile-maze: Esc closes the Tile Guide without leaving", tm && p.leaves === 0, { tm, leaves: p.leaves });
    await p.keyboard.press("Escape"); await settle(p);
    check("tile-maze: with the guide shut, Esc leaves", p.leaves === 1, p.leaves);
    await p.close();
    p = await lib.open(ctx, base, "games/klondike/");
    await p.evaluate(() => document.getElementById("m-rules").click()); await p.waitForTimeout(150);
    await p.keyboard.press("Escape"); await settle(p);
    const kl = await p.evaluate(() => document.getElementById("shade").hidden);
    check("klondike: Esc closes How to play without leaving", kl && p.leaves === 0, { kl, leaves: p.leaves });
    await p.close();
  }

  // ---- Click Tap (no pause): mid-run Backspace quits to setup; Esc leaves
  {
    const p = await lib.open(ctx, base, "games/click-tap/");
    await p.click('[data-dur="3"]'); await p.click("#startBtn"); await p.waitForTimeout(200);
    const shown = () => p.evaluate(() => ["setup", "play", "result"].find((id) => { const e = document.getElementById(id); return e && !e.hidden; }));
    const s0 = await shown();
    await p.keyboard.press("Backspace"); await settle(p);
    const s1 = await shown();
    await p.keyboard.press("Escape"); await settle(p);
    check("click-tap: mid-run Backspace quits to setup; Esc leaves", s0 === "play" && s1 === "setup" && p.leaves === 1, { s0, s1, leaves: p.leaves });
    await p.close();
  }

  // ---- Corner Pocket: Esc closes the spin pad (and stays)
  {
    const p = await lib.open(ctx, base, "games/corner-pocket/");
    await p.evaluate(() => { window.coinFlip = (o, cb) => cb("you"); });   // you break, so it's your aim
    await p.click("#startBtn");
    await p.waitForFunction(() => window.__pool && __pool.G.phase === "aim", null, { timeout: 8000 });
    await p.evaluate(() => document.getElementById("spinPad").classList.remove("hidden"));
    await p.keyboard.press("Escape"); await settle(p);
    const r = await p.evaluate(() => ({ pad: !document.getElementById("spinPad").classList.contains("hidden"), phase: __pool.G.phase }));
    check("corner-pocket: Esc closes the spin pad without leaving or pausing", !r.pad && p.leaves === 0, { r, leaves: p.leaves });
    await p.close();
  }

  await ctx.close();
};
