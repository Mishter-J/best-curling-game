// Staged positions for the maker's screenshots (?shot=1..4). Each is
// a real position from a real end, frozen mid-slide or mid-aim, so
// the pictures show the sheet, the house, both teams' stones, a
// brush trail, and the end, hammer and score exactly as in play.
import { makeStone } from './physics.js';

function placed(team, x, y, number, angle) {
  const s = makeStone(team, x, y);
  s.number = number;
  s.angle = angle;
  s.delivered = true;
  return s;
}
function brushTrail(fromX, toX, baseY, bend) {
  const trail = [];
  for (let i = 0; i <= 26; i++) {
    const t = i / 26;
    trail.push({
      x: fromX + (toX - fromX) * t,
      y: baseY + bend * t * t + Math.sin(i * 1.7) * 0.05,
      age: (1 - t) * 3.4,
      wiggle: Math.sin(i * 2.3) * 5,
    });
  }
  return trail;
}

export function stageScreenshot(state, which) {
  state.frozen = true;
  state.sparks = [];
  if (which === 1) {
    // Cover: sixth end, Ember sweeping a draw around a centre guard
    // into a house already holding shot rock for Glacier.
    state.end = 6; state.scores = [5, 3]; state.hammer = 1;
    state.thrown = [5, 5]; state.deliveryIndex = 10; state.turnTeam = 0;
    state.phase = 'sliding'; state.sweeping = true; state.time = 4.2;
    state.stones = [
      placed(1, 16.72, 0.18, 4, 0.7), placed(0, 17.28, -0.42, 3, 2.1),
      placed(1, 17.62, 0.66, 5, 1.2), placed(0, 16.05, -0.95, 2, 0.2),
      placed(1, 15.35, 1.18, 3, 2.8), placed(0, 14.55, 0.12, 5, 1.6),
      placed(1, 13.9, -1.25, 2, 0.9), placed(0, 18.35, -1.05, 4, 2.4),
      placed(1, 18.15, 1.35, 1, 0.4),
    ];
    const sliding = placed(0, 12.85, -0.52, 6, 0.35);
    sliding.vx = 1.55; sliding.vy = 0.1; sliding.spin = 1; sliding.moving = true;
    state.stones.push(sliding);
    state.activeStone = sliding;
    state.trail = brushTrail(7.5, 13.45, -0.72, 0.24);
    state.message = 'Sweep! Hold the line around the guard — draw to the four foot.';
  } else if (which === 2) {
    // Aiming: the predicted curl bends around the guard to the button.
    state.end = 3; state.scores = [2, 2]; state.hammer = 0;
    state.thrown = [3, 4]; state.deliveryIndex = 7; state.turnTeam = 0;
    state.phase = 'aim'; state.sweeping = false; state.time = 1.1;
    state.turn = 1; state.weight = 2.55; state.shotKind = 'draw';
    state.aimTarget = { x: 16.85, y: -0.68 };
    state.stones = [
      placed(1, 16.9, 0.34, 3, 1.9), placed(0, 17.55, -0.7, 2, 0.5),
      placed(1, 14.7, 0.42, 2, 2.6), placed(0, 15.6, 1.3, 3, 1.1),
      placed(1, 18.3, 0.95, 4, 0.1), placed(0, 13.8, -1.15, 1, 2.2),
      placed(1, 16.15, -1.35, 1, 1.4),
    ];
    state.trail = brushTrail(9.5, 13.2, 0.85, -0.3);
    state.message = 'Draw around the centre guard. The dotted line is the curl your turn will take.';
  } else if (which === 3) {
    // Last stone of the match, hammer in hand, takeout weight flying.
    state.end = 8; state.scores = [6, 6]; state.hammer = 0;
    state.thrown = [7, 8]; state.deliveryIndex = 15; state.turnTeam = 0;
    state.phase = 'sliding'; state.sweeping = true; state.time = 7.7;
    state.stones = [
      placed(1, 16.8, 0.12, 8, 0.8), placed(0, 17.4, -0.55, 7, 2.0),
      placed(1, 17.7, 0.72, 6, 1.5), placed(0, 16.1, 0.95, 5, 0.3),
      placed(1, 15.2, -0.2, 7, 2.9), placed(0, 18.25, -1.2, 6, 1.0),
      placed(1, 14.45, 1.05, 4, 2.3), placed(0, 15.85, -1.45, 4, 0.6),
      placed(1, 18.4, 1.3, 5, 1.8),
    ];
    const flying = placed(0, 14.9, -0.34, 8, 0.2);
    flying.vx = 2.9; flying.vy = 0.16; flying.spin = -1; flying.moving = true;
    state.stones.push(flying);
    state.activeStone = flying;
    state.trail = brushTrail(8.5, 15.5, -0.5, 0.18);
    state.sparks = [{ x: 15.2, y: -0.2, age: 0.12 }];
    state.message = 'Hammer stone, takeout weight — sweep to hold the line on shot rock!';
  } else {
    // The measure: a crowded house at the end of the seventh.
    state.end = 7; state.scores = [5, 5]; state.hammer = 1;
    state.thrown = [8, 7]; state.deliveryIndex = 15; state.turnTeam = 1;
    state.phase = 'aim'; state.sweeping = false; state.time = 2.0;
    state.turn = -1; state.weight = 2.55; state.shotKind = 'draw';
    state.aimTarget = { x: 16.85, y: 0.46 };
    state.stones = [
      placed(0, 16.78, -0.1, 8, 0.4), placed(1, 17.15, 0.42, 8, 1.7),
      placed(0, 17.5, -0.68, 6, 2.5), placed(1, 16.2, 0.8, 5, 0.9),
      placed(0, 15.75, -0.35, 7, 1.3), placed(1, 18.1, -0.5, 7, 2.1),
      placed(0, 14.6, 0.15, 3, 0.2), placed(1, 15.35, 1.25, 4, 2.7),
      placed(0, 18.35, 0.95, 5, 1.0), placed(1, 13.95, -1.2, 3, 0.5),
    ];
    state.trail = brushTrail(10.5, 14.9, -0.25, 0.2);
    state.message = 'Hammer stone of the seventh: Ember counts two, Glacier draws to tie the match.';
  }
  return state;
}
