// Sculpts the hologram man once and packs him into src/man.bin. Run after changing src/sculpt.js: node tools/bake-man.mjs
import fs from 'node:fs';
import zlib from 'node:zlib';
import { sculpt } from '../src/sculpt.js';

const STEP = .0002, g = sculpt(), { position, normal, aBone, aWeight } = g.attributes, verts = position.count, index = g.index.array;
const parts = [Buffer.from(new Uint32Array([verts, index.length]).buffer)];
const range = Array.from({ length: verts }, (_, i) => i), column = (a, k) => range.map((i) => a.array[i * a.itemSize + k]);
const deltas = (v, back) => { const z = v.map((x, i) => { const d = x - (i < back ? 0 : v[i - back]); return (d << 1) ^ (d >> 31); }); parts.push(Buffer.from(z.map((x) => x & 255)), Buffer.from(z.map((x) => x >> 8))); };
for (let k = 0; k < 3; k++) deltas(column(position, k).map((x) => Math.round(x / STEP)), 1);
for (let k = 0; k < 3; k++) { const c = column(normal, k).map((x) => Math.round(x * 127)); parts.push(Buffer.from(c.map((x, i) => (x - (i ? c[i - 1] : 0)) & 255))); }
const weights = range.map((i) => { const w = [0, 1, 2, 3].map((k) => Math.round(aWeight.array[i * 4 + k] * 255)); w[0] += 255 - w[0] - w[1] - w[2] - w[3]; return w; });
for (let k = 0; k < 4; k++) parts.push(Buffer.from(range.map((i) => (weights[i][k] ? aBone.array[i * 4 + k] : 0)))); // a bone that does not pull is not named
for (let k = 0; k < 4; k++) parts.push(Buffer.from(weights.map((w) => w[k])));
deltas([...index], 3);
const packed = zlib.gzipSync(Buffer.concat(parts), { level: 9 });
fs.writeFileSync(new URL('../src/man.bin', import.meta.url), packed);
console.log(`${verts} points, ${index.length / 3} triangles, ${(packed.length / 1024).toFixed(0)} KB`);
