import { dailyCardView, todayItemsView } from './daily-format.mjs';
import { t } from '../i18n/translate.mjs';

// สีท่อนกับ badge ต้องหยิบจาก token ชุดเดียวกัน ท่อนสีไหนก็ตรงกับ badge แถวนั้น
const chartVar = (index) => `var(--chart-${index + 1})`;

function renderBar({ doc, els, items }) {
  els.segs.replaceChildren(
    ...items.segments.map((segment) => {
      const seg = doc.createElement('span');
      seg.className = 'today-seg';
      seg.style.width = `${segment.widthPct}%`;
      seg.style.background = chartVar(segment.colorIndex);
      return seg;
    })
  );
  els.limit.hidden = items.limitPct === null;
  if (items.limitPct !== null) els.limit.style.left = `${items.limitPct}%`;
}

function renderRow({ doc, row, rawName, badgeFor }) {
  const li = doc.createElement('li');
  const button = doc.createElement('button');
  button.type = 'button';
  button.className = row.counted ? 'today-item' : 'today-item off';
  button.dataset.id = row.id;
  const badge = badgeFor(rawName, 'expense');
  // แถวนอกงบเป็นสีเทา ให้ดูออกว่าไม่อยู่ในแถบ
  badge.style.setProperty('--cat-bg', row.counted ? chartVar(row.colorIndex) : 'var(--track)');
  badge.style.setProperty('--cat-fg', row.counted ? 'var(--on-primary)' : 'var(--muted)');
  const text = doc.createElement('span');
  text.className = 'today-item-text';
  const title = doc.createElement('span');
  title.className = 'today-item-title';
  title.textContent = row.title;
  const sub = doc.createElement('span');
  sub.className = 'today-item-sub';
  sub.textContent = row.counted ? row.categoryName : t(row.lang, 'web.today.uncounted');
  text.append(title, sub);
  const amount = doc.createElement('span');
  amount.className = 'today-item-amount';
  amount.textContent = row.amountText;
  button.append(badge, text, amount);
  li.append(button);
  return li;
}

// today เป็น null = ไม่ใช่เดือนปัจจุบัน หรือยังไม่มีข้อมูลงบ จึงปล่อยให้การ์ดยอดรวมเดือนทำงานต่อ
// expanded = ผู้ใช้กด "ดูอีก" แต่ไม่มีแถวในรายการด้านล่างให้เลื่อนไป จึงโชว์ทุกแถวในการ์ดแทน
export function renderDailyCard({ doc = document, els, today, summary, transactions = [], lang, badgeFor, expanded = false }) {
  if (!today) {
    els.card.hidden = true;
    els.monthLine.hidden = true;
    return false;
  }
  const view = dailyCardView(today, summary, lang);
  const items = todayItemsView(transactions, today, lang);
  els.card.hidden = false;
  els.card.classList.toggle('over', view.tone === 'over');
  els.card.classList.toggle('ok', view.tone === 'ok');
  els.head.setAttribute('aria-label', view.ariaLabel);

  els.rightLabel.textContent = view.rightLabel ?? '';
  els.rightValue.textContent = view.rightValue ?? '';
  els.right.hidden = view.rightLabel === null;

  els.bar.hidden = view.percent === null;
  renderBar({ doc, els, items });

  els.foot.hidden = !view.footText || today.state !== 'normal';
  els.footText.textContent = today.state === 'normal' ? view.footText : '';
  els.note.hidden = !view.note;
  els.note.textContent = view.note ?? '';

  // badge หาไอคอนจากชื่อหมวดจริงใน DB ไม่ใช่ชื่อที่แปลแล้ว
  const rawNames = new Map(transactions.map((tx) => [tx.id, tx.categoryName]));
  const rowsAll = expanded ? todayItemsView(transactions, today, lang, Infinity).rows : items.rows;
  els.items.replaceChildren(...rowsAll.map((row) => renderRow({ doc, row: { ...row, lang }, rawName: rawNames.get(row.id), badgeFor })));
  els.empty.hidden = !items.emptyText;
  els.empty.textContent = items.emptyText ?? '';
  const showMore = !expanded && items.moreCount > 0;
  els.more.hidden = !showMore;
  // ลูกศรเป็นแค่ตัวตกแต่ง ซ่อนจาก screen reader ไม่ให้อ่านเป็นสัญลักษณ์
  if (showMore) {
    const arrow = doc.createElement('span');
    arrow.setAttribute('aria-hidden', 'true');
    arrow.textContent = '›';
    els.more.replaceChildren(`${t(lang, 'web.today.more', { count: items.moreCount })} `, arrow);
  } else {
    els.more.textContent = '';
  }
  // เก็บ id ที่ถูกซ่อนทั้งหมด เพราะตัวแรกอาจไม่อยู่ในรายการด้านล่าง (ถูกตัวกรองซ่อน)
  els.more.dataset.hiddenIds = JSON.stringify(items.hiddenIds ?? []);

  els.action.hidden = !view.actionText;
  els.action.textContent = view.actionText ?? '';
  els.monthLine.hidden = false;
  els.monthIncome.textContent = view.incomeText;
  els.monthExpense.textContent = view.expenseText;
  // ยอดที่ใช้ไปให้ผู้เรียกวาดเองผ่าน showAmount เพื่อนับขึ้นแบบเดียวกับการ์ดเดิม
  return true;
}
