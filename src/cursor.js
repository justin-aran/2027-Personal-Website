// The pointer is an aiming mark. A bright point sits exactly where the mouse is; a ring of foil follows it,
// stretches with speed, and snaps open into a frame around anything that can be pressed.
// Touch screens never see it, and the ordinary pointer stays if this script does not run.
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const PRESS = 'a, button, summary';

export function cursor() {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const root = document.documentElement, dot = document.createElement('i'), ring = document.createElement('i');
  dot.className = 'aim-dot'; ring.className = 'aim-ring'; dot.ariaHidden = ring.ariaHidden = 'true';
  document.body.append(ring, dot);
  const goal = { x: 0, y: 0, w: 34, h: 34, r: 17 }, now = { ...goal };
  let px = 0, py = 0, vx = 0, vy = 0, target = null, awake = false, before = 0, live = false;

  const pick = (el) => {
    const next = el?.closest?.(PRESS) ?? null;
    if (next !== target) { target = next; ring.classList.toggle('on', !!target); }
    ring.classList.toggle('grab', !!el?.closest?.('.rail'));
  };
  function frame(time) {
    const dt = Math.min(.05, (time - before) / 1000 || .016); before = time;
    if (target && !target.isConnected) pick(null);
    if (target) { // the frame leans a little towards the pointer, so it feels held
      const b = target.getBoundingClientRect(), cx = b.left + b.width / 2, cy = b.top + b.height / 2;
      Object.assign(goal, { x: cx + (px - cx) * .06, y: cy + (py - cy) * .12, w: b.width + 18, h: b.height + (b.height < 60 ? 4 : 14), r: 7 });
    } else Object.assign(goal, { x: px, y: py, w: 34, h: 34, r: 17 });
    const k = calm.matches ? 1 : 1 - Math.exp(-dt * 20), ox = now.x, oy = now.y; let far = 0;
    for (const key in now) { now[key] += (goal[key] - now[key]) * k; far += Math.abs(goal[key] - now[key]); }
    vx += ((now.x - ox) / dt - vx) * .3; vy += ((now.y - oy) / dt - vy) * .3;
    const pace = target || calm.matches ? 0 : Math.min(.5, Math.hypot(vx, vy) / 3600), turn = pace > .01 ? Math.atan2(vy, vx) : 0;
    ring.style.width = `${now.w.toFixed(1)}px`; ring.style.height = `${now.h.toFixed(1)}px`; ring.style.borderRadius = `${now.r.toFixed(1)}px`;
    ring.style.transform = `translate(${now.x.toFixed(1)}px, ${now.y.toFixed(1)}px) translate(-50%, -50%) rotate(${turn.toFixed(3)}rad) scale(${(1 + pace).toFixed(3)}, ${(1 - pace * .5).toFixed(3)})`;
    awake = far > .3 || pace > .01; if (awake) requestAnimationFrame(frame);
  }
  const wake = () => { if (!awake) { awake = true; before = performance.now(); requestAnimationFrame(frame); } };
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    px = e.clientX; py = e.clientY; dot.style.transform = `translate(${px}px, ${py}px)`;
    if (!live) { live = true; now.x = px; now.y = py; root.classList.add('aim'); } // the ordinary pointer leaves only now
    pick(e.target); wake();
  }, { passive: true });
  addEventListener('scroll', () => { if (live) { pick(document.elementFromPoint(px, py)); wake(); } }, { passive: true });
  root.addEventListener('mouseleave', () => { live = false; root.classList.remove('aim'); });
  addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') ring.classList.add('press'); else { live = false; root.classList.remove('aim'); } });
  addEventListener('pointerup', () => ring.classList.remove('press'));
}
