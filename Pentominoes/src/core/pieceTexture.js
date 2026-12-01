import { COLS, ROWS, SAMPLE, LETTERS, pointsFor } from './puzzle.js';

// Linear transforms in SVG order: x' = a*x + c*y, y' = b*x + d*y.
// Keep all eight orientations, including those indistinguishable by shape (X, I, etc.).
export const ORIENTATIONS = [
  [1, 0, 0, 1], [0, 1, -1, 0], [-1, 0, 0, -1], [0, -1, 1, 0],
  [-1, 0, 0, 1], [0, -1, -1, 0], [1, 0, 0, -1], [0, 1, 1, 0],
];
const ACTIONS = { rotate: ORIENTATIONS[1], rotateCCW: ORIENTATIONS[3], horizontal: ORIENTATIONS[4], vertical: ORIENTATIONS[6] };
const mul = ([a,b,c,d], [e,f,g,h]) => [a*e+c*f, b*e+d*f, a*g+c*h, b*g+d*h];
const same = (a, b) => a.every((n, i) => n === b[i]);
const key = (points) => points.map(([x,y]) => `${x},${y}`).sort().join(';');

function oriented(letter, matrix) {
  const [a,b,c,d] = matrix;
  const points = pointsFor(letter).map(([x,y]) => [a*x+c*y, b*x+d*y]);
  const minX = Math.min(...points.map(([x]) => x)), minY = Math.min(...points.map(([,y]) => y));
  return points.map(([x,y]) => [x-minX, y-minY]);
}
export function orientationMatches(letter, points, index) {
  return Number.isInteger(index) && index >= 0 && index < 8 && key(oriented(letter, ORIENTATIONS[index])) === key(points);
}
// Legacy drafts stored only geometry; symmetric pieces cannot reveal the old
// face orientation, so choose a deterministic matching orientation.
export function inferOrientation(letter, points) {
  const index = ORIENTATIONS.findIndex((_, i) => orientationMatches(letter, points, i));
  return index < 0 ? 0 : index;
}
export function turnOrientation(letter, points, previous, action) {
  const index = orientationMatches(letter, points, previous) ? previous : inferOrientation(letter, points);
  return ORIENTATIONS.findIndex((m) => same(m, mul(ACTIONS[action], ORIENTATIONS[index])));
}

// Affine transform from the canonical piece's square coordinates into its
// normalized oriented coordinates. Transform centers to handle reflections.
function affine(letter, matrix) {
  const [a,b,c,d] = matrix;
  const centers = pointsFor(letter).map(([x,y]) => [a*(x+.5)+c*(y+.5), b*(x+.5)+d*(y+.5)]);
  return [a,b,c,d, .5-Math.min(...centers.map(([x]) => x)), .5-Math.min(...centers.map(([,y]) => y))];
}
function compose([a,b,c,d,e,f], [g,h,i,j,k,l]) {
  return [a*g+c*h,b*g+d*h,a*i+c*j,b*i+d*j,a*k+c*l+e,b*k+d*l+f];
}
function inverse([a,b,c,d,e,f]) {
  const det = a*d-b*c;
  return [d/det,-b/det,-c/det,a/det,(c*f-d*e)/det,(b*e-a*f)/det];
}
const LID = Object.fromEntries(LETTERS.map((letter) => {
  const cells = [...SAMPLE].flatMap((l, i) => l === letter ? [[i % COLS, Math.floor(i / COLS)]] : []);
  const x = Math.min(...cells.map(([x]) => x)), y = Math.min(...cells.map(([,y]) => y));
  const index = inferOrientation(letter, cells.map(([cx,cy]) => [cx-x,cy-y]));
  const m = affine(letter, ORIENTATIONS[index]);
  m[4] += x; m[5] += y;
  return [letter, m];
}));

// Maps the entire lid image into the piece's current local coordinate space.
export function textureTransform(letter, points, orientation, unit = 8) {
  const index = orientationMatches(letter, points, orientation) ? orientation : inferOrientation(letter, points);
  const m = compose(affine(letter, ORIENTATIONS[index]), inverse(LID[letter]));
  return [m[0],m[1],m[2],m[3],m[4]*unit,m[5]*unit].map((n) => n || 0);
}
export const TEXTURE_BOARD = { width: COLS, height: ROWS };
