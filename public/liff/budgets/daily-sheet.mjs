import { parseBudgetAmount } from './budget-edit.mjs';
import { describeBudgetFailure, formatBaht } from '../format.mjs';
import { revealError } from '../ui/reveal.mjs';
import { t } from '../i18n/translate.mjs';
import { getLang } from '../i18n/current.mjs';

// onSave(dailyBudget) คืน { ok, status } ให้แผ่นแสดง error เอง ไม่ throw
export function createDailySheet({ els, onSave, onSaved }) {
  let busy = false;

  function clearError() {
    els.error.hidden = true;
    els.amount.removeAttribute('aria-invalid');
  }

  function showError(message) {
    els.error.textContent = message;
    els.error.hidden = false;
    els.amount.setAttribute('aria-invalid', 'true');
    revealError(els.error);
  }

  function setBusy(next) {
    busy = next;
    for (const control of [els.save, els.auto, els.cancel, els.amount]) control.disabled = next;
  }

  async function submit(value) {
    if (busy) return;
    setBusy(true);
    clearError();
    let result;
    try {
      result = await onSave(value);
    } finally {
      setBusy(false);
    }
    if (result.ok) {
      // ปิดก่อนโหลดการ์ดใหม่ ไม่งั้น modal ที่ยังเปิดทำให้คืน focus ให้การ์ดไม่ได้
      els.dialog.close();
      await onSaved();
      return;
    }
    showError(describeBudgetFailure(result.status, getLang()));
  }

  function open(today) {
    const lang = getLang();
    const custom = today.source === 'custom';
    els.title.textContent = t(lang, 'web.today.sheetTitle');
    // โหมดอัตโนมัติเว้นช่องว่างไว้ เพื่อให้ผู้ใช้เห็นว่ายังไม่ได้ตั้งเอง
    els.amount.value = custom ? String(today.limit) : '';
    els.hint.hidden = today.autoLimit == null;
    els.hint.textContent = today.autoLimit == null ? '' : t(lang, 'web.today.autoValue', { amount: formatBaht(today.autoLimit, lang) });
    els.auto.hidden = !custom;
    clearError();
    setBusy(false);
    els.dialog.showModal();
  }

  els.form.addEventListener('submit', (event) => {
    event.preventDefault();
    const amount = parseBudgetAmount(els.amount.value);
    if (amount === null) {
      showError(describeBudgetFailure(400, getLang()));
      return;
    }
    void submit(amount);
  });
  els.amount.addEventListener('input', clearError);
  els.auto.addEventListener('click', () => void submit(null));
  els.cancel.addEventListener('click', () => els.dialog.close());
  // กัน Esc ปิดแผ่นระหว่างรอ request ไม่งั้นผลลัพธ์จะไม่มีที่แสดง
  els.dialog.addEventListener('cancel', (event) => {
    if (busy) event.preventDefault();
  });

  return { open };
}
