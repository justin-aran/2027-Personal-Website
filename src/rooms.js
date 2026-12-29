// Everything on display, built from code. No model or image files.
import * as THREE from 'three';
import * as glsl from './shaders.js';
import { computer } from './computer.js';
import { CORRIDOR, CORRIDOR_TOP, PLATES, MAZE_Y, VIEWPOINT, VIEW_DIR } from './walk.js';

const DISPLAY = '"Anybody Variable", "Arial Black", sans-serif';
const RED = '#f0260e';

// Same "random" museum on every visit
const seeded = (s) => () => ((s = Math.imul(s ^ (s >>> 15), 1 | s) + 0x6d2b79f5 | 0), ((s ^ (s >>> 14)) >>> 0) / 4294967296);

/* ---------- Atrium: daylight, a wall with a name on it, a colossal computer ---------- */

function nameOnWall(name, shared) {
  const W = 2048, c = document.createElement('canvas'), x = c.getContext('2d');
  const font = (px) => { x.font = `800 ${px}px ${DISPLAY}`; x.fontStretch = 'ultra-expanded'; x.textBaseline = 'alphabetic'; };
  const lines = name.split(/\s+/).map((text) => { // every line set to the same width
    font(400);
    const b = x.measureText(text), w = b.actualBoundingBoxLeft + b.actualBoundingBoxRight, k = (W - 8) / w;
    return { text, px: 400 * k, left: b.actualBoundingBoxLeft * k, up: b.actualBoundingBoxAscent * k, down: b.actualBoundingBoxDescent * k };
  });
  const gap = 56;
  c.width = W; c.height = Math.ceil(lines.reduce((s, l) => s + l.up + l.down + gap, 0));
  let y = 0;
  for (const l of lines) {
    font(l.px); x.fillStyle = RED;
    x.fillText(l.text, l.left + 4, y + l.up);
    y += l.up + l.down + gap;
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 16;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1, c.height / W).translate(.5, -c.height / W / 2, 0), // origin top left
    new THREE.MeshLambertMaterial({ map, transparent: true }));
  // A laser burns the letters into the plaster, left to right, when the page opens
  mesh.material.onBeforeCompile = (s) => {
    s.uniforms.uBoot = shared.uBoot; s.uniforms.uNight = shared.uNight;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uBoot, uNight;')
      .replace('#include <map_fragment>', `diffuseColor *= texture2D(map, vMapUv, -0.7); // a touch sharper than the graphics chip would choose
        float burn = uBoot * 1.5 - (vMapUv.x * 0.8 + (1.0 - vMapUv.y) * 0.4);
        diffuseColor.a *= smoothstep(0.0, 0.015, burn);`)
      .replace('#include <opaque_fragment>', `outgoingLight = mix(outgoingLight, vec3(1.0, 0.055, 0.02) * 1.15, uNight); // after dark the name is a neon sign
        outgoingLight += vec3(1.0, 0.75, 0.45) * 2.5 * exp(-max(burn, 0.0) * 16.0) * step(uBoot, 0.999);
        #include <opaque_fragment>`);
  };
  mesh.receiveShadow = true;
  mesh.userData.tall = c.height / W; // height for a width of 1
  return mesh;
}

export function atrium(name, shared) {
  const g = new THREE.Group();
  const plaster = new THREE.MeshLambertMaterial({ color: '#dedcd7' });
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(90, 50), plaster);
  wall.position.set(0, 25, -5); wall.receiveShadow = true;

  const slab = new THREE.Shape().moveTo(-45, -45).lineTo(45, -45).lineTo(45, 45).lineTo(-45, 45);
  slab.holes.push(new THREE.Path().absarc(0, 0, .52, 0, Math.PI * 2));
  const floor = new THREE.Mesh(new THREE.ShapeGeometry(slab, 48), new THREE.MeshLambertMaterial({ color: '#d3d0ca' }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;

  // Skylight beams: seen from below, and as the shadows that rake the wall
  const beams = new THREE.Group(), beam = new THREE.MeshLambertMaterial({ color: '#c9c6c0' });
  for (let i = -4; i <= 4; i++) {
    const a = new THREE.Mesh(new THREE.BoxGeometry(.3, .7, 40), beam); a.position.set(i * 4.6, 15.5, 6);
    const b = new THREE.Mesh(new THREE.BoxGeometry(44, .7, .3), beam); b.position.set(0, 15.5, 6 + i * 4.6);
    a.castShadow = b.castShadow = true; beams.add(a, b);
  }

  const sun = new THREE.DirectionalLight('#fff6ea', 2.5);
  sun.position.set(23, 23, 33); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 3; sun.shadow.bias = -.0008;
  Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 100 });

  const machine = computer(shared, sun.position.clone().normalize());

  const lettering = nameOnWall(name, shared);
  const sky = new THREE.HemisphereLight('#f4f6ff', '#e9ddd0', 2.1);
  g.add(wall, floor, beams, sun, sun.target, sky, machine, lettering);
  const daylight = new THREE.Color('#fff6ea'), moonlight = new THREE.Color('#8f9dff');
  const above = [sky.color.clone(), new THREE.Color('#7f8cff')], below = [sky.groundColor.clone(), new THREE.Color('#6a5fc0')];
  const light = (night) => { // the same skylight, with the moon behind it
    sun.color.lerpColors(daylight, moonlight, night); sun.intensity = 2.5 - 2.22 * night;
    sky.color.lerpColors(...above, night); sky.groundColor.lerpColors(...below, night); sky.intensity = 2.1 - 1.94 * night;
  };
  g.userData = { lettering, light, turn: machine.userData.turn };
  return g;
}

/* ---------- Corridor: one wavelength of light, one hologram plate per project ---------- */

export function corridor(shared) {
  const g = new THREE.Group();
  g.rotation.x = -Math.PI / 2; g.position.y = CORRIDOR_TOP;
  const { x, y, length } = CORRIDOR, size = 1.3;
  const cam = { value: new THREE.Vector3() }, doorOpen = { value: 0 }, ground = { value: new THREE.Color() };
  const power = PLATES.map(() => ({ value: 0 })); // each hologram: 0 off .. 1 fully formed
  g.userData = { doorOpen, ground, power };
  const shell = new THREE.Mesh(
    new THREE.BoxGeometry(x * 2, y * 2, length).translate(0, 0, -length / 2),
    new THREE.ShaderMaterial({
      ...glsl.corridor, side: THREE.BackSide,
      uniforms: {
        uDoorOpen: doorOpen, uGround: ground, uCam: cam, uHalf: { value: new THREE.Vector3(x, y, length) },
        uPlates: { value: PLATES.map((p) => new THREE.Vector4(p.side, p.y, p.z, size)) },
      },
    }));
  shell.onBeforeRender = (_r, _s, c) => shell.worldToLocal(cam.value.copy(c.position));
  g.add(shell);

  PLATES.forEach((p, i) => {
    const eye = { value: new THREE.Vector3() };
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size * 2, size * 2), new THREE.ShaderMaterial({
      ...glsl.plate, defines: { WORK: i },
      uniforms: { uCam: eye, uTime: shared.uTime, uHalf: { value: size }, uOn: power[i] },
    }));
    mesh.position.set(p.side * (x - .12), p.y, p.z);
    mesh.rotation.y = -p.side * Math.PI / 2;
    mesh.onBeforeRender = (_r, _s, c) => mesh.worldToLocal(eye.value.copy(c.position));
    const back = new THREE.Mesh(new THREE.BoxGeometry(size * 2 + .06, size * 2 + .06, .1), new THREE.MeshBasicMaterial({ color: '#160201' }));
    back.position.z = -.055; mesh.add(back);
    g.add(mesh);
  });
  return g;
}

/* ---------- Dark room: a maze that is also a floor plan and a circuit ---------- */

export function maze(shared) {
  const n = 15, cell = 1.75, rnd = seeded(27), g = new THREE.Group();
  g.position.y = MAZE_Y;
  const id = (i, j) => i + j * n, dirs = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  const open = new Set(), prev = new Map([[0, null]]), stack = [[0, 0]];
  const edge = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`);
  while (stack.length) { // depth-first: long winding corridors
    const [i, j] = stack.at(-1);
    const next = dirs.map(([a, b]) => [i + a, j + b]).filter(([a, b]) => a >= 0 && b >= 0 && a < n && b < n && !prev.has(id(a, b)));
    if (!next.length) { stack.pop(); continue; }
    const [a, b] = next[Math.floor(rnd() * next.length)];
    open.add(edge(id(i, j), id(a, b))); prev.set(id(a, b), id(i, j)); stack.push([a, b]);
  }
  const at = (k) => (k - (n - 1) / 2) * cell;
  const boxes = [], T = .16, HGT = 1.15;
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const inEdge = (a, b, c, d) => a >= 0 && b >= 0 && c < n && d < n && open.has(edge(id(a, b), id(c, d)));
    const door = (j === 0 && i === 0) || (j === n && i === n - 1);
    if (i < n && !door && !inEdge(i, j - 1, i, j)) boxes.push([at(i), at(j) - cell / 2, cell + T, T]);
    if (j < n && !inEdge(i - 1, j, i, j)) boxes.push([at(i) - cell / 2, at(j), T, cell + T]);
  }
  const unit = new THREE.BoxGeometry(1, 1, 1), M = new THREE.Matrix4(), fade = { value: 1 }, ground = { value: new THREE.Color() };
  const walls = new THREE.InstancedMesh(unit, new THREE.ShaderMaterial({ ...glsl.maze, uniforms: { uFade: fade, uGround: ground, uTime: shared.uTime } }), boxes.length);
  boxes.forEach(([x, z, w, d], i) => walls.setMatrixAt(i, M.makeScale(w, HGT, d).setPosition(x, HGT / 2, z)));

  // The way through, drawn in laser red as you scroll
  const route = [];
  for (let k = id(n - 1, n - 1); k !== null; k = prev.get(k)) route.unshift([at(k % n), at(Math.floor(k / n))]);
  route.unshift([route[0][0], route[0][1] - cell]); route.push([route.at(-1)[0], route.at(-1)[1] + cell]);
  const drawn = { value: 0 }, L = .3, steps = new Float32Array((route.length - 1) * 4);
  const path = new THREE.InstancedMesh(unit.clone(), new THREE.ShaderMaterial({ ...glsl.trail, uniforms: { uDrawn: drawn, uFade: fade, uGround: ground } }), steps.length);
  for (let i = 0; i < route.length - 1; i++) for (let q = 0; q < 4; q++) {
    const [ax, az] = route[i], [bx, bz] = route[i + 1], f = (q + .5) / 4, h = i * 4 + q;
    steps[h] = h / steps.length;
    M.makeScale(Math.abs(bx - ax) / 4 + L * (ax === bx ? 1 : .5), .1, Math.abs(bz - az) / 4 + L * (az === bz ? 1 : .5));
    path.setMatrixAt(h, M.setPosition(ax + (bx - ax) * f, .06, az + (bz - az) * f));
  }
  path.geometry.setAttribute('aStep', new THREE.InstancedBufferAttribute(steps, 1));
  walls.frustumCulled = path.frustumCulled = false;
  g.add(walls, path);
  g.userData = { fade, ground, drawn, route };
  return g;
}

/* ---------- Last room: a word that exists from one point in space ---------- */

export function shards(word, shared) {
  const rnd = seeded(633), W = 168, H = 56, c = document.createElement('canvas');
  c.width = W * 8; c.height = H * 8;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = `800 280px ${DISPLAY}`; x.fontStretch = 'expanded';
  const k = Math.min(1, (c.width * .97) / x.measureText(word).width);
  x.font = `800 ${280 * k}px ${DISPLAY}`; x.fillText(word, c.width / 2, c.height / 2);
  const px = x.getImageData(0, 0, c.width, c.height).data;
  const inked = (i, j) => px[((j * 8 + 4) * c.width + i * 8 + 4) * 4 + 3] > 127;

  // Cover the letters with square tiles, biggest first
  const used = new Set(), tiles = [];
  for (const s of [4, 3, 2, 1]) for (let j = 0; j <= H - s; j++) for (let i = 0; i <= W - s; i++) {
    let ok = true;
    for (let b = 0; b < s && ok; b++) for (let a = 0; a < s && ok; a++) ok = inked(i + a, j + b) && !used.has(i + a + (j + b) * W);
    if (!ok) continue;
    for (let b = 0; b < s; b++) for (let a = 0; a < s; a++) used.add(i + a + (j + b) * W);
    tiles.push([i + s / 2, j + s / 2, s]);
  }
  const geo = new THREE.PlaneGeometry(1, 1), show = { value: 0 }, seed = new Float32Array(tiles.length * 3);
  const mesh = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({
    ...glsl.shards, side: THREE.DoubleSide, uniforms: { uShow: show, uTime: shared.uTime },
  }), tiles.length);
  const M = new THREE.Matrix4();
  tiles.forEach(([i, j, s], n) => {
    // Push each tile along its own line of sight, and scale it to match: from the eye, nothing changes
    const d = 5 + 13 * rnd(), u = 1 / W;
    mesh.setMatrixAt(n, M.makeScale(s * u * d * 1.02, s * u * d * 1.02, 1).setPosition((i - W / 2) * u * d, (H / 2 - j) * u * d, -d));
    seed.set([rnd(), rnd(), rnd()], n * 3);
  });
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 3));
  mesh.frustumCulled = false;
  const g = new THREE.Group();
  g.position.copy(VIEWPOINT);
  g.quaternion.setFromRotationMatrix(M.lookAt(new THREE.Vector3(), VIEW_DIR, new THREE.Vector3(0, 1, 0)));
  g.add(mesh);
  g.userData = { show };
  return g;
}

/* ---------- The square and the circle that Leonardo drew around his man ---------- */

export function measureLines() {
  const g = new THREE.Group(), S = 3.4, material = new THREE.MeshBasicMaterial({ color: RED, transparent: true });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.045 * S, .016, 6, 160), material); ring.position.y = -.03 * S;
  g.add(ring);
  const h = .91 * S, y = .0 * S;
  for (const [w, t, x, dy] of [[2 * h, .032, 0, h], [2 * h, .032, 0, -h], [.032, 2 * h, h, 0], [.032, 2 * h, -h, 0]]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(w, t, .032), material); bar.position.set(x, y + dy, 0); g.add(bar);
  }
  g.rotation.x = -Math.PI / 2; g.position.set(0, CORRIDOR_TOP - 60, -.1);
  g.userData = { material };
  return g;
}
