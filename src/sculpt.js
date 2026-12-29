// The hologram man's body, sculpted from simple volumes and turned into one skin. This takes a phone seconds, and the
// result never changes, so it is done once by tools/bake-man.mjs and shipped as man.bin. After a change here: node tools/bake-man.mjs
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const { lerp } = THREE.MathUtils;

/* ---------- Skeleton: rest position in metres, facing +z. His left is +x. ---------- */

export const ARM = V(.62, -.785, 0), LEG = V(.07, -.9975, 0), FOOT = V(0, 0, 1);
export const JOINTS = [V(0, .96, 0), V(0, 1.1, 0), V(0, 1.49, -.01)]; // pelvis, chest, head
export const LIMBS = []; // first bone index of arm L, arm R, leg L, leg R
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
export const BONES = JOINTS.length;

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
export function sculpt() {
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
