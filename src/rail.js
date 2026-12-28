// The scrollbar: a strip of diffraction grating cut into slices, one tall slice per room. The slices fan out
// around where you are, like the slices of the computer, and trail behind when you move fast.
// Wheel, keys and touch still scroll the page in the ordinary way; this only shows and steers it.
import { isNight } from './theme.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function rail(sections) {
  const root = document.documentElement, el = document.createElement('div'), c = document.createElement('canvas'), tag = document.createElement('span');
  el.className = 'rail'; el.ariaHidden = 'true'; tag.className = 'rail-tag'; el.append(c, tag); document.body.append(el);
  root.classList.add('railed'); // only now may the ordinary scrollbar go
  const x = c.getContext('2d'); if (!x) { el.remove(); root.classList.remove('railed'); return; }
  const titles = []; let title = 'Start';
  for (const s of sections) { const h = s.querySelector('h2, h3'); if (h) title = h.textContent.trim(); titles.push(title); }
  let W, H, marks = [], max = 1, at = 0, lag = 0, hot = 0, over = false, drag = false, mouse = null, awake = false, before = 0;

  function measure() {
    if (root.classList.contains('plain')) return;
    W = el.clientWidth; H = el.clientHeight; const d = Math.min(devicePixelRatio, 2);
    c.width = W * d; c.height = H * d; x.setTransform(d, 0, 0, d, 0, 0);
    max = Math.max(1, root.scrollHeight - innerHeight);
    marks = sections.map((s) => clamp((s.offsetTop + s.offsetHeight / 2 - innerHeight / 2) / max, 0, 1));
    wake();
  }
  const near = (p) => marks.reduce((best, m, i) => (Math.abs(m - p) < Math.abs(marks[best] - p) ? i : best), 0);

  function draw(time) {
    const dt = Math.min(.05, (time - before) / 1000 || .016); before = time;
    at = clamp(scrollY / max, 0, 1);
    const k = calm.matches ? 1 : 1 - Math.exp(-dt * 9); lag += (at - lag) * k;
    const want = over || drag ? 1 : 0; hot += (want - hot) * (calm.matches ? 1 : 1 - Math.exp(-dt * 12));
    const room = sections[near(at)], dark = isNight() || room.matches('.work, .pass, [data-key=corridor], [data-key=plan], [data-key=iso], [data-key=inside]');
    const ink = dark ? '255,255,255' : '19,17,20', y = at * (H - 6) + 3, tail = lag * (H - 6) + 3, rush = clamp((at - lag) * 14, -1, 1);
    x.clearRect(0, 0, W, H);
    const size = W < 30 ? .36 : 1; // phones: thin enough to stay beside the words
    const GAP = 6, spread = 26 + hot * 16, edge = W < 30 ? 1 : 4, rooms = new Set(marks.map((m) => Math.round((m * (H - 6)) / GAP)));
    for (let i = 0; i * GAP <= H - 6; i++) {
      const Y = i * GAP + 3, behind = (Y - y) * (tail - y) > 0 && Math.abs(Y - y) < Math.abs(tail - y) + spread;
      const d = behind ? Math.max(0, Math.abs(Y - y) - Math.abs(tail - y)) : Math.abs(Y - y), swell = Math.exp(-((d / spread) ** 2)), tall = rooms.has(i);
      const long = ((tall ? 11 : 5) + hot * 3 + swell * (17 + hot * 7)) * size;
      x.fillStyle = swell > .06 ? `hsla(${(Y * 1.1 + at * 900) % 360}, 90%, ${dark ? 66 : 42}%, ${(.35 + swell * .65).toFixed(2)})` : `rgba(${ink},${tall ? .75 : .38})`;
      x.fillRect(W - edge - long, Y - 1 + rush * swell * 3, long, 2);
    }
    if (hot > .02 && mouse !== null) { x.fillStyle = `rgba(${ink},${(hot * .8).toFixed(2)})`; x.fillRect(W - 40, clamp(mouse, 1, H - 1) - .5, 36, 1); }
    // The reading laser: white-hot where the room is dark, red where it is light
    const L = (32 + hot * 6) * size;
    for (const [grow, alpha] of [[6, .1], [3.5, .16], [1.5, .3]]) { x.fillStyle = `rgba(255,58,30,${alpha})`; x.fillRect(W - edge - L - grow, y - 1.5 - grow, L + grow, 3 + grow * 2); } // its glow
    x.fillStyle = dark ? '#fff' : '#f0260e'; x.fillRect(W - edge - L, y - 1.5, L, 3);
    awake = Math.abs(at - lag) > .0004 || Math.abs(want - hot) > .01;
    if (awake) requestAnimationFrame(draw);
  }
  function wake() { if (!awake) { awake = true; before = performance.now(); requestAnimationFrame(draw); } }

  const place = (e) => { const b = el.getBoundingClientRect(); mouse = e.clientY - b.top; return clamp((mouse - 3) / (H - 6), 0, 1); };
  const say = (p) => { tag.textContent = titles[near(p)]; tag.style.transform = `translateY(${clamp(mouse, 14, H - 14).toFixed(0)}px) translateY(-50%)`; };
  el.addEventListener('pointerenter', () => { over = true; el.classList.add('on'); wake(); });
  el.addEventListener('pointerleave', () => { over = false; if (!drag) el.classList.remove('on'); wake(); });
  el.addEventListener('pointerdown', (e) => {
    if (e.button) return; e.preventDefault(); drag = true; el.setPointerCapture(e.pointerId);
    const p = place(e); say(p); scrollTo({ top: p * max, behavior: calm.matches || Math.abs(p - at) < .02 ? 'instant' : 'smooth' });
  });
  el.addEventListener('pointermove', (e) => { const p = place(e); say(p); if (drag && (e.movementY || e.movementX)) scrollTo({ top: p * max, behavior: 'instant' }); wake(); });
  const drop = () => { drag = false; if (!over) el.classList.remove('on'); wake(); };
  el.addEventListener('pointerup', drop); el.addEventListener('pointercancel', drop);
  addEventListener('scroll', wake, { passive: true }); addEventListener('themechange', wake);
  addEventListener('resize', measure); new ResizeObserver(measure).observe(document.body);
}
