// The footer lies under the page. At the end the whole page lifts off it like a sheet (style.css, "The end"), and once
// enough of it shows, the name ripples up. Point at or tap a letter and a ripple runs out from there.
const calm = matchMedia('(prefers-reduced-motion: reduce)');

export function footer() {
  const root = document.querySelector('.end'), name = root.querySelector('.end-name'), hall = document.getElementById('hall'), letters = [];
  for (const word of name.children) {
    word.replaceChildren(...[...word.textContent].map((c) => {
      const mask = document.createElement('span'), ink = document.createElement('span');
      ink.textContent = c; mask.append(ink); letters.push(ink); return mask;
    }));
  }

  // Up from below, a little too far, then settling: together the letters make one wave
  const rise = [{ transform: 'translateY(118%) scaleY(1.5)', easing: 'cubic-bezier(.15, .7, .3, 1)' }, { transform: 'translateY(-11%) scaleY(1.07)', offset: .52, easing: 'cubic-bezier(.4, 0, .5, 1)' },
    { transform: 'translateY(4%) scaleY(.98)', offset: .77, easing: 'cubic-bezier(.4, 0, .5, 1)' }, { transform: 'none' }];
  const wave = [{ transform: 'none', easing: 'cubic-bezier(.3, 0, .4, 1)' }, { transform: 'translateY(-13%) scaleY(1.09)', offset: .38, easing: 'cubic-bezier(.4, 0, .5, 1)' }, { transform: 'translateY(4%) scaleY(.98)', offset: .72 }, { transform: 'none' }];
  let playing = [], risen = false;
  const play = (frames, duration, delay) => { playing.forEach((a) => a.cancel()); playing = letters.map((el, i) => el.animate(frames, { duration, delay: delay(i), fill: 'backwards' })); };
  const busy = () => playing.some((a) => a.playState === 'running');

  const seen = ([e]) => { // more than half of the footer is uncovered
    if (e.isIntersecting === risen) return; risen = e.isIntersecting;
    name.classList.toggle('under', !risen);
    if (risen && !calm.matches) play(rise, 1150, (i) => i * 58); else { playing.forEach((a) => a.cancel()); playing = []; }
  };
  const fold = document.querySelector('.fold'); let tall = 0, watch = null, lift = null;
  const tied = 'ScrollTimeline' in window && CSS.supports('animation-range: 0% 100%');
  new ResizeObserver(() => { // the page has to lift by exactly as much as the footer is high
    if (root.offsetHeight === tall) return; tall = root.offsetHeight;
    if (tied) { // the 3D picture is tied to the scroll by the browser itself; made anew, as a running one keeps the old height
      lift?.cancel();
      lift = hall.animate([{ transform: 'none' }, { transform: `translateY(calc(100dvh - 100lvh - ${tall}px))` }],
        { timeline: new ScrollTimeline({ source: document.documentElement, axis: 'block' }), rangeStart: `calc(100% - ${tall}px)`, rangeEnd: '100%', fill: 'both' });
    }
    watch?.disconnect(); watch = new IntersectionObserver(seen, { rootMargin: `0px 0px -${Math.round(tall * .55)}px 0px` }); watch.observe(fold);
  }).observe(root, { box: 'border-box' });
  name.classList.add('under');

  const ripple = (e) => {
    const from = letters.indexOf(e.target.closest('.end-name span span') ?? e.target.firstElementChild);
    if (from >= 0 && risen && !busy() && !calm.matches) play(wave, 720, (i) => Math.abs(i - from) * 48);
  };
  name.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse') ripple(e); });
  name.addEventListener('click', ripple);

  const bottom = () => scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
  root.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) bottom(); }); // reached with the keyboard while still covered

  // Browsers that cannot tie the 3D picture to the scroll by themselves
  if (!tied) {
    addEventListener('scroll', () => { const y = Math.min(0, fold.getBoundingClientRect().bottom - innerHeight); hall.style.transform = y ? `translateY(${y}px)` : ''; }, { passive: true });
  }
}
