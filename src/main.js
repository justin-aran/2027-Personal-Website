import * as THREE from 'three';
import { keys, CORRIDOR_TOP } from './walk.js';
import { atrium, corridor, maze, shards, measureLines } from './rooms.js';
import { figure } from './figure.js';
import { performance as staging, EYE } from './performance.js';
import { lens as optics } from './lens.js';
import { glass as glassware, PANES } from './glass.js';
import { portraits, standee, impossible, rings, streaks, zoetrope } from './pictures.js';
import { sound } from './sound.js';
import { theme, isNight } from './theme.js';
import { motion, whereabouts } from './motion.js';

const { clamp, smoothstep, lerp, radToDeg, degToRad } = THREE.MathUtils;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const canvas = document.getElementById('stage');
const sections = [...document.querySelectorAll('[data-key]')];
const names = sections.map((s) => s.dataset.key);
const swinging = [...document.querySelectorAll('.work, .right, .left')];
const stops = names.map((n) => keys[n]);
const at = Object.fromEntries(names.map((n, i) => [n, i]));

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
} catch {
  document.documentElement.classList.add('flat'); // readable page without the museum
}
motion();
theme(document.getElementById('theme'));
if (renderer) start();

async function start() {
  // The wall and the last word are drawn with the display face, so wait for it (but not forever)
  await Promise.race([
    document.fonts.load('ultra-expanded 800 100px "Anybody Variable"', 'Justin Hello'),
    new Promise((r) => setTimeout(r, 3000)),
  ]).catch(() => {});

  const shared = { uTime: { value: 8 }, uStir: { value: 0 }, uSpeed: { value: 0 }, uBoot: { value: 1 }, uNight: { value: +isNight() } };
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, .05, 260);
  const rooms = {
    atrium: atrium(document.querySelector('h1').textContent.trim(), shared),
    corridor: corridor(shared),
    maze: maze(shared),
    shards: shards('Hello', shared),
    lines: measureLines(),
    portraits: portraits('./me/pup.webp', './me/gdg.webp', './me/sk.webp'),
    standee: standee('./me/wave.webp', 1476 / 800, shared),
    impossible: impossible(innerWidth < innerHeight),
    rings: rings(),
    streaks: streaks(shared),
    zoetrope: zoetrope(['afk', 'festival', 'wika', 'stem', 'citadel', 'camp', 'alpas', 'sinag']),
  };
  const man = figure(shared), stateAt = staging(at, rooms.maze.userData.route), view = optics(renderer), glass = glassware(shared);
  const locate = whereabouts(sections), ripple = { age: 9, x: .5, y: .5, force: 1 };
  const drop = (x, y, force) => { if (!calm.matches) Object.assign(ripple, { age: 0, x, y, force }); };
  addEventListener('click', (e) => { if (e.detail) drop(e.clientX / innerWidth, 1 - e.clientY / H, .7); }); // the room answers every click
  const noise = sound(document.getElementById('sound'));
  scene.add(...Object.values(rooms), man.root);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const ground = { day: '#e9e8e4', laser: '#5c0500', dark: '#08070a', end: '#e9e8e4' };
  for (const k in ground) ground[k] = new THREE.Color(ground[k]);
  const paint = { day: ground.day.clone(), night: new THREE.Color('#0e0c13'), frame: new THREE.Color('#131114'), pale: new THREE.Color('#4d4959') };
  let dusk = null;
  function nightfall(n) { // 0 day .. 1 night: everything in the daylight rooms that has to change
    dusk = n; shared.uNight.value = n; rooms.atrium.userData.light(n);
    ground.day.lerpColors(paint.day, paint.night, n); ground.end.copy(ground.day);
    for (const r of [rooms.portraits, rooms.zoetrope]) r.userData.frame.color.lerpColors(paint.frame, paint.pale, n);
  }
  nightfall(shared.uNight.value);
  const bg = scene.background = ground.day.clone();
  rooms.maze.userData.ground.value = rooms.corridor.userData.ground.value = bg; // both dissolve into the room colour

  let W, H, portrait, shape, centres, middles, quality = 1;

  // Portrait screens see a wider cone, with the subject above the words instead of beside them
  function lens(fov, sx, sy, lift) {
    const spread = portrait ? clamp(.98 / camera.aspect, 1.3, 1.75) : clamp(1.45 / camera.aspect, 1, 1.4);
    camera.fov = Math.min(100, radToDeg(2 * Math.atan(Math.tan(degToRad(fov) / 2) * spread)));
    camera.setViewOffset(W, H, portrait ? 0 : -sx * W, (portrait ? sy : lift) * H, W, H); // also updates the projection
  }

  // Hang the name in the wall space left free by the header, the computer and the intro,
  // as seen from the entrance. Works backwards from screen to wall, so it fits any window.
  function hangName(name) {
    const { pos, quat, fov, sx, sy, lift } = keys.entrance, WALL = -4.97;
    camera.position.copy(pos); camera.quaternion.copy(quat);
    lens(fov, sx, sy, lift); camera.updateMatrixWorld();
    const p = new THREE.Vector3();
    const onScreen = (x, y) => p.set(x, y, 0).project(camera);
    const onWall = (x, y) => {
      p.set(x, y, .5).unproject(camera).sub(pos);
      return p.multiplyScalar((WALL - pos.z) / p.z).add(pos);
    };
    const intro = document.querySelector('.intro');
    const introTop = 1 - (2 * (intro.offsetTop - 22)) / H, margin = (2 * intro.offsetLeft) / W - 1;
    const low = portrait ? onScreen(0, 5.95).y + .07 : introTop;
    const from = portrait ? -.86 : margin, to = portrait ? .86 : onScreen(-2.75, 3).x;
    const top = onWall((from + to) / 2, 1 - 160 / H).y, bottom = onWall(from, low).y;
    const left = onWall(from, low).x, right = onWall(to, low).x, tall = name.userData.tall;
    const size = Math.min((top - bottom) / tall, right - left);
    name.scale.setScalar(size);
    name.position.set(portrait ? (left + right - size) / 2 : left, bottom + size * tall, WALL);
  }
  // Beside the last words on wide screens, between them and "Hello" on tall ones
  function placeStandee() {
    const { fov, sx, sy, lift } = keys.aligned, D = 9.5, mesh = rooms.standee.userData.mesh;
    lens(fov, sx, sy, lift);
    const P = camera.projectionMatrix.elements, x = (ndc) => ((ndc + P[8]) * D) / P[0], y = (ndc) => ((ndc + P[9]) * D) / P[5];
    const words = document.querySelector('.contact .text'), floor = portrait ? 1 - (2 * (words.offsetTop - 8)) / H : -1;
    const head = portrait ? -.125 * Math.min(.6 + .6 * W / H, 1.02) * P[5] - P[9] : .3;
    const tall = Math.min(y(head) - y(floor), portrait ? 9 : 5.2), wide = Math.min(tall / 1.845, (x(1) - x(-1)) * (portrait ? .27 : .235));
    mesh.scale.setScalar(wide); mesh.position.set(portrait ? 0 : x(-1) + wide * .62, y(floor), -D);
  }
  function measure() {
    W = innerWidth; H = canvas.clientHeight; portrait = W < H; shape = portrait ? 'tall' : W / H < 1.55 ? 'narrow' : 'wide';
    renderer.setPixelRatio(Math.min(devicePixelRatio, portrait ? 2 : 1.75) * quality);
    renderer.setSize(W, H, false);
    view.resize(W, H, renderer.getPixelRatio());
    camera.aspect = W / H;
    const max = document.documentElement.scrollHeight - innerHeight;
    centres = sections.map((s) => clamp(s.offsetTop + s.offsetHeight / 2 - innerHeight / 2, 0, max));
    middles = swinging.map((s) => s.offsetTop + s.offsetHeight / 2);
    centres[0] = 0; centres[centres.length - 1] = max;
    hangName(rooms.atrium.userData.lettering);
    placeStandee();
    const fit = Math.min(.6 + .6 * W / H, 1.02); // the word spans the screen at any shape
    rooms.shards.scale.set(fit, fit, 1);
  }

  // Scroll position as a fractional stop: 3.5 is halfway between stops 3 and 4
  function where() {
    const y = scrollY;
    let i = 0;
    while (i < centres.length - 2 && y > centres[i + 1]) i++;
    return i + clamp((y - centres[i]) / Math.max(1, centres[i + 1] - centres[i]), 0, 1);
  }

  const pointer = new THREE.Vector2(), eased = new THREE.Vector2(), last = new THREE.Vector2();
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') pointer.set((e.clientX / W) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
  }, { passive: true });

  const readout = document.getElementById('angle'), level = document.querySelector('.angle i'), was = []; let tilted = '';
  const dir = new THREE.Vector3(), subject = new THREE.Vector3(), facing = new THREE.Matrix4();
  const body = document.body;
  let u = null, before = performance.now(), said = '', speed = 0, rush = 0, stop = -1, pane = null, slow = 0;
  const velocity = new THREE.Vector3(), wasAt = new THREE.Vector3();
  const trail = Array(man.ghosts).fill(null); // where he was a moment ago

  function frame(now) {
    const gap = (now - before) / 1000, dt = Math.min(.05, gap); before = now;
    const still = calm.matches;
    const goal = still ? Math.round(where()) : where(); // reduced motion: cut from stop to stop
    if (u === null || still) { u = goal; rush = 0; } else { // the visitor has weight: pushes off, coasts, settles
      const time = Math.min(.5, gap), steps = Math.ceil(time / .012); // in small steps, so a slow machine still keeps up with the words
      for (let n = 0; n < steps; n++) { rush += ((goal - u) * 42 - rush * 11) * time / steps; u += rush * time / steps; }
      if (u < 0 || u > stops.length - 1) { u = clamp(u, 0, stops.length - 1); rush = 0; }
    }
    speed = clamp(rush / 5.5, -1.2, 1.2);
    const haste = Math.min(1, Math.abs(speed));
    shared.uSpeed.value = speed;
    if (!still) shared.uTime.value += dt * (1 + haste * 4); // everything on display hurries with you

    const late = +isNight();
    if (dusk !== late) nightfall(still ? late : clamp(dusk + Math.sign(late - dusk) * dt / .7, 0, 1));

    const i = Math.min(Math.floor(u), stops.length - 2), a = stops[i], b = stops[i + 1];
    const f = u - i, t = lerp(f, smoothstep(f, 0, 1), .8); // linger at each stop
    const mix = (k) => lerp(a[k], b[k], t);

    camera.position.lerpVectors(a.pos, b.pos, t);
    if (b.aim && f > 0 && f < 1) {
      camera.quaternion.setFromRotationMatrix(facing.lookAt(camera.position, subject.lerpVectors(a.look, b.look, t), camera.up));
      camera.rotateZ(degToRad(mix('roll')));
    } else camera.quaternion.slerpQuaternions(a.quat, b.quat, t);

    // Lean with the pointer around whatever is in focus, plus a slow idle drift
    eased.lerp(still ? eased.set(0, 0) : pointer, 1 - Math.exp(-dt * 4));
    const stir = Math.min(1, eased.distanceTo(last) / Math.max(dt, .001) * .35); last.copy(eased);
    shared.uStir.value += ((still ? 0 : stir) - shared.uStir.value) * (1 - Math.exp(-dt * 3));
    const time = shared.uTime.value, sway = mix('sway') * .13, focus = mix('focus');
    const lx = (eased.x + Math.sin(time * .43) * .22) * sway, ly = (eased.y * .7 + Math.sin(time * .31) * .15) * sway;
    camera.translateX(lx * focus); camera.translateY(ly * focus);
    camera.rotateY(Math.atan(lx)); camera.rotateX(-Math.atan(ly));

    camera.rotateZ(speed * -.05); // bank into the move
    if (still || u > .5) shared.uBoot.value = 1; else shared.uBoot.value = Math.min(1, shared.uBoot.value + dt / 1.3);
    camera.translateZ((1 - shared.uBoot.value) ** 3 * 1.4 * (1 - smoothstep(u, 0, .5))); // step into the room while it wakes
    lens(mix('fov') * (1 + haste * .16) * (shape === 'wide' ? 1 : mix('roomy')), mix('sx'), mix('sy'), mix('lift'));

    rooms.atrium.visible = u < at.corridor - .35;
    rooms.corridor.visible = u > at.entrance + .2 && u < at.plan - .4;
    rooms.corridor.userData.doorOpen.value = smoothstep(u, at.work7 + .25, at.work7 + .6);
    rooms.corridor.userData.power.forEach((p, n) => { // a hologram forms as you arrive, and lets go faster than it came
      const here = Math.abs(u - at[`work${n + 1}`]) < .55;
      p.value = still ? 1 : clamp(p.value + (here ? dt / .95 * (1.6 - p.value) : -dt / .5), 0, 1);
    });
    rooms.maze.visible = u > at.work7 + .3 && u < at.side1 - .1;
    rooms.shards.visible = u > at.art + .4;
    rooms.maze.userData.fade.value = 1 - smoothstep(u, at.inside + .2, at.side1 - .2);
    rooms.maze.userData.drawn.value = still ? 1 : smoothstep(u, at.plan - .5, at.iso + .1);
    rooms.shards.userData.show.value = smoothstep(u, at.art + .4, at.scatter);
    rooms.portraits.visible = u > at.inside + .35 && u < at.art - .3;
    rooms.zoetrope.visible = u > at.side3 + .3 && u < at.scatter - .1;
    if (!still) rooms.zoetrope.userData.drum.rotation.y += dt * (.14 + speed * 3.2);
    rooms.standee.userData.show.value = still ? 1 : smoothstep(u, at.turn + .35, at.aligned - .08); rooms.standee.visible = u > at.turn + .35;
    const joined = 1 - smoothstep(Math.abs(u - at.iso), .35, .8); rooms.impossible.visible = joined > .01; rooms.impossible.userData.fade(joined);
    rooms.rings.userData.fade.value = (1 - smoothstep(Math.abs(u - at.threshold), .1, .5)) * .42; rooms.rings.visible = rooms.rings.userData.fade.value > .01;
    glass.panes.visible = rooms.corridor.visible;
    rooms.atrium.userData.turn(u);
    const drawnNow = rooms.maze.userData.drawn.value, near = 1 - smoothstep(Math.abs(u - at.threshold), .12, .42);
    rooms.lines.visible = near > .01; rooms.lines.userData.material.opacity = near; rooms.lines.scale.setScalar(lerp(1.25, 1, near));

    EYE.o.copy(camera.position); EYE.q.copy(camera.quaternion);
    const doing = stateAt(u, time, shape, drawnNow);
    man.show(0, doing);
    trail.forEach((v, n) => { // each ghost follows the one before it, so the trail opens as he moves and closes as he rests
      const lead = n ? trail[n - 1] : u;
      trail[n] = v === null || still ? u : v + (lead - v) * (1 - Math.exp(-dt * 9));
      const stance = rooms.lines.visible && n === 0;
      const lag = Math.abs(trail[n] - u);
      man.show(n + 1, stance || (lag > .012 && lag < .6) ? stateAt(stance ? u : trail[n], time - (n + 1) * .1, shape, drawnNow, stance) : null);
    });
    const lit = (r) => (r === 'day' || r === 'end' ? 1 : 0);
    glass.update(dt, names[i], names[i + 1], t, camera, portrait, speed, still);
    const daylit = lerp(lit(a.room), lit(b.room), smoothstep(f, .35, .7)); man.day.value = daylit * (1 - dusk);

    bg.lerpColors(ground[a.room], ground[b.room], a.room === b.room ? 0 : smoothstep(f, .3, .75));

    // Real speed through the building, in metres per second
    if (dt > 0) velocity.lerp(dir.copy(camera.position).sub(wasAt).divideScalar(dt), 1 - Math.exp(-dt * 12));
    wasAt.copy(camera.position); if (still || velocity.length() > 400) velocity.set(0, 0, 0);
    const pace = velocity.length();
    rooms.streaks.visible = pace > 2; rooms.streaks.userData.velocity.copy(velocity).multiplyScalar(.045).clampLength(0, 3.2);
    rooms.streaks.userData.day.value = man.day.value;

    const nearest = Math.round(u);
    if (nearest !== stop) { if (stop >= 0) noise.play(nearest === at.dive && nearest > stop ? 'dial' : nearest === at.aligned ? 'settle' : 'arrive', nearest); if (stop >= 0 && nearest === at.aligned) drop(.5, .68, 1.3); stop = nearest; locate(stop); }
    const deep = rooms.corridor.visible ? PANES.filter((z) => camera.position.y - CORRIDOR_TOP < z).length : null;
    if (pane !== null && deep !== null && deep !== pane && haste > .02) noise.play('glass'); pane = deep;
    noise.update(haste * .55 + Math.min(1, pace / 60) * .45, eased.x * .4 + speed * .3, stops[nearest].room);

    if (body.dataset.stop !== names[nearest]) { body.dataset.room = stops[nearest].room; body.dataset.stop = names[nearest]; }
    // Positions are measured once, not every frame: asking the page for them here would restyle it for each section
    const v = speed.toFixed(3), y = scrollY + innerHeight / 2;
    swinging.forEach((s, n) => {
      const near = clamp((middles[n] - y) / innerHeight, -1, 1).toFixed(3), seen = `${near} ${Math.abs(near) < 1 ? v : 0}`;
      if (seen === was[n]) return; was[n] = seen;
      s.style.setProperty('--near', near); s.style.setProperty('--v', seen.split(' ')[1]);
    });
    camera.getWorldDirection(dir);
    const inHall = u > at.dive + .5 && u < at.threshold; // the corridor has its own idea of up
    const pitch = Math.round(radToDeg(Math.asin(clamp(inHall ? -dir.z : dir.y, -1, 1))));
    const text = (Math.abs(pitch) < 2 ? 'Looking straight ahead' : `Looking ${pitch > 0 ? 'up' : 'down'} ${Math.abs(pitch)}°`) + (pace > 1 ? ` at ${pace.toFixed(0)} m/s` : '');
    if (text !== said) readout.textContent = said = text;
    const tilt = `${(-mix('roll')).toFixed(1)}deg`; if (tilt !== tilted) level.style.rotate = tilted = tilt;

    ripple.age += dt;
    const w = Math.min(1, ripple.age / 1.1);
    view.wave.set(ripple.x, ripple.y, (1 - (1 - w) ** 3) * 1.3, (1 - w) ** 1.5 * ripple.force);
    view.render(scene, camera, (1 - daylit) * .75 + daylit * dusk * .3, speed * .85, glass);

    // Struggling machines get a softer picture rather than a slower one
    if (gap < .25) slow = gap > .026 ? slow + 1 : Math.max(0, slow - 2); // longer gaps mean a hidden window, not a slow machine
    if (slow > 80 && quality > .5 && !document.hidden) { quality *= .8; slow = 0; measure(); }
  }

  new ResizeObserver(measure).observe(document.body);
  addEventListener('resize', measure);
  // Draw every room once, out of sight, so none of them stutters the first time it is entered
  function rehearse() {
    const shown = [];
    for (const s of [scene, glass.scene]) s.traverse((o) => { shown.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; });
    view.render(scene, camera, 1, 1, glass);
    for (const [o, visible, culled] of shown) { o.visible = visible; o.frustumCulled = culled; }
  }
  measure();
  rehearse();
  if (scrollY < 40 && !calm.matches) shared.uBoot.value = 0; // the opening only plays when you start at the door
  addEventListener('load', () => setTimeout(rehearse, 200)); // again once the photographs are here
  renderer.setAnimationLoop(frame);
}
