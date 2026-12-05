import { describe, expect, it } from 'vitest';
import { dailyCardView, isTodayStale } from './daily-format.mjs';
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

describe('isTodayStale', () => {
  const today = { date: '2026-10-15' };
  it('flips at midnight Bangkok', () => {
    expect(isTodayStale(today, new Date('2026-10-15T16:59:00Z'))).toBe(false);
    expect(isTodayStale(today, new Date('2026-10-15T17:00:00Z'))).toBe(true);
    expect(isTodayStale(null, new Date('2026-10-15T17:00:00Z'))).toBe(false);
  });
});
