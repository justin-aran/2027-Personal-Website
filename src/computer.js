// The centrepiece: a desktop computer cut into slices of foil. It turns its back on the visitor,
// and the way into the museum is its Ethernet port.
import * as THREE from 'three';
import * as glsl from './shaders.js';

const { smoothstep } = THREE.MathUtils;
const DISPLAY = '"Anybody Variable", "Arial Black", sans-serif';
const PORT = { x: .37, y: .31, h: .575, back: -1.8 }; // half size, height on the case, back of the case
const MOUTH = 4.4; // height of the port above the floor once the machine has turned over
const INNER = 3.4; // length of the shaft that travels with the machine

// Stacks thin slabs. outline(y) gives the footprint at each height as [x, z] points.
function slabs(y0, y1, outline, to) {
  const PITCH = .104, n = Math.round((y1 - y0) / PITCH);
  for (let k = 0; k < n; k++) {
    const a = y0 + ((y1 - y0) * k) / n, b = a + ((y1 - y0) / n) * .77, s = (a + b) / 2, pts = outline(s);
    const put = (p, nor) => { p.forEach((v) => { to.pos.push(...v); to.nor.push(...nor); to.slice.push(s); }); };
    pts.forEach(([x, z], i) => {
      const [X, Z] = pts[(i + 1) % pts.length], l = Math.hypot(X - x, Z - z), N = [-(Z - z) / l, 0, (X - x) / l];
      put([[x, a, z], [X, a, Z], [X, b, Z], [x, a, z], [X, b, Z], [x, b, z]], N);
      if (i > 0 && i < pts.length - 1) {
        put([[pts[0][0], b, pts[0][1]], [x, b, z], [X, b, Z]], [0, 1, 0]);
        put([[pts[0][0], a, pts[0][1]], [X, a, Z], [x, a, z]], [0, -1, 0]);
      }
    });
  }
}

// Footprint, listed anticlockwise from above starting at the front left
const box = (w, front, back, c = .12) => [[-w + c, front], [w - c, front], [w, front - c], [w, back + c], [w - c, back], [-w + c, back], [-w, back + c], [-w, front - c]];

function foil(parts) {
  const to = { pos: [], nor: [], slice: [] };
  for (const p of parts) slabs(...p, to);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(to.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(to.nor, 3));
  g.setAttribute('aSlice', new THREE.Float32BufferAttribute(to.slice, 1));
  return g;
}

function screen(words, boot) { // types the words, then shows a face: the two photographs take turns
  const faces = ['./me/face-thumbs-up.webp', './me/face.webp'].map((src) => Object.assign(new Image(), { src }));
  const c = document.createElement('canvas'); c.width = 768; c.height = 576;
  const x = c.getContext('2d'), map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  let last = -1;
  const draw = (time) => {
    if (boot.value < 1) { // a tube warming up: a dot, a line, then the picture opens
      const wide = 1 - (1 - Math.min(1, boot.value / .45)) ** 3, tall = Math.max(0, boot.value - .5) / .5, h = 5 + 571 * tall ** 3;
      x.fillStyle = '#080101'; x.fillRect(0, 0, 768, 576);
      x.fillStyle = tall ? `rgb(${255 - 234 * tall},${220 - 217 * tall},${190 - 188 * tall})` : '#fff0dc';
      x.fillRect(384 - 384 * wide, 288 - h / 2, 768 * wide, h);
      last = -1; map.needsUpdate = true; return;
    }
    const tick = Math.floor(time * 9) % 170, turn = Math.floor(time * 9 / 170) % faces.length, face = faces[turn]; const same = tick > 113 ? 200 : tick > 84 && tick < 105 ? 201 + (tick % 8 < 5) : tick; // nothing new to draw or send to the graphics chip
    if (`${turn} ${same}` === last) return; last = `${turn} ${same}`;
    x.fillStyle = '#150302'; x.fillRect(0, 0, 768, 576);
    if (tick > 104 && face.complete && face.naturalWidth) { // scanned in from the top, row by row
      const h = 560, w = h * face.naturalWidth / face.naturalHeight, seen = Math.min(1, (tick - 104) / 9);
      x.fillStyle = '#7d1206'; x.fillRect(0, 0, 768, 576 * seen);
      x.drawImage(face, 0, 0, face.naturalWidth, face.naturalHeight * seen, 384 - w / 2, 576 - h, w, h * seen);
      map.needsUpdate = true; return;
    }
    x.fillStyle = '#f0260e'; x.font = `800 100px ${DISPLAY}`; x.fontStretch = 'expanded'; x.textBaseline = 'top';
    let left = tick > 84 ? 99 : tick, X = 58, Y = 74;
    words.forEach((w, i) => {
      const shown = w.slice(0, Math.max(0, left)); left -= w.length + 3;
      if (!shown) return;
      Y = 74 + i * 142; x.fillText(shown, 58, Y); X = 58 + x.measureText(shown).width;
    });
    if (tick % 8 < 5) x.fillRect(X + 16, Y + 8, 42, 92);
    map.needsUpdate = true;
  };
  draw(12);
  return { map, draw };
}

// The back panel. Drawn flat, except for the one port that is a real hole.
function panel() {
  const W = 4.06, H = .98, K = 500, c = document.createElement('canvas'); c.width = W * K; c.height = H * K;
  const x = c.getContext('2d'), mid = c.width / 2;
  x.fillStyle = '#b9b7b8'; x.fillRect(0, 0, c.width, c.height);
  const ink = '#17141a', plug = (X, Y, w, h, r = 8, f = ink) => { x.fillStyle = f; x.beginPath(); x.roundRect(X, Y, w, h, r); x.fill(); };
  const label = (t, X, Y) => { x.fillStyle = ink; x.font = `700 34px ${DISPLAY}`; x.textAlign = 'center'; x.fillText(t, X, Y); };
  for (let i = 0; i < 9; i++) plug(70 + i * 36, 70, 16, 350); // vents
  for (const y of [90, 200]) { plug(470, y, 190, 76, 6); plug(486, y + 40, 158, 22, 2, '#f4f2ee'); } // USB
  label('USB', 565, 345);
  plug(mid - 215, 60, 430, 370, 14, '#d9d7d6'); label('LAN', mid, 474);
  x.fillStyle = '#2ab58a'; x.fillRect(mid - 200, 72, 50, 26); x.fillStyle = '#f0260e'; x.fillRect(mid + 150, 72, 50, 26);
  x.fillStyle = '#3a4fd0'; x.beginPath(); x.moveTo(1290, 110); x.lineTo(1590, 110); x.lineTo(1555, 240); x.lineTo(1325, 240); x.fill(); // VGA
  x.fillStyle = ink; for (let r = 0; r < 3; r++) for (let i = 0; i < 5; i++) { x.beginPath(); x.arc(1362 + i * 40 - (r === 1 ? 12 : 0), 142 + r * 33, 9, 0, 7); x.fill(); }
  label('VGA', 1440, 345);
  ['#8fd14f', '#f28bb2', '#5aa9e6'].forEach((f, i) => { x.fillStyle = f; x.beginPath(); x.arc(1730, 100 + i * 118, 42, 0, 7); x.fill(); x.fillStyle = ink; x.beginPath(); x.arc(1730, 100 + i * 118, 19, 0, 7); x.fill(); });
  plug(1820, 90, 160, 250, 26); for (const [a, b] of [[1862, 150], [1922, 150], [1892, 235]]) plug(a, b, 16, 48, 3, '#c9a24a');
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 16;

  const plate = new THREE.Shape().moveTo(-W / 2, -H / 2).lineTo(W / 2, -H / 2).lineTo(W / 2, H / 2).lineTo(-W / 2, H / 2);
  const { x: a, y: b } = PORT; // the outline of an RJ45 socket, with the notch for the clip
  plate.holes.push(new THREE.Path().moveTo(-a, b).lineTo(a, b).lineTo(a, -b * .55).lineTo(a * .55, -b * .55).lineTo(a * .55, -b * .8)
    .lineTo(a * .3, -b * .8).lineTo(a * .3, -b).lineTo(-a * .3, -b).lineTo(-a * .3, -b * .8).lineTo(-a * .55, -b * .8).lineTo(-a * .55, -b * .55).lineTo(-a, -b * .55));
  const g = new THREE.ShapeGeometry(plate), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / W + .5, p.getY(i) / H + .5);
  const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map }));
  mesh.position.set(0, PORT.h, PORT.back - .03); mesh.rotation.y = Math.PI; mesh.castShadow = true;
  return mesh;
}

export function computer(shared, sun) {
  const root = new THREE.Group(), machine = new THREE.Group();
  const uniforms = { uTime: shared.uTime, uStir: shared.uStir, uNight: shared.uNight, uSun: { value: sun }, uPort: { value: new THREE.Vector4(PORT.x + .02, PORT.y + .02, PORT.h, INNER + PORT.back) } };
  const foilMaterial = new THREE.ShaderMaterial({ ...glsl.machine, uniforms });
  const shadow = new THREE.ShaderMaterial({
    uniforms, side: THREE.DoubleSide,
    vertexShader: `${glsl.sliceShift} void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(slide(position), 1.0); }`,
    fragmentShader: '#include <packing>\nvoid main() { gl_FragColor = packDepthToRGBA(gl_FragCoord.z); }',
  });
  const C = 2.86; // height of the middle of the monitor
  const tube = (y) => { // cathode ray tube: wide at the glass, narrow at the neck
    const e = Math.abs(y - C) / 1.5, back = THREE.MathUtils.lerp(-1.55, .35, smoothstep(e, .45, 1)), n = THREE.MathUtils.lerp(.95, 1.5, smoothstep(e, .3, 1));
    return [[-1.76, 1.6], [1.76, 1.6], [1.88, 1.48], [1.88, .7], [1.7, .45], [n, back], [-n, back], [-1.7, .45], [-1.88, .7], [-1.88, 1.48]];
  };
  const body = new THREE.Mesh(foil([
    [0, 1.15, () => box(2.2, 1.8, PORT.back)],
    [1.15, 1.36, () => box(.8, .95, -.65, .3)],
    [1.36, 4.36, tube],
  ]), foilMaterial);
  body.castShadow = true; body.frustumCulled = false; body.customDepthMaterial = shadow;

  const { map, draw } = screen(['Build it.', 'Write it.', 'Run it.'], shared.uBoot);
  const glass = new THREE.PlaneGeometry(2.96, 2.22, 24, 18), gp = glass.attributes.position;
  for (let i = 0; i < gp.count; i++) gp.setZ(i, .14 * (1 - (gp.getX(i) / 1.48) ** 2) * (1 - (gp.getY(i) / 1.11) ** 2));
  glass.computeVertexNormals();
  const crt = new THREE.Mesh(glass, new THREE.ShaderMaterial({ ...glsl.crt, uniforms: { map: { value: map }, uTime: shared.uTime } }));
  crt.position.set(0, C + .08, 1.62);
  const dark = new THREE.MeshLambertMaterial({ color: '#1b181d' }), red = new THREE.MeshBasicMaterial({ color: '#f0260e' });
  const block = (w, h, d, x, y, z, m = dark) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); return b; };
  machine.add(body, crt, panel(),
    block(3.12, 2.38, .04, 0, C + .08, 1.595), block(1.25, .07, .06, 1.1, .78, 1.8), block(.22, .1, .08, 1.95, .62, 1.8), block(1.5, .3, .03, 1.1, .73, 1.79, new THREE.MeshLambertMaterial({ color: '#8d8a8e' })),
    block(.34, .34, .08, -1.7, .7, 1.8), block(.1, .1, .1, -1.32, .7, 1.8, red), block(.16, .05, .05, 1.5, 1.52, 1.61, red));

  const pipe = (length, start) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(PORT.x * 2, PORT.y * 2, length).translate(0, 0, -length / 2),
      new THREE.ShaderMaterial({ ...glsl.shaft, side: THREE.BackSide, uniforms: { uTime: shared.uTime, uStart: { value: start }, uHalf: { value: new THREE.Vector2(PORT.x, PORT.y) } } }));
    m.frustumCulled = false; return m;
  };
  const inner = pipe(INNER, 0); inner.rotation.y = Math.PI; inner.position.set(0, PORT.h, PORT.back - .02); machine.add(inner);
  const outer = pipe(MOUTH - INNER + .62, INNER); outer.rotation.x = -Math.PI / 2; outer.position.y = MOUTH - INNER + .02;

  // Keyboard stays on the floor
  const board = new THREE.Mesh(foil([[0, .21, () => box(1.95, .62, -.62, .08)]]), foilMaterial);
  board.castShadow = true; board.customDepthMaterial = shadow; board.position.set(0, .03, 3.1);
  const caps = [], ROWS = [14, 14, 13, 12];
  ROWS.forEach((n, r) => { for (let i = 0; i < n; i++) caps.push([(i - (n - 1) / 2) * .262, -.4 + r * .21, .21]); });
  caps.push([0, .44, 1.5]);
  const keys = new THREE.InstancedMesh(new THREE.BoxGeometry(1, .1, .16), new THREE.MeshLambertMaterial({ color: '#f2efe9' }), caps.length), M = new THREE.Matrix4();
  caps.forEach(([x, z, w], i) => { keys.setMatrixAt(i, M.makeScale(w, 1, 1).setPosition(x, .26, z)); keys.setColorAt(i, new THREE.Color(i === 0 || i === 40 ? '#f0260e' : i % 14 === 0 ? '#8d8a8e' : '#ffffff')); });
  keys.castShadow = true; board.add(keys);
  root.add(machine, outer, board);

  const over = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, -1).normalize(), Math.PI), flat = new THREE.Quaternion();
  root.userData.turn = (u) => { // 0: facing the visitor. 1: face down, port up, directly over the shaft
    const t = smoothstep(u, .06, .84);
    machine.quaternion.slerpQuaternions(flat, over, t);
    machine.position.set(0, (MOUTH + PORT.back) * t + Math.sin(Math.PI * t) * 1.5, PORT.h * t);
    outer.visible = t > .97; board.visible = u < 1.3;
    draw(shared.uTime.value);
  };
  return root;
}
