// Appearance: 'dark' (default), 'light' or 'system'. A per-phone preference kept in
// localStorage, not in backups. index.html applies it before first paint to avoid a flash.
const KEY = 'dtasks-theme';
const CHOICES = ['dark', 'light', 'system'];
const media = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: light)') : null;

export function getThemeChoice() {
  try {
    const v = localStorage.getItem(KEY);
    return CHOICES.includes(v) ? v : 'dark';
  } catch { return 'dark'; }
}

export function applyTheme(choice = getThemeChoice()) {
  const resolved = choice === 'system' ? (media?.matches ? 'light' : 'dark') : choice;
  document.documentElement.dataset.theme = resolved;
  document.querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', resolved === 'light' ? '#f2f2f7' : '#121214');
}

export function setThemeChoice(choice) {
  if (!CHOICES.includes(choice)) return;
  try { localStorage.setItem(KEY, choice); } catch { /* private mode: still applies for this session */ }
  applyTheme(choice);
}

// Follow the phone's setting live while 'system' is chosen.
media?.addEventListener?.('change', () => { if (getThemeChoice() === 'system') applyTheme('system'); });
