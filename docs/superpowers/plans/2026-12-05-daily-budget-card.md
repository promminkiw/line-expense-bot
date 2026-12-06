# Daily Budget Card Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** การ์ดบนสุดของแท็บ รายการ (เฉพาะเดือนปัจจุบัน) บอก วันนี้ใช้ไป / ใช้ได้อีก เทียบงบต่อวันที่คำนวณจากงบรายเดือนหรือที่ผู้ใช้ตั้งเอง

**Architecture:** ฟังก์ชันบริสุทธิ์ `src/budgets/daily.js` คำนวณก้อน `today` จากผล RPC เดิม (`budget_status`, `summarize_transactions`) และ `users.daily_budget`; `GET /api/transactions` แนบก้อนนี้เฉพาะเดือนปัจจุบัน (เวลาไทย) หน้าเว็บแสดงการ์ดใหม่เมื่อ `today` ไม่เป็น null และใช้การ์ดเดิมเมื่อเป็น null ค่าที่ตั้งเองเก็บใน `users.daily_budget` ผ่าน `PATCH /api/settings` เดิม

**Tech Stack:** Node.js CommonJS + Express, Supabase (Postgres RPC), ES modules ใน `public/liff`, vitest + jsdom

**Spec:** `docs/superpowers/specs/2026-12-05-daily-budget-card-design.md`

## Global Constraints

- branch ใหม่ `feat/daily-budget-card` แตกจาก `feat/list-filter-menu` (การ์ดรายวันและชิปตัวกรองอยู่ใน branch นั้น ยังไม่ merge)
- คอมเมนต์ในโค้ดภาษาไทย อธิบาย "ทำไม" ศัพท์เทคนิคคงเป็นอังกฤษ
- test ก่อนโค้ด (CLAUDE.md); รัน `npm test -- --testTimeout=30000` และ `npm run lint` ก่อน commit ทุก task
- ห้ามแก้ test เดิมเพื่อให้ผ่าน ยกเว้น test ที่เทียบ response ของ `GET /api/transactions` แบบ `toEqual` ซึ่งต้องเพิ่ม field `today` ตาม spec
- เงินคิดเป็นสตางค์ (จำนวนเต็ม) ก่อนหาร/ลบ แล้วแปลงกลับเป็นบาท 2 ตำแหน่ง
- "วันนี้" ฝั่ง server ใช้ `toBangkokDateString(now())` จาก `src/utils/date.js` และ `now` ที่ inject เข้า `createApiRouter` อยู่แล้ว
- ข้อความบนเว็บทุกจุดผ่าน `t(lang, key)` และมีครบทั้ง `public/liff/i18n/messages/th.mjs` และ `en.mjs` (ภาษาอังกฤษเลือกถ้อยคำเองได้)
- ข้อความไทยตาม spec ตรงตัว: `วันนี้ใช้ไป`, `ใช้ได้อีก {amount}`, `เกินงบวันนี้ {amount}`, `งบวันนี้ {amount} · นับเฉพาะหมวดที่ตั้งงบ`, `งบต่อวันที่ตั้งเอง {amount}`, `งบเดือนนี้หมดแล้ว`, `เกินงบเดือนไป {amount}`, `ตั้งงบต่อวัน`, `ตั้งงบต่อวันเอง`, `เดือนนี้ รับ {income} · จ่าย {expense}`, `ค่าอัตโนมัติวันนี้ {amount}`, `ใช้ค่าอัตโนมัติ`
- งบที่ตั้งเอง: > 0, ไม่เกิน 10,000,000, ไม่เกิน 2 ตำแหน่ง (กติกา `isValidAmount` เดิม) หรือ `null` = กลับไปใช้ค่าอัตโนมัติ

## Review Focus

1. วันที่ 1 ของเดือน: ไม่มี "ก่อนวันนี้" ต้องไม่เรียก RPC ด้วยช่วงวันที่กลับหัว และ `spentBefore` = 0 → test ใน Task 2
2. ยอดเหลือในเดือนบวกแต่น้อยจนหารแล้วปัดเป็น 0 (เช่นเหลือ 0.05 บาท 10 วัน): state ยังเป็น `normal` limit 0 แถบต้องไม่หารด้วย 0 → test ใน Task 1 และ Task 4
3. รายการลงวันที่ในอนาคตของเดือนนี้ต้องไม่ถูกนับใน `spent` และ `spentBefore` → test ใน Task 2 (ช่วงวันที่ที่ส่งให้ RPC)
4. หมวดที่ซ่อนแต่มีงบ ยังนับในโหมดอัตโนมัติ และหมวดชื่อเดียวกันฝั่งรายรับต้องไม่ถูกนับ (summary จับคู่ด้วยชื่อ + `type === 'expense'`) → test ใน Task 1
5. เปิดหน้าค้างข้ามเที่ยงคืนในเดือนเดียวกันแล้วกลับมา: การ์ดต้องโหลดใหม่ แต่ไม่โหลดขณะ dialog เปิดอยู่ → test ใน Task 5

---

### Task 1: ฟังก์ชันคำนวณงบวันนี้

**Files:**
- Create: `src/budgets/daily.js`
- Test: `src/budgets/daily.test.js`

**Interfaces:**
- Produces: `computeToday({ date, budgets, before, todayRows, customLimit }) -> Today`
  - `date`: `'YYYY-MM-DD'` (วันนี้เวลาไทย)
  - `budgets`: ผลของ `repository.getBudgetStatus` (`[{ categoryId, category, budget: number|null, spent }]`)
  - `before`, `todayRows`: ผลของ `repository.summarizeTransactions` (`[{ type, category, total, entryCount }]`)
  - `customLimit`: `number | null`
  - `Today = { date, state: 'normal'|'exhausted'|'none', source: 'auto'|'custom', spent, limit, remaining, autoLimit, daysLeft, monthOver }` (ตัวเลขเป็นบาท 2 ตำแหน่ง หรือ null)

- [ ] **Step 1: เขียน test ที่ตก** ใน `src/budgets/daily.test.js` อย่างน้อย:
  - `auto mode splits what is left of the budgeted categories over the days left`: date `2026-12-05` (31 วัน → daysLeft 27), budgets อาหาร 6000 + เดินทาง 1000 + ช้อปปิ้ง null, before อาหาร 1200 + เดินทาง 300 + ช้อปปิ้ง 9000, todayRows อาหาร 320 + ช้อปปิ้ง 500 → `{ state: 'normal', source: 'auto', spent: 320, limit: 203.7, remaining: -116.3, autoLimit: 203.7, daysLeft: 27, monthOver: null }` ((7000−1500)/27 = 203.70)
  - `ignores income rows that share a category name`: before มี `{ type: 'income', category: 'อาหาร', total: 999 }` ไม่เปลี่ยนผล
  - `custom limit counts every expense category`: customLimit 500 กับข้อมูลชุดแรก → `{ state: 'normal', source: 'custom', spent: 820, limit: 500, remaining: -320, autoLimit: 203.7 }`
  - `reports exhausted when the month budget is used up before today`: budgets อาหาร 6000, before อาหาร 6500, todayRows อาหาร 60 → `{ state: 'exhausted', limit: null, remaining: null, autoLimit: null, monthOver: 500, spent: 60 }`
  - `reports exhausted with monthOver 0 when spent exactly the budget`
  - `reports none when no category has a budget and no custom limit` → `{ state: 'none', limit: null, remaining: null, autoLimit: null, spent: <ทุกหมวดรายจ่ายวันนี้> }`
  - `custom limit wins over exhausted and none`: customLimit 300 กับกรณี exhausted → state `normal`, source `custom`, autoLimit null
  - `last day of the month has daysLeft 1` (date `2026-02-28`)
  - `rounds a tiny remainder to limit 0 but stays normal`: budget 10, before 9.97, date `2026-12-22` (daysLeft 10, เหลือ 3 สตางค์ ÷ 10 ปัดเป็น 0) → `{ state: 'normal', limit: 0, remaining: -spent }`

- [ ] **Step 2: รัน test ให้ตก** — `npx vitest run src/budgets/daily.test.js` ต้อง FAIL เพราะ module ไม่มี

- [ ] **Step 3: เขียน `computeToday`** ใน `src/budgets/daily.js` (CommonJS `module.exports = { computeToday }`)
  หมวดที่นับ (auto) = ชื่อหมวดจาก `budgets` ที่ `budget !== null`; รวมยอดด้วยการจับคู่ `row.type === 'expense' && counted.has(row.category)`; คิดเป็นสตางค์ด้วย `Math.round(x * 100)`; limit = `Math.max(0, Math.round((budgetSatang − beforeSatang) / daysLeft))` เมื่อ budgetSatang > beforeSatang ไม่งั้นเป็น exhausted; `spent` ในโหมด custom/none รวมทุกแถว expense

- [ ] **Step 4: รัน test ให้ผ่าน** — คำสั่งเดิม ต้อง PASS ทุกข้อ

- [ ] **Step 5: Commit** — `git add src/budgets/daily.js src/budgets/daily.test.js && git commit -m "feat(budgets): compute today's spending against a daily budget"`

### Task 2: migration, settings และ API

**Files:**
- Create: `supabase/028_daily_budget.sql`
- Modify: `supabase/schema.sql` (ตาราง users), `src/notifications/settings.js`, `src/api/validate.js` (`validateSettingsUpdate`), `src/api/router.js` (`GET /transactions`)
- Test: `src/notifications/settings.test.js` (สร้างถ้ายังไม่มี), `src/api/validate.test.js`, `src/api/router.test.js`

**Interfaces:**
- Consumes: `computeToday` จาก Task 1
- Produces:
  - `GET /api/settings` และ `PATCH /api/settings` คืน `dailyBudget: number | null` เพิ่มจาก field เดิม
  - `PATCH /api/settings` รับ `{ dailyBudget: number | null }`
  - `GET /api/transactions?month=` คืน `today: Today | null` เพิ่ม (`Today` ตาม Task 1)

- [ ] **Step 1: เขียน migration** `supabase/028_daily_budget.sql` รันซ้ำได้แบบเดียวกับ `027_user_language.sql`: `add column if not exists daily_budget numeric(12,2)`, drop/add constraint `users_daily_budget_check check (daily_budget is null or daily_budget > 0)` คอมเมนต์บรรทัดแรกบอกว่ารันใน Supabase SQL Editor ต่อจาก 027 ก่อน push โค้ด; เพิ่มคอลัมน์เดียวกันใน `supabase/schema.sql`

- [ ] **Step 2: เขียน test ที่ตก**
  - settings: `toNotificationSettings({ daily_budget: '450.50', ... })` ได้ `dailyBudget: 450.5`; แถวไม่มีค่า → `dailyBudget: null`; `toSettingsColumns({ dailyBudget: null })` → `{ daily_budget: null }`; `SETTINGS_COLUMNS` มี `daily_budget`
  - validate: `{ dailyBudget: 300 }` ok; `{ dailyBudget: null }` ok value `{ dailyBudget: null }`; ปฏิเสธ `0`, `-5`, `10000000.01`, `1.005`, `'300'` ด้วย error `Invalid dailyBudget`
  - router `GET /api/transactions`:
    - `adds today for the current Bangkok month`: now `2026-09-30T03:00Z`, month `2026-09` → เรียก `summarizeTransactions('user-1', '2026-09-01', '2026-09-29')` และ `('user-1', '2026-09-30', '2026-09-30')` และ `getBudgetStatus('user-1', '2026-09')`, response มี `today.date === '2026-09-30'` และ `today.daysLeft === 1`
    - `skips the before-today query on the first day`: now `2026-09-01T03:00Z` → ไม่มีการเรียก summarize ที่ `to` น้อยกว่า `from`
    - `returns today null for other months`: month `2026-08` → `today: null` และไม่เรียก `getBudgetStatus`
    - `uses the saved daily budget`: mock `getNotificationSettings` คืน `dailyBudget: 500` → `today.source === 'custom'`
  - อัปเดต `toEqual` เดิมของ `GET /api/transactions` (router.test.js ราวบรรทัด 949) ให้มี `today`
  - router `PATCH /api/settings` `{ dailyBudget: null }` ส่ง `{ dailyBudget: null }` ให้ `updateNotificationSettings`

- [ ] **Step 3: รัน test ให้ตก** — `npx vitest run src/api src/notifications` ต้อง FAIL ตามข้อที่เพิ่ม

- [ ] **Step 4: เขียนโค้ด**
  - `settings.js`: `DAILY_BUDGET_COLUMN = 'daily_budget'` อยู่ใน `SETTINGS_COLUMNS` และ map ทั้งสองทาง (แปลง numeric string เป็น number)
  - `validate.js`: รับ `dailyBudget` เมื่อเป็น `null` หรือผ่าน `isValidAmount`
  - `router.js`: เมื่อ `req.query.month === toBangkokDateString(now()).slice(0, 7)` ให้ดึง `getBudgetStatus`, summarize ก่อนวันนี้ (ข้ามเมื่อวันนี้เป็นวันที่ 1 ใช้ `[]`), summarize วันนี้ และ `getNotificationSettings` ใน `Promise.all` เดียวกับ query เดิม แล้วส่งให้ `computeToday`; เดือนอื่น `today: null`

- [ ] **Step 5: รัน test ทั้งหมดให้ผ่าน** — `npm test -- --testTimeout=30000` และ `npm run lint` ผ่าน

- [ ] **Step 6: Commit** — `git add supabase/028_daily_budget.sql supabase/schema.sql src/notifications src/api && git commit -m "feat(api): return today's budget with the current month's transactions"`

### Task 3: ข้อความแสดงผลของการ์ด (ฝั่งเว็บ ไม่แตะ DOM)

**Files:**
- Create: `public/liff/budgets/daily-format.mjs`
- Modify: `public/liff/i18n/messages/th.mjs`, `public/liff/i18n/messages/en.mjs` (คีย์ `web.today.*`)
- Test: `public/liff/budgets/daily-format.test.mjs`

**Interfaces:**
- Consumes: `Today` จาก Task 2, `summaryTotals(summary)` และ `formatBaht` จาก `public/liff/format.mjs`
- Produces:
  - `dailyCardView(today, summary, lang) -> { spentText, statusText, tone: 'ok'|'over'|'neutral', percent: number|null, footText: string|null, actionText: string|null, monthLineText, ariaLabel }`
  - `isTodayStale(today, now: Date) -> boolean` (true เมื่อ `today` ไม่ null และ `today.date !== currentDate(now)`)

- [ ] **Step 1: เขียน test ที่ตก** อย่างน้อย:
  - normal auto ไม่เกิน (spent 320, limit 500, remaining 180): statusText `ใช้ได้อีก 180` tone `ok` percent 64 footText `งบวันนี้ 500 · นับเฉพาะหมวดที่ตั้งงบ` actionText null
  - normal เกิน (remaining −120): statusText `เกินงบวันนี้ 120` tone `over` percent 100 (แถบไม่เกิน 100)
  - custom: footText `งบต่อวันที่ตั้งเอง 500`
  - limit 0 spent 0 → percent 0; limit 0 spent 10 → percent 100 tone `over`
  - exhausted monthOver 500: statusText `งบเดือนนี้หมดแล้ว` + บรรทัด `เกินงบเดือนไป 500` (ใน footText) tone `neutral` percent null actionText `ตั้งงบต่อวันเอง`; monthOver 0 → footText null
  - none: statusText ว่าง percent null actionText `ตั้งงบต่อวัน`
  - monthLineText จาก summary ของ harness: `เดือนนี้ รับ 25,000 · จ่าย 100` (ใช้รูปแบบตัวเลขเดียวกับ `formatBaht`)
  - ariaLabel เป็นประโยคเดียวที่มียอดใช้ไปและสถานะ เช่นมีคำว่า `วันนี้ใช้ไป` และ `ใช้ได้อีก` และลงท้ายด้วยคำชวนแตะตั้งงบ
  - `isTodayStale`: today.date `2026-10-15` กับ now `2026-10-15T16:59:00Z` → false, `2026-10-15T17:00:00Z` → true, today null → false
  - ภาษาอังกฤษ: คีย์ครบ (test parity ของ i18n ที่มีอยู่ต้องผ่าน)

- [ ] **Step 2: รัน test ให้ตก** — `npx vitest run public/liff/budgets/daily-format.test.mjs`

- [ ] **Step 3: เขียน `dailyCardView` และ `isTodayStale`** ใน `daily-format.mjs` และเพิ่มคีย์ `web.today.*` ทั้งสองภาษา (ข้อความไทยตาม Global Constraints)

- [ ] **Step 4: รัน test ให้ผ่าน** — คำสั่งเดิม และ `npx vitest run public/liff/i18n`

- [ ] **Step 5: Commit** — `git commit -m "feat(liff): describe today's budget for the list card"`

### Task 4: การ์ดวันนี้ในแท็บรายการ

**Files:**
- Modify: `public/liff/index.html` (ใต้ `#list-head-skeleton` ก่อน `#totals`), `public/liff/style.css`, `public/liff/app.mjs` (`render`, `loadMonth`)
- Create: `public/liff/budgets/daily-card.mjs`
- Test: `public/liff/app.today.dom.test.mjs` (ใช้ `dom-harness.mjs`), `public/liff/style.test.mjs` ถ้าเพิ่มสี

**Interfaces:**
- Consumes: `dailyCardView` จาก Task 3
- Produces:
  - DOM: `<button type="button" id="today-card" class="today-card" hidden>` ภายในมี `#today-spent`, `#today-status`, `.today-bar > .today-bar-fill` (aria-hidden), `#today-foot`, `#today-action`; และ `<p id="month-line" class="month-line" hidden>`
  - `renderDailyCard({ doc, els, today, summary, lang })` ใน `daily-card.mjs`: today null → ซ่อนการ์ดใหม่และ `#month-line` แล้วคืน false; ไม่ null → แสดงและคืน true
  - `app.mjs` `render()`: เรียก `renderDailyCard` ก่อน ถ้าคืน true ให้ `els.totals.hidden = true` ไม่งั้นทำแบบเดิม; `loadMonth({ reset: true })` ซ่อนการ์ดใหม่และ month-line พร้อม `#totals`; เก็บ `lastToday` สำหรับ Task 5

- [ ] **Step 1: เขียน DOM test ที่ตก** ใน `app.today.dom.test.mjs` (override `/api/transactions` ด้วย RESPONSES เดิม + `today`):
  - `shows today's card instead of the month totals for the current month`: `#today-card` เห็น, `#totals` ซ่อน, `#today-spent` มี `320`, `#today-status` = `ใช้ได้อีก 180`, `#month-line` = `เดือนนี้ รับ 25,000 · จ่าย 100`
  - `keeps the month totals card when today is null` (RESPONSES เดิม) → `#today-card` ซ่อน, `#totals` เห็น
  - `marks the card over budget in words, not only colour`: remaining −120 → การ์ดมี class `over` และข้อความ `เกินงบวันนี้ 120`
  - `shows the exhausted state without a bar`: `.today-bar` ซ่อน, `#today-action` = `ตั้งงบต่อวันเอง`
  - `refreshes the card after a row is deleted` (ใช้ `deleteFirstRow`): fetch `/api/transactions` ครั้งที่สองคืน today ใหม่ และการ์ดแสดงค่าใหม่
  - `the card has an accessible name` = ariaLabel จาก Task 3
  - `refreshes the card after a budget is saved`: บันทึกงบจากแผ่นแก้งบ (และหน้าแก้หลายหมวด) แล้ว `/api/transactions` ถูกโหลดใหม่ เพราะงบเปลี่ยนสูตรอัตโนมัติ

- [ ] **Step 2: รัน test ให้ตก** — `npx vitest run public/liff/app.today.dom.test.mjs`

- [ ] **Step 3: เขียน markup, `renderDailyCard`, เชื่อม `render`/`loadMonth` และ CSS**
  การ์ดใช้ token สีเดิมใน `tokens.css` (เกิน = สีแดงของรายจ่าย), เป้ากด ≥ 44px, ไม่มี animation ใหม่นอกจากที่ `prefers-reduced-motion` ปิดได้; ตัวเลขใช้ `showAmount` เดิมเพื่อ count-up แบบเดียวกับการ์ดเดิม; หลังบันทึกงบสำเร็จ (แผ่นแก้งบและแก้หลายหมวด) เรียก `loadMonth()` แทนการโหลดแค่งบ

- [ ] **Step 4: รัน test ทั้งหมดให้ผ่าน** — `npm test -- --testTimeout=30000` และ `npm run lint` (DOM test เดิมของ `#totals` ต้องผ่านโดยไม่แก้ เพราะ harness ไม่ส่ง `today`)

- [ ] **Step 5: Commit** — `git commit -m "feat(liff): show today's spending card on the list tab"`

### Task 5: แผ่นตั้งงบต่อวัน และโหลดใหม่ข้ามเที่ยงคืน

**Files:**
- Create: `public/liff/budgets/daily-sheet.mjs`
- Modify: `public/liff/index.html` (dialog ใหม่ ข้าง `#budget-sheet`), `public/liff/app.mjs` (เปิดแผ่นจาก `#today-card`, ตัวฟัง `visibilitychange` และ `close`), `public/liff/style.css`
- Test: `public/liff/app.today.dom.test.mjs`

**Interfaces:**
- Consumes: `Today` (`autoLimit`, `source`, `limit`), `api.updateSettings(body)`, `parseBudgetAmount` จาก `budgets/budget-edit.mjs`, `describeBudgetFailure` จาก `format.mjs`, `revealError` จาก `ui/reveal.mjs`, `isTodayStale` จาก Task 3
- Produces:
  - DOM: `<dialog id="daily-sheet" class="sheet">` มี `h2#daily-title` (`งบต่อวัน`), `input#daily-amount` (`type="text" inputmode="decimal"`), `p#daily-hint`, `p#daily-error role="alert" hidden`, `button#daily-save`, `button#daily-auto`, ปุ่มปิด `#daily-cancel`
  - `createDailySheet({ doc, els, onSave })` → `{ open(today) }`; `onSave(dailyBudget: number|null) -> Promise`

- [ ] **Step 1: เขียน DOM test ที่ตก**:
  - `opens the daily sheet from the card with the auto hint`: คลิก `#today-card` → dialog เปิด, `#daily-hint` = `ค่าอัตโนมัติวันนี้ 500`, `#daily-auto` ซ่อน (source auto), ช่องว่าง
  - `saves a typed amount with commas`: พิมพ์ `1,200` กด `#daily-save` → `PATCH /api/settings` body `{ dailyBudget: 1200 }`, dialog ปิด, `/api/transactions` ถูกโหลดใหม่
  - `goes back to the automatic budget`: today source custom limit 300 → ช่องมี `300`, `#daily-auto` เห็น, กดแล้วส่ง `{ dailyBudget: null }`
  - `rejects an invalid amount without calling the API`: `0` และ `abc` → `#daily-error` เห็น, ไม่มี PATCH
  - `shows the failure and keeps the sheet open when saving fails`: PATCH ตอบ `{ status: 500 }` → `#daily-error` เห็น dialog ยังเปิด ค่ายังอยู่
  - `reloads the list after midnight when the page comes back`: boot ที่ `2026-10-15T05:00Z` (today.date `2026-10-15`), ตั้งเวลา `2026-10-15T17:30Z`, ยิง `visibilitychange` (visible) → `/api/transactions?month=2026-10` ถูกโหลดอีกครั้ง
  - `waits for the open sheet to close before the midnight reload`: เปิด `#daily-sheet` ค้างแล้วข้ามเที่ยงคืน → ยังไม่โหลด, ปิด dialog แล้วจึงโหลด

- [ ] **Step 2: รัน test ให้ตก** — `npx vitest run public/liff/app.today.dom.test.mjs`

- [ ] **Step 3: เขียน `daily-sheet.mjs` และเชื่อมใน `app.mjs`**
  แยกเงื่อนไข `canSwitch` เดิมของ `monthRollover` เป็นฟังก์ชัน `canReloadNow()` ใช้ร่วมกัน; ในตัวฟัง `visibilitychange`/`close` ถ้า `monthRollover.check()` คืน false และ `canReloadNow() && isTodayStale(lastToday, new Date())` ให้ `void loadMonth()`; บันทึกสำเร็จ → ปิดแผ่นแล้ว `await loadMonth()`

- [ ] **Step 4: รัน test ทั้งหมดให้ผ่าน** — `npm test -- --testTimeout=30000` และ `npm run lint`

- [ ] **Step 5: Commit** — `git commit -m "feat(liff): let users set or clear their daily budget"`

### Task 6: เอกสาร

**Files:**
- Modify: `SPEC.md` (ข้อ 3 แท็บรายการ, ข้อ 5 งบประมาณ, หัวข้อ Database users เพิ่ม daily_budget และ `028`), `work-memory/STATE.md`, `work-memory/user-checks.md`

- [ ] **Step 1: อัปเดต SPEC** ให้ตรงกับ spec: การ์ดวันนี้ (สามสถานะ, บรรทัดเดือนนี้, เดือนอื่นใช้การ์ดเดิม), สูตรอัตโนมัติ, งบที่ตั้งเอง, API `today` และ `dailyBudget`
- [ ] **Step 2: อัปเดต STATE** ตามกติกาในไฟล์ (≤ 2 บรรทัด): Next = งานนี้รอ merge และ "ผู้ใช้ต้องรัน `supabase/028_daily_budget.sql` ก่อน deploy"; เพิ่มข้อ 21 ใน "รอผู้ใช้ทำ" และรายละเอียดใน `user-checks.md`: ดูการ์ดในแอป LINE ทั้ง 3 สถานะ, ตั้ง/ล้างงบต่อวัน, เปิดค้างข้ามเที่ยงคืน
- [ ] **Step 3: รัน `npm test -- --testTimeout=30000` และ `npm run lint` ผ่าน**
- [ ] **Step 4: Commit** — `git add SPEC.md work-memory && git commit -m "docs: describe the daily budget card"`
