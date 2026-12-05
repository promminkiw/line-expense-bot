# Today Card E2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** เปลี่ยนหน้าตาการ์ด "วันนี้ใช้ไป" เป็นแบบ E2: ส่วนหัวตัวเลข + แถบแบ่งท่อนตามรายการวันนี้ + รายการวันนี้ล่าสุด 3 รายการ + กล่องยอดเดือน 2 กล่อง

**Architecture:** server เพิ่ม `today.countedCategories` (ชื่อหมวดที่นับงบ หรือ null) ฝั่งเว็บสร้าง view model บริสุทธิ์จาก `today` + รายการของเดือนที่โหลดแล้ว แล้ว `daily-card.mjs` วาด DOM ใหม่ การคำนวณงบเดิมทั้งหมดไม่แตะ

**Tech Stack:** Node.js CommonJS, ES modules ใน `public/liff`, vitest + jsdom

**Spec:** `docs/superpowers/specs/2026-12-06-today-card-e2-design.md` (ต่อยอด `docs/superpowers/specs/2026-12-05-daily-budget-card-design.md`) ภาพอ้างอิง: แถว E2 ใน mockup `designs3.html` (หน้าตาตามที่อธิบายใน spec)

## Global Constraints

- ทำต่อบน branch `feat/daily-budget-card`
- คอมเมนต์ภาษาไทย อธิบาย "ทำไม"; test ก่อนโค้ด; รัน `npm test -- --testTimeout=30000` และ `npm run lint` ก่อน commit ทุก task
- test DOM เดิมใน `public/liff/app.today.dom.test.mjs` ที่ผูกกับหน้าตาเก่า (`#today-status`, `#today-card` เป็นปุ่มทั้งใบ, ข้อความ `#month-line`) แก้ได้เฉพาะส่วนที่ spec E2 เปลี่ยน พฤติกรรมเดิม (โหลดใหม่หลังลบ/บันทึกงบ, ข้ามเที่ยงคืน, แผ่นตั้งงบ) ต้องยังมี test ครอบ
- ข้อความใหม่ผ่าน `t(lang, key)` ครบทั้ง th/en ข้อความไทยตรงตัว: `ใช้ได้อีก`, `เกินงบวันนี้`, `งบเดือนนี้`, `หมดแล้ว`, `เกินงบเดือนไป {amount} บาท ตั้งงบต่อวันไว้คุมช่วงที่เหลือของเดือน`, `ยังไม่มีรายจ่ายวันนี้ พิมพ์ในแชตได้เลย เช่น "ข้าว 50"`, `ดูอีก {count} รายการของวันนี้`, `ไม่นับงบ`, `รับเดือนนี้`, `จ่ายเดือนนี้`
- ตัวเลขในแถวรายการ ด้านขวาของส่วนหัว และกล่องเดือน ไม่มีคำว่า บาท (ใช้ `formatNumber` จาก `public/liff/budgets/budgets-format.mjs` สำหรับไทย; อังกฤษใช้ `formatBaht` ตามแถวรายการเดิม) ยอดใหญ่ด้านซ้ายเป็นตัวเลข + หน่วย บาท ตัวเล็ก
- สีท่อนและ badge วน `--chart-1` ถึง `--chart-6` ตามลำดับรายการที่นับงบ รายการไม่นับงบใช้ `--track` / `--muted`
- เป้ากด ≥ 44px; ห้ามปุ่มซ้อนปุ่ม; สถานะเกินงบมีคำว่า เกินงบ กำกับเสมอ

## Review Focus

1. รายการวันนี้มีหมวดที่ไม่นับงบปนอยู่ (เช่น ค่าเช่า) ในโหมดอัตโนมัติ: ผลรวมท่อนในแถบต้องเท่ากับ `today.spent` และรายการนั้นยังแสดงเป็นสีเทาพร้อม "ไม่นับงบ" → test ใน Task 2
2. รายการวันนี้ถูกตัวกรอง/ค้นหาซ่อนจากรายการด้านล่าง แล้วกด "ดูอีก N รายการ": ต้องไม่เงียบ → ขยายรายการในการ์ดแทน → test ใน Task 3
3. แก้รายการจากแถวในการ์ดแล้วบันทึก: การ์ดและรายการต้องตรงกันหลังโหลดใหม่ → test ใน Task 3
4. รายรับของวันนี้ต้องไม่โผล่ในการ์ด (การ์ดนับรายจ่าย) และรายการลงวันที่อนาคตไม่นับ → test ใน Task 2
5. หมวดชื่อซ้ำกันระหว่างรายรับ/รายจ่าย: การจับคู่ `countedCategories` ต้องดูเฉพาะรายจ่าย → test ใน Task 2

---

### Task 1: server ส่งหมวดที่นับงบ

**Files:**
- Modify: `src/budgets/daily.js`, `src/budgets/daily.test.js`, `src/api/router.test.js` (toEqual ของ `today` ถ้ามี)

**Interfaces:**
- Produces: `computeToday(...)` คืน field เพิ่ม `countedCategories: string[] | null` — ชื่อหมวดที่มีงบ (เรียงตามชื่อ) เมื่อเป็นโหมดอัตโนมัติ (state `normal` source `auto` หรือ `exhausted`), `null` เมื่อโหมดตั้งเองหรือ state `none` (= นับทุกหมวด)

- [ ] **Step 1: test ที่ตก** ใน `daily.test.js`: ข้อมูลชุดแรกเดิม (อาหาร 6000, เดินทาง 1000, ช้อปปิ้ง null) → `countedCategories: ['อาหาร', 'เดินทาง'].sort()`; customLimit 500 → `null`; ไม่มีงบ → `null`; exhausted → `['อาหาร']`
- [ ] **Step 2: รันให้ตก** `npx vitest run src/budgets/daily.test.js`
- [ ] **Step 3: เพิ่ม field** ใน `computeToday` (ใช้ Set `counted` ที่มีอยู่)
- [ ] **Step 4: รันให้ผ่าน** แล้ว `npm test -- --testTimeout=30000` และ `npm run lint`
- [ ] **Step 5: Commit** `feat(budgets): report which categories count toward today's budget`

### Task 2: view model ของการ์ด E2

**Files:**
- Modify: `public/liff/budgets/daily-format.mjs`, `public/liff/budgets/daily-format.test.mjs`, `public/liff/i18n/messages/th.mjs`, `public/liff/i18n/messages/en.mjs`

**Interfaces:**
- Consumes: `today` จาก Task 1 (มี `countedCategories`), รายการเดือนจาก `GET /api/transactions` (`{ id, type, amount, note, occurredOn, categoryName, categoryId }` เรียงใหม่ไปเก่า)
- Produces:
  - `dailyCardView(today, summary, lang)` คืน field เดิมทั้งหมด (ห้ามลบ เพราะ ariaLabel ฯลฯ ยังใช้) **เพิ่ม** `rightLabel: string|null`, `rightValue: string|null`, `note: string|null`, `incomeText: string`, `expenseText: string`
    - normal ไม่เกิน: `rightLabel` = `ใช้ได้อีก`, `rightValue` = ยอดเหลือแบบไม่มี บาท; เกิน: `เกินงบวันนี้` + ยอดเกิน
    - exhausted: `rightLabel` = `งบเดือนนี้`, `rightValue` = `หมดแล้ว`, `note` = ข้อความ exhausted ใน Global Constraints (ไม่มีส่วน "เกินงบเดือนไป" เมื่อ monthOver = 0 ให้เหลือแค่ประโยคชวนตั้งงบ — ข้อความ th: `ตั้งงบต่อวันไว้คุมช่วงที่เหลือของเดือน`)
    - none: `rightLabel` / `rightValue` / `note` = null
    - `incomeText` / `expenseText` = ยอดรับ/จ่ายของเดือนแบบไม่มี บาท
  - `todayItemsView(transactions, today, lang) -> { segments, limitPct, rows, moreCount, hiddenIds, emptyText }`
    - รายการวันนี้ = `type === 'expense' && occurredOn === today.date` ตามลำดับที่ได้รับ
    - นับงบ = `today.countedCategories === null || today.countedCategories.includes(item.categoryName)`
    - `segments: [{ id, widthPct, colorIndex }]` เฉพาะรายการที่นับ; `colorIndex` = ลำดับในกลุ่มที่นับ % 6 (0–5); สเกล = max(ผลรวมที่นับ, `today.limit`) ; `limitPct` = `today.limit / สเกล * 100` หรือ null เมื่อ `today.limit` เป็น null (ไม่มีแถบ: `segments` = [])
    - `rows: [{ id, title, categoryName, amountText, colorIndex: number|null, counted: boolean }]` 3 รายการแรก; `title` = note ถ้าไม่ว่าง ไม่งั้นชื่อหมวดที่แปลแล้ว (`displayCategoryName` จาก `public/liff/i18n/names.mjs`); รายการไม่นับมี `colorIndex: null`
    - `moreCount` = จำนวนที่เกิน 3; `hiddenIds` = id ของรายการที่ไม่ได้แสดง
    - `emptyText` = ข้อความวันว่างเมื่อไม่มีรายการวันนี้ ไม่งั้น null

- [ ] **Step 1: test ที่ตก** อย่างน้อย:
  - `splits the bar by today's counted expenses`: today `{ date: '2026-10-15', state: 'normal', limit: 500, countedCategories: ['อาหาร', 'เดินทาง'], ... }`, รายการ อาหาร 140, กาแฟ(หมวด อาหาร) 60, แท็กซี่(เดินทาง) 120 วันที่ 2026-10-15 → widthPct 28/12/24, limitPct 100, colorIndex 0/1/2
  - `leaves uncounted categories out of the bar but lists them grey`: เพิ่ม ค่าเช่า (หมวด ที่พัก ไม่อยู่ใน countedCategories) 8000 → segments ไม่มี id นี้, rows ของมัน `counted: false, colorIndex: null`, ผลรวม widthPct ของ segments × สเกล = ยอดที่นับ
  - `ignores income, other days and future dates` (รายรับวันนี้, รายจ่ายเมื่อวาน, รายจ่าย 2026-10-20) → ไม่อยู่ใน rows
  - `does not treat an income category with the same name as counted` (รายรับหมวด อาหาร วันนี้) → ไม่อยู่ใน rows
  - `scales past the limit when over budget`: รวม 620 limit 500 → limitPct ≈ 80.65
  - `shows three rows and counts the rest`: 6 รายการ → rows 3, moreCount 3, hiddenIds 3 ตัวถัดไป
  - `has no bar without a limit`: state `exhausted`/`none` → segments [], limitPct null, rows ยังมี
  - `gives the empty-day text when nothing was spent today`
  - `dailyCardView` ฟิลด์ใหม่ทุกสถานะตามข้างบน (th) และ en ไม่ว่าง
- [ ] **Step 2: รันให้ตก** `npx vitest run public/liff/budgets/daily-format.test.mjs public/liff/i18n`
- [ ] **Step 3: เขียนโค้ดและคีย์ i18n** (`web.today.*` ใหม่ตาม Global Constraints ทั้ง th/en)
- [ ] **Step 4: รันให้ผ่าน** แล้ว full suite + lint
- [ ] **Step 5: Commit** `feat(liff): describe today's items for the E2 card`

### Task 3: วาดการ์ด E2 และการกด

**Files:**
- Modify: `public/liff/index.html` (แทน markup `#today-card` และ `#month-line` เดิม; ปุ่ม `#daily-auto` ใน `#daily-sheet`), `public/liff/budgets/daily-card.mjs`, `public/liff/app.mjs` (`els`, `render`, ตัวฟังคลิก), `public/liff/style.css`, `public/liff/style.test.mjs` (ถ้ามี test ของ `.today-*`)
- Test: `public/liff/app.today.dom.test.mjs`

**Interfaces:**
- Consumes: `dailyCardView`, `todayItemsView` จาก Task 2; `openEditor(item)` เดิมใน app.mjs; `dailySheet.open(today)` เดิม; `createCategoryBadge(doc, name, { icon, type })` จาก `public/liff/categories/categories.mjs`
- Produces (DOM):
  - `<section id="today-card" class="today-card" hidden>` ภายในมี `<button type="button" id="today-head" class="today-head">` (aria-label = `ariaLabel` เดิม) ซึ่งมี `#today-spent` (ตัวเลขใหญ่ วาดด้วย `showAmount` เดิม), `.today-right` (`#today-right-label`, `#today-right-value`), `.today-bar` (ท่อน `.today-seg` + `.today-limit`), `#today-foot` (ข้อความงบวันนี้เดิม)
  - `#today-note` (ข้อความ exhausted), `<ul id="today-items">` แต่ละ `li` มี `<button class="today-item" data-id>` (badge + ชื่อ + หมวด หรือ "ไม่นับงบ" + ยอด), `<button id="today-more" hidden>`, `<button id="today-action" class="today-action" hidden>` (ปุ่มเหลือง เปิดแผ่นตั้งงบ), `#today-empty`
  - `<div id="month-line" class="month-boxes" hidden>` มี `#month-income` และ `#month-expense` (ป้าย `รับเดือนนี้` / `จ่ายเดือนนี้` + ตัวเลข)
  - `renderDailyCard({ doc, els, today, summary, transactions, lang, badgeFor })` คืน boolean เหมือนเดิม; `badgeFor(name, type)` ส่งมาจาก app.mjs
- `#daily-auto`: เปลี่ยน class จาก `budget-remove` เป็น `daily-auto` (กรอบ `--primary` ตัวอักษร `--primary` พื้น `--surface`, สูง ≥ 44px)

- [ ] **Step 1: test ที่ตก** (อัปเดต test เดิมที่ผูกหน้าตาเก่า และเพิ่ม):
  - `shows spent, what is left and today's items`: today normal limit 500 spent 320 + รายการ 3 รายการวันที่ 2026-10-15 → `#today-right-label` = `ใช้ได้อีก`, `#today-right-value` = `180`, `.today-seg` 3 ท่อน, `.today-item` 3 ปุ่ม, `#today-more` ซ่อน, `#month-income` มี `25,000`
  - `marks over budget in words`: `#today-right-label` = `เกินงบวันนี้`, การ์ดมี class `over`
  - `opens the daily sheet from the head and the action button` (`#today-head` click และ `#today-action` click ใน state none)
  - `opens the editor from a today row`: คลิก `.today-item[data-id="t1"]` → dialog ตัวแก้ไขรายการเปิดพร้อมยอดของ t1
  - `refreshes the card after editing a today row` (บันทึกผ่านตัวแก้ไข → `/api/transactions` โหลดใหม่ และการ์ดวาดใหม่)
  - `scrolls to the first hidden row for "more"`: 5 รายการวันนี้ → `#today-more` = `ดูอีก 2 รายการของวันนี้`, คลิกแล้ว focus อยู่ที่ `.row-button` ของ `hiddenIds[0]` ในรายการด้านล่าง
  - `expands the card list when filters hide today's rows`: ใส่คำค้นที่ไม่ตรงรายการวันนี้ แล้วคลิก `#today-more` → `.today-item` ครบ 5 และ `#today-more` ซ่อน
  - `lists an uncounted row grey`: row มี class `off` และข้อความ `ไม่นับงบ`
  - `shows the empty-day text` และ `shows the exhausted note` ตามข้อความใน Global Constraints
  - test เดิมเรื่องโหลดใหม่หลังลบ/บันทึกงบ/ข้ามเที่ยงคืน/แผ่นตั้งงบ ยังผ่าน (ปรับ selector จาก `#today-card` click เป็น `#today-head`)
- [ ] **Step 2: รันให้ตก** `npx vitest run public/liff/app.today.dom.test.mjs`
- [ ] **Step 3: เขียน markup, CSS, `renderDailyCard` ใหม่ และเชื่อมใน app.mjs** (`#today-items` ใช้ event delegation หา item จาก `lastTransactions` ด้วย `data-id`; "ดูอีก" หาแถว `#list .row[data-id]` ถ้าเจอให้ `scrollIntoView` + focus `.row-button` ไม่เจอให้ขยายรายการในการ์ด) badge ใช้ `badgeFor` แล้วตั้ง `--cat-bg` เป็น `var(--chart-N)` และ `--cat-fg` เป็น `var(--on-primary)`; แถวไม่นับใช้ `--track`/`--muted`
- [ ] **Step 4: รันให้ผ่าน** full suite + lint
- [ ] **Step 5: Commit** `feat(liff): show today's items on the today card`

### Task 4: เอกสาร

**Files:** `SPEC.md` (ข้อ 3 แท็บรายการ: การ์ดวันนี้แบบ E2), `work-memory/STATE.md` (บรรทัด Next ของงานนี้), `work-memory/user-checks.md` (ข้อ 21 เพิ่มการดูรายการวันนี้ในการ์ด, กดแถวเพื่อแก้, ดูอีก N รายการ)

- [ ] **Step 1: อัปเดตเอกสาร** ตาม spec E2 (STATE ต้องยังไม่เกิน ~60 บรรทัด)
- [ ] **Step 2: รัน `npm test -- --testTimeout=30000` และ `npm run lint`**
- [ ] **Step 3: Commit** `docs: describe the E2 today card`
