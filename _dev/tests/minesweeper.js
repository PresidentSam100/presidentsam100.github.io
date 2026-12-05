// Minesweeper: the title bar's × and the Classic / Daily / Endless tabs are
// ways out of a game too, so mid-game they ask "Leave this game?" like
// ← Games does; once you confirm, a tab still goes to its own page.
module.exports = async ({ browser, base, check, lib }) => {
  const ctx = await lib.newContext(browser);
  const settle = (p) => p.waitForTimeout(250);
  const dlg = (p) => p.evaluate(() => { const h = document.querySelector(".gs-dialog h2"); return h ? h.textContent : null; });
  // a real mouse click on the middle cell (on Endless a right-click: a flag starts the run)
  const midCell = async (p, button) => {
    const pt = await p.evaluate(() => { const c = document.querySelectorAll(".field .c"); const e = c[Math.floor(c.length / 2)]; e.scrollIntoView({ block: "center" }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await p.mouse.click(pt.x, pt.y, button ? { button } : undefined); await settle(p);
  };
  const done = async (p, g) => { check(g + ": no page errors", p.errs.length === 0, p.errs); await p.close(); };

  // ---- Classic: × asks mid-game, Esc again leaves for the games page
  let p = await lib.open(ctx, base, "games/minesweeper/");
  await midCell(p);
  await p.click(".tb-close"); await settle(p);
  const closeAsk = await dlg(p), closeHeld = p.leaves;
  await p.keyboard.press("Escape"); await settle(p);
  await lib.leftBy(p, 1);   // (counted when its request arrives: later on a busy machine)
  check("minesweeper: mid-game the title bar's × asks 'Leave this game?'; Esc leaves",
    closeAsk === "Leave this game?" && closeHeld === 0 && p.leaves === 1, { closeAsk, closeHeld, leaves: p.leaves });
  await done(p, "minesweeper ×");

  // ---- Classic: the Daily tab asks mid-game, then opens the daily board
  p = await lib.open(ctx, base, "games/minesweeper/");
  await midCell(p);
  await p.click("#navDaily"); await settle(p);
  const tabAsk = await dlg(p), tabUrl = p.url();
  await Promise.all([p.waitForURL(/\?daily$/, { timeout: 8000 }).catch(() => {}), p.keyboard.press("Escape")]);
  check("minesweeper: mid-game the Daily tab asks first; Leave opens the daily board, not the games page",
    tabAsk === "Leave this game?" && !/\?daily/.test(tabUrl) && /\?daily$/.test(p.url()) && p.leaves === 0, { tabAsk, tabUrl, url: p.url(), leaves: p.leaves });
  await p.close();

  // ---- Endless: × asks mid-run (Enter keeps playing); the Classic tab asks, then goes to Classic
  p = await lib.open(ctx, base, "games/minesweeper/endless.html");
  await midCell(p, "right");
  await p.click(".tb-close"); await settle(p);
  const eClose = await dlg(p);
  await p.keyboard.press("Enter"); await settle(p);
  const eKept = { dlg: await dlg(p), leaves: p.leaves };
  await p.click('.mode[href="./"]'); await settle(p);
  const eTab = await dlg(p);
  await Promise.all([p.waitForURL(/\/minesweeper\/$/, { timeout: 8000 }).catch(() => {}), p.keyboard.press("Escape")]);
  check("minesweeper endless: mid-run × and the Classic tab ask first; Enter keeps playing, Leave on the tab opens Classic",
    eClose === "Leave this game?" && !eKept.dlg && eKept.leaves === 0 && eTab === "Leave this game?" && /\/minesweeper\/$/.test(p.url()) && p.leaves === 0,
    { eClose, eKept, eTab, url: p.url(), leaves: p.leaves });
  await p.close();

  // ---- nothing in play: a tab goes straight to its page
  p = await lib.open(ctx, base, "games/minesweeper/");
  await Promise.all([p.waitForURL(/\?daily$/, { timeout: 8000 }).catch(() => {}), p.click("#navDaily")]);
  check("minesweeper: before the first dig the Daily tab opens at once, no box", /\?daily$/.test(p.url()) && !(await dlg(p)), p.url());
  await p.close();
  await ctx.close();

  // ---- key hints: "press N" and the Keyboard how-to show with a keyboard, not on a phone
  const { devices } = require("@playwright/test");
  // where the mines are (Classic deals them on the first dig; Endless, a live row's mine)
  const msHook = ["  syncMineMax();\n})();", "  syncMineMax();\n  window.__ms = { mines: () => Array.from(mine) };\n})();"];
  const endHook = ["  newGame();\n  requestAnimationFrame(frame);", `  window.__mse = { mine: function () {
    for (const row of rows.values()) if (isLive(row.r)) for (let c = 0; c < COLS; c++) if (row.mine[c]) return [row.r, c];
    return null;
  } };
  newGame();
  requestAnimationFrame(frame);`];
  const rules = (p) => p.evaluate(() => { const d = document.querySelector(".rules"); d.open = true; return d.innerText; });
  const status = (p) => p.evaluate(() => document.getElementById("status").innerText);
  for (const [label, opts] of [["desktop", {}], ["phone", devices["Pixel 7"]]]) {
    const keys = label === "desktop";
    const c2 = await lib.newContext(browser, opts);

    p = await lib.open(c2, base, "games/minesweeper/", { before: (pg) => lib.injectScript(pg, "games/minesweeper/game.js", [msHook]) });
    await p.click('.c[data-i="40"]'); await settle(p);
    const m = await p.evaluate(() => __ms.mines().indexOf(1));
    await p.click('.c[data-i="' + m + '"]'); await settle(p);
    const lost = await status(p), how = await rules(p);
    check("minesweeper on a " + label + ": the loss line " + (keys ? "names the N key" : "says tap 🙂, no key") + "; the Keyboard how-to " + (keys ? "shows" : "is hidden"),
      /Boom/.test(lost) && /Tap 🙂/.test(lost) && /try again/.test(lost) && /press N/.test(lost) === keys &&
        /Keyboard:/.test(how) === keys && /Touch:/.test(how), { lost, how: how.slice(-260) });
    await done(p, "minesweeper " + label + " hints");

    p = await lib.open(c2, base, "games/minesweeper/endless.html", { before: (pg) => lib.injectScript(pg, "games/minesweeper/endless.js", [endHook]) });
    const at = await p.evaluate(() => __mse.mine());
    await p.click('.c[data-r="' + at[0] + '"][data-c="' + at[1] + '"]'); await settle(p);
    const over = await status(p), ehow = await rules(p);
    check("minesweeper endless on a " + label + ": the run-over line " + (keys ? "names the N key" : "says tap 🙂, no key") + "; the Keyboard how-to " + (keys ? "shows" : "is hidden"),
      /dug a mine/.test(over) && /Tap 🙂/.test(over) && /go again/.test(over) && /press N/.test(over) === keys &&
        /Keyboard:/.test(ehow) === keys && /Touch:/.test(ehow), { over, how: ehow.slice(-260) });
    await done(p, "minesweeper endless " + label + " hints");
    await c2.close();
  }

  // ---- won X of Y: a game counts as played from its first dig, like Windows did
  const c3 = await lib.newContext(browser);
  p = await lib.open(c3, base, "games/minesweeper/", { before: (pg) => lib.injectScript(pg, "games/minesweeper/game.js", [msHook]) });
  const stats = () => p.evaluate(() => ({ s: localStorage.getItem("minesweeper_stats_beginner"), shown: document.getElementById("stats").textContent }));
  await p.click('.c[data-i="40"]'); await settle(p);
  const dug = await stats();
  await p.keyboard.press("n"); await settle(p);   // dropped mid-game
  const dropped = await stats();
  await p.click('.c[data-i="40"]'); await settle(p);
  const mine = await p.evaluate(() => __ms.mines().indexOf(1));
  await p.click('.c[data-i="' + mine + '"]'); await settle(p);
  const lostOne = await stats();
  await p.click("#face"); await settle(p);
  await p.click('.c[data-i="40"]'); await settle(p);
  // dig every safe square (a mouse press and release on each)
  await p.evaluate(() => __ms.mines().forEach((m, i) => {
    if (m) return;
    document.querySelector('.c[data-i="' + i + '"]').dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 }));
    window.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, button: 0 }));
  }));
  await settle(p);
  const wonOne = await stats();
  const face = await p.evaluate(() => document.getElementById("face").textContent);
  check("minesweeper: a game counts as played from its first dig, dropping it (N) still counts, a loss isn't counted twice, a win adds a win",
    dug.s === '{"p":1,"w":0}' && /won 0 of 1/.test(dug.shown) && dropped.s === '{"p":1,"w":0}' && lostOne.s === '{"p":2,"w":0}' &&
      face === "😎" && wonOne.s === '{"p":3,"w":1}' && /won 1 of 3/.test(wonOne.shown), { dug, dropped, lostOne, face, wonOne });

  // leaving mid-game says the game still counts
  await p.click("#face"); await settle(p);
  await p.click('.c[data-i="40"]'); await settle(p);
  await p.keyboard.press("Home"); await settle(p);
  const leaveText = await p.evaluate(() => { const d = document.querySelector(".gs-dialog p"); return d ? d.textContent : null; });
  await p.keyboard.press("Escape"); await settle(p);
  check("minesweeper: 'Leave this game?' mid-game says it still counts as played", !!leaveText && /counts as played/.test(leaveText), leaveText);
  await done(p, "minesweeper stats");

  // the Daily keeps its own record (tries), not these stats (guard)
  p = await lib.open(c3, base, "games/minesweeper/?daily");
  // (a covered square mid-board: the top-left ones sit under the fixed ← Games button)
  const daily = await p.evaluate(() => { const c = [...document.querySelectorAll(".c:not(.open)")]; return c.length ? c[Math.floor(c.length / 2)].dataset.i : null; });
  await p.click('.c[data-i="' + daily + '"]'); await settle(p);
  const dailyStats = await p.evaluate(() => Object.keys(localStorage).filter((k) => /^minesweeper_stats_/.test(k)));
  check("minesweeper daily: a dig there leaves the won-of-played stats alone (guard)", daily !== null && dailyStats.length === 0, dailyStats);
  await done(p, "minesweeper daily stats");
  await c3.close();

  // ---- the maker's name: "Sam Lu's PC", an icon on the teal desktop. On a
  // laptop and a phone on its side it sits top left like My Computer, on the
  // first screen; on an upright phone, where the windows fill the width, it
  // sits after them at the foot of the page. Either way it stands on no
  // window or corner button, inside the window's width, and it's no link or
  // button. No "made by" line, on either page. A board as wide as the window
  // sends it to the foot; a smaller one brings it back.
  {
    const icon = (pg) => pg.evaluate(() => {
      const i = document.getElementById("deskIcon");
      const made = [...document.querySelectorAll("body *")].filter((e) => !e.children.length && /made by/i.test(e.textContent)).length;
      if (!i) return { none: true, made };
      const r = i.getBoundingClientRect(), y = scrollY, W = document.documentElement.clientWidth;
      const on = [...document.querySelectorAll(".wrap > .window, .nav-back-games, .gs-corner > *")].filter((e) => {
        const q = e.getBoundingClientRect(), fixed = !e.closest(".wrap"), qt = q.top + (fixed ? 0 : y), qb = q.bottom + (fixed ? 0 : y);
        return q.width && q.left < r.right && q.right > r.left && qt < r.bottom + y && qb > r.top + y;
      }).map((e) => e.className || e.tagName);
      const last = [...document.querySelectorAll(".wrap > .window")].pop().getBoundingClientRect();
      return { made, text: i.textContent.replace(/\s+/g, " ").trim(), desk: i.classList.contains("on-desk"), on, inside: r.left >= 0 && r.right <= W,
        first: r.bottom + y <= innerHeight, after: r.top >= last.bottom - 1, plain: i.tagName === "DIV" && !i.closest("a, button") && !i.getAttribute("role") && getComputedStyle(i).cursor === "default" };
    });
    const bad = {};
    for (const [label, opts, kind] of [["1280x900", { viewport: { width: 1280, height: 900 } }, "desk"], ["1366x657", { viewport: { width: 1366, height: 657 } }, "desk"],
      ["1280x600", { viewport: { width: 1280, height: 600 } }, "desk"], ["390x664", Object.assign({}, devices["iPhone 13"], { viewport: { width: 390, height: 664 } }), "foot"],
      ["320x568", Object.assign({}, devices["iPhone 13"], { viewport: { width: 320, height: 568 } }), "foot"], ["664x390", Object.assign({}, devices["iPhone 13"], { viewport: { width: 664, height: 390 } }), "desk"]]) {
      const c4 = await lib.newContext(browser, opts);
      for (const pageName of ["", "endless.html"]) {
        const q = await lib.open(c4, base, "games/minesweeper/" + pageName);
        await q.waitForTimeout(150);
        const m = await icon(q);
        const ok = !m.none && !m.made && m.text === "Sam Lu's PC" && m.plain && m.inside && !m.on.length &&
          (kind === "desk" ? m.desk && m.first : !m.desk && m.after);
        if (!ok) bad[(pageName || "classic") + " " + label] = m;
        check("minesweeper (desktop icon, " + (pageName || "classic") + " " + label + "): no page errors", q.errs.length === 0, q.errs);
        await q.close();
      }
      await c4.close();
    }
    check("minesweeper: \"Sam Lu's PC\" is an icon on the desktop (top left on laptops and a phone on its side, on the first screen; after the windows on an upright phone), on no window or corner button, no link; no \"made by\" line (Classic and Endless)",
      Object.keys(bad).length === 0, bad);
    // (a board as wide as a 1024 px window: the icon to the foot, and back on Beginner)
    const c5 = await lib.newContext(browser, { viewport: { width: 1024, height: 768 } });
    const q = await lib.open(c5, base, "games/minesweeper/");
    await q.click('[data-level="custom"]'); await q.fill("#cw", "40"); await q.fill("#ch", "30"); await q.fill("#cm", "99"); await q.click("#customForm button[type=submit]"); await q.waitForTimeout(300);
    const wide = await icon(q);
    await q.click('[data-level="beginner"]'); await q.waitForTimeout(300);
    const narrow = await icon(q);
    check("minesweeper: a 40 x 30 board at 1024 px sends the desktop icon after the windows, clear of them; Beginner brings it back top left",
      !wide.none && !wide.desk && wide.after && !wide.on.length && narrow.desk && !narrow.on.length, { wide, narrow });
    check("minesweeper (desktop icon, wide board): no page errors", q.errs.length === 0, q.errs);
    await q.close(); await c5.close();
  }

  await screensaver({ browser, base, check, lib });
};

// ---- the screensaver left running on the desktop: two figures of thin lines
// (five and four sides) and their echoes, under the windows, taking no
// clicks, adding no scroll, there (and showing) with Visual FX on and off,
// on Classic at every size and on Endless. With FX on they drift and change
// shape; a paused game holds them where they are (Classic and Endless) and
// they move again after; turned off on the way they stop where they are
// (their own clocks kept, never sent back); with FX off from the start they
// lie still.
async function screensaver({ browser, base, check, lib }) {
  const { devices } = require("@playwright/test");
  const fxAt = (off) => ({ before: (pg) => pg.addInitScript((off) => { try { localStorage.setItem("reduceMotion:minesweeper", off ? "1" : "0"); } catch (e) {} }, off) });
  const look = (q) => q.evaluate(() => {
    const s = document.getElementById("saver");
    if (!s) return { missing: true };
    const cs = getComputedStyle(s), M = [...s.querySelectorAll("b")], E = [...s.querySelectorAll("b > i")];
    const A = M.concat(E).map((e) => e.getAnimations()[0]).filter(Boolean);
    const lit = E.filter((e) => { const c = getComputedStyle(e).backgroundColor; return c.startsWith("rgba(") && !c.endsWith(", 0)"); }).length;
    return {
      movers: M.length, edges: E.length, lit, fixed: cs.position, z: cs.zIndex, events: cs.pointerEvents,
      t: A[0] ? A[0].currentTime : null, poses: M.map((e) => getComputedStyle(e).translate).concat(E.map((e) => getComputedStyle(e).transform)),
      anims: A.length, playing: A.filter((x) => x.playState === "running").length, held: document.body.classList.contains("ms-held")
    };
  });
  const changed = (a, b) => a.poses.filter((x, k) => x !== b.poses[k]).length;
  const moves = async (q) => {
    const a = await look(q);
    await q.waitForFunction((t) => { const i = document.querySelector("#saver b"), x = i && i.getAnimations()[0]; return !!x && x.currentTime > t + 400; }, a.t || 0, { timeout: 6000, polling: 100 }).catch(() => {});
    const b = await look(q);
    return { a: a.t, b: b.t, changed: a.missing ? 0 : changed(a, b), playing: b.playing, anims: b.anims, moved: !a.missing && b.t > a.t + 400 && changed(a, b) > 20 && b.playing === b.anims && b.anims === 55 };
  };
  const still = async (q) => {
    await q.waitForFunction(() => [...document.querySelectorAll("#saver b, #saver i")].every((e) => e.getAnimations().every((x) => x.playState !== "running" && !x.pending)), null, { timeout: 5000 }).catch(() => {});
    const a = await look(q); await q.waitForTimeout(700); const b = await look(q);
    return { a: a.t, b: b.t, changed: a.missing ? -1 : changed(a, b), playing: b.playing, still: !a.missing && a.t === b.t && changed(a, b) === 0 && b.playing === 0 && b.anims === 55 };
  };
  const sizes = [["1280x900", {}], ["1366x657", { viewport: { width: 1366, height: 657 } }], ["1280x600", { viewport: { width: 1280, height: 600 } }],
    ["1707x890 at 1.5x", { viewport: { width: 1707, height: 890 }, deviceScaleFactor: 1.5 }], ["Pixel 7", devices["Pixel 7"]],
    ["phone 320x568", { viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true }], ["sideways 844x390", { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true }]];
  for (const [page, at] of [["", sizes], ["endless.html", [sizes[0], sizes[4]]]]) {
    for (const [label, opts] of at) {
      const c = await lib.newContext(browser, opts);
      const seen = {};
      for (const off of [false, true]) {
        const q = await lib.open(c, base, "games/minesweeper/" + page, fxAt(off));
        const r = await look(q);
        const sh = await q.evaluate(() => { const s = document.getElementById("saver"); if (!s) return null; const a = document.documentElement.scrollHeight, w = document.documentElement.scrollWidth; s.style.display = "none"; const b = document.documentElement.scrollHeight, v = document.documentElement.scrollWidth; s.style.display = ""; return a === b && w === v; });
        // (showing: the desktop with it differs from the desktop without it; FX off, so nothing else moves)
        let shows = null;
        if (off && !r.missing) {
          const a = await q.screenshot();
          await q.evaluate(() => { document.getElementById("saver").style.visibility = "hidden"; });
          const b = await q.screenshot();
          await q.evaluate(() => { document.getElementById("saver").style.visibility = ""; });
          shows = !a.equals(b);
        }
        seen[off ? "off" : "on"] = { movers: r.movers, edges: r.edges, lit: r.lit, fixed: r.fixed, z: r.z, events: r.events, noScroll: sh, shows, errs: q.errs.length };
        await q.close();
      }
      const ok = (r) => r.movers === 10 && r.edges === 45 && r.lit === 45 && r.fixed === "fixed" && r.z === "-1" && r.events === "none" && r.noScroll === true && r.errs === 0;
      check("minesweeper" + (page ? " endless" : "") + ", " + label + ": the screensaver (two figures and their echoes) lies on the desktop under the windows, taking no clicks, adding no scroll, with Visual FX on and off",
        ok(seen.on) && ok(seen.off) && seen.off.shows === true, seen);
      await c.close();
    }
  }
  const sc = await lib.newContext(browser);
  // Classic: a game begun by a dig; Endless: a run begun by a flag
  for (const [page, start] of [["", async (q) => { await q.click('.c[data-i="40"]'); }], ["endless.html", async (q) => {
    const pt = await q.evaluate(() => { const c = document.querySelectorAll(".field .c"), e = c[Math.floor(c.length / 2)]; e.scrollIntoView({ block: "center" }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await q.mouse.click(pt.x, pt.y, { button: "right" });
  }]]) {
    const q = await lib.open(sc, base, "games/minesweeper/" + page, fxAt(false));
    const onMenu = await moves(q);
    await start(q);
    await q.waitForTimeout(200);
    await q.keyboard.press("p");
    await q.waitForFunction(() => document.body.classList.contains("ms-held"), null, { timeout: 5000 }).catch(() => {});
    const held = await still(q);
    const card = await q.evaluate(() => { const c = document.querySelector(".gs-pause"); return !!c && !c.hidden; });
    await q.keyboard.press("p");
    await q.waitForFunction(() => !document.body.classList.contains("ms-held"), null, { timeout: 5000 }).catch(() => {});
    const again = await moves(q);
    check("minesweeper" + (page ? " endless" : "") + ", Visual FX on: the screensaver drifts and changes shape; a paused game holds it where it is, and it moves again after",
      onMenu.moved && card && held.still && again.moved, { onMenu, card, held, again });
    if (!page) {
      // FX turned off on the way: judged by its own clock, read in the same
      // moment the switch is pressed (a busy machine may let it move on a
      // little before the pause lands, but never back)
      const before = await q.evaluate(() => { const i = document.querySelector("#saver b"), a = i && i.getAnimations()[0]; const t = a ? a.currentTime : null; document.querySelector(".rm-toggle").click(); return t; });
      const stopped = await still(q);
      await q.evaluate(() => document.querySelector(".rm-toggle").click());
      const on = await moves(q);
      check("minesweeper, Visual FX turned off on the way: the screensaver stops where it is, no jump; on again it moves on",
        before > 300 && stopped.b >= before && stopped.b < before + 3000 && stopped.still && on.moved, { before, stopped, on });
    }
    check("minesweeper" + (page ? " endless" : "") + " (screensaver): no page errors", q.errs.length === 0, q.errs);
    await q.close();
  }
  for (const page of ["", "endless.html"]) {
    const q = await lib.open(sc, base, "games/minesweeper/" + page, fxAt(true));
    const off = await still(q);
    check("minesweeper" + (page ? " endless" : "") + ", Visual FX off: the screensaver lies still where it starts", off.still && off.b === 0, off);
    await q.close();
  }
  await sc.close();
}
