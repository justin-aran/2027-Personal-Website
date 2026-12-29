// The hologram man. One skin, sculpted in sculpt.js and bent by 15 bones. What he does at each stop is written in performance.js.
import * as THREE from 'three';
import { optics } from './shaders.js';
import { ARM, LEG, FOOT, JOINTS, LIMBS, BONES } from './sculpt.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const { lerp } = THREE.MathUtils;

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
  float cut(vec3 p) { // how much of this pixel he covers, so the edges of his slices are smooth
    float y = p.y * 58.0, soft = fwidth(y);
    float keep = mix(0.70, 0.26, uGhost);
    float cover = soft < 0.7 ? clamp((keep * 0.5 - abs(fract(y - keep * 0.5 + 0.5) - 0.5)) / soft + 0.5, 0.0, 1.0) : 1.0;
    if (cover < 0.02) discard;
    if (hash3(floor(p * 58.0)) < uGone * 1.15 - 0.08) discard;
    if (uGhost > 0.0 && hash3(floor(p * 90.0)) < uGhost * 0.45) discard;
    return cover;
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
      float cover = cut(vL);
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
      gl_FragColor = vec4(c, cover);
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

export function figure(shared, geometry, ghosts = 4) {
  const root = new THREE.Group(), day = { value: 1 };
  const make = (ghost) => {
    const uniforms = {
      uBones: { value: Array.from({ length: BONES }, () => new THREE.Matrix4()) }, uGone: { value: 1 }, uGhost: { value: ghost },
      uTime: shared.uTime, uStir: shared.uStir, uDay: day,
    };
    const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ ...look, uniforms, side: THREE.DoubleSide, alphaToCoverage: true }));
    mesh.frustumCulled = false; mesh.visible = false;
    if (!ghost) {
      mesh.castShadow = true;
      mesh.customDepthMaterial = new THREE.ShaderMaterial({
        uniforms, side: THREE.DoubleSide,
        vertexShader: `${skin} varying vec3 vL; void main() { vL = scatter((bones() * vec4(position, 1.0)).xyz); gl_Position = projectionMatrix * modelViewMatrix * vec4(vL, 1.0); }`,
        fragmentShader: `#include <packing>\n${slices} varying vec3 vL; void main() { if (cut(vL) < 0.5) discard; gl_FragColor = packDepthToRGBA(gl_FragCoord.z); }`,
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
