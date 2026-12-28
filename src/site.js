// Two ways to see the same page. With effects: the museum in main.js. Plain: an ordinary web page, styled in plain.css.
// Effects are the default; the choice is remembered. The 3D code is only downloaded when it is wanted.
import { theme } from './theme.js';

const root = document.documentElement, button = document.getElementById('view'), label = button.querySelector('span');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let show = null, busy = false;

theme(document.getElementById('theme'));

function name() {
  const plain = root.classList.contains('plain');
  label.textContent = plain ? 'Show effects' : 'Plain view';
  button.ariaLabel = button.title = plain ? 'Show the website with effects' : 'Show the plain website, without effects';
}

// The section being read stays in place when the page changes shape around it
function keepPlace(change) {
  const all = [...document.querySelectorAll('main > section:not(.pass)')], middle = innerHeight / 2;
  const here = scrollY < 80 ? null : all.find((s) => s.getBoundingClientRect().bottom > middle);
  change();
  if (!here) return scrollTo({ top: 0, behavior: 'instant' });
  const box = here.getBoundingClientRect(), y = scrollY + box.top;
  scrollTo({ top: root.classList.contains('plain') ? y - 90 : y + box.height / 2 - innerHeight / 2, behavior: 'instant' });
}

async function effects() {
  const first = !show;
  keepPlace(() => { root.classList.remove('plain'); if (!first) root.classList.add('moves'); });
  if (first) {
    try { const { museum } = await import('./main.js'); show = await museum(); } catch (e) {
      console.warn('The effects need WebGL, so the plain page is shown instead.', e);
      root.classList.add('plain'); root.classList.remove('moves', 'railed'); button.hidden = true;
      return;
    }
  } else show.open();
}
function plain() {
  show?.close();
  keepPlace(() => { root.classList.add('plain'); root.classList.remove('moves'); });
}

button.addEventListener('click', async () => {
  if (busy) return; busy = true;
  const toPlain = !root.classList.contains('plain');
  try { localStorage.setItem('view', toPlain ? 'plain' : 'effects'); } catch { /* private window */ }
  const change = async () => { await (toPlain ? plain() : effects()); name(); };
  try {
    if (document.startViewTransition && !calm.matches && (show || toPlain)) {
      const fade = document.startViewTransition(change);
      for (const step of [fade.ready, fade.finished]) step.catch(() => {}); // a resized window skips the fade, not the change
      await fade.updateCallbackDone;
    } else await change();
  } finally { busy = false; }
});

button.hidden = false; name();
if (!root.classList.contains('plain')) effects().then(name);
