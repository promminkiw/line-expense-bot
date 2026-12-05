import { describe, expect, it } from 'vitest';
import { dailyCardView, isTodayStale, todayItemsView } from './daily-format.mjs';
import { formatBaht } from '../format.mjs';

const b = (n) => formatBaht(n, 'th');
const SUMMARY = [
  { type: 'income', total: 25000 },
  { type: 'expense', total: 100 },
];
const normal = (over = {}) => ({
  date: '2026-10-15',
  state: 'normal',
  source: 'auto',
  spent: 320,
  limit: 500,
  remaining: 180,
  autoLimit: 500,
  daysLeft: 10,
  monthOver: null,
  ...over,
});
const view = (today) => dailyCardView(today, SUMMARY, 'th');

describe('dailyCardView', () => {
  it('normal auto within limit', () => {
    const v = view(normal());
    expect(v.spentText).toBe(b(320));
    expect(v.statusText).toBe(`ใช้ได้อีก ${b(180)}`);
    expect(v.tone).toBe('ok');
    expect(v.percent).toBe(64);
    expect(v.footText).toBe(`งบวันนี้ ${b(500)} · นับเฉพาะหมวดที่ตั้งงบ`);
    expect(v.actionText).toBeNull();
  });

  it('normal over limit caps the bar at 100', () => {
    const v = view(normal({ spent: 620, remaining: -120 }));
    expect(v.statusText).toBe(`เกินงบวันนี้ ${b(120)}`);
    expect(v.tone).toBe('over');
    expect(v.percent).toBe(100);
  });

  it('custom source', () => {
    expect(view(normal({ source: 'custom' })).footText).toBe(`งบต่อวันที่ตั้งเอง ${b(500)}`);
  });

  it('limit 0', () => {
    expect(view(normal({ spent: 0, limit: 0, remaining: 0 })).percent).toBe(0);
    const v = view(normal({ spent: 10, limit: 0, remaining: -10 }));
    expect(v.percent).toBe(100);
    expect(v.tone).toBe('over');
  });

  it('exhausted', () => {
    const today = { date: '2026-10-15', state: 'exhausted', source: 'auto', spent: 50, limit: null, remaining: null, autoLimit: null, daysLeft: 5, monthOver: 500 };
    const v = view(today);
    expect(v.statusText).toBe('งบเดือนนี้หมดแล้ว');
    expect(v.footText).toBe(`เกินงบเดือนไป ${b(500)}`);
    expect(v.tone).toBe('neutral');
    expect(v.percent).toBeNull();
    expect(v.actionText).toBe('ตั้งงบต่อวันเอง');
    expect(view({ ...today, monthOver: 0 }).footText).toBeNull();
  });

  it('none', () => {
    const v = view({ date: '2026-10-15', state: 'none', source: 'auto', spent: 40, limit: null, remaining: null, autoLimit: null, daysLeft: 5, monthOver: null });
    expect(v.statusText).toBe('');
    expect(v.percent).toBeNull();
    expect(v.footText).toBeNull();
    expect(v.actionText).toBe('ตั้งงบต่อวัน');
  });

  it('month line', () => {
    expect(view(normal()).monthLineText).toBe(`เดือนนี้ รับ ${b(25000)} · จ่าย ${b(100)}`);
  });

  it('ariaLabel is one sentence with spent, status and invitation', () => {
    const v = view(normal());
    expect(v.ariaLabel).toContain('วันนี้ใช้ไป');
    expect(v.ariaLabel).toContain(v.statusText);
    expect(v.ariaLabel).toContain('แตะเพื่อตั้งงบต่อวัน');
    expect(v.ariaLabel.endsWith('แตะเพื่อตั้งงบต่อวัน')).toBe(true);
    expect(v.ariaLabel).toContain(`${v.statusText}, `);
  });

  it('english has all copy', () => {
    const v = dailyCardView(normal(), SUMMARY, 'en');
    expect(v.statusText).toMatch(/left/i);
    expect(v.statusText).not.toContain('web.today');
    expect(v.monthLineText).not.toContain('web.today');
  });
});

describe('dailyCardView E2 fields', () => {
  const exhausted = { date: '2026-10-15', state: 'exhausted', source: 'auto', spent: 50, limit: null, remaining: null, autoLimit: null, daysLeft: 5, monthOver: 500 };
  const none = { date: '2026-10-15', state: 'none', source: 'auto', spent: 40, limit: null, remaining: null, autoLimit: null, daysLeft: 5, monthOver: null };

  it('month boxes have no unit', () => {
    const v = view(normal());
    expect(v.incomeText).toBe('25,000');
    expect(v.expenseText).toBe('100');
  });

  it('normal within limit', () => {
    const v = view(normal());
    expect(v.rightLabel).toBe('ใช้ได้อีก');
    expect(v.rightValue).toBe('180');
    expect(v.note).toBeNull();
  });

  it('normal over limit', () => {
    const v = view(normal({ spent: 620, remaining: -120 }));
    expect(v.rightLabel).toBe('เกินงบวันนี้');
    expect(v.rightValue).toBe('120');
  });

  it('exhausted with and without month overrun', () => {
    const v = view(exhausted);
    expect(v.rightLabel).toBe('งบเดือนนี้');
    expect(v.rightValue).toBe('หมดแล้ว');
    expect(v.note).toBe('เกินงบเดือนไป 500 บาท ตั้งงบต่อวันไว้คุมช่วงที่เหลือของเดือน');
    expect(view({ ...exhausted, monthOver: 0 }).note).toBe('ตั้งงบต่อวันไว้คุมช่วงที่เหลือของเดือน');
  });

  it('none has no right side', () => {
    const v = view(none);
    expect(v.rightLabel).toBeNull();
    expect(v.rightValue).toBeNull();
    expect(v.note).toBeNull();
  });

  it('english is filled in', () => {
    for (const today of [normal(), exhausted]) {
      const v = dailyCardView(today, SUMMARY, 'en');
      expect(v.rightLabel).toBeTruthy();
      expect(v.rightLabel).not.toContain('web.today');
      expect(v.rightValue).not.toContain('web.today');
    }
    expect(dailyCardView(exhausted, SUMMARY, 'en').note).not.toContain('web.today');
    expect(dailyCardView(normal(), SUMMARY, 'en').incomeText).toBeTruthy();
  });
});

describe('todayItemsView', () => {
  const tx = (id, amount, categoryName, extra = {}) => ({
    id, type: 'expense', amount, note: '', occurredOn: '2026-10-15', categoryId: id, categoryName, ...extra,
  });
  const today = (over = {}) => normal({ countedCategories: ['อาหาร', 'เดินทาง'], ...over });
  const items = [tx(1, 140, 'อาหาร', { note: 'ข้าว' }), tx(2, 60, 'อาหาร', { note: 'กาแฟ' }), tx(3, 120, 'เดินทาง', { note: 'แท็กซี่' })];
  const run = (list, t = today()) => todayItemsView(list, t, 'th');

  it("splits the bar by today's counted expenses", () => {
    const v = run(items);
    expect(v.segments.map((s) => s.id)).toEqual([1, 2, 3]);
    expect(v.segments[0].widthPct).toBeCloseTo(28);
    expect(v.segments[1].widthPct).toBeCloseTo(12);
    expect(v.segments[2].widthPct).toBeCloseTo(24);
    expect(v.segments.map((s) => s.colorIndex)).toEqual([0, 1, 2]);
    expect(v.limitPct).toBeCloseTo(100);
    expect(v.emptyText).toBeNull();
  });

  it('leaves uncounted categories out of the bar but lists them grey', () => {
    const v = run([tx(4, 8000, 'ที่พัก', { note: 'ค่าเช่า' }), ...items]);
    expect(v.segments.map((s) => s.id)).toEqual([1, 2, 3]);
    const rent = v.rows.find((r) => r.id === 4);
    expect(rent.counted).toBe(false);
    expect(rent.colorIndex).toBeNull();
    const scale = 500;
    expect(v.segments.reduce((s, x) => s + x.widthPct, 0) * scale / 100).toBeCloseTo(320);
  });

  it('ignores income, other days and future dates', () => {
    const v = run([
      tx(5, 100, 'อาหาร', { type: 'income' }),
      tx(6, 100, 'อาหาร', { occurredOn: '2026-10-14' }),
      tx(7, 100, 'อาหาร', { occurredOn: '2026-10-20' }),
      ...items,
    ]);
    expect(v.rows.map((r) => r.id)).toEqual([1, 2, 3]);
  });

  it('does not treat an income category with the same name as counted', () => {
    const v = run([tx(8, 999, 'อาหาร', { type: 'income' })]);
    expect(v.rows).toEqual([]);
    expect(v.segments).toEqual([]);
  });

  it('scales past the limit when over budget', () => {
    const v = run([tx(1, 620, 'อาหาร')]);
    expect(v.segments[0].widthPct).toBeCloseTo(100);
    expect(v.limitPct).toBeCloseTo(80.645, 2);
  });

  it('shows three rows and counts the rest', () => {
    const six = [1, 2, 3, 4, 5, 6].map((i) => tx(i, 10, 'อาหาร'));
    const v = run(six);
    expect(v.rows).toHaveLength(3);
    expect(v.moreCount).toBe(3);
    expect(v.hiddenIds).toEqual([4, 5, 6]);
    expect(run(items).moreCount).toBe(0);
    expect(run(items).hiddenIds).toEqual([]);
  });

  it('has no bar without a limit', () => {
    for (const state of ['exhausted', 'none']) {
      const v = run(items, today({ state, limit: null, remaining: null, countedCategories: null }));
      expect(v.segments).toEqual([]);
      expect(v.limitPct).toBeNull();
      expect(v.rows).toHaveLength(3);
    }
  });

  it('counts every category when countedCategories is null', () => {
    const v = run([tx(4, 100, 'ที่พัก')], today({ countedCategories: null }));
    expect(v.rows[0].counted).toBe(true);
    expect(v.segments).toHaveLength(1);
  });

  it('titles fall back to the translated category name and amounts have no unit', () => {
    const v = run([tx(1, 1234.5, 'อาหาร')]);
    expect(v.rows[0].title).toBe('อาหาร');
    expect(v.rows[0].categoryName).toBe('อาหาร');
    expect(v.rows[0].amountText).toBe('1,234.5');
    const en = todayItemsView([tx(1, 50, 'อาหาร')], today(), 'en');
    expect(en.rows[0].title).not.toBe('อาหาร');
  });

  it('wraps colorIndex after six counted items', () => {
    const seven = [1, 2, 3, 4, 5, 6, 7].map((i) => tx(i, 10, 'อาหาร'));
    expect(run(seven).segments.map((s) => s.colorIndex)).toEqual([0, 1, 2, 3, 4, 5, 0]);
  });

  it('gives the empty-day text when nothing was spent today', () => {
    const v = run([]);
    expect(v.emptyText).toBe('ยังไม่มีรายจ่ายวันนี้ พิมพ์ในแชตได้เลย เช่น "ข้าว 50"');
    expect(v.rows).toEqual([]);
    expect(v.moreCount).toBe(0);
  });
});

describe('isTodayStale', () => {
  const today = { date: '2026-10-15' };
  it('flips at midnight Bangkok', () => {
    expect(isTodayStale(today, new Date('2026-10-15T16:59:00Z'))).toBe(false);
    expect(isTodayStale(today, new Date('2026-10-15T17:00:00Z'))).toBe(true);
    expect(isTodayStale(null, new Date('2026-10-15T17:00:00Z'))).toBe(false);
  });
});
