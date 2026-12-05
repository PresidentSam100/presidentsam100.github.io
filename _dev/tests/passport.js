// Passport's keyboard: S shares, M / V and [ / ] reach the corner buttons (but
// not while typing an answer), Backspace goes back to Passport's menu, Esc
// leaves for the games page (asking first mid-run, the run paused under the
// box), the ⏸ button pauses any run (a tour and a Visa Run as well as a dash,
// the flag and its question hidden), and a typed run that ends leaves the
// keys working. Enter on a focused
// button is that button's own press: a mode is picked, Modes goes to the modes.
module.exports = async ({ browser, base, check, lib }) => {
  const ctx = await lib.newContext(browser, { permissions: ["clipboard-read", "clipboard-write"] });
  const st = (p) => p.evaluate(() => ({ m: MUTE_ON(), f: RM_ON() }));

  let p = await lib.open(ctx, base, "games/passport/");
  const lab = await p.evaluate(() => ({
    keys: [...document.querySelectorAll("#menu p, #menu .keys")].map((e) => e.textContent).filter((t) => /sound|visual FX|Esc\b/i.test(t)).join(" | "),
    mt: document.querySelector(".mute-toggle").title, mk: document.querySelector(".mute-toggle").getAttribute("aria-keyshortcuts"),
    ft: document.querySelector(".rm-toggle").title, fk: document.querySelector(".rm-toggle").getAttribute("aria-keyshortcuts"),
    bt: document.querySelector(".nav-back-games").title,
  }));
  check("passport: the menu has no line of keys for sound, Visual FX or Esc; the corner buttons name them, as in the other games",
    lab.keys === "" && /M or \[$/.test(lab.mt) && lab.mk === "M [" && /V or \]$/.test(lab.ft) && lab.fk === "V ]" && /Esc/.test(lab.bt), lab);

  const m0 = await st(p); await p.keyboard.press("m"); const m1 = await st(p); await p.keyboard.press("M"); const m2 = await st(p);
  await p.keyboard.press("v"); const m3 = await st(p); await p.keyboard.press("v");
  check("passport menu: M toggles sound, V toggles FX", m1.m === !m0.m && m2.m === m0.m && m3.f === !m0.f, { m0, m1, m2, m3 });

  await p.click(".mute-toggle");
  const clickedMute = (await st(p)).m;
  await p.keyboard.press("Enter");
  const started = await p.evaluate(() => ({ s: Passport.state(), m: MUTE_ON() }));
  check("passport: Enter after clicking the sound button starts the run without re-toggling it", started.s === "ask" && started.m === clickedMute, started);
  await p.click(".mute-toggle");
  await p.keyboard.press("Backspace");
  check("passport: Backspace mid-tour returns to the menu (and doesn't leave)", (await p.evaluate(() => Passport.state())) === "menu" && p.leaves === 0, p.leaves);

  // typed mode: letters belong to the answer, [ still mutes
  await p.keyboard.press("y"); await p.keyboard.press("Enter");
  await p.waitForFunction(() => document.activeElement && document.activeElement.id === "answer");
  const t0 = await st(p);
  await p.keyboard.type("mvsMVS");
  const t1 = await p.evaluate(() => ({ m: MUTE_ON(), f: RM_ON(), v: document.getElementById("answer").value }));
  await p.keyboard.press("BracketLeft");
  const t2 = await p.evaluate(() => ({ m: MUTE_ON(), v: document.getElementById("answer").value }));
  await p.keyboard.press("BracketLeft");
  check("passport typed: letters go in the answer, [ mutes without typing", t1.m === t0.m && t1.f === t0.f && t1.v === "mvsMVS" && t2.m === !t1.m && t2.v === "mvsMVS", { t0, t1, t2 });
  // in the answer box Backspace deletes (and P would be a letter); the ⏸
  // button pauses the tour, as it does every run (the flag hidden, the box
  // shut), and P resumes with the box back in hand; Esc leaves (nothing
  // answered yet: at once)
  await p.keyboard.press("Backspace");
  const bs = await p.evaluate(() => ({ s: Passport.state(), v: document.getElementById("answer").value }));
  await p.click(".gs-pause-btn"); await p.waitForTimeout(100);
  const tp = await p.evaluate(() => ({ card: !document.querySelector(".gs-pause:not(.gs-dialog)").hidden, flag: getComputedStyle(document.getElementById("flag")).visibility, shut: document.getElementById("answer").disabled }));
  await p.keyboard.press("p"); await p.waitForTimeout(100);
  const tr = await p.evaluate(() => ({ card: !document.querySelector(".gs-pause:not(.gs-dialog)").hidden, ae: document.activeElement.id, s: Passport.state(), v: document.getElementById("answer").value }));
  await p.keyboard.press("Escape"); await p.waitForTimeout(200);
  await lib.leftBy(p, 1);   // (counted when its request arrives: later on a busy machine)
  check("passport typed tour: Backspace deletes a letter (stays in the run); the ⏸ button pauses (the flag hidden, the box shut) and P resumes with the box in hand; Esc leaves",
    bs.s === "ask" && bs.v === "mvsMV" && tp.card && tp.flag === "hidden" && tp.shut && !tr.card && tr.ae === "answer" && tr.s === "ask" && tr.v === "mvsMV" && p.leaves === 1, { bs, tp, tr, leaves: p.leaves });
  await p.evaluate(() => Passport.toMenu());
  const afterEsc = await p.evaluate(() => ({ s: Passport.state(), ae: document.activeElement.id || document.activeElement.tagName }));
  const e0 = await st(p); await p.keyboard.press("m"); await p.keyboard.press("v"); const e1 = await st(p); await p.keyboard.press("m"); await p.keyboard.press("v");
  check("passport: back on the menu from a typed run, the answer box lets go and M / V work", afterEsc.s === "menu" && afterEsc.ae !== "answer" && e1.m === !e0.m && e1.f === !e0.f, { afterEsc, e0, e1 });
  await p.keyboard.press("t");

  // Dash: P pauses (the tags take 1 to 4), and M works while paused
  await p.keyboard.press("2"); await p.keyboard.press("Enter"); await p.keyboard.press("p");
  const dashPaused = await p.evaluate(() => !document.querySelector(".gs-pause:not(.gs-dialog)").hidden);
  await p.keyboard.press("m"); const pm = (await st(p)).m; await p.keyboard.press("m");
  await p.keyboard.press("p");
  check("passport dash: P pauses, M works while paused, P resumes", dashPaused && pm === !m0.m && (await p.evaluate(() => document.querySelector(".gs-pause:not(.gs-dialog)").hidden && Passport.state())) === "ask", { dashPaused, pm });
  await p.evaluate(() => Passport.toMenu());

  // Visa Run: S shares, the hint survives "copied!"; Backspace → menu; Esc → games list
  await p.keyboard.press("3"); await p.evaluate(() => Passport.fast()); await p.keyboard.press("Enter");
  for (let i = 0; i < 10; i++) {
    await p.waitForFunction(() => Passport.state() === "ask" || Passport.state() === "over");
    if ((await p.evaluate(() => Passport.state())) === "over") break;
    await p.keyboard.press(String((await p.evaluate(() => Passport.current().correct)) + 1));
    await p.waitForFunction(() => Passport.state() !== "reveal");
  }
  await p.waitForFunction(() => Passport.state() === "over");
  const sh = await p.evaluate(() => ({ hidden: document.getElementById("share").hidden, html: document.getElementById("share").innerHTML }));
  await p.keyboard.press("s");
  await p.waitForFunction(() => document.getElementById("share").textContent === "copied!", null, { timeout: 2000 }).catch(() => {});
  const copied = await p.evaluate(() => document.getElementById("share").textContent);
  const clip = await p.evaluate(() => navigator.clipboard.readText());
  await p.waitForTimeout(1600);
  const restored = await p.evaluate(() => document.getElementById("share").innerHTML);
  check("passport visa run: S copies the result, the S keycap comes back after 'copied!'",
    !sh.hidden && /^Share result .*<kbd>S<\/kbd>/.test(sh.html) && copied === "copied!" && /Visa Run #\d+/.test(clip) && restored === sh.html, { sh, copied, clip, restored });
  const l0 = p.leaves;
  await p.keyboard.press("Escape"); await p.waitForTimeout(200);
  const l1 = p.leaves;
  await p.keyboard.press("Backspace");
  check("passport: on the end screen Esc leaves for the games list, Backspace returns to the menu", l1 === l0 + 1 && (await p.evaluate(() => Passport.state())) === "menu", { l0, l1 });
  await p.keyboard.press("Escape"); await p.waitForTimeout(200);
  check("passport: Esc on the menu goes back to the games list (once)", p.leaves === l1 + 1, p.leaves);
  check("passport: no page errors", p.errs.length === 0, p.errs);
  await p.close();

  // a typed Dash that runs out of time leaves the keys working (fake clock)
  p = await lib.open(ctx, base, "games/passport/", { before: (pg) => pg.clock.install() });
  await p.keyboard.press("y"); await p.keyboard.press("2"); await p.keyboard.press("Enter");
  await p.clock.runFor(50);
  const focused = await p.evaluate(() => document.activeElement.id);
  await p.keyboard.type("x");
  await p.clock.runFor(61000);
  const d1 = await p.evaluate(() => ({ m: MUTE_ON(), v: document.getElementById("answer").value, s: Passport.state() }));
  await p.keyboard.press("m");
  const d2 = await p.evaluate(() => ({ m: MUTE_ON(), v: document.getElementById("answer").value }));
  check("passport typed dash: when the clock runs out, M toggles on the end screen", focused === "answer" && d1.s === "over" && d2.m === !d1.m && d2.v === d1.v, { focused, d1, d2 });
  check("passport (dash): no page errors", p.errs.length === 0, p.errs);
  await p.close();

  // a typed Dash, paused (by the ⏸ button: P in the box is a letter): the
  // answer box is shut and typing goes nowhere; P resumes, the box is
  // focused, and it stamps
  p = await lib.open(ctx, base, "games/passport/");
  await p.evaluate(() => { Passport.setStyle("typed"); Passport.start("dash"); });
  await p.waitForFunction(() => document.activeElement && document.activeElement.id === "answer");
  const ans = await p.evaluate(() => Passport.current().answer);
  await p.click(".gs-pause-btn");
  const pz = await p.evaluate(() => ({ paused: !document.querySelector(".gs-pause:not(.gs-dialog)").hidden, disabled: document.getElementById("answer").disabled }));
  await p.keyboard.type("qxz"); await p.waitForTimeout(150);
  const pz2 = await p.evaluate(() => ({ score: Passport.score(), state: Passport.state(), v: document.getElementById("answer").value }));
  await p.keyboard.press("p"); await p.waitForTimeout(50);
  const rz = await p.evaluate(() => ({ disabled: document.getElementById("answer").disabled, ae: document.activeElement.id, paused: !document.querySelector(".gs-pause:not(.gs-dialog)").hidden }));
  await p.keyboard.type(ans); await p.keyboard.press("Enter"); await p.waitForTimeout(150);
  const rz2 = await p.evaluate(() => Passport.score());
  check("passport typed dash: paused, the answer box is shut and typing goes nowhere; P resumes, the box focused, and it stamps",
    pz.paused && pz.disabled && pz2.score === 0 && pz2.state === "ask" && pz2.v === "" && !rz.paused && !rz.disabled && rz.ae === "answer" && rz2 === 1, { pz, pz2, rz, rz2 });
  check("passport (paused dash): no page errors", p.errs.length === 0, p.errs);
  await p.close();

  // a Dash, paused: the flag, its caption, the tags and the stamp hide for the
  // whole pause, so it's no free study. The next flag, due as a stamp's beat
  // ends, waits for the resume, and then drops in (Visual FX on)
  p = await lib.open(ctx, base, "games/passport/");
  const seen = () => p.evaluate(() => {
    const vis = (el) => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden";
    return { flag: vis(document.getElementById("flag")), cap: vis(document.getElementById("post-cap")), tags: [...document.querySelectorAll("#tags .tag")].some(vis),
      stamp: vis(document.getElementById("big-stamp")), code: Passport.current().code, state: Passport.state() };
  });
  const tog = async () => { await p.click(".gs-pause-btn", { force: true }); await p.waitForTimeout(60); };   // (the ⏸ button: pause, then resume)
  await p.evaluate(() => Passport.start("dash"));
  await p.waitForFunction(() => Passport.state() === "ask");
  const sh0 = await seen(); await tog(); const sh1 = await seen(); await tog(); const sh2 = await seen();
  check("passport dash: paused, the flag, its caption and the tags hide; resumed, they're back",
    sh0.flag && sh0.cap && sh0.tags && !sh1.flag && !sh1.cap && !sh1.tags && sh2.flag && sh2.cap && sh2.tags, { sh0, sh1, sh2 });
  // (in the page: the answer and the pause in one go, so the pause is sure
  // to land in the stamp's beat, then past the beat on the page's own clock;
  // resumed, the next flag and its drop are waited for, not given a set time)
  const { sh3, sh4, deal } = await p.evaluate(() => new Promise((res) => {
    const vis = (el) => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden";
    const look = () => ({ flag: vis(document.getElementById("flag")), cap: vis(document.getElementById("post-cap")), tags: [...document.querySelectorAll("#tags .tag")].some(vis),
      stamp: vis(document.getElementById("big-stamp")), code: Passport.current().code, state: Passport.state() });
    const btn = document.querySelector(".gs-pause-btn");
    Passport.answer(Passport.current().correct);
    btn.click();
    setTimeout(() => {
      const sh3 = look();
      let deal = null;
      document.getElementById("postcard").addEventListener("animationstart", (e) => { deal = e.animationName; });
      btn.click();
      const t0 = performance.now();
      (function wait() { const s = look(); if ((s.state === "ask" && deal) || performance.now() - t0 > 8000) res({ sh3, sh4: s, deal }); else setTimeout(wait, 20); })();
    }, 1300);
  }));
  check("passport dash: a pause during a stamp hides it, and the next flag waits for the resume, then drops in",
    !sh3.flag && !sh3.stamp && sh3.state === "reveal" && sh3.code === sh2.code && sh4.state === "ask" && sh4.code !== sh2.code && sh4.flag && deal === "deal", { sh2, sh3, sh4, deal });
  check("passport (dash, hidden while paused): no page errors", p.errs.length === 0, p.errs);
  await p.close();

  // every run pauses, not a dash alone: a World Tour and a Visa Run pause by
  // the ⏸ button with the flag, its question and the tags hidden, and the
  // button again brings them back; away from the tab a dash pauses (its clock
  // runs) and a tour doesn't (it has no clock, and just waits). And Esc mid-run
  // is the way out: it asks "Leave this game?", the run paused under the box
  {
    const q = await lib.open(ctx, base, "games/passport/");
    const look = () => q.evaluate(() => {
      const vis = (el) => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden";
      return { card: !document.querySelector(".gs-pause:not(.gs-dialog)").hidden, flag: vis(document.getElementById("flag")), cap: vis(document.getElementById("post-cap")),
        tags: [...document.querySelectorAll("#tags .tag")].some(vis), state: Passport.state() };
    });
    const runs = {};
    for (const mode of ["tour", "daily"]) {
      await q.evaluate((m) => { Passport.toMenu(); Passport.start(m); }, mode);
      await q.waitForFunction(() => Passport.state() === "ask");
      const a = await look(); await q.click(".gs-pause-btn", { force: true }); await q.waitForTimeout(80);
      const b = await look(); await q.click(".gs-pause-btn", { force: true }); await q.waitForTimeout(80);
      runs[mode] = { a, b, c: await look() };
    }
    check("passport: a World Tour and a Visa Run pause by the ⏸ button as a dash does, the flag, its question and the tags hidden; the button again brings them back",
      ["tour", "daily"].every((m) => { const { a, b, c } = runs[m]; return !a.card && a.flag && a.cap && a.tags && b.card && !b.flag && !b.cap && !b.tags && b.state === "ask" && !c.card && c.flag && c.cap && c.tags; }) && q.leaves === 0,
      { runs, leaves: q.leaves });
    const away = {};
    for (const mode of ["tour", "dash"]) {
      await q.evaluate((m) => { Passport.toMenu(); Passport.start(m); }, mode);
      await q.waitForFunction(() => Passport.state() === "ask");
      await q.evaluate(() => window.dispatchEvent(new Event("blur"))); await q.waitForTimeout(80);
      away[mode] = (await look()).card;
      if (away[mode]) { await q.click(".gs-pause-btn", { force: true }); await q.waitForTimeout(80); }
    }
    check("passport: away from the tab a dash pauses (its clock runs) and a tour doesn't (no clock: it waits)", away.dash === true && away.tour === false, away);
    // Esc in a tour with a stamp in it: "Leave this game?", the run paused (flag hidden) under the box; Enter plays on
    await q.evaluate(() => { Passport.toMenu(); Passport.fast(); Passport.start("tour"); });
    await q.waitForFunction(() => Passport.state() === "ask");
    await q.evaluate(() => Passport.answer(Passport.current().correct));
    await q.waitForFunction(() => Passport.state() === "ask" && Passport.score() === 1, null, { timeout: 8000 });
    await q.keyboard.press("Escape"); await q.waitForSelector(".gs-dialog", { timeout: 5000 }).catch(() => {});
    const asked = await q.evaluate(() => ({ dlg: (document.querySelector(".gs-dialog h2") || {}).textContent || null, flag: getComputedStyle(document.getElementById("flag")).visibility }));
    await q.keyboard.press("Enter"); await q.waitForFunction(() => !document.querySelector(".gs-dialog"), null, { timeout: 5000 }).catch(() => {});
    const kept = await look();
    check("passport: Esc mid-run asks 'Leave this game?' with the run paused under the box (the flag hidden); Enter plays on",
      asked.dlg === "Leave this game?" && asked.flag === "hidden" && !kept.card && kept.flag && kept.state === "ask" && q.leaves === 0, { asked, kept, leaves: q.leaves });
    check("passport (every run pauses): no page errors", q.errs.length === 0, q.errs);
    await q.close();
  }

  // a typed tour paused during a stamp: the next flag waits for the resume,
  // the answer box shut all the while; resumed, the flag comes and the box is
  // back in hand
  {
    const q = await lib.open(ctx, base, "games/passport/");
    await q.keyboard.press("y");
    await q.evaluate(() => Passport.start("tour"));
    await q.waitForFunction(() => Passport.state() === "ask" && document.activeElement && document.activeElement.id === "answer");
    const c0 = await q.evaluate(() => Passport.current());
    await q.keyboard.type(c0.answer); await q.keyboard.press("Enter");
    await q.waitForFunction(() => Passport.state() === "reveal");
    await q.click(".gs-pause-btn", { force: true });
    await q.waitForTimeout(1300);   // past the stamp's beat
    const held = await q.evaluate(() => ({ state: Passport.state(), code: Passport.current().code, shut: document.getElementById("answer").disabled,
      card: !document.querySelector(".gs-pause:not(.gs-dialog)").hidden, flag: getComputedStyle(document.getElementById("flag")).visibility }));
    await q.click(".gs-pause-btn", { force: true });
    const next = await q.waitForFunction((code) => Passport.state() === "ask" && Passport.current().code !== code && document.activeElement && document.activeElement.id === "answer" && !document.getElementById("answer").disabled, c0.code, { timeout: 5000 }).then(() => true, () => false);
    check("passport typed tour: paused during a stamp, the next flag waits for the resume with the answer box shut; resumed, it comes with the box in hand",
      held.card && held.state === "reveal" && held.code === c0.code && held.shut && held.flag === "hidden" && next && q.leaves === 0, { held, next, leaves: q.leaves });
    check("passport (typed tour paused mid-stamp): no page errors", q.errs.length === 0, q.errs);
    await q.close();
  }

  // a first-ever tour: no stamps is no record; one stamp is
  p = await lib.open(ctx, base, "games/passport/");
  const tour = async (right) => {
    await p.evaluate(() => { Passport.fast(); Passport.start("tour"); });
    for (let k = 0, hits = right; k < 3 + right; k++) {
      await p.waitForFunction(() => Passport.state() === "ask");
      await p.evaluate((hit) => { const c = Passport.current(); Passport.answer(hit ? c.correct : (c.correct + 1) % 4); }, hits-- > 0);
      await p.waitForFunction(() => Passport.state() !== "reveal");
    }
    await p.waitForFunction(() => Passport.state() === "over");
    return p.evaluate(() => document.getElementById("over-stats").textContent);
  };
  const t0s = await tour(0), t1s = await tour(1);
  check("passport: a first tour with no stamps isn't a new record; a later one with a stamp is",
    !/new record/.test(t0s) && /new record/.test(t1s), { t0s, t1s });
  await p.close();
  await ctx.close();

  // keycaps on Passport's buttons, and the menu's key line, show on a desktop
  // and hide on a touch-only phone or tablet
  const { devices } = require("@playwright/test");
  for (const [label, opts] of [["desktop", {}], ["phone", devices["Pixel 7"]], ["tablet", devices["iPad Mini"]]]) {
    const c2 = await lib.newContext(browser, opts);
    const q = await lib.open(c2, base, "games/passport/");
    const odd = () => q.evaluate((touch) => [...document.querySelectorAll("#desk button kbd, #menu button kbd, #over button kbd, #menu .keys kbd")].filter((k) => {
      const w = k.closest(".gs-keys"), b = k.closest("button");
      return !w || (b && !b.contains(w)) || (getComputedStyle(w).display === "none") !== touch;
    }).map((k) => ((k.closest("button") || k.parentElement).id || (k.closest("button") || k.parentElement).className) + ":" + k.textContent), label !== "desktop");
    const onMenu = await odd();
    await q.evaluate(() => { Passport.fast(); Passport.start("tour"); });
    for (let k = 0; k < 3; k++) {
      await q.waitForFunction(() => Passport.state() === "ask");
      await q.evaluate(() => { const c = Passport.current(); Passport.answer((c.correct + 1) % 4); });
      await q.waitForFunction(() => Passport.state() !== "reveal");
    }
    await q.waitForFunction(() => Passport.state() === "over");
    const onEnd = await odd();
    check("passport, " + label + ": the keycaps on its buttons and its key line " + (label === "desktop" ? "show" : "are hidden"), onMenu.length === 0 && onEnd.length === 0, { onMenu, onEnd });
    await q.close();
    await c2.close();
  }

  // ---- the menu's choices, on a keyboard. The style (Tags, Typed) and what's
  // asked (Country, Capital, Flag → capital, Both) are laid out alike: the
  // name on a line of its own, and under it the key first, then the note.
  // On a laptop every note is one line beside its key (Both's "country, then
  // capital" too); in a narrow window a note may wrap, with the key on its
  // first line, never on a line of its own. A mode's name and key sit in the
  // middle of its button top to bottom, and its key stays beside its note.
  for (const [label, vp, oneLine] of [["laptop", { width: 1280, height: 900 }, true], ["short laptop", { width: 1366, height: 657 }, true],
    ["narrow window", { width: 400, height: 800 }, false]]) {
    const c3 = await lib.newContext(browser, { viewport: vp });
    const q = await lib.open(c3, base, "games/passport/");
    const m = await q.evaluate(() => {
      const box = (el) => el.getBoundingClientRect(), r1 = (v) => Math.round(v * 10) / 10;
      const lines = (node) => { const r = document.createRange(); r.selectNodeContents(node); return [...r.getClientRects()].filter((x) => x.width > 0.5); };
      const words = (sm) => [...sm.childNodes].find((n) => n.nodeType === 3 && n.data.trim());
      const rows = (ls) => new Set(ls.map((x) => Math.round(x.top))).size;
      const six = [...document.querySelectorAll("#pick-style button, #pick-ask button")].map((b) => {
        const t = box(b.querySelector("b")), sm = b.querySelector("small"), k = box(sm.querySelector("kbd")), ls = lines(words(sm)), first = ls[0];
        return { name: b.dataset.s || b.dataset.a, titleLines: rows(lines(b.querySelector("b"))), noteLines: rows(ls),
          titleAbove: t.bottom <= first.top + 0.5 && t.bottom <= k.top + 0.5, keyFirst: k.right <= first.left + 0.5,
          keyOnFirstLine: k.top < first.bottom && k.bottom > first.top && k.top > first.top - 4 };
      });
      // (a title's capitals from their top to the baseline, by the face's own metrics)
      const cv = document.createElement("canvas").getContext("2d");
      const modes = [...document.querySelectorAll("#pick-mode button")].map((b) => {
        const r = box(b), cs = getComputedStyle(b), top = r.top + parseFloat(cs.borderTopWidth), bot = r.bottom - parseFloat(cs.borderBottomWidth);
        const sm = b.querySelector("small"), k = box(sm.querySelector("kbd")), ls = lines(words(sm));
        const tb = b.querySelector("b"), tc = getComputedStyle(tb), tl = lines(tb.firstChild);
        cv.font = tc.fontWeight + " " + tc.fontSize + " " + tc.fontFamily;
        const mt = cv.measureText(tb.textContent.trim()), base0 = tl[0].top + mt.fontBoundingBoxAscent, baseN = tl[tl.length - 1].top + mt.fontBoundingBoxAscent;
        return { name: b.dataset.v, key: [r1(k.top - top), r1(bot - k.bottom)], title: [r1(base0 - mt.actualBoundingBoxAscent - top), r1(bot - baseN)],
          keyBeside: k.left >= Math.max(...ls.map((x) => x.right)) - 0.5 && k.top < ls[ls.length - 1].bottom && k.bottom > ls[0].top };
      });
      return { six, modes };
    });
    const badSix = m.six.filter((s) => s.titleLines !== 1 || !s.titleAbove || !s.keyFirst || !s.keyOnFirstLine || (oneLine && s.noteLines !== 1));
    check(`passport menu (${label}): Tags, Typed, Country, Capital, Flag → capital and Both each have the name on its own line, and under it the key first, then the note` +
      (oneLine ? ", on one line" : ", the key on the note's first line"), m.six.length === 6 && badSix.length === 0, badSix.length ? badSix : m.six);
    const badModes = m.modes.filter((x) => Math.abs(x.key[0] - x.key[1]) > 1 || Math.abs(x.title[0] - x.title[1]) > 1.25 || !x.keyBeside);
    check(`passport menu (${label}): World Tour, Layover Dash and Visa Run each have their name and key in the middle of the button top to bottom, the key beside the note`,
      m.modes.length === 3 && badModes.length === 0, m.modes);
    await q.close();
    await c3.close();
  }

  // ---- Enter on a focused mode button picks that mode and stays on the menu
  // (it used to start a run as well, in the mode as it was); a mode picked
  // with the mouse keeps no focus, so the next Enter starts the run. On the
  // end screen, Enter on the focused Modes button goes to the modes.
  {
    const c = await lib.newContext(browser);
    const q = await lib.open(c, base, "games/passport/");
    const look = () => q.evaluate(() => ({ state: Passport.state(), mode: Passport.mode(), focus: document.activeElement.tagName }));
    await q.focus('#pick-mode button[data-v="dash"]'); await q.keyboard.press("Enter"); await q.waitForTimeout(150);
    const a = await look();
    await q.evaluate(() => document.activeElement.blur());
    await q.click('#pick-mode button[data-v="tour"]', { timeout: 3000 }).catch(() => {}); await q.waitForTimeout(80);
    const b = await look();
    await q.keyboard.press("Enter"); await q.waitForTimeout(200);
    const d = await look();
    check("passport: Enter on a focused mode button only picks it; after a mouse pick (which keeps no focus) Enter starts the run",
      a.state === "menu" && a.mode === "dash" && b.state === "menu" && b.mode === "tour" && b.focus !== "BUTTON" && d.state !== "menu" && d.mode === "tour", { a, b, d });
    // three denials end the tour
    await q.evaluate(() => Passport.fast());
    for (let i = 0; i < 3; i++) {
      await q.waitForFunction(() => Passport.state() === "ask", null, { timeout: 8000 });
      await q.evaluate(() => { const cur = Passport.current(); Passport.answer((cur.correct + 1) % 4); });
      await q.waitForFunction(() => Passport.state() !== "reveal", null, { timeout: 8000 });
    }
    await q.waitForFunction(() => Passport.state() === "over", null, { timeout: 8000 });
    await q.focus("#to-menu"); await q.keyboard.press("Enter"); await q.waitForTimeout(200);
    const end = await look();
    check("passport: on the end screen, Enter on the focused Modes button goes to the modes, not into another run", end.state === "menu", end);
    check("passport: no page errors (focused buttons)", q.errs.length === 0, q.errs);
    await q.close();
    await c.close();
  }

  // ---- on a phone's narrow menu card a mode's name stays whole on one line
  // ("World Tour", never "World / Tour"), and its note wraps beside it with
  // no word left on a line of its own (it once left "it" and "3" alone)
  {
    const { devices } = require("@playwright/test");
    const res = {};
    for (const [w, h] of [[320, 568], [360, 560], [375, 553], [412, 839]]) {
      const c = await lib.newContext(browser, Object.assign({}, devices["Pixel 7"], { viewport: { width: w, height: h } }));
      const q = await lib.open(c, base, "games/passport/");
      res[w + "x" + h] = await q.evaluate(() => [...document.querySelectorAll("#pick-mode button")].map((b) => {
        const nr = document.createRange(); nr.selectNodeContents(b.querySelector("b"));
        const nameRows = new Set([...nr.getClientRects()].filter((x) => x.width > 0.5).map((x) => Math.round(x.bottom))).size;
        const t = [...b.querySelector("small").childNodes].find((n) => n.nodeType === 3 && n.data.trim());
        const lines = {};
        const re = /\S+/g; let mt;
        while ((mt = re.exec(t.data))) {
          const r = document.createRange(); r.setStart(t, mt.index); r.setEnd(t, mt.index + mt[0].length);
          const top = Math.round(r.getClientRects()[0].top);
          (lines[top] = lines[top] || []).push(mt[0]);
        }
        const ls = Object.values(lines);
        return { mode: b.dataset.v, nameRows, note: ls.map((l) => l.join(" ")) };
      }));
      await q.close();
      await c.close();
    }
    const bad = [];
    for (const k of Object.keys(res)) for (const m of res[k]) if (m.nameRows !== 1 || (m.note.length > 1 && m.note.some((l) => !/\s/.test(l)))) bad.push(k + " " + m.mode + ": " + m.nameRows + " | " + m.note.join(" / "));
    check("passport phone menu (320x568, 360x560, 375x553, Pixel 7): World Tour, Layover Dash and Visa Run each keep the name on one line, and a note that wraps leaves no word on a line of its own",
      bad.length === 0, { bad, res });
  }

  // ---- the holder's name, SAM LU, printed at the foot of the stamps page:
  // on one line, inside the page, below the stamps however many there are,
  // and in the page's own bottom margin, so the page is no taller for it
  // (a laptop, a Pixel 7 and a 320 px phone)
  {
    const { devices } = require("@playwright/test");
    const res = {};
    for (const [label, opts] of [["laptop", { viewport: { width: 1280, height: 900 } }], ["Pixel 7", devices["Pixel 7"]],
      ["320 phone", Object.assign({}, devices["Pixel 7"], { viewport: { width: 320, height: 568 } })]]) {
      const c = await lib.newContext(browser, opts);
      const q = await lib.open(c, base, "games/passport/");
      await q.evaluate(() => { Passport.fast(); Passport.start("tour"); });
      for (let k = 0; k < 9; k++) {
        await q.waitForFunction(() => Passport.state() === "ask", null, { timeout: 8000 });
        await q.evaluate(() => Passport.answer(Passport.current().correct));
        await q.waitForFunction(() => Passport.state() !== "reveal", null, { timeout: 8000 });
      }
      res[label] = await q.evaluate(() => {
        const h = document.getElementById("holder");
        if (!h) return null;
        const box = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
        const page = document.querySelector(".page-r"), stamps = document.getElementById("stamps"), name = h.querySelector("b");
        const rg = document.createRange(); rg.selectNodeContents(h);
        const text = [...rg.getClientRects()].filter((x) => x.width > 0.5);
        const tall = page.offsetHeight; h.style.display = "none"; const without = page.offsetHeight; h.style.display = "";
        const pg = box(page), st = box(stamps);
        return { text: h.textContent.replace(/\s+/g, " ").trim(), name: name && name.textContent, oneLine: text.length > 0 && Math.max(...text.map((x) => x.top)) < Math.min(...text.map((x) => x.bottom)) - 1,
          inside: text.every((x) => x.left >= pg.l && x.right <= pg.r && x.bottom <= pg.b), belowStamps: text.every((x) => x.top >= st.b - 0.5),
          minis: stamps.children.length, tall, without, shown: getComputedStyle(h).visibility === "visible" && getComputedStyle(h).display !== "none" };
      });
      check("passport (" + label + "): no page errors (holder's name)", q.errs.length === 0, q.errs);
      await q.close();
      await c.close();
    }
    const bad = Object.keys(res).filter((k) => { const m = res[k];
      return !m || m.name !== "SAM LU" || !/HOLDER/.test(m.text) || !m.oneLine || !m.inside || !m.belowStamps || m.minis < 9 || m.tall !== m.without || !m.shown; });
    check("passport: the stamps page's foot prints the holder's name, SAM LU, on one line inside the page, below nine stamps, and the page no taller for it (laptop, Pixel 7, 320 px phone)",
      bad.length === 0, { bad, res });
  }

  // ---- every choice's name on the menu stays whole on one line inside its
  // button, at every size ("Flag → capital" once broke after its arrow on
  // phones 320 to 375 px wide), with the card's cover still on the screen and
  // nothing scrolling sideways. In play, the line over the flag keeps each of
  // its parts on one line (the mode, the stamps, then "denied 2/3", the clock
  // or "flag 10/10"), a three-digit tour as well ("world / tour" and
  // "0 / stamps" once took two lines each on a 320 px phone).
  {
    const { devices } = require("@playwright/test");
    const phone = (w, h) => Object.assign({}, devices["Pixel 7"], { viewport: { width: w, height: h } });
    const bad = [], seen = {};
    for (const [label, opts] of [["320x568", phone(320, 568)], ["360x560", phone(360, 560)], ["360x640", phone(360, 640)], ["375x553", phone(375, 553)],
      ["390x664", phone(390, 664)], ["Pixel 7", devices["Pixel 7"]], ["1280x900", {}], ["1366x657", { viewport: { width: 1366, height: 657 } }]]) {
      const c = await lib.newContext(browser, opts);
      const q = await lib.open(c, base, "games/passport/");
      const menu = await q.evaluate(() => {
        const rows = (el) => { const r = document.createRange(); r.selectNodeContents(el); return new Set([...r.getClientRects()].filter((x) => x.width > 0.5).map((x) => Math.round(x.top))).size; };
        const names = [...document.querySelectorAll("#pick-mode button, #pick-style button, #pick-ask button")].map((b) => {
          const t = b.querySelector("b"), bb = b.getBoundingClientRect(), tb = t.getBoundingClientRect();
          return { name: t.textContent.trim(), lines: rows(t), inside: tb.left >= bb.left - 0.5 && tb.right <= bb.right + 0.5 };
        });
        const card = document.querySelector("#menu .card").getBoundingClientRect(), panel = document.getElementById("menu");
        return { names, cover: card.left >= 6.5 && card.right <= innerWidth - 6.5,
          sideways: document.documentElement.scrollWidth > innerWidth || panel.scrollWidth > panel.clientWidth };
      });
      const hud = {};
      for (const [mode, texts] of [["tour", ["128 stamps", "denied 2/3"]], ["dash", ["99 stamps", "0:60"]], ["daily", ["10 stamps", "flag 10/10"]]]) {
        await q.evaluate((m) => Passport.start(m), mode);
        await q.waitForFunction(() => Passport.state() === "ask", null, { timeout: 8000 });
        // (the stamps and the third part set to their longest, read in the same moment)
        hud[mode] = await q.evaluate((t) => {
          const line = document.querySelector(".hudline"), parts = [...line.children], lb = line.getBoundingClientRect();
          parts[1].textContent = t[0]; parts[2].textContent = t[1];
          return parts.map((s) => {
            const r = document.createRange(); r.selectNodeContents(s); const ls = [...r.getClientRects()].filter((x) => x.width > 0.5);
            return { text: s.textContent, lines: new Set(ls.map((x) => Math.round(x.top))).size, inside: ls.every((x) => x.left >= lb.left - 0.5 && x.right <= lb.right + 0.5) };
          });
        }, texts);
      }
      seen[label] = { menu: menu.names.map((n) => n.name + ":" + n.lines).join(", "), hud: Object.keys(hud).map((m) => hud[m].map((p) => p.text + ":" + p.lines).join(" | ")) };
      for (const n of menu.names) if (n.lines !== 1 || !n.inside) bad.push(label + " menu: " + n.name + " takes " + n.lines + " lines" + (n.inside ? "" : ", out of its button"));
      if (!menu.cover) bad.push(label + " menu: the card's cover runs off the screen");
      if (menu.sideways) bad.push(label + " menu: scrolls sideways");
      for (const m of Object.keys(hud)) for (const p of hud[m]) if (p.lines !== 1 || !p.inside) bad.push(label + " " + m + ": \"" + p.text + "\" takes " + p.lines + " lines" + (p.inside ? "" : ", out of the line"));
      check("passport (" + label + "): no page errors (names on one line)", q.errs.length === 0, q.errs);
      await q.close();
      await c.close();
    }
    check("passport (320x568, 360x560, 360x640, 375x553, 390x664, Pixel 7, 1280x900, 1366x657): every choice's name on the menu is on one line inside its button (Flag → capital too), the card's cover on the screen and nothing scrolling sideways; in play the mode, the stamps and \"denied 2/3\" / the clock / \"flag 10/10\" each stay on one line, 128 stamps too",
      bad.length === 0, bad.length ? bad : seen);
  }

  // ---- the menu card keeps its usual 16 px from the screen's edges down to
  // 360 px (only under that does it come nearer, 10 px at 320), and the
  // two-by-two names never break: the arrow in "Flag → capital" is lent by
  // each device, and one that sets wider takes a few pixels of the other
  // column instead.
  {
    const { devices } = require("@playwright/test");
    const phone = (w, h) => Object.assign({}, devices["Pixel 7"], { viewport: { width: w, height: h } });
    const bad = [], seen = {};
    for (const [label, w, h, edge] of [["320x568", 320, 568, 10], ["359x640", 359, 640, 10], ["360x640", 360, 640, 16], ["390x664", 390, 664, 16], ["400x700", 400, 700, 16], ["401x700", 401, 700, 16]]) {
      const c = await lib.newContext(browser, phone(w, h));
      const q = await lib.open(c, base, "games/passport/");
      const m = await q.evaluate(() => {
        const b = [...document.querySelectorAll(".seg.asks button b")].find((x) => /Flag/.test(x.textContent));
        const wrap = getComputedStyle(b).whiteSpace;
        b.style.paddingRight = "14px";   // (as if its arrow set 14 px wider)
        const r = document.createRange(); r.selectNodeContents(b);
        const lines = new Set([...r.getClientRects()].filter((x) => x.width > 0.5).map((x) => Math.round(x.top))).size;
        b.style.paddingRight = "";
        return { edge: Math.round(document.querySelector("#menu .card").getBoundingClientRect().left), wrap, lines };
      });
      seen[label] = m;
      if (m.edge !== edge) bad.push(label + ": the card is " + m.edge + " px from the screen's edge, not " + edge);
      if (m.lines !== 1) bad.push(label + ": Flag → capital set 14 px wider breaks onto " + m.lines + " lines (" + m.wrap + ")");
      check("passport (" + label + "): no page errors (the card's margin)", q.errs.length === 0, q.errs);
      await q.close();
      await c.close();
    }
    check("passport (320x568, 359x640, 360x640, 390x664, 400x700, 401x700): the menu card keeps 16 px from the screen's edges down to 360 px (10 px under that), and Flag → capital stays on one line even set 14 px wider",
      bad.length === 0, bad.length ? bad : seen);
  }

  // ---- the menu card on a phone, upright or on its side, starts with its
  // cover below the corner buttons (it once ran under them on 320 to 375 px
  // phones and on every phone on its side), and on a short phone Approach the
  // desk (its shadow too) and the line of bests under it are still on the
  // first screen; laptops are as they were.
  {
    const { devices } = require("@playwright/test");
    const phone = (w, h) => Object.assign({}, devices["Pixel 7"], { viewport: { width: w, height: h } });
    const SIZES = [
      ["320x568", phone(320, 568), { play: true }],
      ["360x560", phone(360, 560), { play: true, bests: true }],
      ["360x640", phone(360, 640), { play: true, bests: true }],
      ["375x553", phone(375, 553), { play: true, bests: true }],
      ["390x664", phone(390, 664), { play: true, bests: true }],
      ["667x375 on its side", phone(667, 375), {}],
      ["844x390 on its side", phone(844, 390), {}],
      ["1280x600", { viewport: { width: 1280, height: 600 } }, { play: true, bests: true }],
      ["1366x657", { viewport: { width: 1366, height: 657 } }, { play: true, bests: true }],
    ];
    const bad = [], seen = {};
    for (const [label, opts, want] of SIZES) {
      const c = await lib.newContext(browser, opts);
      const q = await lib.open(c, base, "games/passport/");
      const m = await q.evaluate(() => {
        const card = document.querySelector("#menu .card").getBoundingClientRect();
        const cover = { left: card.left - 7, right: card.right + 7, top: card.top - 7 };   // (the cover's two rings, 7 px)
        const under = Array.from(document.querySelectorAll(".nav-back-games, .gs-corner > *")).filter((x) => x.getClientRects().length)
          .map((x) => x.getBoundingClientRect()).filter((b) => cover.left < b.right && cover.right > b.left && cover.top < b.bottom).length;
        const play = document.getElementById("play").getBoundingClientRect(), bests = document.getElementById("bests").getBoundingClientRect();
        return { under, playEnd: Math.round(play.bottom + 4 - innerHeight), bestsEnd: Math.round(bests.bottom - innerHeight) };
      });
      seen[label] = m;
      if (m.under) bad.push(label + ": the card's cover runs under " + m.under + " corner button(s)");
      if (want.play && m.playEnd > 0) bad.push(label + ": Approach the desk ends " + m.playEnd + " px below the first screen");
      if (want.bests && m.bestsEnd > 0) bad.push(label + ": the line of bests ends " + m.bestsEnd + " px below the first screen");
      check("passport (" + label + "): no page errors (the menu card's place)", q.errs.length === 0, q.errs);
      await q.close();
      await c.close();
    }
    check("passport (" + SIZES.map((s) => s[0]).join(", ") + "): the menu card's cover starts below the corner buttons, and on a short phone Approach the desk and the line of bests are on the first screen",
      bad.length === 0, bad.length ? bad : seen);
  }

  // ---- a ceiling fan over the counter: the shadows of its five blades lie
  // on the desk under the booklet (never over the flag, the tags or the
  // answer), some of them beside it from the first moment on a laptop,
  // taking no clicks, adding no scroll, with Visual FX on and off. With FX
  // on they turn; a pause holds them where they are, and they turn on after;
  // turned off on the way they stop where they are (their own clock kept,
  // never sent back); with FX off from the start they lie still.
  {
    const { devices } = require("@playwright/test");
    const fxAt = (off) => ({ before: (pg) => pg.addInitScript((off) => { try { localStorage.setItem("reduceMotion:passport", off ? "1" : "0"); } catch (e) {} }, off) });
    const look = (q) => q.evaluate(() => {
      const s = document.querySelector(".fan"), i = s && s.querySelector("i");
      if (!i) return { missing: true };
      const cs = getComputedStyle(s), a = i.getAnimations()[0], m = new DOMMatrix(getComputedStyle(i).transform);
      const deg = Math.atan2(m.b, m.a) * 180 / Math.PI;
      const blades = [...i.querySelectorAll("b")].filter((b) => getComputedStyle(b).backgroundImage.startsWith("linear-gradient")).length;
      const hub = getComputedStyle(i, "::before").backgroundImage.startsWith("radial-gradient");
      // a point on a blade's middle line, in the window but off the booklet
      // (and its cover's rings): the shadow shows on the desk
      const bk = document.getElementById("booklet").getBoundingClientRect(), h = i.getBoundingClientRect(), u = Math.max(innerWidth, innerHeight) / 100;
      let onDesk = 0, at = null;
      for (let k = 0; k < 5; k++) {
        const th = (deg + k * 72) * Math.PI / 180;
        for (let r = 12 * u; r <= 40 * u; r += u) {
          const x = h.left + r * Math.sin(th), y = h.top - r * Math.cos(th);
          if (x > 0 && y > 0 && x < innerWidth && y < innerHeight && (x < bk.left - 10 || x > bk.right + 10 || y < bk.top - 10 || y > bk.bottom + 10)) { onDesk++; at = at || [Math.round(x), Math.round(y)]; break; }
        }
      }
      return { fixed: cs.position, z: cs.zIndex, events: cs.pointerEvents, blades, hub, onDesk, at,
        t: a ? a.currentTime : null, deg: +deg.toFixed(2), playing: a ? a.playState : null };
    });
    const moves = async (q) => {
      const a = await look(q);
      await q.waitForFunction((t) => { const i = document.querySelector(".fan i"), x = i && i.getAnimations()[0]; return !!x && x.currentTime > t + 400; }, a.t || 0, { timeout: 6000, polling: 100 }).catch(() => {});
      const b = await look(q);
      return { a: { t: a.t, deg: a.deg }, b: { t: b.t, deg: b.deg }, playing: b.playing, moved: !a.missing && b.t > a.t + 400 && b.deg !== a.deg && b.playing === "running" };
    };
    const still = async (q) => {
      await q.waitForFunction(() => { const i = document.querySelector(".fan i"); return !!i && i.getAnimations().every((x) => x.playState !== "running" && !x.pending); }, null, { timeout: 5000 }).catch(() => {});
      const a = await look(q); await q.waitForTimeout(700); const b = await look(q);
      return { a: { t: a.t, deg: a.deg }, b: { t: b.t, deg: b.deg }, still: !a.missing && a.t === b.t && a.deg === b.deg && b.playing === "paused" };
    };
    for (const [label, opts, laptop] of [["1280x900", {}, true], ["1366x657", { viewport: { width: 1366, height: 657 } }, true], ["1280x600", { viewport: { width: 1280, height: 600 } }, true],
      ["1707x890 at 1.5", { viewport: { width: 1707, height: 890 }, deviceScaleFactor: 1.5 }, true],
      ["Pixel 7", devices["Pixel 7"]], ["phone 320x568", { viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true }], ["sideways 844x390", { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true }]]) {
      const c = await lib.newContext(browser, opts);
      const seen = {};
      for (const off of [false, true]) {
        const q = await lib.open(c, base, "games/passport/", fxAt(off));
        const r = await look(q);
        const sh = await q.evaluate(() => { const s = document.querySelector(".fan"); if (!s) return null; const a = document.documentElement.scrollHeight, w = document.documentElement.scrollWidth; s.style.display = "none"; const b = document.documentElement.scrollHeight, v = document.documentElement.scrollWidth; s.style.display = ""; return a === b && w === v; });
        seen[off ? "off" : "on"] = Object.assign(r, { noScroll: sh, errs: q.errs.length });
        await q.close();
      }
      const ok = (r) => !r.missing && r.blades === 5 && r.hub && r.fixed === "fixed" && r.z === "-1" && r.events === "none" && (!laptop || r.onDesk >= 2) && r.noScroll === true && r.errs === 0;
      check("passport, " + label + ": a ceiling fan's shadow (five blades and the hub) lies on the desk under the booklet" + (laptop ? ", blades showing beside it from the first moment" : "") + ", taking no clicks, adding no scroll, with Visual FX on and off",
        ok(seen.on) && ok(seen.off), seen);
      await c.close();
    }
    const sc = await lib.newContext(browser);
    let q = await lib.open(sc, base, "games/passport/", fxAt(false));
    const onMenu = await moves(q);
    await q.keyboard.press("Enter");
    await q.waitForFunction(() => Passport.state() === "ask", null, { timeout: 8000 }).catch(() => {});
    const inRun = await moves(q);
    await q.keyboard.press("p");
    await q.waitForFunction(() => document.body.classList.contains("paused"), null, { timeout: 5000 }).catch(() => {});
    const held = await still(q);
    await q.keyboard.press("p");
    await q.waitForFunction(() => !document.body.classList.contains("paused"), null, { timeout: 5000 }).catch(() => {});
    const again = await moves(q);
    check("passport, Visual FX on: the fan's shadow turns on the menu and in a run; a pause holds it where it is, and it turns on after",
      onMenu.moved && inRun.moved && held.still && again.moved, { onMenu, inRun, held, again });
    // FX turned off on the way: judged by the fan's own clock, read in the
    // same moment the switch is pressed (a busy machine may let it turn on a
    // little before the pause lands, but never back)
    const before = await q.evaluate(() => { const i = document.querySelector(".fan i"), a = i && i.getAnimations()[0]; const t = a ? a.currentTime : null; document.querySelector(".rm-toggle").click(); return t; });
    const stopped = await still(q);
    await q.evaluate(() => document.querySelector(".rm-toggle").click());
    const on = await moves(q);
    check("passport, Visual FX turned off on the way: the fan's shadow stops where it is, no jump; on again it turns on",
      before > 300 && stopped.b.t >= before && stopped.b.t < before + 3000 && stopped.still && on.moved, { before, stopped, on });
    check("passport (fan): no page errors", q.errs.length === 0, q.errs);
    await q.close();
    q = await lib.open(sc, base, "games/passport/", fxAt(true));
    const off = await still(q);
    check("passport, Visual FX off: the fan's shadow lies still where it starts", off.still && off.b.t === 0, off);
    // and it is drawn on the wood: in a run, a spot under a blade beside the
    // booklet is darker with the fan there than without it
    await q.keyboard.press("Enter");
    await q.waitForFunction(() => Passport.state() === "ask", null, { timeout: 8000 }).catch(() => {});
    const { at } = await look(q);
    const clip = at && { x: Math.max(0, at[0] - 8), y: Math.max(0, at[1] - 8), width: 16, height: 16 };
    const lit = clip && (await q.screenshot({ clip })).toString("base64");
    await q.evaluate(() => { const s = document.querySelector(".fan"); if (s) s.style.display = "none"; });
    const bare = clip && (await q.screenshot({ clip })).toString("base64");
    check("passport, 1280x900: the fan's shadow is drawn on the desk beside the booklet (a spot under a blade is darker with it than without)", !!clip && lit !== bare, { at });
    await q.close();
    await sc.close();
  }
};
