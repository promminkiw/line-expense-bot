# ธีมมืดและไอคอนหมวดเพิ่ม Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** เลือกธีม ตามเครื่อง/สว่าง/มืด ได้ในแท็บ ฉัน และเพิ่มไอคอนหมวดจาก 36 เป็น 60 ตัว

**Architecture:** ธีมเก็บใน localStorage ต่อเครื่อง script คลาสสิกใน `<head>` ตั้ง `data-theme` บน `<html>` ก่อน CSS วาด ส่วน `tokens.css` มีชุดสีมืดใน `:root[data-theme="dark"]` ไอคอนเป็น `<symbol>` ใหม่ใน index.html และรายชื่อตรงกันทั้งฝั่งเว็บและ server

**Tech Stack:** HTML/CSS/ES modules (LIFF), Express, vitest + jsdom

**Spec:** docs/superpowers/specs/2026-12-06-theme-and-icons-design.md

## Global Constraints
- ค่าใน localStorage key `theme` เป็น `system` | `light` | `dark`; ค่าอื่นหรือไม่มีค่า = `light`
- `data-theme` บน `<html>` เป็น `light` หรือ `dark` เท่านั้น (system ถูกแปลงก่อนตั้ง)
- สีใน tokens.css ต้องเป็น `#rrggbb` (tokens.test.mjs parse แบบนี้)
- comment ภาษาไทย อธิบาย "ทำไม"; ไม่มี SQL ใหม่
- รัน `npm test -- --testTimeout=30000` และ `npm run lint` ก่อน commit

## Review Focus
- localStorage ใช้ไม่ได้ (โยน error ใน LIFF บางเครื่อง): ต้องได้ธีมสว่าง ไม่พังทั้งหน้า → Task 2 test `falls back to light when storage throws`
- เลือก ตามเครื่อง แล้วเครื่องสลับมืด/สว่างขณะเปิดหน้า: ธีมต้องตามทันที → Task 2 test `follows the device while system is chosen`
- เลือก สว่าง/มืด แล้วเครื่องสลับ: ต้องไม่เปลี่ยน → Task 2 test เดียวกัน
- ค่าเก่าเพี้ยนใน storage (เช่น `"blue"`): ถือเป็น สว่าง และ radio ติ๊ก สว่าง → Task 2 test `treats an unknown stored value as light`
- ไอคอนที่มีใน list แต่ไม่มี `<symbol>`: badge ว่างเปล่า → Task 4 test `has a symbol for every icon key`

---

### Task 1: ชุดสีมืดใน tokens.css

**Files:**
- Modify: `public/liff/tokens.css`
- Test: `public/liff/tokens.test.mjs`

**Interfaces:**
- Produces: selector `:root[data-theme="dark"]` ที่ทับทุกตัวแปรสีของ `:root`

- [ ] **Step 1: Write the failing tests** — parse block `:root[data-theme="dark"]` แยกจาก `:root` (light = block แรก)
  - `defines every light color in dark too`: `Object.keys(light)` ทุกตัวอยู่ใน `dark`
  - `passes the same text contrast in dark`: ทุกคู่ใน TEXT_PAIRS >= 4.5 กับ dark vars
  - คู่ 3:1 ที่มีอยู่ (ถ้ามี) ผ่านใน dark ด้วย
  - dark block มี `color-scheme: dark`
- [ ] **Step 2: Run** `npx vitest run public/liff/tokens.test.mjs` — FAIL (ไม่มี dark block)
- [ ] **Step 3: เพิ่ม dark block** พื้น `--bg` น้ำเงินเข้มเกือบดำ, `--surface` อ่อนกว่า bg เล็กน้อย, แบรนด์/chart สว่างขึ้นให้ผ่าน contrast บนพื้นมืด; `--cta` เหลืองคงเดิม
- [ ] **Step 4: Run** test เดิม — PASS
- [ ] **Step 5: Commit** `feat(liff): add a dark color set`

### Task 2: โมดูลธีม + script บูต

**Files:**
- Create: `public/liff/theme/theme.mjs`, `public/liff/theme/theme.test.mjs`, `public/liff/theme-boot.js`
- Modify: `public/liff/index.html` (head: `<script src="theme-boot.js"></script>` ก่อน tokens.css)

**Interfaces:**
- Produces (theme.mjs):
  - `THEMES = ['system', 'light', 'dark']`
  - `readTheme(storage): 'system'|'light'|'dark'` (โยน error/ค่าแปลก → `'light'`)
  - `saveTheme(storage, theme): void` (error เงียบ)
  - `resolveTheme(theme, prefersDark: boolean): 'light'|'dark'`
  - `applyTheme(doc, resolved): void` ตั้ง `doc.documentElement.dataset.theme` และ `meta[name="theme-color"]` content (`#1157c5` สว่าง, ค่า `--bg` ของ dark ตอนมืด)
  - `startTheme({ doc, storage, media }): { get(): theme, set(theme): void }` — apply ทันที, ฟัง `media` change เฉพาะตอนเลือก system
- theme-boot.js: IIFE ไม่ใช่ module อ่าน `localStorage.theme` + `matchMedia` ตั้ง `document.documentElement.dataset.theme` ใน try/catch (ตรรกะเดียวกับ readTheme/resolveTheme ย่อ)

- [ ] **Step 1: Write failing tests** ใน theme.test.mjs: `reads a saved theme`, `treats an unknown stored value as light`, `falls back to light when storage throws`, `resolves system by the device`, `follows the device while system is chosen` (fake media ที่ยิง change; ตอน light/dark ต้องไม่เปลี่ยน), `sets theme-color with the theme`; และ test บูต: โหลด theme-boot.js ด้วย `new Function` บน jsdom ที่ storage = dark → `dataset.theme === 'dark'`
- [ ] **Step 2: Run** `npx vitest run public/liff/theme` — FAIL
- [ ] **Step 3: Implement** ตาม Interfaces
- [ ] **Step 4: Run** — PASS
- [ ] **Step 5: Commit** `feat(liff): remember and apply the theme`

### Task 3: หน้าย่อยธีมในแท็บ ฉัน

**Files:**
- Modify: `public/liff/index.html` (แถว `#theme-open` ใต้แถวภาษา icon `#icon-moon` ใหม่, panel `#panel-theme` radiogroup `theme-system|light|dark` แบบ panel-language)
- Modify: `public/liff/app.mjs` (สร้าง `startTheme` ตอนโหลด module, `THEME_PAGE = mePage('panel-theme', 'web.settings.theme.title', themeOpen)`, ข้อความรองของแถว = ชื่อธีมปัจจุบัน, relabel ตอนเปลี่ยนภาษา)
- Modify: `public/liff/i18n/messages/th.mjs`, `en.mjs`
- Test: `public/liff/app.settings.dom.test.mjs`

**Interfaces:**
- Consumes: `startTheme`, `THEMES` จาก Task 2
- i18n keys: `web.settings.theme.title` (ธีม / Theme), `web.settings.theme.hint`, `web.settings.theme.system` (ตามเครื่อง / Match device), `.light` (สว่าง / Light), `.dark` (มืด / Dark)

- [ ] **Step 1: Write failing DOM tests**: `opens the theme page from the me tab` (แถวเปิดได้ทันที ไม่รอ API), `checks the saved theme`, `switches to dark and remembers it` (คลิก radio มืด → `html.dataset.theme === 'dark'`, localStorage `theme === 'dark'`, ข้อความรองแถว = มืด)
- [ ] **Step 2: Run** `npx vitest run public/liff/app.settings.dom.test.mjs` — FAIL
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run** test + `npx vitest run public/liff/i18n` (catalog th/en ครบคู่) — PASS
- [ ] **Step 5: Commit** `feat(liff): pick the theme on the me tab`

### Task 4: ไอคอนหมวดเพิ่ม 24 ตัว

**Files:**
- Modify: `public/liff/categories/category-icons.mjs`, `src/parser/categories.js` (CATEGORY_ICONS), `public/liff/index.html` (symbol), `public/liff/i18n/messages/th.mjs`, `en.mjs`
- Test: `public/liff/categories/*.test.mjs` หรือ `src/parser/categories.test.js` (เทสต์ที่ผูกสองรายการมีแล้ว)

**Interfaces:**
- keys ใหม่ (ลำดับวางใกล้กลุ่มเดิม): noodle, drink, alcohol, snack, delivery (กลุ่มอาหาร); motorbike, bus, train, parking (เดินทาง); repair, laundry (บ้าน); baby (ครอบครัว); book, movie, subscription (บันเทิง/การศึกษา); haircut (ความงาม); dental (สุขภาพ); loan, card, lottery, temple (การเงิน/ทำบุญ); invest, interest, refund (รายรับ)
- label ไทย: ก๋วยเตี๋ยว, เครื่องดื่ม, เหล้าเบียร์, ขนม, เดลิเวอรี, มอเตอร์ไซค์, รถโดยสาร, รถไฟฟ้า, ที่จอดรถ, ซ่อมแซม, ซักรีด, ลูก, หนังสือ, หนัง, สมาชิกรายเดือน, ตัดผม, ทำฟัน, ผ่อน/หนี้, บัตรเครดิต, ลอตเตอรี่, ทำบุญ, ลงทุน, ดอกเบี้ย, เงินคืน

- [ ] **Step 1: Write failing tests**: `offers 60 icons` (length 60 ทั้งสองฝั่ง และมี key ใหม่ทุกตัว), `has a symbol for every icon key` (อ่าน index.html หา `<symbol id="cat-KEY"` ครบ), i18n มี `web.categories.icon.KEY` ทั้งสองภาษา
- [ ] **Step 2: Run** — FAIL
- [ ] **Step 3: Implement** symbol เส้นแบบเดิม viewBox 24
- [ ] **Step 4: Run** test ทั้งหมด + lint — PASS; render ตารางไอคอนดูด้วย headless Chrome ทั้งสองธีม
- [ ] **Step 5: Commit** `feat(categories): offer 24 more category icons`

### Task 5: ไล่ดูโหมดมืดทุกแท็บ + เอกสาร

**Files:**
- Modify: `public/liff/style.css` (เฉพาะจุดที่ดูแล้วพังในโหมดมืด เช่น QR ต้องพื้นขาว), `SPEC.md` (ข้อ 32 ธีม, ข้อ 79 ไอคอน 60 ตัว), `work-memory/STATE.md`

- [ ] **Step 1:** render index.html ด้วย headless Chrome `data-theme="dark"` ที่ 375px ทุกแท็บ หา จุดที่สีไม่ใช่ token หรืออ่านไม่ออก
- [ ] **Step 2:** แก้ทีละจุดพร้อม style test ถ้าเป็นกฎที่ต้องคงไว้
- [ ] **Step 3:** อัปเดต SPEC และ STATE
- [ ] **Step 4:** `npm test -- --testTimeout=30000` และ `npm run lint` — ผ่านทั้งหมด
- [ ] **Step 5: Commit** `docs: describe the theme picker and new icons` แล้ว merge เข้า main และ push (ผู้ใช้อนุญาตแล้ว)
