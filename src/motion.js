// How the words, cards and buttons move. The rooms move in main.js.
// One character throughout: quick to leave, slow to land, never bouncing. Timings are in style.css.
const calm = matchMedia('(prefers-reduced-motion: reduce)');

export function motion() {
  // Headings rise word by word; lists arrive row by row
  for (const h of document.querySelectorAll('h2, h3')) {
    const words = [...h.childNodes].flatMap((n) => n.textContent.trim().split(/\s+/).filter(Boolean).map((word, i) => [word, n.className === 'fx' ? 'fx' : n.className === 'cap' && !i ? 'cap' : '']));
    h.replaceChildren(...words.flatMap(([word, kind], i) => {
      const mask = document.createElement('span'), ink = document.createElement('span');
      mask.className = `w ${kind}`.trim(); ink.textContent = word; ink.style.setProperty('--i', Math.min(i, 6));
      mask.append(ink); return i ? [' ', mask] : [mask];
    }));
  }
  for (const list of document.querySelectorAll('dl, .tools, .faq')) {
    [...list.querySelectorAll('dt, dd, li, details')].forEach((row, i) => row.style.setProperty('--i', list.matches('dl') ? i >> 1 : i));
  }
  const seen = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add('in'); seen.unobserve(e.target); }
  }, { rootMargin: '0px 0px -14% 0px' });
  document.querySelectorAll('.text, .label, .intro').forEach((el) => seen.observe(el));
  document.documentElement.classList.add('moves'); // only now may anything start out hidden

  // Cards tip towards the pointer and catch the light like foil; buttons lean after it
  for (const el of document.querySelectorAll('.work .label, .go')) {
    el.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || calm.matches) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 2 - 1).toFixed(3));
      el.style.setProperty('--my', ((e.clientY - r.top) / r.height * 2 - 1).toFixed(3));
    });
    el.addEventListener('pointerleave', () => { el.style.setProperty('--mx', 0); el.style.setProperty('--my', 0); });
  }
}

// Underlines the menu link of the room you are in
export function whereabouts(sections) {
  const links = [...document.querySelectorAll('.bar nav a')];
  return (stop) => {
    const id = sections.slice(0, stop + 1).findLast((s) => s.id)?.id;
    for (const a of links) a.hash === `#${id}` ? a.setAttribute('aria-current', 'location') : a.removeAttribute('aria-current');
  };
}
