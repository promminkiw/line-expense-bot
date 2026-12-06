import { describe, it, expect } from 'vitest';
import { CATEGORY_ICONS, CATEGORY_ICON_KEYS, categoryIconLabel } from './category-icons.mjs';
import { CATEGORY_ICONS as SERVER_ICONS } from '../../../src/parser/categories.js';

describe('CATEGORY_ICONS', () => {
  it('matches the list the server accepts, in the same order', () => {
    expect(CATEGORY_ICON_KEYS).toEqual(SERVER_ICONS);
  });

  it('gives every icon a Thai label for screen readers', () => {
    expect(CATEGORY_ICONS.map((icon) => icon.key)).toEqual(CATEGORY_ICON_KEYS);
    for (const icon of CATEGORY_ICONS) expect(icon.label.length).toBeGreaterThan(0);
    expect(CATEGORY_ICONS.find((icon) => icon.key === 'pet').label).toBe('สัตว์เลี้ยง');
  });
});

describe('categoryIconLabel', () => {
  it('labels every icon in both languages', () => {
    for (const { key } of CATEGORY_ICONS) {
      expect(categoryIconLabel('th', key)).toBe(CATEGORY_ICONS.find((icon) => icon.key === key).label);
      // t() คืนชื่อ key เมื่อไม่มีคำแปล ตรวจแค่ความยาวจึงไม่พอ
      expect(categoryIconLabel('th', key)).not.toBe(`web.categories.icon.${key}`);
      expect(categoryIconLabel('en', key)).not.toBe(`web.categories.icon.${key}`);
    }
    expect(categoryIconLabel('en', 'pet')).toBe('Pets');
    expect(categoryIconLabel('th', 'noodle')).toBe('ก๋วยเตี๋ยว');
    expect(categoryIconLabel('en', 'temple')).toBe('Merit making');
  });
});
