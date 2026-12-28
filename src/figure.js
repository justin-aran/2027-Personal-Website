// The hologram man. His body is sculpted from simple volumes, turned into one skin at load,
// and bent by 15 bones. What he does at each stop is written in performance.js.
import * as THREE from 'three';
import { optics } from './shaders.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const { lerp } = THREE.MathUtils;

/* ---------- Skeleton: rest position in metres, facing +z. His left is +x. ---------- */

const ARM = V(.62, -.785, 0), LEG = V(.07, -.9975, 0), FOOT = V(0, 0, 1);
const JOINTS = [V(0, .96, 0), V(0, 1.1, 0), V(0, 1.49, -.01)]; // pelvis, chest, head
const LIMBS = []; // first bone index of arm L, arm R, leg L, leg R
for (const s of [1, -1]) {
  const dir = ARM.clone(); dir.x *= s; dir.normalize();
  const shoulder = V(.18 * s, 1.425, -.01), elbow = shoulder.clone().addScaledVector(dir, .285), wrist = elbow.clone().addScaledVector(dir, .255);
  LIMBS.push(JOINTS.length); JOINTS.push(shoulder, elbow, wrist);
}
for (const s of [1, -1]) {
  const dir = LEG.clone(); dir.x *= s; dir.normalize();
  const hip = V(.092 * s, .92, 0), knee = hip.clone().addScaledVector(dir, .42), ankle = knee.clone().addScaledVector(dir, .415);
  LIMBS.push(JOINTS.length); JOINTS.push(hip, knee, ankle);
}
const BONES = JOINTS.length;

/* ---------- Body: volumes, each belonging to a bone ---------- */

function volumes() {
  const list = [];
  const cone = (b, p, q, r1, r2, k = .03) => list.push({ b, k, p, r1, r2, d: q.clone().sub(p), l: q.distanceTo(p), c: p.clone().add(q).multiplyScalar(.5) });
  const blob = (b, p, r, k = .03) => list.push({ b, k, p, r, c: p });
  // Head
  blob(2, V(0, 1.675, .004), V(.074, .105, .092)); blob(2, V(0, 1.603, .034), V(.052, .058, .06));
  blob(2, V(0, 1.718, -.014), V(.083, .078, .1), .012); // hair
  cone(2, V(0, 1.668, .09), V(0, 1.634, .114), .009, .014, .014); blob(2, V(0, 1.69, .082), V(.045, .012, .016), .016);
  for (const s of [1, -1]) blob(2, V(.077 * s, 1.655, -.004), V(.011, .031, .019), .008);
  cone(2, V(0, 1.47, -.018), V(0, 1.6, -.002), .06, .052);
  // Trunk
  blob(1, V(0, 1.29, -.004), V(.152, .19, .104), .04); cone(1, V(-.115, 1.405, -.012), V(.115, 1.405, -.012), .07, .07, .04);
  for (const s of [1, -1]) {
    blob(1, V(.072 * s, 1.345, .062), V(.082, .058, .042), .03); cone(1, V(.12 * s, 1.44, -.02), V(.02 * s, 1.53, -.022), .034, .044);
    cone(1, V(.12 * s, 1.36, -.03), V(.085 * s, 1.17, -.02), .06, .05); blob(0, V(.07 * s, .925, -.045), V(.083, .092, .078));
  }
  cone(1, V(0, 1.25, .035), V(0, 1.08, .03), .075, .075, .04); blob(0, V(0, 1.09, 0), V(.128, .13, .09), .05); blob(0, V(0, .97, 0), V(.148, .1, .1), .04);
  // Limbs
  LIMBS.forEach((b, n) => {
    const s = n % 2 ? -1 : 1, [a, m, e] = [JOINTS[b], JOINTS[b + 1], JOINTS[b + 2]], dir = m.clone().sub(a).normalize();
    const along = (p, t, x = 0, y = 0, z = 0) => p.clone().addScaledVector(dir, t).add(V(x, y, z));
    if (n < 2) {
      blob(b, along(a, .025), V(.066, .066, .064)); cone(b, a, m, .05, .038); blob(b, along(a, .15, 0, 0, .014), V(.046, .06, .044));
      cone(b + 1, m, e, .037, .025); blob(b + 1, along(m, .07), V(.043, .055, .041));
      const across = V(dir.y * -s, dir.x * s, 0); // hand lies in the plane of the body, thumb forward
      blob(b + 2, along(e, .05), V(.032, .042, .034), .02);
      for (let f = 0; f < 4; f++) {
        const z = .027 - f * .018, len = [.155, .168, .16, .135][f];
        cone(b + 2, along(e, .06, 0, 0, z), along(e, len, 0, 0, z * 1.15).addScaledVector(across, -.012), .0115, .009, .006);
      }
      cone(b + 2, along(e, .025, 0, 0, .025), along(e, .095, 0, 0, .062), .013, .01, .012);
    } else {
      cone(b, a, m, .082, .05, .035); blob(b, along(a, .15, 0, 0, .02), V(.075, .14, .068)); blob(b + 1, along(m, 0, 0, 0, .012), V(.046, .052, .046), .02);
      cone(b + 1, m, e, .044, .032); blob(b + 1, along(m, .125, 0, 0, -.022), V(.047, .1, .046));
      cone(b + 2, e.clone().add(V(0, -.035, -.035)), e.clone().add(V(.018 * s, -.048, .13)), .038, .03, .025); cone(b + 2, e.clone().add(V(0, .01, .01)), e.clone().add(V(.012 * s, -.035, .09)), .034, .028, .02);
    }
  });
  return list;
}

const E = V(0, 0, 0);
function distance(v, x, y, z) {
  if (v.r) { // ellipsoid
    const a = (x - v.p.x) / v.r.x, b = (y - v.p.y) / v.r.y, c = (z - v.p.z) / v.r.z, k0 = Math.hypot(a, b, c);
    return k0 < 1e-5 ? -v.r.x : (k0 * (k0 - 1)) / Math.hypot(a / v.r.x, b / v.r.y, c / v.r.z);
  }
  E.set(x - v.p.x, y - v.p.y, z - v.p.z);
  const h = Math.min(1, Math.max(0, E.dot(v.d) / (v.l * v.l)));
  return Math.hypot(E.x - v.d.x * h, E.y - v.d.y * h, E.z - v.d.z * h) - lerp(v.r1, v.r2, h);
}
function skinDistance(list, x, y, z) {
  let d = 1;
  for (const v of list) {
    const e = distance(v, x, y, z), h = Math.max(v.k - Math.abs(d - e), 0) / v.k;
    d = Math.min(d, e) - h * h * v.k * .25; // smooth union
  }
  return d;
}

// Surface nets: one vertex per cell that the skin passes through
function sculpt() {
  const all = volumes(), S = .0115, B = 8, lo = V(-.72, -.06, -.2), n = [126, 168, 42].map((k) => Math.ceil(k / B) * B);
  const [nx, ny, nz] = n, field = new Float32Array(nx * ny * nz).fill(1), id = (i, j, k) => i + nx * (j + ny * k);
  const half = (B * S * Math.sqrt(3)) / 2;
  for (let K = 0; K < nz; K += B) for (let J = 0; J < ny; J += B) for (let I = 0; I < nx; I += B) {
    const c = [lo.x + (I + B / 2) * S, lo.y + (J + B / 2) * S, lo.z + (K + B / 2) * S];
    const near = all.filter((v) => distance(v, ...c) < half * 1.9 + .06); // only volumes that can matter here
    if (!near.length) continue;
    for (let k = K; k < K + B; k++) for (let j = J; j < J + B; j++) for (let i = I; i < I + B; i++)
      field[id(i, j, k)] = skinDistance(near, lo.x + i * S, lo.y + j * S, lo.z + k * S);
  }
  const vert = new Int32Array(field.length).fill(-1), pos = [], idx = [];
  const corner = [0, 1, 2, 3, 4, 5, 6, 7].map((q) => [q & 1, (q >> 1) & 1, q >> 2]);
  const edges = []; for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) if (!(a & bit)) edges.push([a, a | bit]);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const f = corner.map(([a, b, c]) => field[id(i + a, j + b, k + c)]);
    const inside = f.filter((v) => v < 0).length;
    if (!inside || inside === 8) continue;
    let x = 0, y = 0, z = 0, m = 0;
    for (const [a, b] of edges) if (f[a] < 0 !== f[b] < 0) {
      const t = f[a] / (f[a] - f[b]), A = corner[a], C = corner[b];
      x += lerp(A[0], C[0], t); y += lerp(A[1], C[1], t); z += lerp(A[2], C[2], t); m++;
    }
    vert[id(i, j, k)] = pos.length / 3;
    pos.push(lo.x + (i + x / m) * S, lo.y + (j + y / m) * S, lo.z + (k + z / m) * S);
  }
  const step = [1, nx, nx * ny];
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const o = id(i, j, k), a = field[o] < 0;
    for (let ax = 0; ax < 3; ax++) {
      if (a === field[o + step[ax]] < 0) continue;
      const u = step[(ax + 1) % 3], v = step[(ax + 2) % 3], q = [vert[o], vert[o - u], vert[o - u - v], vert[o - v]];
      if (a) idx.push(q[0], q[1], q[2], q[0], q[2], q[3]); else idx.push(q[0], q[2], q[1], q[0], q[3], q[2]);
    }
  }
  // Each point follows the bones it is closest to
  const count = pos.length / 3, bones = new Float32Array(count * 4), weights = new Float32Array(count * 4), nor = new Float32Array(count * 3);
  const byBone = Array.from({ length: BONES }, (_, b) => all.filter((v) => v.b === b));
  for (let p = 0; p < count; p++) {
    const [x, y, z] = [pos[p * 3], pos[p * 3 + 1], pos[p * 3 + 2]], h = .004;
    const near = all.filter((v) => distance(v, x, y, z) < .06);
    const g = V(skinDistance(near, x + h, y, z) - skinDistance(near, x - h, y, z), skinDistance(near, x, y + h, z) - skinDistance(near, x, y - h, z),
      skinDistance(near, x, y, z + h) - skinDistance(near, x, y, z - h)).normalize();
    nor.set([g.x, g.y, g.z], p * 3);
    const d = byBone.map((vs, b) => [Math.min(...vs.map((v) => distance(v, x, y, z))), b]).sort((a, b) => a[0] - b[0]).slice(0, 4);
    const w = d.map(([e]) => Math.exp((d[0][0] - e) / .016)), sum = w.reduce((a, b) => a + b);
    for (let q = 0; q < 4; q++) { bones[p * 4 + q] = d[q][1]; weights[p * 4 + q] = w[q] / sum; }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('aBone', new THREE.BufferAttribute(bones, 4));
  g.setAttribute('aWeight', new THREE.BufferAttribute(weights, 4));
  g.setIndex(idx);
  return g;
}

/* ---------- Posing. A pose says where each limb points, not joint angles, so it reads like stage direction. ---------- */

const quat = (a) => new THREE.Quaternion().setFromEuler(new THREE.Euler(...a, 'YXZ'));
const PARTS = ['aL', 'aR', 'lL', 'lR'];
const DEFAULT = {
  hip: [0, 0, 0], chest: [0, 0, 0], head: [0, 0, 0], ground: 1,
  aL: [[.2, -1, 0], [.1, -1, .15]], aR: [[-.2, -1, 0], [-.1, -1, .15]],
  lL: [[.08, -1, 0], [.03, -1, 0]], lR: [[-.08, -1, 0], [-.03, -1, 0]],
  fL: [.25, 0, 1], fR: [-.25, 0, 1],
};
// aL/aR arms and lL/lR legs: [upper, lower] directions. fL/fR feet. hip/chest/head: tilt in radians.
// ground 1: stands on its lowest foot. ground 0: hangs from the hips.
export const pose = (p) => {
  const q = { ...DEFAULT, ...p }, dir = (a) => V(...a).normalize();
  return { hip: quat(q.hip), chest: quat(q.chest), head: quat(q.head), ground: q.ground, limbs: PARTS.map((n) => q[n].map(dir)), feet: [dir(q.fL), dir(q.fR)] };
};
export const blend = (a, b, t) => {
  const mix = (x, y) => x.clone().lerp(y, t).normalize();
  return {
    hip: a.hip.clone().slerp(b.hip, t), chest: a.chest.clone().slerp(b.chest, t), head: a.head.clone().slerp(b.head, t), ground: lerp(a.ground, b.ground, t),
    limbs: a.limbs.map((l, i) => l.map((d, j) => mix(d, b.limbs[i][j]))), feet: a.feet.map((d, i) => mix(d, b.feet[i])),
  };
};

const ONE = V(1, 1, 1);
function bend(p, out) {
  const Q = [], J = [], aim = new THREE.Quaternion();
  const turn = (parent, rest, dir) => aim.clone().setFromUnitVectors(rest.clone().applyQuaternion(parent), dir).multiply(parent);
  const hang = (b, parent) => J[parent].clone().add(JOINTS[b].clone().sub(JOINTS[parent]).applyQuaternion(Q[parent]));
  J[0] = JOINTS[0].clone(); Q[0] = p.hip;
  J[1] = hang(1, 0); Q[1] = Q[0].clone().multiply(p.chest);
  J[2] = hang(2, 1); Q[2] = Q[1].clone().multiply(p.head);
  let low = 9;
  LIMBS.forEach((b, n) => {
    const s = n % 2 ? -1 : 1, rest = (n < 2 ? ARM : LEG).clone(); rest.x *= s; rest.normalize();
    const parent = n < 2 ? 1 : 0;
    J[b] = hang(b, parent); Q[b] = turn(Q[parent], rest, p.limbs[n][0]);
    J[b + 1] = hang(b + 1, b); Q[b + 1] = turn(Q[b], rest, p.limbs[n][1]);
    J[b + 2] = hang(b + 2, b + 1); Q[b + 2] = n < 2 ? Q[b + 1] : turn(Q[b + 1], FOOT, p.feet[n - 2]);
    if (n > 1) low = Math.min(low, J[b + 2].y - .085, J[b + 2].y + p.feet[n - 2].y * .15 - .07);
  });
  const drop = lerp(-JOINTS[0].y + .09, -low, p.ground);
  for (let b = 0; b < BONES; b++) {
    J[b].y += drop;
    out[b].compose(J[b], Q[b], ONE).multiply(new THREE.Matrix4().makeTranslation(-JOINTS[b].x, -JOINTS[b].y, -JOINTS[b].z));
  }
}

/* ---------- Light ---------- */

const skin = /* glsl */ `
  uniform mat4 uBones[${BONES}]; uniform float uGone, uTime, uStir;
  attribute vec4 aBone, aWeight;
  float hash(float n) { return fract(sin(n * 91.7) * 43758.5); }
  mat4 bones() {
    return uBones[int(aBone.x)] * aWeight.x + uBones[int(aBone.y)] * aWeight.y + uBones[int(aBone.z)] * aWeight.z + uBones[int(aBone.w)] * aWeight.w;
  }
  // As he arrives or leaves, his slices slide apart
  vec3 scatter(vec3 p) {
    float s = floor(p.y * 26.0), k = uGone * uGone * 1.3 + uStir * 0.035;
    k += 0.1 * step(0.988, hash(s + floor(uTime * 9.0) * 3.1));
    return p + vec3(hash(s) - 0.5, (hash(s + 7.0) - 0.5) * uGone * 0.5, hash(s + 3.0) - 0.5) * k;
  }`;
const slices = /* glsl */ `
  uniform float uGone, uGhost;
  float hash3(vec3 p) { return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.5); }
  void cut(vec3 p) {
    float y = p.y * 58.0, soft = fwidth(y);
    float keep = mix(0.70, 0.26, uGhost);
    if (soft < 0.7 && fract(y) > keep) discard;
    if (hash3(floor(p * 58.0)) < uGone * 1.15 - 0.08) discard;
    if (uGhost > 0.0 && hash3(floor(p * 90.0)) < uGhost * 0.45) discard;
  }`;

const look = {
  vertexShader: /* glsl */ `
    ${skin}
    varying vec3 vL, vP, vN;
    void main() {
      mat4 b = bones();
      vL = scatter((b * vec4(position, 1.0)).xyz);
      vec4 w = modelMatrix * vec4(vL, 1.0);
      vP = w.xyz; vN = mat3(modelMatrix) * mat3(b) * normal;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: /* glsl */ `
    ${optics} ${slices}
    uniform float uTime, uDay;
    varying vec3 vL, vP, vN;
    void main() {
      cut(vL);
      vec3 N = normalize(vN), V = normalize(cameraPosition - vP);
      float front = gl_FrontFacing ? 1.0 : 0.0;
      if (front < 0.5) N = -N;
      float facing = max(dot(N, V), 0.0), rim = pow(1.0 - facing, 2.2);
      float lit = 0.35 + 0.65 * smoothstep(-0.5, 1.0, dot(N, normalize(vec3(-0.35, 0.75, 0.55))));
      float hue = 0.52 + 0.4 * sin(vL.y * 1.9 + N.x * 1.4 + N.y * 0.9 + dot(V, vec3(1.3, 0.9, 0.7)) * 1.6 + uTime * 0.12);
      vec3 foil = spectral(hue);
      float scan = exp(-pow((vL.y - 2.1 * fract(uTime * 0.16) + 0.1) * 13.0, 2.0)); // the reading laser
      vec3 night = foil * (0.22 + lit * 0.85) + spectral(fract(hue + 0.3)) * rim * 1.1 + rim * 0.25 + pow(lit, 5.0) * 0.2;
      vec3 day = foil * (0.12 + lit * 0.55) + vec3(0.03, 0.02, 0.06) + pow(gallery(reflect(-V, N)), 3.0) * 0.3;
      vec3 c = mix(night, day, uDay) + scan * vec3(1.0, 0.12, 0.05);
      c *= mix(0.32, 1.0, front);
      if (uGhost > 0.0) c = mix(spectral(fract(uGhost * 0.9 + 0.12)) * mix(0.75, 0.6, uDay), c, 0.25);
      gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>
    }`,
};

// Rings of light he is projected from
const base = {
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */ `
    ${optics}
    uniform float uTime, uDay, uOn; varying vec2 vUv;
    void main() {
      float r = length(vUv), a = atan(vUv.y, vUv.x);
      float ring = smoothstep(0.10, 0.0, abs(fract(r * 5.0 - uTime * 0.25) - 0.5) - 0.08) * (1.0 - r);
      ring += smoothstep(0.03, 0.0, abs(r - 0.93)) * step(0.25, fract(a * 5.7296 / 4.0 + uTime * 0.05));
      vec3 c = spectral(fract(r * 0.8 + a * 0.159 + uTime * 0.05));
      gl_FragColor = vec4(mix(c + 0.1, c * 0.7, uDay), ring * uOn * step(r, 1.0) * 0.85);
      #include <colorspace_fragment>
    }`,
};

export function figure(shared, ghosts = 4) {
  const geometry = sculpt(), root = new THREE.Group(), day = { value: 1 };
  const make = (ghost) => {
    const uniforms = {
      uBones: { value: Array.from({ length: BONES }, () => new THREE.Matrix4()) }, uGone: { value: 1 }, uGhost: { value: ghost },
      uTime: shared.uTime, uStir: shared.uStir, uDay: day,
    };
    const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ ...look, uniforms, side: THREE.DoubleSide }));
    mesh.frustumCulled = false; mesh.visible = false;
    if (!ghost) {
      mesh.castShadow = true;
      mesh.customDepthMaterial = new THREE.ShaderMaterial({
        uniforms, side: THREE.DoubleSide,
        vertexShader: `${skin} varying vec3 vL; void main() { vL = scatter((bones() * vec4(position, 1.0)).xyz); gl_Position = projectionMatrix * modelViewMatrix * vec4(vL, 1.0); }`,
        fragmentShader: `#include <packing>\n${slices} varying vec3 vL; void main() { cut(vL); gl_FragColor = packDepthToRGBA(gl_FragCoord.z); }`,
      });
    }
    root.add(mesh);
    return mesh;
  };
  const bodies = [make(0)];
  for (let i = 1; i <= ghosts; i++) bodies.push(make(i / ghosts));

  const on = { value: 0 };
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    ...base, uniforms: { uTime: shared.uTime, uDay: day, uOn: on }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  }));
  root.add(disc);

  // state: { pos, quat, scale, pose, gone (0 here .. 1 absent), base (0..1) } or null
  function show(i, state) {
    const body = bodies[i];
    body.visible = !!state && state.gone < .99;
    if (i === 0) disc.visible = body.visible && state.base > .01;
    if (!body.visible) return;
    body.position.copy(state.pos); body.quaternion.copy(state.quat); body.scale.setScalar(state.scale);
    body.material.uniforms.uGone.value = state.gone;
    bend(state.pose, body.material.uniforms.uBones.value);
    if (i === 0 && disc.visible) {
      disc.quaternion.copy(state.quat); disc.scale.setScalar(state.scale);
      disc.position.set(0, .012 * state.scale, 0).applyQuaternion(state.quat).add(state.pos);
      on.value = state.base * (1 - state.gone);
    }
  }
  return { root, show, day, ghosts };
}
