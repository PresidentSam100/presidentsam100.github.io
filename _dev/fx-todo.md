# Visual FX: what's still open

The ✨ Visual FX switch (`games/motion-toggle.js`; `RM_ON()` is true when it's
off) is about **motion, not detail**. FX on is the best version: extra motion
such as trails, richer animation, particles and juice. FX off keeps the same
art and static detail, with calmer motion: brief simple motion or none, no
loops, no shake or flashing. Every game-state cue shows in both modes.

Done: phase 1 (one shared switch, `html.fx-on` / `html.fx-off`), 2a (strobes
and flashes with FX off), 2b (cues that vanished with FX off; covered by
`tests/cues.js`) and 2c (art that vanished with FX off, and loops that kept
running; covered by `tests/fx-more.js`). With FX off, Abyss keeps its block
glow and its sea, Fish-a-Fish its shimmer, Ping and Steamfitter their glow,
Klondike its snow, Lights Out its chaser lights and Hash its hover shadow, all
held still. Klondike's sky follows the switch the moment it flips. Typetwo's
keystroke sparks and jump, Sunset Slice's menu, Pop the Lock's bursts and
Fish-a-Fish's spray all stop; a miss in Pop the Lock is marked by a still ring.
The rest of the 2c list was already fixed (the bug sweep, 2b487ff, and the
Poodle Jump round).

Add a check for any new FX work to `tests/fx.js`, `tests/fx-more.js` or
`tests/cues.js`.

## 3: more motion with FX on (pick games; keep each change small)

Done (checked in `tests/fx.js`):

- Passport. The postcard drops in, a denial jolts it and the wrong answer,
  the stamp spreads ink, its copy inks onto the page, the count bumps, and
  the cards rise in.
- Poodle Jump. Each landing squashes the poodle and kicks up pencil dust, the
  platform gives under it, it stretches with its speed, and a launch faster
  than a normal jump trails speed lines.
- 2048\. The keys ease into place and land with a squash along their slide, a
  merge squashes the same way before it pops and flashes a lit ring, and the
  points float up off the score.
- Road Bird. A hop leaves a short motion-blur trail, a collected coin bursts
  into sparkles, and a crash shakes the screen. (Its hop squash, landing dust,
  crash feathers and "+1"s were already there, in both modes; left as they were.)
- LogicGate. On Check the signal travels gate by gate, each wire lighting in
  turn, and the bulb lights only when it arrives; with FX off the verdict is
  immediate and the board ends up the same.

Done (checked in `tests/fx-more.js`):

- Corner Pocket. The cue drives through the ball on a shot, a hard hit throws
  sparks, and the rolling balls leave short trails.
- Chess, with its 4-player and 3-player boards. A move slides its piece across
  from the square it left, a capture flies off to its tray (with four or three
  players it shrinks away where it fell), and a king in check pulses.
- Tic-Tac-Toe. Chalk dust puffs off each stroke of a mark as it's drawn and
  drifts down (still falling while the computer replies), and off the strike
  through a winning line.
- Yi. A new hand is dealt round the table from the deck a card at a time:
  yours fan in, twisting straight as they land; each CPU's shrink into its row.
  The first turn waits for the last card.
- Minesweeper. A win sends a wave across the board, out from the cell that
  finished it, once that move's own reveal has rippled open.
- Speedle. A guess's tiles flip one after another. Every colour still lands at
  once, and the last flip ends before a solved word's next word comes up, so
  nothing waits on it (Race times are the same either way).
- Abyss. A hard drop leaves a trail of fading copies of the piece down the rows
  it fell through. (Its cells now draw at the alpha they're given, so a
  clearing row fades as a whole, not just its glow.)
- Crazy Ohio. A hit bursts where the tile was, a ring and sparks in the lane's
  colour; a PERFECT throws more, and further.
- Jam Jar. A dropped fruit squashes as it lands, by how hard it hit, and springs
  back, its bottom staying put.
- Flappy World. The medal pops onto the game-over card, then a glint sweeps
  across its face every couple of seconds.
- Spacer. An explosion sends a shockwave ring racing out: a big gold one for a
  boss or your ship, a small one for the rest.
- Typetwo. A spell bolt flies with a long glowing trail and sheds motes.
- Stopwatch. A perfect stop (within 0.05s) sends a gold ring out from the watch
  and a scatter of glints; a merely good stop doesn't. A new round's gold mark
  travels round the dial to its second (the shorter way, a half turn
  clockwise) and settles with a touch of overshoot; FX off, it's there at
  once. Behind the page the velvet's sheen wanders and specks of gold dust
  drift on long, uneven paths (12 to 24 s, no beat to count a blind sweep
  by); FX off, the same sheen and dust held still. Covered by
  `tests/stopwatch.js`.
- Steamfitter. A turned pipe eases its quarter-turn into place with a touch of
  overshoot (the board has already turned it: the eased turn is only drawn).
- Hash. The deal comes off the top of the deck face down, one card after
  another, each turning over on its way and landing face up (the turn starts
  a third of the way there and ends as it lands; nothing turns once it's
  down); FX off, the cards come face up with no turn. Behind the table the
  felt's lamplight sways a little and breathes, and a broad, faint sheen
  drifts across the nap (37 s, 23 s and 61 s, slow and low enough never to
  pull the eye from the cards); FX off, the same light and sheen held still,
  and a pause holds them too. Covered by `tests/hash.js` and `tests/fx-more.js`.
- Klondike. A card that travels a pile or more arcs there, lifted on a curve,
  a little larger mid-flight and above the rest; nearer shifts still glide.
- Lanterns (its ink-wash look). Mist drifts over the valleys and three birds
  ride it; with FX off both lie still. Dusk closes in a shade with each
  lantern lost and falls with the third, over a moment or at once. (Its sway,
  sparks and faraway lanterns were already there.)
- Lights Out (its marquee look). A gap runs round the chaser lights, a bulb
  takes a moment to warm up and longer to cool, and the name, the letterboard
  and the chaser fade out when the last bulb goes. FX off: the same sign, the
  chaser all lit and still, everything switching at once.

Every game on the "thin" list from the 2026-10-03 read is done. A new idea for a
game goes here, with a check in `tests/fx-more.js`.

## Round 2 (ideas from 2026-10-09)

Done (checked in `tests/fx-more.js`):

- Link Many. A dropped disc squashes at each touchdown of its bounce (about its
  bottom edge), and a win draws a glowing line through the four, end to end,
  each disc popping as the line reaches it. (Its drop bounce and the win's
  white pulsing ring were already there.)
- Dots and Boxes. A claimed block throws two ripple rings out across its lot,
  the first carrying a wash of the owner's colour, and the owner's letter pops
  onto the roof. A move made while a block is still lighting up no longer cuts
  it short: the redrawn board carries it on from where it was. (Each road
  drawing in from lamp to lamp, and the block's lights coming on, were already
  there.)
- Tall Order. A trimmed tier's offcut drops a tier's height in one piece, then
  breaks into bits of frosting, sponge and filling that tumble away. FX off: it
  falls whole, as before. (The crumbs at the cut were already there.)
- Demolition Row. A cleared ice block bursts into chunks of its own colour that
  arc out and fall (fewer apiece when dozens clear at once), on top of the white
  shards it had. Each step of a chain past the first shows its "×2", "×3" where
  it cleared: with FX on it pops in and drifts up as it fades, with FX off it
  holds still, then goes. The "CHAIN x3" banner at the end is unchanged.
- Meteor Menace. A blasted rock throws out inked chunks of itself that tumble
  and shrink away, and action lines fly out past the starburst. (The starburst
  and its BLAM! were already there, in both modes. The chunks hit nothing.)
- Neon Pinball. The ball's tail is a glowing ribbon of the table's neon with a
  white core, twelve frames long (it was seven faint white dots), and a pop
  bumper or slingshot the ball hits throws off a ring that grows and fades.
- Science Fair. The planet that sings swings on its string: pushed to one side
  (the other side next time), back through and settling, on top of its sway,
  wider on a short string. It swings in the tune and when picked.
- 24\. Combining two cards slides the old cards across the screen for a sixth of
  a second: the picked one and the other close on the spot where their result
  will stand, the rest move to their new places (the keys already act on the new
  cards). A solved hand's "24!" panel springs open from the middle, a pixel past
  its size and back, and throws sparks. In Time attack the last slide is
  skipped, so the pop fits its shorter flash.
- Click Tap. Each click sends a ripple out from the bed's rim across the lawn
  (six rings at most, so an autoclicker can't pile them up) and bumps the
  clicks-per-second number.

Already good models: Reaction, Lanterns, Slither, the Sudoku stamp.

## Round 3 (2026-10-20)

Done (checked in `tests/fx-more.js`):

- Dots and Boxes, the night over the city. Two searchlights sweep the sky
  from behind the skyline, three sets of stars twinkle and three sets of the
  skyline's own windows go dark and light again, each on its own slow beat. A
  box claimed sends a firework up in its owner's colour into open sky (off the
  title, tallies, board, buttons and moon; smaller on a phone, where the open
  sky is only the gaps beside the title), and the game's end sends up a show
  of seven (a draw's in both colours by turns). Paused, it stops where it is.
  FX off: the same sky held still (the beams at rest on their slant, the stars
  steady, every window lit) and no fireworks. All CSS, run by the compositor:
  idle it costs the page's main thread next to nothing.
