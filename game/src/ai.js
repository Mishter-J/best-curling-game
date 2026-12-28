// The opposing skip: it plans like a curler, not a dice roll. It
// names candidate shots (draw, guard, freeze, takeout, peel), plays
// each one out on the same ice the player faces, and keeps the shot
// whose resting house it likes best, with a human-sized error added
// according to its level.
import { SHEET, DIFFICULTY } from './config.js';
import { simulateDelivery, scoreEnd, distanceToTee, inHouse, shotRock } from './physics.js';

// How much a resting position is worth to `team`: points now, shot
// rock, guards covering the button, and stones buried where a
// takeout cannot reach them cleanly.
export function evaluateHouse(stones, team) {
  const scored = scoreEnd(stones);
  let value = 0;
  if (scored.team === team) value += 3 + scored.points * 2.2;
  else if (scored.team === 1 - team) value -= 3 + scored.points * 2.2;
  for (const s of stones) {
    if (!s.live) continue;
    const d = distanceToTee(s);
    const mine = s.team === team ? 1 : -1;
    if (inHouse(s)) value += mine * Math.max(0, 1.6 - d * 0.7);
    else if (s.x > SHEET.hogX && s.x < SHEET.teeX && Math.abs(s.y) < 0.85) {
      value += mine * 0.55; // a centre guard is a roof over the house
    }
  }
  const rock = shotRock(stones);
  if (rock) value += (rock.team === team ? 1 : -1) * 0.8;
  return value;
}

function aimAt(targetY, turn) {
  // Allow for the bend: start the stone on the wide side of the broom.
  return Math.atan2(targetY, SHEET.teeX - SHEET.hackX) - turn * 0.03;
}

export function candidateShots(stones, team, stonesLeft, hammerTeam) {
  const shots = [];
  const add = (kind, aim, speed, turn) => shots.push({ kind, team, aim, speed, turn });
  const enemy = stones.filter((s) => s.live && s.team !== team);
  const mine = stones.filter((s) => s.live && s.team === team);
  const rock = shotRock(stones);
  const lastStone = stonesLeft === 1;
  // Draws to the button and to either side of it.
  for (const turn of [-1, 1]) {
    for (const ty of [-0.55, -0.25, 0, 0.25, 0.55]) {
      add('draw', aimAt(ty, turn), 2.55, turn);
      add('draw', aimAt(ty, turn), 2.49, turn); // tee-weight, a touch short
    }
    // Centre and corner guards, early in the end.
    if (!lastStone) {
      add('guard', aimAt(0, turn), 2.36, turn);
      add('guard', aimAt(0.95, turn), 2.4, turn);
      add('guard', aimAt(-0.95, turn), 2.4, turn);
    }
  }
  // Takeouts and freezes on every enemy stone that matters.
  for (const target of enemy) {
    if (target.x < SHEET.hogX) continue;
    const turn = target.y >= 0 ? -1 : 1;
    const baseAim = Math.atan2(target.y, target.x - SHEET.hackX);
    for (const speed of [3.3, 3.6, 3.95]) {
      add('takeout', baseAim - turn * 0.012, speed, turn);
      add('takeout', baseAim + 0.014, speed, turn); // thin hit, roll to the side
      add('takeout', baseAim - 0.014, speed, turn);
    }
    if (inHouse(target)) {
      add('freeze', baseAim - turn * 0.028, 2.63, turn);
      add('freeze', baseAim - turn * 0.028, 2.58, turn);
    } else if (!lastStone) {
      add('peel', baseAim, 4.25, turn);
    }
  }
  // With hammer and the last stone, a draw for the point is king;
  // without it, burying behind a guard beats a bare draw.
  if (lastStone && hammerTeam === team && rock && rock.team !== team) {
    for (const turn of [-1, 1]) add('draw', aimAt(0, turn), 2.56, turn);
  }
  if (mine.length && enemy.length === 0 && !lastStone) {
    add('guard', aimAt(0, 1), 2.34, 1); // protect a counting stone
  }
  return shots;
}

export function chooseAiShot(stones, team, stonesLeft, hammerTeam, level, rng) {
  const skill = DIFFICULTY[level] || DIFFICULTY.club;
  const candidates = candidateShots(stones, team, stonesLeft, hammerTeam);
  let best = null;
  let bestValue = -Infinity;
  const budget = Math.min(candidates.length, skill.plans + 40);
  for (let i = 0; i < budget; i++) {
    const shot = candidates[Math.floor((i / budget) * candidates.length)];
    const result = simulateDelivery(stones, shot);
    let value = evaluateHouse(result.stones, team);
    if (!result.stone.live) value -= 1.4; // a wasted stone
    value += rng() * 0.05; // break ties like a person, not a table
    if (value > bestValue) { bestValue = value; best = shot; }
  }
  if (!best) best = { kind: 'draw', team, aim: 0, speed: 2.55, turn: 1 };
  // Human error: the broom is held a little off, the weight a little
  // heavy or light. A champion misses by centimetres, a rookie by feet.
  const gauss = () => (rng() + rng() + rng() - 1.5) / 1.5;
  return {
    ...best,
    aim: best.aim + gauss() * skill.aimError,
    speed: best.speed * (1 + gauss() * skill.weightError),
  };
}

export function describeShot(shot) {
  const turnName = shot.turn > 0 ? 'in-turn' : 'out-turn';
  return `${shot.kind} · ${turnName} · weight ${shot.speed.toFixed(2)}`;
}
