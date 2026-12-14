// Run in the head so a saved choice wins over the OS before first paint.
(() => {
  const key = 'kafadengi_theme_v1';
  const root = document.documentElement;
  const media = matchMedia('(prefers-color-scheme: dark)');
  const tint = document.querySelector('meta[name="theme-color"]');
  let preference;
  function read() {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }
  function apply(value) {
    preference = ['dark', 'light'].includes(value) ? value : 'system';
    const dark = preference === 'system' ? media.matches : preference === 'dark';
    root.dataset.themePreference = preference;
    root.dataset.theme = dark ? 'dark' : 'light';
    if (tint) tint.content = dark ? '#171f1d' : '#edf4f0';
    const toggle = document.getElementById('themeToggle');
    if (!toggle) return;
    document.getElementById('themePreference').value = preference;
    const paths = {
      light: '<path d="M20.9 13.35A9 9 0 0 1 10.65 3.1 9 9 0 1 0 20.9 13.35Z"/>',
      dark: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M19 5l-1.5 1.5m-11 11L5 19"/>',
    };
    toggle.querySelector('svg').innerHTML = paths[root.dataset.theme];
    toggle.title = dark ? 'Gündüz temasına geç' : 'Gece temasına geç';
    toggle.setAttribute('aria-label', toggle.title);
  }
  function choose(value) {
    apply(value);
    try {
      localStorage.setItem(key, preference);
    } catch {}
  }
  apply(read());
  document.addEventListener('DOMContentLoaded', () => {
    const toggle = document.getElementById('themeToggle');
    if (!toggle) return;
    apply(preference);
    toggle.onclick = () => choose(root.dataset.theme === 'dark' ? 'light' : 'dark');
    document.getElementById('themePreference').onchange = (e) => choose(e.target.value);
  });
  const sync = () => {
    if (preference === 'system') apply(preference);
  };
  if (media.addEventListener) media.addEventListener('change', sync);
  else media.addListener?.(sync);
  window.addEventListener('storage', (e) => {
    if (e.key === key || e.key === null) apply(read());
  });
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) apply(read());
  });
})();
