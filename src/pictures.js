// Justin's photographs, and the objects that only make sense from one place.
import * as THREE from 'three';
import { optics } from './shaders.js';
import { keys, GALLERY, ART, CORRIDOR_TOP } from './walk.js';

// Photographs wait until the first room is on screen, so they never compete with it for the connection
const waiting = [];
function photo(src) {
  const map = new THREE.Texture();
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  waiting.push({ map, src });
  return map;
}
export async function hang(ready) { // ready(map) is called as each one arrives, decoded
  const next = async () => {
    for (let p; (p = waiting.shift());) {
      try { // unpacked in the background, already the right way up, so handing it to the graphics chip is quick
        const file = await (await fetch(p.src)).blob();
        p.map.image = await createImageBitmap(file, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); p.map.flipY = false;
      } catch { // an older browser
        const img = new Image(); img.src = p.src;
        try { await img.decode(); } catch { continue; }
        p.map.image = img;
      }
      p.map.needsUpdate = true; await ready(p.map);
    }
  };
  await Promise.all([next(), next(), next()]);
}
const printed = (o) => { // a picture sampled a touch sharper than the graphics chip would choose
  const m = new THREE.MeshBasicMaterial(o); m.onBeforeCompile = crisp; return m;
};
const crisp = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'diffuseColor *= texture2D(map, vMapUv, -0.7);'); };

/* ---------- One frame, three portraits. Fins stand at right angles to the back picture:
   from the left you see only their left faces, from the right only their right faces. ---------- */

export function portraits(left, front, right) {
  const W = 2.8, H = 4.2, N = 22, s = W / N, g = new THREE.Group(), y = H / 2;
  const face = (quads, map) => {
    const pos = [], uv = [], idx = [];
    quads.forEach(([x0, z0, u0, x1, z1, u1], q) => {
      pos.push(x0, -y, z0, x1, -y, z1, x1, y, z1, x0, y, z0); uv.push(u0, 0, u1, 0, u1, 1, u0, 1);
      idx.push(...[0, 1, 2, 0, 2, 3].map((i) => i + q * 4));
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
    return new THREE.Mesh(geo, printed({ map: photo(map) }));
  };
  const strips = Array.from({ length: N }, (_, i) => i), at = (i) => i * s - W / 2;
  g.add(
    face([[-W / 2, 0, 0, W / 2, 0, 1]], front),
    face(strips.map((i) => [at(i + 1) - .002, 0, i / N, at(i + 1) - .002, s, (i + 1) / N]), left),
    face(strips.map((i) => [at(i) + .002, s, i / N, at(i) + .002, 0, (i + 1) / N]), right));
  const ink = new THREE.MeshBasicMaterial({ color: '#131114' });
  for (const [w, h, x, yy] of [[W + .16, .08, 0, y + .04], [W + .16, .08, 0, -y - .04], [.08, H, W / 2 + .04, 0], [.08, H, -W / 2 - .04, 0]]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(w, h, s + .06), ink); bar.position.set(x, yy, s / 2); g.add(bar);
  }
  const back = new THREE.Mesh(new THREE.PlaneGeometry(W + .16, H + .16), ink); back.rotation.y = Math.PI; back.position.z = -.02; g.add(back);
  g.position.copy(GALLERY); g.userData = { frame: ink };
  return g;
}

/* ---------- The impossible triangle. Three separate plates, lined up along the sight lines
   of the "iso" stop. Lean the camera and the joints come apart. ---------- */

export function impossible(small) { // small: clears the header on phones
  const eye = keys.iso.pos, ahead = keys.iso.look.clone().sub(eye).normalize();
  const across = new THREE.Vector3().crossVectors(ahead, new THREE.Vector3(0, 1, 0)).normalize(), up = new THREE.Vector3().crossVectors(across, ahead);
  const [r1, r2, r3] = [.62, 1.2, 1.78], size = small ? .0135 : .0285, lift = .086 + 1.79 * size; // radians: size of one unit, height above the maze
  const pt = (a, b) => [(b + a / 2) * 2 / Math.sqrt(3), -a]; // from distances to two sides to x, y
  const L = [pt(r3, -r3 - r2), pt(r3, r2), pt(-r2 - r1, r2), pt(-2 * r1, r1), pt(r2, r1), pt(r2, -r2 - r3)];
  const g = new THREE.Group();
  ['#ff5a3c', '#7be0c0', '#5a49d8'].forEach((color, k) => {
    const turn = (k * 2 * Math.PI) / 3, c = Math.cos(turn), s = Math.sin(turn);
    const flat = L.map(([x, y]) => new THREE.Vector2(x * c - y * s, x * s + y * c));
    const idx = THREE.ShapeUtils.triangulateShape(flat, []).flat(), pos = [];
    for (const p of flat) { // push each corner along its own line of sight
      const far = 66 + k * 5 + p.x * 1.2 * (k - 1) + p.y * (1.5 - k);
      const v = ahead.clone().addScaledVector(across, p.x * size).addScaledVector(up, p.y * size + lift).multiplyScalar(far).add(eye);
      pos.push(v.x, v.y, v.z);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx);
    g.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true })));
  });
  g.userData.fade = (v) => g.children.forEach((c) => { c.material.opacity = v; });
  return g;
}

/* ---------- Moiré: two identical sets of rings at different depths. The waves are not drawn;
   they appear between the two sets, and run when you move. ---------- */

export function rings() {
  const g = new THREE.Group(), fade = { value: 0 };
  for (const [z, x] of [[-63, .22], [-66.5, -.22]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uFade: fade, uScale: { value: 40 / (-z - 52) } },
      vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform float uFade, uScale; varying vec2 vP;
        void main() {
          float r = length(vP) * uScale * 1.5, w = fwidth(r);
          float line = smoothstep(0.24 + w, 0.24, abs(fract(r) - 0.5)) * smoothstep(0.9, 0.3, w);
          gl_FragColor = vec4(vec3(0.9, 0.05, 0.02), line * uFade * smoothstep(13.0, 6.0, length(vP)));
        }`,
    }));
    m.position.set(x, 0, z); g.add(m);
  }
  g.rotation.x = -Math.PI / 2; g.position.y = CORRIDOR_TOP; g.userData = { fade };
  return g;
}

/* ---------- Dust in the air. Invisible while you stand still; speed draws it out into streaks. ---------- */

export function streaks(shared) {
  const N = 420, BOX = 14, seed = new Float32Array(N * 4).map(() => Math.random());
  const geo = new THREE.InstancedBufferGeometry(); geo.instanceCount = N;
  geo.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
  const velocity = { value: new THREE.Vector3() }, day = { value: 1 };
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uVelocity: velocity, uDay: day, uTime: shared.uTime },
    vertexShader: /* glsl */ `
      uniform vec3 uVelocity; attribute vec4 aSeed; varying vec2 vS; varying float vHue;
      void main() {
        vec3 p = cameraPosition + mod(aSeed.xyz * ${BOX}.0 - cameraPosition, ${BOX}.0) - ${BOX / 2}.0;
        vec4 a = viewMatrix * vec4(p, 1.0), b = viewMatrix * vec4(p + uVelocity, 1.0);
        a.z = min(a.z, -0.12); b.z = min(b.z, -0.12);
        vec4 A = projectionMatrix * a, B = projectionMatrix * b, c = mix(A, B, position.x);
        vec2 d = B.xy / B.w - A.xy / A.w; d = length(d) > 1e-5 ? normalize(d) : vec2(1.0, 0.0);
        c.xy += vec2(-d.y, d.x) * position.y * 0.009 * (0.4 + aSeed.w) * projectionMatrix[1][1];
        vS = vec2(position.x, position.y); vHue = aSeed.w; gl_Position = c;
      }`,
    fragmentShader: /* glsl */ `
      ${optics}
      uniform vec3 uVelocity; uniform float uDay; varying vec2 vS; varying float vHue;
      void main() {
        vec3 c = spectral(fract(vHue * 7.0));
        float a = sin(vS.x * 3.1416) * (1.0 - abs(vS.y)) * smoothstep(0.12, 0.9, length(uVelocity));
        gl_FragColor = vec4(mix(c + 0.15, c * 0.5, uDay), a * mix(0.85, 0.6, uDay));
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.userData = { velocity: velocity.value, day };
  return mesh;
}

/* ---------- Zoetrope: his artwork on a drum that turns with the visitor's speed ---------- */

export function zoetrope(names) {
  const g = new THREE.Group(), drum = new THREE.Group(), posters = [], R = 3.5, H = 2.35;
  g.position.copy(ART); g.add(drum);
  names.forEach((name, i) => {
    const holder = new THREE.Group(), map = photo(`./art/${name}.webp`);
    // Readable from outside and, through the gap, from inside: the back is not a mirror image
    const front = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), printed({ map }));
    const back = new THREE.Mesh(front.geometry, printed({ map, color: '#9a98a0' })); back.rotation.y = Math.PI; back.position.z = -.02;
    const wide = name === 'festival' ? 1131 / 1600 : name === 'camp' ? .75 : 1;
    front.scale.set(H * wide, H, 1); back.scale.copy(front.scale);
    holder.rotation.y = (i / names.length) * Math.PI * 2; front.position.z = R; back.position.z = R - .02;
    holder.add(front, back); drum.add(holder); posters.push(front);
  });
  const steel = new THREE.MeshBasicMaterial({ color: '#131114' });
  for (const y of [-1, 1]) { const rail = new THREE.Mesh(new THREE.TorusGeometry(R, .025, 6, 120), steel); rail.rotation.x = Math.PI / 2; rail.position.y = y * (H / 2 + .09); drum.add(rail); }
  g.userData = { drum, posters, frame: steel };
  return g;
}
