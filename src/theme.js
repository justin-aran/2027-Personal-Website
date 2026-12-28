// Day or night. Follows the visitor's device until they press the switch; then their choice is remembered.
// index.html sets data-theme before the first paint, so the page never flashes the wrong colours.
const root = document.documentElement, device = matchMedia('(prefers-color-scheme: dark)');
const saved = () => { try { return localStorage.getItem('theme'); } catch { return null; } }; // private window

export const isNight = () => root.dataset.theme === 'dark';

export function theme(button) {
  const set = (night) => {
    root.dataset.theme = night ? 'dark' : 'light';
    button.setAttribute('aria-pressed', night); button.title = night ? 'Turn dark mode off' : 'Turn dark mode on';
    document.querySelector('meta[name=theme-color]').content = night ? '#0e0c13' : '#e9e8e4';
  };
  set(isNight()); button.hidden = false;
  button.addEventListener('click', () => {
    set(!isNight());
    try { localStorage.setItem('theme', root.dataset.theme); } catch { /* private window */ }
  });
  device.addEventListener('change', (e) => { if (!saved()) set(e.matches); });
}
