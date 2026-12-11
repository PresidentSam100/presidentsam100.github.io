/* =====================================================================
   Shared game shell: small, dependency-free helpers that every game can
   use, so the same three problems stop being re-solved 27 times.

   Include in <head> alongside the other shared scripts:
     <script src="../motion-toggle.js"></script>
     <script src="../mute-toggle.js"></script>
     <script src="../game-shell.js"></script>

   Injects no DOM and touches no styles: it only defines window.GameShell,
   so adding the tag to a page cannot change how that page looks.

   Deliberately NOT in here: audio. Each game has its own hand-tuned sound
   design built on its own AudioContext; folding those together is a
   separate job with real regression risk. Muting is already global via
   mute-toggle.js, which is the part that actually needed sharing.

     GameShell.store.get(key, fallback)     -> string | fallback
     GameShell.store.getNum(key, fallback)  -> number (NaN-safe)
     GameShell.store.set(key, value)        -> true if it stuck
     GameShell.store.remove(key)
     GameShell.best(key, { higher })        -> { get, submit, key }
     GameShell.onAutoPause(fn)              -> fn() when the tab is hidden
     GameShell.pausable(opts)               -> pause overlay + key + ⏸ button
     GameShell.pauseButton(api)             -> just the ⏸ button, for a game
                                               with its own pause screen
     GameShell.pauseMore(api)               -> Restart and Menu for that game,
                                               laid over its pause screen
     GameShell.drawKeys(ctx, str, x, y)     -> canvas text with [KEY] drawn
                                               as keycaps
     GameShell.touchOnly()                  -> true on a touch-only device
                                               (no keys to name in a hint)
     GameShell.menuKeys(opts)               -> keys for a mode / setup screen's
                                               buttons, shown as keycaps on them
     GameShell.gridKeys(opts)               -> the arrows and Enter for a grid
                                               of tiles (a level select)
     GameShell.rowKeys(opts)                -> the arrows for setup rows whose
                                               choices have no keys of their own
     GameShell.confirm(opts, cb)            -> themed stand-ins for the
     GameShell.alert(opts, cb)                 browser's confirm / alert /
     GameShell.copyBox(opts)                   "copy this" prompt boxes
     GameShell.guardLeave(g)                -> what counts as a game in
                                               progress, so leaving asks first
     GameShell.askQuit(opts, go)            -> the same question before a
                                               game's own New game / Restart
     GameShell.anyOtherKey(e)               -> is this key one of the "any
                                               other key" that keeps playing
     GameShell.asking()                     -> is a box up (so a game's own
                                               pause screen stays out of sight)
   ===================================================================== */
(function () {
  "use strict";

  // ---- storage ---------------------------------------------------------
  // Every call is guarded: localStorage throws outright in Safari private
  // mode and when a browser blocks third-party storage, and a game that
  // dies on a high-score read is worse than one that forgets scores.
  var store = {
    get: function (key, fallback) {
      try {
        var v = localStorage.getItem(key);
        return v == null ? fallback : v;
      } catch (e) { return fallback; }
    },
    getNum: function (key, fallback) {
      var n = parseFloat(store.get(key, ""));
      return isFinite(n) ? n : (fallback === undefined ? 0 : fallback);
    },
    set: function (key, value) {
      try { localStorage.setItem(key, String(value)); return true; } catch (e) { return false; }
    },
    remove: function (key) {
      try { localStorage.removeItem(key); } catch (e) {}
    }
  };

  // ---- best score ------------------------------------------------------
  // Wraps the read/compare/write dance ~20 games each hand-roll.
  // `higher: false` for scores where lower wins (reaction time, race time).
  //
  // NOTE: keys are passed through verbatim, never namespaced, the hub's
  // "reset all high scores" button in games/index.html matches on exact key
  // names and prefixes, so silently rewriting them would break it.
  function best(key, opts) {
    var higher = !(opts && opts.higher === false);
    return {
      key: key,
      get: function () { return store.getNum(key, 0); },
      /* Stores `value` only if it beats the stored best.
         Returns true when it was a new record. */
      submit: function (value) {
        if (!isFinite(value)) return false;
        var cur = store.getNum(key, NaN);
        var isFirst = !isFinite(cur);
        if (!isFirst && !(higher ? value > cur : value < cur)) return false;
        store.set(key, value);
        return true;
      }
    };
  }

  // ---- auto-pause ------------------------------------------------------
  // Switching tabs used to leave timers and spawners running, so players
  // came back to a dead run. Games register a PAUSE-ONLY callback here:
  // never a toggle, because returning focus must not silently un-pause a
  // game the player paused on purpose.
  var pauseHandlers = [];
  var firing = false;

  function fireAutoPause() {
    // visibilitychange and blur usually both fire for one tab switch; a
    // microtask guard keeps each handler to one call per event pair.
    if (firing) return;
    firing = true;
    setTimeout(function () { firing = false; }, 0);
    for (var i = 0; i < pauseHandlers.length; i++) {
      try { pauseHandlers[i](); } catch (e) {}
    }
  }

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) fireAutoPause();
  });
  window.addEventListener("blur", fireAutoPause);

  // ---- win/loss record -------------------------------------------------
  // For head-to-head games, where "high score" is meaningless but "how do I
  // do against this opponent" isn't. Mirrors battleship's existing
  // {w,l} JSON blob, plus draws, which board games actually need.
  //
  //   var R = GameShell.record("pong_record");
  //   R.add("w");            // "w" | "l" | "d"
  //   el.textContent = R.text();
  //
  // Keys must also be listed in the hub's reset-scores block in
  // games/index.html, or "reset all high scores" silently misses them.
  function record(key) {
    function read() {
      var r = { w: 0, l: 0, d: 0 };
      try {
        var raw = JSON.parse(store.get(key, "") || "null");
        if (raw && typeof raw === "object") {
          r.w = parseInt(raw.w, 10) || 0;
          r.l = parseInt(raw.l, 10) || 0;
          r.d = parseInt(raw.d, 10) || 0;
        }
      } catch (e) {}
      return r;
    }
    return {
      key: key,
      get: read,
      add: function (outcome) {
        var r = read();
        if (outcome === "w") r.w++;
        else if (outcome === "l") r.l++;
        else if (outcome === "d") r.d++;
        else return r;
        store.set(key, JSON.stringify(r));
        return r;
      },
      /* For games that already keep their own {w,l,d} in memory (tic-tac-toe
         has had the counters and the UI all along: they just never survived
         a reload). Persist whatever the game is already tracking. */
      set: function (r) {
        if (!r) return;
        store.set(key, JSON.stringify({ w: r.w | 0, l: r.l | 0, d: r.d | 0 }));
      },
      reset: function () { store.remove(key); return { w: 0, l: 0, d: 0 }; },
      /* "2 W · 1 L · 3 D": draws omitted when there are none. */
      text: function () {
        var r = read();
        var s = r.w + " W · " + r.l + " L";
        if (r.d) s += " · " + r.d + " D";
        return s;
      }
    };
  }

  // ---- pause -----------------------------------------------------------
  // Opt-in helper so a game gets pause without hand-rolling the overlay, the
  // keybinding and the auto-pause hook. Only games that CALL this get any
  // DOM: the module itself still injects nothing on load.
  //
  //   var P = GameShell.pausable({
  //     canPause: function () { return state === "play"; },
  //     onChange: function (paused) { ... },   // optional
  //     keys: ["p"],                           // optional; default shown
  //     button: false,                         // optional: the game shows its own
  //                                            //   pause control, so no ⏸ button
  //     restart: function () { ... },          // optional: this game again, from the start
  //     menu: function () { ... },             // optional: back to the game's own menu
  //     auto: false,                           // optional: a hidden tab doesn't pause
  //                                            //   (a game with no clock to stop; or a
  //                                            //   function, asked each time)
  //     hold: true                             // optional: the game gets no keys while
  //   });                                      //   the card is up (for a game that
  //                                            //   never looks at isPaused() itself)
  //   ...inside the loop:  if (!P.isPaused()) { update(dt); }
  //
  // restart and menu put Restart and Menu on the card under Resume, so a
  // paused player can start the same game over or go back and pick another
  // mode; R and Backspace press them while the card is up, in every game (none
  // pauses on a key typed mid-word any more: a game with no letter to spare
  // pauses by the ⏸ button). Resume wears the pause key, or Enter.
  // Each is a function,
  // or { go, label, title, text, ok, ask, when } (text may be a function, read
  // as the box opens; when() false leaves the button off the card this time,
  // for a game where only some modes have a menu). It asks first ("Start over?" /
  // "Quit this game?", built like askQuit's box) while guardLeave says a game
  // is in progress; `ask: true` always asks (a game that saves itself never
  // asks to leave, but starting over still throws the work away) and a
  // function decides for itself. On yes the game is un-paused, then go() runs.
  //
  // P is the pause key and Esc is not: Esc is the way out to the games page
  // (motion-toggle.js), which mid-game asks "Leave this game?" first with the
  // game paused under the box, in every game. A game with no letter to spare
  // (the typing games, Fish-a-Fish) passes a symbol instead, keys: ["\\"] (the
  // key beside the [ and ] of sound and Visual FX), which works from its
  // answer box (data-game-input) as those two do; or keys: [] to pause by the
  // ⏸ button alone. Without a letter key its card holds the focus on Resume,
  // so Enter resumes too.
  //
  // It also adds a ⏸ button to the top-right row (see pauseButton below), so
  // a player can see that the game pauses and how.
  //
  // The card takes on the game's look by borrowing its "← Games" link's
  // colours, font, border and shadow, like the Visual FX and sound buttons do.
  // A game can restyle it further in its own CSS (.gs-pause, .gs-pause-card,
  // its h2 / p / button): the defaults are written with :where() so they have
  // no specificity and any plain selector in the game's stylesheet wins.
  var PAUSE_CSS =
    ":where(.gs-pause){position:fixed;inset:0;z-index:9998;display:flex;align-items:center;justify-content:center;" +
    "background:rgba(6,8,12,0.62);font-family:var(--gs-font,system-ui,-apple-system,'Segoe UI',sans-serif)}" +
    ".gs-pause[hidden]{display:none!important}" +
    // while a box asks something ("Leave this game?", "Start over?") it is the
    // only card up: a pause card under it, still paused, waits out of sight
    "html.gs-asking .gs-pause:not(.gs-dialog),html.gs-asking .gs-pause-more{visibility:hidden}" +
    ":where(.gs-pause-card){background:var(--gs-bg,rgba(22,25,33,0.97));color:var(--gs-fg,#eef0f4);" +
    "border:var(--gs-border,1px solid rgba(255,255,255,0.16));border-radius:var(--gs-radius,14px);box-shadow:var(--gs-shadow,none);" +
    "padding:1.3rem 1.6rem;text-align:center;max-width:min(90vw,330px);" +
    // (a see-through back-link colour would let the game's text show through)
    "-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}" +
    ":where(.gs-pause-card h2){margin:0 0 .2rem;font-size:1.5rem;font-weight:800}" +
    ":where(.gs-pause-card p){margin:0 0 .9rem;font-size:.85rem;opacity:.75}" +
    // (the padding leans by --gs-cap, so the letters sit in the middle: motion-toggle.js)
    ":where(.gs-pause-card button){cursor:pointer;min-height:44px;border-radius:var(--gs-btn-radius,9px);" +
    "padding:max(0rem,calc(.6rem + var(--gs-cap,0) * 1em)) 1.4rem max(0rem,calc(.6rem - var(--gs-cap,0) * 1em));" +
    "border:var(--gs-border,1px solid rgba(255,255,255,0.22));background:var(--gs-btn-bg,rgba(255,255,255,0.09));color:inherit;" +
    "box-shadow:var(--gs-shadow,none);font-family:inherit;font-size:1rem;font-weight:700;line-height:1;-webkit-tap-highlight-color:transparent}" +
    ":where(.gs-pause-card button:hover){filter:brightness(1.1)}" +
    // a pause card's button and its keycap each in the middle of the button,
    // top to bottom: laid side by side, not on one line of text, where the
    // keycap (taller than the words) set the line and pushed the words up
    ":where(.gs-pause:not(.gs-dialog) .gs-pause-card button,.gs-pause-more button){display:inline-flex;align-items:center;justify-content:center;gap:.35em}" +
    // Restart and Menu, stacked under Resume and quieter than it; the three
    // share the width of the widest, whatever the game's lettering
    ":where(.gs-pause-btns){display:inline-flex;flex-direction:column;align-items:stretch;gap:.5rem;max-width:100%}" +
    ":where(.gs-pause-card .gs-pause-alt){background:transparent;box-shadow:none}" +
    // the same two as a row laid over a game that draws its own pause screen (pauseMore)
    ":where(.gs-pause-more){position:fixed;z-index:9998;display:flex;flex-wrap:wrap;gap:.5rem;justify-content:center;width:max-content;" +
    "transform:translateX(-50%);font-family:var(--gs-font,system-ui,-apple-system,'Segoe UI',sans-serif)}" +
    ".gs-pause-more[hidden]{display:none!important}" +
    ":where(.gs-pause-more button){cursor:pointer;min-height:40px;border-radius:var(--gs-btn-radius,9px);" +
    "padding:max(0rem,calc(.5rem + var(--gs-cap,0) * 1em)) .9rem max(0rem,calc(.5rem - var(--gs-cap,0) * 1em));" +
    "border:var(--gs-border,1px solid rgba(255,255,255,0.22));background:var(--gs-btn-bg,rgba(22,25,33,0.94));color:var(--gs-fg,#eef0f4);" +
    "box-shadow:var(--gs-shadow,none);font-family:inherit;font-size:.95rem;font-weight:700;line-height:1;white-space:nowrap;-webkit-tap-highlight-color:transparent}" +
    ":where(.gs-pause-more button:hover){filter:brightness(1.1)}" +
    ".gs-pause-btn{transition:filter .15s ease,opacity .15s ease,outline-color .15s ease;outline:2px solid transparent;outline-offset:2px}" +
    // (hover and press as the sound and ✨ buttons do: a ring and a lift on a
    // flat face, a stronger lift and no ring on a 3D or glowing one, rm-3d;
    // nothing while there's nothing to pause)
    ".gs-pause-btn[aria-disabled=false]:hover{filter:brightness(1.14);outline-color:currentColor}" +
    ".gs-pause-btn.rm-3d[aria-disabled=false]:hover{outline-color:transparent;filter:brightness(1.12) saturate(1.25)}" +
    ".gs-pause-btn[aria-disabled=false]:active{filter:brightness(.92)}" +
    ".gs-pause-btn:focus-visible{outline-color:currentColor;outline-offset:3px}" +
    // the themed dialogs (GameShell.confirm / alert / copyBox) reuse the card
    ":where(.gs-dialog-card){max-width:min(92vw,380px)}" +
    // a copy box is as wide as it may be, so the text in it wraps less
    ":where(.gs-dialog-copy){box-sizing:border-box;width:min(92vw,380px)}" +
    ":where(.gs-dialog-card p){font-size:.95rem;opacity:.85;white-space:pre-line}" +
    ":where(.gs-dialog-row){display:flex;flex-wrap:wrap;gap:.6rem;justify-content:center}" +
    ":where(.gs-dialog-card .gs-dialog-alt){background:transparent;box-shadow:none}" +
    // "any other key", in words under the button's name where a keycap would be
    ":where(.gs-dialog-card .gs-anykey){display:block;margin-top:.3rem;font-size:max(.7rem,11px);font-weight:600;letter-spacing:.02em;opacity:.75}" +
    ":where(.gs-dialog-card textarea){display:block;box-sizing:border-box;width:100%;margin:0 0 .9rem;padding:.55rem .65rem;" +
    "resize:none;font-family:inherit;font-size:.9rem;line-height:1.35;text-align:left;color:inherit;background:rgba(0,0,0,0.22);" +
    "border:var(--gs-border,1px solid rgba(255,255,255,0.22));border-radius:8px;white-space:pre-wrap}";
  function injectPauseCss() {
    if (document.getElementById("gs-pause-style")) return;
    var st = document.createElement("style");
    st.id = "gs-pause-style";
    st.textContent = PAUSE_CSS;
    (document.head || document.documentElement).appendChild(st);
  }

  // The game's "← Games" link, as a set of styles to borrow (null if it has
  // none, or its background is clear: then the neutral look stays). A link
  // painted with only a gradient (Salvo's steel, Slither's bronze, 24's
  // phone shell) lends the gradient.
  function backLinkLook() {
    var back = document.querySelector(".nav-back-games");
    if (!back) return null;
    var cs = getComputedStyle(back);
    var bg = cs.backgroundColor, m = /rgba?\(([^)]+)\)/.exec(bg);
    var alpha = m ? (m[1].split(",")[3] === undefined ? 1 : parseFloat(m[1].split(",")[3])) : 1;
    if (!bg || bg === "transparent" || alpha < 0.5) {
      if (/gradient\(/.test(cs.backgroundImage || "")) bg = cs.backgroundImage;
      else return null;
    }
    return {
      bg: bg,
      fg: cs.color,
      font: cs.fontFamily,
      weight: cs.fontWeight,
      border: cs.borderTopWidth + " " + cs.borderTopStyle + " " + cs.borderTopColor,
      radius: parseFloat(cs.borderTopLeftRadius) || 0,
      shadow: cs.boxShadow && cs.boxShadow !== "none" ? cs.boxShadow : ""
    };
  }

  // Give a card overlay (pause card, dialog) the back link's look
  function applyLook(el) {
    var look = backLinkLook();
    if (!look) return;
    el.style.setProperty("--gs-bg", look.bg);
    el.style.setProperty("--gs-fg", look.fg);
    el.style.setProperty("--gs-font", look.font);
    el.style.setProperty("--gs-border", look.border);
    el.style.setProperty("--gs-radius", Math.min(Math.max(look.radius, 10), 22) + "px");
    el.style.setProperty("--gs-btn-radius", Math.min(Math.max(look.radius, 8), 999) + "px");
    el.style.setProperty("--gs-btn-bg", look.bg);
    if (look.shadow) el.style.setProperty("--gs-shadow", look.shadow);
  }

  // "Esc", "P", "P / Esc": the keys as a player would read them
  function keyLabel(keys) {
    var out = [];
    for (var i = 0; i < keys.length; i++) {
      var k = String(keys[i]);
      k = k === "Escape" ? "Esc" : k.length === 1 ? k.toUpperCase() : k;
      if (out.indexOf(k) === -1) out.push(k);
    }
    return out.join(" / ");
  }
  // the same keys as keycaps (<kbd class="gs-kbd">, styled by motion-toggle.js)
  function keyCaps(keys) {
    return keyLabel(keys).split(" / ").map(function (k) { return '<kbd class="gs-kbd">' + k + "</kbd>"; }).join("/");
  }

  function pausable(opts) {
    opts = opts || {};
    var canPause = opts.canPause || function () { return true; };
    var onChange = opts.onChange || function () {};
    var keys = opts.keys || ["p"];
    var title = opts.title || "Paused";
    var paused = false;
    var el = null;
    var corner = null;
    // (a letter or a digit among the keys: or the letters are the game's own)
    var lettered = keys.some(function (k) { return /^[a-z0-9]$/i.test(String(k)); });

    // the card's other buttons, Restart and Menu, for a game that passes them
    // (no letter to pause with: the letters are the game's own, so an R or a
    // Backspace typed at the card always asks first, and the next key keeps the game)
    var acts = pauseActs(opts, function () { setPaused(false); }, false, !lettered);

    function build() {
      if (el) return el;
      injectPauseCss();
      el = document.createElement("div");
      el.className = "gs-pause";
      el.hidden = true;
      el.setAttribute("role", "dialog");
      el.setAttribute("aria-label", title);
      // (each button wears its key: Resume the pause key, or Enter, which
      // presses it where there's none, Resume holding the focus)
      var html = '<button type="button">▶ Resume <span class="gs-keys">' + keyCaps(keys.length ? keys : ["Enter"]) + "</span></button>" + acts.map(actHtml).join("");
      el.innerHTML =
        '<div class="gs-pause-card"><h2>' + title + "</h2>" +
        "<p>tap resume or press " + keyCaps(keys.length ? keys : ["Enter"]) + " to continue</p>" +
        (acts.length ? '<div class="gs-pause-btns">' + html + "</div>" : html) + "</div>";
      el.querySelector("button").addEventListener("click", function () { setPaused(false); });
      Array.prototype.forEach.call(el.querySelectorAll(".gs-pause-alt"), function (b, i) {
        b.addEventListener("click", function () { acts[i].run(); });
      });
      applyLook(el);
      document.body.appendChild(el);
      return el;
    }

    function setPaused(v) {
      v = !!v;
      if (v === paused) return;
      if (v && !canPause()) return;      // nothing to pause (menu, game over)
      paused = v;
      build();
      // (a button the game has no use for just now stays off the card)
      if (paused) Array.prototype.forEach.call(el.querySelectorAll(".gs-pause-alt"), function (b, i) { b.hidden = !acts[i].on(); });
      el.hidden = !paused;
      // (no letter to pause with: Resume holds the focus, so Enter or Space
      // resumes; and the card lets it go as it shuts, or the next Enter would
      // press its hidden button and not the game's)
      if (paused && !lettered) try { el.querySelector("button").focus({ preventScroll: true }); } catch (e) {}
      if (!paused && el.contains(document.activeElement)) try { document.activeElement.blur(); } catch (e) {}
      if (corner) corner.render();
      try { onChange(paused); } catch (e) {}
    }

    if (document.body) build();
    else document.addEventListener("DOMContentLoaded", build);

    // By default a game this pauses is "in progress" whenever it's paused or
    // could pause, so leaving then asks first; a game whose run is saved, or
    // that has nothing to lose yet, says otherwise with guardLeave()
    if (!leaveGuard || leaveGuard.auto) leaveGuard = {
      auto: true,
      active: function () { return paused || canPause(); },
      isPaused: function () { return paused; },
      pause: function () { setPaused(true); },
      resume: function () { setPaused(false); }
    };

    // `button: false` for a game that already shows its own pause control
    if (opts.button !== false) corner = pauseButton({
      keys: keys,
      canPause: canPause,
      isPaused: function () { return paused; },
      toggle: function () { setPaused(!paused); }
    });

    document.addEventListener("keydown", function (e) {
      if (!e.key) return;                // autofill sends keydowns with no key
      // (Ctrl+P is Print, not pause; but AltGr, which is Ctrl+Alt, is how some
      // layouts type a \, as the brackets: mute-toggle.js)
      var sym = /^[^a-z0-9]$/i.test(e.key);
      if (e.metaKey || ((e.ctrlKey || e.altKey) && !(sym && e.ctrlKey && e.altKey))) return;
      var hit = false;
      for (var i = 0; i < keys.length; i++) {
        if (e.key === keys[i] || e.key.toLowerCase() === String(keys[i]).toLowerCase()) { hit = true; break; }
      }
      if (!hit || e.repeat) return;
      // Don't swallow a printable key the player is typing into a field, but
      // Escape is never text, and in metazac/ztype the input IS the game
      // surface, so a blanket "ignore while focused in an input" would make
      // pause unreachable exactly where it's needed most. A symbol key works
      // in a typing game's own answer box (data-game-input), as [ and ] do.
      if (e.key.length === 1) {
        var t = e.target;
        if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable) && !(sym && t.hasAttribute("data-game-input"))) return;
      }
      // Claim the key only when it pauses or resumes something: on a menu or
      // end screen, P (and Ctrl+P, Print) and Esc keep their usual behaviour
      if (!paused && !canPause()) return;
      e.preventDefault();
      setPaused(!paused);
    });

    actKeys(acts, function () { return paused; });

    // hold: a board game given the card for its Restart and Menu has no pause
    // of its own to check, so its keys are kept from it here while the card is
    // up. What the page itself answers still passes: this pause key, Esc and
    // Home (the way out), M V [ ] (sound, Visual FX), Tab and the F keys. And
    // Enter or Space mustn't press a button of the game's that has the focus
    // under the card.
    if (opts.hold) window.addEventListener("keydown", function (e) {
      if (!paused || openDialog || !e.key || e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^(Escape|Home|Tab|F\d+|[mMvV\[\]])$/.test(e.key)) return;
      for (var i = 0; i < keys.length; i++) if (e.key.toLowerCase() === String(keys[i]).toLowerCase()) return;
      if ((e.key === "Enter" || e.key === " ") && !(el && el.contains(document.activeElement))) e.preventDefault();
      e.stopImmediatePropagation();
    }, true);

    // Backgrounding the tab pauses; regaining focus never un-pauses. (auto:
    // false for a game with no clock: coming back to a card there is only in the way.)
    if (opts.auto !== false) onAutoPause(function () { if (typeof opts.auto !== "function" || opts.auto()) setPaused(true); });

    return {
      isPaused: function () { return paused; },
      pause: function () { setPaused(true); },
      resume: function () { setPaused(false); },
      toggle: function () { setPaused(!paused); }
    };
  }

  // Restart and Menu, for pausable's card and pauseMore's row. o is what the
  // game passed for each (see pausable); unpause() runs first on a yes: go()
  // lands on a fresh game or a menu, which mustn't open paused, and the game
  // leaves its pause the way it always does.
  function pauseActs(opts, unpause, noLetter, askAlways) {
    var acts = [];
    function action(o, d) {
      if (!o) return;
      if (typeof o === "function") o = { go: o };
      function go() { unpause(); o.go(); }
      d.label = o.label || d.label;
      d.on = function () { return !o.when || !!o.when(); };
      d.run = function () {
        var ask = askAlways || o.ask === true || (typeof o.ask === "function" ? !!o.ask() : o.ask !== false && leaveActive());
        if (!ask) { go(); return; }
        var g = leaveGuard, text = (typeof o.text === "function" ? o.text() : o.text) || (g && (typeof g.text === "function" ? g.text() : g.text));
        // (as askQuit's box: only Enter goes. Any other key keeps the game, still paused)
        confirmBox({ title: o.title || d.title, text: text || "The game in progress will be lost.", ok: o.ok || d.ok, cancel: "Keep playing", safe: true, anyKey: true },
          function (yes) { if (yes) go(); });
      };
      acts.push(d);
    }
    action(opts.restart, { name: "restart", label: "↻ Restart", cap: noLetter ? "" : "R", title: "Start over?", ok: "Start over",
      hit: function (e) { return !noLetter && (e.key === "r" || e.key === "R"); } });
    action(opts.menu, { name: "menu", label: "☰ Menu", cap: "⌫", capTitle: "Backspace", title: "Quit this game?", ok: "Quit",
      hit: function (e) { return e.key === "Backspace"; } });
    return acts;
  }
  function actHtml(a) {
    return '<button type="button" class="gs-pause-alt" data-gs-act="' + a.name + '">' + escHtml(a.label) + (!a.cap ? ""
      : ' <span class="gs-keys"><kbd class="gs-kbd"' + (a.capTitle ? ' title="' + a.capTitle + '"' : "") + ">" + a.cap + "</kbd></span>") + "</button>";
  }
  // R and Backspace press Restart and Menu while the game is paused (up()).
  // Heard on the way down, before the game's own keys: Backspace is many
  // games' way back to their menu already, and mustn't act twice. Not under a
  // dialog (it takes every key itself), and not with Ctrl: Ctrl+R reloads.
  function actKeys(acts, up) {
    if (acts.length) window.addEventListener("keydown", function (e) {
      if (!up() || openDialog || !e.key || e.ctrlKey || e.metaKey || e.altKey) return;
      for (var i = 0; i < acts.length; i++) {
        if (!acts[i].hit(e) || !acts[i].on()) continue;
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!e.repeat) acts[i].run();
        return;
      }
    }, true);
  }

  // For a game that draws its own pause screen (and so has no card): Restart
  // and Menu as a row of two buttons laid over the game while it is paused,
  // under its own "Paused" and "P to resume", with the same keys (R,
  // Backspace) and the same questions as the card's.
  //
  //   GameShell.pauseMore({ isPaused, resume, restart, menu, anchor: canvas, at: 0.62 });
  //
  // The row is centred on `anchor` (the page if left out), its top `at` of
  // the way down it. restart and menu are as pausable's.
  function pauseMore(api) {
    var acts = pauseActs(api, function () { try { api.resume(); } catch (e) {} });
    if (!acts.length) return;
    var row = null, shown = false;
    function up() { try { return !!api.isPaused(); } catch (e) { return false; } }
    function place() {
      var a = api.anchor, r = a && a.getBoundingClientRect ? a.getBoundingClientRect() : { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
      row.style.left = Math.round(r.left + r.width / 2) + "px";
      row.style.top = Math.round(r.top + r.height * (api.at || 0.62)) + "px";
      row.style.maxWidth = Math.max(160, Math.round(r.width - 16)) + "px";
    }
    function render() {
      var on = up();
      if (on === shown) return;
      shown = on;
      if (on) {
        Array.prototype.forEach.call(row.querySelectorAll(".gs-pause-alt"), function (b, i) { b.hidden = !acts[i].on(); });
        place();
      }
      row.hidden = !on;
    }
    function build() {
      if (row) return;
      injectPauseCss();
      row = document.createElement("div");
      row.className = "gs-pause-more";
      row.hidden = true;
      row.setAttribute("role", "group");
      row.setAttribute("aria-label", "Paused");
      row.innerHTML = acts.map(actHtml).join("");
      Array.prototype.forEach.call(row.querySelectorAll(".gs-pause-alt"), function (b, i) {
        // (a click never takes the focus from the game, nor reaches its own tap handlers)
        var stop = function (e) { e.stopPropagation(); };
        b.addEventListener("mousedown", function (e) { e.preventDefault(); e.stopPropagation(); });
        b.addEventListener("pointerdown", stop);
        b.addEventListener("touchstart", stop, { passive: true });
        b.addEventListener("touchend", stop);
        b.addEventListener("click", function (e) { e.stopPropagation(); acts[i].run(); });
      });
      applyLook(row);
      document.body.appendChild(row);
      window.addEventListener("resize", function () { if (shown) place(); });
      setInterval(render, 100);
      render();
    }
    actKeys(acts, up);
    if (document.body) build();
    else document.addEventListener("DOMContentLoaded", build);
  }

  // The ⏸ button in the top-right row (motion-toggle.js lays the row out),
  // just left of the sound button. It keeps the width of "Resume", its longer
  // label, so pausing doesn't make it jump. Every
  // game that can pause shows one, so it's plain which games pause and with
  // which key; it's dimmed (with a tooltip) while there's nothing to pause.
  // pausable() adds it; a game with its own pause screen calls this directly:
  //
  //   GameShell.pauseButton({ toggle, isPaused, canPause, keys: ["p"] });
  //
  // offTitle replaces the dimmed button's "Pausing works during a game"
  // tooltip, for a game that shows the button but never pauses (keys: [],
  // canPause always false), so players see why:
  //
  //   GameShell.pauseButton({ keys: [], canPause: () => false, offTitle: "…" });
  //
  // It can also be a function, read each time the button updates, for a game
  // where only some modes never pause (24: Classic and Hard have no clock).
  // Returning "" keeps the usual tooltip.
  //
  // A click never takes focus (so the game's Space / Enter / typing keeps
  // going where it was) and never reaches the game's own tap handlers.
  function pauseButton(api) {
    var keys = api.keys || ["p"];
    var label = keyLabel(keys), caps = keys.length ? " " + keyCaps(keys) : "", shown = "";
    var keyNote = label ? " (" + label + ")" : "";
    var isPaused = api.isPaused || function () { return false; };
    var canPause = api.canPause || function () { return true; };
    var corner = window.GSCorner || null;
    var btn = null;

    // below ~1200px the full label would crowd the top of many games, so it's
    // just the icon there (the tooltip and aria-label still name the key)
    function narrow() { return window.innerWidth < 1200; }
    function render() {
      if (!btn) return;
      var p = isPaused(), ok = p || canPause();
      var words = narrow() ? ["⏸", "▶"] : ["⏸ Pause", "▶ Resume"];
      var html = corner ? corner.swap(words[p ? 1 : 0], words[p ? 0 : 1]) : words[p ? 1 : 0];
      if (!narrow()) html += caps;
      if (html !== shown) { btn.innerHTML = html; shown = html; }
      btn.setAttribute("aria-disabled", ok ? "false" : "true");
      var off = !ok && (typeof api.offTitle === "function" ? api.offTitle() : api.offTitle);
      btn.setAttribute("aria-label", off ? off : (p ? "Resume" : "Pause") + keyNote);
      btn.title = ok ? (p ? "Resume" : "Pause") + (label ? " (" + label + ")" : "") : off || "Pausing works during a game" + keyNote;
      // with nothing to pause it's dimmed by the row's styles (from
      // aria-disabled: the face stays solid); alone in the corner, the whole
      // button dims
      if (!corner) btn.style.opacity = ok ? "1" : "0.45";
      btn.style.cursor = ok ? "pointer" : "default";
    }
    function build() {
      if (btn) return;
      injectPauseCss();
      btn = document.createElement("button");
      btn.className = "gs-pause-btn";
      btn.type = "button";
      btn.style.cssText = "font-weight:700;border-radius:8px;padding:0 11px;";
      // (without the row: alone in the corner)
      if (!corner) btn.style.cssText += "position:fixed;top:12px;right:12px;z-index:99999;font-size:13px;line-height:1;white-space:nowrap;padding:8px 11px;";
      var back = document.querySelector(".nav-back-games");
      if (back) {
        // like the sound and ✨ buttons: take the back link's look, its
        // gradient and weight too
        var cs = getComputedStyle(back);
        btn.style.color = cs.color;
        btn.style.background = cs.backgroundColor;
        if (cs.backgroundImage && cs.backgroundImage !== "none") btn.style.backgroundImage = cs.backgroundImage;
        btn.style.border = cs.borderTopWidth + " " + cs.borderTopStyle + " " + cs.borderTopColor;
        btn.style.borderRadius = cs.borderTopLeftRadius;
        btn.style.fontFamily = cs.fontFamily;
        btn.style.fontWeight = cs.fontWeight;
        if (cs.boxShadow && cs.boxShadow !== "none") { btn.style.boxShadow = cs.boxShadow; btn.classList.add("rm-3d"); }
      } else {
        btn.style.color = "#fff";
        btn.style.background = "rgba(18,20,28,0.55)";
        btn.style.border = "1px solid rgba(255,255,255,0.22)";
      }
      var stop = function (e) { e.stopPropagation(); };
      btn.addEventListener("mousedown", function (e) { e.preventDefault(); e.stopPropagation(); });
      btn.addEventListener("pointerdown", stop);
      btn.addEventListener("touchstart", stop, { passive: true });
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        if (isPaused() || canPause()) api.toggle();
        render();
      });
      (corner ? corner.row() : document.body).appendChild(btn);
      render();
      window.addEventListener("resize", render);
      setInterval(render, 250);
    }

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", build);
    else build();

    return { render: render };
  }

  // ---- touch-only devices ---------------------------------------------
  // True where there's no hover, so no keyboard to speak of: the same test
  // as the CSS that hides .gs-keys and shows .gs-touch (motion-toggle.js).
  // Read live, as a tablet can gain or lose its keyboard.
  var noHover = null;
  function touchOnly() {
    try {
      if (!noHover) noHover = window.matchMedia("(hover: none)");
      return noHover.matches;
    } catch (e) { return false; }
  }

  // ---- menu keys --------------------------------------------------------
  // Keyboard shortcuts for a game's mode / setup screen, so each game doesn't
  // hand-roll them: every option button gets a key, wears it as a keycap (as
  // Science Fair's menu does), and the key presses the button with a real
  // click(). So whatever the button does (remember the pick, ask before
  // throwing a game away, start), the key does too.
  //
  //   GameShell.menuKeys({
  //     active: function () { return state === "menu"; },    // the screen is up
  //     groups: [
  //       "#pick-mode button",                                // 1 2 3 ..., in order
  //       { sel: "#pick-size button", keys: ["3", "5", "7"] } // or keys of its own
  //     ],
  //     start: "#play",    // Enter presses it (unless a button has the focus)
  //     space: true,       // ...and so does Space, in a game with no other job
  //                        //   for it: the keycap then reads "Space or Enter"
  //     root: "#menu"      // optional: where a script (re)builds the buttons,
  //   });                  //   so new ones get their keycaps as they appear
  //
  // Digits run on across the groups that leave `keys` out (1 2, then 3 4 5),
  // hidden options counted too, so a row that comes and goes never renumbers
  // the others. A group can also say:
  //   into: "b"         the child of each button that wears the keycap (for a
  //                     button laid out in rows, where it would land oddly),
  //                     or a function (button) -> the element that wears it
  //   hidden: true      its buttons work while out of sight (a closed menu)
  //   ask: { title, ok }  ask first (askQuit) when a game is in progress, for
  //                     a button that throws it away without asking
  //   caps: false       no keycaps (the game shows the keys its own way)
  //   pick: true        for a row where every button starts the game: the key
  //                     picks its button without pressing it, and Enter presses
  //                     the picked one. So a number alone never starts a game,
  //                     and the modes can be gone through first. The picked
  //                     button is ringed (data-gs-pick) and wears Enter in
  //                     place of its own key; a click or a tap still starts at
  //                     once. (Not with `start`: Enter is the picked button's.
  //                     With `space: true` Space presses the picked one too.)
  //   first: fn         with pick: () -> the button picked to begin with, or
  //                     its place in the row (the mode last played); else the
  //                     row's first
  // A hidden or disabled button's key does nothing. Keys are left alone in
  // text fields, with Ctrl / Alt / Cmd, on repeats, and while a dialog is up.
  // The keycap is drawn from a data-gs-key attribute (motion-toggle.js), so a
  // button's text stays what the game wrote, and it hides on touch screens.
  function menuKeys(opts) {
    opts = opts || {};
    var active = opts.active || function () { return true; };
    var groups = (opts.groups || []).map(function (g) { return typeof g === "string" ? { sel: g } : g; });
    // what the start button (or a `pick` row's picked one) wears: Enter, and
    // Space with it where the game lets Space start too
    var GO = opts.space ? "Space or Enter" : "Enter";

    // every option in the page now, with its key: [{ btn, key, g }]
    function options() {
      var out = [], n = 0;
      groups.forEach(function (g) {
        var list = document.querySelectorAll(g.sel);
        for (var i = 0; i < list.length; i++) {
          var key = g.keys ? g.keys[i] : (++n < 10 ? String(n) : n === 10 ? "0" : null);
          if (key != null) out.push({ btn: list[i], key: String(key).toLowerCase(), g: g });
        }
      });
      return out;
    }
    function cap(el, label) {
      if (el && el.getAttribute("data-gs-key") !== label) el.setAttribute("data-gs-key", label);
    }
    // what a key with a long name wears (keys are matched in lower case)
    var CAPS = { " ": "Space", backspace: "⌫", escape: "Esc", enter: "Enter", arrowleft: "←", arrowright: "→", arrowup: "↑", arrowdown: "↓", f1: "F1", f2: "F2" };
    // a `pick` row's picked button: the one a key or a click last chose, else
    // the game's `first`, else the row's first
    function pickedOf(g) {
      var list = document.querySelectorAll(g.sel), at = g.at;
      if (at == null && g.first) {
        try { at = g.first(); } catch (e) {}
        if (at && at.nodeType) at = Array.prototype.indexOf.call(list, at);
      }
      return list[at > 0 && at < list.length ? at : 0] || null;
    }
    function picked() {
      for (var i = 0; i < groups.length; i++) if (groups[i].pick) return pickedOf(groups[i]);
      return null;
    }
    function decorate() {
      var on = groups.map(function (g) { return g.pick ? pickedOf(g) : null; });
      options().forEach(function (o) {
        var label = CAPS[o.key] || (o.key.length === 1 ? o.key.toUpperCase() : o.key);
        var host = typeof o.g.into === "function" ? o.g.into(o.btn) : o.g.into && o.btn.querySelector(o.g.into);
        var mine = o.g.pick && on[groups.indexOf(o.g)] === o.btn;
        if (o.g.caps !== false) cap(host || o.btn, mine ? GO : label);
        if (o.g.pick && o.btn.hasAttribute("data-gs-pick") !== mine) {
          if (mine) o.btn.setAttribute("data-gs-pick", ""); else o.btn.removeAttribute("data-gs-pick");
        }
        if (mine) label += opts.space ? " Space Enter" : " Enter";
        if (o.btn.getAttribute("aria-keyshortcuts") !== label) o.btn.setAttribute("aria-keyshortcuts", label);
      });
      var s = opts.start && document.querySelector(opts.start);
      // (a Play button that already shows its key keeps its own keycap)
      if (s && !s.querySelector("kbd")) cap((opts.startInto && s.querySelector(opts.startInto)) || s, GO);
    }
    function usable(b) {
      return !!b && !b.disabled && b.getAttribute("aria-disabled") !== "true" && b.getClientRects().length > 0;
    }
    function typing(t) {
      var tag = t && t.tagName;
      return tag === "TEXTAREA" || tag === "SELECT" || !!(t && t.isContentEditable) ||
        (tag === "INPUT" && !/^(checkbox|radio|button|submit|reset|range|color|file|image)$/i.test(t.type));
    }

    document.addEventListener("keydown", function (e) {
      if (!e.key || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
      if (typing(e.target) || document.querySelector(".gs-dialog")) return;
      var on = false;
      try { on = !!active(); } catch (err) {}
      if (!on) { forget(); return; }
      if (e.key === "Enter" || (opts.space && e.key === " ")) {
        // Enter (or Space) on a focused button, link or field is that control's own
        var t = e.target;
        if (t && t.closest && t.closest("button, a, summary, input, select")) return;
        var s = opts.start ? document.querySelector(opts.start) : picked();
        if (usable(s)) { e.preventDefault(); s.click(); }
        return;
      }
      var pad = /^Numpad(\d)$/.exec(e.code || "");
      var key = pad ? pad[1] : e.key.toLowerCase();
      var list = options(), hit = null;
      for (var i = 0; i < list.length && !hit; i++) {
        if (list[i].key === key && (list[i].g.hidden || usable(list[i].btn))) hit = list[i];
      }
      if (!hit) return;
      e.preventDefault();
      if (hit.g.pick) { pickAt(hit.g, hit.btn); decorate(); }
      else if (hit.g.ask && leaveActive()) askQuit(hit.g.ask, function () { hit.btn.click(); });
      else hit.btn.click();
    });
    // a `pick` row remembers the button a key or a click last chose (by its
    // place in the row, as a script may rebuild the buttons). A game with a
    // `first` knows better what was played last, however it was started: its
    // row forgets the key's pick once a button is pressed or the menu is gone.
    function pickAt(g, btn) { g.at = Array.prototype.indexOf.call(document.querySelectorAll(g.sel), btn); }
    function forget() {
      var had = false;
      groups.forEach(function (g) { if (g.pick && g.first && g.at != null) { g.at = null; had = true; } });
      if (had) decorate();
    }
    if (groups.some(function (g) { return g.pick; })) document.addEventListener("click", function (e) {
      groups.forEach(function (g) {
        var b = g.pick && e.target && e.target.closest && e.target.closest(g.sel);
        if (!b) return;
        if (g.first) g.at = null; else pickAt(g, b);
        later();
      });
    }, true);

    // keycaps: now, once the page is in, and whenever the buttons are rebuilt
    var queued = false;
    function later() {
      if (queued) return;
      queued = true;
      setTimeout(function () { queued = false; decorate(); }, 0);
    }
    // Rebuilt buttons get their keycaps back before the next frame is drawn:
    // the observer is told as the script that rebuilt them ends, ahead of the
    // paint. (A timer alone let a frame through without them, and a keycap on
    // a line of its own made the card a line shorter for that frame: Speedle's
    // menu jumped each time Hard mode was switched.) Once more on a timer, for
    // a pick the game only settles after the rebuild.
    function rebuilt() { decorate(); later(); }
    function watch() {
      decorate();
      var root = opts.root && document.querySelector(opts.root);
      if (root && window.MutationObserver) new MutationObserver(rebuilt).observe(root, { childList: true, subtree: true });
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", watch);
    else watch();
    window.addEventListener("load", decorate);
    // (pick(btn): what a key does to a `pick` row's button, for a game that
    // lets something else pick too: Sunset Slice's mouse over a target)
    function pickBtn(btn) {
      groups.forEach(function (g) { if (g.pick && Array.prototype.indexOf.call(document.querySelectorAll(g.sel), btn) >= 0) pickAt(g, btn); });
      decorate();
    }
    var api = { refresh: decorate, options: options, active: active, start: opts.start || null, space: !!opts.space, usable: usable, picked: picked, pick: pickBtn };
    menuKeys.all.push(api);   // (every menu on the page, for the tests)
    return api;
  }
  menuKeys.all = [];

  // a key the page's text fields keep for themselves
  function typingIn(t) {
    var tag = t && t.tagName;
    return tag === "TEXTAREA" || tag === "SELECT" || !!(t && t.isContentEditable) ||
      (tag === "INPUT" && !/^(checkbox|radio|button|submit|reset|range|color|file|image)$/i.test(t.type));
  }
  // the ring a key's choice wears (data-gs-pick, motion-toggle.js), moved
  // from one element to another
  function ringOn(prev, el) {
    if (prev && prev !== el) prev.removeAttribute("data-gs-pick");
    if (el && !el.hasAttribute("data-gs-pick")) el.setAttribute("data-gs-pick", "");
  }

  // ---- grid keys --------------------------------------------------------
  // The arrow keys for a grid of tiles, such as a level select: the first
  // arrow puts the ring on the tile to begin with (the current or next
  // level), ← → then go through the tiles in order, ↑ ↓ to the nearest tile
  // in the row above or below, and Enter opens the ringed one, as a click on
  // it does; the grid scrolls to keep the ring in view.
  //
  //   GameShell.gridKeys({
  //     active: function () { return screen === "levels"; },
  //     sel: "#grid .tile",       its tiles in order, locked ones too
  //     first: function () {...}  the tile to begin on (else the first open one)
  //     open: function (tile) {}  what Enter does (else tile.click(), and
  //                               nothing for a disabled tile)
  //     toggle: "g",              for a grid beside a board whose arrows
  //                               move the player: the key switches them over
  //                               to the grid and back (Esc switches back too)
  //     onToggle: function (on) {}
  //   });
  //
  // While the ring is up, Enter is the ringed tile's (so it goes ahead of a
  // menu's own Enter). Not in text fields, with Ctrl / Alt / Cmd, or while
  // a dialog is up.
  function gridKeys(opts) {
    var at = null, atIdx = null, on = !opts.toggle;
    function live() { try { return !!opts.active(); } catch (e) { return false; } }
    function tiles() {
      return Array.prototype.filter.call(document.querySelectorAll(opts.sel), function (b) { return b.getClientRects().length > 0; });
    }
    function startTile(list) {
      var f = null;
      try { f = opts.first ? opts.first() : null; } catch (e) {}
      if (f && list.indexOf(f) >= 0) return f;
      for (var i = 0; i < list.length; i++) if (!list[i].disabled && !list[i].classList.contains("locked")) return list[i];
      return list[0] || null;
    }
    function put(el, list) {
      ringOn(at, el);
      at = el;
      atIdx = el ? (list || tiles()).indexOf(el) : null;
      if (el && el.scrollIntoView) el.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
    function drop() { if (at) at.removeAttribute("data-gs-pick"); at = null; atIdx = null; }
    // the ringed tile, or where it was if the game has built the grid anew
    function ringedIn(list) {
      if (at && list.indexOf(at) >= 0) return at;
      if (atIdx != null && list[atIdx]) { put(list[atIdx], list); return at; }
      return null;
    }
    function switchTo(v) {
      if (on === v) return;
      on = v;
      if (!on) drop();
      if (opts.onToggle) opts.onToggle(on);
    }
    // the tile in the row above (-1) or below (1): the nearest row that way,
    // then the tile in it nearest across
    function vertical(list, from, d) {
      var r = from.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      var rows = list.map(function (b) {
        var q = b.getBoundingClientRect();
        return { b: b, dy: (q.top + q.height / 2 - cy) * d, dx: Math.abs(q.left + q.width / 2 - cx) };
      }).filter(function (t) { return t.dy > r.height / 2; });
      if (!rows.length) return null;
      var near = Math.min.apply(null, rows.map(function (t) { return t.dy; }));
      var best = null;
      rows.forEach(function (t) { if (t.dy < near + r.height / 2 && (!best || t.dx < best.dx)) best = t; });
      return best && best.b;
    }
    function move(key) {
      var list = tiles();
      if (!list.length) return;
      var from = ringedIn(list);
      if (!from) { put(startTile(list), list); return; }
      var i = list.indexOf(from);
      var next = key === "ArrowLeft" ? list[i - 1] : key === "ArrowRight" ? list[i + 1] : vertical(list, from, key === "ArrowUp" ? -1 : 1);
      if (next) put(next, list);
    }
    document.addEventListener("keydown", function (e) {
      if (!e.key || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
      if (typingIn(e.target) || document.querySelector(".gs-dialog")) return;
      if (!live()) { drop(); if (opts.toggle) switchTo(false); return; }
      var claim = function () { e.preventDefault(); e.stopPropagation(); };
      if (opts.toggle && e.key.toLowerCase() === opts.toggle) { claim(); if (!e.repeat) { switchTo(!on); if (on) move(); } return; }
      if (!on) return;
      if (opts.toggle && e.key === "Escape") { claim(); switchTo(false); return; }
      if (/^Arrow(Left|Right|Up|Down)$/.test(e.key)) { claim(); move(e.key); return; }
      if (e.key === "Enter" && !e.repeat && (at || atIdx != null)) {
        var tile = ringedIn(tiles());
        if (!tile) { drop(); return; }
        // (a button or a link with the focus keeps its own Enter)
        var t = e.target;
        if (t && t.closest && t.closest("button, a, summary, input, select") && t.closest(opts.sel) !== tile) return;
        claim();
        if (opts.open) opts.open(tile);
        else if (!tile.disabled) tile.click();
      }
    }, true);
    var api = { active: live, on: function () { return on; }, ringed: function () { return at; }, off: function () { switchTo(!opts.toggle); } };
    gridKeys.all.push(api);   // (every grid on the page, for the tests)
    return api;
  }
  gridKeys.all = [];
  // The keycaps that say so, for a game to set beside its grid's heading
  // (hidden on a touch screen): the arrows and Enter, or the grid's toggle key.
  gridKeys.hint = function (toggle) {
    var k = function (s) { return '<kbd class="gs-kbd">' + s + "</kbd>"; };
    return '<span class="gs-keys gs-grid-keys" style="margin-left:.45em;white-space:nowrap">' +
      (toggle ? k(String(toggle).toUpperCase()) : k("←") + k("↑") + k("↓") + k("→") + " " + k("Enter")) + "</span>";
  };

  // ---- row keys ---------------------------------------------------------
  // The arrow keys for a setup screen's rows of choices that have no keys of
  // their own (its digits taken by the rows above): ↑ ↓ go from row to row,
  // ← → move the row's choice to the one beside it, as a click on that one
  // would. The keys are worn as menuKeys' are: the choice in the row being
  // set has the ring and wears ← →, the choices in the rows just above and
  // below wear ↑ and ↓.
  //
  //   GameShell.rowKeys({
  //     active: function () { return setupUp(); },
  //     rows: [
  //       { sel: "#time .chip" },                      chips: the chosen one is
  //                                                      .sel (or aria-pressed)
  //       { step: function (d) {...}, ring: function () { return el; },
  //         shown: function () { return true; } }     a row of its own
  //     ]
  //   });
  function rowKeys(opts) {
    var cur = 0, ringed = null, worn = [];
    function live() { try { return !!opts.active(); } catch (e) { return false; } }
    function el(x) { return typeof x === "function" ? x() : typeof x === "string" ? document.querySelector(x) : x; }
    function btns(r) { return Array.prototype.slice.call(document.querySelectorAll(r.sel)); }
    function shown(r) {
      if (r.shown) { try { return !!r.shown(); } catch (e) { return false; } }
      var b = r.sel && btns(r).filter(function (x) { return x.getClientRects().length > 0; });
      return !!(b && b.length);
    }
    function chosen(r) {
      var list = btns(r);
      for (var i = 0; i < list.length; i++) if (list[i].classList.contains("sel") || list[i].getAttribute("aria-pressed") === "true") return list[i];
      return null;
    }
    function rows() { return opts.rows.filter(shown); }
    function choiceOf(r) { return r ? (r.ring ? el(r.ring) : chosen(r)) : null; }
    function show() {
      var list = rows();
      if (!live() || !list.length) { ringOn(ringed, null); ringed = null; wear([]); return; }
      if (cur >= list.length) cur = list.length - 1;
      var target = choiceOf(list[cur]);
      ringOn(ringed, target); ringed = target;
      wear([[target, "← →", "ArrowLeft ArrowRight"], [choiceOf(list[cur - 1]), "↑", "ArrowUp"], [choiceOf(list[cur + 1]), "↓", "ArrowDown"]]);
    }
    // the keys on the choices: [element, keycap, aria-keyshortcuts]
    function wear(caps) {
      var now = caps.filter(function (c) { return c[0]; });
      worn.forEach(function (w) {
        if (!now.some(function (c) { return c[0] === w; })) { w.removeAttribute("data-gs-key"); w.removeAttribute("aria-keyshortcuts"); }
      });
      worn = now.map(function (c) {
        if (c[0].getAttribute("data-gs-key") !== c[1]) c[0].setAttribute("data-gs-key", c[1]);
        c[0].setAttribute("aria-keyshortcuts", c[2]);
        return c[0];
      });
    }
    function step(r, d) {
      if (r.step) { r.step(d); return; }
      var list = btns(r).filter(function (b) { return !b.disabled && b.getClientRects().length > 0; });
      var i = list.indexOf(chosen(r)), next = list[i < 0 ? 0 : i + d];
      if (next) next.click();
    }
    document.addEventListener("keydown", function (e) {
      if (!e.key || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
      if (typingIn(e.target) || document.querySelector(".gs-dialog") || !live()) return;
      var list = rows();
      if (!list.length || !/^Arrow(Left|Right|Up|Down)$/.test(e.key)) return;
      // (claimed ahead of the game's own arrows, which would steer a snake
      // still waiting behind the menu)
      e.preventDefault(); e.stopPropagation();
      if (cur >= list.length) cur = list.length - 1;
      if (e.key === "ArrowUp") cur = Math.max(0, cur - 1);
      else if (e.key === "ArrowDown") cur = Math.min(list.length - 1, cur + 1);
      else step(list[cur], e.key === "ArrowLeft" ? -1 : 1);
      // (after the click's own redraw: a row can come or go with a choice)
      setTimeout(show, 0);
      show();
    }, true);
    // the ring and the keys follow a click, and come and go with the screen
    document.addEventListener("click", function () { setTimeout(show, 0); }, true);
    var api = { refresh: show, active: live, row: function () { return cur; }, ringed: function () { return ringed; } };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", show); else show();
    rowKeys.all.push(api);   // (every set of rows on the page, for the tests)
    return api;
  }
  rowKeys.all = [];

  // ---- canvas keycaps -------------------------------------------------
  // The canvas version of <kbd class="gs-kbd">, for games that draw their key
  // hints on a canvas: every [KEY] in `str` becomes a keycap, the rest is
  // plain text. Uses the context's current font, fillStyle, textAlign and
  // textBaseline, so it sits where a fillText of the same string would.
  //   opts.outline: { width, color } strokes the plain text first (for games
  //                 that outline their captions); keycaps then get a solid
  //                 fill in that colour so they stay readable too
  //   opts.touch:   what to draw instead on a touch-only device, where
  //                 there are no keys to press ("" draws nothing)
  //   GameShell.drawKeys(ctx, "[P] to resume", W / 2, y, { touch: "tap to resume" });
  function drawKeys(ctx, str, x, y, opts) {
    opts = opts || {};
    if (opts.touch != null && touchOnly()) str = opts.touch;
    var parts = String(str).split(/(\[[^\]]+\])/).filter(function (t) { return t; });
    var isKey = function (t) { return t.charAt(0) === "[" && t.charAt(t.length - 1) === "]" && t.length > 2; };
    var m = /(\d+(?:\.\d+)?)px/.exec(ctx.font);
    var px = m ? parseFloat(m[1]) : 12;
    var padX = px * 0.32, gap = px * 0.14;
    var widths = parts.map(function (t) {
      return isKey(t) ? ctx.measureText(t.slice(1, -1)).width + padX * 2 + gap * 2 : ctx.measureText(t).width;
    });
    var total = widths.reduce(function (a, b) { return a + b; }, 0);
    var align = ctx.textAlign;
    var cx = align === "center" ? x - total / 2 : (align === "right" || align === "end") ? x - total : x;
    var cap = ctx.measureText("M");
    var asc = cap.actualBoundingBoxAscent || px * 0.7, desc = cap.actualBoundingBoxDescent || 0;
    var padY = px * 0.22, color = ctx.fillStyle, a0 = ctx.globalAlpha;
    ctx.save();
    ctx.textAlign = "left";
    parts.forEach(function (t, i) {
      if (!isKey(t)) {
        if (opts.outline) { ctx.lineWidth = opts.outline.width; ctx.strokeStyle = opts.outline.color; ctx.lineJoin = "round"; ctx.strokeText(t, cx, y); }
        ctx.fillStyle = color; ctx.fillText(t, cx, y);
      } else {
        var bx = cx + gap, bw = widths[i] - gap * 2, by = y - asc - padY, bh = asc + desc + padY * 2, r = Math.min(px * 0.28, bh / 2);
        ctx.beginPath();
        ctx.moveTo(bx + r, by); ctx.arcTo(bx + bw, by, bx + bw, by + bh, r); ctx.arcTo(bx + bw, by + bh, bx, by + bh, r);
        ctx.arcTo(bx, by + bh, bx, by, r); ctx.arcTo(bx, by, bx + bw, by, r); ctx.closePath();
        if (opts.outline) { ctx.globalAlpha = a0 * 0.92; ctx.fillStyle = opts.outline.color; ctx.fill(); }
        ctx.globalAlpha = a0 * 0.14; ctx.fillStyle = color; ctx.fill();
        ctx.globalAlpha = a0 * 0.55; ctx.strokeStyle = color; ctx.lineWidth = Math.max(1, px / 13); ctx.stroke();
        ctx.fillRect(bx + r * 0.6, by + bh - ctx.lineWidth, bw - r * 1.2, ctx.lineWidth * 1.6);   // the keycap's deeper bottom edge
        ctx.globalAlpha = a0; ctx.fillStyle = color;
        // (a symbol, an arrow or ⌫, is set by its own ink, centred where a
        // capital's is: in many faces the arrows hang lower than the letters,
        // and their tips ran into the keycap's bottom edge)
        var label = t.slice(1, -1), ty = y;
        if (!/[\p{L}\p{N}]/u.test(label)) {
          var g = ctx.measureText(label);
          if (g.actualBoundingBoxAscent != null) ty = y + ((desc - asc) - (g.actualBoundingBoxDescent - g.actualBoundingBoxAscent)) / 2;
        }
        ctx.fillText(label, bx + padX, ty);
      }
      cx += widths[i];
    });
    ctx.restore();
  }

  // ---- leaving mid-game -------------------------------------------------
  // Home, Esc (unless a panel or sub-screen used it to close) and the
  // "← Games" button all leave for the games page (motion-toggle.js). While a
  // game is in progress that leaving would throw away, they ask first: "Leave
  // this game?", with the game paused underneath (Esc again leaves; any other
  // key, Enter among them, keeps playing). Each game says what "in progress"
  // means:
  //
  //   GameShell.guardLeave(function () { return state === "play"; });
  //   GameShell.guardLeave({ active, pause, resume, isPaused, text });
  //   GameShell.guardLeave({ active, pausable: P });   // pause through GameShell.pausable
  //   GameShell.guardLeave(false);                     // never ask (the game saves itself)
  //
  // A game using GameShell.pausable gets a default (paused, or able to
  // pause) until it calls this.
  var leaveGuard = null;
  function guardLeave(g) {
    if (g === false || g == null) { leaveGuard = { active: function () { return false; } }; return; }
    if (typeof g === "function") g = { active: g };
    if (g.pausable) {
      var P = g.pausable;
      g.pause = g.pause || function () { P.pause(); };
      g.resume = g.resume || function () { P.resume(); };
      g.isPaused = g.isPaused || function () { return P.isPaused(); };
    }
    leaveGuard = g;
  }
  function leaveActive() {
    try { return !!(leaveGuard && leaveGuard.active && leaveGuard.active()); } catch (e) { return false; }
  }
  // Called before leaving; go() leaves. True if it's asking (and go() waits).
  function askLeave(go) {
    if (!leaveActive()) return false;
    var g = leaveGuard, wasPaused = false;
    try { wasPaused = !!(g.isPaused && g.isPaused()); } catch (e) {}
    if (!wasPaused && g.pause) { try { g.pause(); } catch (e) {} }
    var text = typeof g.text === "function" ? g.text() : g.text;
    // (hold: on Leave the box stays up until the page has gone. Closing it
    // first showed the game again, sitting paused under its card, for as long
    // as the games page took to load.)
    // (okKey "Esc": only Esc leaves, the way out pressed a second time. Not
    // Enter: in many games Enter is a play key (an answer sent, a guess, a
    // drop), and one pressed by reflex after a stray Esc mustn't throw the
    // game away. Having asked for the way out by mistake, a player shouldn't
    // need to find a key to get back either: whatever key they press next,
    // Enter among them, keeps playing.)
    confirmBox({ title: "Leave this game?", text: text || "The game in progress will be lost.", ok: "Leave", cancel: "Keep playing", safe: true, anyKey: true, okKey: "Esc",
      hold: function (yes) { return yes; } },
      function (yes) {
        if (yes) go();
        else if (!wasPaused && g.resume) { try { g.resume(); } catch (e) {} }
      });
    return true;
  }

  // The same question for a game's own buttons and keys that throw the game
  // in progress away without leaving the page (New game, Restart, Menu…):
  // while guardLeave says a game is in progress it asks first, with the game
  // paused underneath; otherwise go() runs at once.
  //   GameShell.askQuit({ title: "Deal a new game?", ok: "New deal" }, newDeal);
  function askQuit(opts, go) {
    opts = opts || {};
    if (!leaveActive()) { go(); return false; }
    var g = leaveGuard, wasPaused = false;
    try { wasPaused = !!(g.isPaused && g.isPaused()); } catch (e) {}
    if (!wasPaused && g.pause) { try { g.pause(); } catch (e) {} }
    var text = opts.text || (typeof g.text === "function" ? g.text() : g.text);
    // (anyKey: only Enter throws the game away, and whatever other key comes
    // next, Esc among them, keeps playing. "Leave this game?" leaves on Esc
    // instead, as the way out; a game's own New game or Restart is no way
    // out, so Esc here backs out of the question.)
    confirmBox({ title: opts.title || "Quit this game?", text: text || "The game in progress will be lost.", ok: opts.ok || "Quit", cancel: "Keep playing", safe: true, anyKey: true },
      function (yes) {
        // the pause taken for the question goes either way: go() lands on a
        // menu or a fresh game, which mustn't open under a pause card
        if (!wasPaused && g.resume) { try { g.resume(); } catch (e) {} }
        if (yes) go();
      });
    return true;
  }

  // ---- themed dialogs ---------------------------------------------------
  // In-page stand-ins for the browser's confirm(), alert() and prompt()
  // boxes, which ignore the game's look. They're built like the pause card
  // (same classes, the same borrowed "← Games" look), so a game that
  // restyles .gs-pause-card restyles these too; .gs-dialog / .gs-dialog-card
  // are there for anything dialog-only.
  //
  //   GameShell.confirm({ title: "Delete this level?", text: "…", ok: "Delete", cancel: "Keep it" },
  //   (safe: true focuses the cancel button, for a box a stray Space shouldn't answer)
  //                     function (yes) { if (yes) … });
  //   GameShell.alert({ title: "That link didn't work", text: "…" }, function () { … });
  //   GameShell.copyBox({ title: "Copy your result", text: shareText });
  //
  // Each also returns a Promise (true / false for confirm). Unlike the
  // browser's boxes they don't stop the page, so the code that should wait
  // for the answer goes in the callback. While one is open the game under it
  // gets no keys or clicks: Enter picks the main button, Esc the other one,
  // Tab moves between them, and a click outside the card counts as Esc.
  // (anyKey: true, as "Leave this game?" and askQuit's boxes have it, makes
  // every other ordinary key count as Esc too, and the button says "any other
  // key". With okKey: "Esc" as well, as "Leave this game?" has it, Esc picks
  // the main button and every other key, Enter among them, the other one,
  // which a click outside the card picks too.)
  var openDialog = null;
  // the "any other key" of an anyKey box: one that types a character (but
  // Space), or one of these
  var ANY_KEY = /^([^ ]|Backspace|Delete|Insert|Home|End|PageUp|PageDown|Arrow(Up|Down|Left|Right))$/;
  // (not Shift and its kind on their own, nor a browser shortcut. Also for a
  // game whose box asking the same is its own: Corner Pocket's.)
  function anyOtherKey(e) { return !!e && ANY_KEY.test(e.key || "") && !e.ctrlKey && !e.altKey && !e.metaKey; }

  function escHtml(s) {
    return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; });
  }

  // o: { title, text, copy, role, hold, anyKey, buttons: [{ label, key, value, main, click }] }
  // A button's `key` ("Enter" / "Esc") is the key that presses it. With
  // anyKey the Esc button is pressed by any other ordinary key as well, and
  // says so in words ("any other key") where its keycap would be. A button
  // whose key is "any" is that one instead (Enter among its keys, when no
  // button has Enter), the Esc button then keeping its keycap.
  // hold(value) says the answer takes the page away: the box then stays up,
  // answered, until the page goes (or comes back, or 4 seconds pass with it
  // still here), so nothing under it shows in between.
  function showDialog(o, done) {
    injectPauseCss();
    if (openDialog) openDialog.dismiss();            // one at a time
    var prevFocus = document.activeElement;
    var resolve = null;
    var promise = typeof Promise === "function" ? new Promise(function (r) { resolve = r; }) : null;

    var el = document.createElement("div");
    el.className = "gs-pause gs-dialog";
    el.style.zIndex = "100001";                      // over the corner buttons and the pause card
    el.setAttribute("role", o.role || "dialog");
    el.setAttribute("aria-modal", "true");
    el.setAttribute("aria-label", o.title);
    var card = document.createElement("div");
    card.className = "gs-pause-card gs-dialog-card" + (o.copy != null ? " gs-dialog-copy" : "");
    var h = document.createElement("h2");
    h.textContent = o.title;
    card.appendChild(h);
    if (o.text) {
      var p = document.createElement("p");
      p.textContent = o.text;
      card.appendChild(p);
    }
    var ta = null;
    if (o.copy != null) {
      ta = document.createElement("textarea");
      ta.readOnly = true;
      ta.value = String(o.copy);
      ta.rows = Math.min(8, ta.value.split("\n").length + 1);   // a row to spare for a wrapped link
      ta.setAttribute("aria-label", o.title);
      ta.addEventListener("focus", function () { ta.select(); });
      card.appendChild(ta);
    }
    var row = document.createElement("div");
    row.className = "gs-dialog-row";
    var byKey = {}, cancelValue;
    // the button any other key presses ("any", or with anyKey the Esc one),
    // and the one that backs out (a click outside the card, another box)
    var other = o.buttons.some(function (b) { return b.key === "any"; }) ? "any" : o.anyKey ? "Esc" : null;
    var back = other === "any" ? "any" : "Esc";
    var btns = o.buttons.map(function (b) {
      var bt = document.createElement("button");
      bt.type = "button";
      if (!b.main) bt.className = "gs-dialog-alt";
      bt.innerHTML = escHtml(b.label) + (!b.key ? ""
        : b.key === other ? ' <span class="gs-keys gs-anykey">any other key</span>'
        : ' <span class="gs-keys"><kbd class="gs-kbd">' + b.key + "</kbd></span>");
      bt.addEventListener("click", function () { if (b.click) b.click(bt, close); else close(b.value); });
      if (b.key) byKey[b.key] = bt;
      if (b.key === back) cancelValue = b.value;
      row.appendChild(bt);
      return bt;
    });
    card.appendChild(row);
    el.appendChild(card);
    applyLook(el);
    // a one-button dialog (alert) closes on Esc too
    if (!byKey.Esc && btns.length === 1) byKey.Esc = btns[0];

    // keys: nothing reaches the game while the dialog is up
    function onKey(e) {
      // a key let go still reaches the game, so one held down when the dialog
      // opened (a flipper, a thruster) isn't stuck down after it closes
      if (e.type === "keyup") return;
      e.stopImmediatePropagation();
      // Enter's keypress clicks the focused button, so when Enter is what
      // opened the dialog its keypress would press the button just focused
      // (Enter is handled on keydown instead)
      if (e.type === "keypress") { e.preventDefault(); return; }
      if (e.type !== "keydown") return;
      if (e.key === "Tab") {
        var all = (ta ? [ta] : []).concat(btns), i = all.indexOf(document.activeElement);
        i = i < 0 ? 0 : (i + (e.shiftKey ? all.length - 1 : 1)) % all.length;
        all[i].focus();
        e.preventDefault();
      } else if (e.key === "Enter" || e.key === "Escape") {
        // (and not a key held down: an Esc held as the box opened doesn't
        // answer "Leave this game?" with Leave)
        e.preventDefault();
        var bt = e.key === "Escape" ? byKey.Esc : byKey.Enter || byKey.any;
        if (bt && !e.repeat) bt.click();
      } else if (other && byKey[other] && anyOtherKey(e)) {
        // any other key: a letter, a digit, an arrow, Backspace... (not a key
        // still held from the game; Space is left to press the focused
        // button, which is this same one unless Tab has moved on)
        e.preventDefault();
        if (!e.repeat) byKey[other].click();
      }
      // anything else keeps its default action (Space presses the focused
      // button; Ctrl+C / Ctrl+A / the arrows work in the copy box)
    }
    // clicks and taps stop at the overlay; one outside the card is Esc
    function stop(e) { e.stopPropagation(); }
    ["pointerdown", "pointerup", "mousedown", "mouseup", "touchstart", "touchend", "wheel", "contextmenu"].forEach(function (t) {
      el.addEventListener(t, stop, t.indexOf("touch") === 0 || t === "wheel" ? { passive: true } : false);
    });
    el.addEventListener("click", function (e) {
      e.stopPropagation();
      if (e.target === el && byKey[back]) byKey[back].click();
    });

    var held = false;
    function remove() {
      if (!el.parentNode) return;
      el.parentNode.removeChild(el);
      document.documentElement.classList.remove("gs-asking");   // (before the focus goes back to a card's button)
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("keyup", onKey, true);
      window.removeEventListener("keypress", onKey, true);
      window.removeEventListener("pageshow", onShow);
      if (openDialog && openDialog.el === el) openDialog = null;
      try { if (prevFocus && prevFocus.focus && document.contains(prevFocus)) prevFocus.focus({ preventScroll: true }); } catch (e) {}
    }
    // back from the next page, which the browser kept this one alive behind
    function onShow(e) { if (e.persisted) remove(); }
    function close(v) {
      if (!el.parentNode || held) return;
      if (o.hold && o.hold(v)) {
        held = true;
        el.setAttribute("aria-busy", "true");
        window.addEventListener("pageshow", onShow);
        setTimeout(remove, 4000);
      } else remove();
      try { if (done) done(v); } catch (e) { setTimeout(function () { throw e; }); }
      if (resolve) resolve(v);
    }

    window.addEventListener("keydown", onKey, true);
    window.addEventListener("keyup", onKey, true);
    window.addEventListener("keypress", onKey, true);
    (document.body || document.documentElement).appendChild(el);
    // only the box shows: a pause card under it is hidden (PAUSE_CSS), and a
    // game that draws its own pause screen leaves it out (GameShell.asking)
    document.documentElement.classList.add("gs-asking");
    openDialog = { el: el, dismiss: function () { if (held) remove(); else close(cancelValue); } };
    // focus the main button, or (o.safe) the one that backs out: a reflex
    // Space right after Home mustn't answer "Leave this game?" with Leave
    if (ta) ta.focus(); else ((o.safe && byKey[back]) || byKey.Enter || btns[0]).focus();
    return promise;
  }

  // (opts.okKey "Esc", with anyKey: OK on Esc, and Cancel on any other key,
  // Enter among them; "Leave this game?")
  function confirmBox(opts, cb) {
    opts = typeof opts === "string" ? { title: opts } : opts || {};
    var escOk = opts.okKey === "Esc" && !!opts.anyKey;
    return showDialog({
      title: opts.title || "Are you sure?",
      text: opts.text,
      role: "alertdialog",
      safe: !!opts.safe,
      anyKey: !!opts.anyKey,
      hold: opts.hold,
      buttons: [
        { label: opts.cancel || "Cancel", key: escOk ? "any" : "Esc", value: false },
        { label: opts.ok || "OK", key: escOk ? "Esc" : "Enter", value: true, main: true }
      ]
    }, cb);
  }

  function alertBox(opts, cb) {
    opts = typeof opts === "string" ? { title: opts } : opts || {};
    return showDialog({
      title: opts.title || "",
      text: opts.text,
      role: "alertdialog",
      // Esc closes it too (and is what a click outside the card presses)
      buttons: [{ label: opts.ok || "OK", key: "Enter", value: undefined, main: true }]
    }, function () { if (cb) cb(); });
  }

  // For when navigator.clipboard isn't allowed: the text, selected, with a
  // Copy button (which tries the older copy command) and a Done button.
  function copyBox(opts, cb) {
    opts = typeof opts === "string" ? { text: opts } : opts || {};
    var text = String(opts.text || "");
    var apple = /Mac|iP(hone|ad|od)/.test(navigator.platform || navigator.userAgent || "");
    return showDialog({
      title: opts.title || "Copy your result",
      text: opts.note,
      copy: text,
      buttons: [
        { label: "Done", key: "Esc", value: false },
        { label: "Copy", key: "Enter", main: true, click: function (bt, close) {
          var area = bt.parentNode.parentNode.querySelector("textarea");
          area.focus(); area.select();
          var ok = false;
          try { ok = document.execCommand("copy"); } catch (e) {}
          if (ok) {
            bt.textContent = "✓ Copied";
            setTimeout(function () { close(true); }, 700);
          } else {
            bt.innerHTML = 'Press <kbd class="gs-kbd">' + (apple ? "⌘" : "Ctrl") + '</kbd>+<kbd class="gs-kbd">C</kbd>';
          }
        } }
      ]
    }, cb);
  }

  function onAutoPause(fn) {
    if (typeof fn === "function") pauseHandlers.push(fn);
  }

  window.GameShell = {
    store: store,
    best: best,
    record: record,
    pausable: pausable,
    pauseButton: pauseButton,
    pauseMore: pauseMore,
    drawKeys: drawKeys,
    touchOnly: touchOnly,
    menuKeys: menuKeys,
    gridKeys: gridKeys,
    rowKeys: rowKeys,
    confirm: confirmBox,
    alert: alertBox,
    copyBox: copyBox,
    guardLeave: guardLeave,
    leaveActive: leaveActive,
    askLeave: askLeave,
    askQuit: askQuit,
    anyOtherKey: anyOtherKey,
    // is a box asking something? (a game that draws its own pause screen
    // leaves it out then: the box is the only card up)
    asking: function () { return document.documentElement.classList.contains("gs-asking"); },
    /* fn is called when the tab is hidden or the window loses focus.
       It must pause only if the game is actually running. */
    onAutoPause: onAutoPause
  };
})();
