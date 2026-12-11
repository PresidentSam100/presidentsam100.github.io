// Themed text and pop-ups: no browser confirm / alert / prompt boxes anywhere
// (the shared GameShell dialogs, or the hub's own), the dialogs take keys
// away from the game while they're up, the pause card's Resume button gets
// the game's font, Klondike's corner buttons are filled, the shared coin
// flip can be restyled per game, the corner icons are drawn in each game's
// own colour, and a game's short writing is in its theme's face.
module.exports = async ({ browser, base, check, lib }) => {
  const ctx = await lib.newContext(browser);
  // record any native dialog instead of showing it
  const before = (p) => p.addInitScript(() => {
    window.__native = [];
    ["alert", "confirm", "prompt"].forEach((k) => { window[k] = (msg) => { window.__native.push(k + ": " + msg); return k === "confirm" ? true : null; }; });
    // and count keys that get past the dialog to the page
    window.__leaked = [];
    document.addEventListener("keydown", (e) => window.__leaked.push(e.key));
  });
  const dlg = (p) => p.evaluate(() => {
    const d = document.querySelector(".gs-dialog");
    if (!d) return null;
    const ta = d.querySelector("textarea");
    return {
      title: d.querySelector("h2").textContent,
      text: (d.querySelector("p") || {}).textContent || "",
      copy: ta ? ta.value : null,
      selected: ta ? ta.selectionEnd - ta.selectionStart === ta.value.length && document.activeElement === ta : null,
      focus: document.activeElement && d.contains(document.activeElement),
      bg: getComputedStyle(d.querySelector(".gs-pause-card")).backgroundImage + " " + getComputedStyle(d.querySelector(".gs-pause-card")).backgroundColor,
      font: getComputedStyle(d.querySelector("button")).fontFamily,
    };
  });
  const native = (p) => p.evaluate(() => window.__native);
  const leaked = (p) => p.evaluate(() => { const l = window.__leaked.slice(); window.__leaked.length = 0; return l; });
  const done = async (p, g) => { check(g + ": no page errors", p.errs.length === 0, p.errs); await p.close(); };

  // ---- the share-result fallbacks: the clipboard refuses, the copy box shows
  const shares = {
    "lights-out": { n: 7, ymd: "2026-10-04", moves: 12, par: 10 },
    "mahjong": { n: 7, ymd: "2026-10-04", ms: 312000 },
    "minesweeper": { n: 7, ymd: "2026-10-04", secs: 61.5, tries: 2 },
    "passport": { n: 7, ymd: "2026-10-04", score: 8, typed: false },
    "science-fair": { n: 7, ymd: "2026-10-04", best: 6, used: 2 },
  };
  for (const g of Object.keys(shares)) {
    const p = await lib.open(ctx, base, "games/" + g + "/", {
      before: async (pg) => {
        await before(pg);
        // expose shareDaily, fed a made-up daily result
        await lib.injectScript(pg, "games/" + g + "/game.js", [["function shareDaily() {",
          "window.__share = function (d) { var rd = readDaily; readDaily = function () { return d; }; try { shareDaily(); } finally { readDaily = rd; } };\n  function shareDaily() {"]]);
        await pg.addInitScript(() => { Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: () => Promise.reject(new Error("denied")) } }); });
      },
    });
    await p.evaluate((d) => window.__share(d), shares[g]);
    await p.waitForTimeout(150);
    const d = await dlg(p);
    check(g + ": the share fallback is the themed copy box, text selected", !!d && /Daily|Visa Run|Field Trip/.test(d.copy || "") && d.selected === true, d);
    await leaked(p);
    await p.keyboard.press("p"); await p.keyboard.press("Escape");
    const gone = !(await dlg(p)), lk = await leaked(p);
    check(g + ": keys don't reach the game while it's up; Esc closes it", gone && lk.length === 0, { gone, lk });
    check(g + ": no browser prompt()", (await native(p)).length === 0, await native(p));
    await done(p, g);
  }

  // Klondike's daily Share: "copied!" on the button when the clipboard takes
  // it (it used to copy silently), the copy box when it refuses
  for (const ok of [true, false]) {
    const p = await lib.open(ctx, base, "games/klondike/", {
      before: async (pg) => {
        await before(pg);
        await lib.injectScript(pg, "games/klondike/game.js", [["function winBox(isBest) {", "window.__win = function () { winBox(false); };\n  function winBox(isBest) {"]]);
        await pg.addInitScript((ok) => { Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: () => ok ? Promise.resolve() : Promise.reject(new Error("denied")) } }); }, ok);
      },
    });
    await p.evaluate(() => document.getElementById("m-daily").click()); await p.waitForTimeout(300);   // (in the closed Game menu) a daily deal, so the win box offers Share
    await p.evaluate(() => window.__win()); await p.waitForTimeout(200);
    await p.evaluate(() => [...document.querySelectorAll("#mb-row button")].find((b) => b.textContent === "Share").click());
    await p.waitForTimeout(200);
    const r = await p.evaluate(() => ({ btns: [...document.querySelectorAll("#mb-row button")].map((b) => b.textContent), box: !document.getElementById("shade").hidden }));
    const d = await dlg(p);
    if (ok) check("klondike share: the button says copied! (the win box stays up)", r.box && r.btns.includes("copied!") && !d, { r, d });
    else check("klondike share: a refused clipboard opens the themed copy box", !!d && /Daily claim/.test(d.copy || ""), { r, d });
    check("klondike share: no browser prompt()", (await native(p)).length === 0, await native(p));
    await done(p, "klondike share");
  }

  // the copy box borrows the game's look: Lights Out's back link is solid, so
  // the card is too, in its font (not the browser's)
  {
    const p = await lib.open(ctx, base, "games/lights-out/");
    const r = await p.evaluate(() => {
      window.GameShell.copyBox({ text: "hello" });
      const back = getComputedStyle(document.querySelector(".nav-back-games"));
      const card = getComputedStyle(document.querySelector(".gs-dialog .gs-pause-card"));
      const btn = getComputedStyle(document.querySelector(".gs-dialog button"));
      return { backBg: back.backgroundColor, cardBg: card.backgroundColor, backFont: back.fontFamily, btnFont: btn.fontFamily, size: btn.fontSize };
    });
    check("copy box: the back link's colour and font", r.cardBg === r.backBg && r.btnFont === r.backFont && r.size === "16px", r);
    // Enter presses Copy (the old copy command), which closes it
    // (the copy finishes first, slower on a busy machine: wait for the box to go)
    await p.keyboard.press("Enter");
    await p.waitForFunction(() => !document.querySelector(".gs-dialog"), null, { timeout: 8000 }).catch(() => {});
    check("copy box: Enter copies and closes", !(await dlg(p)), await dlg(p));
    await done(p, "lights-out copy box");
  }

  // ---- Slither: a level link that doesn't parse -> themed alert, not alert()
  {
    const p = await lib.open(ctx, base, "games/slither/#play=v1.notalevel", { before });
    const d = await dlg(p);
    check("slither: a broken level link shows the themed alert", !!d && /doesn't work/.test(d.title) && d.focus, d);
    check("slither: its look is the back link's bronze gradient", !!d && /gradient/.test(d.bg), d && d.bg);
    await p.keyboard.press("Escape");
    check("slither: Esc closes the alert", !(await dlg(p)) && (await native(p)).length === 0, await native(p));
    await done(p, "slither alert");
  }

  // ---- Slither labyrinth: starting a new pack run over a saved one asks first
  {
    const p = await lib.open(ctx, base, "games/slither/", { before });
    const lab = async () => { await p.click("#mode-pick [data-mode=lab]"); await p.waitForTimeout(300); };   // the run buttons are on the Labyrinth menu
    await lab();
    const zone = await p.evaluate(() => {
      const b = [...document.querySelectorAll("button.btn")].find((x) => /^Start a /.test(x.title) && !x.disabled);
      return b ? b.textContent.replace(/🏆.*/, "") : null;
    });
    await p.evaluate((z) => localStorage.setItem("slither_labyrinth", JSON.stringify({ best: {}, run: { zone: z, idx: 0, lives: 4, apples: 0 } })), zone);
    await p.reload({ waitUntil: "domcontentloaded" }); await p.waitForTimeout(500); await lab();
    const startBtn = () => p.evaluate(() => [...document.querySelectorAll("button.btn")].find((x) => /^Start a /.test(x.title) && !x.disabled).click());
    const run = () => p.evaluate(() => (JSON.parse(localStorage.getItem("slither_labyrinth")) || {}).run);
    await startBtn(); await p.waitForTimeout(100);
    const d = await dlg(p);
    check("slither run: giving up a saved run asks in the themed dialog", !!d && /Give up/.test(d.title) && /×4 lives/.test(d.text), d);
    await p.keyboard.press("Escape"); await p.waitForTimeout(100);
    const kept = await run();
    check("slither run: Esc keeps the run", !(await dlg(p)) && kept && kept.lives === 4, kept);
    await startBtn(); await p.waitForTimeout(100);
    await p.keyboard.press("Enter"); await p.waitForTimeout(300);
    const fresh = await run();
    check("slither run: Enter gives it up and starts fresh", !(await dlg(p)) && fresh && fresh.lives === 9, fresh);
    check("slither run: no browser confirm()", (await native(p)).length === 0, await native(p));
    await done(p, "slither run");
  }

  // ---- Slither's editor: New and Delete ask in the themed dialog; while it's
  // up the tool keys (P / R / F) do nothing
  {
    const p = await lib.open(ctx, base, "games/slither/editor.html", { before });
    const tool = () => p.evaluate(() => (document.querySelector("#ed-tools .btn.sel") || {}).dataset.tool);
    await p.click("#ed-tools [data-tool=fill]");
    await p.click("#ed-clear"); await p.waitForTimeout(100);
    const d = await dlg(p);
    check("editor: New asks in the themed dialog", !!d && /blank level/.test(d.title), d);
    await p.keyboard.press("r");
    check("editor: R doesn't switch tools behind the dialog", (await tool()) === "fill", await tool());
    await p.keyboard.press("Escape");
    check("editor: Esc cancels", !(await dlg(p)), null);
    // save a level, then delete it
    await p.click("#ed-save"); await p.waitForTimeout(150);
    const count = () => p.evaluate(() => JSON.parse(localStorage.getItem("slither_custom") || "[]").length);
    const n0 = await count();
    const del = () => p.evaluate(() => { const r = [...document.querySelectorAll(".ed-mine-row button")].find((b) => b.textContent === "✕"); r.click(); });
    await del(); await p.waitForTimeout(100);
    const dd = await dlg(p);
    check("editor: Delete asks in the themed dialog", !!dd && /Delete/.test(dd.title), dd);
    await p.keyboard.press("Escape"); await p.waitForTimeout(100);
    const n1 = await count();
    await del(); await p.waitForTimeout(100);
    await p.keyboard.press("Enter"); await p.waitForTimeout(150);
    const n2 = await count();
    check("editor: Esc keeps the level, Enter deletes it", n0 === 1 && n1 === 1 && n2 === 0, { n0, n1, n2 });
    check("editor: no browser confirm()", (await native(p)).length === 0, await native(p));
    await done(p, "slither editor");
  }

  // ---- the hub's "reset all high scores" asks in its own dialog
  {
    const p = await lib.open(ctx, base, "games/", { before, waitCorner: false });
    // (with the pre-rename keys ClickTap and Tile Maze copy forward on load,
    // which the reset has to clear as well, or the next visit restores them)
    await p.evaluate(() => { localStorage.setItem("lightsout_best", "5"); localStorage.setItem("clickrush_best_mouse_10", "9"); localStorage.setItem("colorTileMaze.v1", "{}"); });
    const kept = () => p.evaluate(() => localStorage.getItem("lightsout_best"));
    const legacy = () => p.evaluate(() => [localStorage.getItem("clickrush_best_mouse_10"), localStorage.getItem("colorTileMaze.v1")]);
    const open = () => p.evaluate(() => document.getElementById("reset-dialog").open);
    await p.click("#reset-scores"); await p.waitForTimeout(100);
    const o1 = await open();
    await p.keyboard.press("Enter"); await p.waitForTimeout(100);
    const o2 = await open(), k1 = await kept();
    await p.click("#reset-scores"); await p.waitForTimeout(100);
    await p.keyboard.press("Escape"); await p.waitForTimeout(150);
    const o3 = await open(), k2 = await kept();
    const msg = await p.evaluate(() => document.getElementById("reset-msg").textContent);
    check("hub: reset asks in the page's dialog; Enter (any other key) keeps scores, Esc clears them", o1 && !o2 && k1 === "5" && !o3 && /cleared|no saved/.test(msg), { o1, o2, k1, o3, k2, msg });
    const lg = await legacy();
    check("hub: reset also clears ClickTap's and Tile Maze's pre-rename keys", lg[0] === null && lg[1] === null, lg);
    check("hub: no browser confirm()", (await native(p)).length === 0, await native(p));
    await done(p, "hub");
  }

  // ---- every shared pause card: the Resume button is in the game's font at
  // 16px (an invalid `font:` shorthand used to leave it in the browser's 13px)
  {
    const blank = await ctx.newPage();
    const ua = await blank.evaluate(() => { const b = document.body.appendChild(document.createElement("button")); const cs = getComputedStyle(b); return { family: cs.fontFamily, size: cs.fontSize }; });
    await blank.close();
    const bad = [], seen = [];
    for (const g of lib.gamePages()) {
      const p = await lib.open(ctx, base, "games/" + g, { settle: 250 });
      const r = await p.evaluate(() => {
        const ov = document.querySelector(".gs-pause:not(.gs-dialog)");
        if (!ov) return null;
        const cs = getComputedStyle(ov.querySelector("button"));
        return { family: cs.fontFamily, size: cs.fontSize, overlay: getComputedStyle(ov).fontFamily };
      });
      if (r) {
        seen.push(g);
        const themed = r.family !== ua.family || r.overlay === ua.family;
        if (!themed || r.size === ua.size) bad.push(Object.assign({ g }, r));
      }
      await p.close();
    }
    check("pause card: Resume button in the game's font on all " + seen.length + " pages with the shared card", seen.length > 15 && bad.length === 0, { ua, bad });
  }

  // ---- Klondike: the corner buttons and pause card take the wood colour
  {
    const p = await lib.open(ctx, base, "games/klondike/");
    const r = await p.evaluate(() => {
      const fill = (sel) => { const e = document.querySelector(sel); if (!e) return "missing"; const cs = getComputedStyle(e); return cs.backgroundImage !== "none" ? "gradient" : cs.backgroundColor; };
      const ov = document.querySelector(".gs-pause:not(.gs-dialog)");
      return { fx: fill(".rm-toggle"), mute: fill(".mute-toggle"), pause: fill(".gs-pause-btn"), card: ov ? ov.style.getPropertyValue("--gs-bg") : "missing" };
    });
    const filled = (v) => v && v !== "missing" && v !== "rgba(0, 0, 0, 0)" && v !== "transparent";
    check("klondike: ✨ / 🔊 / ⏸ and the pause card are filled", filled(r.fx) && filled(r.mute) && filled(r.pause) && filled(r.card), r);
    await done(p, "klondike");
  }

  // ---- the coin flip: class hooks, the default look, and a game's own
  {
    const look = (g) => async () => {
      const p = await lib.open(ctx, base, "games/" + g + "/");
      const r = await p.evaluate(() => {
        window.coinFlip({ you: "You (X)", cpu: "CPU (O)" }, () => {});
        const q = (s) => document.querySelector(s);
        const card = q(".cf-card") && getComputedStyle(q(".cf-card"));
        return {
          parts: [".cf-overlay", ".cf-card", ".cf-title", ".cf-window", ".cf-sub"].every((s) => q(s)),
          bg: card && card.backgroundColor, bgImg: card && card.backgroundImage, shadow: card && card.boxShadow,
          winFont: q(".cf-window") && getComputedStyle(q(".cf-window")).fontFamily,
        };
      });
      await done(p, g + " coin flip");
      return r;
    };
    const dots = await look("dots-and-boxes")();
    check("coin flip: every part has its class; the default glass card stays where a game doesn't restyle it", dots.parts && dots.bg === "rgba(12, 18, 30, 0.55)", dots);
    const ttt = await look("tic-tac-toe")();
    check("coin flip: Tic-Tac-Toe's is a slate in an oak frame, chalked in Cabin Sketch", /176, 122, 69/.test(ttt.shadow) && /Cabin Sketch/.test(ttt.winFont), ttt);
    const salvo = await look("salvo")();
    check("coin flip: Salvo's is a steel plate in Black Ops One", /gradient/.test(salvo.bgImg) && /Black Ops One/.test(salvo.winFont), salvo);
  }

  // ---- the corner icons: the ✨, the speaker and the ⏸ are drawn flat in the
  // button's own text colour, on every game page (as emoji they ignored each
  // game's palette, and a phone draws them unlike a computer). Each is the
  // page's own shape, masked over the emoji at one size, so it doesn't depend
  // on the device's emoji font; the emoji stays in the label, unseen.
  // <html data-corner-icons="color"> keeps the emoji
  {
    const bad = [];
    let pages = 0, pauses = 0;
    for (const g of lib.gamePages()) {
      const p = await lib.open(ctx, base, "games/" + g, { settle: 250 });
      const r = await p.evaluate(() => [".rm-toggle", ".mute-toggle", ".gs-pause-btn"].map((sel) => {
        const b = document.querySelector(sel), i = b && b.querySelector(".gs-ico");
        if (!b && sel === ".gs-pause-btn") return "";            // (not every game can pause)
        if (!i) return sel + ": no icon";
        const ink = getComputedStyle(b).color, glyph = i.firstElementChild, shape = getComputedStyle(i, "::before");
        const mask = shape.webkitMaskImage || shape.maskImage || "";
        const flat = !!glyph && getComputedStyle(glyph).visibility === "hidden" && shape.backgroundColor === ink && mask.indexOf('url("data:image/svg') === 0 &&
          shape.width === shape.height && parseFloat(shape.width) >= 14 && glyph.textContent.length > 0;
        return flat ? (sel === ".gs-pause-btn" ? "paused-ok" : "") : sel + ": glyph " + (glyph && getComputedStyle(glyph).visibility) + ", shape " + shape.backgroundColor + " " + shape.width + "x" + shape.height + " / " + mask.slice(0, 24) + " (ink " + ink + ")";
      }).filter(Boolean));
      pages++;
      if (r.includes("paused-ok")) pauses++;
      const wrong = r.filter((x) => x !== "paused-ok");
      if (wrong.length) bad.push({ g, r: wrong });
      await p.close();
    }
    check("corner icons: the ✨, the speaker and the ⏸ are drawn flat in the button's own colour, at one size, on all " + pages + " game pages", pages > 40 && pauses > 15 && bad.length === 0, { pauses, bad });
    const p = await lib.open(ctx, base, "games/tic-tac-toe/");
    const kept = await p.evaluate(() => {
      document.documentElement.setAttribute("data-corner-icons", "color");
      const ico = document.querySelector(".rm-toggle .gs-ico");
      if (!ico || !ico.firstElementChild) return { glyph: "no icon" };
      return { glyph: getComputedStyle(ico.firstElementChild).visibility, shape: getComputedStyle(ico, "::before").content };
    });
    check("corner icons: <html data-corner-icons=\"color\"> keeps the colour emoji", kept.glyph === "visible" && kept.shape === "none", kept);
    await done(p, "corner icons");
  }

  // ---- a corner button that's off (Visual FX off, sound muted, nothing to
  // pause) dims its icon, label and keycap, never itself: a dimmed button let
  // the page behind show through its face. On every game page, opened with
  // Visual FX off and the sound muted: each button is at full strength and
  // what's on it at 0.72 (0.45 on a ⏸ with nothing to pause), with no bare
  // words outside its parts (they'd miss the dimming); and over a bright
  // layer laid under the row (magenta, then cyan), the face (its left
  // padding, clear of the icon) shows as much of the layer off as on: the ✨
  // and the speaker are turned on to see, and an idle ⏸ is held to the ✨'s
  // face when on, where the two take the same fill.
  {
    const bad = [], seen = { pages: 0, idlePause: 0, faces: 0 };
    const SELS = [".rm-toggle", ".mute-toggle", ".gs-pause-btn"];
    const layer = (p, colour) => p.evaluate(([c]) => {
      let l = document.getElementById("__under");
      if (!l) { l = document.createElement("div"); l.id = "__under"; l.style.cssText = "position:fixed;inset:0;z-index:99998;pointer-events:none"; document.body.appendChild(l); }
      l.style.background = c;
    }, [colour]);
    // the layer magenta, then cyan: how far each face's spot moved between
    // them (0 = solid), and a spot of bare layer beside the row (it moves)
    const through = async (p) => {
      const where = await p.evaluate((sels) => {
        const row = document.querySelector(".gs-corner").getBoundingClientRect();
        return {
          h: Math.ceil(row.bottom) + 2,
          bare: { x: Math.round(row.left) - 5, y: Math.round(row.top + row.height / 2) },
          spots: sels.map((sel) => {
            const b = document.querySelector(sel);
            if (!b) return null;
            const r = b.getBoundingClientRect(), bw = parseFloat(getComputedStyle(b).borderLeftWidth) || 0;
            return { x: Math.round(r.left + bw + 2), y: Math.round(r.top + r.height / 2) - 2 };
          }),
        };
      }, SELS);
      const shot = async (c) => { await layer(p, c); await p.waitForTimeout(60); return (await p.screenshot({ clip: { x: 0, y: 0, width: 1280, height: where.h } })).toString("base64"); };
      const a = await shot("#ff00ff"), b = await shot("#00ffff");
      return p.evaluate(async ([a, b, where]) => {
        const load = async (s) => { const i = new Image(); i.src = "data:image/png;base64," + s; await i.decode(); const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const g = c.getContext("2d"); g.drawImage(i, 0, 0); return { w: i.width, d: g.getImageData(0, 0, i.width, i.height).data }; };
        const A = await load(a), B = await load(b);
        const at = (x, y) => { const k = (y * A.w + x) * 4; return Math.max(Math.abs(A.d[k] - B.d[k]), Math.abs(A.d[k + 1] - B.d[k + 1]), Math.abs(A.d[k + 2] - B.d[k + 2])); };
        const patch = (s) => { if (!s) return null; let sum = 0, n = 0; for (let y = s.y; y < s.y + 4; y++) for (let x = s.x; x < s.x + 3; x++) { sum += at(x, y); n++; } return Math.round(sum / n); };
        return { spots: where.spots.map(patch), bare: patch(where.bare) };
      }, [a, b, where]);
    };
    for (const g of lib.gamePages()) {
      const id = g.split("/")[0];
      const p = await lib.open(ctx, base, "games/" + g, {
        settle: 400,
        before: (pg) => pg.addInitScript(([id]) => { try { localStorage.setItem("reduceMotion:" + id, "1"); localStorage.setItem("mute:" + id, "1"); } catch (e) {} }, [id]),
      });
      seen.pages++;
      const parts = await p.evaluate((sels) => sels.map((sel) => {
        const b = document.querySelector(sel);
        if (!b) return null;
        const off = b.getAttribute(sel === ".gs-pause-btn" ? "aria-disabled" : "aria-pressed") === "true";
        return {
          sel, off, row: !!b.closest(".gs-corner"), own: +getComputedStyle(b).opacity,
          kids: [...b.children].map((c) => +(+getComputedStyle(c).opacity).toFixed(2)),
          bare: [...b.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim()).map((n) => n.textContent),
          gradient: getComputedStyle(b).backgroundImage !== "none",
        };
      }), SELS);
      const [fx, mute, pause] = parts;
      const wrong = [];
      if (!fx || !fx.off || !mute || !mute.off) wrong.push("not off as seeded: " + JSON.stringify([fx && fx.off, mute && mute.off]));
      parts.forEach((b) => {
        if (!b) return;
        const want = !b.off ? 1 : b.sel === ".gs-pause-btn" ? 0.45 : 0.72;
        if (!b.row || b.own !== 1 || !b.kids.length || b.kids.some((o) => o !== want) || b.bare.length) wrong.push(b);
      });
      const off = await through(p);
      await p.evaluate(() => { document.querySelector(".rm-toggle").click(); document.querySelector(".mute-toggle").click(); });
      await p.waitForTimeout(450);
      const on = await through(p);
      const turned = await p.evaluate(() => [".rm-toggle", ".mute-toggle"].map((s) => document.querySelector(s).getAttribute("aria-pressed")));
      if (turned.join() !== "false,false") wrong.push("didn't turn on: " + turned);
      if (off.bare < 100 || on.bare < 100) wrong.push("layer not seen beside the row: " + [off.bare, on.bare]);
      if (off.spots[0] > on.spots[0] + 3) wrong.push("✨ face shows the page when off: " + off.spots[0] + " vs " + on.spots[0] + " on");
      if (off.spots[1] > on.spots[1] + 3) wrong.push("speaker face shows the page when muted: " + off.spots[1] + " vs " + on.spots[1] + " on");
      if (pause && pause.off) {
        seen.idlePause++;
        if (!pause.gradient) { seen.faces++; if (off.spots[2] > on.spots[0] + 3) wrong.push("idle ⏸ face shows the page: " + off.spots[2] + " vs ✨ " + on.spots[0] + " on"); }
      }
      if (p.errs.length) wrong.push("errors: " + p.errs.join(" | "));
      if (wrong.length) bad.push({ g, wrong });
      await p.close();
    }
    check("corner buttons: off, each dims what's on it and keeps its face, on all " + seen.pages + " game pages (" + seen.idlePause + " with an idle ⏸, " + seen.faces + " of those held to the ✨)",
      seen.pages > 40 && seen.idlePause > 15 && seen.faces > 10 && bad.length === 0, bad);
  }

  // ---- the ⏸, speaker and ✨ buttons wear the "← Games" link's face, all
  // three alike on every game page: its fill (a gradient too: the sound and
  // ✨ buttons took only the colour under one, often clear, and stood hollow
  // beside a filled link and ⏸) and its weight (the ⏸ and sound buttons
  // were always bold, the ✨ in the link's weight)
  {
    const bad = [];
    let pages = 0, gradients = 0;
    for (const g of lib.gamePages()) {
      const p = await lib.open(ctx, base, "games/" + g, { settle: 250 });
      pages++;
      const r = await p.evaluate(() => {
        const look = (e) => { const c = getComputedStyle(e); return { fill: c.backgroundColor, image: c.backgroundImage, weight: c.fontWeight }; };
        const back = document.querySelector(".nav-back-games");
        return { back: back && look(back), btns: [".gs-pause-btn", ".mute-toggle", ".rm-toggle"].map((s) => { const e = document.querySelector(s); return e ? Object.assign({ s }, look(e)) : null; }).filter(Boolean) };
      });
      if (!r.back) { bad.push({ g, wrong: "no ← Games link" }); await p.close(); continue; }
      if (r.back.image !== "none") gradients++;
      const wrong = r.btns.filter((b) => b.fill !== r.back.fill || b.image !== r.back.image || b.weight !== r.back.weight);
      if (wrong.length) bad.push({ g, back: r.back, wrong });
      await p.close();
    }
    check("corner buttons: the ⏸, speaker and ✨ take the ← Games link's fill, gradient and weight on all " + pages + " game pages (" + gradients + " with a gradient)",
      pages > 40 && gradients > 3 && bad.length === 0, bad);
  }

  // ---- hovered, the ⏸ answers as the speaker and ✨ do (a ring and a lift
  // on a flat face, a stronger lift and no ring on a 3D or glowing one; the
  // ⏸ had only a lift, in every game), and an idle ⏸ doesn't answer at all.
  // Every game page; the ⏸ is idle on most menus (Sudoku's and LogicGate's
  // are live, on flat faces), so Toy Tanks is also started to hover a live
  // one on a 3D face
  {
    const bad = [], changed = [];
    let pages = 0, live = 0, idle = 0;
    const kinds = { flat: 0, "3d": 0 };
    // (read once its fade has run out, however slow the machine; a ring that
    // isn't drawn, clear or with no style, as a game's own `button:hover
    // { outline: none }` leaves it, counts as none)
    const settled = (p, sel) => p.waitForTimeout(60).then(() => p.waitForFunction((sel) =>
      !document.querySelector(sel).getAnimations().some((a) => a instanceof CSSTransition && a.playState === "running"), sel, { timeout: 8000 })).catch(() => {});
    const rest = (p, sel) => p.evaluate((sel) => {
      const c = getComputedStyle(document.querySelector(sel));
      const ring = c.outlineStyle === "none" || /rgba\(0, 0, 0, 0\)|transparent/.test(c.outlineColor) ? "no ring" : "ring " + c.outlineColor;
      return c.filter + " | " + ring;
    }, sel);
    const hovered = async (p, sel) => {
      await p.hover(sel);
      await settled(p, sel);
      const r = await rest(p, sel);
      await p.mouse.move(640, 450);
      await settled(p, sel);
      return r;
    };
    const look = async (g, p) => {
      const fx = await hovered(p, ".rm-toggle"), mute = await hovered(p, ".mute-toggle");
      const wrong = [];
      if (mute !== fx) wrong.push("speaker " + mute + " vs ✨ " + fx);
      if (await p.$(".gs-pause-btn")) {
        const isOff = () => p.evaluate(() => document.querySelector(".gs-pause-btn").getAttribute("aria-disabled") === "true");
        const off = await isOff();
        const before = await rest(p, ".gs-pause-btn"), pause = await hovered(p, ".gs-pause-btn");
        // (a game that turned pausable meanwhile, a slow coin flip ending, isn't judged)
        if (off !== (await isOff())) changed.push(g);
        else if (off) { idle++; if (pause !== before) wrong.push("idle ⏸ answers: " + pause + " (at rest " + before + ")"); }
        else {
          live++;
          kinds[(await p.evaluate(() => document.querySelector(".rm-toggle").classList.contains("rm-3d"))) ? "3d" : "flat"]++;
          if (pause !== fx) wrong.push("⏸ " + pause + " vs ✨ " + fx);
        }
      }
      if (fx === (await rest(p, ".rm-toggle"))) wrong.push("✨ doesn't answer: " + fx);
      if (wrong.length) bad.push({ g, wrong });
    };
    for (const g of lib.gamePages()) {
      const p = await lib.open(ctx, base, "games/" + g, { settle: 250 });
      pages++;
      await look(g, p);
      await p.close();
    }
    const started = [];
    for (const [g, start] of [["toy-tanks/", async (p) => { await p.keyboard.press("Enter"); }]]) {
      const p = await lib.open(ctx, base, "games/" + g, { settle: 400 });
      const before = live;
      await start(p);
      await p.waitForFunction(() => document.querySelector(".gs-pause-btn").getAttribute("aria-disabled") === "false", null, { timeout: 40000 }).catch(() => {});
      await p.waitForTimeout(300);
      await look(g + " (playing)", p);
      started.push(g + (live > before ? " live" : " still idle"));
      await p.close();
    }
    check("corner buttons: hovered, the ⏸ answers as the speaker and ✨ do, and an idle ⏸ doesn't, on all " + pages + " game pages (" + live + " live ⏸, " + kinds.flat + " flat and " + kinds["3d"] + " 3D, " + idle + " idle)",
      pages > 40 && kinds.flat >= 1 && kinds["3d"] >= 1 && idle > 15 && bad.length === 0, { started, changed, bad });
  }

  // ---- a game's short writing is in its theme's face: the status line, the
  // buttons, the tallies, the line under the title (each of these was in a
  // plain face that the rest of the game didn't use). The first family named
  // is what's checked: web fonts aren't loaded in these tests.
  {
    const FACES = [
      ["tic-tac-toe/", "Cabin Sketch", ["#status", "#restart", ".score", ".modal p", ".nav-back-games", ".rm-toggle"]],
      ["dots-and-boxes/", "Bebas Neue", ["#status", "#restart", ".record", ".scoreboard", ".opt"]],
      ["crazy-ohio/", "Chakra Petch", ["#subtitle", ".stat .k", ".nav-back-games", ".rm-toggle"]],
      ["logicgate/", "JetBrains Mono", ["#status", ".subtitle"]],
      ["hash/", "Fredoka", [".subtitle"]],
      ["yi/", "Fredoka", [".subtitle"]],
      ["corner-pocket/", "Oswald", [".card p.sub", "kbd"]],
      ["darkroom/", "Special Elite", [".tag", ".roll h2 small"]],
    ];
    for (const [g, face, sels] of FACES) {
      const p = await lib.open(ctx, base, "games/" + g, { settle: 250 });
      const got = await p.evaluate((sels) => sels.map((sel) => { const e = document.querySelector(sel); return e ? getComputedStyle(e).fontFamily.split(",")[0].replace(/["']/g, "").trim() : sel + " missing"; }), sels);
      check(g.slice(0, -1) + ": its short writing is in " + face, got.every((f) => f === face), got);
      if (g === "tic-tac-toe/") {
        const chalk = await p.evaluate(() => ["#status", "#restart", ".score"].map((sel) => getComputedStyle(document.querySelector(sel)).filter));
        check("tic-tac-toe: the status line, the buttons and the tally wear the chalk's grain", chalk.every((f) => /chalk-ui/.test(f)), chalk);
      }
      if (g === "darkroom/") {
        const how = await p.evaluate(() => getComputedStyle(document.querySelector(".how")).fontFamily);
        check("darkroom: the how-to stays in a plain face", !/Special Elite/.test(how), how);
      }
      await done(p, g.slice(0, -1) + " faces");
    }
  }

  await ctx.close();
};
