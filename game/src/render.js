// Top-down rendering of the sheet: pebbled ice, painted lines, the
// house, granite stones with coloured handles, the glossy trail a
// brush leaves, and the aiming line with its predicted curl.
import { SHEET, RINGS, TEAMS } from './config.js';
import { distanceToTee, inHouse, shotRock } from './physics.js';

export const VIEW = { w: 1280, h: 512, left: 30, top: 256, scale: 57.5 };
export function worldToScreen(x, y) {
  return { x: VIEW.left + (x + 0.45) * VIEW.scale, y: VIEW.top - y * VIEW.scale };
}
export function screenToWorld(px, py) {
  return { x: (px - VIEW.left) / VIEW.scale - 0.45, y: (VIEW.top - py) / VIEW.scale };
}

function seededRandom(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function drawBoards(ctx) {
  const wood = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  wood.addColorStop(0, '#5a3d26');
  wood.addColorStop(0.5, '#7a5636');
  wood.addColorStop(1, '#4c331f');
  ctx.fillStyle = wood;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 1;
  for (let x = 0; x < VIEW.w; x += 64) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, VIEW.h); ctx.stroke();
  }
  // Painted rink-side boards, original local sponsors.
  ctx.font = '700 17px Georgia, serif';
  ctx.textAlign = 'center';
  const ads = ['PINE PEAK TEA', 'NORTHLIGHT BAKERY', 'FROSTLINE CURLING CLUB', 'EMBER & OAK', 'GLACIER WATER CO.'];
  ads.forEach((text, i) => {
    const x = 150 + i * 245;
    ctx.fillStyle = i % 2 ? 'rgba(244,247,245,0.85)' : 'rgba(255,214,170,0.9)';
    ctx.fillText(text, x, 30);
    ctx.fillText(ads[(i + 2) % ads.length], x, VIEW.h - 16);
  });
}

function drawIce(ctx) {
  const a = worldToScreen(-0.45, SHEET.halfWidth + 0.55);
  const b = worldToScreen(SHEET.length, -SHEET.halfWidth - 0.55);
  const ice = ctx.createLinearGradient(a.x, 0, b.x, 0);
  ice.addColorStop(0, '#dceef2');
  ice.addColorStop(0.45, '#eef7f8');
  ice.addColorStop(0.8, '#e2f0f4');
  ice.addColorStop(1, '#d4e8ee');
  ctx.fillStyle = ice;
  ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
  // Pebble: the frozen droplets a stone rides on, same every frame.
  const rng = seededRandom(20261228);
  for (let i = 0; i < 2600; i++) {
    const x = a.x + rng() * (b.x - a.x);
    const y = a.y + rng() * (b.y - a.y);
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.5)' : 'rgba(140,180,195,0.28)';
    ctx.beginPath();
    ctx.arc(x, y, 0.8 + rng() * 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(90,140,160,0.5)';
  ctx.lineWidth = 2;
  ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
}

function line(ctx, x, color, width, dash) {
  const top = worldToScreen(x, SHEET.halfWidth);
  const bottom = worldToScreen(x, -SHEET.halfWidth);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.setLineDash(dash || []);
  ctx.beginPath(); ctx.moveTo(top.x, top.y); ctx.lineTo(bottom.x, bottom.y); ctx.stroke();
  ctx.setLineDash([]);
}

function drawHouseAndLines(ctx) {
  const tee = worldToScreen(SHEET.teeX, 0);
  for (const ring of RINGS) {
    ctx.fillStyle = ring.fill;
    ctx.beginPath();
    ctx.arc(tee.x, tee.y, ring.r * VIEW.scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(30,60,80,0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  line(ctx, SHEET.hogX, '#c0392b', 5);
  line(ctx, SHEET.backX, '#33566b', 4);
  line(ctx, SHEET.teeX, 'rgba(51,86,107,0.55)', 2);
  const left = worldToScreen(0, 0), right = worldToScreen(SHEET.length, 0);
  ctx.strokeStyle = 'rgba(51,86,107,0.4)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(left.x, left.y); ctx.lineTo(right.x, right.y); ctx.stroke();
  for (const side of [1, -1]) {
    const p = worldToScreen(0, side * SHEET.halfWidth);
    const q = worldToScreen(SHEET.length, side * SHEET.halfWidth);
    ctx.strokeStyle = '#33566b';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
  }
  // The hack: two rubber footholds the delivery pushes from.
  const hack = worldToScreen(SHEET.hackX - 0.55, 0);
  ctx.fillStyle = '#263238';
  for (const dy of [-16, 16]) {
    ctx.beginPath();
    ctx.roundRect(hack.x - 22, hack.y + dy - 7, 44, 14, 6);
    ctx.fill();
  }
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#8c2f22';
  const hog = worldToScreen(SHEET.hogX, SHEET.halfWidth);
  ctx.fillText('HOG LINE', hog.x, hog.y - 8);
  ctx.fillStyle = '#33566b';
  const back = worldToScreen(SHEET.backX, SHEET.halfWidth);
  ctx.fillText('BACK LINE', back.x, back.y - 8);
  ctx.fillText('TEE', tee.x, tee.y - SHEET.houseR * VIEW.scale - 8);
}

function drawBrushTrail(ctx, trail) {
  // Swept ice turns glossy and pale: a fading ribbon behind the brush.
  for (const p of trail) {
    const s = worldToScreen(p.x, p.y);
    const fade = Math.max(0, 1 - p.age / 5);
    ctx.fillStyle = `rgba(255,255,255,${0.55 * fade})`;
    ctx.beginPath();
    ctx.ellipse(s.x, s.y, 30, 19, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(70,160,200,${0.55 * fade})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(s.x - 20, s.y - 6 + (p.wiggle || 0));
    ctx.lineTo(s.x + 20, s.y + 6 - (p.wiggle || 0));
    ctx.stroke();
  }
}

export function drawStone(ctx, stone, isShotRock) {
  const p = worldToScreen(stone.x, stone.y);
  const r = SHEET.stoneR * VIEW.scale;
  const team = TEAMS[stone.team];
  ctx.fillStyle = 'rgba(20,50,70,0.28)';
  ctx.beginPath();
  ctx.ellipse(p.x + 4, p.y + 6, r, r * 0.82, 0, 0, Math.PI * 2);
  ctx.fill();
  const granite = ctx.createRadialGradient(p.x - r * 0.35, p.y - r * 0.4, r * 0.15, p.x, p.y, r);
  granite.addColorStop(0, '#9fb2ba');
  granite.addColorStop(0.55, '#5f747e');
  granite.addColorStop(1, '#33454e');
  ctx.fillStyle = granite;
  ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(10,25,35,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // The running band and the coloured handle on top.
  ctx.strokeStyle = 'rgba(230,242,246,0.75)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.78, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = team.handle;
  ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.58, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = team.dark;
  ctx.lineWidth = 2;
  ctx.stroke();
  const hx = Math.cos(stone.angle) * r * 0.42;
  const hy = Math.sin(stone.angle) * r * 0.42;
  ctx.strokeStyle = '#f7fbfc';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(p.x - hx, p.y - hy);
  ctx.lineTo(p.x + hx, p.y + hy);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(p.x, p.y, 4, 0, Math.PI * 2); ctx.fill();
  if (stone.number) {
    ctx.font = '800 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = team.dark;
    ctx.fillText(String(stone.number), p.x, p.y - r - 4);
  }
  if (isShotRock) {
    ctx.strokeStyle = '#f2b705';
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 5]);
    ctx.beginPath(); ctx.arc(p.x, p.y, r + 7, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawBrushes(ctx, state) {
  const stone = state.activeStone;
  if (!stone || !state.sweeping) return;
  const speed = Math.hypot(stone.vx, stone.vy);
  if (speed < 0.03) return;
  const dirx = stone.vx / speed, diry = stone.vy / speed;
  for (const side of [-1, 1]) {
    const ahead = side < 0 ? 0.78 : 0.44;
    const bx = stone.x + dirx * ahead - diry * side * 0.44;
    const by = stone.y + diry * ahead + dirx * side * 0.44;
    const p = worldToScreen(bx, by);
    const wiggle = Math.sin(state.time * 26 + side * 2) * 9;
    ctx.save();
    ctx.translate(p.x, p.y + wiggle * 0.4);
    ctx.rotate(Math.atan2(-diry, dirx) + wiggle * 0.012);
    // Shaft angling back to the sweeper's hands, brush head flat on
    // the ice across the stone's path, bristles scrubbing side to side.
    ctx.strokeStyle = '#8a5a2b';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-46, side * 30);
    ctx.stroke();
    ctx.fillStyle = TEAMS[stone.team].dark;
    ctx.beginPath();
    ctx.arc(-52, side * 34, 10, 0, Math.PI * 2); // sweeper, from above
    ctx.fill();
    ctx.fillStyle = '#f2c9a0';
    ctx.beginPath();
    ctx.arc(-52, side * 34, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = TEAMS[stone.team].handle;
    ctx.beginPath();
    ctx.roundRect(-6, -20, 12, 40, 6); // brush head across the path
    ctx.fill();
    ctx.strokeStyle = TEAMS[stone.team].dark;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (let i = -17; i <= 17; i += 5) ctx.fillRect(5, i, 6, 2.5);
    ctx.restore();
  }
}

function drawAim(ctx, state) {
  if (state.phase !== 'aim' || !state.previewPath) return;
  ctx.fillStyle = 'rgba(20,70,100,0.75)';
  state.previewPath.forEach((point, i) => {
    if (i % 2) return;
    const p = worldToScreen(point.x, point.y);
    ctx.beginPath();
    ctx.arc(p.x, p.y, i === state.previewPath.length - 1 ? 6 : 3.2, 0, Math.PI * 2);
    ctx.fill();
  });
  // The skip's broom, held where the player is aiming.
  const broom = worldToScreen(state.aimTarget.x, state.aimTarget.y);
  ctx.strokeStyle = TEAMS[state.turnTeam].dark;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(broom.x, broom.y - 30);
  ctx.lineTo(broom.x, broom.y + 4);
  ctx.stroke();
  ctx.fillStyle = TEAMS[state.turnTeam].handle;
  ctx.beginPath();
  ctx.roundRect(broom.x - 17, broom.y + 2, 34, 11, 4);
  ctx.fill();
}

function drawSparks(ctx, sparks) {
  for (const s of sparks) {
    const p = worldToScreen(s.x, s.y);
    ctx.strokeStyle = `rgba(242,183,5,${Math.max(0, 1 - s.age * 3)})`;
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + s.age * 4;
      const r1 = 8 + s.age * 46;
      ctx.beginPath();
      ctx.moveTo(p.x + Math.cos(a) * r1 * 0.5, p.y + Math.sin(a) * r1 * 0.5);
      ctx.lineTo(p.x + Math.cos(a) * r1, p.y + Math.sin(a) * r1);
      ctx.stroke();
    }
  }
}

export function drawSheet(ctx, state) {
  drawBoards(ctx);
  drawIce(ctx);
  drawHouseAndLines(ctx);
  drawBrushTrail(ctx, state.trail);
  drawAim(ctx, state);
  const rock = shotRock(state.stones);
  const ordered = [...state.stones].filter((s) => s.live)
    .sort((a, b) => distanceToTee(b) - distanceToTee(a));
  for (const stone of ordered) drawStone(ctx, stone, rock && stone.id === rock.id);
  drawBrushes(ctx, state);
  drawSparks(ctx, state.sparks);
  if (state.phase === 'aim') {
    const waiting = { x: SHEET.hackX, y: 0, team: state.turnTeam, angle: state.turn * 0.5, number: state.stoneNumber };
    drawStone(ctx, waiting, false);
  }
  // A small live readout of who is counting, right by the house.
  if (rock && inHouse(rock)) {
    const tee = worldToScreen(SHEET.teeX, 0);
    ctx.font = '800 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    const label = `SHOT ROCK: ${TEAMS[rock.team].name}`;
    const w = ctx.measureText(label).width + 22;
    ctx.beginPath();
    ctx.roundRect(tee.x - w / 2, tee.y + SHEET.houseR * VIEW.scale + 12, w, 26, 8);
    ctx.fill();
    ctx.fillStyle = TEAMS[rock.team].dark;
    ctx.fillText(label, tee.x, tee.y + SHEET.houseR * VIEW.scale + 30);
  }
}
