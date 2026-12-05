// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { RESPONSES, settle, boot, byId, clickTab, deleteFirstRow, routeFetch, cleanupGlobals } from './dom-harness.mjs';
import { dailyCardView } from './budgets/daily-format.mjs';
import { formatBaht } from './format.mjs';

afterEach(cleanupGlobals);

const b = (n) => formatBaht(n, 'th');
const TODAY = {
  date: '2026-10-15',
  state: 'normal',
  source: 'auto',
  spent: 320,
  limit: 500,
  remaining: 180,
  autoLimit: 500,
  daysLeft: 10,
  monthOver: null,
};
const withToday = (today) => ({ '/api/transactions': { ...RESPONSES['/api/transactions'], today } });
const SUMMARY = [
  { type: 'income', total: 25000 },
  { type: 'expense', total: 100 },
];
const withSummary = (today) => ({ '/api/transactions': { ...RESPONSES['/api/transactions'], summary: SUMMARY, today } });

describe('LIFF today card', () => {
  it("shows today's card instead of the month totals for the current month", async () => {
    await boot({ overrides: withSummary(TODAY) });

    expect(byId('today-card').hidden).toBe(false);
    expect(byId('totals').hidden).toBe(true);
    expect(byId('today-spent').textContent).toContain(b(320));
    expect(byId('today-status').textContent).toBe(`ใช้ได้อีก ${b(180)}`);
    expect(byId('month-line').hidden).toBe(false);
    expect(byId('month-line').textContent).toBe(`เดือนนี้ รับ ${b(25000)} · จ่าย ${b(100)}`);
  });

  it('keeps the month totals card when today is null', async () => {
    await boot({ overrides: withToday(null) });

    expect(byId('today-card').hidden).toBe(true);
    expect(byId('month-line').hidden).toBe(true);
    expect(byId('totals').hidden).toBe(false);
  });

  it('keeps the month totals card when the response has no today at all', async () => {
    await boot();

    expect(byId('today-card').hidden).toBe(true);
    expect(byId('totals').hidden).toBe(false);
  });

  it('marks the card over budget in words, not only colour', async () => {
    await boot({ overrides: withToday({ ...TODAY, spent: 620, remaining: -120 }) });

    expect(byId('today-card').classList.contains('over')).toBe(true);
    expect(byId('today-status').textContent).toBe(`เกินงบวันนี้ ${b(120)}`);
    expect(byId('today-card').querySelector('.today-bar').hidden).toBe(false);
  });

  it('shows the exhausted state without a bar', async () => {
    await boot({ overrides: withToday({ ...TODAY, state: 'exhausted', limit: 0, remaining: 0, monthOver: 200 }) });

    expect(byId('today-card').querySelector('.today-bar').hidden).toBe(true);
    expect(byId('today-action').textContent).toBe('ตั้งงบต่อวันเอง');
    expect(byId('today-foot').textContent).toBe(`เกินงบเดือนไป ${b(200)}`);
  });

  it('refreshes the card after a row is deleted', async () => {
    let calls = 0;
    await boot({ overrides: withToday(TODAY) });
    const original = globalThis.fetch;
    vi.stubGlobal('fetch', async (url, options = {}) => {
      if (new URL(url, 'http://localhost').pathname === '/api/transactions' && !options.method) {
        calls += 1;
        return { ok: true, status: 200, json: async () => ({ ...RESPONSES['/api/transactions'], today: { ...TODAY, spent: 260, remaining: 240 } }) };
      }
      return original(url, options);
    });

    await deleteFirstRow();

    expect(calls).toBeGreaterThan(0);
    expect(byId('today-spent').textContent).toContain(b(260));
    expect(byId('today-status').textContent).toBe(`ใช้ได้อีก ${b(240)}`);
  });

  it('has an accessible name from the card view', async () => {
    await boot({ overrides: withSummary(TODAY) });

    const expected = dailyCardView(TODAY, SUMMARY, 'th').ariaLabel;
    expect(byId('today-card').tagName).toBe('BUTTON');
    expect(byId('today-card').getAttribute('aria-label')).toBe(expected);
  });

  it('hides the card again while a new month is loading', async () => {
    await boot({ overrides: withToday(TODAY) });
    byId('month').value = '2026-09';
    byId('month').dispatchEvent(new Event('change'));

    expect(byId('today-card').hidden).toBe(true);
    expect(byId('month-line').hidden).toBe(true);
  });

  it('refreshes the card after a budget is saved from the editor', async () => {
    await boot({ overrides: { ...withToday(TODAY), '/api/budgets': { budgets: [{ categoryId: 'c-food', category: 'อาหาร', budget: 6000, spent: 6500 }] } } });
    clickTab('budgets');
    await settle();
    byId('budget-risk-bars').querySelector('.budget-col').click();
    byId('budget-amount').value = '7000';
    const calls = routeFetch((method) => (method === 'PUT' ? {} : undefined));

    byId('budget-form').dispatchEvent(new Event('submit', { cancelable: true }));
    await settle();

    expect(calls).toContain('GET /api/transactions');
  });

  it('refreshes the card after budgets are saved from the bulk page', async () => {
    await boot({ overrides: { ...withToday(TODAY), '/api/budgets': { budgets: [{ categoryId: 'c-food', category: 'อาหาร', budget: 6000, spent: 4200 }] } } });
    clickTab('budgets');
    await settle();
    byId('budget-all-open').click();
    await settle();
    byId('budget-all-bulk-open').click();
    await settle();
    byId('budget-bulk-list').querySelector('.budget-bulk-plus').click();
    const calls = routeFetch((method) => (method === 'PUT' ? {} : undefined));

    byId('budget-bulk-save').click();
    await settle();

    expect(calls).toContain('GET /api/transactions');
  });
});
