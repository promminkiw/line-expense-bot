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

  describe('daily budget sheet', () => {
    const CUSTOM = { ...TODAY, source: 'custom', limit: 300, remaining: -20 };
    const openSheet = async (today = TODAY) => {
      await boot({ overrides: withToday(today) });
      byId('today-card').click();
    };
    const patches = (calls) => calls.filter((call) => call === 'PATCH /api/settings');

    it('opens the daily sheet from the card with the auto hint', async () => {
      await openSheet();

      expect(byId('daily-sheet').open).toBe(true);
      expect(byId('daily-title').textContent).toBe('งบต่อวัน');
      expect(byId('daily-hint').textContent).toBe(`ค่าอัตโนมัติวันนี้ ${b(500)}`);
      expect(byId('daily-auto').hidden).toBe(true);
      expect(byId('daily-amount').value).toBe('');
    });

    it('hides the hint when there is no auto limit', async () => {
      await openSheet({ ...TODAY, autoLimit: null });

      expect(byId('daily-hint').hidden).toBe(true);
    });

    it('saves a typed amount with commas', async () => {
      await openSheet();
      byId('daily-amount').value = '1,200';
      const calls = routeFetch((method) => (method === 'PATCH' ? {} : undefined));

      byId('daily-save').click();
      await settle();

      expect(calls).toContain('PATCH /api/settings');
      expect(byId('daily-sheet').open).toBe(false);
      expect(calls).toContain('GET /api/transactions');
    });

    it('sends the typed amount as a number', async () => {
      await openSheet();
      byId('daily-amount').value = '1,200';
      const bodies = [];
      const original = globalThis.fetch;
      vi.stubGlobal('fetch', async (url, options = {}) => {
        if (options.method === 'PATCH') bodies.push(JSON.parse(options.body));
        return original(url, options);
      });

      byId('daily-save').click();
      await settle();

      expect(bodies).toEqual([{ dailyBudget: 1200 }]);
    });

    it('goes back to the automatic budget', async () => {
      await openSheet(CUSTOM);
      expect(byId('daily-amount').value).toBe('300');
      expect(byId('daily-auto').hidden).toBe(false);
      const bodies = [];
      const original = globalThis.fetch;
      vi.stubGlobal('fetch', async (url, options = {}) => {
        if (options.method === 'PATCH') bodies.push(JSON.parse(options.body));
        return original(url, options);
      });

      byId('daily-auto').click();
      await settle();

      expect(bodies).toEqual([{ dailyBudget: null }]);
      expect(byId('daily-sheet').open).toBe(false);
    });

    it.each(['0', 'abc'])('rejects an invalid amount (%s) without calling the API', async (text) => {
      await openSheet();
      const calls = routeFetch(() => undefined);
      byId('daily-amount').value = text;

      byId('daily-save').click();
      await settle();

      expect(byId('daily-error').hidden).toBe(false);
      expect(byId('daily-error').getAttribute('role')).toBe('alert');
      expect(patches(calls)).toEqual([]);
    });

    it('shows the failure and keeps the sheet open when saving fails', async () => {
      await openSheet();
      byId('daily-amount').value = '800';
      routeFetch((method) => (method === 'PATCH' ? { status: 500 } : undefined));

      byId('daily-save').click();
      await settle();

      expect(byId('daily-error').hidden).toBe(false);
      expect(byId('daily-sheet').open).toBe(true);
      expect(byId('daily-amount').value).toBe('800');
    });
  });

  describe('midnight reload', () => {
    const AFTER_MIDNIGHT = new Date('2026-10-15T17:30:00Z');
    const returnToPage = () => {
      Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    };
    afterEach(() => {
      delete document.visibilityState;
    });

    it('reloads the list after midnight when the page comes back', async () => {
      await boot({ overrides: withToday(TODAY) });
      const calls = routeFetch(() => undefined);
      vi.setSystemTime(AFTER_MIDNIGHT);

      returnToPage();
      await settle();

      expect(calls).toContain('GET /api/transactions');
    });

    it('does not reload when the day has not changed', async () => {
      await boot({ overrides: withToday(TODAY) });
      const calls = routeFetch(() => undefined);

      returnToPage();
      await settle();

      expect(calls).toEqual([]);
    });

    it('reloads after midnight when coming back from a sub-page', async () => {
      await boot({ overrides: { ...withToday(TODAY), '/api/budgets': { budgets: [{ categoryId: 'c-food', category: 'อาหาร', budget: 6000, spent: 4200 }] } } });
      clickTab('budgets');
      await settle();
      byId('budget-all-open').click();
      await settle();
      const calls = routeFetch(() => undefined);
      vi.setSystemTime(AFTER_MIDNIGHT);

      byId('page-back').click();
      await settle();

      expect(calls).toContain('GET /api/transactions');
    });

    it('waits for the open sheet to close before the midnight reload', async () => {
      await boot({ overrides: withToday(TODAY) });
      byId('today-card').click();
      const calls = routeFetch(() => undefined);
      vi.setSystemTime(AFTER_MIDNIGHT);

      returnToPage();
      await settle();
      expect(calls).toEqual([]);

      byId('daily-sheet').close();
      byId('daily-sheet').dispatchEvent(new Event('close'));
      await settle();

      expect(calls).toContain('GET /api/transactions');
    });
  });
});
