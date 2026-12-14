# _dev: tests and tools for the games

Not part of the site: Jekyll skips folders that start with `_`, so nothing here
is published.

## Browser tests

Headless Chromium (Playwright) against the games, served from this repo by a
small built-in server: nothing else needs to be running.

```sh
cd _dev
npm run setup        # once: installs Playwright and its Chromium
npm test             # every suite
npm test -- passport typing   # just some suites
VERBOSE=1 npm test   # print passing checks too
JOBS=1 npm test      # one suite at a time (the default runs 4 at once)
RETRY=0 npm test     # don't re-run a failed suite on its own
```

Suites run side by side, longest first, with at most half of them the long
page-sweeping ones (`shortcuts`, `leave`, `guard`, `fx`, …);
each suite's lines print together when it finishes. A suite that fails is run
once more on its own at the end. If it passes then, the summary lists it as
"passed only when run on their own": a check that's sensitive to load, worth
making sturdier, but not a bug in the game.

If the browser itself goes down partway (a crashed page can take the whole of
Chromium with it), the runner starts a new one, up to three times, and the
suites that were on the old one when it went down run again at the end on
their own, even with `JOBS=1` or `RETRY=0`. The summary says how many times
it happened and which suites it cut off.

A full run takes about fifteen minutes that way (2,733 checks in 12 minutes
when this was written). One suite at a time (`JOBS=1`) takes about twice as
long, more on a busy machine, and proves nothing more: the second run on its
own is what tells load from a bug.

| Suite | Covers |
| --- | --- |
| `shortcuts` | Every game page: sound / Visual FX keys (M / V, and `[` / `]` everywhere), keycap labels, corner buttons not overlapping on desktop or phone, the row sharing the ← Games link's top and height and holding still when a button is pressed (on / off, Pause / Resume), the Home keycap on the middle of the ← Games link, no page errors |
| `modes` | Mode and setup screens (`GameShell.menuKeys`): each option's key presses its button and shows on it as a keycap, Enter starts, rows that come and go, sub-menus, keys that ask before throwing a game away, text fields keeping their typing, keycaps hidden on touch |
| `leave` | Home / Esc / ← Games leave for the games page, asking first mid-game: in "Leave this game?" only Esc again leaves (an Esc held down doesn't), and any other key, Enter among them, keeps playing (the button says so), so a reflex Enter in a game that plays with it never leaves (a game's own "Quit this game?" and "Start over?" boxes go on Enter, Esc backing out); after Leave the box stays up until the page has gone; end screens send Esc out and Backspace to the game's menu |
| `start-keys` | Space or Enter: on a start screen, and on the cards that say play again, either key goes on and both are shown, in every game where Space has no other job (`GameShell.menuKeys`' `space`); the games where it has one keep Enter alone, listed there with the job |
| `fit` | Phones (320 / 360 / 390 px wide): no page is wider than the screen, a menu's heading starts below the corner buttons, a stat row or a board shares the width there is, and the hint in an empty answer box shows whole |
| `typing` | Typing games keep their letters; `[` / `]` still work, also from the game's own typing box |
| `pause` | P pauses consistently and Esc never does, in any game (it's the way out, asking first mid-game); where no letter is free (the typing games, Fish-a-Fish, Demolition Row) the ⏸ button is the pause and Enter on its card resumes (Metazac and Passport pause on P); paused games ignore play input; the shared pause only claims its key when it pauses something; Demolition Row's menu after quitting |
| `pause-card` | The pause in every game: the ⏸ button on every game page (the level editors aside), opening the game's own pause screen where it has one; the timing tests (Stopwatch, Reaction, Click Tap) pausing between attempts and never during one; and Restart and Menu on the pause card: the card's buttons and their keys (Resume the pause key or Enter, Restart R, Menu Backspace; where the pause has no key, Restart and Menu always ask first, so a letter typed at the card can't throw the game away), lettering that can be read, Restart asking first with a game to lose and starting the same game over, Menu going back to the game's own menu, and a game started from there pausing again. Its table of games (how to start each, how to tell a fresh one) is exported for tools |
| `hub` | The games page: Enter is the random game and Esc is reset all high scores, each key shown on its button (not on a touch-only device); Enter on a game's card still opens that game; in the reset box only Enter resets and any other key cancels, clearing nothing |
| `passport` | Passport's keys: S to share, M / V, Esc back, typed mode |
| `modifiers` | Ctrl / Cmd / Alt shortcuts reach the browser instead of the game |
| `touch` | Keycaps on games' own buttons hide on touch-only devices; hint text and canvas hints (`.gs-keys` / `.gs-touch`, `GameShell.touchOnly()`, drawKeys' `touch`) swap keys for touch wording |
| `steamfitter` | All levels solvable and scrambled; Puzzle boards; tee / junction / crossover water paths; the editor's tools |
| `<game>` (`chess`, `slither`, `tile-maze`, …) | One suite per game for its own bugs once fixed: each check failed on the old code, so it guards that fix |

Some suites add test hooks by serving a game's script with a few lines
appended (`lib.injectScript`), so the shipped files carry no test-only code.

Checks have to hold up on a busy machine, where frames come late and a few
round trips can outlast a short cue. Don't read a cue after a fixed wait.
Instead, poll for it (`waitForFunction`), catch it as it happens (a
MutationObserver or an `animationstart` listener set up before the action), or
wait on the page's own clock (`setTimeout` inside `p.evaluate`, which ends after
the game's earlier, shorter timers). Where a check times a page's timers
against each other, Playwright's fake clock (`p.clock.install()`, then
`pauseAt` and `runFor`) puts every timer at its exact moment however busy the
machine; the clock is the whole context's, so use it where the context has no
other page (as fx.js's coin flip does). Count frames rather than milliseconds. Use
`lib.leftBy(p, n)` for a trip to the games page. Do steps that must land inside
a short window in one `p.evaluate`. To try a suite under load, use
`tools/run-slowed.js` (below).

A busy machine shows in three ways, and the CPU slowdown only gives the
first: long frames (the page's own work is slow); frames that come late while
the page is idle (a press is still waiting for the next frame when a fixed
wait ends); and a test process that stalls between two steps while the game
plays on. So: a game that steps its own clock a frame at a time, with a cap
(Spacer's 0.05 s), falls behind the page's clock on long frames, so wait on
the game's clock (`game.time`), not on a `setTimeout`. A run that can end by
itself (an unflapped bird, a dial slipping past its notch) is kept going by
the page where the check isn't about the ending. Something timed by play (a
"+N", a mark that lasts half a second) is set off, timed and read by the page
in one `p.evaluate`, frame by frame, or on a clock the test steps (STEPPED in
abyss.js, cues.js and fx.js).

## Tools

- `tools/run-slowed.js`: runs suites with each page's CPU slowed (4x by
  default; `RATE=6`, `OUT=results.json`), one at a time, to find checks that
  only pass on an idle machine: `node tools/run-slowed.js` for all, or name some.
- `tools/steamfitter-junction-levels.js`: generates Steamfitter's junction
  levels (31 to 36). Seeded, so it reprints the same six levels; see the comment
  at its top.
- `tools/logicgate-split-levels.js`: writes LogicGate's split levels
  (`games/logicgate/levels-split.js`), seeded the same way.

The games' own build and check scripts live here too, so the site doesn't
serve them. Each runs from the repo's root and reads (or writes) its game's
files in `games/`; the comment at the top of each says more.

- `tools/24-build-puzzles.js`: rebuilds 24's puzzle pools
  (`games/24/puzzles.js`); `--check` compares without writing.
- `tools/chess-openings-build.js`: builds the named openings the 2-player
  Chess log knows (`games/chess/openings.js`) from the lichess-org
  chess-openings list (CC0, fetched from a pinned commit, or `--from DIR`
  with its `a.tsv` to `e.tsv`); every line is played through by
  `games/chess/engine.js` and must be legal move by move; `--check` reports
  without writing.
- `tools/darkroom-check-puzzles.js`: proves every Darkroom picture can be
  solved without guessing (one id, or `--daily` for a year of dailies).
- `tools/lanterns-build-data.js`: builds Lanterns' word list
  (`games/lanterns/data.js`) from the HSK dataset (a `complete.json` you
  download) and `tools/lanterns-curated.js`, the hand-checked words.
- `tools/patchword-build-words.js`: builds Patchword's word list
  (`games/patchword/words.js`) from ENABLE and 12dicts' `3of6game.txt`
  (both public domain, downloaded first; the comment at its top says where
  from), with the everyday words marked and the words kept out of it;
  `--check` compares without writing.
- `tools/orbits-check.js`: proves every Orbits chart can be charted. A sweep
  of pushes on the keys' half steps finds, for each chart, the push with the
  widest margin (every push within three tenths of it charts too, so the
  half steps can't jump the patch) whose dotted line ends by its own length
  or at its first swing past a sun, checks that the opening push charts
  nothing, and prints a SOLUTIONS array for `tests/orbits.js` (a chart
  number for one chart; `--check` tests the stored pushes instead).
- `tools/buzz-wire-check.js`: proves every Buzz Wire level can be played,
  with the game's own sums (`games/buzz-wire/course.js`): the channel stays
  on the board and never comes near enough to itself for a ring to slip
  across, every ticket fits, no obstacle reaches the post, and a search over
  (where the ring is, the beat, the tickets taken) finds a whole lap
  forwards with every ticket, back across the post, at no more than 400
  units a second with 3 units to spare all round. Level numbers to check
  only some; exits 1 if any fails.
- `tools/slither-verify.js`: proves every Slither Labyrinth level can be
  finished in time (a level number, `--route`, `--bot`).
- `tools/tile-maze-verify.js`, `tile-maze-sortlevels.js`, `tile-maze-gen.js`
  (with `tile-maze-analyze.js`, their difficulty score): prove Tile Maze's
  levels solvable, re-sort `games/tile-maze/levels.js` by difficulty (it
  rewrites the file), and generate new candidate levels.
