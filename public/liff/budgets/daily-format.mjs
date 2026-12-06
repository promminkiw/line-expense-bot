import { t } from '../i18n/translate.mjs';
import { currentDate, formatBaht, summaryTotals } from '../format.mjs';
import { displayCategoryName } from '../i18n/names.mjs';
import { formatNumber } from './budgets-format.mjs';

export function plainAmount(value, lang) {
  return lang === 'th' ? formatNumber(value) : formatBaht(value, lang);
}

function percentOf(spent, limit) {
  // limit 0 หารไม่ได้ ถ้ายังไม่ใช้เลยถือว่า 0% แต่ถ้าใช้แล้วถือว่าเต็ม
  if (limit <= 0) return spent > 0 ? 100 : 0;
  return Math.min(100, Math.max(0, Math.round((spent / limit) * 100)));
}

export function dailyCardView(today, summary, lang) {
  const totals = summaryTotals(summary);
  const monthLineText = t(lang, 'web.today.monthLine', {
    income: formatBaht(totals.income, lang),
    expense: formatBaht(totals.expense, lang),
  });
  const spentText = formatBaht(today.spent, lang);

  let statusText = '';
  let tone = 'neutral';
  let percent = null;
  let footText = null;
  let actionText = null;

  if (today.state === 'normal') {
    const over = today.remaining < 0;
    statusText = over
      ? t(lang, 'web.today.over', { amount: formatBaht(-today.remaining, lang) })
      : t(lang, 'web.today.left', { amount: formatBaht(today.remaining, lang) });
    tone = over ? 'over' : 'ok';
    percent = percentOf(today.spent, today.limit);
    footText = t(lang, today.source === 'custom' ? 'web.today.footCustom' : 'web.today.footAuto', {
      amount: formatBaht(today.limit, lang),
    });
  } else if (today.state === 'exhausted') {
    statusText = t(lang, 'web.today.exhausted');
    if (today.monthOver > 0) {
      footText = t(lang, 'web.today.monthOver', { amount: formatBaht(today.monthOver, lang) });
    }
    actionText = t(lang, 'web.today.setCustom');
  } else {
    actionText = t(lang, 'web.today.set');
  }

  // อ่านเป็นประโยคเดียวให้ screen reader ไม่ต้องไล่อ่านทีละบรรทัด
  const ariaLabel = [
    `${t(lang, 'web.today.spent')} ${spentText}`,
    statusText,
    footText,
    t(lang, 'web.today.tapToSet'),
  ]
    .filter(Boolean)
    .join(', ');

  // ตัวเลขที่ไม่มีหน่วย: ไทยใช้ formatNumber อังกฤษใช้ formatBaht ตามแถวรายการเดิม
  let rightLabel = null;
  let rightValue = null;
  let note = null;
  if (today.state === 'normal') {
    const over = today.remaining < 0;
    rightLabel = t(lang, over ? 'web.today.overLabel' : 'web.today.leftLabel');
    rightValue = plainAmount(Math.abs(today.remaining), lang);
  } else if (today.state === 'exhausted') {
    rightLabel = t(lang, 'web.today.monthBudget');
    rightValue = t(lang, 'web.today.monthDone');
    note =
      today.monthOver > 0
        ? t(lang, 'web.today.exhaustedNote', { amount: plainAmount(today.monthOver, lang) })
        : t(lang, 'web.today.exhaustedHint');
  }

  return {
    spentText,
    statusText,
    tone,
    percent,
    footText,
    actionText,
    monthLineText,
    ariaLabel,
    rightLabel,
    rightValue,
    note,
    incomeText: plainAmount(totals.income, lang),
    expenseText: plainAmount(totals.expense, lang),
  };
}

const MAX_ROWS = 3;
const COLOR_COUNT = 6;

// maxRows ใช้ตอนผู้ใช้กดขยายรายการในการ์ด
export function todayItemsView(transactions, today, lang, maxRows = MAX_ROWS) {
  // ต้องเช็ก type ด้วย เพราะหมวดรายรับอาจชื่อซ้ำกับหมวดรายจ่ายที่นับงบ
  const todays = transactions.filter((tx) => tx.type === 'expense' && tx.occurredOn === today.date);
  const isCounted = (tx) => today.countedCategories == null || today.countedCategories.includes(tx.categoryName);

  const counted = todays.filter(isCounted);
  const colorById = new Map(counted.map((tx, i) => [tx.id, i % COLOR_COUNT]));

  let segments = [];
  let limitPct = null;
  if (today.limit != null) {
    const total = counted.reduce((sum, tx) => sum + tx.amount, 0);
    // สเกลเป็นยอดที่นับเท่านั้น รายการไม่นับงบไม่ควรดันแถบให้สั้นลง
    const scale = Math.max(total, today.limit);
    segments = counted.map((tx) => ({
      id: tx.id,
      widthPct: scale > 0 ? (tx.amount / scale) * 100 : 0,
      colorIndex: colorById.get(tx.id),
    }));
    limitPct = scale > 0 ? (today.limit / scale) * 100 : 100;
  }

  const rows = todays.slice(0, maxRows).map((tx) => {
    const categoryName = displayCategoryName(lang, tx.type, tx.categoryName);
    return {
      id: tx.id,
      title: tx.note ? tx.note : categoryName,
      categoryName,
      amountText: plainAmount(tx.amount, lang),
      colorIndex: colorById.has(tx.id) ? colorById.get(tx.id) : null,
      counted: colorById.has(tx.id),
    };
  });
  const hidden = todays.slice(maxRows);

  return {
    segments,
    limitPct,
    rows,
    moreCount: hidden.length,
    hiddenIds: hidden.map((tx) => tx.id),
    emptyText: todays.length === 0 ? t(lang, 'web.today.empty') : null,
  };
}

export function isTodayStale(today, now) {
  return today != null && today.date !== currentDate(now);
}
