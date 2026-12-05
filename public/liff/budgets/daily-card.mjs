import { dailyCardView } from './daily-format.mjs';

// today เป็น null = ไม่ใช่เดือนปัจจุบัน หรือยังไม่มีข้อมูลงบ จึงปล่อยให้การ์ดยอดรวมเดือนทำงานต่อ
export function renderDailyCard({ els, today, summary, lang }) {
  if (!today) {
    els.card.hidden = true;
    els.monthLine.hidden = true;
    return false;
  }
  const view = dailyCardView(today, summary, lang);
  els.card.hidden = false;
  els.card.classList.toggle('over', view.tone === 'over');
  els.card.classList.toggle('ok', view.tone === 'ok');
  els.card.setAttribute('aria-label', view.ariaLabel);
  els.status.textContent = view.statusText;
  els.bar.hidden = view.percent === null;
  els.barFill.style.width = `${view.percent ?? 0}%`;
  els.foot.hidden = !view.footText;
  els.foot.textContent = view.footText ?? '';
  els.action.hidden = !view.actionText;
  els.action.textContent = view.actionText ?? '';
  els.monthLine.hidden = false;
  els.monthLine.textContent = view.monthLineText;
  // ยอดที่ใช้ไปให้ผู้เรียกวาดเองผ่าน showAmount เพื่อนับขึ้นแบบเดียวกับการ์ดเดิม
  return true;
}
