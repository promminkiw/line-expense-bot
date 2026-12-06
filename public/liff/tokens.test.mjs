import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';

const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8');

function parseVars(text) {
  const vars = {};
  for (const [, name, value] of text.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) {
    vars[name] = value;
  }
  return vars;
}

// ชุดสีมืดอยู่ใน block แยก ถ้า parse ทั้งไฟล์รวดเดียว ค่ามืดจะทับค่าสว่าง
const DARK_SELECTOR = ':root[data-theme="dark"]';
const darkStart = css.indexOf(DARK_SELECTOR);
const darkCss = darkStart === -1 ? '' : css.slice(darkStart, css.indexOf('}', darkStart) + 1);
const vars = parseVars(darkStart === -1 ? css : css.slice(0, darkStart));
const darkVars = parseVars(darkCss);

function luminance(hex) {
  const [r, g, b] = [1, 3, 5]
    .map((index) => parseInt(hex.slice(index, index + 2), 16) / 255)
    .map((channel) => (channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

const CATEGORY_KEYS = ['food', 'transport', 'shopping', 'bill', 'health', 'fun', 'salary', 'side', 'receipt', 'other'];

// คู่ที่เป็นข้อความต้อง >= 4.5 (AA)
const TEXT_PAIRS = [
  ['text', 'bg'],
  ['text', 'surface'],
  ['muted', 'bg'],
  ['muted', 'surface'],
  ['primary', 'surface'],
  ['income', 'surface'],
  ['danger', 'surface'],
  ['on-primary', 'primary'],
  ['on-danger', 'danger'],
  ['notice-text', 'notice-bg'],
  ['on-cta', 'cta'],
  ['on-cta', 'cta-pressed'],
  ['on-brand-muted', 'brand-surface'],
  ['on-brand-surface', 'brand-surface'],
  ['brand-dark', 'brand-soft'],
  ['muted', 'brand-soft'],
  ['muted', 'disabled-bg'],
  ['income', 'income-soft'],
  ['on-primary', 'brand-dark'],
  ['warn', 'surface'],
  ['danger-text', 'danger-soft'],
  ['danger-text', 'surface'],
  ['income-text', 'income-soft'],
  ['income-text', 'surface'],
  ['warn-text', 'notice-bg'],
  ['warn-text', 'surface'],
  ['income-text', 'bg'],
  ['warn-text', 'bg'],
  ['danger-text', 'bg'],
  ...CATEGORY_KEYS.map((key) => [`cat-${key}-fg`, `cat-${key}-bg`]),
];

// คู่ที่ไม่ใช่ข้อความ (เส้นขอบปุ่ม แท่งสีเตือน) ต้อง >= 3
const UI_PAIRS = [
  ['outline', 'surface'],
  ['cta', 'brand-surface'],
  // สีหมวดในแถบสรุป S5 ต้องเห็นได้บนการ์ดขาว
  ...[1, 2, 3, 4, 5, 6].map((n) => [`chart-${n}`, 'surface']),
];

// JS แปลง ตามเครื่อง เป็น data-theme เอง CSS จึงมีชุดมืดชุดเดียว ไม่ซ้ำใน media query
it('keeps one dark set, chosen by data-theme', () => {
  expect(css).not.toContain('prefers-color-scheme');
  expect(darkCss).toMatch(/color-scheme:\s*dark/);
});

describe('tokens', () => {
  it('defines every token used by the pairs', () => {
    for (const name of new Set([...TEXT_PAIRS, ...UI_PAIRS].flat())) {
      expect(vars[name], `missing --${name}`).toBeDefined();
    }
  });

  it.each(TEXT_PAIRS)('text pair %s on %s has AA contrast', (fg, bg) => {
    expect(contrast(vars[fg], vars[bg])).toBeGreaterThanOrEqual(4.5);
  });

  it.each(UI_PAIRS)('ui pair %s on %s has at least 3:1', (fg, bg) => {
    expect(contrast(vars[fg], vars[bg])).toBeGreaterThanOrEqual(3);
  });
});

describe('dark tokens', () => {
  it('defines every light color in dark too', () => {
    for (const name of Object.keys(vars)) {
      expect(darkVars[name], `missing dark --${name}`).toBeDefined();
    }
  });

  it.each(TEXT_PAIRS)('dark text pair %s on %s has AA contrast', (fg, bg) => {
    expect(contrast(darkVars[fg], darkVars[bg])).toBeGreaterThanOrEqual(4.5);
  });

  it.each(UI_PAIRS)('dark ui pair %s on %s has at least 3:1', (fg, bg) => {
    expect(contrast(darkVars[fg], darkVars[bg])).toBeGreaterThanOrEqual(3);
  });
});

it('keeps the QR background white in both themes', () => {
  expect(vars['qr-bg']).toBe('#ffffff');
  expect(darkVars['qr-bg']).toBe('#ffffff');
});

// ขอบการ์ดและแถวที่กดได้ในโหมดมืด ต้องเห็นบนพื้นการ์ดชัดพอ (ชุดแรก 1.38 แทบมองไม่เห็น)
it('keeps dark borders visible on cards', () => {
  expect(contrast(darkVars.border, darkVars.surface)).toBeGreaterThanOrEqual(1.8);
});
