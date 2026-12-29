// Everything made of glass. It is drawn after the rest of the scene, by bending rays through
// the finished picture, so what you see inside it is really the room behind it.
import * as THREE from 'three';
import { optics } from './shaders.js';
import { CORRIDOR, CORRIDOR_TOP } from './walk.js';

const { lerp } = THREE.MathUtils;

// Where the drop floats at each stop: x and y from -1 to 1, radius as a share of screen height.
// Keep it off the words and off faces. Portrait screens use TALL instead.
const PLACES = {
  entrance: [.9, .3, .1], above: [.02, -.55, .13], dive: [0, 0, .2], corridor: [.6, -.42, .14],
  work1: [-.42, -.76, .09], work2: [0, .66, .1], work3: [-.02, .7, .1], work4: [-.06, .6, .1], work5: [.13, .62, .1], work6: [0, .68, .1], work7: [.1, .66, .1],
  threshold: [.68, -.5, .15], plan: [.36, -.12, .19], iso: [-.86, -.42, .11], inside: [.44, -.1, .1],
  side1: [-.82, -.62, .1], side2: [-.86, .5, .1], side3: [-.84, -.6, .1],
  art: [-.9, .66, .09],
  scatter: [.03, .52, .12], turn: [.84, -.55, .13], aligned: [.56, -.36, .1],
};
const TALL = [.74, .3, .055], TALL_AT = { aligned: [.7, .68, .055], inside: [.68, -.78, .055], art: [.76, .72, .055] }; // clear of the words, and of the artwork

export const PANES = [-12, -18.5, -23.2, -30, -35.6, -41.6, -49]; // sheets of fluted glass across the corridor, clear of every stop

const common = /* glsl */ `
  ${optics}
  uniform sampler2D uPicture, uDepth; uniform vec2 uSize; uniform mat4 uProj;
  vec2 seen(vec3 p) { vec4 c = uProj * vec4(p, 1.0); return clamp(c.xy / max(c.w, 1e-3) * 0.5 + 0.5, 0.002, 0.998); }`;

export function glass(shared, fine) {
  const scene = new THREE.Scene();
  const view = { uPicture: { value: null }, uDepth: { value: null }, uSize: { value: new THREE.Vector2() }, uProj: { value: new THREE.Matrix4() } };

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

  /* Fluted sheets that slice the corridor into strips until you break through them */
  const panes = new THREE.Group(); panes.rotation.x = -Math.PI / 2; panes.position.y = CORRIDOR_TOP;
  const sheet = new THREE.PlaneGeometry(CORRIDOR.x * 2, CORRIDOR.y * 2);
  const fluted = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: view,
    vertexShader: /* glsl */ `
      varying vec3 vP, vAxis; varying vec2 vL;
      void main() { vL = position.xy; vec4 p = modelViewMatrix * vec4(position, 1.0); vP = p.xyz; vAxis = (modelViewMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz; gl_Position = projectionMatrix * p; }`,
    fragmentShader: /* glsl */ `
      ${common}
      varying vec3 vP, vAxis; varying vec2 vL;
      void main() {
        vec2 here = gl_FragCoord.xy / uSize;
        if (texture2D(uDepth, here).r < gl_FragCoord.z) discard; // something stands in front of the glass
        float s = fract(vL.x * 3.2) * 2.0 - 1.0, near = smoothstep(0.1, 1.6, length(vP));
        vec3 c; vec2 uv;
        for (int i = 0; i < 3; i++) {
          uv = seen(vP * 1.6 - vAxis * s * near * (0.42 + 0.07 * float(i)));
          if (texture2D(uDepth, uv).r < gl_FragCoord.z) uv = here;
          vec3 t = texture2D(uPicture, uv).rgb;
          if (i == 0) c.r = t.r; else if (i == 1) c.g = t.g; else c.b = t.b;
        }
        c += (smoothstep(0.86, 1.0, abs(s)) * 0.10 + smoothstep(0.25, 0.0, abs(s + 0.45)) * 0.05) * near * vec3(1.0, 0.55, 0.45);
        vec2 e = vec2(${CORRIDOR.x.toFixed(1)}, ${CORRIDOR.y.toFixed(1)}) - abs(vL);
        c += smoothstep(0.05, 0.02, min(e.x, e.y)) * vec3(1.0, 0.5, 0.4) * near;
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  for (const z of PANES) { const p = new THREE.Mesh(sheet, fluted); p.position.z = z; panes.add(p); }
  scene.add(panes);

  const sheets = [...panes.children], corner = new THREE.Vector3();
  const spot = new THREE.Vector3(), home = new THREE.Vector3(), speed = new THREE.Vector3();
  let settled = false;
  return {
    scene, view, panes, drop,
    // Where the glass is on the screen, in pixels: x, y, width, height
    bounds(box, w, h) {
      if (panes.visible) return box.set(0, 0, w, h);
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
      // Each sheet fills the corridor, so only the nearest one ahead and the nearest behind can be seen
      if (panes.visible) {
        const here = camera.position.y - CORRIDOR_TOP;
        const ahead = PANES.findIndex((z) => z < here), behind = (ahead < 0 ? PANES.length : ahead) - 1;
        sheets.forEach((s, i) => { s.visible = i === ahead || i === behind; });
      }
      const place = (stop) => (portrait ? (TALL_AT[stop] ?? TALL) : PLACES[stop] ?? PLACES.entrance), from = place(a), to = place(b);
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
      radius.value = (lerp(from[2], to[2], t) * 2 * D) / P[5];
      pull.value.set(speed.x * camera.aspect, speed.y, 0).multiplyScalar(.28).clampLength(0, .6);
      view.uProj.value.copy(camera.projectionMatrix);
    },
  };
}
