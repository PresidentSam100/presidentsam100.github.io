// Stone Garden: the menu takes 1 to 4 for the opponent and B or W for your
// stones (shown on them, the picks kept) and Space or Enter begins; a stone
// turns exactly the lines it closes, and where it closes none it can't go;
// a keeper answers each move with one of its own, a friend's game waits for
// the other colour; a side with no move passes, saying so; the master takes a
// corner it's given; Undo goes back to before your last move and Hint rings
// a good one; the arrows and Enter play from the keyboard, but not while
// paused, and their keycaps are on the board (the arrows on the frame, Enter
// on the cursor's place; none on a phone); the full garden is counted on the
// end card and kept in the record, the card ignoring Space for a moment, then
// playing again, and
// Backspace going to the menu; with Visual FX on a stone turns over where
// it lies, off without the turning motion; on a phone a tap on a ringed place puts a stone there;
// the turn line sits in the middle of the tally whatever the two names; and
// Hint, Undo, New game and Menu have their words and keycaps in the middle
// of the button's face; and the garden's name board, "Sam Lu Garden", stands
// in the moss at its edge, clear of everything, adding no scroll.
module.exports = async ({ browser, base, check, lib }) => {
  const ctx = await lib.newContext(browser);
  const open = (c, opts) => lib.open(c || ctx, base, "games/stone-garden/", opts);
  const done = async (p, what) => { check("stone-garden " + what + ": no page errors", p.errs.length === 0, p.errs); await p.close(); };
  const idle = (p) => p.waitForFunction(() => !StoneGarden.busy(), null, { timeout: 10000 });
  const wait = (p, ms) => p.evaluate((ms) => new Promise((r) => setTimeout(r, ms)), ms);

  // ---- the menu
  let p = await open();
  // (the keycaps of the two rows sit on the names, the b in each button)
  const caps = await p.evaluate(() => [...document.querySelectorAll("#pick-foe button, #pick-colour button, #play")].map((b) => (b.querySelector("[data-gs-key]") || b).getAttribute("data-gs-key")));
  await p.keyboard.press("3"); await p.keyboard.press("w"); await p.waitForTimeout(80);
  const picked = await p.evaluate(() => ({ foe: StoneGarden.foe(), mine: StoneGarden.mine(), kept: [localStorage.getItem("stonegarden_foe"), localStorage.getItem("stonegarden_colour")] }));
  await p.keyboard.press("4"); await p.waitForTimeout(80);
  const friendRows = await p.evaluate(() => document.getElementById("pick-colour").hidden);
  await p.keyboard.press("2"); await p.keyboard.press("b");
  await p.keyboard.press("Space"); await p.waitForTimeout(200);
  const began = await p.evaluate(() => ({ state: StoneGarden.state(), foe: StoneGarden.foe(), turn: StoneGarden.turn(), counts: StoneGarden.counts(), moves: StoneGarden.moves().map((m) => m.i).sort((a, b) => a - b) }));
  check("stone-garden: the opponents wear 1 to 4, your stones B and W, Begin Space or Enter; the picks are kept, a friend hides the colours, and Space begins with the four stones in the middle and black's four moves",
    caps.join() === "1,2,3,4,B,W,Space or Enter" && picked.foe === "master" && picked.mine === -1 && picked.kept.join() === "master,w" && friendRows &&
      began.state === "play" && began.foe === "monk" && began.turn === 1 && began.counts.b === 2 && began.counts.w === 2 && began.moves.join() === "19,26,37,44",
    { caps, picked, friendRows, began });

  // ---- the rules: a stone turns what it closes; where it closes nothing it can't go
  const rules = await p.evaluate(() => {
    const R = StoneGarden.rules, b = R.fresh();
    const nowhere = R.flipsFor(b, 0, 1).length;          // a corner at the start closes nothing
    const d3 = R.flipsFor(b, 19, 1);                       // d3 for black closes d4
    // a stone closing two lines at once: white at e4 and d5 surrounded
    const b2 = new Array(64).fill(0);
    b2[27] = -1; b2[36] = -1; b2[45] = 1; b2[26] = -1; b2[25] = 1;   // d4,e5 white with f6 black; c4 white with b4 black
    const two = R.flipsFor(b2, 18, 1).sort((a, c) => a - c);          // c3: the diagonal c3-d4-e5-f6 only
    const three = R.flipsFor(b2, 27 - 9, 1);
    return { nowhere, d3, two, three };
  });
  check("stone-garden: a stone turns exactly the stones it closes (d3 turns d4; c3 turns d4 and e5 on the slant), and closes nothing in a bare corner",
    rules.nowhere === 0 && rules.d3.join() === "27" && rules.two.join() === "27,36", rules);
  // ...in play: a bare corner does nothing; d3 puts a stone and the monk answers
  await p.evaluate(() => StoneGarden.play(0)); await p.waitForTimeout(100);
  const still = await p.evaluate(() => StoneGarden.counts());
  await p.evaluate(() => StoneGarden.play(19)); await idle(p);
  const answered = await p.evaluate(() => ({ turn: StoneGarden.turn(), counts: StoneGarden.counts(), board: StoneGarden.board() }));
  check("stone-garden: a place that closes nothing takes no stone; d3 turns d4, and the monk answers with a move of its own",
    still.b === 2 && still.w === 2 && answered.turn === 1 && answered.counts.b + answered.counts.w === 6, { still, answered: answered.counts });
  // ---- Undo goes back to before your move; Hint rings a move you can make
  await p.keyboard.press("u"); await idle(p);
  const undone = await p.evaluate(() => ({ counts: StoneGarden.counts(), turn: StoneGarden.turn() }));
  await p.keyboard.press("h"); await p.waitForTimeout(100);
  const hinted = await p.evaluate(() => ({ at: StoneGarden.hintAt(), ok: StoneGarden.moves().some((m) => m.i === StoneGarden.hintAt()), ringed: !!document.querySelector(".cell.hint") }));
  check("stone-garden: U takes your move and the keeper's answer back; H rings a move you can make", undone.counts.b === 2 && undone.counts.w === 2 && undone.turn === 1 && hinted.ok && hinted.ringed, { undone, hinted });
  // ---- the arrows and Enter play from the keyboard, but not while paused
  // (Enter on the pause card is Resume: it puts no stone either way)
  const pausedUp = () => p.evaluate(() => !document.querySelector(".gs-pause:not(.gs-dialog)").hidden);
  await p.keyboard.press("p"); await p.waitForTimeout(120);
  const wasPaused = await pausedUp();
  await p.keyboard.press("ArrowDown"); await p.keyboard.press("Enter"); await p.waitForTimeout(150);
  const pausedCounts = await p.evaluate(() => StoneGarden.counts());
  if (await pausedUp()) { await p.keyboard.press("p"); await p.waitForTimeout(150); }
  await p.keyboard.press("ArrowLeft");   // (the first arrow only shows the cursor)
  const path = await p.evaluate(() => ({ c: StoneGarden.cursor() }));
  // walk the cursor from where it is to d3, then Enter
  const keys = [];
  { let r = Math.floor(path.c / 8), c = path.c % 8; const tr = 2, tc = 3; while (r !== tr) { keys.push(r < tr ? "ArrowDown" : "ArrowUp"); r += r < tr ? 1 : -1; } while (c !== tc) { keys.push(c < tc ? "ArrowRight" : "ArrowLeft"); c += c < tc ? 1 : -1; } }
  for (const k of keys) await p.keyboard.press(k);
  await p.keyboard.press("Enter"); await idle(p);
  const keyed = await p.evaluate(() => ({ d3: StoneGarden.board()[19], counts: StoneGarden.counts() }));
  check("stone-garden: paused, Enter puts no stone; resumed, the arrows walk the ringed cursor and Enter puts a stone there",
    wasPaused && pausedCounts.b === 2 && pausedCounts.w === 2 && keyed.d3 === 1 && keyed.counts.b + keyed.counts.w === 6, { pausedCounts, keyed });
  await done(p, "menu and play");

  // ---- a pass: white has no move, so black goes again, and the line says so
  p = await open();
  const pass = await p.evaluate(() => new Promise((res) => {
    localStorage.setItem("stonegarden_foe", "friend");
    StoneGarden.toMenu(); document.querySelector('#pick-foe button[data-v="friend"]').click(); StoneGarden.start();
    // black at a1..c1 and white at b2 only: after black takes c3 (closing b2), white has no stone left
    const b = new Array(64).fill(0);
    b[0] = 1; b[9] = -1; b[63] = 1; b[54] = -1; b[62] = -1; b[7] = 1;
    StoneGarden.setBoard(b, 1);
    StoneGarden.play(18);
    setTimeout(() => res({ notice: StoneGarden.notice(), line: document.getElementById("turn").textContent, turn: StoneGarden.turn() }), 700);
  }));
  check("stone-garden: when the other colour has no move the line says so and the same colour moves again", /no move/.test(pass.line) && pass.turn === 1, pass);
  await done(p, "pass");

  // ---- the master takes a corner it's offered
  p = await open();
  const corner = await p.evaluate(() => {
    // the opening's four stones, and a black stone at b7 with white behind it at c6:
    // white (the master) can take the a8 corner over it, or play in the middle
    const b = StoneGarden.rules.fresh();
    b[9] = 1; b[18] = -1;
    StoneGarden.toMenu();
    return StoneGarden.rules.flipsFor(b, 0, -1).length > 0 ? (function () {
      document.querySelector('#pick-foe button[data-v="master"]').click();
      StoneGarden.start(); StoneGarden.setBoard(b, -1);
      return StoneGarden.best(5);
    })() : "no corner on offer";
  });
  check("stone-garden: the master takes a corner when it is offered", corner === 0, corner);
  await done(p, "master");

  // ---- the full garden: counted on the end card and kept in the record; the
  // card ignores Space for a moment, then plays again; Backspace goes to the menu
  p = await open();
  // (the early Space goes in the moment the card shows: sent after a round
  // trip, a busy machine could have it land after the card's wait)
  const early = await p.evaluate(() => new Promise((r) => {
    localStorage.removeItem("stonegarden_record_monk");
    StoneGarden.toMenu(); document.querySelector('#pick-foe button[data-v="monk"]').click(); document.querySelector('#pick-colour button[data-v="b"]').click();
    StoneGarden.start();
    const b = new Array(64).fill(1);
    for (let i = 0; i < 20; i++) b[i] = -1;
    b[63] = 0; b[62] = -1; b[55] = -1; b[54] = -1;   // one bare place, which black alone can take
    StoneGarden.setBoard(b, 1);
    const over = document.getElementById("over");
    new MutationObserver((ms, mo) => {
      if (over.hidden) return;
      mo.disconnect();
      document.dispatchEvent(new KeyboardEvent("keydown", { key: " ", code: "Space", bubbles: true }));
      r(StoneGarden.state());
    }).observe(over, { attributes: true, attributeFilter: ["hidden"] });
    StoneGarden.play(63);
  }));
  const card = await p.evaluate(() => ({ title: document.getElementById("over-title").textContent, msg: document.getElementById("over-msg").textContent, stats: document.getElementById("over-stats").textContent, rec: localStorage.getItem("stonegarden_record_monk") }));
  await wait(p, 900);
  await p.keyboard.press("Space"); await p.waitForTimeout(200);
  const again = await p.evaluate(() => StoneGarden.state());
  check("stone-garden: a full garden is counted on the end card (the winner, the score, the record) and kept in the record; Space waits a moment, then plays again",
    card.title === "The garden is yours" && card.msg === "44 to 20" && /against the monk: 1 W/.test(card.stats) && JSON.parse(card.rec).w === 1 && early === "over" && again === "play", { card, early, again });
  await p.evaluate(() => StoneGarden.setBoard(new Array(64).fill(1).map((v, i) => (i < 40 ? 1 : -1)), 1));
  await p.waitForFunction(() => StoneGarden.state() === "over", null, { timeout: 8000 });
  await wait(p, 900);
  await p.keyboard.press("Backspace"); await p.waitForTimeout(200);
  check("stone-garden: Backspace on the end card goes back to the menu", (await p.evaluate(() => StoneGarden.state())) === "menu", await p.evaluate(() => StoneGarden.state()));
  await done(p, "end card");

  // ---- the board's keys, where there's a keyboard: each arrow on the side of
  // the frame it walks the cursor toward, on the cedar (clear of the gravel's
  // edge row), and Enter on the cursor's place, going with it, gone once a
  // mouse press on the board puts the cursor away
  p = await open();
  await p.evaluate(() => { document.querySelector('#pick-foe button[data-v="friend"]').click(); StoneGarden.start(); });
  const boardKeys = () => p.evaluate(() => {
    const f = document.querySelector(".frame").getBoundingClientRect(), g = document.getElementById("board").getBoundingClientRect();
    const at = (sel) => { const e = document.querySelector(sel); const r = e && e.getBoundingClientRect(); return r && r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2, text: e.textContent } : null; };
    const cur = document.querySelector(".cell.cursor"), c = cur && cur.getBoundingClientRect();
    return { f: { l: f.left, r: f.right, t: f.top, b: f.bottom }, g: { l: g.left, r: g.right, t: g.top, b: g.bottom },
      up: at(".caps .up"), down: at(".caps .down"), left: at(".caps .left"), right: at(".caps .right"), enter: at(".caps .enter"),
      cell: c && { l: c.left, r: c.right, b: c.bottom } };
  });
  const k0 = await boardKeys();
  await p.keyboard.press("ArrowRight"); const k1 = await boardKeys();
  await p.keyboard.press("ArrowRight"); const k2 = await boardKeys();
  await p.mouse.click(k2.g.l + 4, k2.g.t + 4); await p.waitForTimeout(80);   // a corner place, where no stone can go
  const k3 = await boardKeys();
  const mx = (k) => (k.f.l + k.f.r) / 2, my = (k) => (k.f.t + k.f.b) / 2;
  const sides = (k) => !!(k.up && k.down && k.left && k.right) && k.up.text === "↑" && k.down.text === "↓" && k.left.text === "←" && k.right.text === "→" &&
    Math.abs(k.up.x - mx(k)) < 2 && k.up.y >= k.f.t && k.up.y <= k.g.t && Math.abs(k.down.x - mx(k)) < 2 && k.down.y >= k.g.b && k.down.y <= k.f.b &&
    Math.abs(k.left.y - my(k)) < 2 && k.left.x >= k.f.l && k.left.x <= k.g.l && Math.abs(k.right.y - my(k)) < 2 && k.right.x >= k.g.r && k.right.x <= k.f.r;
  const onCell = (k) => !!(k.enter && k.cell) && k.enter.text === "Enter" && k.enter.x > k.cell.l && k.enter.x < k.cell.r && Math.abs(k.enter.y - k.cell.b) < 8;
  check("stone-garden: the arrows' keycaps sit on the frame, each on the side it walks toward; Enter's shows on the cursor's place once a key brings the cursor, goes with it, and goes when a mouse press puts the cursor away",
    sides(k0) && !k0.enter && onCell(k1) && onCell(k2) && k2.enter.x > k1.enter.x + 10 && !k3.enter && !k3.cell, { k0, k1, k2, k3 });
  await done(p, "board keys");

  // ---- Visual FX: on, the turned stones turn over in sequence; off, they
  // change colour without the motion
  const turning = {};
  for (const off of [false, true]) {
    const q = await open(null, { before: (pg) => pg.addInitScript((off) => { try { localStorage.setItem("reduceMotion:stone-garden", off ? "1" : "0"); localStorage.setItem("stonegarden_foe", "friend"); } catch (e) {} }, off) });
    turning[off ? "off" : "on"] = await q.evaluate(() => {
      StoneGarden.start(); StoneGarden.play(19);
      const st = document.querySelector('.cell[data-i="27"] .st');
      return { colour: st.className.includes(" b"), anim: getComputedStyle(st).animationName };
    });
    await done(q, "FX " + (off ? "off" : "on"));
  }
  check("stone-garden, FX on: a turned stone turns over; FX off: it turns without the motion", turning.on.colour && turning.on.anim === "sg-turn" && turning.off.colour && turning.off.anim === "none", turning);

  // ---- and the stone turns over where it lies, softly: as round and as big
  // as at rest, its middle on its place's middle, only squeezed across and
  // to no less than half its width (it was squeezed to a sliver), its old
  // face showing first and fading into the new (a laptop and a phone, the
  // turn followed frame by frame)
  {
    const { devices } = require("@playwright/test");
    const inPlace = {};
    for (const [label, opts] of [["laptop", null], ["phone", devices["Pixel 7"]]]) {
      const c = opts ? await lib.newContext(browser, opts) : null;
      const q = await open(c, { before: (pg) => pg.addInitScript(() => { try { localStorage.setItem("reduceMotion:stone-garden", "0"); localStorage.setItem("stonegarden_foe", "friend"); } catch (e) {} }) });
      inPlace[label] = await q.evaluate(() => new Promise((res) => {
        StoneGarden.start();
        const cell = document.querySelector('.cell[data-i="27"]'), rest = cell.querySelector(".st"), w0 = rest.offsetWidth, h0 = rest.offsetHeight;
        StoneGarden.play(19);
        const st = cell.querySelector(".st"), frames = [], t0 = performance.now();
        (function look() {
          const anim = getComputedStyle(st).animationName, m = new DOMMatrix(getComputedStyle(st).transform), c = cell.getBoundingClientRect(), e = st.getBoundingClientRect(), face = getComputedStyle(st, "::before");
          frames.push({ anim, w: st.offsetWidth, h: st.offsetHeight, sx: +m.a.toFixed(3), off: +Math.abs((e.left + e.width / 2) - (c.left + cell.clientLeft + cell.clientWidth / 2)).toFixed(2),
            face: face.content === "none" ? -1 : +(+face.opacity).toFixed(2), faceBg: face.backgroundImage });
          if (performance.now() - t0 < 360) requestAnimationFrame(look);
          else {
            const during = frames.filter((f) => f.anim === "sg-turn");
            res({ w0, h0, frames: during.length, sizes: [...new Set(during.map((f) => f.w + "x" + f.h))], least: Math.min(...during.map((f) => f.sx)), most: Math.max(...during.map((f) => f.sx)), off: Math.max(...during.map((f) => f.off)),
              face0: during.length ? during[0].face : null, faceEnd: during.length ? during[during.length - 1].face : null, oldWhite: during.length ? /255, 255, 255/.test(during[0].faceBg) : false });
          }
        })();
      }));
      await done(q, "turn in place, " + label);
      if (c) await c.close();
    }
    check("stone-garden, FX on: a stone turns over where it lies, as round and as big as at rest and its middle on its place's (only squeezed across), on a laptop and a phone",
      ["laptop", "phone"].every((k) => { const r = inPlace[k]; return r.frames > 5 && r.sizes.length === 1 && r.sizes[0] === r.w0 + "x" + r.h0 && r.w0 === r.h0 && r.least < 0.9 && r.most <= 1 && r.off < 0.75; }), inPlace);
    check("stone-garden, FX on: the turn is soft: the stone narrows to no less than half its width, its old face (white, for a stone black takes) showing at first and faded into the new by the end, on a laptop and a phone",
      ["laptop", "phone"].every((k) => { const r = inPlace[k]; return r.least >= 0.5 && r.face0 >= 0.9 && r.faceEnd >= 0 && r.faceEnd <= 0.1 && r.oldWhite; }), inPlace);
  }

  // ---- on a phone: a tap on a ringed place puts a stone there
  {
    const { devices } = require("@playwright/test");
    const c = await lib.newContext(browser, devices["Pixel 7"]);
    const q = await open(c);
    await q.evaluate(() => { document.querySelector('#pick-foe button[data-v="friend"]').click(); StoneGarden.start(); });
    const r = await q.evaluate(() => { const e = document.querySelector('.cell[data-i="19"]').getBoundingClientRect(); return { x: e.x + e.width / 2, y: e.y + e.height / 2 }; });
    await q.touchscreen.tap(r.x, r.y); await q.waitForTimeout(200);
    const tapped = await q.evaluate(() => StoneGarden.board()[19]);
    const phoneCaps = await q.evaluate(() => [...document.querySelectorAll(".caps kbd")].filter((e) => e.getBoundingClientRect().width > 0).length);
    check("stone-garden, phone: a tap on a ringed place puts a stone there, and the board shows no keycaps", tapped === 1 && phoneCaps === 0, { tapped, phoneCaps });
    await done(q, "phone");
    await c.close();
  }
  // ---- the turn line in the middle of the tally, against every keeper and a
  // friend: the two sides are as wide as each other, whatever their names
  // ("you" beside "the master" put it 16 to 21 px left of the middle on a
  // laptop), on a laptop and a small phone
  {
    const seen = [];
    for (const [w, h, phone] of [[1280, 900, 0], [320, 568, 1]]) {
      const c = await lib.newContext(browser, phone ? { viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: w, height: h } });
      const q = await open(c);
      for (const foe of ["novice", "monk", "master", "friend"]) {
        await q.evaluate((foe) => { StoneGarden.toMenu(); document.querySelector('#pick-foe button[data-v="' + foe + '"]').click(); StoneGarden.start(); }, foe);
        await q.waitForTimeout(150);
        seen.push(Object.assign({ size: w + "x" + h }, await q.evaluate((foe) => {
          const t = document.getElementById("tally").getBoundingClientRect(), r = document.createRange();
          r.selectNodeContents(document.getElementById("turn")); const tr = r.getBoundingClientRect();
          const a = document.getElementById("side-b").getBoundingClientRect(), b = document.getElementById("side-w").getBoundingClientRect();
          return { foe, names: [document.getElementById("name-b").textContent, document.getElementById("name-w").textContent],
            off: +(((tr.left + tr.right) - (t.left + t.right)) / 2).toFixed(1), sides: [+a.width.toFixed(1), +b.width.toFixed(1)] };
        }, foe)));
      }
      check("stone-garden (tally " + w + "x" + h + "): no page errors", q.errs.length === 0, q.errs);
      await q.close();
      await c.close();
    }
    check("stone-garden: the turn line sits in the middle of the tally (within 1 px) and the two sides are as wide as each other, against every keeper and a friend, on a laptop and a small phone",
      seen.every((v) => Math.abs(v.off) <= 1 && Math.abs(v.sides[0] - v.sides[1]) < 1), seen);
  }

  // ---- Hint, Undo, New game and Menu: each word in the middle of its
  // button's face top to bottom, and where there's a keyboard each keycap
  // too (the word sat 1.25 px low and the keycap 2 px low). The first capital
  // is read from the pixels, four to a CSS pixel. The suites keep the web
  // fonts out, so Zen Kaku Gothic New comes as a stand-in face given its own
  // heights (its line sits as Zen Kaku Gothic New's does).
  {
    const { devices } = require("@playwright/test");
    const ZEN = '@font-face { font-family: "Zen Kaku Gothic New"; src: local("Arial"); font-weight: 100 900; ascent-override: 116%; descent-override: 29%; line-gap-override: 0%; }';
    for (const [label, opts] of [["laptop", { deviceScaleFactor: 4 }], ["phone", Object.assign({}, devices["Pixel 7"], { deviceScaleFactor: 4 })]]) {
      const c = await lib.newContext(browser, opts);
      await c.route(/fonts\.googleapis/, (r) => r.fulfill({ contentType: "text/css", body: ZEN }));
      const q = await open(c);
      // (a friend's game, one stone down, so Undo can be pressed and is drawn at full strength)
      await q.evaluate(() => { document.querySelector('#pick-foe button[data-v="friend"]').click(); StoneGarden.start(); });
      await idle(q); await q.evaluate(() => StoneGarden.play(19)); await idle(q); await q.waitForTimeout(150);
      const seen = [];
      for (const id of ["btn-hint", "btn-undo", "btn-new", "btn-menu"]) {
        const g = await q.evaluate((id) => {
          const b = document.getElementById(id), cs = getComputedStyle(b), r = b.getBoundingClientRect();
          const top = r.top + parseFloat(cs.borderTopWidth), foot = r.bottom - parseFloat(cs.borderBottomWidth);
          const t = [...b.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim()), at = t.textContent.search(/\S/), rg = document.createRange();
          rg.setStart(t, at); rg.setEnd(t, at + 1);
          const ch = rg.getBoundingClientRect();
          // the keycap, drawn from the attribute (::after), read through a twin of it drawn the same in its place
          let key = null;
          const ks = getComputedStyle(b, "::after");
          if (b.hasAttribute("data-gs-key") && ks.display !== "none") {
            const twin = document.createElement("span"), st = document.createElement("style");
            for (const prop of ks) twin.style.setProperty(prop, ks.getPropertyValue(prop));
            twin.style.setProperty("content", "normal"); twin.textContent = b.getAttribute("data-gs-key");
            st.textContent = ".twin-of::after { display: none !important; }"; document.head.appendChild(st);
            b.classList.add("twin-of"); b.appendChild(twin);
            const kr = twin.getBoundingClientRect(); key = +((kr.top + kr.bottom) / 2 - (top + foot) / 2).toFixed(2);
            twin.remove(); st.remove(); b.classList.remove("twin-of");
          }
          return { id, disabled: b.disabled, x: r.left, y: r.top, right: r.right, bottom: r.bottom, top, foot, cx0: ch.left, cx1: ch.right, key };
        }, id);
        const clip = { x: Math.floor(g.x), y: Math.floor(g.y), width: Math.ceil(g.right) - Math.floor(g.x), height: Math.ceil(g.bottom) - Math.floor(g.y) };
        const png = (await q.screenshot({ clip })).toString("base64");
        seen.push(await q.evaluate(async ({ png, g, clip }) => {
          const S = 4, img = new Image(); img.src = "data:image/png;base64," + png; await img.decode();
          const cv = document.createElement("canvas"); cv.width = img.width; cv.height = img.height;
          const x = cv.getContext("2d"); x.drawImage(img, 0, 0);
          const d = x.getImageData(0, 0, cv.width, cv.height).data, W = cv.width;
          const lum = (i, j) => { const n = (j * W + i) * 4; return 0.3 * d[n] + 0.59 * d[n + 1] + 0.11 * d[n + 2]; };
          const row = (y) => Math.round((y - clip.y) * S), col = (v) => Math.round((v - clip.x) * S);
          let t = -1, bt = -1;   // the rows the pale capital has ink in, on the cedar face
          for (let j = row(g.top + 0.5); j < row(g.foot); j++) {
            let lit = false; for (let i = col(g.cx0); i < col(g.cx1) && !lit; i++) lit = lum(i, j) > 175;
            if (lit) { if (t < 0) t = j; bt = j; }
          }
          return { id: g.id, disabled: g.disabled, word: t < 0 ? null : +((t + bt + 1) / 2 / S + clip.y - (g.top + g.foot) / 2).toFixed(2), key: g.key };
        }, { png, g, clip }));
      }
      const phone = label === "phone";
      check("stone-garden (" + label + "): Hint, Undo, New game and Menu have their words in the middle of the face top to bottom (within 0.6 px)" + (phone ? " (no keycaps on a phone)" : ", and their keycaps too"),
        seen.every((v) => !v.disabled && v.word !== null && Math.abs(v.word) <= 0.6 && (phone ? v.key === null : v.key !== null && Math.abs(v.key) <= 0.6)), seen);
      await done(q, "buttons " + label);
      await c.close();
    }
  }

  // ---- the garden's name board, "Sam Lu Garden", standing in the moss at the
  // garden's edge: beside the bed where the moss has room, else under the
  // record line; clear of the bed, the tally, the tools, the lines of text
  // and the corner buttons, against a keeper and a friend (whose record line
  // is longer); no "made by" line. In the first screen and adding no scroll
  // wherever the page leaves it room (beside the bed, or 32 px under the
  // record line); where it leaves none (the friend's record on two lines on
  // a 320 px phone, or the stand-in faces' wider tools), just under the
  // record line, adding no more than its own height
  {
    const { devices } = require("@playwright/test");
    const mob = (w, h) => ({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    for (const [label, opts] of [["1280x900", {}], ["1366x657", { viewport: { width: 1366, height: 657 } }], ["1280x600", { viewport: { width: 1280, height: 600 } }],
      ["Pixel 7", devices["Pixel 7"]], ["390x844", mob(390, 844)], ["360x640", mob(360, 640)], ["320x568", mob(320, 568)], ["375x553", mob(375, 553)], ["360x560", mob(360, 560)],
      ["Pixel 7 sideways", devices["Pixel 7 landscape"]]]) {
      const c = await lib.newContext(browser, opts);
      const q = await open(c);
      const seen = [];
      for (const foe of ["monk", "friend"]) {
        await q.evaluate((foe) => { StoneGarden.toMenu(); document.querySelector('#pick-foe button[data-v="' + foe + '"]').click(); StoneGarden.start(); }, foe);
        await q.waitForTimeout(200);
        seen.push(await q.evaluate((foe) => {
          const nb = document.getElementById("nameboard");
          if (!nb) return { foe, missing: true };
          const b = nb.getBoundingClientRect(), cs = getComputedStyle(nb);
          const hits = [...document.querySelectorAll(".title, .tally, .frame, .tools button, .keys, .record, .nav-back-games, .mute-toggle, .motion-toggle, .gs-pause-btn")]
            .filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.height && getComputedStyle(e).visibility !== "hidden" && r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top; })
            .map((e) => e.id || e.className || e.tagName);
          const de = document.documentElement, sh = de.scrollHeight, sw = de.scrollWidth;
          nb.style.display = "none";
          const sh0 = de.scrollHeight, sw0 = de.scrollWidth;
          nb.style.display = "";
          const fr = document.querySelector(".frame").getBoundingClientRect(), rec = document.getElementById("record").getBoundingClientRect();
          const room = b.right <= fr.left || innerHeight - (rec.bottom + scrollY) >= 32;
          return { foe, text: nb.textContent.trim(), size: parseFloat(cs.fontSize), shown: b.width > 0 && b.height > 0 && cs.visibility === "visible",
            box: [Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom)], room,
            placed: room ? b.left >= 0 && b.right <= innerWidth && b.top >= 0 && b.bottom + scrollY <= innerHeight && sh === sh0 && sw === sw0
              : b.left >= 0 && b.right <= innerWidth && b.top >= rec.bottom && b.top - rec.bottom <= 8 && sw === sw0 && sh - sh0 <= b.height + 8,
            hits, madeBy: /made by/i.test(document.body.innerText) };
        }, foe));
      }
      const bad = seen.filter((r) => r.missing || r.text !== "Sam Lu Garden" || r.size < 10 || !r.shown || !r.placed || r.hits.length || r.madeBy);
      check("stone-garden, " + label + ": the name board reads \"Sam Lu Garden\" in the moss at the garden's edge, clear of the bed, the tally, the tools and every line of text, in the first screen adding no scroll where there's room for it, against a keeper and a friend",
        bad.length === 0, bad.length ? bad : seen.map((r) => r.foe + " " + r.size + "px " + r.box.join(",") + (r.room ? "" : " (no room: under the record)")));
      await done(q, "name board, " + label);
      await c.close();
    }
  }
  await ctx.close();

  // ---- the water spout at the garden's edge: a bamboo tube on a pivot that
  // fills from a trickling pipe, tips into a stone basin and knocks back; a
  // layer of its own in the moss across the bed from the name board, under
  // everything, clear of the bed, the words and the buttons, taking no
  // clicks, adding no scroll, there with Visual FX on and off. With
  // FX on it fills and tips, on the menu, in a game and on the end card; a
  // pause holds it where it is and it goes on after; turned off on the way it
  // stops where it is (its own clock kept, never sent back); with FX off from
  // the start it stands still, part filled.
  {
    const { devices } = require("@playwright/test");
    const fxAt = (off) => ({ before: (pg) => pg.addInitScript((off) => { try { localStorage.setItem("reduceMotion:stone-garden", off ? "1" : "0"); } catch (e) {} }, off) });
    const parts = () => [".tube", ".pour", ".stream"].map((k) => document.querySelector(".spout " + k)).filter(Boolean);
    const look = (q) => q.evaluate((parts) => {
      const all = new Function("return " + parts)()(), s = document.querySelector(".spout");
      if (!s) return { missing: true, all: [] };
      const cs = getComputedStyle(s), b = s.getBoundingClientRect();
      const through = [[b.left + b.width * 0.3, b.top + b.height * 0.85], [b.left + b.width * 0.55, b.top + b.height * 0.5], [b.left + b.width * 0.85, b.top + b.height * 0.75]]
        .every(([x, y]) => { const e = document.elementFromPoint(x, y); return !e || !s.contains(e); });
      return { fixed: cs.position, z: cs.zIndex, events: cs.pointerEvents, hidden: s.getAttribute("aria-hidden"), iso: getComputedStyle(document.body).isolation, through,
        parts: s.children.length, placed: s.classList.contains("placed") && cs.visibility === "visible", size: Math.round(b.width) + "x" + Math.round(b.height),
        inside: b.left >= 0 && b.top >= 0 && b.right + scrollX <= document.documentElement.scrollWidth && b.bottom + scrollY <= document.documentElement.scrollHeight,
        // (no piece of it under a word or a button on the page; the cards are
        // opaque, so what is on them is clear of it whatever lies under)
        onWriting: (() => {
          const pieces = [...s.children].map((e) => e.getBoundingClientRect()), out = [];
          const marks = [...document.querySelectorAll("button, kbd, .nameboard .plank, .nameboard .post, .frame")].filter((x) => x.getClientRects().length && !s.contains(x) && !x.closest(".card")).map((x) => [x.id || x.className || x.tagName, x.getBoundingClientRect()]);
          const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
          for (let n = w.nextNode(); n; n = w.nextNode()) { if (!n.textContent.trim() || s.contains(n) || n.parentElement.closest(".card")) continue; const g = document.createRange(); g.selectNodeContents(n); for (const x of g.getClientRects()) if (x.width > 0) marks.push([n.textContent.trim().slice(0, 16), x]); }
          for (const [k, m] of marks) if (pieces.some((p) => p.left < m.right && m.left < p.right && p.top < m.bottom && m.top < p.bottom)) out.push(k);
          return out;
        })(),
        all: all.map((e) => { const a = e.getAnimations()[0]; return { t: a ? a.currentTime : null, run: !!a && a.playState === "running", tr: getComputedStyle(e).transform, o: +(+getComputedStyle(e).opacity).toFixed(3) }; }),
        // (the tube's turn, from its matrix)
        deg: all[0] ? +(Math.atan2(new DOMMatrix(getComputedStyle(all[0]).transform).b, new DOMMatrix(getComputedStyle(all[0]).transform).a) * 180 / Math.PI).toFixed(1) : null };
    }, parts.toString());
    // (judged by the tube, which turns all round; the water keeps its clock)
    const moves = async (q) => {
      const a = await look(q);
      await q.waitForFunction(({ parts, t }) => { const all = new Function("return " + parts)()(); return all.length === t.length && all.every((e, k) => { const x = e.getAnimations()[0]; return !!x && x.currentTime > t[k] + 600; }); }, { parts: parts.toString(), t: a.all.map((x) => x.t || 0) }, { timeout: 8000, polling: 100 }).catch(() => {});
      const b = await look(q);
      return { a: a.all.map((x) => Math.round(x.t)), tube: [a.all[0] && a.all[0].tr, b.all[0] && b.all[0].tr],
        moved: a.all.length === 3 && b.all.length === 3 && b.all.every((x, k) => x.t > a.all[k].t + 600 && x.run) && b.all[0].tr !== a.all[0].tr };
    };
    const still = async (q) => {
      await q.waitForFunction((parts) => new Function("return " + parts)()().every((e) => e.getAnimations().every((x) => x.playState !== "running" && !x.pending)), parts.toString(), { timeout: 5000 }).catch(() => {});
      const a = await look(q); await q.waitForTimeout(700); const b = await look(q);
      return { t: b.all.map((x) => x.t), deg: b.deg, still: b.all.length === 3 && JSON.stringify(a.all) === JSON.stringify(b.all) && b.all.every((x) => !x.run) };
    };
    const touch = (w, h) => ({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
    for (const [label, opts] of [["1280x900", {}], ["1366x657", { viewport: { width: 1366, height: 657 } }], ["1280x600", { viewport: { width: 1280, height: 600 } }],
      ["1707x890 at 1.5", { viewport: { width: 1707, height: 890 }, deviceScaleFactor: 1.5 }], ["Pixel 7", devices["Pixel 7"]], ["320x568", touch(320, 568)], ["sideways 844x390", touch(844, 390)],
      // (between: the name board under the record line, the moss at the sides narrow)
      ["900x700", { viewport: { width: 900, height: 700 } }], ["tablet 768x1024", touch(768, 1024)]]) {
      const c = await lib.newContext(browser, opts);
      const seen = {};
      for (const off of [false, true]) {
        const q = await lib.open(c, base, "games/stone-garden/", fxAt(off));
        const sh = () => q.evaluate(() => { const s = document.querySelector(".spout"); if (!s) return null; const sz = () => [document.documentElement, ...document.querySelectorAll(".panel")].map((e) => e.scrollWidth + "x" + e.scrollHeight).join(); const a = sz(); s.style.display = "none"; const b = sz(); s.style.display = ""; return a === b; });
        const menu = Object.assign(await look(q), { noScroll: await sh() });
        await q.evaluate(() => StoneGarden.start()); await q.waitForTimeout(250);
        const game = Object.assign(await look(q), { noScroll: await sh() });
        delete menu.all; delete game.all;
        seen[off ? "off" : "on"] = { menu, game, errs: q.errs.length };
        await q.close();
      }
      const ok = (r) => !r.missing && r.fixed === "absolute" && r.placed && r.z === "-1" && r.events === "none" && r.hidden === "true" && r.iso === "isolate" && r.through && r.parts === 8 && r.inside && r.onWriting.length === 0 && r.noScroll === true;
      check("stone-garden, " + label + ": the bamboo water spout stands in the moss across the bed from the name board, under everything, clear of the bed, the words and the buttons, taking no clicks, adding no scroll, on the menu and in a game, with Visual FX on and off",
        ["on", "off"].every((k) => ok(seen[k].menu) && ok(seen[k].game) && seen[k].errs === 0), seen);
      await c.close();
    }
    const sc = await lib.newContext(browser);
    let q = await lib.open(sc, base, "games/stone-garden/", fxAt(false));
    const onMenu = await moves(q);
    await q.evaluate(() => { document.querySelector('#pick-foe button[data-v="friend"]').click(); StoneGarden.start(); }); await q.waitForTimeout(250);
    const inGame = await moves(q);
    await q.keyboard.press("p");
    await q.waitForFunction(() => document.body.classList.contains("spout-held"), null, { timeout: 5000 }).catch(() => {});
    const held = await still(q);
    await q.keyboard.press("p");
    await q.waitForFunction(() => !document.body.classList.contains("spout-held"), null, { timeout: 5000 }).catch(() => {});
    const again = await moves(q);
    check("stone-garden, Visual FX on: the water spout fills and tips, on the menu and in a game; a pause holds it where it is, and it goes on after",
      onMenu.moved && inGame.moved && held.still && again.moved, { onMenu, inGame, held, again });
    // FX turned off on the way: judged by its own clock, read in the same
    // moment the switch is pressed (a busy machine may let it go on a little
    // before the pause lands, but never back)
    const before = await q.evaluate((parts) => { const t = new Function("return " + parts)()().map((e) => e.getAnimations()[0].currentTime); document.querySelector(".rm-toggle").click(); return t; }, parts.toString());
    const stopped = await still(q);
    await q.evaluate(() => document.querySelector(".rm-toggle").click());
    const on = await moves(q);
    check("stone-garden, Visual FX turned off on the way: the water spout stops where it is, no jump; on again it goes on",
      before.length === 3 && before.every((t, k) => t > 300 && stopped.t[k] >= t && stopped.t[k] < t + 3000) && stopped.still && on.moved, { before, stopped, on });
    // (one bare place left, which black alone can take: the garden is full)
    await q.evaluate(() => { const b = new Array(64).fill(1); for (let i = 0; i < 20; i++) b[i] = -1; b[63] = 0; b[62] = -1; b[55] = -1; b[54] = -1; StoneGarden.setBoard(b, 1); StoneGarden.play(63); });
    await q.waitForFunction(() => !document.getElementById("over").hidden, null, { timeout: 15000 }).catch(() => {});
    const over = await q.evaluate(() => !document.getElementById("over").hidden);
    const atEnd = await moves(q);
    check("stone-garden, Visual FX on: on the end card the water spout goes on", over && atEnd.moved, { over, atEnd });
    check("stone-garden (water spout): no page errors", q.errs.length === 0, q.errs);
    await q.close();
    q = await lib.open(sc, base, "games/stone-garden/", fxAt(true));
    const off = await still(q);
    check("stone-garden, Visual FX off: the water spout stands still where it starts, part filled (its open end still up)",
      off.still && off.t.every((t) => t === 0) && off.deg > 5 && off.deg < 18, off);
    await q.close();
    await sc.close();
  }
};
