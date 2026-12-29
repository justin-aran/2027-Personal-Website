// The walk: one camera position per [data-key] section in index.html.
// To change how a room is seen, change its line here.
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// Where the rooms are in the world. The corridor runs straight down from the computer's port,
// which is why falling into the port lands you in it.
export const CORRIDOR_TOP = -0.6;
export const CORRIDOR = { x: 2.5, y: 1.8, length: 54 }; // half width, half height, length
export const PLATES = [ // positions in corridor space; side -1 is the left wall
  { side: -1, y: 0.05, z: -9 },
  { side: 1, y: 0.05, z: -15 },
  { side: -1, y: 0.05, z: -21 },
  { side: 1, y: 0.05, z: -27 },
  { side: -1, y: 0.05, z: -33 },
  { side: 1, y: 0.05, z: -39 },
  { side: -1, y: 0.05, z: -45 },
];
export const MAZE_Y = -96;
export const VIEWPOINT = V(46, MAZE_Y + 48, 76); // the only place the shards line up
export const VIEW_DIR = V(-1, 0.02, -1).normalize();
export const GALLERY = V(8, MAZE_Y + 26, 44); // middle of the three-sided portrait

// Corridor space (x right, y up, -z ahead) to world space (ahead is down)
const hall = (x, y, z) => V(x, CORRIDOR_TOP + z, -y);
const HALL_UP = V(0, 0, -1);
const UP = V(0, 1, 0);

export const ART = V(34, MAZE_Y + 38, 28); // middle of the ring of artwork

const side = V(1, 0, -1).normalize(); // to the right of the final view
const from = (ahead, right, up) =>
  VIEWPOINT.clone().addScaledVector(VIEW_DIR, ahead).addScaledVector(side, right).add(V(0, up, 0));

const beside = (deg, up) => GALLERY.clone().add(V(Math.sin(deg * Math.PI / 180) * 10.5, up, Math.cos(deg * Math.PI / 180) * 10.5)); // a place in front of the portrait

// pos, look, fov (vertical degrees), roll (degrees)
// sx: where the subject sits, as a share of the screen right (+) or left (-) of centre
// sy: the same upwards on portrait screens; focus: distance to the subject; room: page colours
// aim: on the way here, keep looking at the subject instead of turning freely
const keys = {
  entrance:  { pos: V(-1.5, 0.75, 10.4), look: V(0, 3.1, 0), fov: 40, sx: 0.21, sy: -0.03, roll: -3, focus: 9, room: 'day' },
  above:     { pos: V(0, 15, -1.3), look: V(0, 0, -1.3), up: HALL_UP, fov: 36, sx: -0.2, sy: 0.2, roll: 16, focus: 10, room: 'day' },
  dive:      { pos: V(0, 3.3, 0), look: V(0, 0, 0), up: HALL_UP, fov: 92, roll: -40, focus: 2.5, sway: 0.25, room: 'laser' },
  corridor:  { pos: hall(0, -0.35, -1), look: hall(0, -0.05, -20), up: HALL_UP, fov: 68, sx: 0.1, sy: 0.1, roll: -7, focus: 6, room: 'laser' },
  work1:     { pos: hall(1.15, -1.15, -6.7), look: hall(-2.5, 0.12, -9), up: HALL_UP, fov: 50, sx: -0.17, sy: 0.2, roll: 7, room: 'laser' },
  work2:     { pos: hall(-1.9, 1.3, -13.2), look: hall(2.5, -0.02, -15), up: HALL_UP, fov: 46, sx: 0.17, sy: 0.2, roll: 12, room: 'laser' },
  work3:     { pos: hall(2.1, 0.1, -20.9), look: hall(-2.5, 0.05, -21), up: HALL_UP, fov: 46, sx: -0.17, sy: 0.2, roll: 0, room: 'laser' },
  work4:     { pos: hall(-0.5, -0.5, -23.9), look: hall(2.5, 0.05, -27), up: HALL_UP, fov: 50, sx: 0.17, sy: 0.2, lift: -0.03, roll: -10, room: 'laser' },
  work5:     { pos: hall(1.7, 0.75, -31.2), look: hall(-2.5, -0.05, -33), up: HALL_UP, fov: 48, sx: -0.17, sy: 0.2, roll: -8, room: 'laser' },
  work6:     { pos: hall(-1.8, -1.25, -37), look: hall(2.5, 0.1, -39), up: HALL_UP, fov: 48, sx: 0.17, sy: 0.2, roll: -9, room: 'laser' },
  work7:     { pos: hall(1.6, 1.2, -43), look: hall(-2.5, 0, -45), up: HALL_UP, fov: 50, sx: -0.17, sy: 0.2, roll: 9, room: 'laser' },
  threshold: { pos: hall(0, 0, -52), look: hall(0, 0, -98), up: HALL_UP, fov: 60, roll: 20, focus: 8, room: 'dark' },
  plan:      { pos: V(0, MAZE_Y + 39, 0), look: V(0, MAZE_Y, 0), up: HALL_UP, fov: 47, sx: 0.2, sy: 0.25, lift: -0.03, roll: 0, room: 'dark' },
  iso:       { pos: V(56, MAZE_Y + 46, 56), look: V(0, MAZE_Y, 0), fov: 25, sx: -0.23, sy: 0.3, lift: -0.09, roll: 0, sway: 0.35, roomy: 1.3, room: 'dark' },
  // drift: this stop is long (the timeline), so while the page scrolls through it the visitor rises slowly to here
  inside:    { pos: V(-9.5, MAZE_Y + 2.1, 14.5), look: V(2, MAZE_Y + 0.6, -4), drift: { pos: V(-15, MAZE_Y + 19, 23), look: V(1.5, MAZE_Y - 1, 0), roll: 5 }, fov: 58, sx: 0.24, sy: 0.3, lift: -0.31, roll: -11, focus: 9, aim: true, room: 'dark' },
  side1:     { pos: beside(-48, -1.6), look: GALLERY, fov: 31, sx: -0.2, sy: 0.2, roll: 7, aim: true, room: 'end' },
  side2:     { pos: beside(0, 0.2), look: GALLERY, fov: 31, sx: -0.2, sy: 0.2, roll: 0, aim: true, room: 'end' },
  side3:     { pos: beside(48, 1.9), look: GALLERY, fov: 31, sx: -0.2, sy: 0.2, roll: -7, aim: true, room: 'end' },
  art:       { pos: ART.clone().add(V(-3.5, 3.4, 11.5)), look: ART, fov: 38, sx: -0.21, sy: 0.2, roll: -5, roomy: 1.4, aim: true, room: 'end' },
  scatter:   { pos: from(4, 7, 4), look: from(11, 0, 0), fov: 50, sx: -0.31, sy: 0.16, roll: 10, focus: 10, aim: true, room: 'end' },
  turn:      { pos: from(8, -9, -4), look: from(11.5, 0, 0), fov: 44, sx: 0.2, sy: 0.36, roll: -9, focus: 12, room: 'end' },
  aligned:   { pos: VIEWPOINT.clone(), look: from(10, 0, 0), fov: 40, sy: 0.12, lift: 0.15, roll: 0, focus: 9, sway: 0.15, room: 'end' },
};

const m = new THREE.Matrix4(), z = V(0, 0, 1);
for (const k of Object.values(keys)) {
  m.lookAt(k.pos, k.look, k.up ?? UP);
  k.quat = new THREE.Quaternion().setFromRotationMatrix(m)
    .multiply(new THREE.Quaternion().setFromAxisAngle(z, THREE.MathUtils.degToRad(k.roll)));
  if (k.drift) {
    m.lookAt(k.drift.pos, k.drift.look, UP);
    k.drift.quat = new THREE.Quaternion().setFromRotationMatrix(m).multiply(new THREE.Quaternion().setFromAxisAngle(z, THREE.MathUtils.degToRad(k.drift.roll)));
    k.drift.from = { pos: k.pos.clone(), look: k.look.clone(), quat: k.quat.clone(), roll: k.roll };
  }
  k.focus ??= k.pos.distanceTo(k.look);
  k.sx ??= 0; k.sy ??= 0; k.lift ??= 0; k.sway ??= 1; k.roomy ??= 1; // roomy: how much wider to look when the window is not wide
}
export { keys };
