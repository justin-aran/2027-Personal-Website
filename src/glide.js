// A mouse wheel moves in jumps of 100 pixels. This turns the jumps into one continuous glide, stepped by
// main.js at the start of each frame so the words and the room always move together.
// Trackpads, touch, keys and the scrollbar are smooth already and are left alone.
export function glide(allowed) {
  let goal = 0, at = 0, moving = false, finger = -1e4;
  const stop = () => { moving = false; };
  addEventListener('wheel', (e) => {
    if (!allowed() || e.defaultPrevented || e.ctrlKey || e.shiftKey || e.metaKey) return;
    // A trackpad sends many small steps; a wheel only big ones (how big depends on the display's scaling)
    if (e.deltaMode === 0 && Math.abs(e.deltaY) < 40) finger = e.timeStamp;
    if (!e.deltaY || e.timeStamp - finger < 400) return stop();
    e.preventDefault();
    if (!moving) { moving = true; at = goal = scrollY; }
    const step = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaMode === 2 ? e.deltaY * innerHeight * .8 : e.deltaY;
    goal = Math.min(document.documentElement.scrollHeight - innerHeight, Math.max(0, goal + step));
  }, { passive: false });
  for (const type of ['pointerdown', 'keydown', 'click']) addEventListener(type, stop);
  return (dt) => {
    if (!moving) return;
    if (Math.abs(scrollY - at) > 3) return stop(); // something else has moved the page
    at += (goal - at) * (1 - Math.exp(-dt * 11));
    if (Math.abs(goal - at) < .4) { at = goal; moving = false; }
    scrollTo({ top: at, behavior: 'instant' });
  };
}
