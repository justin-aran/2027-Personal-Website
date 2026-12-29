import * as THREE from 'three';
import { keys } from './walk.js';
import { atrium, corridor, maze, shards, measureLines } from './rooms.js';
import { figure } from './figure.js';
import { performance as staging, EYE } from './performance.js';
import { lens as optics } from './lens.js';
import { glass as glassware } from './glass.js';
import { portraits, impossible, rings, streaks, zoetrope, hang } from './pictures.js';
import { body as sculpture } from './man.js';
import { sound } from './sound.js';
import { isNight } from './theme.js';
import { rail } from './rail.js';
import { motion } from './motion.js';
import { glide } from './glide.js';
import { timeline } from './timeline.js';

const { clamp, smoothstep, lerp, radToDeg, degToRad } = THREE.MathUtils;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const canvas = document.getElementById('stage');
const sections = [...document.querySelectorAll('[data-key]')];
const names = sections.map((s) => s.dataset.key);
const small = Math.min(innerWidth, innerHeight) <= 640;
// On phones the page scrolls on its own thread. Words moved from here would arrive a moment late and shiver, so there they simply scroll
const swinging = small ? [] : [...document.querySelectorAll('.work, .right, .left')].map((el) => ({ el, panel: el.querySelector('.text, .label'), leaning: el.querySelectorAll('h2, .tools') }));
const stops = names.map((n) => keys[n]);
const at = Object.fromEntries(names.map((n, i) => [n, i]));

// site.js loads this file only when the visitor wants the effects. Throws if the machine cannot draw them.
export async function museum() {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.debug.checkShaderErrors = import.meta.env.DEV; // asking whether they are right makes the page wait for them
  motion();
  rail([...document.querySelectorAll('[data-key], [data-stay]')]); const years = timeline();

  // The wall and the last word are drawn with the display face, so wait for it (but not forever)
  const [skin] = await Promise.all([sculpture(), Promise.race([
    document.fonts.load('ultra-expanded 800 100px "Anybody Variable"', 'JustinHello'), // no space: it would fetch two more files
    new Promise((r) => setTimeout(r, 3000)),
  ]).catch(() => {})]);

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
    impossible: impossible(innerWidth < innerHeight),
    rings: rings(),
    streaks: streaks(shared),
    zoetrope: zoetrope(['afk', 'festival', 'wika', 'stem', 'citadel', 'camp', 'alpas', 'sinag']),
  };
  const phone = small, man = figure(shared, skin, phone ? 1 : 4), stateAt = staging(at, rooms.maze.userData.route), view = optics(renderer, phone), glass = glassware(shared, !phone);
  const ripple = { age: 9, x: .5, y: .5, force: 1 };
  const drop = (x, y, force) => { if (!calm.matches) Object.assign(ripple, { age: 0, x, y, force }); };
  addEventListener('click', (e) => { if (e.detail) drop(e.clientX / innerWidth, 1 - e.clientY / H, .7); }); // the room answers every click
  const noise = sound(document.getElementById('sound'));
  scene.add(rooms.atrium, man.root); // the other rooms are hung in the background, see below
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;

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

  let W, H, portrait, shape, centres, leaves, middles, quality = 1;
  // Phones: how sharp the picture is while the page moves, and the highest of LEVELS (below) it may have at rest. The words are always sharp
  const PACE = [[1.25, 2], [1, 1], [.8, 0]]; let rung = 0, scrolled = -1e4;
  if (phone) addEventListener('touchmove', () => { scrolled = performance.now(); }, { passive: true }); // lighten the picture before the page starts to move, not after
  addEventListener('scroll', () => { scrolled = performance.now(); }, { passive: true });

  // Portrait screens see a wider cone, with the subject above the words instead of beside them
  function lens(fov, sx, sy, lift) {
    const spread = portrait ? clamp(.98 / camera.aspect, 1.3, 1.75) : clamp(1.45 / camera.aspect, 1, 1.4);
    camera.fov = Math.min(100, radToDeg(2 * Math.atan(Math.tan(degToRad(fov) / 2) * spread)));
    camera.setViewOffset(W, H, portrait ? 0 : -sx * W, (portrait ? sy + (W <= 640 ? .045 : 0) : lift) * H, W, H); // also updates the projection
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
  let open = false, drawn = '';
  function measure() {
    if (!open) return; // the plain page is showing
    W = innerWidth; H = canvas.clientHeight; portrait = W < H; shape = portrait ? 'tall' : W / H < 1.55 ? 'narrow' : 'wide';
    const ratio = Math.min(devicePixelRatio, phone ? 2.2 : portrait ? 2 : 1.75) * quality, moving = Math.min(ratio, PACE[rung][0]);
    const size = [W, H, ratio, moving].join();
    if (size !== drawn) { // a phone's address bar sliding away also counts as a resize, but the picture stays the same size: do not rebuild it
      drawn = size; renderer.setPixelRatio(ratio); renderer.setSize(W, H, false);
      view.resize(W, H, ratio, phone ? (quality < 1 ? .45 : .25) : 0, moving);
    }
    camera.aspect = W / H;
    const max = document.documentElement.scrollHeight - document.querySelector('.end').offsetHeight - innerHeight; // the walk ends where the page begins to lift
    centres = sections.map((s) => clamp(s.offsetTop + s.offsetHeight / 2 - innerHeight / 2, 0, max));
    // A stop with much to read is not a point but a stretch: the visitor stays there until its last section has gone by
    leaves = centres.map((c, i) => {
      let end = sections[i]; while (end.nextElementSibling?.matches('[data-stay]')) end = end.nextElementSibling;
      if (!keys[names[i]].drift) return c;
      centres[i] = sections[i].offsetTop; return Math.max(centres[i], end.offsetTop + end.offsetHeight - innerHeight);
    });
    years.measure();
    middles = swinging.map(({ el }) => el.offsetTop + el.offsetHeight / 2);
    centres[0] = 0; centres[centres.length - 1] = max;
    hangName(rooms.atrium.userData.lettering);
    const fit = Math.min(.6 + .6 * W / H, 1.02); // the word spans the screen at any shape
    rooms.shards.scale.set(fit, fit, 1);
  }

  // Scroll position as a fractional stop: 3.5 is halfway between stops 3 and 4
  function where() {
    const y = scrollY;
    let i = 0;
    while (i < centres.length - 2 && y > centres[i + 1]) i++;
    return i + clamp((y - leaves[i]) / Math.max(1, centres[i + 1] - leaves[i]), 0, 1);
  }

  const ray = new THREE.Raycaster(); let onWall = false; // is the mouse over the scene, not over words?
  const pointer = new THREE.Vector2(), eased = new THREE.Vector2(), last = new THREE.Vector2();
  addEventListener('pointermove', (e) => {
    onWall = e.pointerType === 'mouse' && !e.target.closest?.('.text, .label, .bar, .rail');
    if (e.pointerType === 'mouse') pointer.set((e.clientX / W) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
  }, { passive: true });

  const readout = document.getElementById('angle'), level = document.querySelector('.angle i'), was = []; let tilted = '';
  const dir = new THREE.Vector3(), subject = new THREE.Vector3(), facing = new THREE.Matrix4();
  const body = document.body;
  let u = null, before = performance.now(), said = '', speed = 0, rush = 0, stop = -1, slow = 0;
  let beat = 0;
  const velocity = new THREE.Vector3(), wasAt = new THREE.Vector3();
  const trail = Array(man.ghosts).fill(null); // where he was a moment ago

  const long = keys.inside, stay = at.inside; let hold = 0;
  function drift(dt, now) { // how far through the timeline: 0 .. 1
    const goal = clamp((scrollY - centres[stay]) / Math.max(1, leaves[stay] - centres[stay]), 0, 1), { from, pos, look, quat } = long.drift;
    hold = now ? goal : hold + (goal - hold) * (1 - Math.exp(-dt * 5));
    const t = smoothstep(hold, 0, 1); long.pos.lerpVectors(from.pos, pos, t); long.look.lerpVectors(from.look, look, t); long.quat.slerpQuaternions(from.quat, quat, t); long.roll = lerp(from.roll, long.drift.roll, t);
  }
  const roll = glide(() => open && !calm.matches);
  let shaded = false;
  function frame(now) {
    if (phone && now - before < 10.5) return; // 120 pictures a second would only heat the phone until it slows down. A steady 60 is smoother
    const gap = (now - before) / 1000, dt = Math.min(.05, gap); before = now;
    roll(dt);
    const still = calm.matches;
    const goal = still ? Math.round(where()) : where(); // reduced motion: cut from stop to stop
    drift(dt, u === null || still); years.step();
    if (u === null || still) { u = goal; rush = 0; } else { // the visitor has weight: pushes off, coasts, settles
      const time = Math.min(.5, gap), steps = Math.ceil(time / .012); // in small steps, so a slow machine still keeps up with the words
      for (let n = 0; n < steps; n++) { rush += ((goal - u) * 80 - rush * 16) * time / steps; u += rush * time / steps; }
      if (u < 0 || u > stops.length - 1) { u = clamp(u, 0, stops.length - 1); rush = 0; }
    }
    speed += (clamp(rush / 5.5, -1.2, 1.2) - speed) * (1 - Math.exp(-dt * 14)); // eased, so a jerky wheel cannot shake the picture
    const haste = Math.min(1, Math.abs(speed));
    shared.uSpeed.value = speed;
    if (!still) shared.uTime.value += dt * (1 + haste * 4); // everything on display hurries with you

    const late = +isNight();
    if (dusk !== late) nightfall(still ? late : clamp(dusk + Math.sign(late - dusk) * Math.min(.5, gap) / .7, 0, 1));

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
    // the laser finds the way out, is reeled back in as you step inside, and then walks it once more as the years go by
    rooms.maze.userData.drawn.value = still ? 1 : u < at.iso + .4 ? smoothstep(u, at.plan - .5, at.iso + .1) : Math.max(1 - smoothstep(u, at.iso + .4, at.inside - .1), hold);
    rooms.shards.userData.show.value = smoothstep(u, at.art + .4, at.scatter);
    rooms.portraits.visible = u > at.inside + .35 && u < at.art - .3;
    rooms.zoetrope.visible = u > at.side3 + .3 && u < at.scatter - .1;
    if (rooms.zoetrope.visible) {
      const { drum, posters } = rooms.zoetrope.userData; let held = null;
      if (onWall && haste < .2) { ray.setFromCamera(pointer, camera); held = ray.intersectObjects(posters, false)[0]?.object ?? null; }
      for (const p of posters) p.position.z += ((p === held ? 4.15 : 3.5) - p.position.z) * (1 - Math.exp(-dt * 9));
      if (!still) drum.rotation.y += dt * ((held ? .02 : .14) + speed * 3.2);
    }
    const joined = 1 - smoothstep(Math.abs(u - at.iso), .35, .8); rooms.impossible.visible = joined > .01; rooms.impossible.userData.fade(joined);
    rooms.rings.userData.fade.value = (1 - smoothstep(Math.abs(u - at.threshold), .1, .5)) * .42; rooms.rings.visible = rooms.rings.userData.fade.value > .01;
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
    for (const r of waiting) if (r.visible) { urgent = r; } // the visitor got here first: it appears as soon as it is ready, rather than stopping the scroll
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
    if (nearest !== stop) { if (stop >= 0) noise.play(nearest === at.dive && nearest > stop ? 'dial' : nearest === at.aligned ? 'settle' : 'arrive', nearest); if (stop >= 0 && nearest === at.aligned) drop(.5, .68, 1.3); stop = nearest; }
    if (haste > .004 || beat % 6 === 0) noise.update(haste * .55 + Math.min(1, pace / 60) * .45, eased.x * .4 + speed * .3, stops[nearest].room);

    if (body.dataset.stop !== names[nearest]) { body.dataset.room = stops[nearest].room; body.dataset.stop = names[nearest]; }
    // Positions are measured once, not every frame: asking the page for them here would restyle it for each section
    const v = speed.toFixed(3), y = scrollY + innerHeight / 2;
    swinging.forEach(({ panel, leaning }, n) => {
      const near = clamp((middles[n] - y) / innerHeight, -1, 1).toFixed(3), seen = `${near} ${Math.abs(near) < 1 ? v : 0}`;
      if (seen === was[n]) return; was[n] = seen;
      panel.style.setProperty('--near', near); for (const h of leaning) h.style.setProperty('--v', seen.split(' ')[1]);
    });
    if (!phone) { // the read-out is not shown on phones
    camera.getWorldDirection(dir);
    const inHall = u > at.dive + .5 && u < at.threshold; // the corridor has its own idea of up
    const pitch = Math.round(radToDeg(Math.asin(clamp(inHall ? -dir.z : dir.y, -1, 1))));
    const text = (Math.abs(pitch) < 2 ? 'Looking straight ahead' : `Looking ${pitch > 0 ? 'up' : 'down'} ${Math.abs(pitch)}°`) + (pace > 1 ? ` at ${pace.toFixed(0)} m/s` : '');
    if (text !== said) readout.textContent = said = text;
    const tilt = `${(-mix('roll')).toFixed(1)}deg`; if (tilt !== tilted) level.style.rotate = tilted = tilt;
    }

    ripple.age += dt;
    const w = Math.min(1, ripple.age / 1.1);
    view.wave.set(ripple.x, ripple.y, (1 - (1 - w) ** 3) * 1.3, (1 - w) ** 1.5 * ripple.force);
    const moving = phone && (haste > .02 || now - scrolled < 180);
    // Shadows move slowly enough to redraw every other frame, and on phones to wait until the page rests
    if (rooms.atrium.visible && (!shaded || still || (!moving && beat % 2 === 0))) renderer.shadowMap.needsUpdate = true;
    shaded = rooms.atrium.visible;
    beat++;
    view.render(scene, camera, (1 - daylit) * .75 + daylit * dusk * .3, speed * .85, glass, moving);

    // Struggling machines get a softer picture rather than a slower one; it changes only at rest, where nobody feels it
    if (gap > .25 || document.hidden || waiting.size || !hung) return; // longer gaps mean a hidden window, not a slow machine
    slow = gap > .019 ? slow + 1 : Math.max(0, slow - 1);
    if (phone) return moving ? pacing(gap) : tune(gap);
    if (slow > 60 && haste < .02 && quality > .5) { quality *= .85; slow = 0; measure(); }
  }

  // Phones: give up sharpness only when that buys speed, and take it back when there is room again. A phone saving its
  // battery draws 30 pictures a second however small they are, so there the sharp ones cost nothing and stay.
  const LEVELS = [.6, .8, 1]; let notch = 2, usual = .016, trial = null, frames = 0, tries = 3, firm = false;
  // Scrolling is judged apart from standing still. While it is slow, go down a rung; if the last one is no faster than the
  // first, this phone draws slowly whatever the size, so it gets the sharp picture back
  let flow = 0, strides = 0, first = 0, tuned = false;
  function pacing(gap) { flow += (gap - flow) / Math.min(++strides, 90); frames = 0; trial = null; }
  function repace() { // called at rest, so the change is never felt
    const was = flow, last = rung === PACE.length - 1; flow = strides = 0;
    if (tuned || was < .02) return;
    if (!rung) first = was;
    if (last) tuned = true;
    rung = last ? (was > first * .88 ? 0 : rung) : rung + 1;
    notch = PACE[rung][1]; quality = LEVELS[notch]; frames = slow = 0; measure();
  }
  function tune(gap) {
    if (strides > 50) return performance.now() - scrolled > 600 ? repace() : undefined; // not in the pause between two swipes
    usual += (gap - usual) * .06; frames++;
    const set = (to) => { notch = to; quality = LEVELS[to]; frames = slow = 0; measure(); };
    const go = (to) => { trial = { from: notch, was: usual }; set(to); };
    if (frames < 90) return;
    if (trial) { // did the last change do any good?
      const { from, was } = trial, lowered = notch < from; trial = null;
      if (lowered ? usual > was * .88 : usual > .019 && usual > was * 1.12) { set(from); if (lowered) firm = true; else tries--; }
    } else if (slow > 90 && notch && !firm) go(notch === 2 ? 0 : notch - 1);
    else if (notch < PACE[rung][1] && tries && usual < .018 && frames > 240) go(notch + 1);
  }

  new ResizeObserver(measure).observe(document.body);
  addEventListener('resize', measure);
  // The first room is shown as soon as it is ready. The rest are got ready one at a time while you look at it, each drawn
  // once out of sight, so none of them stutters the first time it is entered
  const { streaks: dust, corridor: hall, maze: dark, lines, impossible: triangle, rings: moire, portraits: faces, zoetrope: drum, shards: word } = rooms;
  const waiting = new Set([hall, dust, dark, lines, triangle, moire, faces, drum, word]); let hung = false;
  for (const r of waiting) r.visible = false;
  let urgent = null;
  function enter(room) { waiting.delete(room); scene.add(room); }
  const idle = () => new Promise((r) => (window.requestIdleCallback ? requestIdleCallback(r, { timeout: 300 }) : setTimeout(r, 30)));
  const settled = async (room) => { // not while the page is moving, unless it has been moving for long or the room is wanted now
    const from = performance.now(), wanted = () => room && room === urgent;
    do await (wanted() ? new Promise(requestAnimationFrame) : idle()); while (!wanted() && performance.now() - scrolled < 250 && performance.now() - from < (room ? 400 : 3000));
  };
  async function prepareRest() {
    const unlit = new THREE.Scene(), queue = new Set(waiting);
    while (queue.size) {
      if (!queue.has(urgent)) await idle();
      const room = queue.has(urgent) ? urgent : [...queue][0]; queue.delete(room);
      if (!waiting.has(room)) continue;
      await view.prepare(room, camera, unlit);
      // Each thing in it is drawn once out of sight, one at a time, and without the first room's lamps: added untried, three.js would build all its programs again
      const things = []; room.traverse((o) => { if (o.isMesh && !o.parent?.isMesh) things.push(o); });
      for (const thing of things) { await settled(room); if (waiting.has(room)) view.tryOut(thing, camera); }
      if (waiting.has(room)) enter(room);
    }
    await hang(async (map) => { await settled(); renderer.initTexture(map); });
    hung = true;
  }
  // Choose the sharpness once, before anything is shown, by timing this machine on a real picture
  function calibrate() {
    const gl = renderer.getContext(), px = new Uint8Array(4), sync = () => { renderer.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
    const time = (n) => { const from = performance.now(); while (n--) view.render(scene, camera, .5, 0, glass); sync(); return performance.now() - from; };
    time(2); // the first ones are always slow
    const each = Math.min((time(4) - time(1)) / 3, (time(4) - time(1)) / 3); // the difference leaves out the wait for the answer
    if (each > 8) { quality = clamp(Math.sqrt(8 / each), .8, 1); measure(); }
  }
  open = true; measure();
  const start = where(), early = start > .3; // opened half way down, or switched on from the plain page: that room comes first
  if (early) for (const room of [...waiting]) enter(room);
  await Promise.all([view.prepare(scene, camera), view.prepareSelf(glass, camera)]);
  if (!phone) { view.render(scene, camera, 1, 1, glass); calibrate(); } // phones are judged by how they really run, in tune()
  if (scrollY < 40 && !calm.matches) shared.uBoot.value = 0; // the opening only plays when you start at the door
  open = !document.documentElement.classList.contains('plain'); // they may have changed their mind while it loaded
  before = performance.now(); if (open) renderer.setAnimationLoop(frame);
  prepareRest();

  return {
    open() { open = true; u = null; was.length = 0; before = performance.now(); measure(); renderer.setAnimationLoop(frame); },
    close() { open = false; renderer.setAnimationLoop(null); noise.hush(); },
  };
}
