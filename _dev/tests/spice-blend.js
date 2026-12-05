// Spice Blend: the menu takes 1 and 2 (shown on them, the pick kept) and
// Space or Enter begins; the weights are right (a brass weight for each spice
// in its bowl, a wooden one for each right spice elsewhere, every bowl of the
// blend counted once); the spices take 1 to 6 (shown on them, in the middle
// and inside each box, and each name fits its box), Backspace takes the last
// back and Enter tastes a full row (not a part-filled one; shown on Taste); a full
// row's weights' place becomes a Taste button; naming the blend wins, keeps
// the fewest tastes and the record, and running out of tastes shows the blend;
// the end card waits a moment for Space, then pours another; paused, keys pour
// nothing; with Visual FX off the weights land without moving; on a phone a
// tap on a spice fills the next bowl.
module.exports = async ({ browser, base, check, lib }) => {
  const ctx = await lib.newContext(browser);
  const open = (c, opts) => lib.open(c || ctx, base, "games/spice-blend/", opts);
  const done = async (p, what) => { check("spice-blend " + what + ": no page errors", p.errs.length === 0, p.errs); await p.close(); };
  const wait = (p, ms) => p.evaluate((ms) => new Promise((r) => setTimeout(r, ms)), ms);

  // ---- the weights
  let p = await open();
  const sc = await p.evaluate(() => {
    const s = SpiceBlend.score;
    return [s([0, 1, 2, 3], [0, 1, 2, 3]), s([0, 1, 2, 3], [3, 2, 1, 0]), s([0, 0, 1, 1], [0, 1, 0, 1]), s([0, 0, 0, 1], [0, 0, 1, 1]), s([2, 2, 3, 4], [2, 5, 2, 2]), s([0, 1, 2, 3], [4, 4, 5, 5])]
      .map((r) => r.right + "/" + r.near).join(" ");
  });
  check("spice-blend: a brass weight for each spice in its bowl, a wooden one for each right spice in another, every bowl counted once", sc === "4/0 0/4 2/2 3/0 1/1 0/0", sc);

  // ---- the menu and the keys
  const caps = await p.evaluate(() => [...document.querySelectorAll("#pick-mode button, #play")].map((b) => (b.querySelector("[data-gs-key]") || b).getAttribute("data-gs-key")));
  await p.keyboard.press("2"); await p.waitForTimeout(80);
  const kept = await p.evaluate(() => localStorage.getItem("spiceblend_mode"));
  await p.keyboard.press("1"); await p.keyboard.press("Enter"); await p.waitForTimeout(150);
  const began = await p.evaluate(() => ({ state: SpiceBlend.state(), mode: SpiceBlend.mode(), spices: [...document.querySelectorAll("#palette .spice")].map((b) => b.getAttribute("data-gs-key")).join(""), bowls: document.querySelectorAll(".row.now .bowl").length }));
  check("spice-blend: the modes wear 1 and 2 and the start Space or Enter; 2 picks the bazaar (kept); Enter pours the stall's blend, its six spices wearing 1 to 6, four bowls a row",
    caps.join() === "1,2,Space or Enter" && kept === "bazaar" && began.state === "play" && began.mode === "stall" && began.spices === "123456" && began.bowls === 4, { caps, kept, began });
  await p.evaluate(() => SpiceBlend.setBlend([0, 1, 2, 3]));
  await p.keyboard.press("1"); await p.keyboard.press("2"); await p.keyboard.press("3"); await p.waitForTimeout(60);
  await p.keyboard.press("Enter"); await p.waitForTimeout(60);
  const part = await p.evaluate(() => ({ cur: SpiceBlend.cur().join(), rows: SpiceBlend.rows().length }));
  await p.keyboard.press("Backspace"); await p.waitForTimeout(60);
  const back = await p.evaluate(() => SpiceBlend.cur().join());
  await p.keyboard.press("6"); await p.keyboard.press("4"); await p.waitForTimeout(60);
  const tasteBtn = await p.evaluate(() => !!document.querySelector(".row.now .taste-here"));
  await p.keyboard.press("Enter"); await p.waitForTimeout(100);
  const tasted = await p.evaluate(() => SpiceBlend.rows());
  check("spice-blend: 1 2 3 pour three bowls; Enter doesn't taste a part-filled row; Backspace takes the last back; a full row grows a Taste button, and Enter tastes it (three brass weights here)",
    part.cur === "0,1,2" && part.rows === 0 && back === "0,1" && tasteBtn && tasted.length === 1 && tasted[0].guess.join() === "0,1,5,3" && tasted[0].right === 3 && tasted[0].near === 0, { part, back, tasteBtn, tasted });
  // ---- paused, keys pour nothing
  await p.keyboard.press("p"); await p.waitForTimeout(120);
  await p.keyboard.press("1"); await p.waitForTimeout(60);
  const paused = await p.evaluate(() => SpiceBlend.cur().length);
  await p.keyboard.press("p"); await p.waitForTimeout(120);
  check("spice-blend: paused, a number key pours nothing", paused === 0, paused);
  // ---- naming the blend wins; the fewest tastes and the record are kept; Space waits, then another
  const win = await p.evaluate(() => {
    localStorage.removeItem("spiceblend_best_stall"); localStorage.removeItem("spiceblend_record_stall");
    SpiceBlend.start("stall"); SpiceBlend.setBlend([2, 2, 5, 0]);
    [5, 5, 5, 5].forEach((s) => SpiceBlend.add(s)); SpiceBlend.taste();
    [2, 2, 5, 0].forEach((s) => SpiceBlend.add(s)); SpiceBlend.taste();
    return { state: SpiceBlend.state(), title: document.getElementById("over-title").textContent, msg: document.getElementById("over-msg").textContent, best: localStorage.getItem("spiceblend_best_stall"), rec: localStorage.getItem("spiceblend_record_stall"), code: document.querySelectorAll("#over-code .bowl").length };
  });
  await p.evaluate(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: " ", code: "Space", bubbles: true })));
  const early = await p.evaluate(() => SpiceBlend.state());
  await wait(p, 900);
  await p.keyboard.press("Space"); await p.waitForTimeout(120);
  const again = await p.evaluate(() => ({ state: SpiceBlend.state(), rows: SpiceBlend.rows().length }));
  check("spice-blend: naming the blend in two tastes wins, the card showing the blend, keeping 2 as the fewest tastes and a win in the record; Space waits a moment, then pours another",
    win.state === "over" && win.title === "That's the blend" && win.msg === "2 tastes" && win.best === "2" && JSON.parse(win.rec).w === 1 && win.code === 4 && early === "over" && again.state === "play" && again.rows === 0, { win, early, again });
  // ...and ten wrong tastes lose, showing it
  const lose = await p.evaluate(() => {
    SpiceBlend.setBlend([0, 0, 0, 0]);
    for (let t = 0; t < 10; t++) { [1, 1, 1, 1].forEach((s) => SpiceBlend.add(s)); SpiceBlend.taste(); }
    return { state: SpiceBlend.state(), title: document.getElementById("over-title").textContent, rec: localStorage.getItem("spiceblend_record_stall"), stats: document.getElementById("over-stats").textContent };
  });
  check("spice-blend: ten tastes without the blend lose, the card showing the blend and a loss in the record", lose.state === "over" && lose.title === "The blend was" && JSON.parse(lose.rec).l === 1 && /saffron · saffron · saffron · saffron/.test(lose.stats), lose);
  await wait(p, 900);
  await p.keyboard.press("Backspace"); await p.waitForTimeout(120);
  check("spice-blend: Backspace on the end card goes to the menu", (await p.evaluate(() => SpiceBlend.state())) === "menu", null);
  await done(p, "play");

  // ---- each spice's key sits in the middle of its box, under the name and
  // inside the border; the Taste button wears Enter; every name fits its box
  // (both stalls, on a laptop and in a window narrow enough to stack the
  // spices two wide)
  const SEATS = () => {
    // a keycap is drawn by ::after, which has no box to measure: a span given
    // its every computed style stands in for it, in its place
    const spices = [...document.querySelectorAll("#palette .spice")];
    const looks = spices.map((b) => { const cs = getComputedStyle(b, "::after"), o = {}; for (let i = 0; i < cs.length; i++) if (cs[i] !== "content") o[cs[i]] = cs.getPropertyValue(cs[i]); return o; });
    const hide = document.createElement("style"); hide.textContent = ".spice::after { display: none !important; }"; document.head.appendChild(hide);
    const bad = [];
    spices.forEach((b, i) => {
      const s = document.createElement("span");
      for (const k in looks[i]) s.style.setProperty(k, looks[i][k]);
      s.textContent = b.getAttribute("data-gs-key"); b.appendChild(s);
      const r = b.getBoundingClientRect(), k = s.getBoundingClientRect(), n = b.querySelector("small").getBoundingClientRect(), bw = parseFloat(getComputedStyle(b).borderBottomWidth);
      const mid = (k.left + k.right) / 2 - (r.left + r.right) / 2;
      const name = b.querySelector("small").textContent;
      if (!(Math.abs(mid) <= 0.75 && k.top >= n.bottom - 0.5 && k.left >= r.left + bw - 0.5 && k.right <= r.right - bw + 0.5 && k.bottom <= r.bottom - bw + 0.5))
        bad.push(name + " key " + mid.toFixed(1) + " off the middle, " + (k.bottom - (r.bottom - bw)).toFixed(1) + " below the inside");
      if (!(n.left >= r.left + bw - 0.5 && n.right <= r.right - bw + 0.5)) bad.push(name + " " + n.width.toFixed(1) + " wide in " + (r.width - 2 * bw).toFixed(1));
      s.remove();
    });
    hide.remove();
    return { bad, n: spices.length, keys: spices.map((b) => b.getAttribute("data-gs-key")).join(""), taste: document.getElementById("btn-taste").getAttribute("data-gs-key") };
  };
  const seats = {};
  for (const w of [1280, 740]) {
    const c = w === 1280 ? ctx : await lib.newContext(browser, { viewport: { width: w, height: 760 } });
    const q = await open(c);
    for (const m of ["stall", "bazaar"]) { await q.evaluate((m) => SpiceBlend.start(m), m); await q.waitForTimeout(150); seats[w + " " + m] = await q.evaluate(SEATS); }
    await done(q, "keys at " + w);
    if (c !== ctx) await c.close();
  }
  check("spice-blend: each spice's key sits in the middle of its box, under the name and inside the border, and each name fits its box; the Taste button wears Enter (both stalls, a laptop and a window two spices wide)",
    Object.values(seats).every((s) => !s.bad.length && s.taste === "Enter" && s.keys === "12345678".slice(0, s.n) && s.n >= 6), seats);

  // ---- Visual FX off: the weights land without moving
  const anim = {};
  for (const off of [false, true]) {
    const q = await open(null, { before: (pg) => pg.addInitScript((off) => { try { localStorage.setItem("reduceMotion:spice-blend", off ? "1" : "0"); } catch (e) {} }, off) });
    anim[off ? "off" : "on"] = await q.evaluate(() => { SpiceBlend.start("stall"); SpiceBlend.setBlend([0, 1, 2, 3]); [0, 2, 4, 4].forEach((s) => SpiceBlend.add(s)); SpiceBlend.taste(); const w = document.querySelector(".weights i.brass"); return getComputedStyle(w).animationName; });
    await done(q, "FX " + (off ? "off" : "on"));
  }
  check("spice-blend: with Visual FX on the weights drop onto the counter; with it off they're just there", anim.on === "sb-weigh" && anim.off === "none", anim);

  // ---- on a phone: a tap on a spice fills the next bowl
  {
    const { devices } = require("@playwright/test");
    const c = await lib.newContext(browser, devices["Pixel 7"]);
    const q = await open(c);
    await q.evaluate(() => SpiceBlend.start("stall"));
    const r = await q.evaluate(() => { const e = document.querySelectorAll("#palette .spice")[2].getBoundingClientRect(); return { x: e.x + e.width / 2, y: e.y + e.height / 2 }; });
    await q.touchscreen.tap(r.x, r.y); await q.waitForTimeout(120);
    check("spice-blend, phone: a tap on a spice fills the next bowl", (await q.evaluate(() => SpiceBlend.cur().join())) === "2", null);
    await done(q, "phone");
    await c.close();
  }
  await ctx.close();

  // ---- the stall's name, SAM LU SPICES, painted on a canvas flap hung from
  // the awning: tucked up under its scallops in the top row between the
  // corner buttons, or on a phone hung on cords just under them. Its letters
  // are inside the screen and clear of the corner buttons, the title, the
  // tastes' count, the rows, the spices and the buttons, on the menu and in
  // both stalls; the page is no taller and the tastes' bowls no smaller than
  // with the flap taken down; no "made by" line
  {
    const { devices } = require("@playwright/test");
    const mob = (w, h) => ({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
    const SIGN = () => {
      const s = window.SpiceBlend && SpiceBlend.sign && SpiceBlend.sign();
      if (!s) return null;
      const el = document.getElementById("awning-name"), rg = document.createRange();
      rg.selectNodeContents(el);
      const t = rg.getBoundingClientRect();
      const hit = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.left < t.right && r.right > t.left && r.top < t.bottom && r.bottom > t.top; };
      const over = [...document.querySelectorAll(".nav-back-games, .gs-corner > *, .title, .tries, #rows .row, #palette .spice, #tools button, .stall .keys, #record")]
        .filter((e) => getComputedStyle(e).visibility !== "hidden").filter(hit).map((e) => e.id || e.className || e.tagName);
      const cord = parseFloat(getComputedStyle(el).getPropertyValue("--cord")) || 0;
      // the page's height and the bowls' size, and both again with the flap taken down
      const bowl = () => parseFloat(getComputedStyle(document.getElementById("rows")).getPropertyValue("--bowl")) || 0;
      const sh = document.documentElement.scrollHeight, b = bowl(), at = el.nextSibling, home = el.parentNode;
      el.remove(); window.dispatchEvent(new Event("resize"));
      const shBare = document.documentElement.scrollHeight, bBare = bowl();
      home.insertBefore(el, at); window.dispatchEvent(new Event("resize"));
      return { text: s.text.trim(), low: s.low, size: s.size, x: Math.round(t.left), y: Math.round(t.top), right: Math.round(t.right), bottom: Math.round(t.bottom),
        top: Math.round(s.y), hangs: s.low ? s.y - cord <= 27 : s.y <= 26, W: innerWidth, H: innerHeight, sh, shBare, bowl: b, bowlBare: bBare, over,
        madeBy: /made by/i.test(document.body.innerText) };
    };
    for (const [label, opts] of [["1280x900", {}], ["1366x657", { viewport: { width: 1366, height: 657 } }], ["1280x600", { viewport: { width: 1280, height: 600 } }],
      ["Pixel 7", devices["Pixel 7"]], ["390x844", mob(390, 844)], ["360x640", mob(360, 640)], ["320x568", mob(320, 568)], ["375x553", mob(375, 553)], ["360x560", mob(360, 560)],
      ["Pixel 7 sideways", devices["Pixel 7 landscape"]]]) {
      const c = await lib.newContext(browser, opts);
      const q = await open(c);
      const seen = { menu: await q.evaluate(SIGN) };
      for (const m of ["stall", "bazaar"]) { await q.evaluate((m) => window.SpiceBlend && SpiceBlend.start(m), m); await q.waitForTimeout(150); seen[m] = await q.evaluate(SIGN); }
      const bad = Object.entries(seen).filter(([k, r]) => !r || r.text !== "SAM LU SPICES" || !r.hangs || r.size < 12 || r.x < 0 || r.right > r.W || r.y < 0 || r.bottom > r.H ||
        (k !== "menu" && r.over.length) || (k === "menu" && r.over.some((o) => /nav-back|gs-|toggle/.test(o))) || r.sh > Math.max(r.H, r.shBare) || r.bowl < r.bowlBare || r.madeBy);
      check("spice-blend, " + label + ": SAM LU SPICES is painted on a flap hung from the awning, inside the screen and clear of the corner buttons, the title and the play; the page no taller and the bowls no smaller than without it",
        bad.length === 0, bad.length ? Object.fromEntries(bad) : Object.fromEntries(Object.entries(seen).map(([k, r]) => [k, (r.low ? "low " : "top row ") + r.size + "px"])));
      await done(q, "awning name, " + label);
      await c.close();
    }
    // with Visual FX on the flap sways a little on its hooks; off, it hangs still
    const sway = {}, cs = await lib.newContext(browser);
    for (const off of [false, true]) {
      const q = await open(cs, { before: (pg) => pg.addInitScript((off) => { try { localStorage.setItem("reduceMotion:spice-blend", off ? "1" : "0"); } catch (e) {} }, off) });
      sway[off ? "off" : "on"] = await q.evaluate(() => { const e = document.getElementById("awning-name"); return e ? getComputedStyle(e).animationName : null; });
      await done(q, "awning name FX " + (off ? "off" : "on"));
    }
    await cs.close();
    check("spice-blend: with Visual FX on the awning's name flap sways a little; with it off it hangs still", sway.on === "sb-sway" && sway.off === "none", sway);
  }

  // ---- the weights drop onto the counter once, as their taste is weighed;
  // a spice poured or taken back afterwards (the board drawn again) leaves
  // every weight on the board still, the last taste's included. Read as each
  // weight's own animation, which stays set until the board is drawn again.
  {
    const wc = await lib.newContext(browser);
    const got = {};
    for (const off of [false, true]) {
      const q = await open(wc, { before: (pg) => pg.addInitScript((off) => { try { localStorage.setItem("reduceMotion:spice-blend", off ? "1" : "0"); } catch (e) {} }, off) });
      got[off ? "off" : "on"] = await q.evaluate(() => {
        const dropping = () => [...document.querySelectorAll(".weights i:not(.none)")].filter((i) => getComputedStyle(i).animationName === "sb-weigh").length;
        const all = () => document.querySelectorAll(".weights i:not(.none)").length;
        SpiceBlend.start("stall"); SpiceBlend.setBlend([0, 1, 2, 3]);
        [0, 1, 3, 2].forEach((i) => SpiceBlend.add(i)); SpiceBlend.taste();          // 2 brass, 2 wood
        const first = { dropping: dropping(), all: all() };
        [0, 2, 1, 3].forEach((i) => SpiceBlend.add(i)); SpiceBlend.taste();          // 2 brass, 2 wood
        const second = { dropping: dropping(), all: all() };
        SpiceBlend.add(4);
        const poured = { dropping: dropping(), all: all() };
        SpiceBlend.takeBack();
        const takenBack = { dropping: dropping(), all: all() };
        return { first, second, poured, takenBack };
      });
      await done(q, "weights, FX " + (off ? "off" : "on"));
    }
    await wc.close();
    const on = got.on, off = got.off;
    check("spice-blend, Visual FX on: a taste's weights drop onto the counter as it is weighed (its own only); a spice poured or taken back leaves every weight still",
      on.first.dropping === 4 && on.second.dropping === 4 && on.second.all === 8 && on.poured.dropping === 0 && on.poured.all === 8 && on.takenBack.dropping === 0, on);
    check("spice-blend, Visual FX off: the weights never drop in, they are simply there", [off.first, off.second, off.poured, off.takenBack].every((s) => s.dropping === 0), off);
  }

  // ---- a taste's weights lie in one row, a weight a bowl (four at the
  // stall, five at the bazaar), on a laptop and on the smallest phone, the
  // page no wider than the screen
  {
    const { devices } = require("@playwright/test");
    const lc = {}, bad = [];
    for (const [label, opts] of [["1280x900", { viewport: { width: 1280, height: 900 } }], ["Pixel 7", devices["Pixel 7"]], ["320x568", { viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true }]]) {
      const c = await lib.newContext(browser, opts);
      const q = await open(c);
      for (const mode of ["stall", "bazaar"]) {
        const r = await q.evaluate((mode) => {
          SpiceBlend.start(mode); const k = mode === "stall" ? 4 : 5; SpiceBlend.setBlend(Array.from({ length: k }, (_, i) => i));
          // two tastes that don't win: some in place, some out of place
          Array.from({ length: k }, (_, i) => (i === 2 ? 3 : i === 3 ? 2 : i)).forEach((i) => SpiceBlend.add(i)); SpiceBlend.taste();
          Array.from({ length: k }, (_, i) => (i + 1) % k).forEach((i) => SpiceBlend.add(i)); SpiceBlend.taste();
          const rows = [...document.querySelectorAll("#rows .row")].slice(0, 2).map((row) => [...row.querySelectorAll(".weights i")].map((i) => Math.round(i.getBoundingClientRect().top)));
          return { k, rows: rows.map((t) => ({ n: t.length, lines: new Set(t).size })), sw: document.documentElement.scrollWidth, vw: document.documentElement.clientWidth };
        }, mode);
        lc[label + " " + mode] = r;
        if (r.rows.some((x) => x.n !== r.k || x.lines !== 1) || r.sw > r.vw) bad.push(label + " " + mode);
      }
      await done(q, "weights in a row, " + label);
      await c.close();
    }
    check("spice-blend: a taste's weights lie in one row, one a bowl (4 at the stall, 5 at the bazaar), on a laptop and a phone, no sideways scroll", bad.length === 0, bad.length ? bad : lc);
  }

  // ---- a spice taken back (Backspace, or a tap on its bowl): with Visual FX
  // on it goes as it came, the pour played backwards, its bowl shrinking away
  // where it stood while any after it slide along into the gap; the row
  // itself changes at once. With FX off it is simply gone.
  {
    const tc = await lib.newContext(browser);
    const got = {};
    for (const off of [false, true]) {
      const q = await open(tc, { before: (pg) => pg.addInitScript((off) => { try { localStorage.setItem("reduceMotion:spice-blend", off ? "1" : "0"); } catch (e) {} }, off) });
      got[off ? "off" : "on"] = await q.evaluate(() => {
        const look = () => {
          const cells = document.querySelector("#rows .row.now .cells"), ghost = cells.querySelector(".bowl.leaving");
          const slid = [...cells.querySelectorAll(".bowl:not(.leaving)")].filter((b) => b.getAnimations().length).length;
          return { cur: SpiceBlend.cur().join(), ghost: !!ghost && ghost.getAnimations().length > 0, ghostColor: ghost ? ghost.getAttribute("aria-label") : null, slid };
        };
        SpiceBlend.start("stall");
        [0, 4, 1].forEach((i) => SpiceBlend.add(i));
        SpiceBlend.takeBack();                                             // the last: turmeric
        const back = look();
        document.querySelector('#rows .row.now .bowl[data-at="0"]').click();   // the first: saffron, lavender slides along
        const tapped = look();
        return { back, tapped };
      });
      // and the bowl taken back is soon gone from the row
      got[off ? "off" : "on"].cleared = await q.waitForFunction(() => !document.querySelector("#rows .bowl.leaving"), null, { timeout: 4000 }).then(() => true, () => false);
      await done(q, "take back, FX " + (off ? "off" : "on"));
    }
    await tc.close();
    const on = got.on, off = got.off;
    check("spice-blend, Visual FX on: a spice taken back shrinks away where it stood (Backspace or a tap), the bowls after it slide along, the row changed at once",
      on.back.cur === "0,4" && on.back.ghost && on.back.ghostColor === "turmeric" && on.tapped.cur === "4" && on.tapped.ghost && on.tapped.ghostColor === "saffron" && on.tapped.slid >= 1 && on.cleared, on);
    check("spice-blend, Visual FX off: a spice taken back is simply gone, nothing slides", off.back.cur === "0,4" && !off.back.ghost && off.tapped.cur === "4" && !off.tapped.ghost && off.tapped.slid === 0 && off.cleared, off);
  }

  // ---- the breeze over the stall: the awning's canvas ripples (folds of
  // shade running along it, inside its scalloped edge) and a pinch of dust
  // drifts up off each spice's heap on the counter (three motes a bowl, none
  // on the tastes), all of it taking no clicks and adding no scroll, with
  // Visual FX on and off; every mote's whole path keeps over its own spice's
  // box, short of the spice above. With FX on it all moves, on the menu, in a
  // blend and on the end card; a paused blend holds it (the name flap too)
  // and it moves again after; turned off on the way it stops where it is
  // (each one's own clock kept, never sent back); with FX off from the start
  // it holds still, some motes risen and showing, some faded.
  {
    const { devices } = require("@playwright/test");
    const fxAt = (off) => ({ before: (pg) => pg.addInitScript((off) => { try { localStorage.setItem("reduceMotion:spice-blend", off ? "1" : "0"); } catch (e) {} }, off) });
    const parts = () => [document.querySelector(".awning i"), ...document.querySelectorAll("#palette .dust b")].filter(Boolean);
    const look = (q) => q.evaluate((parts) => {
      const all = new Function("return " + parts)()();
      const r = document.querySelector(".awning i"), motes = [...document.querySelectorAll("#palette .dust b")];
      const st = (e) => { const a = e.getAnimations()[0]; return { t: a ? a.currentTime : null, run: !!a && a.playState === "running", tr: getComputedStyle(e).transform, o: +(+getComputedStyle(e).opacity).toFixed(3) }; };
      return {
        ripple: !!r && r.parentElement.classList.contains("awning") && getComputedStyle(r).backgroundImage.startsWith("repeating-linear-gradient(") && getComputedStyle(r).pointerEvents === "none",
        spices: document.querySelectorAll("#palette .spice").length, motes: motes.length, rowsDust: document.querySelectorAll("#rows .dust, #over .dust").length,
        quiet: motes.every((m) => getComputedStyle(m).pointerEvents === "none" && m.closest("[aria-hidden=true]")),
        all: all.map(st)
      };
    }, parts.toString());
    const scrolls = (q) => q.evaluate(() => {
      const sizes = () => [document.documentElement, ...document.querySelectorAll(".panel")].map((e) => e.scrollWidth + "x" + e.scrollHeight).join();
      const hide = [document.querySelector(".awning i"), ...document.querySelectorAll(".dust")].filter(Boolean);
      const a = sizes(); hide.forEach((e) => (e.style.display = "none")); const b = sizes(); hide.forEach((e) => (e.style.display = ""));
      return a === b;
    });
    // every mote's whole path, each a moment at a time: over its own spice's
    // box, never over another spice (the one above it in the palette)
    const paths = (q) => q.evaluate(() => {
      const motes = [...document.querySelectorAll("#palette .dust b")], spices = [...document.querySelectorAll("#palette .spice")].map((s) => s.getBoundingClientRect());
      const bad = [];
      for (let t = 0; t <= 4600; t += 115) for (const m of motes) {
        const a = m.getAnimations()[0]; if (!a) { bad.push("no motion"); continue; }
        a.currentTime = t;
        if (+getComputedStyle(m).opacity < 0.05) continue;
        const b = m.getBoundingClientRect(), own = m.closest(".spice").getBoundingClientRect();
        const cx = (b.left + b.right) / 2;
        if (cx < own.left || cx > own.right) bad.push("off its spice at " + t);
        if (spices.some((s) => s !== own && s.left < b.right && b.left < s.right && s.top < b.bottom && b.top < s.bottom && s.bottom <= own.top + 1)) bad.push("over the spice above at " + t);
      }
      return bad.slice(0, 6);
    });
    const advanced = (a, b, n) => b.all.length === a.all.length && b.all.every((x, k) => x.t > a.all[k].t + n);
    const moves = async (q) => {
      const a = await look(q);
      await q.waitForFunction(({ parts, t }) => { const all = new Function("return " + parts)()(); return all.length === t.length && all.every((e, k) => { const x = e.getAnimations()[0]; return !!x && x.currentTime > t[k] + 600; }); }, { parts: parts.toString(), t: a.all.map((x) => x.t || 0) }, { timeout: 8000, polling: 100 }).catch(() => {});
      const b = await look(q);
      const changed = b.all.filter((x, k) => x.tr !== a.all[k].tr || x.o !== a.all[k].o).length;
      return { n: a.all.length, changed, ripple: [a.all[0] && a.all[0].tr.slice(7, 40), b.all[0] && b.all[0].tr.slice(7, 40)],
        moved: a.all.length > 1 && advanced(a, b, 600) && b.all[0].tr !== a.all[0].tr && changed >= b.all.length * 0.8 && b.all.every((x) => x.run) };
    };
    const still = async (q) => {
      await q.waitForFunction((parts) => new Function("return " + parts)()().every((e) => e.getAnimations().every((x) => x.playState !== "running" && !x.pending)), parts.toString(), { timeout: 5000 }).catch(() => {});
      const a = await look(q); await q.waitForTimeout(700); const b = await look(q);
      const flap = await q.evaluate(() => document.getElementById("awning-name").getAnimations().map((x) => x.playState).join());
      return { n: b.all.length, flap, o: b.all.slice(1).map((x) => x.o), t: b.all.map((x) => x.t),
        still: b.all.length > 1 && JSON.stringify(a.all) === JSON.stringify(b.all) && b.all.every((x) => !x.run) && !/running/.test(flap) };
    };
    const touch = (w, h) => ({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
    for (const [label, opts] of [["1280x900", {}], ["1366x657", { viewport: { width: 1366, height: 657 } }], ["1280x600", { viewport: { width: 1280, height: 600 } }],
      ["1707x890 at 1.5", { viewport: { width: 1707, height: 890 }, deviceScaleFactor: 1.5 }], ["Pixel 7", devices["Pixel 7"]], ["320x568", touch(320, 568)], ["sideways 844x390", touch(844, 390)]]) {
      const c = await lib.newContext(browser, opts);
      const seen = {};
      for (const off of [false, true]) {
        const q = await lib.open(c, base, "games/spice-blend/", fxAt(off));
        const menu = Object.assign(await look(q), { noScroll: await scrolls(q) });
        const blends = {};
        for (const m of ["stall", "bazaar"]) {
          await q.evaluate((m) => SpiceBlend.start(m), m); await q.waitForTimeout(200);
          blends[m] = Object.assign(await look(q), { noScroll: await scrolls(q) });
          if (off) blends[m].paths = await paths(q);
        }
        for (const r of [menu, blends.stall, blends.bazaar]) delete r.all;
        seen[off ? "off" : "on"] = { menu, stall: blends.stall, bazaar: blends.bazaar, errs: q.errs.length };
        await q.close();
      }
      const ok = (r, n) => r.ripple && r.spices === n && r.motes === n * 3 && r.rowsDust === 0 && r.quiet && r.noScroll === true && (!r.paths || r.paths.length === 0);
      check("spice-blend, " + label + ": the awning's ripple and the spices' dust (three motes a spice, none on the tastes) take no clicks and add no scroll, on the menu and in both blends, with Visual FX on and off; every mote's path keeps over its own spice, short of the one above",
        ["on", "off"].every((k) => ok(seen[k].menu, 6) && ok(seen[k].stall, 6) && ok(seen[k].bazaar, 8) && seen[k].errs === 0), seen);
      await c.close();
    }
    const sc = await lib.newContext(browser);
    let q = await lib.open(sc, base, "games/spice-blend/", fxAt(false));
    const onMenu = await moves(q);
    await q.evaluate(() => SpiceBlend.start("stall")); await q.waitForTimeout(200);
    const inBlend = await moves(q);
    await q.keyboard.press("p");
    await q.waitForFunction(() => document.body.classList.contains("stall-held"), null, { timeout: 5000 }).catch(() => {});
    const held = await still(q);
    await q.keyboard.press("p");
    await q.waitForFunction(() => !document.body.classList.contains("stall-held"), null, { timeout: 5000 }).catch(() => {});
    const again = await moves(q);
    check("spice-blend, Visual FX on: the awning ripples and the spice dust drifts up, on the menu and in a blend; a paused blend holds them (and the name flap) where they are, and they move again after",
      onMenu.moved && inBlend.moved && held.still && again.moved, { onMenu, inBlend, held, again });
    // FX turned off on the way: judged by each one's own clock, read in the
    // same moment the switch is pressed (a busy machine may let it move on a
    // little before the pause lands, but never back)
    const before = await q.evaluate((parts) => { const t = new Function("return " + parts)()().map((e) => e.getAnimations()[0].currentTime); document.querySelector(".rm-toggle").click(); return t; }, parts.toString());
    const stopped = await still(q);
    await q.evaluate(() => document.querySelector(".rm-toggle").click());
    const on = await moves(q);
    check("spice-blend, Visual FX turned off on the way: the awning's ripple and the dust stop where they are, no jump; on again they move on",
      before.length > 1 && before.every((t, k) => t > 300 && stopped.t[k] >= t && stopped.t[k] < t + 3000) && stopped.still && on.moved, { before: before.slice(0, 4), stopped, on });
    await q.evaluate(() => { SpiceBlend.setBlend([0, 1, 2, 3]); [0, 1, 2, 3].forEach((i) => SpiceBlend.add(i)); SpiceBlend.taste(); });
    await q.waitForFunction(() => !document.getElementById("over").hidden, null, { timeout: 8000 }).catch(() => {});
    const atEnd = await moves(q);
    check("spice-blend, Visual FX on: on the end card the awning ripples and the dust drifts on", atEnd.moved, atEnd);
    check("spice-blend (breeze): no page errors", q.errs.length === 0, q.errs);
    await q.close();
    q = await lib.open(sc, base, "games/spice-blend/", fxAt(true));
    await q.evaluate(() => SpiceBlend.start("stall")); await q.waitForTimeout(200);
    const off = await still(q);
    check("spice-blend, Visual FX off: the awning and the dust hold still where they start, some motes risen and showing, some faded",
      off.still && off.t.every((t) => t === 0) && off.o.filter((o) => o >= 0.3).length >= 4 && off.o.some((o) => o < 0.3), off);
    await q.close();
    await sc.close();
  }
};
