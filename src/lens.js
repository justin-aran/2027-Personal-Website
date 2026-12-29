// What the visitor looks through: light blooms in the dark rooms, and moving fast bends
// the edges of the picture into a spectrum, as cheap glass does.
import * as THREE from 'three';
import { optics } from './shaders.js';

const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

export function lens(renderer, phone) {
  const type = THREE.HalfFloatType, target = (o) => new THREE.WebGLRenderTarget(1, 1, { type, ...o });
  // The picture is packed into 32 bits a pixel: half the memory traffic, which is what slows a laptop's built-in graphics
  const samples = phone && devicePixelRatio > 2.4 ? 2 : 4; // pixels this small need less smoothing. The same for both sets: another number would mean building every program again
  const canvasses = () => ({ box: new THREE.Vector4(), picture: target({ samples, type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat, resolveDepthBuffer: false }), panes: target({ depthBuffer: false }) });
  // Phones keep a second, smaller set for drawing on while the page moves. Both stay ready, so swapping costs nothing
  const sharp = canvasses(), quick = phone ? canvasses() : sharp, { picture, panes } = sharp;
  const glow = [target({ depthBuffer: false }), target({ depthBuffer: false })];
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), stage = new THREE.Scene().add(quad), eye = new THREE.Camera();
  quad.frustumCulled = false;
  const pass = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, depthTest: false, depthWrite: false });
  const run = (material, to) => { quad.material = material; renderer.setRenderTarget(to); renderer.render(stage, eye); };

  const bright = pass({ tex: { value: null }, px: { value: new THREE.Vector2() } }, /* glsl */ `
    uniform sampler2D tex; uniform vec2 px; varying vec2 vUv;
    vec3 pick(vec2 o) { vec3 c = texture2D(tex, vUv + o * px).rgb; float m = max(c.r * 0.55, max(c.g, c.b)); return c * smoothstep(0.35, 0.95, m); }
    void main() { gl_FragColor = vec4((pick(vec2(-1.0)) + pick(vec2(1.0)) + pick(vec2(-1.0, 1.0)) + pick(vec2(1.0, -1.0))) * 0.25, 1.0); }`);
  const blur = pass({ tex: { value: null }, dir: { value: new THREE.Vector2() } }, /* glsl */ `
    uniform sampler2D tex; uniform vec2 dir; varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tex, vUv).rgb * 0.227;
      c += (texture2D(tex, vUv + dir * 1.385).rgb + texture2D(tex, vUv - dir * 1.385).rgb) * 0.316;
      c += (texture2D(tex, vUv + dir * 3.231).rgb + texture2D(tex, vUv - dir * 3.231).rgb) * 0.0703;
      gl_FragColor = vec4(c, 1.0);
    }`);
  const final = pass({ tex: { value: picture.texture }, soft: { value: glow[0].texture }, glass: { value: panes.texture }, uGlow: { value: 0 }, uBend: { value: 0 }, uAspect: { value: 1 }, uPx: { value: new THREE.Vector2() }, uCrisp: { value: 0 }, uWave: { value: new THREE.Vector4() } }, /* glsl */ `
    ${optics}
    uniform sampler2D tex, soft, glass; uniform float uGlow, uBend, uAspect, uCrisp; uniform vec2 uPx; uniform vec4 uWave; varying vec2 vUv;
    vec3 look(vec2 uv) { vec4 g = texture2D(glass, uv); return texture2D(tex, uv).rgb * (1.0 - g.a) + g.rgb; }
    void main() {
      vec2 d = vUv - 0.5; float r = dot(d * vec2(min(uAspect, 1.6), 1.0), d * vec2(min(uAspect, 1.6), 1.0));
      vec3 c = look(vUv);
      if (abs(uBend) * r > 0.0008) { // the middle of the picture hardly bends, so it is left alone
        ${phone ? `// one look for each colour
        vec2 k = d * uBend * r; c = vec3(look(vUv - k * 0.35).r, c.g, look(vUv + k * 0.3).b);` : `vec3 sum = vec3(0.0), weight = vec3(1e-4);
        for (int i = 0; i < 12; i++) {
          float t = (float(i) + 0.5) / 12.0; vec3 w = spectral(t) + 0.02;
          sum += look(0.5 + d * (1.0 - uBend * r * (t - 0.4))) * w; weight += w;
        }
        c = sum / weight;`}
      } else if (uCrisp > 0.0) { // sharpen, but never past the brightest or darkest neighbour, so no halos
        vec3 t = texture2D(tex, vUv).rgb, n = texture2D(tex, vUv + vec2(0.0, uPx.y)).rgb, s = texture2D(tex, vUv - vec2(0.0, uPx.y)).rgb, e = texture2D(tex, vUv + vec2(uPx.x, 0.0)).rgb, w = texture2D(tex, vUv - vec2(uPx.x, 0.0)).rgb;
        c += (clamp(t + (t * 4.0 - n - s - e - w) * uCrisp, min(t, min(min(n, s), min(e, w))), max(t, max(max(n, s), max(e, w)))) - t) * (1.0 - texture2D(glass, vUv).a);
      }
      if (uWave.w > 0.001) { // a ring running outwards through the picture, as through water
        vec2 q = (vUv - uWave.xy) * vec2(uAspect, 1.0); float far = length(q), k = (far - uWave.z) * 16.0;
        vec2 push = q / max(far, 1e-3) * exp(-k * k) * uWave.w * 0.03 / vec2(uAspect, 1.0);
        float in_ring = exp(-k * k) * min(uWave.w * 3.0, 1.0);
        c = mix(c, vec3(look(vUv - push * 1.6).r, look(vUv - push).g, look(vUv - push * 0.5).b), in_ring);
      }
      c += texture2D(soft, vUv).rgb * uGlow;
      gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>
    }`);

  const box = new THREE.Vector4(), both = new THREE.Vector4(); // the part of the picture with glass in it
  // While the page moves on a phone, even the last step is drawn small: into the bottom left corner of the canvas, which is
  // then enlarged to fill the screen. Resizing the canvas instead would stall, and drawing it whole was most of the work
  const canvas = renderer.domElement, whole = new THREE.Vector2(); let corner = false;
  function frameUp(small) {
    const { width, height } = quick.picture;
    if (small) { renderer.setViewport(0, 0, width / renderer.getPixelRatio(), height / renderer.getPixelRatio()); } else if (corner) { renderer.getSize(whole); renderer.setViewport(0, 0, whole.x, whole.y); }
    if (small !== corner) canvas.style.transform = small ? `scale(${canvas.width / width}, ${canvas.height / height})` : '';
    corner = small;
  }
  return {
    wave: final.uniforms.uWave.value, // x, y, radius, strength
    resize(w, h, ratio, crisp, moving = ratio) {
      final.uniforms.uCrisp.value = crisp;
      for (const [set, r] of phone ? [[sharp, ratio], [quick, moving]] : [[sharp, ratio]]) {
        const W = Math.max(1, Math.round(w * r)), H = Math.max(1, Math.round(h * r));
        set.panes.setSize(W, H); set.picture.setSize(W, H); set.box.set(0, 0, W, H);
      }
      if (corner) { corner = false; canvas.style.transform = ''; }
      for (const g of glow) g.setSize(Math.max(1, Math.ceil(w / 3)), Math.max(1, Math.ceil(h / 3)));
      bright.uniforms.px.value.set(1.2 / w, 1.2 / h);
      final.uniforms.uAspect.value = w / h;
    },
    // Builds the programs for something without holding up the page, then draws it once in a corner nobody sees
    async prepare(thing, camera, lit) {
      renderer.setRenderTarget(picture); const built = renderer.compileAsync(thing, camera, lit); renderer.setRenderTarget(null);
      await built;
    },
    async prepareSelf(glass, camera) {
      const all = [];
      for (const [m, to] of [[bright, glow[0]], [blur, glow[0]], [final, null]]) { quad.material = m; renderer.setRenderTarget(to); all.push(renderer.compileAsync(stage, eye)); }
      renderer.setRenderTarget(panes); all.push(renderer.compileAsync(glass.scene, camera)); renderer.setRenderTarget(null);
      await Promise.all(all);
    },
    tryOut(thing, camera) {
      const seen = []; thing.traverse((o) => { seen.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; });
      const { x, y, z, w } = picture.viewport; picture.viewport.set(0, 0, 4, 4);
      const clear = renderer.autoClear; renderer.autoClear = false;
      renderer.setRenderTarget(picture); renderer.render(thing, camera); renderer.setRenderTarget(null);
      renderer.autoClear = clear; picture.viewport.set(x, y, z, w);
      for (const [o, visible, culled] of seen) { o.visible = visible; o.frustumCulled = culled; }
    },
    render(scene, camera, amount, bend, glass, moving = false) {
      const { picture, panes, box: wasBox } = moving ? quick : sharp;
      final.uniforms.tex.value = picture.texture; final.uniforms.glass.value = panes.texture; final.uniforms.uPx.value.set(1 / picture.width, 1 / picture.height);
      renderer.setRenderTarget(picture); renderer.render(scene, camera);
      glass.view.uPicture.value = picture.texture;
      renderer.setClearColor(0, 0);
      glass.bounds(box, picture.width, picture.height); // redraw only where the glass is, and where it just was
      const x = Math.min(box.x, wasBox.x), y = Math.min(box.y, wasBox.y);
      both.set(x, y, Math.max(box.x + box.z, wasBox.x + wasBox.z) - x, Math.max(box.y + box.w, wasBox.y + wasBox.w) - y); wasBox.copy(box);
      panes.scissor.copy(both); panes.scissorTest = true;
      renderer.setRenderTarget(panes); renderer.render(glass.scene, camera);
      if (amount > .01) {
        bright.uniforms.tex.value = picture.texture; run(bright, glow[0]);
        for (const s of moving ? [1.7] : [1, 2.2]) {
          blur.uniforms.tex.value = glow[0].texture; blur.uniforms.dir.value.set(s / glow[0].width, 0); run(blur, glow[1]);
          blur.uniforms.tex.value = glow[1].texture; blur.uniforms.dir.value.set(0, s / glow[0].height); run(blur, glow[0]);
        }
      }
      final.uniforms.uGlow.value = amount > .01 ? amount : 0; final.uniforms.uBend.value = bend;
      frameUp(moving && quick.picture.width < canvas.width); run(final, null);
    },
  };
}
