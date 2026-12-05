// Steamfitter: every level flows tank-to-drain when solved and doesn't start
// solved; Puzzle boards never start solved and get junctions from level 3;
// tees / junctions / crossovers keep their own type on the flow path (so the
// water is drawn through the junction, or under the bridge); the editor's
// Junction and Crossover tools; spaces in a level name. Puzzle boards deal at
// once (no runaway path carve) and still deal when every carve gives up;
// Panic's hover ghost shows the queued pipe you picked. The mode bar asks
// before it throws away a run or an unsaved level, and "del" asks first.
// A slow load's out-of-order first frame doesn't step the clock back. A
// connecting turn's bonus and a dry pipe's fee are written where they're scored.
const HOOKS = [
  ["window.PipeMania = {", `window.PipeMania = {
    __n: function () { return LV.length; },
    __load: function (i) { loadLevelData(LV[i], i); return traceConnected(); },
    __solveAndFlow: function (i) { grid = gridFromString(LV[i].g); flowing = true; startWater(); },
    __pathTypes: function (i) { grid = gridFromString(LV[i].g); srcR = LV[i].s; drainR = LV[i].d; var fp = findFlowPath();
      return fp.map(function (s) { return { cell: grid[s.r][s.c].type, drawn: s.vtype }; }); },
    __puzzle: function (l) { level = l; newPuzzle(); var j = 0; for (var r = 0; r < ROWS; r++) for (var c = 0; c < COLS; c++) if (grid[r][c].type === "J") j++; return { solved: traceConnected(), j: j }; },
    __geom: function () { return { OX: OX, OY: OY, TS: TS }; },
    __enc: function () { return stringFromGrid(); },
    __pathLen: function () { return pathLen; },
    __spr: function (t) { return SPR[t]; },
    __setScore: function (v) { score = v; refreshHud(); },
    __drainNow: function () { drainReached(); },
    __spillNow: function (x, y) { distance = goal; spill({ x: x, y: y }); },
    // level i, solved, then one pipe on its path turned a quarter off (no move counted): where
    __oneOff: function (i) {
      loadLevelData(LV[i], i); grid = gridFromString(LV[i].g); moves = 0;
      var fp = findFlowPath();
      for (var k = 1; k < fp.length; k++) {
        var cell = grid[fp[k].r][fp[k].c];
        if (cell.kind !== "pipe") continue;
        var was = cell.type; cell.type = ROT[cell.type];
        if (!traceConnected()) return { r: fp[k].r, c: fp[k].c };
        cell.type = was;
      }
      return null;
    },
    __pops: function () { return particles.filter(function (q) { return q.txt; }).map(function (q) { return { txt: q.txt, x: q.x, y0: q.y0, col: q.tcol || null }; }); },
`],
  // count the path carve's steps per board, and stop a runaway one (it froze the tab)
  ["function newPuzzle() {", "function newPuzzle() { window.__dfsCalls = 0;"],
  ["function dfs(r, c, path) {", 'function dfs(r, c, path) { if (++window.__dfsCalls > 200000) throw new Error("carve runaway: " + window.__dfsCalls);'],
  // a shuffle that repeats under a seeded Math.random (a sort with a random
  // comparator doesn't, run to run)
  ['var dirs = ["N", "S", "E", "W"].sort(function () { return Math.random() - 0.5; });',
    'var dirs = ["N", "S", "E", "W"]; for (var q = 3; q > 0; q--) { var w = (Math.random() * (q + 1)) | 0, tmp = dirs[q]; dirs[q] = dirs[w]; dirs[w] = tmp; }'],
  // every carve try gives up
  ["var path = carvePath();", "var path = window.__noCarve ? null : carvePath();"],
  // the victory lap at test speed
  ['if (mode === "puzzle" || mode === "levels") return 3.2;', 'if (mode === "puzzle" || mode === "levels") return 80;'],
];

module.exports = async ({ browser, base, check, lib }) => {
  const ctx = await lib.newContext(browser);
  const p = await ctx.newPage();
  p.errs = []; p.on("pageerror", (e) => p.errs.push(e.message));
  await lib.injectScript(p, "games/steamfitter/game.js", HOOKS);
  await p.goto(base + "games/steamfitter/", { waitUntil: "domcontentloaded" });
  await p.evaluate(() => localStorage.clear()); await p.reload({ waitUntil: "domcontentloaded" }); await p.waitForTimeout(500);

  // boards whose path carve ran for minutes (seeded Math.random; each took over
  // 200k steps) now deal at once, and a board deals even if every carve gives up
  const carve = await p.evaluate(() => {
    const seeded = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const orig = Math.random, out = [];
    for (const [seed, l] of [[10, 10], [23, 10], [29, 10], [36, 3]]) {
      Math.random = seeded(seed);
      try { PipeMania.__puzzle(l); out.push(window.__dfsCalls); } catch (e) { out.push(e.message); } finally { Math.random = orig; }
    }
    return out;
  });
  check("puzzle: boards that froze the tab carving their path deal at once", carve.every((n) => typeof n === "number"), carve);
  const fallback = await p.evaluate(() => {
    window.__noCarve = true;
    try { const r = PipeMania.__puzzle(5); return { len: PipeMania.__pathLen(), solved: r.solved }; } catch (e) { return e.message; } finally { window.__noCarve = false; }
  });
  check("puzzle: a board still deals when every carve try gives up", !!fallback && fallback.len >= 7 && fallback.solved === false, fallback);

  const n = await p.evaluate(() => PipeMania.__n());
  const notFlowing = [], startSolved = [];
  for (let i = 0; i < n; i++) {
    if (await p.evaluate((i) => PipeMania.__load(i), i)) startSolved.push(i + 1);
    await p.evaluate((i) => PipeMania.__solveAndFlow(i), i);
    const ok = await p.waitForFunction(() => PipeMania.stateNow() !== "play", null, { timeout: 20000 }).then(() => true).catch(() => false);
    if (!ok || (await p.evaluate(() => PipeMania.stateNow())) !== "levelend") notFlowing.push(i + 1);
  }
  check("all " + n + " levels flow tank-to-drain when solved", notFlowing.length === 0, notFlowing);
  check("no level starts out solved after the scramble", startSolved.length === 0, startSolved);

  const kinds = { tee: 0, junction: 0, crossover: 0 }, wrong = [];
  for (let i = 0; i < n; i++) {
    for (const s of await p.evaluate((i) => PipeMania.__pathTypes(i), i)) {
      const special = s.cell === "J" ? "junction" : s.cell === "X" ? "crossover" : s.cell.charAt(0) === "T" ? "tee" : null;
      if (!special) continue;
      kinds[special]++;
      if (s.drawn !== s.cell) wrong.push((i + 1) + ":" + s.cell + "→" + s.drawn);
    }
  }
  check("tees and junctions on a flow path keep their own type (drawn through the junction)", kinds.tee > 0 && kinds.junction > 0 && wrong.length === 0, { kinds, wrong });

  const boards = {};
  let presolved = 0, earlyJ = 0, lateJ = 0;
  for (let l = 1; l <= 8; l++) {
    for (let k = 0; k < 12; k++) {
      const r = await p.evaluate((l) => PipeMania.__puzzle(l), l);
      if (r.solved) presolved++;
      if (l < 3) earlyJ += r.j; else lateJ += r.j;
    }
  }
  check("puzzle boards never start solved (96 boards, levels 1-8)", presolved === 0, presolved);
  check("puzzle junctions appear from level 3, not before", earlyJ === 0 && lateJ > 0, { earlyJ, lateJ });

  // Panic: pick the third queued pipe, hover a plate: the ghost is that pipe
  await p.evaluate(() => { __game.setMode("panic"); __game.setQueue(["H", "V", "NE", "NW", "SE"]); }); await p.waitForTimeout(150);
  const qbox = await p.locator("#queue").boundingBox();
  await p.mouse.click(qbox.x + qbox.width / 2, qbox.y + (290 - 2 * 64) / 330 * qbox.height);
  const geo = await p.evaluate(() => PipeMania.__geom()), gbox = await p.locator("#game").boundingBox();
  const gs = gbox.width / (await p.evaluate(() => document.getElementById("game").width));
  const empty = await p.evaluate(() => { const g = __game.grid; for (let r = 0; r < g.length; r++) for (let c = 0; c < g[r].length; c++) if (g[r][c].kind === "empty") return { r, c }; });
  await p.evaluate(() => {
    const g = document.getElementById("game").getContext("2d"), draw = g.drawImage;
    window.__ghosts = [];
    g.drawImage = function (img) { if (Math.abs(this.globalAlpha - 0.45) < 0.01) window.__ghosts.push(img); return draw.apply(this, arguments); };
  });
  const gx = gbox.x + (geo.OX + (empty.c + 0.5) * geo.TS) * gs, gy = gbox.y + (geo.OY + (empty.r + 0.5) * geo.TS) * gs;
  await p.mouse.move(gx - 5, gy); await p.mouse.move(gx, gy); await p.waitForTimeout(150);
  const ghost = await p.evaluate(() => {
    const g = window.__ghosts;
    delete document.getElementById("game").getContext("2d").drawImage;
    return { sel: __game.queueSel, drawn: g.length, picked: g.length > 0 && g.every((i) => i === PipeMania.__spr("NE")) };
  });
  await p.mouse.move(gbox.x - 20, gbox.y - 20);
  check("panic: the hover ghost shows the queued pipe you picked", ghost.sel === 2 && ghost.picked, ghost);

  // the editor: Junction places J, Crossover places X, and the level code keeps both
  await p.evaluate(() => document.querySelector('#modeBar .mbtn[data-mode="levels"]').click()); await p.waitForTimeout(300);
  await p.evaluate(() => { const c = document.querySelector('[data-act="create"]'); c && c.click(); }); await p.waitForTimeout(400);
  const g = await p.evaluate(() => PipeMania.__geom());
  const box = await p.locator("#game").boundingBox(), sx = box.width / (await p.evaluate(() => document.getElementById("game").width));
  const at = (r, c) => ({ x: box.x + (g.OX + (c + 0.5) * g.TS) * sx, y: box.y + (g.OY + (r + 0.5) * g.TS) * sx });
  await p.click('.etool[data-tool="junction"]'); let pt = at(3, 3); await p.mouse.click(pt.x, pt.y);
  await p.click('.etool[data-tool="cross"]'); pt = at(3, 5); await p.mouse.click(pt.x, pt.y);
  const cells = await p.evaluate(() => [PipeMania.cellAt(3, 3).type, PipeMania.cellAt(3, 5).type]);
  const enc = await p.evaluate(() => PipeMania.__enc());
  check("editor: Junction places a J, Crossover an X, and the level code writes j and x", cells[0] === "J" && cells[1] === "X" && enc.includes("j") && enc.includes("x"), { cells });

  // a space typed into the level name is a space (not the fast-forward key)
  await p.click("#editName"); await p.keyboard.type("My Cool Level");
  check("editor: the level name takes spaces", (await p.evaluate(() => document.getElementById("editName").value)) === "My Cool Level");

  check("steamfitter: no page errors", p.errs.length === 0, p.errs);
  await p.close();

  // a 2× screen: the board has twice the pixels, and a click turns the pipe under it
  const retina = await lib.newContext(browser, { deviceScaleFactor: 2 });
  const q = await retina.newPage();
  q.errs = []; q.on("pageerror", (e) => q.errs.push(e.message));
  await lib.injectScript(q, "games/steamfitter/game.js", HOOKS);
  await q.goto(base + "games/steamfitter/", { waitUntil: "domcontentloaded" });
  await q.evaluate(() => localStorage.clear()); await q.reload({ waitUntil: "domcontentloaded" }); await q.waitForTimeout(500);
  await q.evaluate(() => PipeMania.__load(0)); await q.waitForTimeout(150);
  const size = await q.evaluate(() => ({ w: document.getElementById("game").width, h: document.getElementById("game").height }));
  const rg = await q.evaluate(() => PipeMania.__geom()), rbox = await q.locator("#game").boundingBox(), rs = rbox.width / 640;   // (640 × 490 logical)
  const pipe = await q.evaluate(() => { const g = __game.grid; for (let r = 0; r < g.length; r++) for (let c = 0; c < g[r].length; c++) if (g[r][c].kind === "pipe") return { r, c, type: g[r][c].type }; });
  await q.mouse.click(rbox.x + (rg.OX + (pipe.c + 0.5) * rg.TS) * rs, rbox.y + (rg.OY + (pipe.r + 0.5) * rg.TS) * rs); await q.waitForTimeout(200);
  const turned = await q.evaluate((pc) => ({ moves: __game.moves, type: __game.grid[pc.r][pc.c].type }), pipe);
  check("2× screen: the board has twice the pixels, and a click turns the pipe under it",
    size.w === 1280 && size.h === 980 && turned.moves === 1 && turned.type !== pipe.type, { size, pipe, turned });
  // the pipe and plate sprites too: built at twice the pixels, stamped at a tile's size
  const stamps = await q.evaluate(() => new Promise((done) => {
    const g = document.getElementById("game").getContext("2d"), draw = g.drawImage, seen = [];
    const sprites = ["plate", "H", "V", "NE", "X", "J", "TN", "CN"].map((t) => PipeMania.__spr(t));
    g.drawImage = function (img) { if (sprites.indexOf(img) >= 0) seen.push(arguments.length === 5 ? arguments[3] + "x" + arguments[4] : "natural " + img.width); return draw.apply(this, arguments); };
    requestAnimationFrame(() => requestAnimationFrame(() => {
      delete g.drawImage;
      done({ built: sprites.map((s) => s.width), drawn: [...new Set(seen)] });
    }));
  }));
  check("2× screen: the pipe sprites have twice the pixels and are stamped at a tile's size",
    stamps.built.every((w) => w === 128) && stamps.drawn.length === 1 && stamps.drawn[0] === "64x64", stamps);
  check("2× screen: frames draw with no page errors", q.errs.length === 0, q.errs);
  await q.close();
  await retina.close();

  // ---- the mode bar asks before it throws a run, or an unsaved level, away
  const custom = JSON.stringify([{ n: "Pipe Dream", s: 3, d: 3, g: ".......................chd.ohhhhb.aO..........................." }]);
  const a = await lib.open(ctx, base, "games/steamfitter/", { before: async (pg) => {
    await pg.addInitScript((c) => { try { localStorage.setItem("steamfitter_custom", c); } catch (e) {} }, custom);
    await lib.injectScript(pg, "games/steamfitter/game.js", HOOKS);
  } });
  const dlg = () => a.evaluate(() => { const d = document.querySelector(".gs-dialog"); return d ? { title: d.querySelector("h2").textContent, text: (d.querySelector("p") || {}).textContent || "" } : null; });
  const mbtn = (m) => a.evaluate((m) => document.querySelector('#modeBar .mbtn[data-mode="' + m + '"]').click(), m);
  const where = () => a.evaluate(() => ({ mode: __game.mode, state: __game.state, paused: (() => { const g = document.querySelector(".gs-pause:not(.gs-dialog)"); return !!g && !g.hidden; })() }));

  // a fresh Panic run switches at once; one with a pipe laid asks, paused under the box
  await a.evaluate(() => { __game.setMode("panic"); }); await a.waitForTimeout(100);
  await mbtn("puzzle"); await a.waitForTimeout(150);
  const fresh = { box: await dlg(), at: await where() };
  check("mode bar (guard): a fresh run switches modes at once", !fresh.box && fresh.at.mode === "puzzle", fresh);
  await a.evaluate(() => { __game.setMode("panic"); __game.setQueue(["H", "H", "H", "H", "H"]); const g = __game.grid;
    for (let r = 0; r < g.length; r++) for (let c = 0; c < g[r].length; c++) if (g[r][c].kind === "empty") { __game.place(r, c); return; } });
  await mbtn("levels"); await a.waitForTimeout(150);
  const asked = { box: await dlg(), at: await where() };
  await a.keyboard.press("Escape"); await a.waitForTimeout(150);
  const kept = { box: await dlg(), at: await where() };
  await mbtn("levels"); await a.waitForTimeout(150); await a.keyboard.press("Enter"); await a.waitForTimeout(200);
  const quit = { box: await dlg(), at: await where() };
  check("mode bar mid-run asks \"Quit this game?\" (paused under it); Keep playing plays on, Quit switches",
    asked.box && asked.box.title === "Quit this game?" && asked.at.mode === "panic" && asked.at.paused &&
    !kept.box && kept.at.mode === "panic" && kept.at.state === "play" && !kept.at.paused &&
    !quit.box && quit.at.mode === "levels" && !quit.at.paused && a.leaves === 0, { asked, kept, quit });

  // the editor: untouched, the mode bar switches at once; with an unsaved level it asks
  await a.evaluate(() => __game.startEditor()); await a.waitForTimeout(100);
  await mbtn("panic"); await a.waitForTimeout(150);
  const blank = { box: await dlg(), at: await where() };
  check("mode bar (guard): an editor with nothing unsaved switches at once", !blank.box && blank.at.mode === "panic", blank);
  await mbtn("levels"); await a.waitForTimeout(150);
  await a.evaluate(() => { __game.startEditor(); __game.setEditTool("bend"); __game.editorClick({ r: 3, c: 3 }); }); await a.waitForTimeout(100);
  await mbtn("panic"); await a.waitForTimeout(150);
  const ed = { box: await dlg(), at: await where() };
  await a.keyboard.press("Escape"); await a.waitForTimeout(150);
  const stay = { box: await dlg(), at: await where() };
  await mbtn("levels"); await a.waitForTimeout(150);   // the same mode: back to the level list
  const ed2 = { box: await dlg() };
  await a.keyboard.press("Enter"); await a.waitForTimeout(150);
  const left = { box: await dlg(), at: await where() };
  check("mode bar in the editor with an unsaved level asks \"Leave the editor?\"; Keep editing stays, Leave goes",
    ed.box && ed.box.title === "Leave the editor?" && /unsaved level will be lost/.test(ed.box.text) && ed.at.state === "edit" &&
    !stay.box && stay.at.state === "edit" && stay.at.mode === "levels" && ed2.box && ed2.box.title === "Leave the editor?" &&
    !left.box && left.at.state === "select", { ed, stay, ed2, left });

  // the editor's own ◂ Back asks the same; untouched, it goes at once
  await a.evaluate(() => __game.startEditor()); await a.waitForTimeout(100);
  await a.click("#editBack"); await a.waitForTimeout(150);
  const back0 = { box: await dlg(), at: await where() };
  check("editor ◂ Back (guard): with nothing unsaved it goes at once", !back0.box && back0.at.state === "select", back0);
  await a.evaluate(() => { __game.startEditor(); __game.setEditTool("bend"); __game.editorClick({ r: 3, c: 3 }); }); await a.waitForTimeout(100);
  await a.click("#editBack"); await a.waitForTimeout(150);
  const back1 = { box: await dlg(), at: await where() };
  await a.keyboard.press("Escape"); await a.waitForTimeout(150);
  const back2 = { box: await dlg(), at: await where() };
  await a.evaluate(() => document.getElementById("editBack").click()); await a.waitForTimeout(150); await a.keyboard.press("Enter"); await a.waitForTimeout(150);
  const back3 = { box: await dlg(), at: await where() };
  check("editor ◂ Back with an unsaved level asks \"Leave the editor?\"; Keep editing stays, Leave goes",
    back1.box && back1.box.title === "Leave the editor?" && back1.at.state === "edit" && !back2.box && back2.at.state === "edit" &&
    !back3.box && back3.at.state === "select", { back1, back2, back3 });

  // "del" on a custom level asks first, naming it
  const count = () => a.evaluate(() => ({ saved: __game.customLevels.length, shown: document.querySelectorAll('#levelSelect [data-act="delc"]').length }));
  const c0 = await count();
  const delc = () => a.evaluate(() => { const d = document.querySelector('#levelSelect [data-act="delc"]'); if (d) d.click(); });
  await delc(); await a.waitForTimeout(150);
  const del = { box: await dlg(), n: await count() };
  await a.keyboard.press("Escape"); await a.waitForTimeout(150);
  const keep = await count();
  await delc(); await a.waitForTimeout(150); await a.keyboard.press("Enter"); await a.waitForTimeout(150);
  const gone = await count();
  check("del asks \"Delete this level?\" naming it; Keep it keeps it, Delete deletes it",
    c0.saved === 1 && del.box && del.box.title === "Delete this level?" && del.box.text === "Pipe Dream will be gone for good." && del.n.saved === 1 &&
    keep.saved === 1 && keep.shown === 1 && gone.saved === 0 && gone.shown === 0, { c0, del, keep, gone });
  check("steamfitter: no page errors (asking first)", a.errs.length === 0, a.errs);
  await a.close();

  // ---- a first frame stamped before the game read its clock (a slow load) is
  // a step back: served here with the clock read 3 s late, so it always is.
  // The step the board is handed is never below 0.
  {
    const q = await lib.open(ctx, base, "games/steamfitter/", { before: (pg) => lib.injectScript(pg, "games/steamfitter/game.js", HOOKS.concat([
      ["  var last = performance.now();", "  var last = performance.now() + 3000;"],
      ["      update(dt);", "      (window.__dts = window.__dts || []).push(dt); update(dt);"]])) });
    const dts = await q.evaluate(() => new Promise((r) => { let k = 0; (function f() { if (++k < 10) requestAnimationFrame(f); else r(window.__dts || []); })(); }));
    check("steamfitter: a slow load's out-of-order first frame doesn't step the game's clock back", dts.length > 0 && Math.min(...dts) >= 0, { steps: dts.length, least: Math.min(...dts) });
    check("steamfitter: no page errors (first frame)", q.errs.length === 0, q.errs);
    await q.close();
  }

  // ---- the points where they're scored: the turn that connects a level says
  // "SOLVED +N" at that pipe (N: 300 less 5 a move, at least 50), and tearing
  // out a dry pipe says "−25" in red there
  {
    const q = await ctx.newPage();
    q.errs = []; q.on("pageerror", (e) => q.errs.push(e.message));
    await lib.injectScript(q, "games/steamfitter/game.js", HOOKS);
    await q.goto(base + "games/steamfitter/", { waitUntil: "domcontentloaded" }); await q.waitForTimeout(300);
    const got = await q.evaluate(() => {
      const g = PipeMania.__geom(), at = (r, c) => g.OX + c * g.TS + g.TS / 2, r = {};
      __game.setMode("levels");
      const off = PipeMania.__oneOff(0);
      let s0 = __game.score, n = 0;
      while (off && !__game.traceConnected() && n < 4) { s0 = __game.score; __game.rotateAt(off.r, off.c); n++; }
      const solved = PipeMania.__pops().filter((p) => /^SOLVED/.test(p.txt)).pop();
      r.solve = { off: !!off, turns: n, gained: __game.score - s0, txt: solved && solved.txt, at: solved && off && Math.abs(solved.x - at(off.r, off.c)) < 0.5, moves: __game.moves };
      __game.setMode("panic"); __game.setQueue(["H", "H", "H", "H", "H"]);
      const gr = __game.grid; let cell = null;
      for (let y = 0; y < gr.length && !cell; y++) for (let x = 0; x < gr[y].length; x++) if (gr[y][x].kind === "empty") { cell = { r: y, c: x }; break; }
      __game.place(cell.r, cell.c);
      PipeMania.__setScore(100);
      __game.place(cell.r, cell.c);
      const fee = PipeMania.__pops().filter((p) => /^−/.test(p.txt)).pop();
      r.fee = { score: __game.score, txt: fee && fee.txt, col: fee && fee.col, at: fee && Math.abs(fee.x - at(cell.r, cell.c)) < 0.5 };
      // the level ends: Puzzle's at the drain, Panic's where the water left the board
      __game.setMode("puzzle");
      let s1 = __game.score; PipeMania.__drainNow();
      const dr = PipeMania.__pops().filter((p) => p.txt === "+150").pop();
      r.puzzle = { gained: __game.score - s1, state: __game.state, at: !!dr && Math.abs(dr.x - at(__game.drainR, __game.grid[0].length - 1)) < 0.5 && Math.abs(dr.y0 - (g.OY + __game.drainR * g.TS)) < 0.5 };
      __game.setMode("panic");
      s1 = __game.score; PipeMania.__spillNow(300, 200);
      const sp = PipeMania.__pops().filter((p) => p.txt === "+200").pop();
      r.panic = { gained: __game.score - s1, state: __game.state, at: !!sp && Math.abs(sp.x - 300) < 0.5 && Math.abs(sp.y0 - (200 - g.TS / 2)) < 0.5 };
      return r;
    });
    check("steamfitter: the turn that connects a level writes \"SOLVED +N\" at that pipe, N what it added (300 less 5 a move)",
      got.solve.off && got.solve.txt === "SOLVED +" + got.solve.gained && got.solve.gained === 300 - 5 * got.solve.moves && got.solve.at, got.solve);
    check("steamfitter: tearing out a dry pipe writes \"−25\" in red at it, and the score drops 25",
      got.fee.score === 75 && got.fee.txt === "−25" && got.fee.col === "#d94f3d" && got.fee.at, got.fee);
    check("steamfitter: a level's end writes its bonus where it ends: Puzzle's \"+150\" at the drain, Panic's \"+200\" where the water left the board",
      got.puzzle.gained === 150 && got.puzzle.state === "levelend" && got.puzzle.at && got.panic.gained === 200 && got.panic.state === "levelend" && got.panic.at, { puzzle: got.puzzle, panic: got.panic });
    check("steamfitter (points): no page errors", q.errs.length === 0, q.errs);
    await q.close();
  }

  await ctx.close();

  // ---- the boiler's maker's plate, SAM LU BOILER WORKS, bolted to the foot of
  // the board's frame: on the level list, a level, Panic and Endless; inside
  // the page, never onto the pipe plates (the grid ends 469 of the board's
  // 490 down), clear of the buttons, panels, the how-to line and what shows
  // of the level list (which stops above it); its letters 12 px or more on a
  // laptop and 9.5 px on a phone; it adds no scroll; the page has no "made
  // by" line. The editor's tools sit under the board, so it stands down there.
  const { devices } = require("@playwright/test");
  const mob = (w, h) => ({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
  for (const [label, opts, least] of [["1280x900", {}, 12], ["1366x657", { viewport: { width: 1366, height: 657 } }, 12], ["1280x600", { viewport: { width: 1280, height: 600 } }, 12],
    ["Pixel 7", devices["Pixel 7"], 9.5], ["phone 320x568", mob(320, 568), 9.5], ["phone 375x553", mob(375, 553), 9.5], ["phone 360x560", mob(360, 560), 9.5],
    ["Pixel 7 sideways", devices["Pixel 7 landscape"], 9.5]]) {
    const c = await lib.newContext(browser, opts);
    const q = await lib.open(c, base, "games/steamfitter/");
    const look = (screen) => q.evaluate((screen) => {
      const pl = document.querySelector("#board .sf-plate");
      if (!pl) return { screen, missing: true };
      const b = pl.getBoundingClientRect(), cv = document.getElementById("game").getBoundingClientRect();
      const hit = (r) => r.width > 0 && r.height > 0 && r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top;
      const shown = (e) => e.offsetParent !== null || getComputedStyle(e).position === "fixed";
      const hits = [...document.querySelectorAll(".mbtn, #ffBtn, .pick-toggle, .panel, #howLine, .nav-back-games, .gs-corner button, .mute-toggle, .motion-toggle, .gs-pause-btn")]
        .filter(shown).filter((e) => hit(e.getBoundingClientRect())).map((e) => e.id || e.className);
      // what shows of the level list: its items, cut to its window
      const ls = document.getElementById("levelSelect");
      let listHits = [], listBottom = null;
      if (!ls.classList.contains("hidden")) {
        const w = ls.getBoundingClientRect(); listBottom = w.bottom;
        listHits = [...ls.querySelectorAll(".ls-cell, .ls-create, .ls-head, .ls-empty, h2, button")].map((e) => {
          const r = e.getBoundingClientRect(), top = Math.max(r.top, w.top), bottom = Math.min(r.bottom, w.bottom);
          return { e, r: { left: r.left, right: r.right, top, bottom, width: r.width, height: bottom - top } };
        }).filter((x) => x.r.height > 0 && hit(x.r)).map((x) => x.e.className || x.e.tagName);
      }
      const de = document.documentElement, sh = de.scrollHeight, sw = de.scrollWidth;
      pl.style.display = "none"; const sh0 = de.scrollHeight, sw0 = de.scrollWidth; pl.style.display = "";
      const gridBottom = cv.top + cv.height * 469 / 490;
      return { screen, text: pl.textContent.trim(), font: parseFloat(getComputedStyle(pl).fontSize), w: Math.round(b.width), h: Math.round(b.height),
        inPage: b.left >= 0 && b.right <= innerWidth && b.bottom + scrollY <= sh + 0.5,
        offGrid: b.top >= gridBottom + 1, onBoard: b.left > cv.left && b.right < cv.right && b.top < cv.bottom + 10 && b.bottom > cv.bottom - 1,
        hits, listHits, listAbove: listBottom == null || listBottom <= b.top + 0.5, addsScroll: sh !== sh0 || sw !== sw0, madeBy: /made by/i.test(document.body.innerText) };
    }, screen);
    const seen = [await look("level list")];
    await q.evaluate(() => __game.loadLevel(0)); await q.waitForTimeout(150); seen.push(await look("level 1"));
    await q.evaluate(() => __game.setMode("panic")); await q.waitForTimeout(150); seen.push(await look("Panic"));
    await q.evaluate(() => __game.setMode("puzzle")); await q.waitForTimeout(150); seen.push(await look("Endless"));
    const bad = seen.filter((r) => r.missing || r.text !== "SAM LU BOILER WORKS" || r.font < least || !r.inPage || !r.offGrid || !r.onBoard || r.hits.length || r.listHits.length || !r.listAbove || r.addsScroll || r.madeBy);
    check("steamfitter, " + label + ": the maker's plate SAM LU BOILER WORKS is bolted to the foot of the board's frame, off the pipe plates, clear of the buttons, panels and level list, adding no scroll (level list, a level, Panic, Endless)",
      bad.length === 0, bad.length ? bad : seen.map((r) => r.screen + " " + r.font + "px " + r.w + "x" + r.h));
    // the editor: its tools come under the board, and the plate stands down
    await q.evaluate(() => __game.startEditor()); await q.waitForTimeout(150);
    const ed = await q.evaluate(() => { const pl = document.querySelector("#board .sf-plate"); return { plate: !!pl && getComputedStyle(pl).display, tools: !!document.getElementById("editTools").offsetParent }; });
    check("steamfitter (editor), " + label + ": the plate stands down in the level editor, whose tools sit under the board", ed.plate === "none" && ed.tools, ed);
    check("steamfitter (maker's plate), " + label + ": no page errors", q.errs.length === 0, q.errs);
    await c.close();
  }

  // ---- the boiler room's wall: two old pipes up it, their joints leaking
  // steam, and a pressure gauge whose needle trembles; a layer of its own
  // under everything, taking no clicks, adding no scroll, there with Visual
  // FX on and off. With FX on the joints puff and the needle trembles, on the
  // level list, in play and on the end card; a pause holds them where they
  // are and they move again after; turned off on the way they stop where
  // they are (each one's own clock kept, never sent back); with FX off from
  // the start they hold still, some puffs full, some faint.
  {
    const { devices } = require("@playwright/test");
    const fxAt = (off) => ({ before: (pg) => pg.addInitScript((off) => { try { localStorage.setItem("reduceMotion:steamfitter", off ? "1" : "0"); } catch (e) {} }, off) });
    const parts = () => [document.querySelector(".wallgauge i"), ...document.querySelectorAll(".wallpipe .puff")].filter(Boolean);
    const look = (q) => q.evaluate((parts) => {
      const all = new Function("return " + parts)()(), s = document.querySelector(".boilerroom");
      if (!s) return { missing: true, all: [] };
      const cs = getComputedStyle(s);
      const through = [[4, innerHeight - 4], [innerWidth / 2, innerHeight / 2], [innerWidth - 4, innerHeight / 3]].every(([x, y]) => { const e = document.elementFromPoint(x, y); return !e || !s.contains(e); });
      const g = document.querySelector(".wallgauge").getBoundingClientRect();
      return { fixed: cs.position, z: cs.zIndex, events: cs.pointerEvents, hidden: s.getAttribute("aria-hidden"), iso: getComputedStyle(document.body).isolation, through,
        pipes: document.querySelectorAll(".wallpipe").length, joints: document.querySelectorAll(".wallpipe b").length, puffs: document.querySelectorAll(".wallpipe .puff").length,
        gauge: g.width > 20 && g.right > 0 && g.left < innerWidth,
        all: all.map((e) => { const a = e.getAnimations()[0]; return { t: a ? a.currentTime : null, run: !!a && a.playState === "running", tr: getComputedStyle(e).transform, o: +(+getComputedStyle(e).opacity).toFixed(3) }; }) };
    }, parts.toString());
    const moves = async (q) => {
      const a = await look(q);
      await q.waitForFunction(({ parts, t }) => { const all = new Function("return " + parts)()(); return all.length === t.length && all.every((e, k) => { const x = e.getAnimations()[0]; return !!x && x.currentTime > t[k] + 600; }); }, { parts: parts.toString(), t: a.all.map((x) => x.t || 0) }, { timeout: 8000, polling: 100 }).catch(() => {});
      const b = await look(q);
      return { a: a.all.map((x) => Math.round(x.t)), b: b.all.map((x) => Math.round(x.t)),
        moved: a.all.length === 5 && b.all.length === 5 && b.all.every((x, k) => x.t > a.all[k].t + 600 && x.tr !== a.all[k].tr && x.run) };
    };
    const still = async (q) => {
      await q.waitForFunction((parts) => new Function("return " + parts)()().every((e) => e.getAnimations().every((x) => x.playState !== "running" && !x.pending)), parts.toString(), { timeout: 5000 }).catch(() => {});
      const a = await look(q); await q.waitForTimeout(700); const b = await look(q);
      return { t: b.all.map((x) => x.t), o: b.all.slice(1).map((x) => x.o), still: b.all.length === 5 && JSON.stringify(a.all) === JSON.stringify(b.all) && b.all.every((x) => !x.run) };
    };
    const touch = (w, h) => ({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
    for (const [label, opts] of [["1280x900", {}], ["1366x657", { viewport: { width: 1366, height: 657 } }], ["1280x600", { viewport: { width: 1280, height: 600 } }],
      ["1707x890 at 1.5", { viewport: { width: 1707, height: 890 }, deviceScaleFactor: 1.5 }], ["Pixel 7", devices["Pixel 7"]], ["320x568", touch(320, 568)], ["sideways 844x390", touch(844, 390)]]) {
      const c = await lib.newContext(browser, opts);
      const seen = {};
      for (const off of [false, true]) {
        const q = await lib.open(c, base, "games/steamfitter/", fxAt(off));
        const sh = () => q.evaluate(() => { const s = document.querySelector(".boilerroom"); if (!s) return null; const sz = () => [document.documentElement.scrollWidth, document.documentElement.scrollHeight].join(); const a = sz(); s.style.display = "none"; const b = sz(); s.style.display = ""; return a === b; });
        const list = Object.assign(await look(q), { noScroll: await sh() });
        await q.evaluate(() => document.querySelector('#modeBar .mbtn[data-mode="panic"]').click()); await q.waitForTimeout(250);
        const play = Object.assign(await look(q), { noScroll: await sh() });
        delete list.all; delete play.all;
        seen[off ? "off" : "on"] = { list, play, errs: q.errs.length };
        await q.close();
      }
      const ok = (r) => !r.missing && r.fixed === "fixed" && r.z === "-1" && r.events === "none" && r.hidden === "true" && r.iso === "isolate" && r.through && r.pipes === 2 && r.joints === 6 && r.puffs === 4 && r.gauge && r.noScroll === true;
      check("steamfitter, " + label + ": the boiler room's wall (two pipes, six joints, four of them leaking, a gauge) lies under everything, taking no clicks, adding no scroll, on the level list and in play, with Visual FX on and off",
        ["on", "off"].every((k) => ok(seen[k].list) && ok(seen[k].play) && seen[k].errs === 0), seen);
      await c.close();
    }
    const sc = await lib.newContext(browser);
    let q = await lib.open(sc, base, "games/steamfitter/", fxAt(false));
    const onList = await moves(q);
    await q.evaluate(() => document.querySelector('#modeBar .mbtn[data-mode="panic"]').click()); await q.waitForTimeout(250);
    const inPlay = await moves(q);
    await q.keyboard.press("p");
    await q.waitForFunction(() => document.body.classList.contains("boiler-held"), null, { timeout: 5000 }).catch(() => {});
    const held = await still(q);
    await q.keyboard.press("p");
    await q.waitForFunction(() => !document.body.classList.contains("boiler-held"), null, { timeout: 5000 }).catch(() => {});
    const again = await moves(q);
    check("steamfitter, Visual FX on: the wall's joints puff steam and the gauge's needle trembles, on the level list and in play; a pause holds them where they are, and they move again after",
      onList.moved && inPlay.moved && held.still && again.moved, { onList, inPlay, held, again });
    // FX turned off on the way: judged by each one's own clock, read in the
    // same moment the switch is pressed (a busy machine may let it move on a
    // little before the pause lands, but never back)
    const before = await q.evaluate((parts) => { const t = new Function("return " + parts)()().map((e) => e.getAnimations()[0].currentTime); document.querySelector(".rm-toggle").click(); return t; }, parts.toString());
    const stopped = await still(q);
    await q.evaluate(() => document.querySelector(".rm-toggle").click());
    const on = await moves(q);
    check("steamfitter, Visual FX turned off on the way: the steam and the needle stop where they are, no jump; on again they move on",
      before.length === 5 && before.every((t, k) => t > 300 && stopped.t[k] >= t && stopped.t[k] < t + 3000) && stopped.still && on.moved, { before, stopped, on });
    // (an empty boiler, the water let in: it floods at the first joint)
    await q.evaluate(() => PipeMania.flood());
    await q.waitForFunction(() => !document.getElementById("overScreen").classList.contains("hidden"), null, { timeout: 30000 }).catch(() => {});
    const over = await q.evaluate(() => !document.getElementById("overScreen").classList.contains("hidden"));
    const atEnd = await moves(q);
    check("steamfitter, Visual FX on: on the end card the steam and the needle move on", over && atEnd.moved, { over, atEnd });
    check("steamfitter (boiler room): no page errors", q.errs.length === 0, q.errs);
    await q.close();
    q = await lib.open(sc, base, "games/steamfitter/", fxAt(true));
    const off = await still(q);
    check("steamfitter, Visual FX off: the steam and the needle hold still where they start, some puffs full, some faint",
      off.still && off.t.every((t) => t === 0) && off.o.some((o) => o >= 0.4) && off.o.some((o) => o < 0.4), off);
    await q.close();
    await sc.close();
  }
};
