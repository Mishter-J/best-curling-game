// Frostline Curling Club: a full match against a planning skip.
// Eight ends, eight stones a side, hammer to the team that did not
// score, free-guard-zone and hog-line rules, sweeping that warms the
// ice, and ends scored by the measure. Ember is yours; Glacier's
// skip plans each shot on the same physics you throw against.
import { SHEET, TEAMS, WEIGHTS, STONES_PER_END, DEFAULT_ENDS } from './config.js';
import {
  makeStone, cloneStones, stepStones, allStopped, applyHogRule,
  simulateDelivery, scoreEnd, inFreeGuardZone, shotRock, stoneSpeed,
} from './physics.js';
import { chooseAiShot, describeShot } from './ai.js';
import { drawSheet, screenToWorld } from './render.js';
import { stageScreenshot } from './shots.js';
import {
  initAudio, setSlideSound, playStoneHit, playRelease,
  playScoreChime, toggleMute, isMuted,
} from './audio.js';

const canvas = document.getElementById('sheet');
const ctx = canvas.getContext('2d');
const el = (id) => document.getElementById(id);
const rng = Math.random;

const state = {
  stones: [], scores: [0, 0], end: 1, endsTotal: DEFAULT_ENDS,
  hammer: 0, thrown: [0, 0], deliveryIndex: 0, turnTeam: 0,
  phase: 'aim', aimTarget: { x: SHEET.teeX, y: -0.46 }, turn: 1,
  weight: 2.55, shotKind: 'draw', activeStone: null, sweeping: false,
  trail: [], sparks: [], time: 0, previewPath: null, previewKey: '',
  stoneNumber: 1, mode: 'club', frozen: false, paused: false,
  message: '', chargeStart: 0, charging: false, chargeDir: 1,
  preShot: null, touched: false, aiTimer: 0, aiShot: null,
  fastForward: false, sweepHeld: false, mouseSweep: false,
  endScores: [],
};

function firstTeam() { return 1 - state.hammer; }
function isHumanTurn() {
  if (state.mode === 'hotseat' || state.mode === 'practice') return true;
  return state.turnTeam === 0;
}
function setMessage(text) {
  state.message = text;
  el('message').textContent = text;
}

function resetEnd() {
  state.stones = [];
  state.thrown = [0, 0];
  state.deliveryIndex = 0;
  state.turnTeam = firstTeam();
  state.phase = 'aim';
  state.activeStone = null;
  state.trail = [];
  state.sparks = [];
  state.previewKey = '';
  aimAtButton();
  updateHud();
  maybeAiTurn();
}

function newMatch() {
  state.scores = [0, 0];
  state.end = 1;
  state.endsTotal = DEFAULT_ENDS;
  state.hammer = rng() > 0.5 ? 0 : 1;
  state.endScores = [];
  hideBanner();
  resetEnd();
  setMessage(`New match. ${TEAMS[state.hammer].name} drew the hammer for the first end. ` +
    'Aim with the mouse, pick a weight, hold DELIVER to charge and release to throw.');
  updateHud();
}

function aimAtButton() {
  state.aimTarget = { x: SHEET.teeX, y: -state.turn * 0.46 };
}
function aimAngle() {
  return Math.atan2(state.aimTarget.y, state.aimTarget.x - SHEET.hackX);
}

function deliver(shot) {
  state.preShot = cloneStones(state.stones);
  const stone = makeStone(shot.team, SHEET.hackX, 0);
  stone.number = state.thrown[shot.team] + 1;
  stone.vx = Math.cos(shot.aim) * shot.speed;
  stone.vy = Math.sin(shot.aim) * shot.speed;
  stone.spin = shot.turn;
  stone.angle = shot.turn * 0.5;
  stone.delivered = true;
  stone.moving = true;
  state.stones.push(stone);
  state.activeStone = stone;
  state.touched = false;
  state.phase = 'sliding';
  state.previewPath = null;
  playRelease();
  updateHud();
}

function playerDeliver() {
  if (state.phase !== 'aim' || !isHumanTurn()) return;
  initAudio();
  deliver({ team: state.turnTeam, aim: aimAngle(), speed: state.weight, turn: state.turn });
  setMessage(`${TEAMS[state.turnTeam].name} stone ${state.thrown[state.turnTeam] + 1} away — ` +
    'hold SPACE or the mouse to sweep: warm ice runs farther and straighter.');
}

function maybeAiTurn() {
  if (state.frozen || state.phase !== 'aim' || isHumanTurn()) return;
  state.phase = 'ai';
  state.aiTimer = 1.15;
  const stonesLeft = STONES_PER_END - state.thrown[state.turnTeam];
  state.aiShot = chooseAiShot(state.stones, state.turnTeam, stonesLeft, state.hammer, state.mode, rng);
  setMessage(`Glacier's skip studies the house… the call is ${describeShot(state.aiShot)}.`);
  updateHud();
}

// Free guard zone: in the first four deliveries, removing an
// opponent's guard from play costs the delivered stone, and the
// guard goes back where it stood.
function applyFreeGuardRule() {
  if (state.deliveryIndex >= 4 || !state.preShot) return false;
  const delivered = state.activeStone;
  for (const before of state.preShot) {
    if (before.team === delivered.team || !before.live) continue;
    if (!inFreeGuardZone(before)) continue;
    const now = state.stones.find((s) => s.id === before.id);
    if (now && !now.live) {
      now.x = before.x; now.y = before.y; now.vx = 0; now.vy = 0; now.live = true;
      delivered.live = false;
      return true;
    }
  }
  return false;
}

function settleDelivery() {
  const stone = state.activeStone;
  const hogged = applyHogRule(stone, state.touched);
  const guarded = hogged ? false : applyFreeGuardRule();
  state.thrown[state.turnTeam]++;
  state.deliveryIndex++;
  state.activeStone = null;
  state.sweeping = false;
  setSlideSound(0, false);
  if (state.deliveryIndex >= STONES_PER_END * 2) { finishEnd(); return; }
  state.turnTeam = state.deliveryIndex % 2 === 0 ? firstTeam() : state.hammer;
  state.phase = 'aim';
  state.previewKey = '';
  aimAtButton();
  const rock = shotRock(state.stones);
  let note = hogged ? 'Hogged! Short of the hog line, that stone comes off.'
    : guarded ? 'Free guard zone: the guard is restored and the delivered stone is removed.'
    : rock ? `${TEAMS[rock.team].name} holds shot rock.`
    : 'The house is empty.';
  setMessage(`${note} ${TEAMS[state.turnTeam].name} to deliver stone ${state.thrown[state.turnTeam] + 1}.`);
  updateHud();
  maybeAiTurn();
}

function finishEnd() {
  const result = scoreEnd(state.stones);
  state.endScores.push(result);
  if (result.team >= 0) {
    state.scores[result.team] += result.points;
    state.hammer = 1 - result.team; // the team scored upon takes hammer
    playScoreChime(result.points);
  }
  state.phase = 'banner';
  updateHud();
  const lastEnd = state.end >= state.endsTotal;
  const tied = state.scores[0] === state.scores[1];
  if (lastEnd && !tied) {
    const winner = state.scores[0] > state.scores[1] ? 0 : 1;
    showBanner(`${TEAMS[winner].name} wins the match`,
      `Final score ${state.scores[0]}–${state.scores[1]} after ${state.end} ends. ` +
      (winner === 0 ? 'The Frostline trophy stays with Ember.' : 'Glacier takes the trophy this time.'),
      'Play again', () => newMatch());
    return;
  }
  if (lastEnd && tied) state.endsTotal++;
  const headline = result.team < 0
    ? `End ${state.end} blanked`
    : `${TEAMS[result.team].name} scores ${result.points}`;
  const detail = result.team < 0
    ? `No stone counted, so ${TEAMS[state.hammer].name} keeps the hammer. Score ${state.scores[0]}–${state.scores[1]}.`
    : `Score Ember ${state.scores[0]} – ${state.scores[1]} Glacier. ` +
      `${TEAMS[state.hammer].name} has the hammer${lastEnd && tied ? ' for the extra end' : ' next end'}.`;
  showBanner(headline, detail, `Start end ${state.end + 1}`, () => {
    state.end++;
    hideBanner();
    resetEnd();
    setMessage(`End ${state.end}. ${TEAMS[state.hammer].name} has hammer; ` +
      `${TEAMS[firstTeam()].name} delivers first.`);
  });
}

function showBanner(title, text, button, action) {
  el('banner-title').textContent = title;
  el('banner-text').textContent = text;
  const btn = el('banner-button');
  btn.textContent = button;
  btn.onclick = () => { initAudio(); action(); };
  el('banner').style.display = 'block';
}
function hideBanner() { el('banner').style.display = 'none'; }

function pips(team) {
  const left = STONES_PER_END - state.thrown[team]
    - (state.activeStone && state.activeStone.team === team ? 1 : 0);
  return '●'.repeat(Math.max(0, left)) + '○'.repeat(STONES_PER_END - Math.max(0, left));
}

function updateHud() {
  el('score-ember').textContent = state.scores[0];
  el('score-glacier').textContent = state.scores[1];
  el('pips-ember').textContent = pips(0);
  el('pips-glacier').textContent = pips(1);
  el('end-value').textContent = `${state.end} / ${state.endsTotal}`;
  el('hammer-team').textContent = TEAMS[state.hammer].name;
  el('hammer-team').className = state.hammer === 0 ? 'ember' : 'glacier';
  state.stoneNumber = Math.min(STONES_PER_END, state.thrown[state.turnTeam] + 1);
  const phaseText = state.phase === 'sliding' ? 'stone sliding — sweep!'
    : state.phase === 'ai' ? "Glacier's skip is thinking"
    : state.phase === 'banner' ? 'end complete'
    : 'to deliver';
  el('turn-label').textContent = `${TEAMS[state.turnTeam].name} ${phaseText}`;
  el('turn-label').className = state.turnTeam === 0 ? 'ember' : 'glacier';
  el('stone-label').textContent =
    `Stone ${state.stoneNumber} of ${STONES_PER_END} · delivery ${Math.min(16, state.deliveryIndex + 1)} of 16`;
  const pct = ((state.weight - 1.9) / (4.4 - 1.9)) * 100;
  el('weight-needle').style.left = `calc(${Math.max(0, Math.min(100, pct))}% - 2px)`;
  const named = WEIGHTS.reduce((best, w) =>
    Math.abs(w.speed - state.weight) < Math.abs(best.speed - state.weight) ? w : best);
  el('weight-readout').textContent =
    `${named.label} weight · ${state.weight.toFixed(2)} m/s`;
  el('weight-readout').title = named.blurb;
  el('turn-in').classList.toggle('active', state.turn > 0);
  el('turn-out').classList.toggle('active', state.turn < 0);
  document.querySelectorAll('#shot-row button').forEach((b) =>
    b.classList.toggle('active', b.dataset.shot === state.shotKind));
  el('deliver').disabled = state.phase !== 'aim' || !isHumanTurn();
}

function refreshPreview() {
  if (state.phase !== 'aim') { state.previewPath = null; return; }
  const key = [state.turnTeam, state.turn, state.weight.toFixed(3),
    state.aimTarget.x.toFixed(3), state.aimTarget.y.toFixed(3),
    state.stones.filter((s) => s.live).length, state.deliveryIndex].join('|');
  if (key === state.previewKey) return;
  state.previewKey = key;
  const sim = simulateDelivery(state.stones,
    { team: state.turnTeam, aim: aimAngle(), speed: state.weight, turn: state.turn });
  state.previewPath = sim.path;
}

function aiSweeping() {
  const stone = state.activeStone;
  if (!stone || isHumanTurn()) return false;
  const speed = stoneSpeed(stone);
  if (speed < 0.25) return false;
  // Glacier's sweepers work draws and guards hard, and hold the line
  // on a takeout until the stone is nearly home.
  return stone.x < SHEET.teeX - 0.4;
}

function update(dt) {
  state.time += dt;
  for (const p of state.trail) p.age += dt;
  state.trail = state.trail.filter((p) => p.age < 5.2);
  for (const s of state.sparks) s.age += dt;
  state.sparks = state.sparks.filter((s) => s.age < 0.45);
  if (state.charging && state.phase === 'aim') {
    state.weight += state.chargeDir * dt * 1.15;
    if (state.weight > 4.4) { state.weight = 4.4; state.chargeDir = -1; }
    if (state.weight < 1.9) { state.weight = 1.9; state.chargeDir = 1; }
    state.previewKey = '';
    updateHud();
  }
  if (state.phase === 'ai') {
    state.aiTimer -= dt;
    if (state.aiTimer <= 0 && state.aiShot) {
      const shot = state.aiShot;
      state.aiShot = null;
      deliver(shot);
      setMessage(`Glacier throws the ${shot.kind}. Watch the sweepers work the line.`);
    }
    return;
  }
  if (state.phase !== 'sliding') return;
  const humanSweep = isHumanTurn() && (state.sweepHeld || state.mouseSweep);
  state.sweeping = humanSweep || aiSweeping();
  const scale = state.fastForward ? 3.4 : 1.7;
  const steps = Math.max(1, Math.round(dt * scale * 240));
  const events = [];
  for (let i = 0; i < steps; i++) {
    events.length = 0;
    const swept = state.sweeping && state.activeStone
      ? new Set([state.activeStone.id]) : null;
    stepStones(state.stones, 1 / 240, swept, events);
    for (const e of events) {
      state.touched = true;
      state.sparks.push({ x: e.x, y: e.y, age: 0 });
      playStoneHit(e.power);
    }
  }
  const stone = state.activeStone;
  if (stone && state.sweeping && stoneSpeed(stone) > 0.05) {
    state.trail.push({
      x: stone.x + 0.62, y: stone.y, age: 0,
      wiggle: Math.sin(state.time * 26) * 5,
    });
    if (state.trail.length > 220) state.trail.shift();
  }
  setSlideSound(stone ? stoneSpeed(stone) : 0, state.sweeping);
  if (allStopped(state.stones)) settleDelivery();
}

function frame(now) {
  if (!frame.last) frame.last = now;
  const dt = Math.min(0.05, (now - frame.last) / 1000);
  frame.last = now;
  if (!state.frozen && !state.paused) update(dt);
  refreshPreview();
  drawSheet(ctx, state);
  requestAnimationFrame(frame);
}

// ---- input -------------------------------------------------------
function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (canvas.width / rect.width),
    y: (event.clientY - rect.top) * (canvas.height / rect.height),
  };
}
canvas.addEventListener('mousemove', (event) => {
  const p = canvasPoint(event);
  const world = screenToWorld(p.x, p.y);
  if (state.phase === 'aim' && isHumanTurn()) {
    state.aimTarget = {
      x: Math.max(SHEET.hogX - 1.5, Math.min(SHEET.backX, world.x)),
      y: Math.max(-SHEET.halfWidth, Math.min(SHEET.halfWidth, world.y)),
    };
    state.previewKey = '';
  }
});
canvas.addEventListener('mousedown', () => {
  initAudio();
  if (state.phase === 'sliding') state.mouseSweep = true;
});
window.addEventListener('mouseup', () => { state.mouseSweep = false; });

function startCharge() {
  if (state.phase !== 'aim' || !isHumanTurn() || state.charging) return;
  initAudio();
  state.charging = true;
  state.chargeStart = performance.now();
  state.chargeDir = 1;
}
function releaseCharge() {
  if (!state.charging) return;
  state.charging = false;
  playerDeliver();
}
el('deliver').addEventListener('mousedown', startCharge);
el('deliver').addEventListener('mouseup', releaseCharge);
el('deliver').addEventListener('mouseleave', () => { if (state.charging) releaseCharge(); });

function callShot(kind) {
  const preset = WEIGHTS.find((w) => w.id === kind);
  if (!preset || state.phase !== 'aim') return;
  state.shotKind = kind;
  state.weight = preset.speed;
  const enemy = state.stones.filter((s) => s.live && s.team !== state.turnTeam);
  const rock = shotRock(state.stones);
  const target = (rock && rock.team !== state.turnTeam) ? rock
    : enemy.sort((a, b) => Math.abs(a.y) - Math.abs(b.y))[0];
  if (kind === 'guard') state.aimTarget = { x: 14.6, y: -state.turn * 0.4 };
  else if (kind === 'draw') aimAtButton();
  else if (target) {
    state.aimTarget = { x: target.x, y: target.y - state.turn * 0.06 };
    if (kind === 'freeze') state.weight = preset.speed;
  } else aimAtButton();
  state.previewKey = '';
  setMessage(`${preset.label} called: ${preset.blurb}. Adjust the broom, then hold DELIVER.`);
  updateHud();
}
const shotRow = el('shot-row');
for (const preset of WEIGHTS) {
  const button = document.createElement('button');
  button.textContent = preset.label;
  button.dataset.shot = preset.id;
  button.title = preset.blurb;
  button.onclick = () => { initAudio(); callShot(preset.id); };
  shotRow.appendChild(button);
}
el('turn-in').onclick = () => { state.turn = 1; aimAtButton(); state.previewKey = ''; updateHud(); };
el('turn-out').onclick = () => { state.turn = -1; aimAtButton(); state.previewKey = ''; updateHud(); };
el('new-match').onclick = () => { initAudio(); newMatch(); };
el('mute').onclick = () => {
  initAudio();
  el('mute').textContent = toggleMute() ? 'Sound off' : 'Sound on';
};
el('mode-select').onchange = (event) => {
  state.mode = event.target.value;
  newMatch();
  setMessage(state.mode === 'hotseat' ? 'Two players, one mouse: Ember and Glacier alternate at the hack.'
    : state.mode === 'practice' ? 'Practice sheet: throw every stone yourself and learn the curl.'
    : `You skip Ember against the ${state.mode} skip of Glacier.`);
};

window.addEventListener('keydown', (event) => {
  if (event.code === 'Space') {
    event.preventDefault();
    initAudio();
    state.sweepHeld = true;
  } else if (event.code === 'Enter' && !event.repeat) startCharge();
  else if (event.key === 'ArrowLeft') { state.aimTarget.y += 0.06; state.previewKey = ''; }
  else if (event.key === 'ArrowRight') { state.aimTarget.y -= 0.06; state.previewKey = ''; }
  else if (event.key === 'ArrowUp') { state.weight = Math.min(4.4, state.weight + 0.03); state.previewKey = ''; updateHud(); }
  else if (event.key === 'ArrowDown') { state.weight = Math.max(1.9, state.weight - 0.03); state.previewKey = ''; updateHud(); }
  else if (event.key === 'q' || event.key === 'Q') el('turn-in').click();
  else if (event.key === 'e' || event.key === 'E') el('turn-out').click();
  else if (event.key === 'f' || event.key === 'F') {
    state.fastForward = !state.fastForward;
    setMessage(state.fastForward ? 'Fast-forward on: stones slide at double pace.' : 'Normal pace.');
  } else if (event.key === 'p' || event.key === 'P') {
    state.paused = !state.paused;
    setMessage(state.paused ? 'Paused. Press P to resume.' : 'Play resumes.');
  } else if (event.key === 'm' || event.key === 'M') el('mute').click();
  else if (['1', '2', '3', '4', '5'].includes(event.key)) {
    callShot(WEIGHTS[Number(event.key) - 1].id);
  }
});
window.addEventListener('keyup', (event) => {
  if (event.code === 'Space') state.sweepHeld = false;
  if (event.code === 'Enter') releaseCharge();
});

// ---- boot --------------------------------------------------------
const shotParam = new URLSearchParams(location.search).get('shot');
if (shotParam) {
  stageScreenshot(state, Number(shotParam));
  setMessage(state.message);
  updateHud();
} else {
  newMatch();
}
window.__frostline = state;
requestAnimationFrame(frame);
