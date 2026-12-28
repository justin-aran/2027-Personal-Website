// Day or night. Dark unless the visitor has switched to light; their choice is remembered.
// index.html sets data-theme before the first paint, so the page never flashes the wrong colours.
const root = document.documentElement;
export const isNight = () => root.dataset.theme !== 'light';

export function theme(button) {
  const set = (night) => {
    root.dataset.theme = night ? 'dark' : 'light';
    button.setAttribute('aria-pressed', night); button.title = night ? 'Switch to light mode' : 'Switch to dark mode';
    document.querySelector('meta[name=theme-color]').content = night ? '#0e0c13' : '#e9e8e4';
    dispatchEvent(new Event('themechange'));
  };
  set(isNight()); button.hidden = false;
  button.addEventListener('click', () => {
    set(!isNight());
    try { localStorage.setItem('theme', root.dataset.theme); } catch { /* private window */ }
  });
}
