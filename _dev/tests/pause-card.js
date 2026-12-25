// The pause card's Restart and Menu, in every game that pauses. Paused, the
// card offers Resume, Restart (R) and Menu (Backspace). Restart asks first
// while there is a game to lose: any other key keeps it, still paused, and
// Enter starts the same game over, un-paused. Menu goes back to the game's own
// menu with nothing left paused, and a game started from there plays and
// pauses again. Each game is driven into a game in progress the way guard.js
// does it. A game that draws its own pause screen has the two as a row laid
// over it (GameShell.pauseMore) in place of the card: the same checks. Every
// button on the card wears its key, Resume too.
// name, path, start(p): a game in progress. fresh(p): the same game, started
// over. menu(p): the game's own menu is up. Optional: acts (the card's
// buttons, when not both), asks (Restart always asks: a game that saves
// itself), again(p) (what a fresh game needs before it can pause),
// pause(p) (no ⏸ corner button), before(pg), settle (ms), same (the game
// in progress can't be told from a fresh one by what fresh() reads).
const table = (lib) => [
  { name: "ping", path: "ping/",
    start: async (p) => { await p.click('#menu .btn[data-mode="1"]'); await p.waitForFunction(() => state === "playing", null, { timeout: 15000 }); await p.evaluate(() => { left.score = 1; }); },
    fresh: (p) => p.evaluate(() => (state === "countdown" || state === "playing") && left.score + right.score === 0),
    menu: (p) => p.evaluate(() => state === "menu" && !document.getElementById("menu").classList.contains("hidden")) },
  { name: "abyss", path: "abyss/",
    start: (p) => p.evaluate(() => { Abyss.start("descent"); Abyss.hard(); }),
    fresh: (p) => p.evaluate(() => Abyss.state() === "play" && Abyss.score() === 0 && Abyss.mode() === "descent"),
    menu: (p) => p.evaluate(() => Abyss.state() === "menu" && !document.getElementById("menu").hidden) },
  // (the games whose pause has no key ask before Restart and Menu, always: asks)
  { name: "lanterns", path: "lanterns/", asks: true,
    start: async (p) => { await p.evaluate(() => Lanterns.start("festival")); await p.waitForFunction(() => Lanterns.active().length > 0, null, { timeout: 8000 }); await p.evaluate(() => Lanterns.type(Lanterns.active()[0].key)); await p.waitForFunction(() => Lanterns.score() > 0, null, { timeout: 5000 }); },
    fresh: (p) => p.evaluate(() => Lanterns.state() === "play" && Lanterns.score() === 0),
    menu: (p) => p.evaluate(() => Lanterns.state() === "menu" && !document.getElementById("menu").hidden) },
  { name: "science-fair", path: "science-fair/",
    start: async (p) => { await p.evaluate(() => { ScienceFair.fast(); ScienceFair.start("classic"); }); await p.waitForFunction(() => ScienceFair.state() === "input", null, { timeout: 8000 }); await p.evaluate(() => ScienceFair.press(ScienceFair.seq()[0])); await p.waitForFunction(() => GameShell.leaveActive() && ScienceFair.seq().length > 1, null, { timeout: 8000 }); },   // (round 2's note is in: not to be told from a fresh run before it is)
    fresh: (p) => p.evaluate(() => /^(between|watch|input)$/.test(ScienceFair.state()) && ScienceFair.seq().length <= 1 && ScienceFair.mode() === "classic"),
    menu: (p) => p.evaluate(() => ScienceFair.state() === "menu" && !document.getElementById("menu").hidden) },
  { name: "tall-order", path: "tall-order/",
    start: async (p) => { await p.evaluate(() => TallOrder.start("bakery")); await p.waitForFunction(() => TallOrder.sliderReady(), null, { timeout: 8000 }); await p.evaluate(() => TallOrder.placeAndDrop(0)); await p.waitForFunction(() => GameShell.leaveActive(), null, { timeout: 15000 }); },
    fresh: (p) => p.evaluate(() => TallOrder.state() === "play" && TallOrder.tiers() === 1),
    menu: (p) => p.evaluate(() => TallOrder.state() === "menu" && !document.getElementById("menu").hidden) },
  { name: "stone-garden", path: "stone-garden/",
    start: async (p) => { await p.evaluate(() => { StoneGarden.start(); StoneGarden.play(19); }); await p.waitForFunction(() => GameShell.leaveActive(), null, { timeout: 8000 }); },
    fresh: (p) => p.evaluate(() => StoneGarden.state() === "play" && StoneGarden.counts().b === 2 && StoneGarden.counts().w === 2 && !GameShell.leaveActive()),
    menu: (p) => p.evaluate(() => StoneGarden.state() === "menu" && !document.getElementById("menu").hidden) },
  { name: "sowing", path: "sowing/",
    start: async (p) => { await p.evaluate(() => { Sowing.start(); Sowing.play(2); }); await p.waitForFunction(() => GameShell.leaveActive(), null, { timeout: 8000 }); },
    fresh: (p) => p.evaluate(() => Sowing.state() === "play" && Sowing.board().join() === "4,4,4,4,4,4,0,4,4,4,4,4,4,0" && !GameShell.leaveActive()),
    menu: (p) => p.evaluate(() => Sowing.state() === "menu" && !document.getElementById("menu").hidden) },
  { name: "mesa-drift", path: "mesa-drift/",
    start: async (p) => { await p.evaluate(() => { MesaDrift.start("calm"); MesaDrift.hold("burn", true); }); await p.waitForFunction(() => GameShell.leaveActive(), null, { timeout: 8000 }); await p.evaluate(() => MesaDrift.hold("burn", false)); },
    fresh: (p) => p.evaluate(() => MesaDrift.state() === "play" && MesaDrift.flight() === 0 && MesaDrift.balloon().grounded && !GameShell.leaveActive()),
    menu: (p) => p.evaluate(() => MesaDrift.state() === "menu" && !document.getElementById("menu").hidden) },
  { name: "contrails", path: "contrails/",
    start: async (p) => { await p.evaluate(() => { Contrails.silent(true); Contrails.start({ pilots: 1, rivals: 1, level: "easy" }); Contrails.go(); Contrails.tick(1); }); await p.waitForFunction(() => GameShell.leaveActive(), null, { timeout: 8000 }); },
    fresh: (p) => p.evaluate(() => Contrails.state() === "play" && Contrails.round().no === 1 && Contrails.round().t === 0 && !GameShell.leaveActive()),
    menu: (p) => p.evaluate(() => Contrails.state() === "menu" && !document.getElementById("menu").hidden) },
  { name: "pin-the-city", path: "pin-the-city/",
    start: async (p) => { await p.evaluate(() => { PinCity.silent(true); PinCity.start({ level: "easy" }); PinCity.confirm(); }); await p.waitForFunction(() => GameShell.leaveActive(), null, { timeout: 8000 }); },
    fresh: (p) => p.evaluate(() => PinCity.state() === "play" && PinCity.phase() === "aim" && PinCity.round().no === 0 && !PinCity.round().answered && !PinCity.pin() && !GameShell.leaveActive()),
    menu: (p) => p.evaluate(() => PinCity.state() === "menu" && !document.getElementById("menu").hidden) },
  { name: "keepy-uppy", path: "keepy-uppy/",
    start: async (p) => { await p.evaluate(() => { KeepyUppy.start("2d"); KeepyUppy.catchNext(); }); await p.waitForFunction(() => GameShell.leaveActive(), null, { timeout: 8000 }); },
    fresh: (p) => p.evaluate(() => KeepyUppy.state() === "play" && KeepyUppy.score() === 0 && KeepyUppy.lives() === 3 && !GameShell.leaveActive()),
    menu: (p) => p.evaluate(() => KeepyUppy.state() === "menu" && !document.getElementById("menu").hidden) },
  { name: "rose-window", path: "rose-window/",
    start: async (p) => { await p.evaluate(() => { RoseWindow.start("pilgrimage"); RoseWindow.launch(); }); await p.waitForFunction(() => GameShell.leaveActive(), null, { timeout: 8000 }); },
    fresh: (p) => p.evaluate(() => RoseWindow.state() === "play" && RoseWindow.serving() && RoseWindow.win() === 0 && RoseWindow.score() === 0 && !GameShell.leaveActive()),
    menu: (p) => p.evaluate(() => RoseWindow.state() === "menu" && !document.getElementById("menu").hidden) },
  { name: "potting-shed", path: "potting-shed/",
    start: async (p) => { await p.evaluate(() => { PottingShed.start(0); PottingShed.step(-1, 0); }); await p.waitForFunction(() => GameShell.leaveActive(), null, { timeout: 8000 }); },
    fresh: (p) => p.evaluate(() => PottingShed.state() === "play" && PottingShed.shed() === 0 && PottingShed.moves() === 0 && !GameShell.leaveActive()),
    menu: (p) => p.evaluate(() => PottingShed.state() === "menu" && !document.getElementById("menu").hidden) },
  { name: "spice-blend", path: "spice-blend/",
    start: async (p) => { await p.evaluate(() => { SpiceBlend.start("stall"); SpiceBlend.setBlend([1, 2, 3, 4]); [0, 0, 0, 0].forEach((s) => SpiceBlend.add(s)); SpiceBlend.taste(); }); await p.waitForFunction(() => GameShell.leaveActive(), null, { timeout: 8000 }); },
    fresh: (p) => p.evaluate(() => SpiceBlend.state() === "play" && SpiceBlend.rows().length === 0 && SpiceBlend.cur().length === 0 && !GameShell.leaveActive()),
    menu: (p) => p.evaluate(() => SpiceBlend.state() === "menu" && !document.getElementById("menu").hidden) },
  { name: "tide-pool", path: "tide-pool/",
    start: async (p) => { await p.evaluate(() => { TidePool.start("pool"); const m = TidePool.rules.anyMove(TidePool.board()); TidePool.swap(m[0], m[1]); }); await p.waitForFunction(() => GameShell.leaveActive(), null, { timeout: 8000 }); },
    fresh: (p) => p.evaluate(() => TidePool.state() === "play" && TidePool.score() === 0 && TidePool.left() === 25 && !GameShell.leaveActive()),
    menu: (p) => p.evaluate(() => TidePool.state() === "menu" && !document.getElementById("menu").hidden) },
  // (Orbits: in play with a comet in the air; Restart puts back the opening
  // push and clears the last flight, the launches made still counting)
  { name: "orbits", path: "orbits/", ask: "Start this chart over?",
    start: async (p) => { await p.evaluate(() => { Orbits.start(0); Orbits.restart(); Orbits.setPush(1150, 130); Orbits.launch(); }); await p.waitForFunction(() => GameShell.leaveActive(), null, { timeout: 8000 }); },
    fresh: (p) => p.evaluate(() => Orbits.state() === "aim" && Orbits.push().join() === Orbits.level().push.join() && !Orbits.trace() && !GameShell.leaveActive()),
    menu: (p) => p.evaluate(() => Orbits.state() === "menu" && !document.getElementById("menu").hidden) },
  // (Buzz Wire: the ring picked up and carried a little way; Restart puts it
  // back on the post. Paused by P: the mouse carries the ring, and taking it
  // off the board to the pause button counts as a touch)
  { name: "buzz-wire", path: "buzz-wire/", ask: "Start this level over?", pause: (p) => p.keyboard.press("p"),
    start: async (p) => { await p.evaluate(() => BuzzWire.start(0)); await p.waitForTimeout(150); const pt = await p.evaluate(() => { const r = BuzzWire.run(); return BuzzWire.screen(r.x, r.y); }); await p.mouse.move(pt[0], pt[1]); await p.mouse.down(); await p.mouse.up(); const to = await p.evaluate(() => { const q = BuzzCourse.posAt(BuzzWire.course(), 40); return BuzzWire.screen(q.x, q.y); }); await p.mouse.move(to[0], to[1], { steps: 6 }); await p.waitForFunction(() => GameShell.leaveActive(), null, { timeout: 8000 }); },
    fresh: (p) => p.evaluate(() => BuzzWire.state() === "play" && !BuzzWire.run().started && BuzzWire.run().P === 0 && !GameShell.leaveActive()),
    menu: (p) => p.evaluate(() => BuzzWire.state() === "menu" && !document.getElementById("menu").hidden) },
  { name: "patchword", path: "patchword/", asks: true,
    start: async (p) => { await p.evaluate(() => { Patchword.start("quick"); Patchword.stitchAny(); }); await p.waitForFunction(() => GameShell.leaveActive(), null, { timeout: 8000 }); },
    fresh: (p) => p.evaluate(() => Patchword.state() === "play" && Patchword.score() === 0 && Patchword.found().length === 0 && !GameShell.leaveActive()),
    menu: (p) => p.evaluate(() => Patchword.state() === "menu" && !document.getElementById("menu").hidden) },
  { name: "mahjong", path: "mahjong/",
    start: async (p) => { await p.evaluate(() => Mahjong.start("classic")); await p.waitForTimeout(300); await p.evaluate(() => Mahjong.removeOnePair()); },
    fresh: (p) => p.evaluate(() => Mahjong.state() === "play" && Mahjong.tilesLeft() === 144 && !GameShell.leaveActive()),
    menu: (p) => p.evaluate(() => Mahjong.state() === "menu" && !document.getElementById("menu").hidden) },
  // (every Passport run pauses: a dash, a tour and a Visa Run)
  ...["dash", "tour", "daily"].map((m) => ({ name: "passport (" + { dash: "a dash", tour: "a tour", daily: "a Visa Run" }[m] + ")", path: "passport/",
    start: async (p) => { await p.evaluate((m) => { Passport.fast(); Passport.start(m); }, m); await p.waitForTimeout(150); await p.evaluate(() => Passport.answer(Passport.current().correct)); await p.waitForFunction(() => Passport.state() === "ask" && Passport.score() > 0, null, { timeout: 8000 }); },
    fresh: (p) => p.evaluate((m) => Passport.state() === "ask" && Passport.score() === 0 && Passport.mode() === m, m),
    menu: (p) => p.evaluate(() => Passport.state() === "menu" && !document.getElementById("menu").hidden) })),
  { name: "departures", path: "departures/", asks: true,
    start: (p) => p.evaluate(() => { Departures.start("continent", "OC"); Departures.enter("Australia"); }),
    fresh: (p) => p.evaluate(() => Departures.state() === "play" && Departures.found() === 0 && !document.getElementById("answer").disabled),
    menu: (p) => p.evaluate(() => Departures.state() === "menu" && !document.getElementById("menu").hidden && document.activeElement.id !== "answer") },
  { name: "fish-a-fish", path: "fish-a-fish/", asks: true,
    start: async (p) => { await p.evaluate(() => { FishAFish.start("daybreak"); FishAFish.hold(); FishAFish.force(0, "golden", "bite"); FishAFish.press(0, null); }); await p.waitForFunction(() => FishAFish.state().score > 0, null, { timeout: 5000 }); },
    fresh: (p) => p.evaluate(() => { const s = FishAFish.state(); return s.state === "play" && s.score === 0 && s.mode === "daybreak"; }),
    menu: (p) => p.evaluate(() => FishAFish.state().state === "menu") },
  { name: "quick-minute", path: "quick-minute/",
    start: (p) => p.evaluate(() => { __game.start("night"); __game.addScore(200); }),
    fresh: (p) => p.evaluate(() => __game.running && __game.score < 100 && __game.mode === "night"),
    menu: (p) => p.evaluate(() => !__game.running && !!document.getElementById("m-day") && document.getElementById("overlay").classList.contains("show")) },
  { name: "meteor-menace", path: "meteor-menace/", acts: ["restart"],
    start: (p) => p.evaluate(() => { __game.start(); __game.addScore(500); }),
    fresh: (p) => p.evaluate(() => __game.state === "play" && __game.score === 0 && __game.wave === 1) },
  { name: "jam-jar", path: "jam-jar/", acts: ["restart", "menu"],
    start: async (p) => { await p.evaluate(() => { __game.start("simmer"); __game.drop(); }); await p.waitForFunction(() => GameShell.leaveActive(), null, { timeout: 5000 }); },
    fresh: (p) => p.evaluate(() => __game.state === "play" && __game.fruits.length === 0 && __game.score === 0),
    menu: (p) => p.evaluate(() => __game.state === "menu" && !document.getElementById("menuScreen").classList.contains("hidden")) },
  { name: "dr-mr", path: "dr-mr/", acts: ["restart", "menu"],
    start: async (p) => { await p.evaluate(() => DrMr.start("levels")); await p.waitForFunction(() => DrMr.players()[0] && DrMr.players()[0].phase === "fall", null, { timeout: 8000 }); await p.keyboard.press("Space"); await p.waitForFunction(() => GameShell.leaveActive(), null, { timeout: 8000 }); },
    fresh: (p) => p.evaluate(() => DrMr.state() === "play" && DrMr.players()[0].capsules === 0 && DrMr.players()[0].score === 0 && !GameShell.leaveActive()),
    menu: (p) => p.evaluate(() => DrMr.state() === "menu" && !document.getElementById("menu").hidden) },
  { name: "hash", path: "hash/",
    start: async (p) => { await p.evaluate(() => Hash.start()); await p.click("#hintBtn"); },
    fresh: (p) => p.evaluate(() => Hash.state() === "play" && !GameShell.leaveActive() && document.querySelectorAll("#board .card:not(.facedown)").length >= 12 && !document.querySelector("#board.paused")),
    menu: (p) => p.evaluate(() => Hash.state() === "menu" && !document.getElementById("menu").hidden) },
  { name: "klondike", path: "klondike/", acts: ["restart"],
    start: async (p) => { await p.evaluate(() => { window.__seed = Klondike.state().seed; Klondike.draw(); }); },
    fresh: (p) => p.evaluate(() => { const s = Klondike.state(); return s.moves === 0 && s.seed === window.__seed && !s.paused && s.waste === ""; }) },
  { name: "minesweeper", path: "minesweeper/", acts: ["restart"],
    start: async (p) => { const pt = await p.evaluate(() => { const c = document.querySelectorAll(".field .c"); const e = c[Math.floor(c.length / 2)]; e.scrollIntoView({ block: "center" }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }); await p.mouse.click(pt.x, pt.y); await p.waitForFunction(() => GameShell.leaveActive(), null, { timeout: 5000 }); },
    fresh: (p) => p.evaluate(() => !GameShell.leaveActive() && !document.querySelector(".field.paused") && !document.querySelector(".field .c.open, .field .c.o")) },
  { name: "minesweeper endless", path: "minesweeper/endless.html", acts: ["restart"],
    start: async (p) => { const pt = await p.evaluate(() => { const c = document.querySelectorAll(".field .c"); const e = c[Math.floor(c.length / 2)]; e.scrollIntoView({ block: "center" }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }); await p.mouse.click(pt.x, pt.y, { button: "right" }); await p.waitForFunction(() => GameShell.leaveActive(), null, { timeout: 5000 }); },
    fresh: (p) => p.evaluate(() => !GameShell.leaveActive() && !document.querySelector(".field.paused")) },
  { name: "metazac", path: "metazac/",
    start: async (p) => { await p.click("#start-btn"); await p.waitForTimeout(400); },
    fresh: (p) => p.evaluate(() => document.getElementById("overlay-start").classList.contains("hidden") && document.getElementById("overlay-over").classList.contains("hidden") && !document.getElementById("answer").disabled),
    menu: (p) => p.evaluate(() => !document.getElementById("overlay-start").classList.contains("hidden") && document.getElementById("answer").disabled) },
  { name: "typetwo", path: "typetwo/", asks: true,
    start: async (p) => { await p.keyboard.press("Enter"); await p.waitForFunction(() => __game.state === "playing" && __game.words && __game.words.length > 0, null, { timeout: 8000 }); await p.keyboard.type(await p.evaluate(() => __game.words[0].text)); await p.waitForFunction(() => __game.score > 0, null, { timeout: 8000 }); },
    fresh: (p) => p.evaluate(() => __game.state === "playing" && __game.score === 0),
    menu: (p) => p.evaluate(() => __game.state === "start") },
  { name: "dead-end", path: "dead-end/",
    start: async (p) => { await p.evaluate(() => DeadEnd.start("classic")); await p.waitForTimeout(200); await p.keyboard.press("ArrowLeft"); await p.waitForFunction(() => GameShell.leaveActive(), null, { timeout: 5000 }); },
    again: async (p) => { await p.keyboard.press("ArrowLeft"); },
    fresh: (p) => p.evaluate(() => DeadEnd.ui() === "run" && !GameShell.leaveActive() && DeadEnd.st().score === 0),
    menu: (p) => p.evaluate(() => DeadEnd.ui() === "menu" && !document.getElementById("menu").hidden) },
  { name: "page-turner", path: "page-turner/",
    start: async (p) => { await p.evaluate(() => { PageTurner.start("party", "normal"); PageTurner.advance(0.2, [1, 0]); PageTurner.freeze(true); }); await p.waitForFunction(() => GameShell.leaveActive(), null, { timeout: 8000 }); },
    fresh: (p) => p.evaluate(() => PageTurner.state() === "play" && PageTurner.st().page === 1 && !GameShell.leaveActive()),
    menu: (p) => p.evaluate(() => PageTurner.state() === "menu" && !document.getElementById("menu").hidden) },
  { name: "switcheroo", path: "switcheroo/",
    start: async (p) => { await p.evaluate(() => { Switcheroo.start(1); Switcheroo.skip(); Switcheroo.pick(Switcheroo.where(Switcheroo.asking())); }); await p.waitForFunction(() => GameShell.leaveActive(), null, { timeout: 8000 }); },
    fresh: (p) => p.evaluate(() => Switcheroo.state() === "play" && Switcheroo.level() === 1 && Switcheroo.picks() === 0 && !GameShell.leaveActive()),
    menu: (p) => p.evaluate(() => Switcheroo.state() === "menu" && !document.getElementById("menu").hidden) },
  // (a run started over is a new run: a new state, back at the first mission
  // with nothing destroyed and nothing cleared. Not "its mission card is up":
  // the card shows for 1.6 s of game time, which a busy machine can spend
  // between Restart and the look. The run under way is marked as it starts,
  // so the one kept, still paused, is told from a fresh one)
  { name: "toy-tanks", path: "toy-tanks/",
    start: async (p) => { await p.evaluate(() => ToyTanks.start()); await p.evaluate(() => ToyTanks.advance(1700, {})); await p.waitForFunction(() => GameShell.leaveActive(), null, { timeout: 5000 }); await p.evaluate(() => { ToyTanks.st().__begun = true; }); },
    fresh: (p) => p.evaluate(() => { const s = ToyTanks.st(); return ToyTanks.ui() === "run" && !!s && !s.__begun && s.mi === 0 && s.kills === 0 && s.cleared === 0; }),
    menu: (p) => p.evaluate(() => ToyTanks.ui() === "menu" && !document.getElementById("menu").hidden) },
  { name: "crazy-ohio", path: "crazy-ohio/", same: true,
    start: async (p) => { await p.click("#startBtn"); await p.waitForSelector('.gs-pause-btn[aria-disabled="false"]', { timeout: 15000 }); },
    fresh: (p) => p.evaluate(() => !document.getElementById("play").hidden && document.getElementById("vScore").textContent === "0"),
    menu: (p) => p.evaluate(() => !document.getElementById("setup").hidden && document.getElementById("play").hidden) },
  { name: "corner-pocket", path: "corner-pocket/",
    start: async (p) => { await p.click("#startBtn"); await p.waitForFunction(() => __pool.G.phase === "aim", null, { timeout: 15000 }); await p.evaluate(() => __pool.shoot(0, 0.5)); await p.waitForFunction(() => GameShell.leaveActive(), null, { timeout: 5000 }); },
    fresh: (p) => p.evaluate(() => __pool.G.shots === 0 && /^(flip|aim|cpu)$/.test(__pool.G.phase)),
    menu: (p) => p.evaluate(() => __pool.G.phase === "menu" && !document.getElementById("menu").classList.contains("hidden")) },
  { name: "darkroom", path: "darkroom/", asks: true,
    start: (p) => p.evaluate(() => { Darkroom.open("plus"); Darkroom.apply(0, 0, "fill"); }),
    fresh: (p) => p.evaluate(() => { const s = Darkroom.state(); return s.screen === "puzzle" && s.id === "plus" && !/[12]/.test(s.cells) && !s.paused; }),
    menu: (p) => p.evaluate(() => Darkroom.state().screen === "menu") },
  { name: "neon-pinball", path: "neon-pinball/",
    start: (p) => p.evaluate(() => { NeonPinball.start("speedway"); NeonPinball.setScore(100); }),
    fresh: (p) => p.evaluate(() => { const s = NeonPinball.state(); return s.state === "ready" && s.score === 0 && s.ballNum === 1 && document.getElementById("startScreen").classList.contains("hidden"); }),
    menu: (p) => p.evaluate(() => NeonPinball.state().state === "start" && NeonPinball.state().balls.length === 0 && !document.getElementById("startScreen").classList.contains("hidden")) },
  // (every tap pops, and the dial never slips past a notch untapped, as in
  // guard.js: a run can't end on its own while a busy machine's test is
  // slow to send the next press, or to pause)
  { name: "pop-the-lock", path: "pop-the-lock/",
    before: (pg) => lib.injectScript(pg, "games/pop-the-lock/game.js", [["if (d <= tol) pop();", "if (true) pop();"], ["if (traveled > exitTravel + pastArc()) fail(true);", "if (false) fail(true);"]]),
    start: async (p) => { await p.keyboard.press("Space"); await p.waitForFunction(() => document.getElementById("overlay").classList.contains("hidden")); await p.keyboard.press("Space"); await p.waitForFunction(() => document.getElementById("score").textContent !== "0", null, { timeout: 5000 }); },
    fresh: (p) => p.evaluate(() => document.getElementById("overlay").classList.contains("hidden") && document.getElementById("score").textContent === "0"),
    menu: (p) => p.evaluate(() => !document.getElementById("overlay").classList.contains("hidden") && /^PLAY/.test(document.getElementById("play").textContent) && /Tap when the dial/.test(document.getElementById("overlay-msg").textContent)) },
  // a level: Restart deals the same level again, Menu is the level list
  { name: "steamfitter (a level)", path: "steamfitter/",
    start: async (p) => { await p.evaluate(() => { __game.setMode("levels"); __game.loadLevel(2); const g = __game.grid; window.__first = JSON.stringify(g); for (let r = 0; r < g.length; r++) for (let c = 0; c < g[r].length; c++) if (g[r][c].kind === "pipe" && !__game.moves) __game.rotateAt(r, c); }); await p.waitForFunction(() => __game.moves > 0, null, { timeout: 5000 }); },
    fresh: (p) => p.evaluate(() => __game.state === "play" && __game.moves === 0 && __game.curLevel === 2 && JSON.stringify(__game.grid) === window.__first),
    menu: (p) => p.evaluate(() => __game.state === "select" && !document.getElementById("levelSelect").classList.contains("hidden")) },
  // a Panic run: Restart is the run again from level 1; the card has no Menu (the mode bar is on the page)
  { name: "steamfitter (panic)", path: "steamfitter/", acts: ["restart"],
    start: async (p) => { await p.evaluate(() => { __game.setMode("panic"); __game.setQueue(["H", "H", "H", "H", "H"]); }); await p.waitForTimeout(150);
      await p.evaluate(() => { const s = __game.src, d = { E: [0, 1], W: [0, -1], N: [-1, 0], S: [1, 0] }[s.dir] || [0, 1]; __game.place(s.r + d[0], s.c + d[1]); }); await p.waitForFunction(() => GameShell.leaveActive(), null, { timeout: 5000 }); },
    fresh: (p) => p.evaluate(() => __game.state === "play" && __game.mode === "panic" && __game.level === 1 && !__game.grid.some((row) => row.some((c) => c.kind === "pipe"))) },
  { name: "sudoku", path: "sudoku/", acts: ["restart", "menu"], asks: true,
    start: async (p) => { await p.click("#play"); await p.waitForSelector("#board .c.given", { timeout: 20000 }); await p.click("#board .c:not(.given)"); await p.keyboard.press("5"); await p.waitForFunction(() => [...document.querySelectorAll("#board .c:not(.given)")].some((c) => c.textContent.trim()), null, { timeout: 5000 }); },
    fresh: (p) => p.evaluate(() => document.querySelectorAll("#board .c.given").length > 16 && [...document.querySelectorAll("#board .c:not(.given)")].every((c) => !c.textContent.trim()) && !document.querySelector("#field.paused")),
    menu: (p) => p.evaluate(() => !document.getElementById("menu").hidden && document.querySelectorAll("#board .c.given").length > 16) },
  // ---- the board games that had no pause: the card is there for Restart and Menu
  { name: "2048", path: "2048/", acts: ["restart"],
    start: async (p) => { for (const k of ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"]) { await p.keyboard.press(k); await p.waitForTimeout(80); } },
    fresh: (p) => p.evaluate(() => !GameShell.leaveActive() && document.querySelectorAll("#tiles .tile, .tile").length <= 2) },
  { name: "lights-out", path: "lights-out/",
    start: async (p) => { await p.evaluate(() => LightsOut.start("zen")); await p.waitForTimeout(200); await p.evaluate(() => LightsOut.press(0)); },
    fresh: (p) => p.evaluate(() => LightsOut.state() === "play" && LightsOut.moves() === 0),
    menu: (p) => p.evaluate(() => LightsOut.state() === "menu" && !document.getElementById("menu").hidden) },
  // (a hand in play: its bet is what there is to lose)
  { name: "jackblack", path: "jackblack/", quit: "Leave the table?",
    start: async (p) => { await p.evaluate(() => JackBlack.start("classic")); await p.waitForTimeout(150); await p.evaluate(() => JackBlack.stack("T 6 5 T 4 9")); await p.keyboard.press("Enter"); await p.waitForFunction(() => !JackBlack.busy() && JackBlack.table().phase === "play", null, { timeout: 10000 }); },
    fresh: (p) => p.evaluate(() => JackBlack.state() === "table" && JackBlack.table().phase !== "play" && JackBlack.hands() === 0),
    menu: (p) => p.evaluate(() => JackBlack.state() === "menu" && !document.getElementById("menu").hidden) },
  { name: "dots-and-boxes", path: "dots-and-boxes/",
    start: async (p) => { await p.click("#startGame"); await p.waitForTimeout(200); await p.evaluate(() => play("h", 0, 0)); },
    fresh: (p) => p.evaluate(() => !GameShell.leaveActive() && !document.getElementById("modeModal").classList.contains("open")),
    menu: (p) => p.evaluate(() => document.getElementById("modeModal").classList.contains("open")) },
  { name: "tic-tac-toe", path: "tic-tac-toe/",
    start: async (p) => { await p.click("#startGame"); await p.waitForTimeout(200); await p.evaluate(() => __TTT_TEST__.humanMove(0)); },
    fresh: (p) => p.evaluate(() => !GameShell.leaveActive() && !document.getElementById("modeModal").classList.contains("open") && __TTT_TEST__.board.every((c) => !c)),
    menu: (p) => p.evaluate(() => document.getElementById("modeModal").classList.contains("open")) },
  { name: "link-many", path: "link-many/",
    start: async (p) => { await p.click("#startGame"); await p.waitForFunction(() => !__game.busy, null, { timeout: 8000 }); await p.evaluate(() => __game.humanMove(3)); },
    fresh: (p) => p.evaluate(() => !GameShell.leaveActive() && !document.getElementById("modeModal").classList.contains("open") && __game.board.every((row) => row.every((c) => !c))),
    menu: (p) => p.evaluate(() => document.getElementById("modeModal").classList.contains("open")) },
  { name: "salvo", path: "salvo/", acts: ["restart"],
    start: async (p) => { await p.keyboard.press("a"); await p.keyboard.press("Enter"); await p.waitForTimeout(300); await p.click("#enemyGrid .cell"); await p.waitForFunction(() => GameShell.leaveActive(), null, { timeout: 5000 }); },
    fresh: (p) => p.evaluate(() => !GameShell.leaveActive() && document.getElementById("enemyCol").hidden && document.getElementById("placeControls").style.display === "flex") },
  // (the cards are the mouse's; P is the pause key there, Pass being S)
  { name: "yi", path: "yi/",
    start: async (p) => { await p.click("#startBtn"); await p.waitForTimeout(300); await p.evaluate(() => { drawCards(1, 1); G.acted = true; }); },
    fresh: (p) => p.evaluate(() => !!G && !G.over && !G.acted && getComputedStyle(document.getElementById("setup")).display === "none"),
    menu: (p) => p.evaluate(() => G === null && getComputedStyle(document.getElementById("setup")).display !== "none") },
  { name: "logicgate", path: "logicgate/", acts: ["restart"],
    start: async (p) => { await p.click('.mode-btn[data-mode="inputs"]'); await p.waitForTimeout(150); await p.click(".input.toggle"); await p.waitForFunction(() => GameShell.leaveActive(), null, { timeout: 5000 }); },
    fresh: (p) => p.evaluate(() => !GameShell.leaveActive()) },
  { name: "tile-maze", path: "tile-maze/", acts: ["restart"],
    start: async (p) => { for (const k of ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"]) { if (await p.evaluate(() => GameShell.leaveActive())) break; await p.keyboard.press(k); await p.waitForTimeout(250); } },
    fresh: (p) => p.evaluate(() => !GameShell.leaveActive()) },
  // (Chess: a local game with a move made; the 3-player board likewise)
  { name: "chess", path: "chess/",
    start: async (p) => { await p.click('#menu .modebtn[data-mode="2"]'); await p.click("#setup2Start"); await p.waitForTimeout(200); await p.click('.sq[data-i="52"]'); await p.click('.sq[data-i="36"]'); },
    fresh: (p) => p.evaluate(() => !GameShell.leaveActive() && !document.getElementById("menu").classList.contains("show") && document.querySelectorAll("#board .pc").length === 32),
    menu: (p) => p.evaluate(() => document.getElementById("menu").classList.contains("show")) },
  { name: "chess three", path: "chess/three.html",
    start: async (p) => { await p.click("#menu .modebtn"); await p.waitForTimeout(200);
      await p.evaluate(() => { for (const c of document.querySelectorAll("polygon[data-c]")) { c.dispatchEvent(new MouseEvent("click", { bubbles: true })); if (document.querySelector("circle.hint")) break; } });
      await p.evaluate(() => document.querySelector("circle.hint").dispatchEvent(new MouseEvent("click", { bubbles: true }))); await p.waitForTimeout(200); },
    fresh: (p) => p.evaluate(() => !GameShell.leaveActive() && !document.getElementById("menu").classList.contains("show") && document.querySelectorAll("text.glyph").length === 48),
    menu: (p) => p.evaluate(() => document.getElementById("menu").classList.contains("show")) },
  // (the timing tests and Speedle: Click Tap pauses before a run's first
  // click, Reaction in a standoff or between duels, Stopwatch waiting on
  // START, never mid-attempt: see below. Speedle's letters are its guesses, so
  // its pause has no key)
  { name: "click-tap", path: "click-tap/",
    start: async (p) => { await p.click("#startBtn"); await p.waitForTimeout(200); },
    fresh: (p) => p.evaluate(() => !document.getElementById("play").hidden && document.getElementById("vClicks").textContent === "0"),
    menu: (p) => p.evaluate(() => !document.getElementById("setup").hidden) },
  { name: "reaction", path: "reaction/",
    start: async (p) => { await p.click("#btn-start"); await p.waitForTimeout(200); },
    fresh: (p) => p.evaluate(() => document.getElementById("attempt").textContent === "1/10" && !document.getElementById("overlay").classList.contains("show")),
    menu: (p) => p.evaluate(() => document.getElementById("overlay").classList.contains("show") && !!document.getElementById("btn-start")) },
  { name: "stopwatch", path: "stopwatch/",
    start: async (p) => { await p.click("#card-inner .btn"); await p.waitForTimeout(200); },
    fresh: (p) => p.evaluate(() => document.getElementById("round").textContent === "1" && document.getElementById("btn").textContent === "START" && !document.getElementById("overlay-card").classList.contains("show")),
    menu: (p) => p.evaluate(() => document.getElementById("overlay-card").classList.contains("show") && !!document.querySelector("#card-inner .modepick")) },
  { name: "speedle", path: "speedle/", asks: true,
    start: async (p) => { await p.click("#m-sprint"); await p.waitForTimeout(200); await p.keyboard.type("ab"); },
    fresh: (p) => p.evaluate(() => !document.getElementById("overlay").classList.contains("show") && !document.querySelector(".tile.filled")),
    menu: (p) => p.evaluate(() => !!document.getElementById("m-sprint")) },
  // ---- the games that draw their own pause screen: the two as a row over it
  { name: "road-bird", path: "road-bird/", row: true,
    start: async (p) => { await p.keyboard.press("2"); await p.keyboard.press("Enter"); await p.waitForTimeout(300); await p.keyboard.press("ArrowUp"); await p.waitForFunction(() => GameShell.leaveActive(), null, { timeout: 5000 }); },
    fresh: (p) => p.evaluate(() => __game.state === "playing" && __game.score === 0 && __game.mode === "cars"),
    menu: (p) => p.evaluate(() => __game.state === "menu") },
  // (the bird kept safe all the while: with no one flapping it falls, and on a
  // busy machine it crashed before the card's steps were done)
  { name: "flappy-world", path: "flappy-world/", row: true, same: true,
    start: async (p) => {
      await p.evaluate(() => Object.defineProperty(game, "invincibleTime", { configurable: true, get: () => 1e9, set: () => {} }));
      await p.keyboard.press("Space"); await p.waitForFunction(() => game.gameState === "PLAYING", null, { timeout: 8000 });
    },
    fresh: (p) => p.evaluate(() => /^(PLAYING|PAUSED)$/.test(game.gameState) && game.score === 0),
    menu: (p) => p.evaluate(() => game.gameState === "MENU") },
  { name: "poodle-jump", path: "poodle-jump/", row: true,
    start: async (p) => { await p.evaluate(() => __game.start()); await p.waitForTimeout(150); await p.evaluate(() => { __game.bestY -= 1000; }); await p.waitForFunction(() => GameShell.leaveActive(), null, { timeout: 5000 }); },
    fresh: (p) => p.evaluate(() => __game.state === "play" && __game.score < 60 && !__game.paused),   // (the climb as started: 100 up; a fresh one is a hop or two in)
    menu: (p) => p.evaluate(() => __game.state === "start") },
];


module.exports = async ({ browser, base, check, lib }) => {
  const ctx = await lib.newContext(browser);
  // (the card, or the row of Restart and Menu over a game's own pause screen)
  const cardUp = (p) => p.evaluate(() => [".gs-pause:not(.gs-dialog)", ".gs-pause-more"].some((s) => { const c = document.querySelector(s); return !!c && !c.hidden; }));
  const dialog = (p) => p.evaluate(() => { const d = document.querySelector(".gs-dialog h2"); return d ? d.textContent : null; });
  const gone = (p) => p.waitForFunction(() => !document.querySelector(".gs-dialog"), null, { timeout: 5000 }).catch(() => {});
  const active = (p) => p.evaluate(() => GameShell.leaveActive());
  const noFlip = (pg) => pg.addInitScript(() => { Object.defineProperty(window, "coinFlip", { configurable: true, get: () => (o, cb) => cb("you"), set: () => {} }); });
  // paused by the ⏸ corner button, once the game lets it (a countdown or a deal may come first)
  // (tried until it takes: the button's dimming is redrawn four times a
  // second, so it can read live while the CPU has just begun its turn)
  const pause = async (p, g) => {
    for (let t = 0; t < 40 && !(await cardUp(p)); t++) {
      if (g.pause) await g.pause(p);
      else {
        await p.waitForSelector('.gs-pause-btn[aria-disabled="false"]', { timeout: 15000 }).catch(() => {});
        await p.click(".gs-pause-btn", { force: true }).catch(() => {});
      }
      await p.waitForFunction(() => [".gs-pause:not(.gs-dialog)", ".gs-pause-more"].some((s) => { const c = document.querySelector(s); return !!c && !c.hidden; }), null, { timeout: 400 }).catch(() => {});
    }
  };

  const GAMES = table(lib);
  const only = (process.env.ONLY || "").split(",").filter(Boolean);
  for (const g of GAMES) {
    if (only.length && !only.some((o) => g.name.startsWith(o))) continue;
    const p = await lib.open(ctx, base, "games/" + g.path, { before: async (pg) => { await noFlip(pg); if (g.before) await g.before(pg); } });
    const want = (g.acts || ["restart", "menu"]).map((a) => a + ":" + (a === "restart" ? "R" : "⌫"));
    // Restart: by R, or by its button where R is the game's own letter
    const restart = () => p.keyboard.press("r");
    let step = "start";
    try {
      await g.start(p);
      const lose = await active(p);
      step = "pause"; await pause(p, g);
      const card = await p.evaluate((row) => {
        const c = document.querySelector(row ? ".gs-pause-more" : ".gs-pause:not(.gs-dialog)");
        // each button's lettering against what is behind it (its own fill, or
        // the card's where it has none): the ones too faint to read
        const rgb = (s) => { const m = /rgba?\(([^)]+)\)/.exec(s || ""); if (!m) return null; const v = m[1].split(",").map(Number); return { r: v[0], g: v[1], b: v[2], a: v[3] === undefined ? 1 : v[3] }; };
        const lum = (c) => { const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
        const faint = [];
        if (c) for (const b of c.querySelectorAll("button")) {
          if (b.hidden) continue;
          let back = null, flat = true;
          for (let n = b; n && n !== document.documentElement && !back; n = n.parentElement) {
            const cs = getComputedStyle(n), bg = rgb(cs.backgroundColor);
            if (cs.backgroundImage !== "none") flat = false;          // (a gradient or a picture: not measured)
            else if (bg && bg.a > 0.5) back = bg;
            if (n === c && row) break;
          }
          const ink = rgb(getComputedStyle(b).color);
          if (!flat || !back || !ink) continue;
          const a = lum(ink), z = lum(back), ratio = (Math.max(a, z) + 0.05) / (Math.min(a, z) + 0.05);
          if (ratio < 3) faint.push(b.textContent.trim().slice(0, 12) + " " + ratio.toFixed(1));
        }
        return { up: !!c && !c.hidden, faint, resume: row ? "Resume (the game's own)" : c ? (c.querySelector("button") || {}).textContent : null,
          acts: c ? [...c.querySelectorAll("[data-gs-act]")].filter((b) => !b.hidden).map((b) => b.getAttribute("data-gs-act") + ":" + ((b.querySelector("kbd") || {}).textContent || "")) : [] };
      }, !!g.row);
      check(g.name + ": paused, " + (g.row ? "its own pause screen has under it" : "the card offers Resume, wearing its key") + want.map((w) => (/^restart/.test(w) ? ", Restart (R)" : ", Menu (⌫)")).join(""),
        card.up && /Resume/.test(card.resume || "") && (g.row || /Resume \S/.test(card.resume || "")) && card.acts.join() === want.join(), card);
      check(g.name + ": the lettering on its buttons can be read (3 to 1 against what is behind it)", card.faint.length === 0, card.faint);

      if (want.some((w) => /^restart/.test(w))) {
        step = "restart";
        await restart(); await p.waitForTimeout(150);
        const asked = await dialog(p);
        let kept = null;
        if (asked) {
          await p.keyboard.press("x"); await gone(p);
          kept = { card: await cardUp(p), dialog: await dialog(p), fresh: await g.fresh(p) };
          await restart(); await p.waitForSelector(".gs-dialog", { timeout: 3000 }).catch(() => {});
          await p.keyboard.press("Enter"); await gone(p);
        }
        await p.waitForTimeout(g.settle || 250);
        const after = { card: await cardUp(p), fresh: await g.fresh(p) };
        const asksRight = lose || g.asks ? asked === (g.ask || "Start over?") && kept.card && kept.dialog === null && (g.same || !kept.fresh) : asked === null;
        check(g.name + ": Restart " + (lose || g.asks ? "asks first (any other key keeps the game, still paused), then" : "(nothing to lose yet)") + " starts the same game over, un-paused",
          asksRight && !after.card && after.fresh, { lose, asked, kept, after });
      }

      if (want.some((w) => /^menu/.test(w))) {
        step = "menu";
        if (g.again) await g.again(p);
        if (!(await cardUp(p))) await pause(p, g);
        const up = await cardUp(p);
        await p.keyboard.press("Backspace"); await p.waitForTimeout(150);
        const asked = await dialog(p);
        if (asked) { await p.keyboard.press("Enter"); await gone(p); }
        await p.waitForTimeout(g.settle || 250);
        if (!g.pause) await p.waitForSelector('.gs-pause-btn[aria-disabled="true"]', { timeout: 3000 }).catch(() => {});
        const m = { up, asked, card: await cardUp(p), menu: await g.menu(p), dim: g.pause ? "true" : await p.evaluate(() => document.querySelector(".gs-pause-btn").getAttribute("aria-disabled")) };
        check(g.name + ": Menu goes back to the game's own menu, nothing left paused (the ⏸ button dims there)",
          m.up && (m.asked === null || m.asked === (g.quit || "Quit this game?")) && !m.card && m.menu && m.dim === "true", m);
        // a game started from that menu plays, and pauses, as the first did
        step = "start again";
        await g.start(p);
        await pause(p, g);
        const again = await cardUp(p);
        check(g.name + ": a game started from that menu plays and pauses again", again, again);
      }
    } catch (e) {
      check(g.name + ": the card's steps ran to the end", false, step + ": " + String(e && e.message || e).split("\n")[0]);
    }
    check(g.name + ": no page errors", p.errs.length === 0, p.errs);
    await p.close();
  }

  // ---- every game page has the ⏸ button in its corner row, as it has the
  // Games link, sound and Visual FX (the level editors aside: nothing in them
  // to pause)
  {
    const EDITORS = ["dead-end/editor.html", "potting-shed/editor.html", "slither/editor.html", "tile-maze/editor.html", "toy-tanks/editor.html"];
    const missing = [];
    for (const g of lib.gamePages()) {
      if (EDITORS.includes(g)) continue;
      const p = await lib.open(ctx, base, "games/" + g, { settle: 150 });
      if (!(await p.evaluate(() => !!document.querySelector(".gs-pause-btn")))) missing.push(g);
      await p.close();
    }
    check("every game page has the ⏸ button in its corner row (the level editors aside)", missing.length === 0, missing);
  }

  // ---- the games with a pause screen of their own: the ⏸ corner button
  // opens it, with Resume, Restart and Menu on it, and shuts it again
  {
    const hiddenCls = (id) => (p) => p.evaluate((id) => !document.getElementById(id).classList.contains("hidden"), id);
    const OWN = [
      { name: "demolition-row", path: "demolition-row/", start: (p) => p.click("#play-btn"), up: hiddenCls("pause"), btns: ["#pause-resume", "#pause-restart", "#pause-menu"] },
      { name: "slither", path: "slither/", start: (p) => p.click("#play-btn"), up: hiddenCls("pause"), btns: ["#pause-resume", "#pause-restart", "#pause-menu"] },
      { name: "slither, the Labyrinth", path: "slither/", up: hiddenCls("pause"), btns: ["#pause-resume", "#pause-restart", "#pause-menu"],
        start: async (p) => { await p.click('[data-mode="lab"]'); await p.waitForTimeout(400);
          await p.evaluate(() => { const d = [...document.querySelectorAll("details.lab-runs")].find((x) => /Fire Eggs/.test(x.textContent)); d.open = true; [...d.querySelectorAll("button")].find((x) => /^🥚/.test(x.textContent)).click(); });
          await p.waitForTimeout(900); } },
      // (Sunset Slice: with keys only the picked mode's box shows, so its Calm is clicked by script)
      { name: "sunset-slice", path: "sunset-slice/", start: (p) => p.evaluate(() => document.querySelector('.modes button[data-mode="calm"]').click()), up: (p) => p.evaluate(() => !document.getElementById("pause").hidden), btns: ["#resume", "#restart", "#quit"] },
      { name: "spacer", path: "spacer/", start: async (p) => { await p.keyboard.press("Enter"); await p.waitForFunction(() => window.game.mode === "playing", null, { timeout: 30000 }).catch(() => {}); },
        up: (p) => p.evaluate(() => window.game.mode === "paused"), btns: [] },
      { name: "24", path: "24/", start: async (p) => { await p.keyboard.press("1"); await p.keyboard.press("Enter"); },
        up: (p) => p.evaluate(() => TwentyFour.state().screen === "paused"), btns: [] },
    ];
    for (const g of OWN) {
      const p = await lib.open(ctx, base, "games/" + g.path);
      let r = null;
      try {
        await g.start(p); await p.waitForTimeout(400);
        await p.waitForSelector('.gs-pause-btn[aria-disabled="false"]', { timeout: 15000 }).catch(() => {});
        await p.click(".gs-pause-btn", { force: true }); await p.waitForTimeout(200);
        const up = await g.up(p), label = await p.evaluate(() => document.querySelector(".gs-pause-btn").textContent);
        const btns = await p.evaluate((sels) => sels.map((s) => { const b = document.querySelector(s); return !!b && b.getClientRects().length > 0; }), g.btns);
        await p.click(".gs-pause-btn", { force: true }); await p.waitForTimeout(200);
        r = { up, label, btns, after: await g.up(p) };
      } catch (e) { r = { err: String(e && e.message || e).split("\n")[0] }; }
      check(g.name + ": the ⏸ corner button opens its own pause screen" + (g.btns.length ? " (Resume, Restart and Menu on it)" : "") + " and shuts it again",
        !!r && r.up && /Resume/.test(r.label) && r.btns.every(Boolean) && !r.after, r);
      check(g.name + " (corner pause): no page errors", p.errs.length === 0, p.errs);
      await p.close();
    }
  }

  // ---- the games with no letter to spare pause on \ (beside the [ and ] of
  // sound and Visual FX), from their typing box too: \ pauses and isn't
  // typed, \ again resumes, and the ⏸ button names it (Departures has its
  // own check)
  {
    const SLASH = ["lanterns", "typetwo", "speedle", "patchword", "fish-a-fish"];
    for (const g of GAMES.filter((x) => SLASH.includes(x.name))) {
      const p = await lib.open(ctx, base, "games/" + g.path, { before: async (pg) => { await noFlip(pg); if (g.before) await g.before(pg); } });
      let r = null;
      try {
        await g.start(p); await p.waitForTimeout(300);
        await p.waitForSelector('.gs-pause-btn[aria-disabled="false"]', { timeout: 15000 }).catch(() => {});
        await p.evaluate(() => { const b = document.querySelector("[data-game-input]"); if (b && !b.disabled) b.focus(); });
        await p.keyboard.press("\\"); await p.waitForTimeout(150);
        const paused = await cardUp(p);
        const typed = await p.evaluate(() => { const b = document.querySelector("[data-game-input]"); return b ? b.value : ""; });
        const label = await p.evaluate(() => document.querySelector(".gs-pause-btn").getAttribute("aria-label") || "");
        await p.keyboard.press("\\"); await p.waitForTimeout(150);
        r = { paused, typed, label, resumed: !(await cardUp(p)) };
      } catch (e) { r = { err: String(e && e.message || e).split("\n")[0] }; }
      check(g.name + ": \\ pauses (from its typing box too, and isn't typed), \\ again resumes, and the ⏸ button names it",
        !!r && r.paused && !(r.typed || "").includes("\\") && r.label.includes("(\\)") && r.resumed, r);
      check(g.name + " (\\ pause): no page errors", p.errs.length === 0, p.errs);
      await p.close();
    }
    // Demolition Row's own pause screen
    const p = await lib.open(ctx, base, "games/demolition-row/");
    const up = () => p.evaluate(() => !document.getElementById("pause").classList.contains("hidden"));
    await p.click("#play-btn"); await p.waitForTimeout(400);
    await p.keyboard.press("\\"); await p.waitForTimeout(150);
    const paused = await up();
    const caps = await p.evaluate(() => ({ btn: document.querySelector(".gs-pause-btn").getAttribute("aria-label") || "" }));
    await p.keyboard.press("\\"); await p.waitForTimeout(150);
    const resumed = !(await up());
    check("demolition-row: \\ opens its own pause screen and \\ again resumes (as its Resume's Space or Enter does); the ⏸ button names it",
      paused && resumed && caps.btn.includes("(\\)"), { paused, resumed, caps });
    check("demolition-row (\\ pause): no page errors", p.errs.length === 0, p.errs);
    await p.close();
  }

  // ---- the timing tests pause between attempts and never during one: a
  // pause mid-attempt would be a free do-over, or a rest
  {
    const dim = (p) => p.evaluate(() => document.querySelector(".gs-pause-btn").getAttribute("aria-disabled"));
    // Stopwatch: live waiting on START; through a sweep dimmed, and P does nothing
    let p = await lib.open(ctx, base, "games/stopwatch/");
    await p.click("#card-inner .btn"); await p.waitForTimeout(200);
    const swReady = await dim(p);
    await p.keyboard.press("Space");
    // (the button redraws its dimming four times a second)
    await p.waitForFunction(() => document.querySelector(".gs-pause-btn").getAttribute("aria-disabled") === "true", null, { timeout: 2000 }).catch(() => {});
    const swSweep = await dim(p), swKey = await lib.fireKey(p, { key: "p" }), swCard = await cardUp(p);
    check("stopwatch: ⏸ live waiting on START; through a sweep it's dimmed and P does nothing",
      swReady === "false" && swSweep === "true" && !swKey && !swCard, { swReady, swSweep, swKey, swCard });
    await p.close();
    // Reaction: a pause in the standoff calls the duel off (nothing scored, no
    // DRAW under the card) and the resume starts it over; once DRAW! is called
    // the button is dimmed
    p = await lib.open(ctx, base, "games/reaction/");
    await p.click("#btn-start");
    await p.waitForFunction(() => document.querySelector(".gs-pause-btn").getAttribute("aria-disabled") === "false", null, { timeout: 2000 }).catch(() => {});
    const rStand = await dim(p), rT0 = await p.evaluate(() => document.getElementById("times").textContent);
    await p.click(".gs-pause-btn"); await p.waitForTimeout(150);
    const rCard = await cardUp(p);
    await p.waitForTimeout(2500);
    const rHeld = await p.evaluate(() => ({ cls: document.getElementById("panel").className, attempt: document.getElementById("attempt").textContent, times: document.getElementById("times").textContent }));
    await p.keyboard.press("p"); await p.waitForTimeout(150);
    const rBack = await p.evaluate(() => ({ cls: document.getElementById("panel").className, attempt: document.getElementById("attempt").textContent }));
    // (DRAW! stands for a second: caught in the page, the button watched each
    // frame and P fired the moment it dims, as a busy machine's trips to the
    // page could outlast the window)
    const { rDraw, rKey, rDrawCard } = await p.evaluate(() => new Promise((res) => {
      const panel = document.getElementById("panel"), btn = document.querySelector(".gs-pause-btn");
      const card = () => [".gs-pause:not(.gs-dialog)", ".gs-pause-more"].some((s) => { const c = document.querySelector(s); return !!c && !c.hidden; });
      let seen = false;
      (function look() {
        const go = /\bgo\b/.test(panel.className);
        if (go) seen = true;
        if (go && btn.getAttribute("aria-disabled") === "true") {
          const e = new KeyboardEvent("keydown", { key: "p", bubbles: true, cancelable: true });
          (document.activeElement && document.activeElement !== document.body ? document.activeElement : document.body).dispatchEvent(e);
          // (the card looked for a moment later, on the page's clock: a card
          // that came up a tick late would still be caught)
          return setTimeout(() => res({ rDraw: "true", rKey: e.defaultPrevented, rDrawCard: card() }), 200);
        }
        if (seen && !go) return res({ rDraw: btn.getAttribute("aria-disabled"), rKey: null, rDrawCard: card() });
        requestAnimationFrame(look);
      })();
      setTimeout(() => res({ rDraw: "timeout", rKey: null, rDrawCard: card() }), 20000);
    }));
    check("reaction: ⏸ live in the standoff: paused, the duel is called off (no DRAW!, nothing scored) and the resume starts it over; once DRAW! is called it's dimmed and P does nothing",
      rStand === "false" && rCard && /wait/.test(rHeld.cls) && rHeld.attempt === "1/10" && rHeld.times === rT0 && /wait/.test(rBack.cls) && rBack.attempt === "1/10" && rDraw === "true" && !rKey && !rDrawCard,
      { rStand, rCard, rHeld, rBack, rDraw, rKey, rDrawCard });
    await p.close();
    // Click Tap: live before the first click; once clicking starts, dimmed
    p = await lib.open(ctx, base, "games/click-tap/");
    await p.click("#startBtn"); await p.waitForTimeout(150);
    const cReady = await dim(p);
    await p.click("#pad");
    await p.waitForFunction(() => document.querySelector(".gs-pause-btn").getAttribute("aria-disabled") === "true", null, { timeout: 2000 }).catch(() => {});
    const cRun = await dim(p), cKey = await lib.fireKey(p, { key: "p" }), cCard = await cardUp(p);
    check("click-tap: ⏸ live before the first click; once a run is going it's dimmed and P does nothing", cReady === "false" && cRun === "true" && !cKey && !cCard, { cReady, cRun, cKey, cCard });
    await p.close();
  }

  await ctx.close();
};
// (the table, for a tool that wants to drive the same games: a picture of every card, say)
module.exports.table = table;
