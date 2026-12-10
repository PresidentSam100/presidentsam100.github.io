// LogicGate: Enter checks the circuit even after a mouse click left a button
// focused (Reset, or the win banner's "Next level"), and a hint that names
// the root gate names the right one. The signal starts at the switches: no wire is
// lit before Check, and on Check the switches' wires draw on first.
module.exports = async ({ browser, base, check, lib }) => {
  const ctx = await lib.newContext(browser);
  let p = await lib.open(ctx, base, "games/logicgate/");
  // drag a gate from the tray into the first empty slot, with the mouse
  const drag = async (type) => {
    const c = await (await p.$('.chip[data-type="' + type + '"]')).boundingBox();
    const s = await (await p.$(".gate.slot")).boundingBox();
    await p.mouse.move(c.x + c.width / 2, c.y + c.height / 2); await p.mouse.down();
    await p.mouse.move(s.x + s.width / 2, s.y + s.height / 2, { steps: 5 }); await p.mouse.up();
    await p.waitForTimeout(80);
  };
  const look = () => p.evaluate(() => ({ level: document.getElementById("levelName").textContent, status: document.getElementById("status").textContent,
    win: document.getElementById("winBanner").classList.contains("show") }));
  // with Visual FX on (the default here) the verdict waits for the signal's run
  const settled = () => p.waitForFunction(() => !/Sending/.test(document.getElementById("status").textContent), null, { timeout: 5000 });

  // Level 1: click Reset, place the AND, press Enter
  await p.click("#resetBtn");
  await drag("AND");
  await p.keyboard.press("Enter"); await p.waitForTimeout(50); await settled();
  const a = await look();
  check("logicgate: after clicking Reset and placing a gate, Enter checks the circuit (doesn't reset it)", a.win && /lit/.test(a.status), a);

  // level 1 solved with the Check button, the banner's "Next level" by mouse,
  // then a wrong gate on level 2 and Enter
  await p.close();
  p = await lib.open(ctx, base, "games/logicgate/");
  await drag("AND"); await p.click("#checkBtn"); await settled(); await p.waitForTimeout(100);
  await p.click("#winNext"); await p.waitForTimeout(450);
  await drag("OR");
  await p.keyboard.press("Enter"); await p.waitForTimeout(50); await settled();
  const b = await look();
  check("logicgate: after the banner's Next level, Enter checks this level (doesn't skip to the next)",
    /^Level 2/.test(b.level) && /stayed dark/.test(b.status), b);

  const bad = await p.evaluate(() => {
    const T = __LOGICGATE_TEST__, out = [];
    T.LEVELS_GATES.concat(T.LEVELS_INPUTS).forEach((lv) => {
      const m = /\broot (AND|OR|XOR|NAND|NOR|XNOR)\b/.exec(lv.hint);
      if (m && lv.tree.type !== m[1]) out.push(lv.name + ": says " + m[1] + ", is " + lv.tree.type);
    });
    return out;
  });
  check("logicgate: a hint that names the root gate names the right one", bad.length === 0, bad);
  check("logicgate: no page errors", p.errs.length === 0, p.errs);
  await p.close();
  await ctx.close();

  // ---- the signal starts at the switches: until ⚡ Check no wire is lit,
  // the switches' own included (their 0s and 1s are on the switches), in
  // both modes; on Check, with Visual FX on, the switches' wires draw on
  // first and each gate's later, column by column; with it off it all lights
  // at once. Set Inputs level 4, "Two of Three": AND(OR(A, B), C), lit by
  // A = 1, B = 0, C = 1
  {
    const c = await lib.newContext(browser);
    const runs = {};
    for (const off of [false, true]) {
      const q = await lib.open(c, base, "games/logicgate/");
      await q.evaluate((off) => {
        localStorage.setItem("reduceMotion:logicgate", off ? "1" : "0");
        localStorage.setItem("logicgate_mode", "inputs");
        localStorage.setItem("logicgate_progress", JSON.stringify({ gates: { unlocked: 0, solved: [] }, inputs: { unlocked: 3, solved: [] } }));
      }, off);
      await q.reload({ waitUntil: "domcontentloaded" }); await q.waitForTimeout(300);
      for (const [lab, clicks] of [["A", 2], ["B", 1], ["C", 2]])
        for (let k = 0; k < clicks; k++) await q.evaluate((lab) => [...document.querySelectorAll(".input.toggle")].find((n) => n.querySelector(".lbl").textContent === lab).click(), lab);
      // each wire: its class, its delay, and whether it leaves a switch (it starts at a switch's right edge)
      const wires = () => q.evaluate(() => {
        const sw = [...document.querySelectorAll("#nodes .node.input")].map((n) => { const r = n.getBoundingClientRect(); return r; });
        const board = document.getElementById("wires").getBoundingClientRect(), svg = document.getElementById("wires");
        const k = board.width / (+svg.getAttribute("width") || board.width);
        return [...document.querySelectorAll("#wires .wire")].map((w) => {
          const m = /^M([\d.]+) ([\d.]+)/.exec(w.getAttribute("d")), x = board.left + m[1] * k, y = board.top + m[2] * k;
          const fromSwitch = sw.some((r) => Math.abs(x - r.right) < 3 && y > r.top && y < r.bottom);
          return { fromSwitch, cls: w.getAttribute("class"), delay: parseFloat(w.style.animationDelay) || 0 };
        });
      });
      const before = await wires();
      await q.click("#checkBtn");
      const at = await wires();
      runs[off ? "off" : "on"] = { before, at };
      check("logicgate FX " + (off ? "off" : "on") + " (from the switches): no page errors", q.errs.length === 0, q.errs);
      await q.close();
    }
    // Place Gates level 1: two switches at 1, nothing placed: their wires dark too
    const g = await lib.open(c, base, "games/logicgate/");
    await g.evaluate(() => { localStorage.setItem("logicgate_mode", "gates"); });
    await g.reload({ waitUntil: "domcontentloaded" }); await g.waitForTimeout(300);
    const gates = await g.evaluate(() => ({ ones: [...document.querySelectorAll("#nodes .node.input .bit")].map((b) => b.textContent).join(""), wires: [...document.querySelectorAll("#wires .wire")].map((w) => w.getAttribute("class")) }));
    await g.close();
    const { on, off } = runs, sw = (l) => l.filter((w) => w.fromSwitch), rest = (l) => l.filter((w) => !w.fromSwitch);
    check("logicgate: until Check no wire is lit, the switches' own included, in Set Inputs (switches set) and Place Gates (switches at 1)",
      sw(on.before).length === 3 && on.before.every((w) => /w-none/.test(w.cls)) && gates.ones === "11" && gates.wires.length > 0 && gates.wires.every((c2) => /w-none/.test(c2)),
      { before: on.before, gates });
    check("logicgate, FX on: on Check the signal leaves the switches first (their wires draw on at once, lit or not by their bits) and each gate's wires after",
      sw(on.at).length === 3 && sw(on.at).every((w) => /flow/.test(w.cls) && w.delay === 0 && /w-on|w-off/.test(w.cls)) && sw(on.at).filter((w) => /w-on/.test(w.cls)).length === 2 &&
      rest(on.at).length > 0 && rest(on.at).every((w) => /flow/.test(w.cls) && w.delay > 0), on.at);
    check("logicgate, FX off: on Check every wire lights at once, the switches' too, nothing travelling",
      off.at.every((w) => !/flow/.test(w.cls) && /w-on|w-off/.test(w.cls)) && sw(off.at).filter((w) => /w-on/.test(w.cls)).length === 2, off.at);
    await c.close();
  }

  // "press ⚡ Check (or Enter)": the Enter goes on a touch-only phone, the button stays
  const { devices } = require("@playwright/test");
  for (const [label, opts] of [["desktop", {}], ["phone", devices["Pixel 7"]]]) {
    const c2 = await lib.newContext(browser, opts);
    const q = await lib.open(c2, base, "games/logicgate/");
    await q.click('.mode-btn[data-mode="inputs"]'); await q.waitForTimeout(100);
    for (const id of await q.evaluate(() => [...document.querySelectorAll(".input.toggle")].map((n) => n.dataset.id)))
      await q.click('.input.toggle[data-id="' + id + '"]');
    await q.click("#helpBtn");
    const r = await q.evaluate((phone) => {
      const ks = [...document.querySelectorAll("#status kbd, #helpPanel kbd")];
      return { keys: ks.length, odd: ks.filter((k) => { const w = k.closest(".gs-keys"); return !w || (getComputedStyle(w).display === "none") !== phone; }).map((k) => k.parentElement.id || k.textContent),
        status: document.getElementById("status").innerText, help: document.querySelector("#helpPanel .leg-foot").innerText };
    }, label === "phone");
    const phone = label === "phone";
    check("logicgate, " + label + ": 'press ⚡ Check' " + (phone ? "drops its Enter" : "names Enter too") + ", in the status line and the gates panel",
      r.keys === 2 && r.odd.length === 0 && /press ⚡ Check/.test(r.status) && /Check/.test(r.help) && /Enter/.test(r.status + r.help) === !phone, r);
    await q.close();
    await c2.close();
  }

  // Esc with the "? Gates" panel open closes it (and stays); with nothing open it leaves
  {
    const c4 = await lib.newContext(browser);
    const q = await lib.open(c4, base, "games/logicgate/");
    await q.click("#helpBtn");
    const open = await q.evaluate(() => document.getElementById("helpPanel").classList.contains("show"));
    await q.keyboard.press("Escape"); await q.waitForTimeout(300);
    const after = { open: await q.evaluate(() => document.getElementById("helpPanel").classList.contains("show")), leaves: q.leaves };
    await q.keyboard.press("Escape"); await q.waitForTimeout(300);
    await lib.leftBy(q, 1);   // (counted when its request arrives: later on a busy machine)
    check("logicgate: Esc closes the '? Gates' panel without leaving; Esc again leaves", open && !after.open && after.leaves === 0 && q.leaves === 1, { open, after, leaves: q.leaves });
    check("logicgate (gates panel): no page errors", q.errs.length === 0, q.errs);
    await q.close(); await c4.close();
  }

  await splitLevels({ browser, base, check, lib });
  await silkscreen({ browser, base, check, lib });
  await traces({ browser, base, check, lib });
};

// ---- the board's silkscreen: SAM LU · REV 1 in a corner ---------------------
// Printed in a corner of the board no switch, gate, bulb or wire comes near
// (the bottom right where it's clear), in view, 9 px or more on the screen
// however far the board is shrunk, adding no scroll; left off only where no
// corner in view is clear (a big circuit scrolling sideways on a small phone)
async function silkscreen({ browser, base, check, lib }) {
  const { devices } = require("@playwright/test");
  const touch = (w, h) => ({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
  const sizes = [["1280x900", { viewport: { width: 1280, height: 900 } }], ["1366x657", { viewport: { width: 1366, height: 657 } }],
    ["1280x600", { viewport: { width: 1280, height: 600 } }], ["800x600", { viewport: { width: 800, height: 600 } }], ["Pixel 7", devices["Pixel 7"]],
    ["320x568", touch(320, 568)], ["375x553", touch(375, 553)], ["360x560", touch(360, 560)], ["sideways", touch(915, 412)]];
  for (const [name, opt] of sizes) {
    const c = await lib.newContext(browser, opt);
    const q = await lib.open(c, base, "games/logicgate/", { before: (pg) => pg.addInitScript(() => {
      const prog = { gates: { unlocked: 79, solved: Array.from({ length: 79 }, () => true) }, inputs: { unlocked: 0, solved: [] } };
      try { localStorage.setItem("logicgate_progress", JSON.stringify(prog)); localStorage.setItem("logicgate_mode", "gates"); } catch (e) {}
    }) });
    const bad = [];
    for (const i of [0, 39, 79]) {
      await q.evaluate((i) => document.querySelector('#levelDots .dot[data-idx="' + i + '"]').click(), i);
      await q.waitForTimeout(250);
      const m = await q.evaluate(() => {
        const silk = document.getElementById("silk");
        if (!silk) return { none: true };
        const board = document.getElementById("board"), frame = document.getElementById("boardFrame");
        const sh0 = document.documentElement.scrollHeight;
        if (silk.hidden) return { hidden: true, scrolls: frame.classList.contains("scrolls") };
        const r = silk.getBoundingClientRect(), br = board.getBoundingClientRect(), fr = frame.getBoundingClientRect(), s = br.width / board.offsetWidth;
        const meet = (a) => a.left < r.right && r.left < a.right && a.top < r.bottom && r.top < a.bottom;
        const nodes = [...document.querySelectorAll("#nodes .node")].filter((n) => meet(n.getBoundingClientRect())).length;
        let wires = 0;
        for (const p of document.querySelectorAll("#wires path")) {
          const len = p.getTotalLength();
          for (let d = 0; d <= len; d += 3) { const pt = p.getPointAtLength(d), x = br.left + pt.x * s, y = br.top + pt.y * s; if (x > r.left && x < r.right && y > r.top && y < r.bottom) wires++; }
        }
        silk.style.display = "none"; const sh1 = document.documentElement.scrollHeight; silk.style.display = "";
        return { text: silk.textContent, h: r.height, inBoard: r.left >= br.left && r.right <= br.right && r.top >= br.top && r.bottom <= br.bottom,
          inView: r.left >= fr.left - 0.5 && r.right <= fr.right + 0.5, nodes, wires, grows: sh0 - sh1 };
      });
      const ok = !m.none && (m.hidden ? m.scrolls : m.text === "SAM LU · REV 1" && m.h >= 12 && m.inBoard && m.inView && m.nodes === 0 && m.wires === 0 && m.grows === 0);
      if (!ok || (i === 0 && m.hidden)) bad.push({ level: i + 1, m });
    }
    check("logicgate, " + name + ": SAM LU · REV 1 is silkscreened in a clear corner of the board (levels 1, 40 and 80), in view, readable, clear of switches, gates, the bulb and wires, adding no scroll", bad.length === 0, bad);
    await c.close();
  }
}

// ---- the split levels (levels-split.js): one signal feeding several gates ----
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const NUM = {};
["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen",
  "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"].forEach((w, i) => { NUM[w] = i; });
const num = (s) => { s = String(s).toLowerCase(); return s in NUM ? NUM[s] : /^\d+$/.test(s) ? +s : NaN; };
const NEEDS = { AND: "both its inputs at 1", NAND: "at least one 0", OR: "at least one 1",
  NOR: "both its inputs at 0", XOR: "its two inputs to differ", XNOR: "its two inputs to match" };

// Read a hint back sentence by sentence: every sentence has to be one the
// generator writes, and what it says has to be true of the level. Returns
// the sentences that aren't (empty when the hint holds up).
function hintProblems(T, lv, mode) {
  const nodes = T.parse(lv.net), lab = T.labels(nodes), f = T.fans(nodes);
  const isGate = (j) => nodes[j].kind === "gate", byLab = {};
  Object.keys(lab).forEach((j) => { byLab[lab[j]] = +j; });
  const ins = (j) => [nodes[j].a, nodes[j].b].filter((x) => !isGate(x)).map((x) => lab[x]).sort().join("");
  const word = mode === "gates" ? "slot" : "gate";
  // "the slot fed by A and C" / "… A and another slot" / "… two other slots"
  // (or "The XOR fed by …"): the one node it can mean, or -1
  const find = (type, a, b, one) => {
    const key = a ? [a, b].sort().join("") : one || "";
    const hits = nodes.map((n, j) => j).filter((j) => isGate(j) && (!type || nodes[j].type === type) && ins(j) === key);
    return hits.length === 1 ? hits[0] : -1;
  };
  const REF = "(?:fed by ([A-Z]) and ([A-Z])|fed by ([A-Z]) and another " + word + "|fed by two other " + word + "s)";
  const r = mode === "gates" ? T.solveGates(lv.net, lv.palette) : T.solveInputs(lv.net);
  const kinds = lv.palette ? Object.keys(lv.palette).length : 0;
  const slots = nodes.filter((n) => n.kind === "gate").length, inputs = nodes.length - slots;
  const listed = (s) => s.replace(/ and /, ", ").split(", ");
  const bad = [];
  lv.hint.split(/(?<=\.)\s+/).forEach((s) => {
    let m, ok;
    const slotAt = (mm, k) => find(null, mm[k], mm[k + 1], mm[k + 2]);
    if (mode === "gates") {
      if ((m = /^(\w+) inputs, (\w+) slots, (?:no spares|(\w+) spare gates?)\.$/.exec(s)))
        ok = num(m[1]) === inputs && num(m[2]) === slots &&
          (m[3] ? num(m[3]) : 0) === Object.keys(lv.palette).reduce((a, k) => a + lv.palette[k], 0) - slots;
      else if ((m = new RegExp("^The slot " + REF + " feeds (\\w+) gates: one gate there has to suit them all\\.$").exec(s)) ||
          (m = new RegExp("^The slot " + REF + " splits (\\w+) ways\\.$").exec(s)) ||
          (m = new RegExp("^Whatever goes in the slot " + REF + " reaches (\\w+) gates\\.$").exec(s))) {
        const j = slotAt(m, 1); ok = j >= 0 && f[j] === num(m[4]) && f[j] > 1;
      } else if ((m = new RegExp("^Only one gate type in the tray can work in the slot " + REF + "\\.$").exec(s))) {
        const j = slotAt(m, 1); ok = j >= 0 && r.typesAt[j].length === 1;
      } else if ((m = new RegExp("^(\\w+) of the (\\w+) gate types in the tray can never work in the slot " + REF + "\\.$").exec(s))) {
        const j = slotAt(m, 3); ok = j >= 0 && num(m[2]) === kinds && kinds - r.typesAt[j].length === num(m[1]);
      } else if ((m = new RegExp("^Only (\\w+) of the (\\w+) gate types in the tray can work in the slot " + REF + "\\.$").exec(s))) {
        const j = slotAt(m, 3); ok = j >= 0 && num(m[2]) === kinds && r.typesAt[j].length === num(m[1]);
      } else if (/^Exactly one way of filling the slots lights the bulb\.$/.test(s)) ok = r.sols === 1;
      else if ((m = /^Just (\w+) ways of filling the slots light the bulb\.$/.exec(s))) ok = r.sols === num(m[1]) && r.sols <= 12;
      else if ((m = /^Inputs? ([A-Z](?:(?:, | and )[A-Z])*) splits? too\.$/.exec(s))) ok = listed(m[1]).every((L) => f[byLab[L]] > 1);
      else if ((m = /^(\w+) slots split in all\.$/.exec(s))) ok = nodes.filter((n, j) => isGate(j) && f[j] > 1).length === num(m[1]);
    } else {
      const GREF = "The (AND|OR|XOR|NAND|NOR|XNOR) " + REF;
      if ((m = /^(\w+) switches, (\w+) gates\.$/.exec(s))) ok = num(m[1]) === inputs && num(m[2]) === slots;
      else if ((m = /^Switch ([A-Z]) feeds (\w+) gates: set it once for all of them\.$/.exec(s)) || (m = /^Switch ([A-Z]) splits (\w+) ways\.$/.exec(s)) ||
          (m = /^Whatever you set ([A-Z]) to reaches (\w+) gates\.$/.exec(s))) ok = f[byLab[m[1]]] === num(m[2]) && num(m[2]) > 1;
      else if ((m = /^Switches ([A-Z](?:(?:, | and )[A-Z])*) each feed more than one gate\.$/.exec(s))) ok = listed(m[1]).every((L) => f[byLab[L]] > 1);
      else if ((m = /^Only one setting of ([A-Z]) can work\.$/.exec(s)) || (m = /^([A-Z]) has only one setting that can work\.$/.exec(s))) ok = r.pinned[byLab[m[1]]] === true;
      else if ((m = new RegExp("^" + GREF + " passes its answer to (\\w+) gates\\.$").exec(s)) || (m = new RegExp("^" + GREF + " splits (\\w+) ways\\.$").exec(s))) {
        const j = find(m[1], m[2], m[3], m[4]); ok = j >= 0 && f[j] === num(m[5]) && f[j] > 1;
      } else if ((m = /^The root (\w+) needs (.+)\.$/.exec(s))) ok = nodes[nodes.length - 1].type === m[1] && NEEDS[m[1]] === m[2];
      else if (/^Exactly one setting of the switches lights the bulb\.$/.test(s)) ok = r.sols === 1;
      else if ((m = /^Just (\w+) of the (\w+) settings light the bulb\.$/.exec(s))) ok = r.sols === num(m[1]) && r.total === num(m[2]) && r.sols <= 12;
    }
    if (!ok) bad.push(s);
  });
  return bad;
}

async function splitLevels({ browser, base, check, lib }) {
  const T = require(path.join(lib.ROOT, "_dev/tools/logicgate-split-levels.js"));
  const box = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(lib.ROOT, "games/logicgate/levels-split.js"), "utf8"), box);
  const S = box.window.LOGICGATE_SPLITS;
  // the hand-made openers teach the dot in their own words: their facts, checked one by one
  const A = (lab) => +Object.keys(lab).find((j) => lab[j] === "A");
  const feeds = (n, j) => n.filter((x) => x.kind === "gate" && (x.a === j || x.b === j)).map((x) => x.type).sort().join();
  const INTRO = {
    // "A's wire splits there: the same 1 goes into both gates. Fill all three slots"
    "Fork in the Road": (n, f, lab) => f[A(lab)] === 2 && n[A(lab)].value === 1 && n.filter((x) => x.kind === "gate").length === 3,
    // "The first slot's output splits two ways"
    "Echo": (n, f) => n[4].kind === "gate" && f[4] === 2 && n.slice(0, 4).every((x) => x.kind === "input"),
    // "switch A goes into both the AND and the XOR"
    "One Switch, Two Gates": (n, f, lab) => f[A(lab)] === 2 && feeds(n, A(lab)) === "AND,XOR",
    // "The OR's answer splits two ways, to the AND and to the XOR above. The AND needs it at 1"
    "Shared Answer": (n, f, lab, r, T) => {
      if (!(n[4].type === "OR" && f[4] === 2 && feeds(n, 4) === "AND,XOR")) return false;
      for (let m = 0; m < 16; m++) {   // every setting that lights the bulb has the OR at 1
        const v = n.map((x, j) => j < 4 ? (m >> j) & 1 : null);
        n.forEach((x, j) => { if (x.kind === "gate") v[j] = T.applyGate(x.type, v[x.a], v[x.b]); });
        if (v[n.length - 1] === 1 && v[4] !== 1) return false;
      }
      return true;
    },
  };
  for (const mode of ["gates", "inputs"]) {
    const bad = [];
    S[mode].forEach((lv, i) => {
      const where = mode + " " + (i + 41) + " " + lv.name + ": ";
      const nodes = T.parse(lv.net), f = T.fans(nodes);
      const okIdx = nodes.every((n, j) => n.kind === "input" || (n.a >= 0 && n.b >= 0 && n.a < j && n.b < j && n.a !== n.b)) &&
        nodes[nodes.length - 1].kind === "gate" && f.every((x, j) => j === nodes.length - 1 || x > 0);
      if (!okIdx) bad.push(where + "bad indexes");
      if (!f.some((x) => x > 1)) bad.push(where + "no split");
      if (T.depth(nodes) > T.MAX_DEPTH) bad.push(where + "deeper than " + T.MAX_DEPTH + " columns");
      const r = mode === "gates" ? T.solveGates(lv.net, lv.palette) : T.solveInputs(lv.net);
      if (!r.sols) bad.push(where + "unsolvable");
      if (INTRO[lv.name]) { if (!INTRO[lv.name](nodes, f, T.labels(nodes), r, T)) bad.push(where + "its hint's facts don't hold"); }
      else hintProblems(T, lv, mode).forEach((s) => bad.push(where + "untrue or unknown: " + s));
    });
    check("logicgate split levels (" + mode + "): valid, each with a split, solvable, and every hint sentence true", S[mode].length === 40 && bad.length === 0, bad.slice(0, 6));
    // the climb: circuits never shrink from one level to the next
    const sizes = S[mode].map((lv) => T.parse(lv.net).filter((n) => n.kind === "gate").length);
    check("logicgate split levels (" + mode + "): the circuits grow (never shrink) through the 40", sizes.every((x, i) => !i || x >= sizes[i - 1]), sizes.join(" "));
  }

  // in the browser: the names across all 80 per mode, the switch labels the
  // game draws (the hints name them), a seeded save opening level 41, and
  // the layout of a split level at desktop and phone widths
  const HOOK = ["LEVELS_GATES: LEVELS_GATES, LEVELS_INPUTS: LEVELS_INPUTS, applyGate: applyGate,",
    "LEVELS_GATES: LEVELS_GATES, LEVELS_INPUTS: LEVELS_INPUTS, applyGate: applyGate, nodes: function () { return nodes; },"];
  const ctx = await lib.newContext(browser);
  const p = await lib.open(ctx, base, "games/logicgate/", { before: (pg) => lib.injectScript(pg, "games/logicgate/game.js", [HOOK]) });
  const names = await p.evaluate(() => ({ gates: __LOGICGATE_TEST__.LEVELS_GATES.map((l) => l.name), inputs: __LOGICGATE_TEST__.LEVELS_INPUTS.map((l) => l.name) }));
  const dup = (xs) => xs.filter((x, i) => xs.indexOf(x) !== i);
  check("logicgate: 80 levels in each mode, no name used twice", names.gates.length === 80 && names.inputs.length === 80 &&
    !dup(names.gates).length && !dup(names.inputs).length, { gates: dup(names.gates), inputs: dup(names.inputs) });

  // seeded save: 40 tree levels solved, so the game opens on the first split level
  const save = (mode, n) => p.evaluate(([mode, n]) => {
    const prog = { gates: { unlocked: 0, solved: [] }, inputs: { unlocked: 0, solved: [] } };
    prog[mode] = { unlocked: n, solved: Array.from({ length: n }, () => true) };
    localStorage.setItem("logicgate_progress", JSON.stringify(prog)); localStorage.setItem("logicgate_mode", mode);
  }, [mode, n]);
  await save("gates", 40); await p.reload({ waitUntil: "domcontentloaded" }); await p.waitForTimeout(300);
  const opened = await p.evaluate(() => ({ name: document.getElementById("levelName").textContent, juncs: document.querySelectorAll("#wires .junc").length }));
  check("logicgate: a save with the 40 tree levels solved opens level 41, the first split, with its junction dot",
    opened.name === "Level 41: " + S.gates[0].name && opened.juncs >= 1, opened);

  // the game's switch labels are the tool's (the hints use the tool's)
  const labelBad = [];
  for (const mode of ["gates", "inputs"]) {
    await save(mode, 79); await p.reload({ waitUntil: "domcontentloaded" }); await p.waitForTimeout(300);
    for (const i of [40, 47, 55, 63, 71, 79]) {
      await p.evaluate((i) => document.querySelector('#levelDots .dot[data-idx="' + i + '"]').click(), i);
      const game = await p.evaluate(() => __LOGICGATE_TEST__.nodes().filter((n) => n.kind === "gate").map((n) => {
        const ns = __LOGICGATE_TEST__.nodes();
        return (n.type || "?") + ":" + n.inputs.map((c) => ns[c].kind === "input" ? ns[c].label : "g").sort().join("") + ":" + n.fan;
      }).sort());
      const lv = S[mode][i - 40], nodes = T.parse(lv.net), lab = T.labels(nodes), f = T.fans(nodes);
      const tool = nodes.map((n, j) => n.kind !== "gate" ? null : (mode === "gates" ? "?" : n.type) + ":" +
        [n.a, n.b].map((c) => nodes[c].kind === "input" ? lab[c] : "g").sort().join("") + ":" + (j === nodes.length - 1 ? 1 : f[j])).filter(Boolean).sort();
      if (JSON.stringify(game) !== JSON.stringify(tool)) labelBad.push(mode + " " + (i + 1));
    }
  }
  check("logicgate: the switch labels the game draws are the ones the split hints name", labelBad.length === 0, labelBad);
  check("logicgate (split levels): no page errors", p.errs.length === 0, p.errs);
  await p.close();
  await ctx.close();

  // a split level's layout: no node boxes overlapping, a junction dot per split, no page scroll
  const { devices } = require("@playwright/test");
  for (const [label, opts] of [["desktop", { viewport: { width: 1200, height: 900 } }], ["phone", devices["Pixel 7"]]]) {
    const c2 = await lib.newContext(browser, opts);
    const q = await lib.open(c2, base, "games/logicgate/", { before: (pg) => lib.injectScript(pg, "games/logicgate/game.js", [HOOK]) });
    const res = [];
    for (const mode of ["gates", "inputs"]) {
      await q.evaluate((mode) => { localStorage.setItem("logicgate_progress", JSON.stringify({ gates: { unlocked: 79, solved: [] }, inputs: { unlocked: 79, solved: [] } })); localStorage.setItem("logicgate_mode", mode); }, mode);
      await q.reload({ waitUntil: "domcontentloaded" }); await q.waitForTimeout(300);
      for (let i = 40; i < 80; i++) {
        await q.evaluate((i) => document.querySelector('#levelDots .dot[data-idx="' + i + '"]').click(), i);
        res.push(await q.evaluate(([mode, i]) => {
          const els = [...document.querySelectorAll("#nodes .node")].map((e) => e.getBoundingClientRect());
          let ov = 0;
          for (let a = 0; a < els.length; a++) for (let b = a + 1; b < els.length; b++) {
            const A = els[a], B = els[b];
            if (Math.min(A.right, B.right) - Math.max(A.left, B.left) > 1 && Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top) > 1) ov++;
          }
          const splits = __LOGICGATE_TEST__.nodes().filter((n) => n.fan > 1).length;
          return { at: mode + " " + (i + 1), ov, juncs: document.querySelectorAll("#wires .junc").length, splits, scroll: document.documentElement.scrollWidth > innerWidth };
        }, [mode, i]));
      }
    }
    const bad = res.filter((r) => r.ov || r.juncs !== r.splits || !r.splits || r.scroll);
    check("logicgate, " + label + ": every split level lays out with no node boxes overlapping, a junction dot per split, no sideways scroll", bad.length === 0, bad.slice(0, 4));
    // the 80 level dots wrap inside the page
    const dots = await q.evaluate(() => {
      const ds = [...document.querySelectorAll("#levelDots .dot")].map((d) => d.getBoundingClientRect());
      let ov = 0;
      for (let a = 0; a < ds.length; a++) for (let b = a + 1; b < ds.length; b++)
        if (Math.min(ds[a].right, ds[b].right) - Math.max(ds[a].left, ds[b].left) > 1 && Math.min(ds[a].bottom, ds[b].bottom) - Math.max(ds[a].top, ds[b].top) > 1) ov++;
      return { n: ds.length, ov, out: ds.filter((d) => d.left < 0 || d.right > innerWidth).length, rows: new Set(ds.map((d) => Math.round(d.top))).size };
    });
    check("logicgate, " + label + ": the 80 level dots wrap cleanly (none overlap or run off the page)", dots.n === 80 && !dots.ov && !dots.out, dots);
    check("logicgate, " + label + " (layouts): no page errors", q.errs.length === 0, q.errs);
    await q.close();
    await c2.close();
  }

  await layoutStandards({ browser, base, check, lib });

  // the 40 tree levels lay out as they did before the splits came in (the
  // game.js of 360c7f9), wherever that layout met the spacing standard
  const OLD = require("child_process").execSync("git show 360c7f9:games/logicgate/game.js", { cwd: lib.ROOT, encoding: "utf8" });
  const place = async (width, old) => {
    const c3 = await lib.newContext(browser, { viewport: { width, height: 900 } });
    const q = await lib.open(c3, base, "games/logicgate/", { before: (pg) => old
      ? pg.route(/\/games\/logicgate\/game\.js$/, (r) => r.fulfill({ contentType: "text/javascript", body: OLD })) : undefined });
    const out = {};
    for (const mode of ["gates", "inputs"]) {
      await q.evaluate((mode) => { localStorage.setItem("logicgate_progress", JSON.stringify({ gates: { unlocked: 39, solved: [] }, inputs: { unlocked: 39, solved: [] } })); localStorage.setItem("logicgate_mode", mode); }, mode);
      await q.reload({ waitUntil: "domcontentloaded" }); await q.waitForTimeout(300);
      for (const i of [0, 4, 9, 15, 19, 27, 33, 39]) {
        await q.evaluate((i) => document.querySelector('#levelDots .dot[data-idx="' + i + '"]').click(), i);
        out[mode + i] = await q.evaluate(() => {
          const els = [...document.querySelectorAll("#nodes .node")];
          const rs = els.map((e) => e.getBoundingClientRect());
          let ov = 0;   // (boxes overlapping or closer than 6 px: the layout the game now replaces)
          for (let a = 0; a < rs.length; a++) for (let b = a + 1; b < rs.length; b++)
            if (Math.min(rs[a].right, rs[b].right) - Math.max(rs[a].left, rs[b].left) > -6 && Math.min(rs[a].bottom, rs[b].bottom) - Math.max(rs[a].top, rs[b].top) > -6) ov++;
          // (the wires' shapes: their lighting before a Check has changed since, the switches' wires now dark too)
          return { at: els.map((e) => e.getAttribute("style")).join("|"), wires: [...document.querySelectorAll("#wires path")].map((w) => w.getAttribute("d")).join("|"), ov };
        });
      }
    }
    await q.close(); await c3.close();
    return out;
  };
  for (const width of [1200, 390]) {
    const now = await place(width, false), then = await place(width, true);
    const changed = Object.keys(then).filter((k) => !then[k].ov && (now[k].at !== then[k].at || now[k].wires !== then[k].wires));
    check("logicgate, " + width + "px: the tree levels lay out as before the splits (where no boxes came within 6 px)", changed.length === 0, changed);
  }
}

// ---- layout standards, measured on the board as drawn ---------------------
// Every level of both modes at 1200 and 390 px: no wire runs through a box
// that isn't one of its own two ends; no two boxes within 6 px; at 390 the
// bulb is in sight without scrolling; and a split circuit's routed wires
// cross fewer times than the same circuits drawn with the plain tree layout.
// (Runs in the page: samples each wire every 3 px.)
function measure(minGap) {
  const boxes = [...document.querySelectorAll("#nodes .node")].map((e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; });
  const svg = document.getElementById("wires"), ctm = svg.getScreenCTM();
  const wires = [...svg.querySelectorAll("path.wire")].map((w) => {
    const len = w.getTotalLength(), pts = [];
    for (let s = 0; s < len; s += 3) pts.push(w.getPointAtLength(s));
    pts.push(w.getPointAtLength(len));
    return pts.map((q) => new DOMPoint(q.x, q.y).matrixTransform(ctm));
  });
  const inside = (p, b, d) => p.x > b.l - d && p.x < b.r + d && p.y > b.t - d && p.y < b.b + d;
  let hits = 0;
  wires.forEach((pts) => {
    const own = (b) => inside(pts[0], b, 4) || inside(pts[pts.length - 1], b, 4);
    if (pts.some((p) => boxes.some((b) => !own(b) && inside(p, b, -2)))) hits++;
  });
  const side = (a, b, c) => (c.x - a.x) * (b.y - a.y) - (c.y - a.y) * (b.x - a.x);
  const cross = (p1, p2, p3, p4) => side(p3, p4, p1) * side(p3, p4, p2) < 0 && side(p1, p2, p3) * side(p1, p2, p4) < 0;
  const same = (p, q) => Math.abs(p.x - q.x) < 1 && Math.abs(p.y - q.y) < 1;
  let crossings = 0;
  for (let i = 0; i < wires.length; i++) for (let j = i + 1; j < wires.length; j++) {
    let A = wires[i], B = wires[j];
    if (same(A[0], B[0])) { A = A.slice(7); B = B.slice(7); }   // (a split's wires share their stub to the dot)
    for (let a = 0; a + 1 < A.length; a++) for (let b = 0; b + 1 < B.length; b++)
      if (Math.abs(A[a].x - B[b].x) < 8 && Math.abs(A[a].y - B[b].y) < 8 && cross(A[a], A[a + 1], B[b], B[b + 1])) crossings++;
  }
  let close = 0;
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i], b = boxes[j];
    if (Math.min(a.r, b.r) - Math.max(a.l, b.l) > -minGap && Math.min(a.b, b.b) - Math.max(a.t, b.t) > -minGap) close++;
  }
  const bulb = document.querySelector("#nodes .node.bulb").getBoundingClientRect(), frame = document.getElementById("boardFrame").getBoundingClientRect();
  return { hits, crossings, close, bulbSeen: bulb.left >= frame.left - 1 && bulb.right <= frame.right + 1 && bulb.right <= innerWidth };
}

async function layoutStandards({ browser, base, check, lib }) {
  const PLAIN = ["if (nodes.some(function (n) { return n.fan > 1; })) splitLayout();", ""];   // (the tree layout for every circuit)
  const run = async (width, plain) => {
    const ctx = await lib.newContext(browser, { viewport: { width, height: 900 } });
    const p = await lib.open(ctx, base, "games/logicgate/", plain ? { before: (pg) => lib.injectScript(pg, "games/logicgate/game.js", [PLAIN]) } : undefined);
    const out = {};
    for (const mode of ["gates", "inputs"]) {
      await p.evaluate((mode) => { localStorage.setItem("logicgate_progress", JSON.stringify({ gates: { unlocked: 79, solved: [] }, inputs: { unlocked: 79, solved: [] } })); localStorage.setItem("logicgate_mode", mode); }, mode);
      await p.reload({ waitUntil: "domcontentloaded" }); await p.waitForTimeout(300);
      for (let i = plain ? 40 : 0; i < 80; i++) {
        await p.evaluate((i) => document.querySelector('#levelDots .dot[data-idx="' + i + '"]').click(), i);
        out[mode + " " + (i + 1)] = await p.evaluate(measure, 6);
      }
    }
    const errs = p.errs;
    await p.close(); await ctx.close();
    return { out, errs };
  };
  const split = (o) => Object.keys(o).filter((k) => +k.split(" ")[1] > 40);
  for (const width of [1200, 390]) {
    const { out, errs } = await run(width, false);
    const hits = Object.keys(out).filter((k) => out[k].hits), close = Object.keys(out).filter((k) => out[k].close);
    check("logicgate, " + width + "px: no wire runs through a box, on any of the 160 levels", hits.length === 0, hits.slice(0, 6).map((k) => k + ": " + out[k].hits));
    check("logicgate, " + width + "px: no two boxes within 6 px of each other, on any level", close.length === 0, close.slice(0, 6).map((k) => k + ": " + out[k].close));
    if (width === 390) {
      const hidden = Object.keys(out).filter((k) => !out[k].bulbSeen);
      check("logicgate, 390px: every level's bulb is in sight without scrolling the board", hidden.length === 0, hidden.slice(0, 6));
    } else {
      const plain = (await run(width, true)).out, sum = (o, ks) => ks.reduce((a, k) => a + o[k].crossings, 0);
      for (const mode of ["gates", "inputs"]) {
        const ks = split(out).filter((k) => k.startsWith(mode));
        check("logicgate, " + mode + ": the split levels' routed wires cross fewer times than the plain layout's", sum(out, ks) < sum(plain, ks), { routed: sum(out, ks), plain: sum(plain, ks) });
      }
    }
    check("logicgate, " + width + "px (standards): no page errors", errs.length === 0, errs);
  }

  // a phone board shrunk to fit still plays: a gate dragged onto a slot lands, a switch toggles
  const { devices } = require("@playwright/test");
  const ctx = await lib.newContext(browser, devices["Pixel 7"]);
  const p = await lib.open(ctx, base, "games/logicgate/");
  const big = async (mode) => {
    await p.evaluate((mode) => { localStorage.setItem("logicgate_progress", JSON.stringify({ gates: { unlocked: 79, solved: [] }, inputs: { unlocked: 79, solved: [] } })); localStorage.setItem("logicgate_mode", mode); }, mode);
    await p.reload({ waitUntil: "domcontentloaded" }); await p.waitForTimeout(300);
    await p.evaluate(() => document.querySelector('#levelDots .dot[data-idx="79"]').click());
    return p.evaluate(() => { const m = /scale\(([\d.]+)\)/.exec(document.getElementById("board").style.transform); return m ? +m[1] : 1; });
  };
  const sg = await big("gates");
  const slot = await (await p.$(".gate.slot")).boundingBox(), chip = await (await p.$(".chip:not(.empty)")).boundingBox();
  await p.mouse.move(chip.x + chip.width / 2, chip.y + chip.height / 2); await p.mouse.down();
  await p.mouse.move(slot.x + slot.width / 2, slot.y + slot.height / 2, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(150);
  const landed = await p.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); const g = e && e.closest(".gate"); return !!g && g.classList.contains("filled"); }, [slot.x + slot.width / 2, slot.y + slot.height / 2]);
  check("logicgate, phone: on a board shrunk to fit, a gate dragged onto a slot lands in it", sg < 1 && landed, { scale: sg, landed });
  const si = await big("inputs");
  const sw = await (await p.$(".input.toggle")).boundingBox();
  await p.mouse.click(sw.x + sw.width / 2, sw.y + sw.height / 2); await p.waitForTimeout(100);
  const bit = await p.evaluate(() => document.querySelector(".input.toggle .bit").textContent);
  check("logicgate, phone: on a board shrunk to fit, tapping a switch sets it", si < 1 && bit === "0", { scale: si, bit });
  check("logicgate, phone (shrunk board): no page errors", p.errs.length === 0, p.errs);
  await p.close();
  await ctx.close();
}

// ---- the page behind the board: faint circuit traces with pulses of current
// running along them, under the page (after its grid), printed on it (the
// page's height, scrolling with it), taking no clicks, adding no scroll,
// there (and showing) with Visual FX on and off, at every size; in the
// theme's colours. As plain in the middle of a phone as at a laptop's
// sides, and never behind a word, wherever the pulses have got to and
// wherever the page is scrolled. With FX on the pulses run; a paused level
// holds them where they are and they run again after; turned off on the way
// they stop where they are (their own clocks kept, never sent back); with FX
// off from the start they lie still.
async function traces({ browser, base, check, lib }) {
  const { devices } = require("@playwright/test");
  const fxAt = (off) => ({ before: (pg) => pg.addInitScript((off) => { try { localStorage.setItem("reduceMotion:logicgate", off ? "1" : "0"); } catch (e) {} }, off) });
  // the layer, and each pulse's clock and place
  const look = (q) => q.evaluate(() => {
    const s = document.getElementById("traces"), svg = s && s.querySelector("svg");
    if (!s || !svg) return { missing: true };
    const cs = getComputedStyle(s), P = [...s.querySelectorAll("i")], A = P.map((i) => i.getAnimations()[0]).filter(Boolean);
    const tr = svg.querySelector(".tr");
    return {
      pulses: P.length, anims: A.length, lines: tr ? (tr.getAttribute("d").match(/M/g) || []).length : 0,
      // (absolute, and as tall as the page and level with it: printed on the
      // page, so the holes cut under its words hold still as it scrolls)
      pos: cs.position, page: s.offsetHeight === document.body.offsetHeight && s.getBoundingClientRect().top === document.body.getBoundingClientRect().top,
      z: cs.zIndex, events: cs.pointerEvents, under: +getComputedStyle(document.querySelector(".wrap")).zIndex > +cs.zIndex,
      t: A[0] ? A[0].currentTime : null, poses: P.map((i) => getComputedStyle(i).transform),
      playing: A.filter((x) => x.playState === "running").length, held: document.body.classList.contains("lg-held")
    };
  });
  const changed = (a, b) => a.poses.filter((x, k) => x !== b.poses[k]).length;
  const moves = async (q) => {
    const a = await look(q);
    await q.waitForFunction((t) => { const i = document.querySelector("#traces i"), x = i && i.getAnimations()[0]; return !!x && x.currentTime > t + 400; }, a.t || 0, { timeout: 6000, polling: 100 }).catch(() => {});
    const b = await look(q);
    return { a: a.t, b: b.t, changed: a.missing ? 0 : changed(a, b), playing: b.playing, moved: !a.missing && b.t > a.t + 400 && changed(a, b) > 0 && b.playing === b.anims && b.anims > 0 };
  };
  const still = async (q) => {
    await q.waitForFunction(() => [...document.querySelectorAll("#traces i")].every((i) => i.getAnimations().every((x) => x.playState !== "running" && !x.pending)), null, { timeout: 5000 }).catch(() => {});
    const a = await look(q); await q.waitForTimeout(700); const b = await look(q);
    return { a: a.t, b: b.t, changed: a.missing ? -1 : changed(a, b), playing: b.playing, still: !a.missing && a.t === b.t && changed(a, b) === 0 && b.playing === 0 && b.anims === b.pulses && b.pulses > 0 };
  };
  for (const [label, opts] of [["1280x900", {}], ["1366x657", { viewport: { width: 1366, height: 657 } }], ["1280x600", { viewport: { width: 1280, height: 600 } }],
    ["1707x890 at 1.5x", { viewport: { width: 1707, height: 890 }, deviceScaleFactor: 1.5 }], ["Pixel 7", devices["Pixel 7"]],
    ["phone 320x568", { viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true }], ["sideways 844x390", { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true }]]) {
    const c = await lib.newContext(browser, opts);
    const seen = {};
    for (const off of [false, true]) {
      const q = await lib.open(c, base, "games/logicgate/", fxAt(off));
      const r = await look(q);
      const sh = await q.evaluate(() => { const s = document.getElementById("traces"); if (!s) return null; const a = document.documentElement.scrollHeight, w = document.documentElement.scrollWidth; s.style.display = "none"; const b = document.documentElement.scrollHeight, v = document.documentElement.scrollWidth; s.style.display = ""; return a === b && w === v; });
      // (showing: the page with it differs from the page without it; FX off,
      // so nothing else moves. Faded out, not hidden: hidden, the words over
      // it are smoothed another way, and the page would differ without it)
      let shows = null;
      if (off && !r.missing) {
        const a = await q.screenshot();
        await q.evaluate(() => { document.getElementById("traces").style.opacity = "0"; });
        const b = await q.screenshot();
        await q.evaluate(() => { document.getElementById("traces").style.opacity = ""; });
        shows = !a.equals(b);
      }
      seen[off ? "off" : "on"] = { pulses: r.pulses, lines: r.lines, pos: r.pos, page: r.page, z: r.z, events: r.events, under: r.under, noScroll: sh, shows, errs: q.errs.length };
      await q.close();
    }
    const ok = (r) => r.lines >= 4 && r.pulses === r.lines && r.pos === "absolute" && r.page && r.z === "0" && r.under && r.events === "none" && r.noScroll === true && r.errs === 0;
    check("logicgate, " + label + ": circuit traces, a pulse to each, lie on the page under everything, taking no clicks, adding no scroll, with Visual FX on and off",
      ok(seen.on) && ok(seen.off) && seen.off.shows === true, seen);
    await c.close();
  }

  // two screenshots decoded in the page: the strongest difference between
  // them across a band of the width (x0 to x1, as parts of it), and which of
  // some boxes (device pixels) differ at all
  const compare = (q, a, b, x0, x1, boxes) => q.evaluate(async ([a, b, x0, x1, boxes]) => {
    const load = async (s) => { const i = new Image(); i.src = "data:image/png;base64," + s; await i.decode(); const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const g = c.getContext("2d"); g.drawImage(i, 0, 0); return { w: i.width, h: i.height, d: g.getImageData(0, 0, i.width, i.height).data }; };
    const A = await load(a), B = await load(b);
    const at = (x, y) => { const k = (y * A.w + x) * 4; return Math.max(Math.abs(A.d[k] - B.d[k]), Math.abs(A.d[k + 1] - B.d[k + 1]), Math.abs(A.d[k + 2] - B.d[k + 2])); };
    let max = 0;
    for (let y = 0; y < A.h; y++) for (let x = Math.round(x0 * A.w); x < Math.round(x1 * A.w); x++) max = Math.max(max, at(x, y));
    const differ = (boxes || []).filter((r) => { for (let y = r.y0; y < r.y1; y++) for (let x = r.x0; x < r.x1; x++) if (at(x, y)) return true; return false; }).map((r) => r.what);
    return { max, differ };
  }, [a.toString("base64"), b.toString("base64"), x0, x1, boxes || null]);
  // (the page with the traces, then without: faded out, not hidden. Hidden,
  // the layer stops being one of its own, and the words over it are then
  // smoothed another way, so every word differs by up to 135 levels on a
  // laptop with no trace under any of them)
  const shots = async (q) => {
    const a = await q.screenshot();
    await q.evaluate(() => { document.getElementById("traces").style.opacity = "0"; });
    const b = await q.screenshot();
    await q.evaluate(() => { document.getElementById("traces").style.opacity = ""; });
    return [a, b];
  };
  const settle = (q) => q.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

  // as plain in the middle of a phone as at a laptop's sides: the strongest
  // a trace's line shows in the middle half of a phone's screen (the page
  // with the traces against the page without them, at the top, the middle
  // and the bottom, the pulses set aside, FX off so nothing moves) is at
  // least three quarters of the strongest at a laptop's left margin (not
  // all of it: on the smallest phone the plainest stretch in the middle can
  // run at a slant, or partly under a word's cut, a little fainter; faded
  // to under a third over the middle, as they were, they fail)
  const lineAt = async (opts, x0, x1) => {
    const c = await lib.newContext(browser, opts);
    const q = await lib.open(c, base, "games/logicgate/", fxAt(true));
    await q.addStyleTag({ content: "#traces i { display: none !important; }" });
    let best = 0;
    for (const y of [0, "mid", 1e5]) {
      await q.evaluate((y) => window.scrollTo(0, y === "mid" ? (document.documentElement.scrollHeight - innerHeight) / 2 : y), y); await settle(q);
      const [a, b] = await shots(q);
      best = Math.max(best, (await compare(q, a, b, x0, x1)).max);
    }
    const errs = q.errs.length; await c.close();
    return { best, errs };
  };
  const lap = await lineAt({}, 0, 0.14);
  for (const [label, opts] of [["Pixel 7", devices["Pixel 7"]], ["phone 320x568", { viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true }]]) {
    const ph = await lineAt(opts, 0.25, 0.75);
    check("logicgate, " + label + ": the traces show as plainly in the middle of the screen as at a laptop's sides",
      lap.best >= 20 && ph.best >= 0.75 * lap.best && !lap.errs && !ph.errs, { laptopSides: lap.best, phoneMiddle: ph.best, errs: lap.errs + ph.errs });
  }

  // on the grid wherever the page is scrolled: the grid and the traces are
  // both printed on the page, so with it scrolled 13 px (half a square) the
  // first trace's first corner, laid on a crossing of the grid, is still on
  // a grid line: a screen of bare grid (all else hidden) is brightest every
  // 26 px at that corner's row
  {
    const c = await lib.newContext(browser, { viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true });
    const q = await lib.open(c, base, "games/logicgate/", fxAt(true));
    const at = await q.evaluate(() => {
      window.scrollTo(0, 13);
      const t = document.getElementById("traces"), m = /M\s*([-\d.]+)\s+([-\d.]+)/.exec(t.querySelector(".tr").getAttribute("d"));
      return { scrolled: scrollY, row: t.getBoundingClientRect().top + +m[2] };
    });
    await q.addStyleTag({ content: "body > * { visibility: hidden !important; }" });
    await settle(q);
    const phase = await q.evaluate(async (s) => {
      const i = new Image(); i.src = "data:image/png;base64," + s; await i.decode();
      const cv = document.createElement("canvas"); cv.width = i.width; cv.height = i.height; const g = cv.getContext("2d"); g.drawImage(i, 0, 0);
      const d = g.getImageData(0, 0, i.width, i.height).data, sum = new Array(26).fill(0);
      for (let y = 0; y < i.height; y++) for (let x = 0; x < i.width; x++) sum[y % 26] += d[(y * i.width + x) * 4 + 1];
      return sum.indexOf(Math.max(...sum));
    }, (await q.screenshot()).toString("base64"));
    const row = ((Math.floor(at.row) % 26) + 26) % 26;
    check("logicgate, phone scrolled half a square: the traces still lie on the grid's lines (the grid scrolls with them)",
      at.scrolled === 13 && row === phase && !q.errs.length, { at, row, gridRow: phase, errs: q.errs });
    await c.close();
  }

  // never behind a word: every word on the bare page (each by its lines) and
  // every see-through control (a greyed-out button, a locked level's dot, a
  // used-up gate, by its whole face) looks the same with the traces and
  // without them, with the pulses at four points of their rounds, on a
  // laptop and on a phone at the top, the middle and the bottom of the page,
  // and again with a hint showing. (Found from the page itself: a word whose
  // nearest backing, going out, is the page, or a see-through box on the
  // way.) The phone with every background made to scroll, as an iPhone has
  // a background fixed to the window: nothing here leans on one. And the
  // traces do pass under some of them: with the cut lifted, some differ.
  const regions = (q) => q.evaluate(() => {
    const dpr = devicePixelRatio, vw = innerWidth, vh = innerHeight, out = [], seen = new Set();
    const frame = document.getElementById("boardFrame"), wrap = document.querySelector(".wrap");
    const add = (r, what) => {
      const x0 = Math.ceil(Math.max(0, r.left) * dpr), y0 = Math.ceil(Math.max(0, r.top) * dpr);
      const x1 = Math.floor(Math.min(vw, r.right) * dpr), y1 = Math.floor(Math.min(vh, r.bottom) * dpr);
      if (x1 > x0 && y1 > y0) out.push({ x0, y0, x1, y1, what });
    };
    const opaque = (cs) => { const m = /rgba?\(([^)]*)\)/.exec(cs.backgroundColor), p = m ? m[1].split(/[ ,/]+/).filter(Boolean) : []; return p.length === 3 || (p.length === 4 && +p[3] === 1); };
    const walker = document.createTreeWalker(wrap, NodeFilter.SHOW_TEXT);
    for (let t = walker.nextNode(); t; t = walker.nextNode()) {
      if (!t.nodeValue.trim() || frame.contains(t)) continue;
      let bare = true, face = null;
      for (let e = t.parentElement; e && e !== wrap; e = e.parentElement) {
        const cs = getComputedStyle(e);
        if (+cs.opacity === 0 || cs.visibility === "hidden") { bare = false; break; }
        if (+cs.opacity < 1) { face = e; break; }
        if (opaque(cs) || cs.backgroundImage !== "none") { bare = false; break; }
      }
      if (face) { if (!seen.has(face)) { seen.add(face); add(face.getBoundingClientRect(), (face.id || face.className) + " " + face.textContent.trim().slice(0, 12)); } }
      else if (bare) { const r = document.createRange(); r.selectNodeContents(t); for (const b of r.getClientRects()) add(b, t.nodeValue.trim().slice(0, 16)); }
    }
    return out;
  });
  const sweep = async (q, ys, steps, tally) => {
    for (const y of ys) {
      await q.evaluate((y) => window.scrollTo(0, y === "mid" ? (document.documentElement.scrollHeight - innerHeight) / 2 : y), y);
      for (let k = 0; k < steps; k++) {
        await q.evaluate((f) => document.querySelectorAll("#traces i").forEach((i) => i.getAnimations().forEach((a) => { a.currentTime = f * a.effect.getComputedTiming().duration; })), k / steps);
        await settle(q);
        const boxes = await regions(q);
        const [a, b] = await shots(q);
        const r = await compare(q, a, b, 0, 0, boxes);
        tally.steps++; tally.words = Math.max(tally.words, boxes.length);
        r.differ.forEach((w) => tally.showed.push(w + " at " + y + ", " + k + "/" + steps));
        // (the cut lifted: do the traces pass under any of them here?)
        await q.evaluate(() => { const t = document.getElementById("traces"); t.dataset.m = t.style.maskImage; t.style.webkitMaskImage = t.style.maskImage = "none"; });
        await settle(q);
        const [c] = await shots(q);
        await q.evaluate(() => { const t = document.getElementById("traces"); t.style.webkitMaskImage = t.style.maskImage = t.dataset.m; });
        if ((await compare(q, c, b, 0, 0, boxes)).differ.length) tally.over++;
      }
    }
  };
  for (const [label, opts, ys, scroll] of [["1280x900", {}, [0], false], ["Pixel 7", devices["Pixel 7"], [0, "mid", 1e5], true]]) {
    const c = await lib.newContext(browser, opts);
    const q = await lib.open(c, base, "games/logicgate/", fxAt(true));
    if (scroll) await q.addStyleTag({ content: "*, *::before, *::after { background-attachment: scroll !important; }" });
    const plain = { steps: 0, words: 0, over: 0, showed: [] };
    await sweep(q, ys, 4, plain);
    await q.evaluate(() => window.scrollTo(0, 0));
    await q.click("#hintBtn");
    await q.waitForFunction(() => { const h = document.getElementById("hint"); return h.classList.contains("show") && h.textContent.trim() && +getComputedStyle(h).opacity === 1; }, null, { timeout: 4000 }).catch(() => {});
    const hint = { steps: 0, words: 0, over: 0, showed: [] };
    await sweep(q, ys, 2, hint);
    check("logicgate, " + label + ": the traces and their pulses never show behind a word or through a see-through button or dot, wherever the pulses are and the page is scrolled, a hint showing or not" + (scroll ? " (every background scrolling, as on an iPhone)" : ""),
      plain.steps === 4 * ys.length && hint.steps === 2 * ys.length && plain.words > 10 && plain.over + hint.over > 0 && !plain.showed.length && !hint.showed.length && !q.errs.length,
      { plain, hint, errs: q.errs });
    await c.close();
  }
  const sc = await lib.newContext(browser);
  let q = await lib.open(sc, base, "games/logicgate/", fxAt(false));
  const onLevel = await moves(q);
  await q.keyboard.press("p");
  await q.waitForFunction(() => document.body.classList.contains("lg-held"), null, { timeout: 5000 }).catch(() => {});
  const held = await still(q);
  const card = await q.evaluate(() => { const c = document.querySelector(".gs-pause"); return !!c && !c.hidden; });
  await q.keyboard.press("p");
  await q.waitForFunction(() => !document.body.classList.contains("lg-held"), null, { timeout: 5000 }).catch(() => {});
  const again = await moves(q);
  check("logicgate, Visual FX on: pulses run along the traces; a paused level holds them where they are, and they run again after",
    onLevel.moved && card && held.still && again.moved, { onLevel, card, held, again });
  // in the theme's colours: the breadboard's line colour and green signal
  const colours = await q.evaluate(() => {
    document.querySelector('.theme-btn[data-theme-id="breadboard"]').click();
    const tr = document.querySelector("#traces .tr"), i = document.querySelector("#traces i");
    return { line: tr && getComputedStyle(tr).stroke, pulse: i && getComputedStyle(i).backgroundImage };
  });
  check("logicgate: the traces and pulses take the theme's colours (breadboard: its line colour, its green signal)",
    colours.line === "rgb(202, 191, 159)" && !!colours.pulse && colours.pulse.includes("rgb(31, 157, 87)"), colours);
  // FX turned off on the way: judged by the pulses' own clock, read in the
  // same moment the switch is pressed (a busy machine may let them run on a
  // little before the pause lands, but never back)
  const before = await q.evaluate(() => { const i = document.querySelector("#traces i"), a = i && i.getAnimations()[0]; const t = a ? a.currentTime : null; document.querySelector(".rm-toggle").click(); return t; });
  const stopped = await still(q);
  await q.evaluate(() => document.querySelector(".rm-toggle").click());
  const on = await moves(q);
  check("logicgate, Visual FX turned off on the way: the pulses stop where they are, no jump; on again they run on",
    before > 300 && stopped.b >= before && stopped.b < before + 3000 && stopped.still && on.moved, { before, stopped, on });
  check("logicgate (traces): no page errors", q.errs.length === 0, q.errs);
  await q.close();
  q = await lib.open(sc, base, "games/logicgate/", fxAt(true));
  const off = await still(q);
  check("logicgate, Visual FX off: the pulses lie still where they start", off.still && off.b === 0, off);
  await q.close();
  await sc.close();
}
