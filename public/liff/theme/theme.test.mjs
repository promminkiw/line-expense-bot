// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { URL as NodeUrl } from 'node:url';
import { describe, it, expect, beforeEach } from 'vitest';
import { THEMES, readTheme, saveTheme, resolveTheme, applyTheme, startTheme, THEME_COLORS } from './theme.mjs';

function memoryStorage(initial = {}) {
  const data = { ...initial };
  return {
    getItem: (key) => (key in data ? data[key] : null),
    setItem: (key, value) => {
      data[key] = String(value);
    },
    data,
  };
}

const brokenStorage = {
  getItem() {
    throw new Error('blocked');
  },
  setItem() {
    throw new Error('blocked');
  },
};

function fakeMedia(matches) {
  const listeners = new Set();
  return {
    matches,
    addEventListener: (type, fn) => listeners.add(fn),
    removeEventListener: (type, fn) => listeners.delete(fn),
    flip(next) {
      this.matches = next;
      for (const fn of listeners) fn({ matches: next });
    },
  };
}

beforeEach(() => {
  document.head.innerHTML = '<meta name="theme-color" content="#1157c5">';
  delete document.documentElement.dataset.theme;
});

describe('theme storage', () => {
  it('offers system, light and dark', () => {
    expect(THEMES).toEqual(['system', 'light', 'dark']);
  });

  it('reads a saved theme', () => {
    expect(readTheme(memoryStorage({ theme: 'dark' }))).toBe('dark');
    expect(readTheme(memoryStorage({ theme: 'system' }))).toBe('system');
  });

  it('treats an unknown stored value as light', () => {
    expect(readTheme(memoryStorage({ theme: 'blue' }))).toBe('light');
    expect(readTheme(memoryStorage())).toBe('light');
  });

  it('falls back to light when storage throws', () => {
    expect(readTheme(brokenStorage)).toBe('light');
    expect(() => saveTheme(brokenStorage, 'dark')).not.toThrow();
  });

  it('saves the theme', () => {
    const storage = memoryStorage();
    saveTheme(storage, 'dark');
    expect(storage.data.theme).toBe('dark');
  });
});

describe('applying the theme', () => {
  it('resolves system by the device', () => {
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
    expect(resolveTheme('light', true)).toBe('light');
  });

  it('sets theme-color with the theme', () => {
    applyTheme(document, 'dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.querySelector('meta[name="theme-color"]').content).toBe(THEME_COLORS.dark);
    applyTheme(document, 'light');
    expect(document.querySelector('meta[name="theme-color"]').content).toBe(THEME_COLORS.light);
  });

  it('follows the device while system is chosen', () => {
    const media = fakeMedia(false);
    const theme = startTheme({ doc: document, storage: memoryStorage({ theme: 'system' }), media });
    expect(document.documentElement.dataset.theme).toBe('light');
    media.flip(true);
    expect(document.documentElement.dataset.theme).toBe('dark');

    theme.set('light');
    media.flip(true);
    expect(document.documentElement.dataset.theme).toBe('light');
    theme.set('system');
    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it('remembers a picked theme', () => {
    const storage = memoryStorage();
    const theme = startTheme({ doc: document, storage, media: fakeMedia(false) });
    expect(theme.get()).toBe('light');
    theme.set('dark');
    expect(theme.get()).toBe('dark');
    expect(storage.data.theme).toBe('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it('works without matchMedia', () => {
    const theme = startTheme({ doc: document, storage: memoryStorage({ theme: 'system' }), media: null });
    expect(theme.get()).toBe('system');
    expect(document.documentElement.dataset.theme).toBe('light');
  });
});

// script บูตรันก่อน module จึงต้องได้ผลเดียวกับ startTheme ไม่งั้นหน้าวาบตอนโหลด module
describe('theme boot script', () => {
  const boot = readFileSync(new NodeUrl('../theme-boot.js', import.meta.url), 'utf8');

  function runBoot({ stored, prefersDark }) {
    const win = {
      localStorage: memoryStorage(stored === undefined ? {} : { theme: stored }),
      matchMedia: () => ({ matches: prefersDark }),
    };
    new Function('window', 'document', boot)(win, document);
    return document.documentElement.dataset.theme;
  }

  it('applies a saved dark theme before the page paints', () => {
    expect(runBoot({ stored: 'dark', prefersDark: false })).toBe('dark');
  });

  it('follows the device for system', () => {
    expect(runBoot({ stored: 'system', prefersDark: true })).toBe('dark');
    expect(runBoot({ stored: 'system', prefersDark: false })).toBe('light');
  });

  it('stays light when nothing or something odd is saved', () => {
    expect(runBoot({ stored: undefined, prefersDark: true })).toBe('light');
    expect(runBoot({ stored: 'blue', prefersDark: true })).toBe('light');
  });

  it('stays light when storage throws', () => {
    const win = { get localStorage() { throw new Error('blocked'); }, matchMedia: () => ({ matches: true }) };
    new Function('window', 'document', boot)(win, document);
    expect(document.documentElement.dataset.theme).toBe('light');
  });
});

describe('index.html head', () => {
  const html = readFileSync(new NodeUrl('../index.html', import.meta.url), 'utf8');
  const head = html.slice(0, html.indexOf('</head>'));

  it('runs the theme boot script before the stylesheets, without defer', () => {
    const script = head.indexOf('<script src="theme-boot.js"></script>');
    expect(script).toBeGreaterThan(-1);
    expect(script).toBeLessThan(head.indexOf('tokens.css'));
  });
});
