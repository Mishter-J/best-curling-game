// Stone physics: pebble friction, turn-driven curl, sweeping that
// warms the ice ahead of the stone, and elastic granite collisions.
import { SHEET, ICE } from './config.js';

let nextStoneId = 1;
export function makeStone(team, x, y) {
  return {
    id: nextStoneId++, team, x, y, vx: 0, vy: 0,
    angle: 0, spin: 0, moving: false, live: true, delivered: false,
  };
}
export function cloneStones(stones) {
  return stones.map((s) => ({ ...s }));
}
export function stoneSpeed(s) { return Math.hypot(s.vx, s.vy); }
export function distanceToTee(s) { return Math.hypot(s.x - SHEET.teeX, s.y); }
export function inHouse(s) { return distanceToTee(s) <= SHEET.houseR + SHEET.stoneR; }
export function inFreeGuardZone(s) {
  return s.x > SHEET.hogX && s.x < SHEET.teeX && !inHouse(s)
    && Math.abs(s.y) < SHEET.halfWidth;
}

// One fixed step. sweptIds holds stones with brushes working ahead of
// them this step; events collects collisions for sound and sparks.
export function stepStones(stones, dt, sweptIds, events) {
  for (const s of stones) {
    if (!s.live) continue;
    const speed = stoneSpeed(s);
    if (speed <= 0) { s.moving = false; continue; }
    s.moving = true;
    const swept = sweptIds && sweptIds.has(s.id);
    // Curl grows as the stone slows: the running band grips late.
    const lateGrip = 0.3 + 0.7 * Math.max(0, 1 - speed / 2.7);
    const curlAccel = s.spin * ICE.curl * lateGrip * (swept ? ICE.sweptCurl : 1);
    const px = -s.vy / speed, py = s.vx / speed; // left of travel
    s.vx += px * curlAccel * dt;
    s.vy += py * curlAccel * dt;
    // Friction opposes travel and never reverses a stone.
    const drag = ICE.friction * (swept ? ICE.sweptFriction : 1);
    const newSpeed = Math.max(0, stoneSpeed(s) - drag * dt);
    if (newSpeed < ICE.stopSpeed) { s.vx = 0; s.vy = 0; s.moving = false; }
    else {
      const k = newSpeed / stoneSpeed(s);
      s.vx *= k; s.vy *= k;
    }
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.angle += s.spin * dt * 0.55;
    s.spin *= Math.max(0, 1 - 0.05 * dt);
  }
  collideStones(stones, events);
  retireOutStones(stones);
}

export function collideStones(stones, events) {
  const minDist = SHEET.stoneR * 2;
  for (let i = 0; i < stones.length; i++) {
    const a = stones[i];
    if (!a.live) continue;
    for (let j = i + 1; j < stones.length; j++) {
      const b = stones[j];
      if (!b.live) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 >= minDist * minDist || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d, ny = dy / d;
      // Separate the overlap evenly, then exchange the normal parts
      // of velocity: equal masses, near-elastic granite.
      const push = (minDist - d) / 2;
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;
      const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rel >= 0) continue;
      const impulse = (-(1 + ICE.restitution) / 2) * rel;
      a.vx -= impulse * nx; a.vy -= impulse * ny;
      b.vx += impulse * nx; b.vy += impulse * ny;
      // A glancing hit hands some turn across, as real stones do.
      const spinGift = impulse * 0.12;
      b.spin += a.spin * spinGift;
      a.spin *= 1 - Math.abs(spinGift) * 0.5;
      a.moving = stoneSpeed(a) > 0;
      b.moving = stoneSpeed(b) > 0;
      if (events) events.push({ type: 'hit', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, power: Math.abs(rel) });
    }
  }
}

export function retireOutStones(stones) {
  for (const s of stones) {
    if (!s.live) continue;
    if (Math.abs(s.y) > SHEET.halfWidth + SHEET.stoneR) s.live = false;
    if (s.x - SHEET.stoneR > SHEET.backX) s.live = false;
    if (s.x < -0.6) s.live = false;
  }
}

// A delivered stone that stops short of the hog line, untouched, is
// removed. Returns true when the hog rule took it.
export function applyHogRule(stone, wasTouched) {
  if (!wasTouched && stone.live && stone.x + SHEET.stoneR < SHEET.hogX) {
    stone.live = false;
    return true;
  }
  return false;
}

export function allStopped(stones) {
  return stones.every((s) => !s.live || stoneSpeed(s) === 0);
}

// Run a whole delivery on a clone: the AI plans with this, and the
// aiming line previews with it, so both obey the same ice.
export function simulateDelivery(stones, shot, swept = false) {
  const sim = cloneStones(stones);
  const stone = makeStone(shot.team, SHEET.hackX, 0);
  stone.vx = Math.cos(shot.aim) * shot.speed;
  stone.vy = Math.sin(shot.aim) * shot.speed;
  stone.spin = shot.turn;
  stone.delivered = true;
  sim.push(stone);
  const sweptIds = swept ? new Set([stone.id]) : null;
  const path = [{ x: stone.x, y: stone.y }];
  const dt = 1 / 240;
  let touched = false;
  const events = [];
  for (let step = 0; step < 240 * 30 && !allStopped(sim); step++) {
    events.length = 0;
    stepStones(sim, dt, sweptIds, events);
    if (events.length) touched = true;
    if (step % 14 === 0) path.push({ x: stone.x, y: stone.y });
  }
  applyHogRule(stone, touched);
  path.push({ x: stone.x, y: stone.y });
  return { stones: sim, stone, path, touched };
}

// End scoring: only the team holding shot rock scores, one point for
// each of its stones nearer the button than the opponent's best.
export function scoreEnd(stones) {
  const counting = stones.filter((s) => s.live && inHouse(s))
    .sort((a, b) => distanceToTee(a) - distanceToTee(b));
  if (!counting.length) return { team: -1, points: 0, counting: [] };
  const winner = counting[0].team;
  const bestOther = counting.find((s) => s.team !== winner);
  const limit = bestOther ? distanceToTee(bestOther) : Infinity;
  const mine = counting.filter((s) => s.team === winner && distanceToTee(s) < limit);
  return { team: winner, points: mine.length, counting: mine };
}
export function shotRock(stones) {
  const live = stones.filter((s) => s.live && inHouse(s));
  if (!live.length) return null;
  return live.reduce((best, s) => (distanceToTee(s) < distanceToTee(best) ? s : best));
}
