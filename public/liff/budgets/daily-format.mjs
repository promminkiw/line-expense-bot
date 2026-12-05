import { t } from '../i18n/translate.mjs';
import { currentDate, formatBaht, summaryTotals } from '../format.mjs';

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

  return { spentText, statusText, tone, percent, footText, actionText, monthLineText, ariaLabel };
}

export function isTodayStale(today, now) {
  return today != null && today.date !== currentDate(now);
}
