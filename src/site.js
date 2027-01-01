// Two ways to see the same page. With effects: the museum in main.js. Plain: an ordinary web page, styled in plain.css.
// Effects are the default; the choice is remembered. The 3D code is only downloaded when it is wanted.
import { theme } from './theme.js';
import { footer } from './footer.js';

const root = document.documentElement, button = document.getElementById('view'), label = button.querySelector('span');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let show = null, loading = null, busy = false;

theme(document.getElementById('theme'));
footer();

function name() {
  const plain = root.classList.contains('plain');
  label.textContent = plain ? 'Show effects' : 'Plain view';
  button.ariaLabel = button.title = plain ? 'Show the website with effects' : 'Show the plain website, without effects';
}

// The section being read stays in place when the page changes shape around it
function keepPlace(change) {
  const all = [...document.querySelectorAll('main section:not(.pass)')], middle = innerHeight / 2;
  const here = scrollY < 80 ? null : all.find((s) => s.getBoundingClientRect().bottom > middle);
  change();
  if (!here) return scrollTo({ top: 0, behavior: 'instant' });
  const box = here.getBoundingClientRect(), y = scrollY + box.top;
  scrollTo({ top: root.classList.contains('plain') ? y - 90 : y + (box.height > innerHeight * 1.6 ? 0 : box.height / 2 - innerHeight / 2), behavior: 'instant' });
}

async function effects() {
  const first = !show, again = !!loading;
  keepPlace(() => { root.classList.remove('plain'); if (!first) root.classList.add('moves'); });
  if (first) {
    try { show = await (loading ??= import('./main.js').then(({ museum }) => museum())); if (again && !root.classList.contains('plain')) { root.classList.add('moves'); show.open(); } } catch (e) {
      console.warn('The effects need WebGL, so the plain page is shown instead.', e);
      root.classList.add('plain'); root.classList.remove('moves', 'railed'); button.hidden = true;
      return;
    }
  } else show.open();
}
function plain() {
  show?.close();
  // The effects leave each block at the angle it had on screen. Take that off, so the plain page is as flat as a freshly loaded one
  for (const el of document.querySelectorAll('.text, .label, h2, .tools')) for (const p of ['--near', '--v']) el.style.removeProperty(p);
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

// Marks the menu link of the part of the page that is in the middle of the screen
const parts = [...document.querySelectorAll('main section')], links = [...document.querySelectorAll('.places a')];
const belongs = { photos: 'experience', posts: 'experience' };
const watch = new IntersectionObserver((entries) => {
  const here = entries.findLast((e) => e.isIntersecting)?.target; if (!here) return;
  const id = parts.slice(0, parts.indexOf(here) + 1).findLast((s) => s.id)?.id;
  for (const a of links) a.hash === `#${belongs[id] ?? id}` ? a.setAttribute('aria-current', 'location') : a.removeAttribute('aria-current');
}, { rootMargin: '-50% 0px -50% 0px' });
parts.forEach((s) => watch.observe(s));

button.hidden = false; name();
if (!root.classList.contains('plain')) effects().then(name);
