import { describe, it, expect } from 'vitest';
import { computeToday } from './daily.js';

const budgets = [
  { categoryId: 'c1', category: 'อาหาร', budget: 6000, spent: 1200 },
  { categoryId: 'c2', category: 'เดินทาง', budget: 1000, spent: 300 },
  { categoryId: 'c3', category: 'ช้อปปิ้ง', budget: null, spent: 9000 },
];
const before = [
  { type: 'expense', category: 'อาหาร', total: 1200, entryCount: 5 },
  { type: 'expense', category: 'เดินทาง', total: 300, entryCount: 2 },
  { type: 'expense', category: 'ช้อปปิ้ง', total: 9000, entryCount: 1 },
];
const todayRows = [
  { type: 'expense', category: 'อาหาร', total: 320, entryCount: 2 },
  { type: 'expense', category: 'ช้อปปิ้ง', total: 500, entryCount: 1 },
];
const base = { date: '2026-12-05', budgets, before, todayRows, customLimit: null };

describe('computeToday', () => {
  it('auto mode splits what is left of the budgeted categories over the days left', () => {
    expect(computeToday(base)).toEqual({
      date: '2026-12-05', state: 'normal', source: 'auto', spent: 320, limit: 203.7,
      remaining: -116.3, autoLimit: 203.7, daysLeft: 27, monthOver: null,
      countedCategories: ['อาหาร', 'เดินทาง'].sort(),
    });
  });

  it('countedCategories is null for custom limit and for none, and lists budgeted names when exhausted', () => {
    expect(computeToday({ ...base, customLimit: 500 }).countedCategories).toBeNull();
    const none = computeToday({ ...base, budgets: [{ categoryId: 'c3', category: 'ช้อปปิ้ง', budget: null, spent: 9000 }] });
    expect(none.countedCategories).toBeNull();
    const exhausted = computeToday({
      ...base,
      budgets: [{ categoryId: 'c1', category: 'อาหาร', budget: 6000, spent: 6500 }],
      before: [{ type: 'expense', category: 'อาหาร', total: 6500, entryCount: 9 }],
    });
    expect(exhausted.countedCategories).toEqual(['อาหาร']);
  });

  it('ignores income rows that share a category name', () => {
    const withIncome = [...before, { type: 'income', category: 'อาหาร', total: 999, entryCount: 1 }];
    const withTodayIncome = [...todayRows, { type: 'income', category: 'อาหาร', total: 777, entryCount: 1 }];
    expect(computeToday({ ...base, before: withIncome, todayRows: withTodayIncome })).toEqual(computeToday(base));
  });

  it('custom limit counts every expense category', () => {
    expect(computeToday({ ...base, customLimit: 500 })).toMatchObject({
      state: 'normal', source: 'custom', spent: 820, limit: 500, remaining: -320, autoLimit: 203.7,
    });
  });

  it('reports exhausted when the month budget is used up before today', () => {
    const r = computeToday({
      ...base,
      budgets: [{ categoryId: 'c1', category: 'อาหาร', budget: 6000, spent: 6500 }],
      before: [{ type: 'expense', category: 'อาหาร', total: 6500, entryCount: 9 }],
      todayRows: [{ type: 'expense', category: 'อาหาร', total: 60, entryCount: 1 }],
    });
    expect(r).toMatchObject({ state: 'exhausted', limit: null, remaining: null, autoLimit: null, monthOver: 500, spent: 60 });
  });

  it('exhausted counts only budgeted categories in spent', () => {
    const r = computeToday({
      ...base,
      budgets: [
        { categoryId: 'c1', category: 'อาหาร', budget: 6000, spent: 6500 },
        { categoryId: 'c4', category: 'ค่าเช่า', budget: null, spent: 8000 },
      ],
      before: [{ type: 'expense', category: 'อาหาร', total: 6500, entryCount: 9 }],
      todayRows: [
        { type: 'expense', category: 'อาหาร', total: 60, entryCount: 1 },
        { type: 'expense', category: 'ค่าเช่า', total: 8000, entryCount: 1 },
      ],
    });
    expect(r).toMatchObject({ state: 'exhausted', spent: 60 });
  });

  it('reports exhausted with monthOver 0 when spent exactly the budget', () => {
    const r = computeToday({
      ...base,
      budgets: [{ categoryId: 'c1', category: 'อาหาร', budget: 6000, spent: 6000 }],
      before: [{ type: 'expense', category: 'อาหาร', total: 6000, entryCount: 9 }],
      todayRows: [],
    });
    expect(r).toMatchObject({ state: 'exhausted', monthOver: 0, limit: null, spent: 0 });
  });

  it('reports none when no category has a budget and no custom limit', () => {
    const r = computeToday({
      ...base,
      budgets: [{ categoryId: 'c3', category: 'ช้อปปิ้ง', budget: null, spent: 9000 }],
    });
    expect(r).toMatchObject({ state: 'none', limit: null, remaining: null, autoLimit: null, spent: 820 });
  });

  it('custom limit wins over exhausted and none', () => {
    const exhausted = {
      ...base,
      customLimit: 300,
      budgets: [{ categoryId: 'c1', category: 'อาหาร', budget: 6000, spent: 6500 }],
      before: [{ type: 'expense', category: 'อาหาร', total: 6500, entryCount: 9 }],
    };
    expect(computeToday(exhausted)).toMatchObject({ state: 'normal', source: 'custom', autoLimit: null, limit: 300, monthOver: null });
    const none = { ...base, customLimit: 300, budgets: [] };
    expect(computeToday(none)).toMatchObject({ state: 'normal', source: 'custom', autoLimit: null });
  });

  it('last day of the month has daysLeft 1', () => {
    const r = computeToday({ ...base, date: '2026-02-28' });
    expect(r.daysLeft).toBe(1);
    expect(r.limit).toBe(5500);
  });

  it('rounds a tiny remainder to limit 0 but stays normal', () => {
    const r = computeToday({
      ...base,
      date: '2026-12-22',
      budgets: [{ categoryId: 'c1', category: 'อาหาร', budget: 10, spent: 9.97 }],
      before: [{ type: 'expense', category: 'อาหาร', total: 9.97, entryCount: 1 }],
      todayRows: [{ type: 'expense', category: 'อาหาร', total: 40, entryCount: 1 }],
    });
    expect(r).toMatchObject({ state: 'normal', daysLeft: 10, limit: 0, remaining: -40 });
  });
});
