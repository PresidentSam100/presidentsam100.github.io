// Darkroom: a flawless print in the gallery is only replaced by a better
// flawless one (a faster fogged replay doesn't take its place); the share
// fallback box goes away with the win card, and "Copied!" turns back into
// "Share".
const HOOK = ["    apply: apply,", "    apply: apply,\n    setMs: function (v) { cur.ms = v; },"];

module.exports = async ({ browser, base, check, lib }) => {
  const ctx = await lib.newContext(browser);
  const before = (pg) => lib.injectScript(pg, "games/darkroom/game.js", [HOOK]);
  let p = await lib.open(ctx, base, "games/darkroom/", { before });
  const album = () => p.evaluate(() => JSON.parse(localStorage.getItem("darkroom_album") || "{}").plus || null);
  // develop "plus" with the clock at `ms`, fogging one wrong cell first if asked
  const develop = (ms, fog) => p.evaluate(([ms, fog]) => {
    Darkroom.open("plus");
    if (fog) { const art = Darkroom.art(); for (let y = 0; y < art.length; y++) { const x = art[y].indexOf("."); if (x >= 0) { Darkroom.apply(x, y, "fill"); break; } } }
    Darkroom.setMs(ms);
    Darkroom.solveNow();
  }, [ms, fog]);

  await develop(300000, false);
  const a0 = await album();
  await develop(60000, true);
  const a1 = await album();
  await develop(200000, false);
  const a2 = await album();
  check("darkroom: a faster fogged replay keeps the flawless print; a faster flawless one replaces it",
    a0 && a0.fog === 0 && a0.ms === 300000 && a1.fog === 0 && a1.ms === 300000 && a2.fog === 0 && a2.ms === 200000, { a0, a1, a2 });
  await p.close();

  // the daily's Share: the clipboard refuses, then allows
  p = await lib.open(ctx, base, "games/darkroom/", { before: async (pg) => {
    await before(pg);
    await pg.addInitScript(() => {
      window.__clip = "deny";
      Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: () => window.__clip === "deny" ? Promise.reject(new Error("denied")) : Promise.resolve() } });
    });
  } });
  const daily = async () => {
    await p.evaluate(() => { Darkroom.openDaily(); Darkroom.solveNow(); });
    await p.waitForFunction(() => !document.getElementById("win").hidden, null, { timeout: 5000 });
  };
  await daily();
  await p.click("#win-share"); await p.waitForTimeout(150);
  const shown = await p.evaluate(() => !document.getElementById("share-out").hidden);
  await p.click("#win-menu"); await p.waitForTimeout(100);
  const gone = await p.evaluate(() => document.getElementById("share-out").hidden);
  check("darkroom: the share fallback box shows when the clipboard refuses, and goes with the win card", shown && gone, { shown, gone });
  await p.evaluate(() => { window.__clip = "allow"; });
  await daily();
  await p.click("#win-share"); await p.waitForTimeout(150);
  const said = await p.evaluate(() => document.getElementById("win-share").textContent);
  await p.waitForTimeout(1600);
  const back = await p.evaluate(() => document.getElementById("win-share").textContent);
  check("darkroom: Share says Copied!, then Share again", said === "Copied!" && back === "Share", { said, back });
  check("darkroom: no page errors", p.errs.length === 0, p.errs);
  await p.close();
  await ctx.close();

  // the tool buttons' 1 / 2 keycaps show on a desktop and hide on a touch-only phone
  const { devices } = require("@playwright/test");
  for (const [label, opts] of [["desktop", {}], ["phone", devices["Pixel 7"]]]) {
    const c2 = await lib.newContext(browser, opts);
    const q = await lib.open(c2, base, "games/darkroom/");
    await q.evaluate(() => Darkroom.open("plus"));
    const odd = await q.evaluate((phone) => [...document.querySelectorAll(".toolset button kbd")].filter((k) => {
      const w = k.closest(".gs-keys");
      return !w || !k.closest("button").contains(w) || (getComputedStyle(w).display === "none") !== phone;
    }).map((k) => k.closest("button").id + ":" + k.textContent), label === "phone");
    check("darkroom, " + label + ": the tool buttons' keycaps " + (label === "phone" ? "are hidden" : "show"), odd.length === 0, odd);
    // the how-to on the menu: its keys go on a phone, the rest of it stays
    await q.evaluate(() => Darkroom.toMenu());
    const how = await q.evaluate((phone) => {
      const h = document.querySelector(".how"), ks = [...h.querySelectorAll("kbd")];
      return { keys: ks.length, odd: ks.filter((k) => { const w = k.closest(".gs-keys"); return !w || (getComputedStyle(w).display === "none") !== phone; }).map((k) => k.textContent),
        text: h.innerText.replace(/\s+/g, " ") };
    }, label === "phone");
    check("darkroom, " + label + ": the how-to's keys " + (label === "phone" ? "are hidden" : "show") + ", the rest reads on",
      how.keys === 10 && how.odd.length === 0 && /switch with the button/i.test(how.text) && /fogs the print/.test(how.text) && /Keys:/.test(how.text) === (label !== "phone"), how);
    await q.close();
    await c2.close();
  }

  // ---- R / ↺ on a print with work on it asks "Start over?", the clock stopped under the box
  const c3 = await lib.newContext(browser);
  p = await lib.open(c3, base, "games/darkroom/");
  const st = () => p.evaluate(() => Darkroom.state());
  const box = () => p.evaluate(() => { const d = document.querySelector(".gs-dialog"); return d && { title: d.querySelector("h2").textContent, text: (d.querySelector("p") || {}).textContent, buttons: [...d.querySelectorAll("button")].map((b) => b.textContent) }; });
  await p.evaluate(() => { Darkroom.open("plus"); const art = Darkroom.art(); for (let y = 0; y < art.length; y++) { const x = art[y].indexOf("#"); if (x >= 0) { Darkroom.apply(x, y, "fill"); break; } } });
  await p.waitForTimeout(300);
  await p.keyboard.press("r"); await p.waitForTimeout(250);
  const asked = await box(), s0 = await st();
  await p.waitForTimeout(700);
  const s1 = await st();
  await p.keyboard.press("x"); await p.waitForTimeout(250);   // (any key but Enter keeps playing)
  const kept = { box: await box(), s: await st() };
  await p.waitForTimeout(400);
  const ticking = (await st()).ms > kept.s.ms;
  const restartBtn = () => p.evaluate(() => document.getElementById("hud-restart").click());
  await restartBtn(); await p.waitForTimeout(250);
  const asked2 = await box();
  await p.keyboard.press("Enter"); await p.waitForTimeout(250);
  const wiped = { box: await box(), s: await st() };
  check("darkroom: R on a print with a fill asks 'Start over?' with the clock stopped; Keep playing (any key but Enter) keeps it, ↺ then Start over wipes it",
    !!asked && asked.title === "Start over?" && /fills/.test(asked.text) && asked.buttons.some((b) => /Start over/.test(b)) && asked.buttons.some((b) => /Keep playing/.test(b)) &&
      s0.paused && s1.ms === s0.ms && s1.filled === 1 &&
      !kept.box && !kept.s.paused && kept.s.filled === 1 && ticking &&
      !!asked2 && !wiped.box && !wiped.s.paused && wiped.s.filled === 0 && !/[12]/.test(wiped.s.cells) && wiped.s.ms < 1000,
    { asked, s0, s1, kept, ticking, asked2, wiped });

  // ...a blank print, or a finished one, starts over at once (guards)
  await p.keyboard.press("r"); await p.waitForTimeout(250);
  const blank = { box: await box(), s: await st() };
  await p.evaluate(() => Darkroom.solveNow());
  await restartBtn(); await p.waitForTimeout(250);
  const solved = { box: await box(), s: await st() };
  check("darkroom: R on a blank print and ↺ on a finished one start over at once, no box",
    !blank.box && blank.s.screen === "puzzle" && !blank.s.paused && !solved.box && !solved.s.won && solved.s.filled === 0, { blank, solved });
  check("darkroom: no page errors (start over)", p.errs.length === 0, p.errs);
  await p.close();

  // ---- Esc in the gallery goes back to the darkroom; on the menu it leaves, as ever
  p = await lib.open(c3, base, "games/darkroom/");
  await p.click("#to-gallery"); await p.waitForTimeout(100);
  const g0 = (await st()).screen;
  await p.keyboard.press("Escape"); await p.waitForTimeout(300);
  const g1 = { screen: (await st()).screen, leaves: p.leaves };
  await p.keyboard.press("Escape"); await p.waitForTimeout(300);
  await lib.leftBy(p, 1);   // (counted when its request arrives: later on a busy machine)
  check("darkroom: Esc in the gallery goes back to the darkroom (doesn't leave); Esc there leaves",
    g0 === "gallery" && g1.screen === "menu" && g1.leaves === 0 && p.leaves === 1, { g0, g1, leaves: p.leaves });

  // ---- the keys are written down: the how-to names Space and R too, and ↺ shows its R
  const keys = await p.evaluate(() => {
    const how = document.querySelector(".how"), r = document.getElementById("hud-restart"), cap = r.querySelector(".gs-keys kbd");
    return { how: [...how.querySelectorAll(".gs-keys kbd")].map((k) => k.textContent), text: how.textContent.replace(/\s+/g, " "),
      cap: cap && cap.textContent, title: r.title };
  });
  check("darkroom: the how-to names every key (Space develops, R starts over), and ↺ shows R as a keycap with a tooltip",
    ["Z", "Space", "X", "R"].every((k) => keys.how.includes(k)) && /Space develop/.test(keys.text) && /R start over/.test(keys.text) &&
      keys.cap === "R" && /\bR\b/.test(keys.title), keys);
  check("darkroom: no page errors (keys)", p.errs.length === 0, p.errs);
  await p.close();

  // ---- the win card: Backspace goes back to the darkroom, as its menu button does; Esc still leaves
  p = await lib.open(c3, base, "games/darkroom/");
  const won = async () => {
    await p.evaluate(() => { Darkroom.open("plus"); Darkroom.solveNow(); });
    await p.waitForFunction(() => !document.getElementById("win").hidden, null, { timeout: 5000 });
  };
  await won();
  await p.keyboard.press("Backspace"); await p.waitForTimeout(250);
  const w1 = { screen: (await st()).screen, card: await p.evaluate(() => !document.getElementById("win").hidden), leaves: p.leaves };
  await won();
  await p.keyboard.press("Escape"); await p.waitForTimeout(300);
  await lib.leftBy(p, 1);   // (counted when its request arrives: later on a busy machine)
  check("darkroom: Backspace on the win card goes back to the darkroom menu; Esc there leaves for the games page",
    w1.screen === "menu" && !w1.card && w1.leaves === 0 && p.leaves === 1, { w1, leaves: p.leaves });
  check("darkroom: no page errors (win card)", p.errs.length === 0, p.errs);
  await p.close();
  await c3.close();

  // the box of photo paper on the bench, SAM LU PHOTO PAPER · GLOSSY on its
  // lid: at the room's bottom left on the screen, readable, taking no clicks,
  // clear of the toolbar, the easel and the corner buttons (and on the menu,
  // where the page scrolls, of the menu's stretch of the width); on every
  // puzzle screen with room for it (left away on the two shortest phones)
  {
    const sizes = [
      ["1280x900", { viewport: { width: 1280, height: 900 } }, true], ["1366x657", { viewport: { width: 1366, height: 657 } }, true],
      ["1280x600", { viewport: { width: 1280, height: 600 } }, true], ["800x600", { viewport: { width: 800, height: 600 } }, true],
      ["Pixel 7", devices["Pixel 7"], true], ["320x568", { viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true }, true],
      ["375x553", { viewport: { width: 375, height: 553 }, isMobile: true, hasTouch: true }, false], ["360x560", { viewport: { width: 360, height: 560 }, isMobile: true, hasTouch: true }, false],
      ["sideways", { viewport: { width: 915, height: 412 }, isMobile: true, hasTouch: true }, true],
    ];
    const look = (q) => q.evaluate(() => {
      const box = document.getElementById("paperbox");
      if (!box) return { exists: false };
      const R = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; };
      const meet = (a, z) => a.l < z.r && z.l < a.r && a.t < z.b && z.t < a.b;
      const vw = document.documentElement.clientWidth, vh = innerHeight, sh = document.documentElement.scrollHeight;
      if (box.hidden || !box.offsetWidth) return { exists: true, shown: false, sh, vh };
      const b = R(box);
      const content = ["menu", "gallery", "hud", "easel"].map((id) => document.getElementById(id)).filter((e) => !e.hidden && e.offsetWidth > 0).map(R);
      const corners = [...document.querySelectorAll("body > *")].filter((e) => e !== box && e.offsetWidth > 0 && getComputedStyle(e).position === "fixed" && e.getBoundingClientRect().top < 90).map(R);
      const scrolls = sh > vh + 1;
      return { exists: true, shown: true, b, vw, vh, sh,
        text: box.textContent.replace(/\s+/g, " ").trim(), small: parseFloat(getComputedStyle(box.querySelector(".lbl span")).fontSize),
        clicks: getComputedStyle(box).pointerEvents,
        hits: content.filter((o) => scrolls ? (b.l < o.r && o.l < b.r) : meet(b, o)).length + corners.filter((o) => meet(b, o)).length };
    });
    const good = (s) => s.text === "SAM LU PHOTO PAPER · GLOSSY" && s.small >= 9 && s.clicks === "none" && s.hits === 0 &&
      s.b.l >= 0 && s.b.r <= s.vw && s.b.t >= 0 && s.b.b <= s.vh;
    for (const [name, opt, needed] of sizes) {
      const c = await lib.newContext(browser, opt);
      const q = await lib.open(c, base, "games/darkroom/");
      const menu = await look(q);
      await q.evaluate(() => Darkroom.openDaily()); await q.waitForTimeout(250);
      const play = await look(q);
      const ok = menu.exists && (!menu.shown || good(menu)) && play.exists && (play.shown ? good(play) && play.sh <= play.vh : !needed) && (!needed || play.shown);
      check("darkroom, " + name + ": a box of photo paper on the bench reads SAM LU PHOTO PAPER · GLOSSY, at the room's bottom left, clear of the menu, toolbar, easel and corner buttons, taking no clicks" + (needed ? "" : " (or left away)"), ok, { menu, play });
      await c.close();
    }
  }

  // ---- the safelight breathes: its glow over the room, a layer of its own
  // under everything (taking no clicks, adding no scroll, never counted among
  // the corner buttons, so the paper box keeps its place), slowly brightens
  // and dims, the lamp's face and halo with it; and the prints in the gallery
  // sway a little on their wire, which stays level. With Visual FX on it
  // breathes, on the menu and on a print; a paused print holds it where it
  // is, and it breathes again on resume (and after the pause card's Menu);
  // turned off on the way it stops where it is (its own clock kept, never
  // sent back); with FX off from the start it holds still, halfway up.
  {
    const touch = (w, h) => ({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
    const fxAt = (off) => ({ before: (pg) => pg.addInitScript((off) => { try { localStorage.setItem("reduceMotion:darkroom", off ? "1" : "0"); } catch (e) {} }, off) });
    // the glow's look, and its breath by its own clock (and the lamp's, which keeps step)
    const look = (q) => q.evaluate(() => {
      const g = document.querySelector(".room-glow");
      if (!g) return { missing: true };
      const cs = getComputedStyle(g), a = g.getAnimations().find((x) => x.animationName === "dr-breathe");
      const lamp = document.getAnimations().find((x) => x.animationName === "dr-breathe" && x.effect && x.effect.pseudoElement === "::after" && x.effect.target === document.querySelector(".safelight"));
      return { fixed: cs.position, z: cs.zIndex, events: cs.pointerEvents, painted: cs.backgroundImage.startsWith("radial-gradient"), iso: getComputedStyle(document.body).isolation,
        t: a ? a.currentTime : null, o: +(+cs.opacity).toFixed(4), lampT: lamp ? lamp.currentTime : null, lampOn: !!lamp,
        playing: document.getAnimations().filter((x) => x.animationName === "dr-breathe" && x.playState === "running").length };
    });
    const after = (q, t) => q.waitForFunction((t) => { const g = document.querySelector(".room-glow"), x = g && g.getAnimations()[0]; return !!x && x.currentTime > t + 600; }, t || 0, { timeout: 6000, polling: 100 }).catch(() => {});
    // (three looks apart, so a turn at the top or the bottom of a breath can't hide it)
    const moves = async (q) => {
      const a = await look(q); await after(q, a.t);
      const b = await look(q); await after(q, b.t);
      const c = await look(q);
      return { a: { t: a.t, o: a.o }, b: { t: b.t, o: b.o }, c: { t: c.t, o: c.o, lampT: c.lampT }, playing: c.playing,
        moved: !a.missing && c.t > b.t + 600 && b.t > a.t + 600 && new Set([a.o, b.o, c.o]).size > 1 && c.playing === 2 && Math.abs(c.lampT - c.t) < 300 };
    };
    const still = async (q) => {
      await q.waitForFunction(() => document.getAnimations().filter((x) => x.animationName === "dr-breathe").every((x) => x.playState !== "running" && !x.pending), null, { timeout: 5000 }).catch(() => {});
      const a = await look(q); await q.waitForTimeout(700); const b = await look(q);
      return { a: { t: a.t, o: a.o }, b: { t: b.t, o: b.o }, still: !a.missing && a.t === b.t && a.o === b.o && b.playing === 0 && b.lampOn };
    };
    for (const [label, opts] of [["1280x900", {}], ["1366x657", { viewport: { width: 1366, height: 657 } }], ["1280x600", { viewport: { width: 1280, height: 600 } }],
      ["1707x890", { viewport: { width: 1707, height: 890 }, deviceScaleFactor: 1.5 }], ["Pixel 7", devices["Pixel 7"]], ["phone 320x568", touch(320, 568)], ["sideways 844x390", touch(844, 390)]]) {
      const c = await lib.newContext(browser, opts);
      const seen = {};
      for (const off of [false, true]) {
        const q = await lib.open(c, base, "games/darkroom/", fxAt(off));
        const r = await look(q);
        // (nothing to scroll that wasn't there without it; a press lands on the page, never the glow)
        const sh = await q.evaluate(() => { const g = document.querySelector(".room-glow"); if (!g) return null; const a = document.documentElement.scrollHeight, w = document.documentElement.scrollWidth; g.style.display = "none"; const b = document.documentElement.scrollHeight, v = document.documentElement.scrollWidth; g.style.display = ""; return a === b && w === v; });
        const hit = await q.evaluate(() => { const g = document.querySelector(".room-glow"); return [[0.5, 0.5], [0.05, 0.6], [0.95, 0.3]].every(([x, y]) => { const e = document.elementFromPoint(innerWidth * x, innerHeight * y); return !!e && !(g && g.contains(e)); }); });
        await q.evaluate(() => Darkroom.openDaily()); await q.waitForTimeout(200);
        const box = await q.evaluate(() => { const b = document.getElementById("paperbox"); return !b.hidden && b.offsetWidth > 0; });
        seen[off ? "off" : "on"] = Object.assign(r, { noScroll: sh, through: hit, box, errs: q.errs.length });
        await q.close();
      }
      const ok = (r) => !r.missing && r.fixed === "fixed" && r.z === "-1" && r.events === "none" && r.painted && r.iso === "isolate" && r.lampOn && r.noScroll === true && r.through && r.errs === 0;
      // (on a laptop the paper box is set down beside a print; a phone's room is its own check above)
      const boxOk = /^1\d{3}x/.test(label) ? seen.on.box && seen.off.box : true;
      check("darkroom, " + label + ": the safelight's glow lies over the room under everything, taking no clicks, adding no scroll, the paper box still set down on the bench, with Visual FX on and off",
        ok(seen.on) && ok(seen.off) && boxOk, seen);
      await c.close();
    }
    const sc = await lib.newContext(browser);
    let q = await lib.open(sc, base, "games/darkroom/", fxAt(false));
    const onMenu = await moves(q);
    await q.evaluate(() => Darkroom.open("plus")); await q.waitForTimeout(150);
    const onPrint = await moves(q);
    await q.keyboard.press("p");
    await q.waitForFunction(() => document.body.classList.contains("dr-held"), null, { timeout: 5000 }).catch(() => {});
    const held = await still(q);
    const pausedNow = await q.evaluate(() => Darkroom.state().paused);
    await q.keyboard.press("p");
    await q.waitForFunction(() => !document.body.classList.contains("dr-held"), null, { timeout: 5000 }).catch(() => {});
    const again = await moves(q);
    // (and leaving a paused print by the card's Menu lets it breathe on the menu)
    await q.keyboard.press("p");
    await q.waitForFunction(() => Darkroom.state().paused, null, { timeout: 5000 }).catch(() => {});
    await q.evaluate(() => { const b = [...document.querySelectorAll(".gs-pause button")].find((x) => /menu/i.test(x.textContent)); if (b) b.click(); });
    await q.waitForFunction(() => Darkroom.state().screen === "menu", null, { timeout: 5000 }).catch(() => {});
    const menuAfter = await moves(q);
    check("darkroom, Visual FX on: the safelight's glow brightens and dims, the lamp with it, on the menu and on a print; a paused print holds it where it is, and it breathes again on resume and after the pause card's Menu",
      onMenu.moved && onPrint.moved && pausedNow && held.still && again.moved && menuAfter.moved, { onMenu, onPrint, pausedNow, held, again, menuAfter });
    // FX turned off on the way: judged by the glow's own clock, read in the
    // same moment the switch is pressed (a busy machine may let it breathe on
    // a little before the pause lands, but never back)
    const before = await q.evaluate(() => { const a = document.querySelector(".room-glow").getAnimations()[0]; const t = a ? a.currentTime : null; document.querySelector(".rm-toggle").click(); return t; });
    const stopped = await still(q);
    await q.evaluate(() => document.querySelector(".rm-toggle").click());
    const on = await moves(q);
    check("darkroom, Visual FX turned off on the way: the safelight's glow stops where it is, no jump; on again it breathes on",
      before > 300 && stopped.b.t >= before && stopped.b.t < before + 3000 && stopped.still && on.moved, { before, stopped, on });
    check("darkroom (safelight): no page errors", q.errs.length === 0, q.errs);
    await q.close();
    q = await lib.open(sc, base, "games/darkroom/", fxAt(true));
    const off = await still(q);
    check("darkroom, Visual FX off: the safelight's glow holds still, halfway up", off.still && off.b.t === 0 && off.b.o > 0.4 && off.b.o < 0.7, off);
    await q.close();

    // the gallery's prints sway from a level wire (FX on), and hang still (FX off)
    const gallery = async (off) => {
      const g = await lib.open(sc, base, "games/darkroom/", fxAt(off));
      await g.evaluate(() => { window.DarkroomPuzzles[0].puzzles.slice(0, 4).forEach((p) => { Darkroom.open(p.id); Darkroom.solveNow(); }); Darkroom.toGallery(); });
      const tilt = () => g.evaluate(() => [...document.querySelectorAll("#wires .print")].map((p) => {
        const s = p.querySelector(".sheet"), a = s && s.getAnimations().find((x) => x.animationName === "dr-sway");
        return { rot: s ? getComputedStyle(s).rotate : null, t: a ? a.currentTime : null, wire: getComputedStyle(p).transform, img: !!(s && s.querySelector("canvas") && s.querySelector("figcaption")) };
      }));
      await g.waitForTimeout(200);
      const a = await tilt(); await g.waitForTimeout(900); const b = await tilt();
      const errs = g.errs.length;
      await g.close();
      return { a, b, errs };
    };
    const gOn = await gallery(false), gOff = await gallery(true);
    const level = (r) => r.a.length >= 4 && r.a.every((x) => x.wire === "none" && x.img) && r.errs === 0;
    check("darkroom, the gallery: each print hangs from a level wire and, with Visual FX on, sways a little on its pin; with FX off it hangs still",
      level(gOn) && level(gOff) && gOn.b.every((x, i) => x.t > gOn.a[i].t + 400 && x.rot !== gOn.a[i].rot) && gOff.b.every((x, i) => x.t === gOff.a[i].t && x.rot === gOff.a[i].rot),
      { on: gOn, off: gOff });
    await sc.close();
  }
};
