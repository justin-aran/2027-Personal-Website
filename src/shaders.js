// Shared optics. A diffraction grating bends each wavelength by a different angle:
//   d (sin θ_light + sin θ_view) = n λ
// so colour depends on where the viewer stands. That is what makes foil look like foil.
export const optics = /* glsl */ `
  vec3 bump(vec3 x, vec3 off) { return clamp(1.0 - x * x - off, 0.0, 1.0); }
  // Visible spectrum, 0 = 400nm .. 1 = 700nm (Zucconi's six-bump fit)
  vec3 spectral(float x) {
    return bump(vec3(3.54585104, 2.93225262, 2.41593945) * (x - vec3(0.69549072, 0.49228336, 0.27699880)), vec3(0.02312639, 0.15225084, 0.52607955))
         + bump(vec3(3.90307140, 3.21182957, 3.96587128) * (x - vec3(0.11748627, 0.86755042, 0.66077860)), vec3(0.84897130, 0.88445281, 0.73949448));
  }
  vec3 grating(vec3 V, vec3 L, vec3 T, float d) {
    float u = abs(dot(V, T) + dot(L, T)) * d;
    vec3 c = vec3(0.0);
    for (int n = 1; n <= 5; n++) c += spectral((u / float(n) - 0.4) / 0.3) / sqrt(float(n));
    return c;
  }
  // A gallery to reflect: bright skylight, a horizon, a dark floor
  float gallery(vec3 R) {
    float sky = smoothstep(0.15, 0.75, R.y);
    float strip = smoothstep(0.08, 0.0, abs(R.x * 0.8 + R.z * 0.45 - 0.35)) * 0.9;
    float side = smoothstep(0.25, 0.9, -R.x) * 0.35;
    return 0.1 + sky * 0.65 + strip + side;
  }
`;

const out_ = /* glsl */ `
  #include <colorspace_fragment>
`;

// Each slice of the computer slides on its own, like a scan that has not settled.
export const sliceShift = /* glsl */ `
  uniform float uTime, uStir;
  attribute float aSlice;
  vec3 slide(vec3 p) {
    float band = exp(-pow((aSlice - 3.0 - 3.6 * sin(uTime * 0.31)) * 1.5, 2.0));
    float a = aSlice * 2.3 + uTime * 0.7;
    float k = band * (0.16 + uStir * 0.7) + uStir * 0.05;
    return p + vec3(sin(a) * k, 0.0, 0.0); // sideways only: forwards would bury the screen and the port
  }
`;

export const machine = {
  vertexShader: /* glsl */ `
    ${sliceShift}
    varying vec3 vL, vP, vN, vAcross, vUp;
    void main() {
      vL = slide(position);
      vec4 w = modelMatrix * vec4(vL, 1.0);
      vP = w.xyz; vN = mat3(modelMatrix) * normal;
      vAcross = mat3(modelMatrix) * normalize(vec3(-normal.z, 0.0, normal.x) + vec3(1e-4, 0.0, 0.0)); vUp = mat3(modelMatrix) * vec3(0.0, 1.0, 0.0);
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: /* glsl */ `
    ${optics}
    uniform vec3 uSun; uniform float uNight; uniform vec4 uPort; // half width, half height, height, depth
    varying vec3 vL, vP, vN, vAcross, vUp;
    // Circuit traces, printed as a change of grating direction: invisible until the light catches them
    float trace(vec2 p) {
      p *= 3.2; float w = length(fwidth(p)) * 0.6; vec2 c = floor(p), f = fract(p) - 0.5;
      float h = fract(sin(dot(c, vec2(27.1, 91.7))) * 4375.5);
      if (h > 0.5) f.x = -f.x;
      float d = min(abs(length(f - vec2(0.5)) - 0.5), abs(length(f + vec2(0.5)) - 0.5));
      float dotted = h > 0.82 ? length(f) - 0.2 : 1.0;
      return 1.0 - smoothstep(-w, w, min(d - 0.09, dotted));
    }
    void main() {
      if (abs(vL.x) < uPort.x && abs(vL.y - uPort.z) < uPort.y && vL.z < uPort.w) discard; // the way in
      vec3 N = normalize(vN), V = normalize(cameraPosition - vP);
      float side = step(abs(dot(N, vUp)), 0.5);
      float ink = side * trace(abs(vN.x) > abs(vN.z) ? vL.zy : vL.xy);
      vec3 T = normalize(mix(vAcross, vUp + vAcross * 0.35, ink));
      vec3 rainbow = grating(V, uSun, T, mix(1.5, 2.3, ink));
      float g = gallery(reflect(-V, N));
      vec3 c = vec3(g * 0.8 + 0.12) * mix(vec3(0.62, 0.61, 0.66), vec3(0.20, 0.18, 0.25), ink);
      c += rainbow * mix(0.55, 1.05, ink) * (0.35 + g * 0.6) + pow(1.0 - abs(dot(N, V)), 3.0) * 0.3;
      c = mix(vec3(0.62, 0.025, 0.006) * (0.4 + g), c, 0.25 + 0.75 * side); // laser light between the slices
      c *= 1.0 - 0.45 * uNight;
      gl_FragColor = vec4(c, 1.0);
      ${out_}
    }`,
};

export const crt = {
  vertexShader: /* glsl */ `
    varying vec2 vUv; varying vec3 vP, vN;
    void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: /* glsl */ `
    ${optics}
    uniform sampler2D map; uniform float uTime; varying vec2 vUv; varying vec3 vP, vN;
    void main() {
      vec3 V = normalize(cameraPosition - vP), N = normalize(vN);
      vec3 c = texture2D(map, vUv, -0.7).rgb * 1.25;
      c *= 0.78 + 0.22 * sin(vUv.y * 620.0);
      c += vec3(0.10, 0.012, 0.004) * smoothstep(0.12, 0.0, abs(fract(vUv.y + uTime * 0.13) - 0.5)); // refresh bar
      vec3 R = reflect(-V, N);
      c += spectral(fract(R.x * 0.6 + R.y * 0.8 + 0.2)) * 0.10 + smoothstep(0.55, 0.6, R.y + R.x * 0.3) * 0.09; // glass
      vec2 e = smoothstep(vec2(0.0), vec2(0.03), vUv) * smoothstep(vec2(0.0), vec2(0.03), 1.0 - vUv);
      gl_FragColor = vec4(c * e.x * e.y, 1.0);
      ${out_}
    }`,
};

// Inside the network cable: eight gold pins at the mouth, then packets of light racing you down
export const shaft = {
  vertexShader: /* glsl */ `
    varying vec3 vP; varying vec3 vN;
    void main() { vP = position; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    ${optics}
    uniform float uTime, uStart; uniform vec2 uHalf; varying vec3 vP, vN;
    float hash(float n) { return fract(sin(n * 127.1) * 43758.5); }
    void main() {
      if (abs(vN.z) > 0.5) discard;
      float s = uStart - vP.z, around = abs(vN.y) > 0.5 ? vP.x + 10.0 * vN.y : vP.y + 20.0 * vN.x;
      float lanes = around * 27.0, lane = floor(lanes), f = abs(fract(lanes) - 0.5);
      float h = hash(lane), run = fract(s * (0.35 + h * 0.5) - uTime * (0.5 + h * 1.4) + h * 7.0);
      float packet = smoothstep(0.62, 0.98, run) * step(f, 0.3) * step(0.35, h);
      vec3 c = vec3(0.20, 0.006, 0.002) * (0.5 + 0.5 * step(f, 0.42));
      c += mix(vec3(1.0, 0.09, 0.03), spectral(fract(h * 9.0 + s * 0.12)), step(0.62, h)) * packet * 1.3;
      c += vec3(1.0, 0.07, 0.02) * smoothstep(0.05, 0.0, abs(fract(s * 1.4) - 0.5) - 0.02) * 0.55; // ribs
      float pin = step(abs(fract(vP.x / (uHalf.x * 2.0) * 8.0) - 0.5), 0.27) * step(0.5, vN.y) * step(s, 1.1);
      c = mix(c, vec3(0.95, 0.62, 0.16) * (0.55 + 0.6 * smoothstep(0.6, 0.0, abs(s - 0.45))), pin);
      gl_FragColor = vec4(c, 1.0);
      ${out_}
    }`,
};

export const corridor = {
  vertexShader: /* glsl */ `
    varying vec3 vP, vN;
    void main() { vP = position; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    ${optics}
    uniform float uDoorOpen; uniform vec3 uCam, uGround; uniform vec3 uHalf; uniform vec4 uPlates[7]; // x side, y, z, half size
    varying vec3 vP, vN;
    float bay(float z) { return abs(fract(z / 6.0) - 0.5) * 6.0; } // 0 at a plate, 3 between plates
    float lamp(vec3 p) { // recessed strips running across the ceiling between plates
      return smoothstep(0.16, 0.12, abs(bay(p.z) - 3.0)) * step(uHalf.y - 0.02, p.y) * smoothstep(1.9, 1.85, abs(p.x));
    }
    float wall(vec3 p) {
      vec3 e = uHalf - abs(p);
      float crease = 1.0 - exp(-3.0 * max(min(max(e.x, e.y), 9.0), 0.0));
      float wash = 0.30 + 0.8 * exp(-pow(bay(p.z) * 0.62, 2.0)) * step(e.x, 0.02);
      wash += 0.35 * exp(-(uHalf.y - p.y) * 0.8);
      float seam = smoothstep(0.0, 0.03, abs(bay(p.z) - 3.0 + 0.25));
      return wash * crease * (0.35 + 0.65 * seam);
    }
    void main() {
      if (abs(vN.z) > 0.5) { // near end is always open; the far door opens when you reach it
        if (vP.z > -1.0 || uDoorOpen > 0.99) discard;
        gl_FragColor = vec4(uGround * uDoorOpen, 1.0);
        ${out_}
        return;
      }
      vec3 p = vP;
      float light = wall(p);
      vec3 red = vec3(0.90, 0.026, 0.005);
      vec3 c = red * light + vec3(1.0, 0.42, 0.28) * lamp(p) * 1.4;
      if (p.y < -uHalf.y + 0.02) { // polished floor: trace one bounce
        vec3 D = normalize(p - uCam); D.y = -D.y;
        float t = min((sign(D.x) * uHalf.x - p.x) / D.x, (uHalf.y - p.y) / D.y);
        vec3 h = p + D * t;
        vec3 r = red * wall(h) + vec3(1.0, 0.42, 0.28) * lamp(h) * 1.2;
        for (int i = 0; i < 7; i++) {
          vec4 q = uPlates[i];
          vec2 a = abs(vec2(h.z - q.z, h.y - q.y)) - q.w;
          float m = smoothstep(0.2, -0.25, max(a.x, a.y)) * step(0.0, h.x * q.x);
          r = mix(r, spectral(fract(h.y * 0.35 + h.z * 0.12)) * 0.55 + 0.03, m);
        }
        float f = 0.18 + 0.7 * pow(1.0 - abs(D.y), 3.0);
        c = mix(c * 0.55, r, f);
      }
      c = mix(uGround * uDoorOpen, c, smoothstep(-uHalf.z + 1.0, -uHalf.z + 9.0, p.z)); // the far end fades into the next room
      gl_FragColor = vec4(c, 1.0);
      ${out_}
    }`,
};

// A hologram plate: the surface is flat, but each pixel marches a ray into the volume behind it,
// so moving your head really does show you the side of the sculpture.
export const plate = {
  vertexShader: /* glsl */ `
    varying vec3 vP;
    void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    ${optics}
    uniform vec3 uCam; uniform float uTime; uniform float uHalf, uOn;
    varying vec3 vP;
    mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
    float box(vec3 p, vec3 b) { vec3 q = abs(p) - b; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0); }
    float cyl(vec3 p, float r, float h) { vec2 d = vec2(length(p.xz) - r, abs(p.y) - h); return min(max(d.x, d.y), 0.0) + length(max(d, 0.0)); }

    #if WORK == 0
    // Arrow pointer, extruded, on a plinth
    float seg(vec2 p, vec2 a, vec2 b, inout float s) {
      vec2 e = b - a, w = p - a, q = w - e * clamp(dot(w, e) / dot(e, e), 0.0, 1.0);
      bvec3 c = bvec3(p.y >= a.y, p.y < b.y, e.x * w.y > e.y * w.x);
      if (all(c) || all(not(c))) s = -s;
      return dot(q, q);
    }
    float map(vec3 p) {
      float base = box(p + vec3(0.0, 1.02, 0.0), vec3(0.42, 0.2, 0.34));
      p.xz *= rot(uTime * 0.35);
      vec2 q = p.xy - vec2(-0.32, 0.86);
      float s = 1.0, d = 9.0;
      vec2 a = vec2(0.0), b = vec2(0.0, -1.36), c = vec2(0.32, -1.06), e = vec2(0.53, -1.58),
           f = vec2(0.75, -1.49), g = vec2(0.54, -0.98), h = vec2(0.97, -0.96);
      d = min(d, seg(q, a, b, s)); d = min(d, seg(q, b, c, s)); d = min(d, seg(q, c, e, s)); d = min(d, seg(q, e, f, s));
      d = min(d, seg(q, f, g, s)); d = min(d, seg(q, g, h, s)); d = min(d, seg(q, h, a, s));
      vec2 w = vec2(s * sqrt(d), abs(p.z) - 0.13);
      return min(base, min(max(w.x, w.y), 0.0) + length(max(w, 0.0)) - 0.02);
    }
    #elif WORK == 1
    // Nested arches receding on a stair: objects that contain objects
    float map(vec3 p) {
      float d = 9.0;
      for (int i = 0; i < 4; i++) {
        float f = float(i);
        vec3 q = p - vec3(0.10 * f, -0.26 + 0.13 * f, 0.55 - 0.42 * f);
        q.xz *= rot(0.12 * f * sin(uTime * 0.3));
        float solid = box(q, vec3(0.80, 0.80, 0.09));
        float hole = min(length(q.xy - vec2(0.0, 0.12)) - 0.50, box(q + vec3(0.0, 0.45, 0.0), vec3(0.50, 0.57, 1.0)));
        d = min(d, max(solid, -hole));
        d = min(d, box(q + vec3(0.0, 0.86, 0.0), vec3(0.95, 0.065, 0.21)));
      }
      return d;
    }
    #elif WORK == 2
    // A house standing on the drum symbol for a database
    float map(vec3 p) {
      p.xz *= rot(0.5 + uTime * 0.25);
      float d = 9.0;
      for (int i = 0; i < 3; i++) d = min(d, cyl(p + vec3(0.0, 0.22 + 0.36 * float(i), 0.0), 0.68, 0.125) - 0.02);
      vec3 h = p - vec3(0.0, 0.24, 0.0);
      float body = max(box(h, vec3(0.42, 0.3, 0.36)), -box(h - vec3(0.0, -0.12, 0.36), vec3(0.1, 0.2, 0.2)));
      vec3 r = h - vec3(0.0, 0.32, 0.0);
      float roof = max(max(abs(r.z) - 0.46, -r.y), abs(r.x) * 0.62 + r.y * 0.78 - 0.35);
      return min(d, min(body, roof));
    }
    #elif WORK == 3
    // Records, shuffled, under a graduation cap
    float map(vec3 p) {
      float d = 9.0;
      for (int i = 0; i < 6; i++) {
        float f = float(i);
        vec3 q = p + vec3(0.0, 1.0 - 0.21 * f, 0.0);
        q.xz *= rot(0.3 + f * 0.2 + 0.35 * sin(uTime * 0.35 + f * 0.6));
        d = min(d, box(q, vec3(0.62, 0.03, 0.42)) - 0.015);
      }
      vec3 c = p - vec3(0.0, 0.66, 0.0);
      c.xy *= rot(0.16); c.yz *= rot(-0.14);
      d = min(d, cyl(c + vec3(0.0, 0.2, 0.0), 0.34, 0.16));
      vec3 k = c; k.xz *= rot(0.785 + uTime * 0.2);
      d = min(d, box(k, vec3(0.56, 0.025, 0.56)));
      return min(d, cyl(k - vec3(0.56, -0.2, 0.56), 0.035, 0.22)) * 0.9;
    }
    #elif WORK == 4
    // A sari-sari store with exactly four buttons
    float map(vec3 p) {
      p.xz *= rot(0.35 * sin(uTime * 0.3));
      float d = box(p + vec3(0.0, 0.68, 0.0), vec3(0.8, 0.34, 0.42));
      d = min(d, box(p + vec3(0.0, 0.32, -0.06), vec3(0.88, 0.035, 0.52)));
      d = min(d, box(p + vec3(0.0, 0.05, 0.4), vec3(0.8, 0.9, 0.035)));
      d = min(d, box(vec3(abs(p.x) - 0.76, p.y - 0.1, p.z - 0.32), vec3(0.035, 0.5, 0.035)));
      vec3 a = p - vec3(0.0, 0.74, 0.08); a.yz *= rot(0.38);
      d = min(d, box(a - vec3(0.0, 0.035 * sin(p.x * 21.0), 0.0), vec3(0.95, 0.05, 0.62)) * 0.7);
      vec3 b = vec3(abs(abs(p.x) - 0.36) - 0.18, p.y + 0.68, p.z - 0.44);
      return min(d, cyl(b.xzy, 0.125, 0.07) - 0.01);
    }
    #elif WORK == 5
    // A parol: the star lantern in a Filipino window, with two tassels
    float star(vec2 p, float r) {
      const vec2 a = vec2(0.809017, -0.587785), b = vec2(-0.809017, -0.587785);
      p.x = abs(p.x); p -= 2.0 * max(dot(a, p), 0.0) * a; p -= 2.0 * max(dot(b, p), 0.0) * b;
      p.x = abs(p.x); p.y -= r;
      vec2 e = 0.45 * vec2(0.587785, 0.809017) - vec2(0.0, 1.0);
      float h = clamp(dot(p, e) / dot(e, e), 0.0, r);
      return length(p - e * h) * sign(p.y * e.x - p.x * e.y);
    }
    float map(vec3 p) {
      p.y -= 0.16; p.xz *= rot(0.75 * sin(uTime * 0.4));
      float r = length(p.xy);
      float d = max(star(p.xy, 0.8), abs(p.z) - 0.30 * max(1.0 - r / 0.85, 0.04)) * 0.7; // faceted, thickest in the middle
      d = min(d, length(vec2(r - 0.84, p.z)) - 0.03);
      vec3 q = vec3(abs(p.x) - 0.5, p.y + 0.84, p.z); q.x += 0.05 * sin(p.y * 4.0 + uTime);
      d = min(d, (cyl(q, 0.05 + 0.09 * clamp(-q.y + 0.25, 0.0, 0.5) + 0.012 * sin(atan(q.z, q.x) * 8.0), 0.26)) * 0.7);
      return min(d, length(q - vec3(0.0, 0.29, 0.0)) - 0.075);
    }
    #else
    // A woven bag, open at the top so you can look in
    float map(vec3 p) {
      p.xz *= rot(0.45 + uTime * 0.25);
      vec3 q = p + vec3(0.0, 0.42, 0.0);
      float wide = 1.0 + 0.22 * q.y; q.xz /= wide;
      float weave = 0.016 * sin((q.x + q.z) * 30.0) * sin(q.y * 30.0) * sign(sin((q.x + q.z) * 15.0) * sin(q.y * 15.0));
      float d = max(box(q, vec3(0.76, 0.5, 0.34)) - 0.03 - weave, -box(q - vec3(0.0, 0.2, 0.0), vec3(0.71, 0.6, 0.29)));
      vec3 h = vec3(p.x, p.y - 0.18, abs(p.z) - 0.37);
      h.x = abs(h.x); float arch = h.y > 0.0 ? abs(length(h.xy) - 0.42) : abs(h.x - 0.42);
      return min(d * 0.7, max(length(vec2(arch, h.z)) - 0.05, -h.y - 0.34));
    }
    #endif

    vec3 normalAt(vec3 p) {
      vec2 e = vec2(0.002, -0.002);
      return normalize(e.xyy * map(p + e.xyy) + e.yyx * map(p + e.yyx) + e.yxy * map(p + e.yxy) + e.xxx * map(p + e.xxx));
    }
    void main() {
      vec3 V = normalize(uCam - vP), D = -V;
      const vec3 centre = vec3(0.0, 0.05, -0.95);
      vec3 o = vP - centre;
      float t = 0.0, d = 1.0, halo = 9.0;
      for (int i = 0; i < 64; i++) {
        d = map(o + D * t); halo = min(halo, d);
        if (d < 0.002 || t > 4.5) break;
        t += d;
      }
      // Rainbow transmission hologram: hue slides with the height of your eye
      float eye = V.y * 0.9 + V.x * 0.35;
      vec3 c = spectral(fract(vP.y * 0.16 + eye + 0.45)) * 0.07 + 0.008;
      c += spectral(fract(eye + 0.3)) * exp(-halo * 7.0) * 0.3;
      if (d < 0.01) {
        vec3 p = o + D * t, N = normalAt(p);
        float hue = 0.5 + 0.42 * sin(eye * 4.0 + p.y * 1.1 + p.z * 1.5 + N.x * 1.3);
        float lit = 0.25 + 0.75 * max(dot(N, normalize(vec3(-0.4, 0.8, 0.6))), 0.0);
        float rim = pow(1.0 - max(dot(N, V), 0.0), 2.5);
        c = spectral(hue) * lit * 1.15 + rim * spectral(fract(hue + 0.35)) * 0.9 + pow(lit, 6.0) * 0.45;
        c *= exp(-max(-p.z, 0.0) * 0.35);
        c *= 0.9 + 0.1 * sin(p.y * 190.0);
        // Printed in light from the bottom up; above the beam there are only faint slices
        float over = p.y - (uOn * 2.7 - 1.35);
        c *= mix(1.0, 0.16 * smoothstep(0.55, 0.75, fract(p.y * 13.0)) + 0.03, smoothstep(-0.01, 0.01, over));
        c += vec3(1.0, 0.85, 0.7) * exp(-abs(over) * 26.0) * step(0.001, uOn) * step(uOn, 0.999);
      }
      c += vec3(1.0, 0.35, 0.2) * exp(-abs(vP.y - uOn * 2.7 + 1.35) * 60.0) * 0.55 * step(0.001, uOn) * step(uOn, 0.999);
      vec3 T = vec3(0.0, 1.0, 0.0);
      c += grating(V, normalize(vec3(0.3, 0.9, 0.5)), T, 1.1) * 0.05;
      vec2 edge = smoothstep(uHalf, uHalf - 0.03, abs(vP.xy));
      c += (1.0 - edge.x * edge.y) * 0.5;
      gl_FragColor = vec4(c, 1.0);
      ${out_}
    }`,
};

export const maze = {
  vertexShader: /* glsl */ `
    varying vec3 vP, vN, vLocal; varying float vAlong;
    void main() {
      vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
      vP = w.xyz; vLocal = position; vN = normalize(mat3(instanceMatrix) * normal);
      vAlong = length(instanceMatrix[0].xyz) > length(instanceMatrix[2].xyz) ? 1.0 : 0.0;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: /* glsl */ `
    ${optics}
    uniform float uFade, uTime; uniform vec3 uGround;
    varying vec3 vP, vN, vLocal; varying float vAlong;
    void main() {
      vec3 V = normalize(cameraPosition - vP);
      vec3 T = mix(vec3(0.0, 0.0, 1.0), vec3(1.0, 0.0, 0.0), vAlong);
      float phase = (vP.x + vP.z) * 0.022 + uTime * 0.02;
      vec3 foil = spectral(fract(phase + abs(dot(V, T)) * 1.6 + vAlong * 0.28) * 0.9 + 0.05);
      float top = step(0.5, vN.y);
      vec3 side = foil * pow(vLocal.y + 0.5, 3.0) * 0.55 * (0.5 + 0.5 * abs(vN.x)) + 0.012;
      vec3 c = mix(side, foil * 1.0 + 0.12, top);
      gl_FragColor = vec4(mix(uGround, c, uFade), 1.0);
      ${out_}
    }`,
};

export const trail = {
  vertexShader: /* glsl */ `
    attribute float aStep; varying float vStep;
    void main() { vStep = aStep; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform float uDrawn, uFade; uniform vec3 uGround; varying float vStep;
    void main() {
      if (vStep > uDrawn) discard;
      float head = exp(-(uDrawn - vStep) * 45.0);
      gl_FragColor = vec4(mix(uGround, mix(vec3(0.95, 0.03, 0.008), vec3(1.0, 0.75, 0.65), head), uFade), 1.0);
      ${out_}
    }`,
};

export const shards = {
  vertexShader: /* glsl */ `
    attribute vec3 aSeed; varying vec3 vP, vSeed, vN; varying vec2 vUv;
    void main() {
      vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
      vP = w.xyz; vSeed = aSeed; vUv = uv;
      vN = normalize(mat3(modelMatrix) * (vec3(0.0, 0.0, 1.0) + (aSeed - 0.5) * 0.9));
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: /* glsl */ `
    ${optics}
    uniform float uShow, uTime;
    varying vec3 vP, vSeed, vN; varying vec2 vUv;
    void main() {
      if (vSeed.y > uShow) discard;
      vec3 V = normalize(cameraPosition - vP), N = normalize(vN);
      float g = gallery(reflect(-V, N));
      float turn = dot(V, N) * 1.4 + vSeed.x * 0.5 + (vUv.x + vUv.y) * 0.12 + uTime * 0.03;
      vec3 foil = spectral(0.06 + 0.88 * abs(fract(turn) * 2.0 - 1.0));
      vec3 c = foil * (0.45 + 0.35 * g) + vec3(0.02, 0.015, 0.03) + pow(g, 3.0) * 0.12;
      if (vSeed.z > 0.86) c = vec3(0.87, 0.02, 0.004);
      gl_FragColor = vec4(c, 1.0);
      ${out_}
    }`,
};
