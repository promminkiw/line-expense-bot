import { describe, it, expect } from 'vitest';
import {
  formatDayLabel,
  formatRowAmount,
  formatBaht,
  formatThaiDate,
  currentMonth,
  currentDate,
  groupByDate,
  formatDayNet,
  groupCategoryOptions,
  categoryOptionLabel,
  describeEditFailure,
  describeRestoreFailure,
  parseAmountText,
  describeDeleteTarget,
  summaryTotals,
  chartRows,
  chartSegments,
  hasChartData,
  describeExportFailure,
  budgetRows,
  createLatestGuard,
  formatMonthLabel,
  describeBudgetFailure,
  describeRecurringDay,
  recurringRows,
  describeRecurringFailure,
  shouldCloseRecurringEditor,
  loginRequiredMessage,
  formatSignedBaht,
  filterTransactions,
  isFilterActive,
  describeFilterResult,
  thaiMonthShort,
  describeViewedMonth,
  formatFullThaiDate,
  trendBars,
  describeExpenseComparison,
  profileView,
  profilePictureUrl,
} from './format.mjs';

describe('formatBaht', () => {
  it('adds separators and the currency word', () => {
    expect(formatBaht(25000)).toBe('25,000 บาท');
    expect(formatBaht(1250.5)).toBe('1,250.5 บาท');
  });
});

describe('formatThaiDate', () => {
  it('shows day and month', () => {
    expect(formatThaiDate('2026-09-05')).toBe('05/09');
  });
});

describe('currentMonth', () => {
  it('uses Bangkok time', () => {
    // 2026-09-30 18:00 UTC คือ 2026-10-01 01:00 เวลาไทย
    expect(currentMonth(new Date('2026-09-30T18:00:00Z'))).toBe('2026-10');
    expect(currentMonth(new Date('2026-09-30T10:00:00Z'))).toBe('2026-09');
  });
});

describe('groupByDate', () => {
  it('groups consecutive entries of the same day and keeps order', () => {
    const items = [
      { id: 'a', occurredOn: '2026-09-29' },
      { id: 'b', occurredOn: '2026-09-29' },
      { id: 'c', occurredOn: '2026-09-28' },
    ];

    expect(groupByDate(items)).toEqual([
      { date: '2026-09-29', items: [items[0], items[1]] },
      { date: '2026-09-28', items: [items[2]] },
    ]);
  });
});

describe('groupCategoryOptions', () => {
  const food = { id: 'c1', name: 'อาหาร', type: 'expense' };
  const salary = { id: 'c2', name: 'เงินเดือน', type: 'income' };
  const old = { id: 'c3', name: 'เก่า', type: 'expense', hidden: true };

  it('splits categories by type', () => {
    expect(groupCategoryOptions([food, salary])).toEqual({ expense: [food], income: [salary] });
  });

  it('leaves hidden categories out by default', () => {
    expect(groupCategoryOptions([food, old, salary])).toEqual({ expense: [food], income: [salary] });
  });

  it('keeps the hidden category of the entry being edited', () => {
    expect(groupCategoryOptions([food, old, salary], { keepId: 'c3' })).toEqual({ expense: [food, old], income: [salary] });
  });

  it('includes every hidden category when asked', () => {
    expect(groupCategoryOptions([food, old, salary], { includeHidden: true })).toEqual({
      expense: [food, old],
      income: [salary],
    });
  });
});

describe('categoryOptionLabel', () => {
  it('keeps the plain name for a visible category', () => {
    expect(categoryOptionLabel({ name: 'อาหาร', hidden: false })).toBe('อาหาร');
    expect(categoryOptionLabel({ name: 'อาหาร' })).toBe('อาหาร');
  });

  it('marks a hidden category', () => {
    expect(categoryOptionLabel({ name: 'เก่า', hidden: true })).toBe('เก่า (ซ่อนอยู่)');
  });
});

describe('describeEditFailure', () => {
  it('asks to reopen from LINE on 401 and keeps the dialog open', () => {
    expect(describeEditFailure(401, 'save')).toEqual({ message: loginRequiredMessage(), closeAndReload: false });
  });

  it('closes and reloads on 404 with a not-found message', () => {
    expect(describeEditFailure(404, 'delete')).toEqual({ message: 'ไม่พบรายการนี้แล้ว', closeAndReload: true });
  });

  it('explains invalid input on 400 when saving', () => {
    expect(describeEditFailure(400, 'save').message).toBe('ข้อมูลไม่ถูกต้อง ตรวจจำนวนเงิน หมวด และวันที่อีกครั้ง');
  });

  it('names the action in the generic failure message', () => {
    expect(describeEditFailure(500, 'save')).toEqual({ message: 'บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง', closeAndReload: false });
    expect(describeEditFailure(undefined, 'delete').message).toBe('ลบไม่สำเร็จ ลองใหม่อีกครั้ง');
    expect(describeEditFailure(400, 'delete').message).toBe('ลบไม่สำเร็จ ลองใหม่อีกครั้ง');
  });
});

describe('describeDeleteTarget', () => {
  it('describes an expense with a minus sign', () => {
    const item = { type: 'expense', amount: 60, categoryName: 'อาหาร', occurredOn: '2026-09-05', note: 'ข้าวมันไก่' };

    expect(describeDeleteTarget(item)).toEqual({
      title: 'ลบรายการนี้?',
      category: 'อาหาร',
      amount: '-60 บาท',
      date: '05/09',
      note: 'ข้าวมันไก่',
    });
  });

  it('describes an income with a plus sign and no note', () => {
    const item = { type: 'income', amount: 75, categoryName: 'เงินเดือน', occurredOn: '2026-09-30' };

    const result = describeDeleteTarget(item);

    expect(result.amount).toBe('+75 บาท');
    expect(result.note).toBe('');
  });
});

describe('summaryTotals', () => {
  it('sums the SQL summary by type in satang', () => {
    expect(
      summaryTotals([
        { type: 'expense', category: 'อาหาร', total: 0.1, entryCount: 1 },
        { type: 'expense', category: 'เดินทาง', total: 0.2, entryCount: 1 },
        { type: 'income', category: 'เงินเดือน', total: 25000, entryCount: 1 },
      ])
    ).toEqual({ income: 25000, expense: 0.3 });
  });

  it('returns zero for an empty month', () => {
    expect(summaryTotals([])).toEqual({ income: 0, expense: 0 });
  });
});

describe('chartRows', () => {
  const summary = [
    { type: 'expense', category: 'เดินทาง', total: 1500, entryCount: 3 },
    { type: 'expense', category: 'อาหาร', total: 3000, entryCount: 9 },
    { type: 'expense', category: 'ช้อปปิ้ง', total: 500, entryCount: 1 },
    { type: 'income', category: 'เงินเดือน', total: 25000, entryCount: 1 },
  ];

  it('keeps one type, sorts by total and gives share and bar width', () => {
    expect(chartRows(summary, 'expense')).toEqual([
      { category: 'อาหาร', total: 3000, share: 60, shareText: '60%', width: 100 },
      { category: 'เดินทาง', total: 1500, share: 30, shareText: '30%', width: 50 },
      { category: 'ช้อปปิ้ง', total: 500, share: 10, shareText: '10%', width: (500 / 3000) * 100 },
    ]);
  });

  it('returns the other type on its own', () => {
    expect(chartRows(summary, 'income')).toEqual([
      { category: 'เงินเดือน', total: 25000, share: 100, shareText: '100%', width: 100 },
    ]);
  });

  it('shows less than one percent instead of 0% for a tiny category', () => {
    const rows = chartRows(
      [
        { type: 'expense', category: 'อาหาร', total: 1000, entryCount: 1 },
        { type: 'expense', category: 'ขนม', total: 4, entryCount: 1 },
      ],
      'expense'
    );

    expect(rows[1].shareText).toBe('<1%');
  });

  it('drops rows whose total is 0', () => {
    const rows = chartRows(
      [
        { type: 'expense', category: 'อาหาร', total: 100, entryCount: 1 },
        { type: 'expense', category: 'เดินทาง', total: 0, entryCount: 0 },
      ],
      'expense'
    );

    expect(rows.map((row) => row.category)).toEqual(['อาหาร']);
  });

  it('orders equal totals by Thai category name', () => {
    const rows = chartRows(
      [
        { type: 'expense', category: 'ข้าว', total: 100, entryCount: 1 },
        { type: 'expense', category: 'กาแฟ', total: 100, entryCount: 1 },
      ],
      'expense'
    );

    expect(rows.map((row) => row.category)).toEqual(['กาแฟ', 'ข้าว']);
  });

  it('returns an empty list when the type has no entries', () => {
    expect(chartRows([], 'expense')).toEqual([]);
  });
});

// แถบเดียวแบ่งสีตามหมวด (หน้าสรุปแบบ S5) ความกว้างใช้สัดส่วนจริงไม่ปัด ให้ทุกช่วงรวมเต็มแถบพอดี
describe('chartSegments', () => {
  it('gives each row its exact share of the bar and a color by rank', () => {
    const rows = chartRows([
      { type: 'expense', category: 'อาหาร', total: 600, entryCount: 1 },
      { type: 'expense', category: 'เดินทาง', total: 300, entryCount: 1 },
      { type: 'expense', category: 'ช้อปปิ้ง', total: 100, entryCount: 1 },
    ], 'expense');

    expect(chartSegments(rows, 6)).toEqual([
      { category: 'อาหาร', width: 60, color: 1 },
      { category: 'เดินทาง', width: 30, color: 2 },
      { category: 'ช้อปปิ้ง', width: 10, color: 3 },
    ]);
  });

  it('cycles the colors when there are more rows than colors', () => {
    const rows = [1, 2, 3].map((n) => ({ category: String(n), total: 1 }));

    expect(chartSegments(rows, 2).map((segment) => segment.color)).toEqual([1, 2, 1]);
  });

  it('returns nothing for no rows', () => {
    expect(chartSegments([], 6)).toEqual([]);
  });
});

describe('hasChartData', () => {
  it('is false for a month without entries', () => {
    expect(hasChartData([])).toBe(false);
    expect(hasChartData([{ type: 'expense', category: 'อาหาร', total: 0, entryCount: 0 }])).toBe(false);
  });

  it('is true when either type has an amount', () => {
    expect(hasChartData([{ type: 'income', category: 'เงินเดือน', total: 100, entryCount: 1 }])).toBe(true);
  });
});

describe('describeExportFailure', () => {
  it('asks to reopen from LINE on 401', () => {
    expect(describeExportFailure(401)).toBe(loginRequiredMessage());
  });

  it('asks to wait on 429', () => {
    expect(describeExportFailure(429)).toBe('กด Export ถี่เกินไป รอสักครู่แล้วลองใหม่');
  });

  it('asks to try again otherwise', () => {
    expect(describeExportFailure(500)).toBe('Export ไม่สำเร็จ ลองใหม่อีกครั้ง');
    expect(describeExportFailure(undefined)).toBe('Export ไม่สำเร็จ ลองใหม่อีกครั้ง');
  });
});

describe('budgetRows', () => {
  it('treats a zero budget as not set instead of showing NaN percent', () => {
    const [row] = budgetRows([{ categoryId: 'c1', category: 'อาหาร', budget: 0, spent: 0 }]);

    expect(row).toMatchObject({ budget: null, level: 'none', percent: null, width: 0 });
    expect(row.text).toBe('ใช้ไป 0 บาท · ยังไม่ตั้งงบ');
  });

  it('describes spending against the budget with a level and a capped bar', () => {
    const rows = budgetRows([
      { categoryId: 'c1', category: 'อาหาร', budget: 5000, spent: 4030 },
      { categoryId: 'c2', category: 'ช้อปปิ้ง', budget: 1000, spent: 1500 },
      { categoryId: 'c3', category: 'เดินทาง', budget: 2000, spent: 100 },
    ]);

    expect(rows).toEqual([
      { categoryId: 'c1', category: 'อาหาร', budget: 5000, spent: 4030, level: 'warn', percent: 80, width: 80, text: 'ใช้ไป 4,030 บาท จาก 5,000 บาท (80%)' },
      { categoryId: 'c2', category: 'ช้อปปิ้ง', budget: 1000, spent: 1500, level: 'over', percent: 150, width: 100, text: 'ใช้ไป 1,500 บาท จาก 1,000 บาท (150%)' },
      { categoryId: 'c3', category: 'เดินทาง', budget: 2000, spent: 100, level: 'ok', percent: 5, width: 5, text: 'ใช้ไป 100 บาท จาก 2,000 บาท (5%)' },
    ]);
  });

  it('puts categories without a budget last', () => {
    const rows = budgetRows([
      { categoryId: 'c1', category: 'กาแฟ', budget: null, spent: 45 },
      { categoryId: 'c2', category: 'อาหาร', budget: 5000, spent: 0 },
    ]);

    expect(rows.map((row) => row.categoryId)).toEqual(['c2', 'c1']);
    expect(rows[1]).toEqual({
      categoryId: 'c1',
      category: 'กาแฟ',
      budget: null,
      spent: 45,
      level: 'none',
      percent: null,
      width: 0,
      text: 'ใช้ไป 45 บาท · ยังไม่ตั้งงบ',
    });
  });

  it('switches level exactly at 80 and 100 percent', () => {
    const levelOf = (spent) => {
      const { level, percent } = budgetRows([{ categoryId: 'c1', category: 'อาหาร', budget: 5000, spent }])[0];
      return { level, percent };
    };

    expect(levelOf(3999.99)).toEqual({ level: 'ok', percent: 79 });
    expect(levelOf(4000)).toEqual({ level: 'warn', percent: 80 });
    expect(levelOf(4999.99)).toEqual({ level: 'warn', percent: 99 });
    expect(levelOf(5000)).toEqual({ level: 'over', percent: 100 });
  });

  it('rounds the percent down so 79.99 is not shown as 80', () => {
    expect(budgetRows([{ categoryId: 'c1', category: 'อาหาร', budget: 5000, spent: 3999.5 }])[0]).toMatchObject({
      level: 'ok',
      percent: 79,
    });
  });
});

describe('formatMonthLabel', () => {
  it('shows month then year', () => {
    expect(formatMonthLabel('2026-09')).toBe('09/2026');
  });
});

describe('describeBudgetFailure', () => {
  it('explains each failure', () => {
    expect(describeBudgetFailure(401)).toBe(loginRequiredMessage());
    expect(describeBudgetFailure(400)).toBe('จำนวนเงินไม่ถูกต้อง ใส่ได้ไม่เกิน 10,000,000 บาท ทศนิยมไม่เกิน 2 ตำแหน่ง');
    expect(describeBudgetFailure(404)).toBe('ไม่พบหมวดนี้แล้ว');
    expect(describeBudgetFailure(500)).toBe('บันทึกงบไม่สำเร็จ ลองใหม่อีกครั้ง');
    expect(describeBudgetFailure(undefined)).toBe('บันทึกงบไม่สำเร็จ ลองใหม่อีกครั้ง');
  });
});

describe('createLatestGuard', () => {
  it('treats only the newest started request as current', () => {
    const guard = createLatestGuard();

    const first = guard.start();
    expect(guard.isCurrent(first)).toBe(true);

    const second = guard.start();
    expect(guard.isCurrent(first)).toBe(false);
    expect(guard.isCurrent(second)).toBe(true);
  });
});

describe('describeRecurringDay', () => {
  it('says every month on that day', () => {
    expect(describeRecurringDay(5)).toBe('ทุกวันที่ 5');
    expect(describeRecurringDay(28)).toBe('ทุกวันที่ 28');
  });

  it('explains that days 29 to 31 use the last day of a shorter month', () => {
    expect(describeRecurringDay(31)).toBe('ทุกวันที่ 31 (เดือนที่สั้นกว่านั้นใช้วันสุดท้าย)');
    expect(describeRecurringDay(29)).toBe('ทุกวันที่ 29 (เดือนที่สั้นกว่านั้นใช้วันสุดท้าย)');
  });
});

describe('recurringRows', () => {
  const categories = [{ id: 'c1', name: 'ค่าสาธารณูปโภค', type: 'expense' }];
  const rule = { id: 'r1', type: 'expense', categoryId: 'c1', amount: 590, note: 'ค่าเน็ต', dayOfMonth: 5, active: true, lastRunOn: null };

  it('builds a title and a summary line', () => {
    expect(recurringRows([rule], categories)).toEqual([
      {
        id: 'r1',
        categoryId: 'c1',
        amount: 590,
        note: 'ค่าเน็ต',
        dayOfMonth: 5,
        active: true,
        title: 'ค่าสาธารณูปโภค',
        text: 'รายจ่าย 590 บาท · ทุกวันที่ 5 · ค่าเน็ต',
        type: 'expense',
        name: 'ค่าเน็ต',
        subtitle: 'ค่าสาธารณูปโภค',
        amountText: '-590 บาท',
      },
    ]);
  });

  it('marks a paused rule, omits an empty note and shows income as income', () => {
    const [row] = recurringRows([{ ...rule, type: 'income', note: '', active: false }], categories);

    expect(row.text).toBe('รายรับ 590 บาท · ทุกวันที่ 5 · หยุดไว้');
    expect(row.active).toBe(false);
  });

  // แถวแบบปฏิทินฉีก (R2) ใช้โน้ตเป็นชื่อหลัก ถ้าไม่มีโน้ตใช้ชื่อหมวดและไม่ซ้ำชื่อหมวดในบรรทัดรอง
  it('uses the category as the name when there is no note', () => {
    const [row] = recurringRows([{ ...rule, type: 'income', note: '' }], categories);

    expect(row.name).toBe('ค่าสาธารณูปโภค');
    expect(row.subtitle).toBe('');
    expect(row.amountText).toBe('+590 บาท');
  });

  it('still shows a rule whose category no longer exists', () => {
    expect(recurringRows([rule], [])[0].title).toBe('ไม่ทราบหมวด');
  });
});

describe('describeRecurringFailure', () => {
  it('explains each status in Thai', () => {
    expect(describeRecurringFailure(401, 'save')).toBe(loginRequiredMessage());
    expect(describeRecurringFailure(404, 'save')).toBe('ไม่พบรายการประจำนี้แล้ว');
    expect(describeRecurringFailure(409, 'save')).toBe('มีรายการประจำครบ 50 รายการแล้ว ลบอันเก่าก่อนเพิ่มใหม่');
    expect(describeRecurringFailure(400, 'save')).toBe('ข้อมูลไม่ถูกต้อง ตรวจจำนวนเงิน หมวด และวันที่ (1-31)');
    expect(describeRecurringFailure(500, 'save')).toBe('บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง');
    expect(describeRecurringFailure(undefined, 'delete')).toBe('ลบไม่สำเร็จ ลองใหม่อีกครั้ง');
  });
});

describe('shouldCloseRecurringEditor', () => {
  it('closes and reloads only when the rule no longer exists', () => {
    expect(shouldCloseRecurringEditor(404)).toBe(true);
    expect(shouldCloseRecurringEditor(400)).toBe(false);
    expect(shouldCloseRecurringEditor(401)).toBe(false);
    expect(shouldCloseRecurringEditor(undefined)).toBe(false);
  });
});

describe('filterTransactions', () => {
  const items = [
    { id: '1', type: 'expense', categoryId: 'c-food', categoryName: 'อาหาร', note: 'ข้าวมันไก่', amount: 60 },
    { id: '2', type: 'expense', categoryId: 'c-trip', categoryName: 'เดินทาง', note: 'BTS', amount: 40 },
    { id: '3', type: 'income', categoryId: 'c-salary', categoryName: 'เงินเดือน', note: '', amount: 25000 },
    { id: '4', type: 'expense', categoryId: 'c-food', categoryName: 'อาหาร', note: null, amount: 45 },
  ];

  it('returns everything when no filter is set', () => {
    expect(filterTransactions(items, {})).toEqual(items);
    expect(filterTransactions(items)).toEqual(items);
  });

  it('matches the query against the category name and the note, ignoring case and outer spaces', () => {
    expect(filterTransactions(items, { query: 'BTS' }).map((item) => item.id)).toEqual(['2']);
    expect(filterTransactions(items, { query: '  bts ' }).map((item) => item.id)).toEqual(['2']);
    expect(filterTransactions(items, { query: 'อาหาร' }).map((item) => item.id)).toEqual(['1', '4']);
    expect(filterTransactions(items, { query: 'ไก่' }).map((item) => item.id)).toEqual(['1']);
  });

  it('filters by category and by type and combines the conditions', () => {
    expect(filterTransactions(items, { categoryId: 'c-food' }).map((item) => item.id)).toEqual(['1', '4']);
    expect(filterTransactions(items, { type: 'income' }).map((item) => item.id)).toEqual(['3']);
    expect(filterTransactions(items, { type: 'expense', categoryId: 'c-food', query: 'ข้าว' }).map((item) => item.id)).toEqual(['1']);
    expect(filterTransactions(items, { type: 'income', categoryId: 'c-food' })).toEqual([]);
  });

  it('handles a missing note without throwing', () => {
    expect(filterTransactions(items, { query: 'null' })).toEqual([]);
  });

  it('filters by wallet', () => {
    const withWallets = items.map((item) => ({ ...item, walletId: item.id === '2' ? 'w-card' : 'w-cash' }));

    expect(filterTransactions(withWallets, { walletId: 'w-card' }).map((item) => item.id)).toEqual(['2']);
    expect(filterTransactions(withWallets, { walletId: '' })).toHaveLength(4);
  });
});

describe('isFilterActive', () => {
  it('is false for empty or whitespace-only filters', () => {
    expect(isFilterActive({ query: '', categoryId: '', type: '' })).toBe(false);
    expect(isFilterActive({ query: '   ', categoryId: '', type: '' })).toBe(false);
  });

  it('is false when called without a filter', () => {
    expect(isFilterActive()).toBe(false);
    expect(isFilterActive({})).toBe(false);
  });

  it('is true when any field is set', () => {
    expect(isFilterActive({ query: 'a', categoryId: '', type: '' })).toBe(true);
    expect(isFilterActive({ query: '', categoryId: 'c1', type: '' })).toBe(true);
    expect(isFilterActive({ query: '', categoryId: '', type: 'income' })).toBe(true);
  });

  it('is true when only a wallet is chosen', () => {
    expect(isFilterActive({ query: '', categoryId: '', type: '', walletId: 'w-card' })).toBe(true);
  });
});

describe('describeFilterResult', () => {
  const expense = (amount) => ({ type: 'expense', amount });
  const income = (amount) => ({ type: 'income', amount });

  it('reports shown and total counts with the net of the shown entries', () => {
    expect(describeFilterResult([expense(60), expense(40.5), income(25000)], 20, false)).toBe('พบ 3 จาก 20 รายการ รวม +24,899.5 บาท');
    expect(describeFilterResult([expense(2000), expense(500)], 27, false)).toBe('พบ 2 จาก 27 รายการ รวม -2,500 บาท');
  });

  it('omits the net when nothing matches', () => {
    expect(describeFilterResult([], 20, false)).toBe('พบ 0 จาก 20 รายการ');
  });

  it('shows a zero net without a sign', () => {
    expect(describeFilterResult([expense(100), income(100)], 5, false)).toBe('พบ 2 จาก 5 รายการ รวม 0 บาท');
  });

  it('warns that only the displayed entries were searched when the month is truncated', () => {
    expect(describeFilterResult([], 500, true)).toBe('พบ 0 จาก 500 รายการ (ค้นเฉพาะรายการที่แสดง)');
    expect(describeFilterResult([expense(60)], 500, true)).toBe('พบ 1 จาก 500 รายการ รวม -60 บาท (ค้นเฉพาะรายการที่แสดง)');
  });
});

describe('thaiMonthShort and formatFullThaiDate', () => {
  it('abbreviates the month in Thai', () => {
    expect(thaiMonthShort('2026-01')).toBe('ม.ค.');
    expect(thaiMonthShort('2026-09')).toBe('ก.ย.');
    expect(thaiMonthShort('2026-12')).toBe('ธ.ค.');
  });

  it('writes a full date with the Buddhist year and no leading zero on the day', () => {
    expect(formatFullThaiDate('2026-09-05')).toBe('5 ก.ย. 2569');
    expect(formatFullThaiDate('2025-12-31')).toBe('31 ธ.ค. 2568');
  });
});

describe('trendBars', () => {
  const months = [
    { month: '2026-07', income: 0, expense: 0 },
    { month: '2026-08', income: 20000, expense: 5000 },
    { month: '2026-09', income: 10000, expense: 10000 },
  ];

  it('scales every bar against the largest value of the window', () => {
    const bars = trendBars(months);

    expect(bars.map((bar) => bar.label)).toEqual(['ก.ค.', 'ส.ค.', 'ก.ย.']);
    expect(bars[1].incomeHeight).toBe(100);
    expect(bars[1].expenseHeight).toBe(25);
    expect(bars[2].incomeHeight).toBe(50);
    expect(bars[2].expenseHeight).toBe(50);
  });

  it('keeps zero as zero and gives tiny non-zero values a visible minimum', () => {
    const bars = trendBars([
      { month: '2026-08', income: 0, expense: 0 },
      { month: '2026-09', income: 1000000, expense: 1 },
    ]);

    expect(bars[0].incomeHeight).toBe(0);
    expect(bars[0].expenseHeight).toBe(0);
    expect(bars[1].expenseHeight).toBe(2);
  });

  it('gives all zero heights when the whole window is empty', () => {
    const bars = trendBars([{ month: '2026-09', income: 0, expense: 0 }]);

    expect(bars[0].incomeHeight).toBe(0);
    expect(bars[0].expenseHeight).toBe(0);
  });

  it('describes each month in words for screen readers', () => {
    expect(trendBars(months)[1].description).toBe('ส.ค. รายรับ 20,000 บาท รายจ่าย 5,000 บาท');
  });
});

describe('describeExpenseComparison', () => {
  const pair = (previous, current) => [
    { month: '2026-08', income: 0, expense: previous },
    { month: '2026-09', income: 0, expense: current },
  ];

  it('reports an increase with percent and amount', () => {
    expect(describeExpenseComparison(pair(1000, 1250))).toEqual({
      level: 'up',
      text: 'รายจ่ายมากกว่าเดือนก่อน 25% (+250 บาท)',
    });
  });

  it('reports a decrease with percent and amount', () => {
    expect(describeExpenseComparison(pair(1000, 400.5))).toEqual({
      level: 'down',
      text: 'รายจ่ายน้อยกว่าเดือนก่อน 60% (-599.5 บาท)',
    });
  });

  it('reports equal spending', () => {
    expect(describeExpenseComparison(pair(300, 300))).toEqual({ level: 'same', text: 'รายจ่ายเท่ากับเดือนก่อน' });
  });

  it('cannot compare when the previous month had no expenses', () => {
    expect(describeExpenseComparison(pair(0, 500))).toEqual({ level: 'none', text: 'เดือนก่อนไม่มีรายจ่ายให้เทียบ' });
  });

  it('has nothing to compare with fewer than two months', () => {
    expect(describeExpenseComparison([{ month: '2026-09', income: 0, expense: 5 }])).toEqual({ level: 'none', text: '' });
  });

  it('compares in satang so decimals do not drift', () => {
    expect(describeExpenseComparison(pair(0.1, 0.3)).text).toBe('รายจ่ายมากกว่าเดือนก่อน 200% (+0.2 บาท)');
    expect(describeExpenseComparison(pair(0.08, 0.07)).text).toBe('รายจ่ายน้อยกว่าเดือนก่อน 13% (-0.01 บาท)');
    expect(describeExpenseComparison(pair(0.08, 0.29)).text).toBe('รายจ่ายมากกว่าเดือนก่อน 0.21 บาท');
  });

  // เดือนก่อนจ่ายน้อยมาก % จะพุ่งเป็นหลักพันซึ่งอ่านแล้วไม่ได้ความหมาย
  it('drops the percent above 200% and shows only the amount', () => {
    expect(describeExpenseComparison(pair(110, 7613.5))).toEqual({
      level: 'up',
      text: 'รายจ่ายมากกว่าเดือนก่อน 7,503.5 บาท',
    });
    expect(describeExpenseComparison(pair(1000, 3000)).text).toBe('รายจ่ายมากกว่าเดือนก่อน 200% (+2,000 บาท)');
    expect(describeExpenseComparison(pair(1000, 3010)).text).toBe('รายจ่ายมากกว่าเดือนก่อน 2,010 บาท');
  });
});

describe('profilePictureUrl', () => {
  it('takes the LINE picture from the decoded ID token', () => {
    expect(profilePictureUrl({ picture: 'https://profile.line-scdn.net/abc' })).toBe('https://profile.line-scdn.net/abc');
  });

  // token ไม่มีรูปเมื่อ LIFF app ไม่ได้ขอ scope profile หรือผู้ใช้ไม่มีรูป
  it('gives null when there is no usable picture', () => {
    expect(profilePictureUrl(null)).toBeNull();
    expect(profilePictureUrl({})).toBeNull();
    expect(profilePictureUrl({ picture: '' })).toBeNull();
    expect(profilePictureUrl({ picture: 42 })).toBeNull();
    expect(profilePictureUrl({ picture: 'http://profile.line-scdn.net/abc' })).toBeNull();
    expect(profilePictureUrl({ picture: 'javascript:alert(1)' })).toBeNull();
  });
});

describe('profileView', () => {
  const profile = {
    displayName: '  สมชาย ใจดี ',
    income: 25000,
    expense: 1234.5,
    balance: 23765.5,
    entryCount: 1234,
    firstDate: '2026-08-03',
  };

  it('builds the display texts', () => {
    expect(profileView(profile)).toEqual({
      name: 'สมชาย ใจดี',
      initial: 'ส',
      balance: 23765.5,
      balanceText: '23,765.5 บาท',
      negative: false,
      incomeText: '25,000 บาท',
      expenseText: '1,234.5 บาท',
      countText: '1,234 รายการ',
      sinceText: 'เริ่มบันทึกตั้งแต่ 3 ส.ค. 2569',
    });
  });

  it('marks a negative balance', () => {
    const view = profileView({ ...profile, income: 100, expense: 250.5, balance: -150.5 });

    expect(view.negative).toBe(true);
    expect(view.balanceText).toBe('-150.5 บาท');
  });

  it('falls back to a generic name when the name is missing or blank', () => {
    expect(profileView({ ...profile, displayName: null }).name).toBe('ผู้ใช้');
    expect(profileView({ ...profile, displayName: '   ' }).name).toBe('ผู้ใช้');
    // ตัวย่อเป็น grapheme แรก: พยัญชนะไทยมาพร้อมสระและวรรณยุกต์ของมัน
    expect(profileView({ ...profile, displayName: null }).initial).toBe('ผู้');
  });

  it('takes the first code point as the initial so an emoji name is not split', () => {
    expect(profileView({ ...profile, displayName: 'abc' }).initial).toBe('A');
    expect(profileView({ ...profile, displayName: '\u{1F600} Sam' }).initial).toBe('\u{1F600}');
  });

  it('keeps a Thai consonant with its tone mark and vowel as one initial', () => {
    expect(profileView({ ...profile, displayName: 'น้ำ' }).initial).toBe('น้ำ');
  });

  it('handles a user without any entries', () => {
    const view = profileView({ displayName: null, income: 0, expense: 0, balance: 0, entryCount: 0, firstDate: null });

    expect(view.sinceText).toBe('ยังไม่เคยบันทึกรายการ');
    expect(view.countText).toBe('0 รายการ');
    expect(view.balanceText).toBe('0 บาท');
    expect(view.negative).toBe(false);
  });
});

describe('formatDayNet', () => {
  it('shows income minus expense with a sign', () => {
    const items = [
      { type: 'expense', amount: 60 },
      { type: 'expense', amount: 35 },
      { type: 'income', amount: 30 },
    ];
    expect(formatDayNet(items)).toBe('-65');
    expect(formatDayNet([{ type: 'income', amount: 30000 }])).toBe('+30,000');
  });

  it('shows 0 without a sign when income and expense cancel out', () => {
    expect(formatDayNet([{ type: 'income', amount: 50 }, { type: 'expense', amount: 50 }])).toBe('0');
  });

  it('does not show float noise from satang amounts', () => {
    expect(formatDayNet([{ type: 'expense', amount: 0.1 }, { type: 'expense', amount: 0.2 }])).toBe('-0.3');
  });
});

describe('profileView initial', () => {
  const view = (displayName) => profileView({ displayName, income: 0, expense: 0, balance: 0, entryCount: 0, firstDate: null });

  it('keeps a whole emoji sequence joined by zero width joiners', () => {
    expect(view('\u{1F468}\u200D\u{1F469}\u200D\u{1F467} ครอบครัว').initial).toBe('\u{1F468}\u200D\u{1F469}\u200D\u{1F467}');
  });

  it('keeps a Thai consonant together with its tone mark', () => {
    expect(view('ก้อง').initial).toBe('ก้');
  });

  it('upper-cases a Latin initial', () => {
    expect(view('john').initial).toBe('J');
  });
});

describe('currentDate', () => {
  it('uses the Bangkok date, like the bot when it saves', () => {
    expect(currentDate(new Date('2026-09-30T18:00:00Z'))).toBe('2026-10-01');
    expect(currentDate(new Date('2026-09-30T16:00:00Z'))).toBe('2026-09-30');
  });
});

describe('describeRestoreFailure', () => {
  it('asks to log in again on 401 without offering a retry', () => {
    expect(describeRestoreFailure(401)).toEqual({ message: loginRequiredMessage(), retryable: false });
  });

  it('explains that the old data changed on 400', () => {
    expect(describeRestoreFailure(400)).toEqual({ message: 'กู้คืนไม่ได้ หมวดหรือกระเป๋าของรายการนี้อาจถูกลบไปแล้ว', retryable: false });
  });

  it('offers a retry on other failures', () => {
    expect(describeRestoreFailure(undefined)).toEqual({ message: 'เลิกทำไม่สำเร็จ ลองใหม่อีกครั้ง', retryable: true });
  });
});

describe('describeViewedMonth', () => {
  it('names the month in Thai with the Buddhist year', () => {
    expect(describeViewedMonth('2026-09')).toBe('กำลังดูเดือน ก.ย. 2569');
  });
});

describe('parseAmountText', () => {
  it.each([
    ['1,500', 1500],
    ['1,500.50', 1500.5],
    [' 60 ', 60],
    ['60', 60],
    ['1,000,000', 1000000],
    ['.5', 0.5],
    ['1500.5', 1500.5],
  ])('reads %s', (text, amount) => {
    expect(parseAmountText(text)).toBe(amount);
  });

  it.each(['', '   ', 'abc', '1.2.3', '-5', '60,50', '1,5', '1,,5', ',500', '1,500,', '1,50,000', '1.234'])('rejects %s', (text) => {
    expect(parseAmountText(text)).toBeNaN();
  });
});

describe('English formatting', () => {
  const expense = (amount, extra = {}) => ({ type: 'expense', amount, categoryName: 'อาหาร', note: '', ...extra });

  it('formats amounts with the baht sign', () => {
    expect(formatBaht(25000, 'en')).toBe('฿25,000');
    expect(formatSignedBaht(expense(60), 'en')).toBe('-฿60');
  });

  it('names months and dates with the Gregorian year', () => {
    expect(thaiMonthShort('2026-09', 'en')).toBe('Sep');
    expect(formatFullThaiDate('2026-09-05', 'en')).toBe('5 Sep 2026');
    expect(describeViewedMonth('2026-09', 'en')).toBe('Viewing Sep 2026');
  });

  it('keeps the Thai login message by default', () => {
    expect(loginRequiredMessage()).toBe('กรุณาเปิดหน้านี้จากแอป LINE อีกครั้ง');
  });

  it('describes HTTP failures in English', () => {
    expect(loginRequiredMessage('en')).toBe('Please open this page from the LINE app again.');
    expect(describeEditFailure(404, 'save', 'en')).toEqual({ message: "This entry isn't here anymore.", closeAndReload: true });
    expect(describeEditFailure(500, 'delete', 'en').message).toBe("Couldn't delete it. Try again.");
    expect(describeRestoreFailure(500, 'en')).toEqual({ message: "Couldn't undo it. Try again.", retryable: true });
    expect(describeExportFailure(429, 'en')).toBe("You're pressing Export too fast. Wait a moment and try again.");
    expect(describeBudgetFailure(404, 'en')).toBe("This category isn't here anymore.");
    expect(describeRecurringFailure(409, 'save', 'en')).toBe('You already have 50 recurring entries. Delete an old one first.');
  });

  it('shows default category names in English and keeps custom ones', () => {
    expect(categoryOptionLabel({ name: 'อาหาร', type: 'expense', hidden: true }, 'en')).toBe('Food (hidden)');
    expect(categoryOptionLabel({ name: 'ชานม', type: 'expense' }, 'en')).toBe('ชานม');
    expect(describeDeleteTarget({ ...expense(60), occurredOn: '2026-10-02' }, 'en')).toEqual({
      title: 'Delete this entry?',
      category: 'Food',
      amount: '-฿60',
      date: '02/10',
      note: '',
    });
  });

  it('sorts chart rows by the English name', () => {
    const summary = [
      { type: 'expense', category: 'อาหาร', total: 50 },
      { type: 'expense', category: 'เดินทาง', total: 50 },
      { type: 'expense', category: 'Apple', total: 50 },
    ];

    expect(chartRows(summary, 'expense', 'en').map((row) => row.category)).toEqual(['Apple', 'อาหาร', 'เดินทาง']);
  });

  it('finds entries by the English category name', () => {
    const items = [expense(60), expense(40, { categoryName: 'เดินทาง' })];

    expect(filterTransactions(items, { query: 'food' }, 'en')).toEqual([items[0]]);
    expect(filterTransactions(items, { query: 'อาหาร' }, 'en')).toEqual([items[0]]);
  });

  it('describes filter results', () => {
    expect(describeFilterResult([expense(60)], 500, true, 'en')).toBe('Found 1 of 500, net -฿60 (searched only the entries shown)');
    expect(describeFilterResult([], 20, false, 'en')).toBe('Found 0 of 20');
  });

  it('describes the trend and the month-over-month change', () => {
    const months = [
      { month: '2026-08', income: 20000, expense: 1000 },
      { month: '2026-09', income: 0, expense: 1250 },
    ];

    expect(trendBars(months, 'en')[0]).toMatchObject({ label: 'Aug', description: 'Aug income ฿20,000 expenses ฿1,000' });
    expect(describeExpenseComparison(months, 'en')).toEqual({ level: 'up', text: 'You spent 25% more than last month (+฿250)' });
  });

  it('builds budget and recurring rows in English', () => {
    expect(budgetRows([{ categoryId: 'c1', category: 'อาหาร', budget: 1000, spent: 250 }], 'en')[0].text).toBe('Spent ฿250 of ฿1,000 (25%)');
    expect(budgetRows([{ categoryId: 'c1', category: 'อาหาร', budget: null, spent: 0 }], 'en')[0].text).toBe('Spent ฿0 · no budget yet');
    const rule = { id: 'r1', type: 'expense', categoryId: 'c-food', amount: 300, note: '', dayOfMonth: 31, active: false };
    const [row] = recurringRows([rule], [{ id: 'c-food', name: 'อาหาร', type: 'expense' }], 'en');
    expect(row.title).toBe('Food');
    expect(row.text).toBe('Expense ฿300 · Every month on day 31 (shorter months use the last day) · Paused');
  });

  it('builds the profile view in English', () => {
    const view = profileView({ displayName: '', income: 0, expense: 0, balance: 0, entryCount: 1, firstDate: '2026-08-03' }, 'en');

    expect(view.name).toBe('User');
    expect(view.countText).toBe('1 entry');
    expect(view.sinceText).toBe('Logging since 3 Aug 2026');
    expect(profileView({ displayName: 'A', income: 0, expense: 0, balance: 0, entryCount: 2, firstDate: null }, 'en')).toMatchObject({
      countText: '2 entries',
      sinceText: 'No entries yet',
    });
  });
});

describe('formatDayLabel', () => {
  it('names today and yesterday, and shows the weekday for older days', () => {
    expect(formatDayLabel('2026-10-15', '2026-10-15', 'th')).toBe('วันนี้');
    expect(formatDayLabel('2026-10-14', '2026-10-15', 'th')).toBe('เมื่อวาน');
    expect(formatDayLabel('2026-10-02', '2026-10-15', 'th')).toBe('ศ. 2 ต.ค.');
    expect(formatDayLabel('2026-10-15', '2026-10-15', 'en')).toBe('Today');
    expect(formatDayLabel('2026-10-02', '2026-10-15', 'en')).toBe('Fri 2 Oct');
  });

  it('finds yesterday across a month boundary', () => {
    expect(formatDayLabel('2026-09-30', '2026-10-01', 'th')).toBe('เมื่อวาน');
  });
});

describe('formatRowAmount', () => {
  it('drops the baht word in Thai and keeps the currency sign in English', () => {
    expect(formatRowAmount({ type: 'expense', amount: 1200 }, 'th')).toBe('-1,200');
    expect(formatRowAmount({ type: 'income', amount: 60 }, 'en')).toBe('+฿60');
  });
});
