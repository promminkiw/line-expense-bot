// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { RESPONSES, TRANSACTIONS, settle, boot, byId, clickTab, deleteFirstRow, routeFetch, cleanupGlobals } from './dom-harness.mjs';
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
  countedCategories: null,
};
const tx = (id, amount, note, categoryId = 'c-food', categoryName = 'อาหาร') => ({
  id, type: 'expense', amount, note, occurredOn: '2026-10-15', categoryId, categoryName,
});
const THREE = [tx('t1', 140, 'ข้าวมันไก่'), tx('t2', 60, 'ลาเต้'), tx('t3', 120, 'แท็กซี่', 'c-trip', 'เดินทาง')];
const withTx = (today, transactions, extra = {}) => ({
  '/api/transactions': { ...RESPONSES['/api/transactions'], summary: SUMMARY, transactions, today },
  ...extra,
});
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
    expect(byId('today-spent').textContent).toBe('320');
    expect(byId('today-right-label').textContent).toBe('ใช้ได้อีก');
    expect(byId('today-right-value').textContent).toBe('180');
    expect(byId('month-line').hidden).toBe(false);
    expect(byId('month-income').textContent).toContain('25,000');
    expect(byId('month-expense').textContent).toContain('100');
  });

  it("shows spent, what is left and today's items", async () => {
    await boot({ overrides: withTx(TODAY, THREE) });

    expect(byId('today-right-label').textContent).toBe('ใช้ได้อีก');
    expect(byId('today-right-value').textContent).toBe('180');
    expect(byId('today-right-value').textContent).not.toContain('บาท');
    expect(byId('today-card').querySelectorAll('.today-seg')).toHaveLength(3);
    expect(byId('today-card').querySelectorAll('.today-item')).toHaveLength(3);
    expect(byId('today-more').hidden).toBe(true);
    expect(byId('month-income').textContent).toContain('25,000');
    const first = byId('today-card').querySelector('.today-item');
    expect(first.textContent).toContain('ข้าวมันไก่');
    expect(first.textContent).toContain('อาหาร');
    expect(first.querySelector('.cat-badge').style.getPropertyValue('--cat-bg')).toBe('var(--chart-1)');
    expect(byId('today-card').querySelector('.today-limit')).not.toBeNull();
    expect(byId('today-foot').textContent).toContain('500');
  });

  it('shows the empty-day text', async () => {
    await boot({ overrides: withTx(TODAY, TRANSACTIONS) });

    expect(byId('today-empty').hidden).toBe(false);
    expect(byId('today-empty').textContent).toContain('ยังไม่มีรายจ่ายวันนี้');
    expect(byId('today-card').querySelectorAll('.today-item')).toHaveLength(0);
  });

  it('lists an uncounted row grey', async () => {
    const today = { ...TODAY, countedCategories: ['อาหาร'] };
    await boot({ overrides: withTx(today, THREE) });

    const rows = byId('today-card').querySelectorAll('.today-item');
    const grey = rows[2];
    expect(grey.classList.contains('off')).toBe(true);
    expect(grey.textContent).toContain('ไม่นับงบ');
    expect(grey.querySelector('.cat-badge').style.getPropertyValue('--cat-bg')).toBe('var(--track)');
    expect(rows[0].classList.contains('off')).toBe(false);
    expect(byId('today-card').querySelectorAll('.today-seg')).toHaveLength(2);
  });

  it('shows the exhausted note', async () => {
    await boot({ overrides: withTx({ ...TODAY, state: 'exhausted', limit: 0, remaining: 0, monthOver: 200 }, THREE) });

    expect(byId('today-note').hidden).toBe(false);
    expect(byId('today-note').textContent).toBe('เกินงบเดือนไป 200 บาท ตั้งงบต่อวันไว้คุมช่วงที่เหลือของเดือน');
    expect(byId('today-right-label').textContent).toBe('งบเดือนนี้');
    expect(byId('today-right-value').textContent).toBe('หมดแล้ว');
    expect(byId('today-card').querySelectorAll('.today-item')).toHaveLength(3);
  });

  describe('taps', () => {
    it('opens the editor from a today row', async () => {
      await boot({ overrides: withTx(TODAY, THREE) });

      byId('today-card').querySelector('.today-item[data-id="t1"]').click();
      await settle();

      expect(byId('editor').open).toBe(true);
      expect(byId('edit-amount').value).toBe('140');
    });

    it('refreshes the card after editing a today row', async () => {
      await boot({ overrides: withTx(TODAY, THREE) });
      byId('today-card').querySelector('.today-item[data-id="t1"]').click();
      await settle();
      const calls = routeFetch((method, path) => {
        if (method === 'PATCH') return {};
        if (method === 'GET' && path === '/api/transactions') {
          return { ...RESPONSES['/api/transactions'], summary: SUMMARY, transactions: [{ ...THREE[0], amount: 200 }, ...THREE.slice(1)], today: { ...TODAY, spent: 380, remaining: 120 } };
        }
        return undefined;
      });

      byId('edit-form').dispatchEvent(new Event('submit', { cancelable: true }));
      await settle();

      expect(calls).toContain('GET /api/transactions');
      expect(byId('today-right-value').textContent).toBe('120');
      expect(byId('today-card').querySelector('.today-item[data-id="t1"]').textContent).toContain('200');
    });

    const FIVE = [...THREE, tx('t4', 30, 'น้ำ'), tx('t5', 20, 'ขนม')];

    it('scrolls to the first hidden row for "more"', async () => {
      await boot({ overrides: withTx(TODAY, FIVE) });
      expect(byId('today-more').hidden).toBe(false);
      expect(byId('today-more').textContent).toContain('ดูอีก 2 รายการของวันนี้');
      const target = document.querySelector('#list .row[data-id="t4"]');
      target.scrollIntoView = vi.fn();

      byId('today-more').click();

      expect(target.scrollIntoView).toHaveBeenCalled();
      expect(document.activeElement).toBe(target.querySelector('.row-button'));
    });

    it("expands the card list when filters hide today's rows", async () => {
      await boot({ overrides: withTx(TODAY, FIVE) });
      byId('search').value = 'zzzz-no-match';
      byId('search').dispatchEvent(new Event('input'));
      await settle();

      byId('today-more').click();

      expect(byId('today-card').querySelectorAll('.today-item')).toHaveLength(5);
      expect(byId('today-more').hidden).toBe(true);
    });

    it('moves focus to the first newly shown card row after expanding', async () => {
      await boot({ overrides: withTx(TODAY, FIVE) });
      byId('search').value = 'zzzz-no-match';
      byId('search').dispatchEvent(new Event('input'));
      await settle();

      byId('today-more').click();

      expect(document.activeElement).toBe(byId('today-card').querySelectorAll('.today-item')[3]);
    });

    it('keeps the arrow out of the more label for screen readers', async () => {
      await boot({ overrides: withTx(TODAY, FIVE) });

      const arrow = byId('today-more').querySelector('span[aria-hidden="true"]');
      expect(arrow.textContent).toBe('›');
    });

    it('scrolls to the first hidden row that still exists in the list', async () => {
      await boot({ overrides: withTx(TODAY, FIVE) });
      document.querySelector('#list .row[data-id="t4"]').remove();
      const target = document.querySelector('#list .row[data-id="t5"]');
      target.scrollIntoView = vi.fn();

      byId('today-more').click();

      expect(document.activeElement).toBe(target.querySelector('.row-button'));
      expect(byId('today-card').querySelectorAll('.today-item')).toHaveLength(3);
    });

    it('returns focus to the edited card row after saving from the card', async () => {
      await boot({ overrides: withTx(TODAY, THREE) });
      byId('today-card').querySelector('.today-item[data-id="t1"]').click();
      await settle();
      routeFetch((method, path) => {
        if (method === 'PATCH') return {};
        if (method === 'GET' && path === '/api/transactions') return { ...RESPONSES['/api/transactions'], summary: SUMMARY, transactions: THREE, today: TODAY };
        return undefined;
      });

      byId('edit-form').dispatchEvent(new Event('submit', { cancelable: true }));
      await settle();

      expect(document.activeElement).toBe(byId('today-card').querySelector('.today-item[data-id="t1"]'));
    });

    it('returns focus to the card head after deleting from the card', async () => {
      await boot({ overrides: withTx(TODAY, THREE) });
      byId('today-card').querySelector('.today-item[data-id="t1"]').click();
      await settle();
      routeFetch((method, path) => {
        if (method === 'DELETE') return {};
        if (method === 'GET' && path === '/api/transactions') return { ...RESPONSES['/api/transactions'], summary: SUMMARY, transactions: THREE.slice(1), today: TODAY };
        return undefined;
      });

      byId('delete-button').click();
      byId('confirm-ok').click();
      await settle();

      expect(document.activeElement).toBe(byId('today-head'));
    });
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
    expect(byId('today-right-label').textContent).toBe('เกินงบวันนี้');
    expect(byId('today-right-value').textContent).toBe('120');
    expect(byId('today-card').querySelector('.today-bar').hidden).toBe(false);
  });

  it('shows the exhausted state without a bar', async () => {
    await boot({ overrides: withToday({ ...TODAY, state: 'exhausted', limit: 0, remaining: 0, monthOver: 200 }) });

    expect(byId('today-card').querySelector('.today-bar').hidden).toBe(true);
    expect(byId('today-action').hidden).toBe(false);
    expect(byId('today-action').textContent).toBe('ตั้งงบต่อวันเอง');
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
    expect(byId('today-spent').textContent).toBe('260');
    expect(byId('today-right-value').textContent).toBe('240');
  });

  it('has an accessible name from the card view', async () => {
    await boot({ overrides: withSummary(TODAY) });

    const expected = dailyCardView(TODAY, SUMMARY, 'th').ariaLabel;
    expect(byId('today-card').tagName).toBe('SECTION');
    expect(byId('today-head').tagName).toBe('BUTTON');
    expect(byId('today-head').getAttribute('aria-label')).toBe(expected);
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

  it('opens the daily sheet from the action button when no budget is set', async () => {
    await boot({ overrides: withToday({ ...TODAY, state: 'none', limit: null, remaining: null, autoLimit: null }) });
    expect(byId('today-action').hidden).toBe(false);

    byId('today-action').click();

    expect(byId('daily-sheet').open).toBe(true);
  });

  describe('daily budget sheet', () => {
    const CUSTOM = { ...TODAY, source: 'custom', limit: 300, remaining: -20 };
    const openSheet = async (today = TODAY) => {
      await boot({ overrides: withToday(today) });
      byId('today-head').click();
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
      byId('today-head').click();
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
