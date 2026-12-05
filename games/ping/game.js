const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const W = canvas.width;    // the tube's own size: everything draws in these units
const H = canvas.height;
// The backing store has the screen's pixels (up to 2 per CSS pixel), so the
// tube is sharp on retina screens and phones. A browser zoom changes the
// ratio; setting the size resets the context, so the scale goes back on.
let dpr = 0;
function sizeTube() {
  const d = Math.min(2, window.devicePixelRatio || 1);
  if (d === dpr) return;
  dpr = d;
  canvas.width = W * d; canvas.height = H * d;
  ctx.setTransform(d, 0, 0, d, 0, 0);
}
sizeTube();
window.addEventListener("resize", sizeTube);

const PADDLE_W = 12;
const PADDLE_H = 90;
const PADDLE_SPEED = 7;
const BALL_SIZE = 12;
const WIN_SCORE = 7;

const menu = document.getElementById("menu");
const gameover = document.getElementById("gameover");
const winnerEl = document.getElementById("winner");
const recordEl = document.getElementById("record");
const REC = window.GameShell ? GameShell.record("pong_record") : null;
const controlsEl = document.getElementById("controls");
const countdownEl = document.getElementById("countdown");
const countNumEl = document.getElementById("count-num");
const countLeftEl = document.getElementById("count-left");
const countRightLabelEl = document.getElementById("count-right-label");
const countRightEl = document.getElementById("count-right");

let state = "menu";     // "menu" | "countdown" | "playing" | "gameover"
let players = 1;        // 1 = vs AI, 2 = vs human
let pendingDir = 1;     // direction the ball will launch once the countdown ends
let countdownTimer = null;

// --- Sound (Web Audio API, no files needed) ---
let audioCtx = null;
function initAudio() {
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) audioCtx = new AC();
  }
  if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
}

// Play a single tone. type/freq/duration shape the sound.
function tone(freq, duration, type = "square", volume = 0.2, startAt = 0) {
  if (!audioCtx) return;
  const t = audioCtx.currentTime + startAt;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start(t);
  osc.stop(t + duration);
}

function fanfare(notes) {
  notes.forEach((f, i) => tone(f, 0.18, "triangle", 0.22, i * 0.13));
}

const sounds = {
  paddleLeft: () => tone(440, 0.08, "square"),
  paddleRight: () => tone(330, 0.08, "square"),
  wall: () => tone(220, 0.06, "sine", 0.12),
  // Player 1 (left) point: brighter ascending blip
  scoreLeft: () => { tone(294, 0.16, "sawtooth", 0.18); tone(392, 0.2, "sawtooth", 0.16, 0.05); },
  // Player 2 (right) point: lower descending blip
  scoreRight: () => { tone(196, 0.18, "sawtooth", 0.18); tone(147, 0.22, "sawtooth", 0.16, 0.05); },
  // Player 1 (left) win: C major  C-E-G-C
  winLeft: () => fanfare([523, 659, 784, 1047]),
  // Player 2 (right, CPU or human) win: D major  D-F#-A-D
  winRight: () => fanfare([587, 740, 880, 1175]),
};

const left = { x: 20, y: H / 2 - PADDLE_H / 2, score: 0 };
const right = { x: W - 20 - PADDLE_W, y: H / 2 - PADDLE_H / 2, score: 0 };
const ball = { x: W / 2, y: H / 2, vx: 0, vy: 0 };

const keys = {};
document.addEventListener("keydown", e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;   // browser shortcuts (Ctrl+P, Ctrl+S, Alt+←…) aren't game keys
  keys[e.key.toLowerCase()] = true;
  // stop page scrolling on arrows
  if (["arrowup", "arrowdown"].includes(e.key.toLowerCase())) e.preventDefault();
});
document.addEventListener("keyup", e => { keys[e.key.toLowerCase()] = false; });
// A key let go while the window is away never sends its keyup, so what's held
// is forgotten when focus goes or the game pauses: no paddle drifting on its own.
function releaseKeys() { for (const k in keys) keys[k] = false; }
window.addEventListener("blur", releaseKeys);

// --- On-screen arrow buttons (mobile): up/down per player ---
let leftUp = false, leftDown = false, rightUp = false, rightDown = false;
function bindPongBtn(el) {
  const side = el.dataset.side, dir = el.dataset.dir;
  const set = (v) => {
    if (side === "left") { if (dir === "up") leftUp = v; else leftDown = v; }
    else { if (dir === "up") rightUp = v; else rightDown = v; }
  };
  const press = (e) => { e.preventDefault(); initAudio(); set(true); };
  const release = (e) => { e.preventDefault(); set(false); };
  el.addEventListener("touchstart", press, { passive: false });
  el.addEventListener("touchend", release, { passive: false });
  el.addEventListener("touchcancel", release, { passive: false });
  el.addEventListener("mousedown", press);
  el.addEventListener("mouseup", release);
  el.addEventListener("mouseleave", release);
}
document.querySelectorAll(".pbtn").forEach(bindPongBtn);

// Where each pair of buttons goes. A phone held upright has them side by
// side under the set (styles.css keeps the room), and a window with room
// below or beside the set keeps them in its bottom corners. Otherwise a pair
// goes beside the cabinet where the window leaves the room, or else over its
// own panel's speaker grille: never over the set's lettering, dials or
// light, nor over the screen. Both pairs are the same size.
const UPRIGHT = window.matchMedia("(max-width: 700px) and (min-height: 521px)");
function placePads() {
  const pads = [["ctrl-left", ".panel.left"], ["ctrl-right", ".panel.right"]].map(([id, sel], i) => {
    const pad = document.getElementById(id);
    pad.removeAttribute("style");
    return { pad, i, panel: document.querySelector(sel).getBoundingClientRect(), grille: document.querySelector(sel + " .grille").getBoundingClientRect() };
  });
  if (UPRIGHT.matches) return;
  const cab = document.querySelector(".cabinet").getBoundingClientRect(), GAP = 10;
  const onSet = (r) => r.width > 0 && r.left < cab.right && r.right > cab.left && r.top < cab.bottom + 16 && r.bottom > cab.top;   // (16: the feet)
  if (!pads.some((p) => onSet(p.pad.getBoundingClientRect()))) return;
  const room = Math.min(cab.left, innerWidth - cab.right);
  const beside = room >= 52;
  // the size: a column in the margin; on a grille, a row if that fits, else a column
  const fit = (g) => {
    const row = Math.min(g.height, (g.width - GAP) / 2), col = Math.min(g.width, (g.height - GAP) / 2);
    return row >= 44 || row >= col ? { size: row, column: false } : { size: col, column: true };
  };
  const plans = pads.map((p) => beside ? { size: room - 8, column: true } : fit(p.grille));
  const size = Math.floor(Math.min(64, ...plans.map((p) => p.size)));
  pads.forEach((p, k) => {
    const column = plans[k].column, w = column ? size : size * 2 + GAP, h = column ? size * 2 + GAP : size;
    const box = beside ? p.panel : p.grille;
    const x = beside ? (p.i ? cab.right + (innerWidth - cab.right - w) / 2 : (cab.left - w) / 2) : box.left + (box.width - w) / 2;
    const s = p.pad.style;
    s.setProperty("--pb", size + "px");
    s.flexDirection = column ? "column" : "row";
    s.gap = GAP + "px";
    s.left = Math.round(x) + "px"; s.right = "auto";
    s.top = Math.round(box.top + (box.height - h) / 2) + "px"; s.bottom = "auto";
  });
}
window.addEventListener("resize", placePads);

// The lava lamp's place (its look is in styles.css): on the sideboard beside
// the set, its foot level with the set's feet, just behind the cabinet's right
// end, and as far out as the window leaves room for (where that's narrow, more
// of it behind the set). A phone held upright has no room beside the set, so
// there the lamp stands on top of it, near its right end.
function placeLamp() {
  const lamp = document.querySelector(".lava");
  if (!lamp) return;
  const cab = document.querySelector(".cabinet").getBoundingClientRect(), tv = document.querySelector(".tv").getBoundingClientRect();
  const w = lamp.offsetWidth, h = lamp.offsetHeight;
  const x = UPRIGHT.matches ? cab.right - 20 - w : Math.min(cab.right - 10, innerWidth - 6 - w);
  lamp.style.left = Math.round(x) + "px";
  lamp.style.top = Math.round((UPRIGHT.matches ? cab.top : tv.bottom) - h) + "px";
}
placeLamp();
window.addEventListener("resize", placeLamp);

function resetBall(dir) {
  // center the SQUARE (top-left origin) so it sits dead-center, not offset by its size
  ball.x = (W - BALL_SIZE) / 2;
  ball.y = (H - BALL_SIZE) / 2;
  const angle = (Math.random() * 0.5 - 0.25) * Math.PI; // -45deg..45deg
  const speed = 6;
  ball.vx = dir * speed * Math.cos(angle);
  ball.vy = speed * Math.sin(angle);
}

function startGame(mode) {
  initAudio(); // unlock/resume audio on user gesture
  players = mode;
  left.score = 0;
  right.score = 0;
  antennaReset();
  left.y = right.y = H / 2 - PADDLE_H / 2;
  // park the ball at center, frozen: it launches when the countdown ends
  ball.x = (W - BALL_SIZE) / 2; ball.y = (H - BALL_SIZE) / 2; ball.vx = 0; ball.vy = 0;
  pendingDir = Math.random() < 0.5 ? -1 : 1; // random first serve: left or right player

  menu.classList.add("hidden");
  gameover.classList.add("hidden");
  document.body.classList.add("playing");
  document.body.classList.toggle("p2", players === 2); // show right arrows in 2P
  placePads();
  startCountdown();
}

// 3-second countdown before play: shows both players' controls, then launches.
function startCountdown() {
  state = "countdown";
  // On touch devices the on-screen ▲▼ buttons are the controls, so don't show the
  // keyboard hints (W/S, ↑/↓) or "Auto": those only apply on desktop.
  const touch = !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
  // keyboard controls show as keycaps (shared style, ../motion-toggle.js); the
  // touch arrows and "Auto" aren't keys, so they keep the plain boxed label
  const setCtl = (el, t, keys) => {
    if (keys) el.innerHTML = keys.map(k => '<kbd class="gs-kbd">' + k + "</kbd>").join("/");
    else el.textContent = t;
    el.classList.toggle("keys", !!keys);
    el.style.display = t || keys ? "" : "none";
  };
  countRightLabelEl.textContent = players === 2 ? "Player 2" : "CPU";
  setCtl(countLeftEl, "▲ ▼", touch ? null : ["W", "S"]);
  setCtl(countRightEl, players === 2 ? "▲ ▼" : "Auto", players === 2 && !touch ? ["↑", "↓"] : null);
  countdownEl.classList.remove("hidden");

  let n = 3;
  showCount(n);
  clearInterval(countdownTimer);
  countdownTimer = setInterval(() => {
    n--;
    if (n > 0) {
      showCount(n);
    } else {
      clearInterval(countdownTimer);
      countdownTimer = null;
      countdownEl.classList.add("hidden"); // controls vanish as play begins
      tone(660, 0.18, "square", 0.2);      // "go!"
      state = "playing";
      resetBall(pendingDir);
    }
  }, 1000);
}

// Update the big number and restart its pop animation, with a tick beep.
function showCount(n) {
  countNumEl.textContent = n;
  countNumEl.style.animation = "none";
  void countNumEl.offsetWidth; // reflow so the animation replays each tick
  countNumEl.style.animation = "";
  tone(440, 0.1, "square", 0.16);
}

function clampPaddle(p) {
  if (p.y < 0) p.y = 0;
  if (p.y + PADDLE_H > H) p.y = H - PADDLE_H;
}

function update() {
  if (state !== "playing" && state !== "countdown") return;
  if (PAUSE && PAUSE.isPaused()) return;

  // Left paddle: W/S or on-screen arrows
  if (keys["w"] || leftUp) left.y -= PADDLE_SPEED;
  if (keys["s"] || leftDown) left.y += PADDLE_SPEED;
  clampPaddle(left);

  // Right paddle: human (arrows / on-screen) or AI
  if (players === 2) {
    if (keys["arrowup"] || rightUp) right.y -= PADDLE_SPEED;
    if (keys["arrowdown"] || rightDown) right.y += PADDLE_SPEED;
  } else {
    const target = ball.y - PADDLE_H / 2;
    const diff = target - right.y;
    const aiSpeed = PADDLE_SPEED * 0.82; // slightly beatable
    if (Math.abs(diff) > aiSpeed) right.y += Math.sign(diff) * aiSpeed;
    else right.y = target;
  }
  clampPaddle(right);

  if (state !== "playing") return; // ball stays frozen during the countdown

  // Ball movement
  ball.x += ball.vx;
  ball.y += ball.vy;

  // Top / bottom walls
  if (ball.y < 0) { ball.y = 0; ball.vy *= -1; sounds.wall(); }
  if (ball.y + BALL_SIZE > H) { ball.y = H - BALL_SIZE; ball.vy *= -1; sounds.wall(); }

  // Paddle collisions
  collide(left, 1);
  collide(right, -1);

  // Scoring
  if (ball.x + BALL_SIZE < 0) { right.score++; afterPoint(1); }
  else if (ball.x > W) { left.score++; afterPoint(-1); }
}

function collide(p, dir) {
  if (
    ball.x < p.x + PADDLE_W &&
    ball.x + BALL_SIZE > p.x &&
    ball.y < p.y + PADDLE_H &&
    ball.y + BALL_SIZE > p.y
  ) {
    // reflect and add english based on hit position
    const hit = (ball.y + BALL_SIZE / 2 - (p.y + PADDLE_H / 2)) / (PADDLE_H / 2);
    const speed = Math.min(Math.hypot(ball.vx, ball.vy) * 1.05, 14);
    const angle = hit * (Math.PI / 4); // up to 45deg
    ball.vx = dir * speed * Math.cos(angle);
    ball.vy = speed * Math.sin(angle);
    // nudge out so it doesn't stick
    ball.x = dir === 1 ? p.x + PADDLE_W : p.x - BALL_SIZE;
    if (dir === 1) sounds.paddleLeft(); else sounds.paddleRight();
  }
}

// The rabbit ears react to the match: the scorer's rod flashes, and at the end
// the winner's tip turns green while the loser's turns red.
const antennaEl = document.querySelector(".antenna");
let antennaTimer = 0;
function antennaFlash(side) { // "l" | "r"
  if (!antennaEl) return;
  antennaEl.classList.remove("flash-l", "flash-r");
  void antennaEl.offsetWidth; // restart the animation if the same side scores twice
  antennaEl.classList.add("flash-" + side);
  clearTimeout(antennaTimer);
  antennaTimer = setTimeout(() => antennaEl.classList.remove("flash-l", "flash-r"), 950);
}
function antennaVerdict(leftWon) {
  if (!antennaEl) return;
  antennaEl.classList.remove("flash-l", "flash-r");
  antennaEl.classList.add(leftWon ? "win-l" : "win-r", leftWon ? "lose-r" : "lose-l");
}
function antennaReset() {
  if (!antennaEl) return;
  antennaEl.classList.remove("flash-l", "flash-r", "win-l", "win-r", "lose-l", "lose-r");
}

function afterPoint(dir) {
  if (left.score >= WIN_SCORE || right.score >= WIN_SCORE) {
    state = "gameover";
    let who;
    if (players === 1) who = left.score > right.score ? "You Win!" : "CPU Wins!";
    else who = left.score > right.score ? "Left Wins!" : "Right Wins!";
    winnerEl.textContent = who;
    // Only the 1P ladder is a "record": in 2P both paddles are humans, so
    // there's no consistent "you" to credit a win to.
    if (REC && players === 1) {
      REC.add(left.score > right.score ? "w" : "l");
      recordEl.textContent = "vs CPU · " + REC.text();
    } else if (REC) {
      recordEl.textContent = "vs CPU · " + REC.text();
    }
    gameover.classList.remove("hidden");
    document.body.classList.remove("playing");
    if (left.score > right.score) sounds.winLeft(); else sounds.winRight();
    antennaVerdict(left.score > right.score);
    return;
  }
  if (dir === -1) sounds.scoreLeft(); else sounds.scoreRight();
  antennaFlash(dir === -1 ? "l" : "r");
  resetBall(dir);
}

// Visual FX = inverse of the shared "reduce motion" toggle.
function fxOn() { return !(window.RM_ON && window.RM_ON()); }
// (the picture's roll has moved once Visual FX has been on: from then on FX
// off stops it where it is; styles.css)
function rollMoved() { if (fxOn()) document.documentElement.classList.add("fx-moved"); }
rollMoved();
addEventListener("reducemotionchange", rollMoved);

// test hook
window.__game = { left, right, afterPoint, get state() { return state; } };

const TUBE = "#0b0e0d";          // the picture tube's black (matches the CSS)
const PHOSPHOR = "#eaf6ff";      // its blue-white glow

// Score digits as chunky blocks on a 3x5 grid, like the 1972 machine's.
const DIGITS = {
  0: ["111", "101", "101", "101", "111"], 1: ["001", "001", "001", "001", "001"],
  2: ["111", "001", "111", "100", "111"], 3: ["111", "001", "111", "001", "111"],
  4: ["101", "101", "111", "001", "001"], 5: ["111", "100", "111", "001", "111"],
  6: ["111", "100", "111", "101", "111"], 7: ["111", "001", "001", "001", "001"],
  8: ["111", "101", "111", "101", "111"], 9: ["111", "101", "111", "001", "111"],
};
const PIX = 10; // one block of a digit
function drawNumber(n, cx, top) {
  const s = String(n), w = s.length * 3 * PIX + (s.length - 1) * PIX;
  let x = cx - w / 2;
  for (const ch of s) {
    DIGITS[ch].forEach((row, r) => {
      for (let c = 0; c < 3; c++) if (row[c] === "1") ctx.fillRect(x + c * PIX, top + r * PIX, PIX, PIX);
    });
    x += 4 * PIX;
  }
}

function draw() {
  const fx = fxOn();
  ctx.shadowBlur = 0;
  if (fx) {
    // phosphor afterglow: fade the last frame instead of wiping it, so moving
    // things leave a short trail (at 0.5 a frame, gone within a few frames)
    ctx.fillStyle = "rgba(11,14,13,0.5)";
    ctx.fillRect(0, 0, W, H);
  } else {
    ctx.fillStyle = TUBE;
    ctx.fillRect(0, 0, W, H);
  }
  // the phosphor's glow round everything lit: part of the picture, so with
  // Visual FX off too (only the afterglow's trail is FX)
  ctx.shadowColor = "rgba(170,215,255,0.85)";
  ctx.shadowBlur = 16;

  // center dashed line
  ctx.strokeStyle = "rgba(234,246,255,0.45)";
  ctx.lineWidth = 4;
  ctx.setLineDash([12, 16]);
  ctx.beginPath();
  ctx.moveTo(W / 2, 0);
  ctx.lineTo(W / 2, H);
  ctx.stroke();
  ctx.setLineDash([]);

  // scores, paddles, ball
  ctx.fillStyle = PHOSPHOR;
  drawNumber(left.score, W / 2 - 80, 28);
  drawNumber(right.score, W / 2 + 80, 28);
  ctx.fillRect(left.x, left.y, PADDLE_W, PADDLE_H);
  ctx.fillRect(right.x, right.y, PADDLE_W, PADDLE_H);
  ctx.fillRect(ball.x, ball.y, BALL_SIZE, BALL_SIZE);
  ctx.shadowBlur = 0;
}

// The game steps at a fixed 60 Hz whatever the screen's refresh rate: every
// speed here is per 60 Hz step, so stepping once a frame played 2.4x fast on a
// 144 Hz screen. A long frame catches up a few steps at most, never a spiral.
const STEP = 1000 / 60;
let stepAcc = 0, lastFrame = 0;
function loop(now) {
  if (lastFrame) stepAcc = Math.min(stepAcc + now - lastFrame, STEP * 5);
  lastFrame = now;
  // (a frame a hair early still takes its step, so 60 Hz never skips one)
  while (stepAcc >= STEP - 1) { update(); stepAcc -= STEP; }
  draw();
  requestAnimationFrame(loop);
}

// Menu wiring
document.querySelectorAll("#menu .btn").forEach(b => {
  b.addEventListener("click", () => startGame(Number(b.dataset.mode)));
});
function toMenu() {
  state = "menu";
  gameover.classList.add("hidden");
  menu.classList.remove("hidden");
  document.body.classList.remove("playing");
}
document.getElementById("again").addEventListener("click", toMenu);
// Menu keys, shown on the buttons: 1 or 2 players picks, Enter starts the
// match (a number alone doesn't, so the two can be gone between first; a
// click still starts at once). The count last played is the one picked. On
// the result card Enter is Play Again.
if (window.GameShell && GameShell.menuKeys) {
  GameShell.menuKeys({ active: () => state === "menu", groups: [{ sel: "#menu .btn", pick: true, first: () => players - 1 }], space: true });
  GameShell.menuKeys({ active: () => state === "gameover", start: "#again", space: true });
}

controlsEl.querySelector(".ctrl-win").textContent = "First to " + WIN_SCORE + " wins.";

// Pause: P, or the ⏸ corner button (Esc is the way out to the games page).
// Rallies only; the countdown is three seconds on its own timer, so it just
// runs out.
const PAUSE = window.GameShell ? GameShell.pausable({
  canPause: () => state === "playing",
  // (the lava lamp's wax holds too, styles.css)
  onChange: (paused) => { if (paused) releaseKeys(); document.body.classList.toggle("lamp-held", paused); },
  // on the card: the same match again from 0 to 0, or back to pick 1 or 2 players
  restart: () => startGame(players),
  menu: toMenu
}) : null;
// A match is in progress (paused or not) once a point has been scored, until
// someone wins it: leaving then asks first. The countdown and a rally with no
// point scored have nothing to lose yet.
if (PAUSE) GameShell.guardLeave({ active: () => (PAUSE.isPaused() || state === "playing") && left.score + right.score > 0, pausable: PAUSE });

requestAnimationFrame(loop);
