// คิดเป็นสตางค์ (จำนวนเต็ม) ก่อนหาร/ลบ เพื่อเลี่ยงเศษทศนิยมของ float
const toSatang = (baht) => Math.round(Number(baht) * 100);
const toBaht = (satang) => satang / 100;

function sumExpense(rows, include) {
  return rows
    .filter((row) => row.type === 'expense' && include(row.category))
    .reduce((sum, row) => sum + toSatang(row.total), 0);
}

function daysLeftInMonth(date) {
  const [year, month, day] = date.split('-').map(Number);
  // วันที่ 0 ของเดือนถัดไป = วันสุดท้ายของเดือนนี้
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return lastDay - day + 1;
}

function computeToday({ date, budgets, before, todayRows, customLimit }) {
  const daysLeft = daysLeftInMonth(date);
  const counted = new Set(budgets.filter((b) => b.budget !== null).map((b) => b.category));
  const isCounted = (category) => counted.has(category);

  const budgetSatang = budgets
    .filter((b) => b.budget !== null)
    .reduce((sum, b) => sum + toSatang(b.budget), 0);
  const beforeSatang = sumExpense(before, isCounted);

  let autoLimitSatang = null;
  let monthOver = null;
  if (counted.size > 0) {
    if (budgetSatang > beforeSatang) {
      autoLimitSatang = Math.max(0, Math.round((budgetSatang - beforeSatang) / daysLeft));
    } else {
      monthOver = toBaht(beforeSatang - budgetSatang);
    }
  }

  const hasCustom = customLimit !== null && customLimit !== undefined;
  // โหมด auto (รวมกรณีงบเดือนหมดแล้ว) นับเฉพาะหมวดที่มีงบ แต่ custom/none นับทุกหมวดรายจ่าย
  const autoActive = !hasCustom && counted.size > 0;
  const spentSatang = autoActive ? sumExpense(todayRows, isCounted) : sumExpense(todayRows, () => true);

  let state = 'normal';
  let limitSatang = null;
  if (hasCustom) limitSatang = toSatang(customLimit);
  else if (autoLimitSatang !== null) limitSatang = autoLimitSatang;
  else state = counted.size > 0 ? 'exhausted' : 'none';

  return {
    date,
    state,
    source: hasCustom ? 'custom' : 'auto',
    spent: toBaht(spentSatang),
    limit: limitSatang === null ? null : toBaht(limitSatang),
    remaining: limitSatang === null ? null : toBaht(limitSatang - spentSatang),
    autoLimit: autoLimitSatang === null ? null : toBaht(autoLimitSatang),
    daysLeft,
    monthOver: hasCustom ? null : monthOver,
    // ส่งเป็นชื่อหมวด เพราะแถว summarize อ้างอิงด้วยชื่อ; null = นับทุกหมวด (web ใช้ทำสีจางหมวดที่ไม่นับ)
    countedCategories: autoActive ? [...counted].sort() : null,
  };
}

module.exports = { computeToday };
