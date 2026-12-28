// Frostline Curling Club - sheet geometry, teams and shot weights.
// The sheet is compressed along its length so the whole rink, hack to
// house, fits a desktop screen seen from above; widths, the house and
// the stones keep their true proportions to one another.
export const SHEET = {
  length: 20.4,          // metres of ice shown, hack end to back boards
  halfWidth: 2.55,       // centre line to side line
  hackX: 1.35,           // where a stone is delivered from
  hogX: 11.9,            // far hog line: a stone must cross it to stay
  teeX: 16.85,           // centre of the house
  backX: 19.15,          // back line: fully past it and the stone is out
  houseR: 1.83,          // twelve-foot ring
  stoneR: 0.29,
};
export const RINGS = [
  { r: 1.83, fill: '#1d7f9e', name: 'twelve foot' },
  { r: 1.22, fill: '#f4f7f5', name: 'eight foot' },
  { r: 0.61, fill: '#e4572e', name: 'four foot' },
  { r: 0.16, fill: '#f4f7f5', name: 'button' },
];
export const TEAMS = [
  { id: 0, name: 'EMBER', short: 'EMB', handle: '#e4572e', dark: '#9c3418', light: '#ffb59d' },
  { id: 1, name: 'GLACIER', short: 'GLA', handle: '#1d7f9e', dark: '#0f4d63', light: '#a8e0ef' },
];
export const ICE = {
  friction: 0.21,        // m/s^2 of pebble drag on a fresh sheet
  sweptFriction: 0.62,   // sweeping multiplies drag by this
  curl: 0.028,           // lateral m/s^2 at full turn: about half a metre of bend on a draw
  sweptCurl: 0.34,       // sweeping straightens the line to this share
  restitution: 0.94,     // granite on granite is nearly elastic
  stopSpeed: 0.012,
};
export const WEIGHTS = [
  { id: 'guard', label: 'Guard', speed: 2.36, blurb: 'stop short of the house, on the centre line' },
  { id: 'draw', label: 'Draw', speed: 2.55, blurb: 'settle on the button' },
  { id: 'freeze', label: 'Freeze', speed: 2.63, blurb: 'kiss a stone and stay against it' },
  { id: 'takeout', label: 'Takeout', speed: 3.55, blurb: 'remove a stone, roll out' },
  { id: 'peel', label: 'Peel', speed: 4.25, blurb: 'clear guards, both leave' },
];
export const DIFFICULTY = {
  rookie: { label: 'Rookie skip', aimError: 0.055, weightError: 0.075, plans: 26 },
  club: { label: 'Club skip', aimError: 0.028, weightError: 0.04, plans: 64 },
  champion: { label: 'Champion skip', aimError: 0.013, weightError: 0.02, plans: 130 },
};
export const STONES_PER_END = 8;
export const DEFAULT_ENDS = 8;
export function speedForDistance(distance, sweptShare = 0) {
  const drag = ICE.friction * (1 - sweptShare * (1 - ICE.sweptFriction));
  return Math.sqrt(Math.max(0, 2 * drag * distance));
}
export function distanceForSpeed(speed) {
  return (speed * speed) / (2 * ICE.friction);
}
