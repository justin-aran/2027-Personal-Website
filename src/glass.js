// Everything made of glass. It is drawn after the rest of the scene, by bending rays through
// the finished picture, so what you see inside it is really the room behind it.
import * as THREE from 'three';
import { optics } from './shaders.js';

const { lerp } = THREE.MathUtils;

// Where the drop floats at each stop: x and y from -1 to 1, radius as a share of screen height.
// Keep it off the words and off faces. Portrait screens use TALL instead.
const PLACES = {
  entrance: [.9, .3, .1], above: [.02, -.55, .13], dive: [0, 0, .2],
  threshold: [.68, -.5, .15], plan: [.36, -.12, .19], iso: [-.86, -.42, .11], inside: [.44, -.1, .1],
  side1: [-.82, -.62, .1], side2: [-.86, .5, .1], side3: [-.84, -.6, .1],
  art: [-.9, .66, .09],
  scatter: [.03, .52, .12], turn: [.84, -.55, .13], aligned: [.56, -.36, .1],
};
const TALL = [.74, .3, .055], TALL_AT = { aligned: [.7, .68, .055], inside: [.68, -.78, .055], art: [.76, .72, .055] }; // clear of the words, and of the artwork

const NONE = /^(corridor|work\d)$/; // no glass among the projects: nothing may bend or cover them

const common = /* glsl */ `
  ${optics}
  uniform sampler2D uPicture; uniform mat4 uProj;
  vec2 seen(vec3 p) { vec4 c = uProj * vec4(p, 1.0); return clamp(c.xy / max(c.w, 1e-3) * 0.5 + 0.5, 0.002, 0.998); }`;

export function glass(shared, fine) {
  const scene = new THREE.Scene();
  const view = { uPicture: { value: null }, uProj: { value: new THREE.Matrix4() } };

  /* A drop of liquid glass that travels with the visitor and is pulled out of shape by speed */
  const centre = { value: new THREE.Vector3() }, radius = { value: .1 }, pull = { value: new THREE.Vector3() };
  const drop = new THREE.Mesh(new THREE.IcosahedronGeometry(1, fine ? 24 : 14), new THREE.ShaderMaterial({
    uniforms: { ...view, uTime: shared.uTime, uCentre: centre, uRadius: radius, uPull: pull },
    vertexShader: /* glsl */ `
      uniform vec3 uCentre, uPull; uniform float uRadius, uTime;
      varying vec3 vP, vN;
      void main() {
        float amount = length(uPull); vec3 dir = amount > 1e-4 ? uPull / amount : vec3(1.0, 0.0, 0.0);
        vec3 p = position; float along = dot(p, dir);
        float ripple = sin(p.x * 3.0 + uTime * 1.7) * sin(p.y * 3.4 - uTime * 1.3) * (0.025 + amount * 0.10);
        p *= 1.0 + ripple;
        p += dir * (along * amount * 0.8 + min(along, 0.0) * amount * 1.6);  // longer, with a tail
        p -= (position - dir * along) * amount * 0.35 / (1.0 + amount);      // and thinner
        vP = uCentre + p * uRadius;
        vN = normalize(position - dir * along * amount * 0.6 / (1.0 + amount));
        gl_Position = projectionMatrix * vec4(vP, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      ${common}
      uniform float uRadius; uniform vec3 uCentre; varying vec3 vP, vN;
      // Refract in through the front, across the drop, and out through the back
      vec2 through(vec3 I, vec3 N, float ior) {
        vec3 a = refract(I, N, 1.0 / ior);
        vec3 q = vP + a * 2.0 * uRadius * max(dot(-N, a), 0.0);
        vec3 m = normalize(uCentre - q), b = refract(a, m, ior);
        if (dot(b, b) < 0.01) b = reflect(a, m);
        return seen(q + b * 5.0);
      }
      void main() {
        vec3 I = normalize(vP), N = normalize(vN);
        vec3 c = vec3(texture2D(uPicture, through(I, N, 1.38)).r, texture2D(uPicture, through(I, N, 1.42)).g, texture2D(uPicture, through(I, N, 1.47)).b);
        float rim = pow(1.0 - max(dot(-I, N), 0.0), 3.0);
        vec3 R = reflect(I, N);
        c = c * (1.0 - rim * 0.55) + spectral(fract(R.x * 0.5 + R.y * 0.4 + 0.3)) * rim * 0.55;
        c += smoothstep(0.93, 0.97, dot(N, normalize(vec3(-0.45, 0.62, 0.64)))) * 0.75 + smoothstep(0.96, 0.99, dot(N, normalize(vec3(0.5, -0.55, 0.66)))) * 0.2;
        float edge = dot(-I, N), a = smoothstep(0.0, max(fwidth(edge) * 1.5, 0.02), edge); // a soft outline, so it needs no multisampling
        gl_FragColor = vec4(c * a, a);
      }`,
  }));
  drop.frustumCulled = false; drop.renderOrder = 1; drop.material.depthTest = false;
  scene.add(drop);

  const corner = new THREE.Vector3();
  const spot = new THREE.Vector3(), home = new THREE.Vector3(), speed = new THREE.Vector3();
  let settled = false;
  return {
    scene, view,
    // Where the glass is on the screen, in pixels: x, y, width, height
    bounds(box, w, h) {
      if (!drop.visible) return box.set(0, 0, 0, 0);
      const r = radius.value * 3.6 + .01, /* its tail at full speed included */ P = view.uProj.value; let x0 = 1, y0 = 1, x1 = -1, y1 = -1;
      for (let i = 0; i < 4; i++) {
        corner.set(centre.value.x + (i & 1 ? r : -r), centre.value.y + (i & 2 ? r : -r), centre.value.z).applyMatrix4(P);
        x0 = Math.min(x0, corner.x); x1 = Math.max(x1, corner.x); y0 = Math.min(y0, corner.y); y1 = Math.max(y1, corner.y);
      }
      const px = (v, n) => Math.min(n, Math.max(0, Math.round((v * .5 + .5) * n)));
      return box.set(px(x0, w), px(y0, h), px(x1, w) - px(x0, w), px(y1, h) - px(y0, h));
    },
    // names a and b are the stops either side of the visitor, t how far between them
    update(dt, a, b, t, camera, portrait, drift, still) {
      const place = (stop) => (portrait ? (TALL_AT[stop] ?? TALL) : PLACES[stop] ?? PLACES.entrance), from = place(a), to = place(b), size = lerp(NONE.test(a) ? 0 : from[2], NONE.test(b) ? 0 : to[2], t);
      home.set(lerp(from[0], to[0], t), lerp(from[1], to[1], t), 0);
      if (!settled || still) { spot.copy(home); speed.set(0, 0, 0); settled = true; }
      // On a spring: scrolling throws it, and it swings back
      if (!still) for (let i = 0, h = dt / 2; i < 2; i++) {
        speed.x += ((home.x - spot.x) * 46 - speed.x * 6.5) * h;
        speed.y += ((home.y - spot.y) * 46 - speed.y * 6.5 + drift * 26) * h;
        spot.addScaledVector(speed, h);
      }
      spot.x = Math.min(1.05, Math.max(-1.05, spot.x)); spot.y = Math.min(1.1, Math.max(-1.1, spot.y));
      const D = 2, P = camera.projectionMatrix.elements;
      centre.value.set(((spot.x + P[8]) * D) / P[0], ((spot.y + P[9]) * D) / P[5], -D);
      radius.value = (size * 2 * D) / P[5]; drop.visible = size > .002;
      pull.value.set(speed.x * camera.aspect, speed.y, 0).multiplyScalar(.28).clampLength(0, .6);
      view.uProj.value.copy(camera.projectionMatrix);
    },
  };
}
