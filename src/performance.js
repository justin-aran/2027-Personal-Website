// What the hologram man does, and where, as the visitor scrolls.
// Each scene is a list of marks. Between marks he moves; between scenes he dissolves and re-forms.
import * as THREE from 'three';
import { pose, blend } from './figure.js';
import { CORRIDOR_TOP, MAZE_Y, VIEWPOINT, VIEW_DIR, GALLERY, ART } from './walk.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const { clamp, smoothstep, lerp } = THREE.MathUtils;
const PI = Math.PI;

const P = {
  sit: pose({ ground: 0, lL: [[.2, -.05, 1], [.08, -1, .12]], lR: [[-.2, -.05, 1], [-.05, -1, .3]], aL: [[.55, -.8, -.3], [.2, -1, .05]], aR: [[-.8, .25, .3], [-.25, 1, .15]], head: [.12, -.25, .1] }),
  sitWave: pose({ ground: 0, lL: [[.2, -.05, 1], [.05, -1, .35]], lR: [[-.2, -.05, 1], [-.08, -1, .05]], aL: [[.55, -.8, -.3], [.2, -1, .05]], aR: [[-.75, .35, .3], [.3, 1, .1]], head: [.12, -.25, -.08] }),
  tuck: pose({ ground: 0, chest: [.5, 0, 0], head: [.3, 0, 0], lL: [[.15, .4, 1], [.05, -.8, -.6]], lR: [[-.15, .4, 1], [-.05, -.8, -.6]], aL: [[.5, -.2, .8], [-.2, -.7, .7]], aR: [[-.5, -.2, .8], [.2, -.7, .7]] }),
  lookUp: pose({ chest: [-.25, 0, 0], head: [-.75, 0, 0], lL: [[.22, -1, .1], [.1, -1, -.05]], lR: [[-.22, -1, -.1], [-.1, -1, -.1]], aL: [[.8, .5, .25], [.45, 1, .3]], aR: [[-.6, -.6, .3], [-.6, .3, .7]] }),
  dive: pose({ ground: 0, head: [-.3, 0, 0], aL: [[.28, 1, .05], [-.12, 1, 0]], aR: [[-.28, 1, .05], [.12, 1, 0]], lL: [[.05, -1, -.05], [.03, -1, -.1]], lR: [[-.05, -1, .02], [-.03, -1, -.25]], fL: [.05, -1, .2], fR: [-.05, -1, .2] }),
  fall: pose({ ground: 0, chest: [-.25, 0, 0], head: [-.4, 0, 0], aL: [[1, .25, -.2], [.25, 1, -.2]], aR: [[-1, .25, -.2], [-.25, 1, -.2]], lL: [[.4, -1, -.3], [.15, -.6, -1]], lR: [[-.4, -1, -.3], [-.15, -.6, -1]], fL: [.1, -.4, -1], fR: [-.1, -.4, -1] }),
  point: pose({ chest: [0, -.3, 0], head: [-.12, -.5, 0], aR: [[-.75, .25, .6], [-.75, .4, .55]], aL: [[.6, -.75, -.2], [-.6, -.6, .5]], lL: [[.2, -1, -.1], [.1, -1, -.12]], lR: [[-.12, -1, .1], [-.05, -1, 0]] }),
  reach: pose({ chest: [.1, -.35, -.05], head: [-.2, -.4, 0], aR: [[-.6, .7, .55], [-.45, .9, .5]], aL: [[.35, -.95, -.2], [.25, -.9, .35]], lL: [[.12, -1, -.35], [.08, -.9, -.55]], lR: [[-.1, -1, .3], [-.03, -1, 0]], fL: [.2, -.7, .8] }),
  lotus: pose({ ground: 0, head: [-.35, .3, 0], lL: [[.8, -.12, .6], [-.9, -.16, .35]], lR: [[-.8, -.12, .6], [.9, -.1, .5]], aL: [[.45, -.8, .35], [.35, -.5, .8]], aR: [[-.45, -.8, .35], [-.35, -.5, .8]], fL: [-.8, 0, .5], fR: [.8, 0, .5] }),
  lotusOpen: pose({ ground: 0, chest: [-.12, 0, 0], head: [-.5, .2, 0], lL: [[.8, -.12, .6], [-.9, -.16, .35]], lR: [[-.8, -.12, .6], [.9, -.1, .5]], aL: [[.9, -.25, .4], [.5, .85, .3]], aR: [[-.9, -.25, .4], [-.5, .85, .3]], fL: [-.8, 0, .5], fR: [.8, 0, .5] }),
  crossed: pose({ chest: [-.05, .1, 0], head: [-.1, -.25, .05], aL: [[.42, -.88, .2], [-.92, .1, .5]], aR: [[-.42, -.88, .25], [.92, .22, .55]], lL: [[.22, -1, .05], [.1, -1, 0]], lR: [[-.1, -1, 0], [-.05, -1, -.05]] }),
  think: pose({ chest: [.12, 0, 0], head: [.12, -.2, .08], aL: [[.35, -.9, .3], [-.92, .05, .5]], aR: [[-.3, -.85, .45], [.32, .85, .42]], lL: [[.14, -1, -.05], [.05, -1, -.1]], lR: [[-.2, -1, .15], [-.1, -1, -.1]] }),
  lunge: pose({ chest: [.3, 0, 0], head: [-.45, 0, 0], lL: [[.12, -.55, 1], [.05, -1, -.1]], lR: [[-.1, -.8, -.75], [-.05, -.55, -1]], fR: [-.05, -.8, .6], aL: [[.35, -.3, -1], [.2, -.75, -.7]], aR: [[-.35, .3, 1], [-.1, .7, .8]] }),
  sprint: pose({ chest: [.3, 0, 0], head: [-.3, 0, 0], lL: [[.1, -.8, -.7], [.05, -.35, -1]], lR: [[-.1, -.1, 1], [-.05, -1, -.35]], fL: [.05, -.8, -.5], aL: [[.35, -.5, .8], [.05, .7, .8]], aR: [[-.35, -.6, -.8], [-.1, -.8, .55]] }),
  present: pose({ chest: [-.12, 0, 0], head: [-.12, 0, 0], aL: [[1, -.05, .35], [.75, .5, .5]], aR: [[-1, -.05, .35], [-.75, .5, .5]], lL: [[.22, -1, .06], [.1, -1, 0]], lR: [[-.22, -1, -.06], [-.1, -1, -.06]] }),
  bow: pose({ hip: [.35, 0, 0], chest: [.6, 0, 0], head: [.35, 0, 0], aL: [[.95, .1, -.45], [.8, .45, -.4]], aR: [[-.3, -.75, .5], [.85, -.2, .5]], lL: [[.12, -1, -.4], [.05, -1, -.3]], lR: [[-.1, -1, .15], [-.03, -1, 0]] }),
  // Leonardo's two overlapping stances
  square: pose({ ground: 0, aL: [[1, 0, 0], [1, 0, 0]], aR: [[-1, 0, 0], [-1, 0, 0]], lL: [[.03, -1, 0], [.02, -1, 0]], lR: [[-.03, -1, 0], [-.02, -1, 0]], fL: [.6, -.5, .6], fR: [-.2, -.7, .7] }),
  circle: pose({ ground: 0, aL: [[.88, .5, 0], [.88, .46, 0]], aR: [[-.88, .5, 0], [-.88, .46, 0]], lL: [[.46, -1, 0], [.44, -1, 0]], lR: [[-.46, -1, 0], [-.44, -1, 0]], fL: [.8, -.5, .3], fR: [-.8, -.5, .3] }),
  titan: pose({ chest: [.1, .15, 0], head: [.4, 0, 0], lL: [[.2, -.45, 1], [.06, -1, -.05]], lR: [[-.2, -1, -.45], [-.08, -1, -.5]], fR: [-.1, -.45, 1], aL: [[.75, -.7, -.35], [.35, -.8, .4]], aR: [[-.75, -.55, .5], [-.4, -.35, 1]] }),
  titanReach: pose({ hip: [.1, 0, 0], chest: [.4, -.1, 0], head: [.25, 0, 0], lL: [[.22, -.6, 1], [.06, -1, -.15]], lR: [[-.2, -1, -.6], [-.08, -.9, -.7]], fR: [-.1, -.6, 1], aL: [[.95, -.2, -.35], [.6, .2, .3]], aR: [[-.45, -.5, 1], [-.1, -.65, 1]] }),
  leap: pose({ ground: 0, chest: [-.2, .15, 0], head: [-.2, 0, 0], lL: [[.15, .12, 1], [.05, .02, 1]], lR: [[-.15, .05, -1], [-.05, .2, -1]], fL: [.05, -.35, 1], fR: [-.05, 0, -1], aL: [[.65, .6, -.35], [.45, .9, -.2]], aR: [[-.65, .35, .75], [-.3, .5, .9]] }),
  spin: pose({ ground: 0, chest: [-.25, -.35, .1], head: [-.35, 0, 0], lL: [[.25, .3, 1], [-.35, -.9, -.15]], lR: [[-.05, -1, -.1], [0, -1, -.15]], fL: [0, -1, .3], fR: [0, -1, .2], aL: [[.35, 1, .1], [-.35, 1, .1]], aR: [[-.35, 1, .1], [.35, 1, .1]] }),
  handstand: pose({ ground: 0, chest: [-.15, 0, 0], head: [-.45, 0, 0], aL: [[.25, 1, .05], [.03, 1, .05]], aR: [[-.25, 1, .05], [-.03, 1, .05]], lL: [[.5, -.75, .75], [.3, -.85, .5]], lR: [[-.35, -.9, -.6], [-.15, -.35, -1]], fL: [.2, -1, .4], fR: [-.1, -.2, -1] }),
  hello: pose({ head: [0, -.2, .08], aR: [[-.8, .35, .2], [-.35, 1, .15]], aL: [[.6, -.78, -.15], [-.65, -.55, .5]], lL: [[.2, -1, .02], [.08, -1, 0]], lR: [[-.1, -1, .06], [-.03, -1, -.04]] }),
  helloWave: pose({ head: [0, -.2, -.08], aR: [[-.75, .45, .2], [.35, 1, .1]], aL: [[.6, -.78, -.15], [-.65, -.55, .5]], lL: [[.2, -1, .02], [.08, -1, 0]], lR: [[-.1, -1, .06], [-.03, -1, -.04]] }),
};

function walking(phase, reach = .5) {
  const s = Math.sin(phase), c = Math.cos(phase), lift = (v) => Math.max(0, v) * .75;
  return pose({
    chest: [.06, s * .14, 0], hip: [0, -s * .1, 0],
    lL: [[.06, -1, s * reach], [.03, -1, s * reach - lift(c) - .08]], lR: [[-.06, -1, -s * reach], [-.03, -1, -s * reach - lift(-c) - .08]],
    fL: [.1, s * .25 - lift(c) * .4, 1], fR: [-.1, -s * .25 - lift(-c) * .4, 1],
    aL: [[.2, -1, -s * reach * .8], [.05, -1, -s * reach * .6 + .4]], aR: [[-.2, -1, s * reach * .8], [-.05, -1, s * reach * .6 + .4]],
  });
}

/* ---------- Rooms he can stand in ---------- */

const m = new THREE.Matrix4();
export const EYE = { o: V(0, 0, 0), q: new THREE.Quaternion() }; // the visitor; main.js keeps it current
const FRAMES = {
  eye: EYE,
  world: { o: V(0, 0, 0), q: new THREE.Quaternion() },
  hall: { o: V(0, CORRIDOR_TOP, 0), q: new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -PI / 2) }, // floor at y -1.8, ahead is -z
  maze: { o: V(0, MAZE_Y, 0), q: new THREE.Quaternion() },
  gallery: { o: GALLERY, q: new THREE.Quaternion() },
  art: { o: ART, q: new THREE.Quaternion() },
  end: { o: VIEWPOINT, q: new THREE.Quaternion().setFromRotationMatrix(m.lookAt(V(0, 0, 0), VIEW_DIR, V(0, 1, 0))) }, // x right, -z ahead
};

export function performance(at, route) {
  const F = -1.8;
  // u: scroll stop. f: room. p: position (tall and small: position and size on portrait screens; narrow: half size, on squarish ones). r: turn in radians [x, y, z]. s: scale. w: a second pose he sways towards while the page is still.
  const scenes = [
    { f: 'world', marks: [
      { u: -1, p: [.15, 4.36, 1.15], r: [0, -.28, 0], s: 1.25, a: P.sit, w: P.sitWave, base: 0 },
      { u: .12, p: [.15, 4.36, 1.15], r: [0, -.28, 0], s: 1.25, a: P.sit, w: P.sitWave, base: 0 },
      { u: .45, p: [-.9, 8.2, 1.2], r: [2.6, .2, 0], s: 1.15, a: P.tuck, base: 0 },
      { u: .84, p: [-1.5, 4.43, .1], r: [0, -.3, 0], s: 1.05, a: P.lookUp, base: 1 },
      { u: 1.06, p: [-1.45, 4.43, .1], r: [0, -.15, 0], s: 1.05, a: P.lookUp, w: P.present, base: 1 },
      { u: 1.32, p: [-.5, 6.1, 0], r: [2.2, .2, 0], s: .75, a: P.tuck, base: 0 },
      { u: 1.5, p: [0, 4.6, 0], r: [PI, 0, 0], s: .3, a: P.dive, base: 0 },
      { u: 1.75, p: [0, 2.2, 0], r: [PI, 1, 0], s: .26, a: P.dive, base: 0 },
      { u: 2.1, p: [0, .7, 0], r: [PI * .72, 2.4, 0], s: .26, a: P.fall, base: 0 },
      { u: 2.45, p: [0, -2.6, 0], r: [PI * .6, 3.4, 0], s: .5, a: P.fall, base: 0 },
    ] },
    { f: 'hall', marks: [ // walks ahead, then stops at the first plate
      { u: 2.62, p: [.45, F, -4.4], r: [0, PI, 0], s: 1, walk: 0, base: 1 },
      { u: 3.35, p: [.2, F, -7.6], r: [0, PI, 0], s: 1, walk: 11, base: 1 },
      { u: 3.72, p: [-1.35, F, -10.6], tall: [-1.75, F, -9.9], r: [0, -.9, 0], s: 1, a: P.point, base: 1 },
      { u: 4.0, p: [-1.45, F, -10.75], tall: [-1.75, F, -9.95], r: [0, -.5, 0], s: 1, a: P.point, w: P.reach, base: 1 },
      { u: 4.4, p: [-1.3, F, -10.9], tall: [-1.75, F, -10.1], r: [0, -.5, 0], s: 1, a: P.reach, base: 1 },
    ] },
    { f: 'hall', marks: [
      { u: 4.6, p: [1.5, F + .55, -15.8], r: [0, .2, 0], s: 1, a: P.lotusOpen, base: 1 },
      { u: 5, p: [1.5, F + .12, -15.8], r: [0, .3, 0], s: 1, a: P.lotus, w: P.lotusOpen, base: 1 },
      { u: 5.4, p: [1.5, F + .6, -15.8], r: [0, .9, 0], s: 1, a: P.lotusOpen, base: 1 },
    ] },
    { f: 'hall', marks: [
      { u: 5.6, p: [-1.75, F, -22.1], r: [0, 1.4, 0], s: 1, a: P.present, base: 1 },
      { u: 5.9, p: [-1.75, F, -22.1], r: [0, .5, 0], s: 1, a: P.crossed, base: 1 },
      { u: 6.1, p: [-1.75, F, -22.1], r: [0, .3, 0], s: 1, a: P.crossed, w: P.think, base: 1 },
      { u: 6.4, p: [-1.75, F, -22.1], r: [0, -.4, 0], s: 1, a: P.think, base: 1 },
    ] },
    { f: 'hall', marks: [
      { u: 6.58, p: [.6, F, -30.4], r: [0, .1, 0], s: 1, a: P.sprint, base: 1 },
      { u: 7, p: [1.15, F, -29.0], r: [0, -.5, 0], s: 1, a: P.lunge, w: P.sprint, base: 1 },
      { u: 7.4, p: [.9, F, -27.6], r: [0, -.6, 0], s: 1, a: P.sprint, base: 1 },
    ] },
    { f: 'hall', marks: [
      { u: 7.6, p: [-1.4, F, -35.2], r: [0, .3, 0], s: 1, a: P.bow, base: 1 },
      { u: 8, p: [-1.35, F, -35.0], r: [0, .35, 0], s: 1, a: P.present, w: P.hello, base: 1 },
      { u: 8.35, p: [-1.35, F, -35.2], r: [0, .7, 0], s: 1, a: P.bow, base: 1 },
    ] },
    { f: 'hall', marks: [ // jumps, as you do at New Year to grow taller
      { u: 8.6, p: [1.35, F, -40.5], r: [0, -.2, 0], s: 1, a: P.lunge, base: 1 },
      { u: 8.85, p: [1.35, F + .75, -40.5], r: [0, .1, 0], s: 1, a: P.leap, base: 1 },
      { u: 9, p: [1.35, F + .5, -40.5], r: [0, .3, 0], s: 1, a: P.leap, w: P.hello, base: 1 },
      { u: 9.4, p: [1.35, F, -40.5], r: [0, .9, 0], s: 1, a: P.lunge, base: 1 },
    ] },
    { f: 'hall', marks: [
      { u: 9.6, p: [-1.4, F, -46.9], r: [0, .9, 0], s: 1, a: P.bow, base: 1 },
      { u: 10, p: [-1.35, F, -46.8], r: [0, .4, 0], s: 1, a: P.present, w: P.reach, base: 1 },
      { u: 10.35, p: [-1.35, F, -47], r: [0, .1, 0], s: 1, a: P.lookUp, base: 1 },
    ] },
    { f: 'hall', twin: P.square, marks: [ // hangs in the dark between the corridor and the maze
      { u: 10.6, p: [0, .1, -60.5], r: [0, -1.5, 0], s: 3.4, a: P.fall, base: 0 },
      { u: 10.9, p: [0, .1, -60], r: [0, -.2, 0], s: 3.4, a: P.circle, base: 0 },
      { u: 11.1, p: [0, .1, -60], r: [0, .15, 0], s: 3.4, a: P.circle, base: 0 },
      { u: 11.5, p: [0, .1, -59], r: [0, 1.6, 0], s: 3.4, a: P.fall, base: 0 },
    ] },
    { f: 'maze', route: true, from: 11.6, to: 13.35, marks: [] }, // runs the maze at the tip of the laser
    { f: 'maze', marks: [ // and then he is the size of the building
      { u: 13.6, p: [5.2, 0, 1.4], tall: [3.6, 0, -2], small: .45, r: [0, -.35, 0], s: 5, a: P.titanReach, base: 0 },
      { u: 14, p: [4.6, 0, 3.4], tall: [3, 0, -1], small: .45, r: [0, -.45, 0], s: 5, a: P.titan, w: P.titanReach, base: 0 },
      { u: 14.35, p: [4.4, 0, 4.4], tall: [2.8, 0, 0], small: .45, r: [0, -.5, 0], s: 5, a: P.titanReach, base: 0 },
    ] },
    { f: 'eye', marks: [ // tumbles beside the visitor from one room to the next
      { u: 14.35, p: [.9, -2.2, -6], r: [0, -.4, 0], s: 1.5, a: P.titanReach, base: 0 },
      { u: 14.47, p: [.5, -.5, -6], r: [2.2, .4, 0], s: 1.5, a: P.tuck, base: 0 },
      { u: 14.62, p: [0, .4, -6.5], r: [5.2, .8, 0], s: 1.5, a: P.tuck, base: 0 },
      { u: 14.8, p: [-.3, .2, -8], r: [6.4, 1.5, 0], s: 1.7, a: P.leap, base: 0 },
    ] },
    { f: 'gallery', marks: [ // looks at the portraits with the visitor
      { u: 14.8, p: [2.05, -2.1, .2], tall: [2.2, -2.1, -.5], small: .7, narrow: [1.05, -2.1, .75], r: [0, -.9, 0], s: 1.45, a: P.lookUp, base: 1 },
      { u: 15, p: [2.05, -2.1, .2], tall: [2.2, -2.1, -.5], small: .7, narrow: [1.05, -2.1, .75], r: [0, -1.1, 0], s: 1.45, a: P.think, w: P.crossed, base: 1 },
      { u: 16, p: [2.2, -2.1, .3], tall: [2.2, -2.1, -.5], small: .7, narrow: [1.05, -2.1, .75], r: [0, -.5, 0], s: 1.45, a: P.point, w: P.lookUp, base: 1 },
      { u: 17, p: [2.3, -2.1, -.4], tall: [2.2, -2.1, -.5], small: .7, narrow: [1.05, -2.1, .75], r: [0, .5, 0], s: 1.45, a: P.crossed, w: P.hello, base: 1 },
      { u: 17.55, p: [2.3, -1.4, -.4], tall: [2.2, -1.4, -.5], small: .7, narrow: [1.05, -2.1, .75], r: [0, 1.4, 0], s: 1.45, a: P.leap, base: 0 },
    ] },
    { f: 'art', marks: [ // the axle of the zoetrope
      { u: 17.55, p: [0, -1.5, 0], r: [0, -2, 0], s: 1.5, a: P.tuck, base: 0 },
      { u: 17.85, p: [0, -1.5, 0], r: [0, -.6, 0], s: 1.5, a: P.present, base: 1 },
      { u: 18, p: [0, -1.5, 0], r: [0, -.25, 0], s: 1.5, a: P.present, w: P.hello, base: 1 },
      { u: 18.55, p: [0, -1.2, 0], r: [0, 1.6, 0], s: 1.5, a: P.spin, base: 0 },
    ] },
    { f: 'end', marks: [ // one leap, held still while the visitor circles it
      { u: 18.55, p: [.6, -.2, -11], r: [0, 1.3, 0], s: 2.5, a: P.leap, base: 0 },
      { u: 19, p: [.4, .3, -11], r: [.1, 1.5, 0], s: 2.5, a: P.leap, base: 0 },
      { u: 19.5, p: [.2, .6, -11], r: [1.6, 2.6, .3], s: 2.4, a: P.spin, base: 0 },
      { u: 20, p: [0, .7, -11.4], r: [PI, 3.6, 0], s: 2.4, a: P.handstand, w: P.spin, base: 0 },
      { u: 20.4, p: [0, .6, -11.4], r: [PI * 1.6, 4.6, 0], s: 2.2, a: P.tuck, base: 0 },
    ] },
    { f: 'end', last: true, marks: [
      { u: 20.6, p: [3.95, -1.1, -9], tall: [0, 1.35, -9], small: .5, r: [0, .6, 0], s: 1.45, a: P.bow, base: 1 },
      { u: 21, p: [3.95, -1.1, -9], tall: [0, 1.35, -9], small: .5, r: [0, -.25, 0], s: 1.45, a: P.hello, w: P.helloWave, base: 1 },
      { u: 22, p: [3.95, -1.1, -9], tall: [0, 1.35, -9], small: .5, r: [0, -.25, 0], s: 1.45, a: P.hello, w: P.helloWave, base: 1 },
    ] },
  ];
  // Marks are written against the default order of stops; fail loudly if index.html and this file disagree
  if (at.aligned !== 21) console.warn('performance.js: the number of stops changed, so the marks need retiming');

  const spot = (mark, shape) => mark[shape] || mark.p; // shape of the window: 'tall', 'narrow' or 'wide'
  const doing = (mark, sway) => (mark.walk !== undefined ? walking(mark.walk) : mark.w ? blend(mark.a, mark.w, sway) : mark.a);

  function place(frame, p, r, s) {
    const f = FRAMES[frame], q = f.q.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...r, 'YXZ')));
    return { pos: V(...p).applyQuaternion(f.q).add(f.o), quat: q, scale: s };
  }

  // Where he is at scroll position u, at a given time. twin asks for the second stance where a scene has one.
  return function stateAt(u, time, shape, drawn, twin) {
    const scene = scenes.find((s) => u >= (s.from ?? s.marks[0].u) && u <= (s.to ?? s.marks.at(-1).u));
    if (!scene) return null;
    const start = scene.from ?? scene.marks[0].u, end = scene.to ?? scene.marks.at(-1).u;
    const gone = Math.max(1 - smoothstep(u, start, start + .16), scene.last ? 0 : smoothstep(u, end - .14, end));
    if (scene.route) {
      const x = clamp(drawn, 0, .9999) * (route.length - 1), i = Math.floor(x), t = x - i, [ax, az] = route[i], [bx, bz] = route[i + 1];
      const next = route[Math.min(i + 2, route.length - 1)], ang = Math.atan2(bx - ax, bz - az);
      let turn = Math.atan2(next[0] - bx, next[1] - bz) - ang; turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      const yaw = i + 2 < route.length ? ang + turn * smoothstep(t, .5, 1) : ang;
      const idle = drawn > .999 || drawn < .001;
      return { ...place('maze', [ax + (bx - ax) * t, 0, az + (bz - az) * t], [0, yaw, 0], 2), pose: idle ? P.hello : walking(x * 3.3, .85), gone, base: 1 };
    }
    const k = scene.marks, i = clamp(k.findIndex((n) => n.u > u) - 1, 0, k.length - 2), a = k[i], b = k[i + 1];
    const f = clamp((u - a.u) / (b.u - a.u), 0, 1), t = lerp(f, smoothstep(f, 0, 1), .7);
    const mix = (x, y) => x.map((v, n) => lerp(v, y[n], t));
    const size = (n) => n.s * (shape === 'tall' && n.small ? n.small : shape === 'narrow' && n.narrow ? .5 : 1);
    const now = place(scene.f, mix(spot(a, shape), spot(b, shape)), mix(a.r, b.r), lerp(size(a), size(b), t));
    const sway = .5 - .5 * Math.cos(time * 1.5);
    now.pose = a.walk !== undefined && b.walk !== undefined ? walking(lerp(a.walk, b.walk, f)) : blend(doing(a, sway), doing(b, sway), t);
    if (twin && scene.twin) now.pose = blend(now.pose, scene.twin, 1 - Math.abs(f - .5) * (i === 1 ? 0 : 1));
    now.gone = gone; now.base = lerp(a.base, b.base, t);
    return now;
  };
}
