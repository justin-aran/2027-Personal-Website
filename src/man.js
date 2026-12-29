// Unpacks the hologram man's body (man.bin, written by tools/bake-man.mjs).
import * as THREE from 'three';
import { sculpt } from './sculpt.js';
import file from './man.bin?url';

export const STEP = .0002; // positions are stored in fifths of a millimetre

export function unpack(b) {
  const [verts, corners] = new Uint32Array(b.slice(0, 8).buffer); let at = 8;
  const plane = (n) => b.subarray(at, at += n);
  const deltas = (n, back) => { // 16-bit differences, low bytes first, then high bytes
    const lo = plane(n), hi = plane(n), out = new Int32Array(n);
    for (let i = 0; i < n; i++) { const z = lo[i] | (hi[i] << 8); out[i] = (z >> 1 ^ -(z & 1)) + (i < back ? 0 : out[i - back]); }
    return out;
  };
  const pos = new Float32Array(verts * 3), nor = new Int8Array(verts * 4), bone = new Uint8Array(verts * 4), weight = new Uint8Array(verts * 4);
  for (let a = 0; a < 3; a++) { const d = deltas(verts, 1); for (let i = 0; i < verts; i++) pos[i * 3 + a] = d[i] * STEP; }
  for (let a = 0; a < 3; a++) { const d = plane(verts); for (let i = 0, v = 0; i < verts; i++) nor[i * 4 + a] = v = (v + d[i]) << 24 >> 24; }
  for (const to of [bone, weight]) for (let a = 0; a < 4; a++) { const d = plane(verts); for (let i = 0; i < verts; i++) to[i * 4 + a] = d[i]; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
  g.setAttribute('aBone', new THREE.BufferAttribute(bone, 4));
  g.setAttribute('aWeight', new THREE.BufferAttribute(weight, 4, true));
  g.setIndex(new THREE.BufferAttribute(Uint16Array.from(deltas(corners, 3)), 1));
  return g;
}

export async function body() {
  try {
    const answer = await fetch(file); if (!answer.ok) throw new Error(answer.status);
    return unpack(new Uint8Array(await new Response(answer.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()));
  } catch { return sculpt(); } // an old browser makes its own, slowly
}
