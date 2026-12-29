// The timeline: a beam runs down beside the years and lights each entry as it reaches it. Where the browser can tie the
// beam to the scroll itself (style.css, "scroll-driven"), it does, and nothing here runs per frame. Elsewhere main.js takes the steps.
export function timeline() {
  const root = document.querySelector('.years'), beam = root.querySelector('.beam b'), spark = root.querySelector('.spark');
  const lit = new IntersectionObserver((entries) => { for (const e of entries) e.target.classList.toggle('lit', e.isIntersecting || e.boundingClientRect.top < innerHeight * .5); }, { rootMargin: '0px 0px -38% 0px' });
  root.querySelectorAll('.entry').forEach((el) => lit.observe(el));
  if (CSS.supports('animation-timeline: view()')) return { measure() {}, step() {} };
  let top = 0, tall = 1, was = -1;
  return {
    measure() { top = root.getBoundingClientRect().top + scrollY; tall = root.offsetHeight; was = -1; },
    step() {
      const at = Math.min(1, Math.max(0, (scrollY + innerHeight * .6 - top) / tall));
      if (at === was) return; was = at;
      beam.style.transform = `scaleY(${at.toFixed(4)})`; spark.style.transform = `translateY(${((at - 1) * 100).toFixed(3)}%)`;
    },
  };
}
