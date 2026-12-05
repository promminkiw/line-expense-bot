# STATE
Updated: 2026-12-06 (ล่าสุด: ปรับการ์ดวันนี้เป็นแบบ E2 บน branch feat/daily-budget-card)
Goal: รอผู้ใช้ลองข้อ 6-21 แล้วเลือกงานถัดไป

กติกา: ทั้งไฟล์ไม่เกินประมาณ 60 บรรทัด, รายการละไม่เกิน 2 บรรทัด (รายละเอียดชี้ไปที่ไฟล์แผนหรือ commit), Done เก็บแค่ 5 รายการล่าสุด, งานที่ merge แล้วย้ายไป work-memory/archive/ และแผนไป docs/superpowers/plans/archive/ (ของเก่า: archive/STATE-2026-09-to-10.md)

## รอผู้ใช้ทำ (ตอบตามนี้เมื่อผู้ใช้ถามว่าทำถึงไหน)
รายละเอียดเต็มของข้อ 6-21, รายการที่ยืนยันแล้ว และข้อมูลทดสอบในบัญชีผู้ใช้ อยู่ที่ work-memory/user-checks.md (เลขข้อตรงกัน):
0. หลัง refactor (67d562f): ส่งข้อความสั้นๆ ใน LINE ดูว่าบอทยังตอบปกติ
6. ปุ่ม วิธีใช้งาน, เสียงเฮีย, หน้าย่อยแท็บ ฉัน; 7. ปุ่มย้อนกลับของเครื่องบน Android/iOS จริง (ไม่ต้องรีบ)
8. งบเฟส 1 หน้างบและดูทั้งหมด; 9. งบเฟส 2 แผ่นแก้งบ; 10. งบเฟส 3 แก้หลายหมวด; 11. แท็บออม ดีไซน์ A; 12. animation 10 ข้อ
13. ช่องเดือนบนมือถือจริงขึ้นภาษาไทยไหม; 14. Flex ใหม่ทุกการ์ดในแอป LINE; 15. จัดโฟลเดอร์ (ngrok, LINE, Render deploy)
16. เปิดเว็บค้างข้ามเที่ยงคืนสิ้นเดือน; 17. สรุปรายเดือน (การ์ดวันที่ 1, History cron-job.org); 18. NLU intents 7 ข้อความ
19. heading ของ dialog และแผ่นที่แก้ใน PR #8; 20. i18n ลองสองภาษาใน LINE หลัง Render deploy
21. การ์ดวันนี้ในแท็บรายการ: รัน 028 ก่อน แล้วดูทุกสถานะ ตั้ง/ล้างงบต่อวัน และเปิดค้างข้ามเที่ยงคืน
    รวมรายการของวันนี้บนการ์ด (แตะแก้/ลบ, ดูอีก N รายการ, focus กลับที่การ์ด)

## Next
- [ ] การ์ดวันนี้ใช้ไป/ใช้ได้อีก + ดีไซน์ E2 มีรายการวันนี้ (2026-12-06, branch feat/daily-budget-card รอ merge) npm test 3338 ผ่าน
    ผู้ใช้ต้องรัน supabase/028_daily_budget.sql ก่อน deploy; spec docs/superpowers/specs/2026-12-06-today-card-e2-design.md (ต่อจาก 2026-12-05-daily-budget-card-design.md)
- [ ] แท็บรายการ: ชิปตัวกรอง + การ์ดรายวัน + ปรับตามรีวิว UI (2026-11-29, branch feat/list-filter-menu push แล้ว 4f08d81 ยังไม่เปิด PR)
    npm test 3254/3254 lint ผ่าน รอผู้ใช้ลองในแอป LINE; PR #12 (บันทึกผลสแกน SonarQube) เปิดอยู่ CI ผ่าน รอผู้ใช้ตัดสินเรื่อง merge
- [ ] SonarQube follow-up เล็กๆ และ gate WARN ที่ยอมรับ: ท้ายแผน plans/archive/2026-11-21-sonarqube-minors.md
- [ ] NLU intents: รอผู้ใช้ลองข้อ 18; ผล eval และความเสี่ยงที่ยอมรับ ท้ายแผน plans/archive/2026-11-08-nlu-intents.md
- [ ] หน้าแก้งบหลายหมวดบอกเดือน (554bc7f push แล้ว): รอผู้ใช้ดูในแอป LINE ว่าขึ้น งบเดือน MM/YYYY ตรงกับเดือนที่เลือก
- [ ] สรุปรายเดือน ความเสี่ยงที่ยอมรับ (resume ตอน follow, แยกคนที่ไม่ follow ไม่ได้): ท้ายแผน plans/archive/2026-10-30-monthly-summary.md
- [ ] การ์ดต้อนรับตอนเพิ่มเพื่อน (carousel 4 ใบ มาสคอต): ดีไซน์รอบแรก https://claude.ai/artifact/FxKG9Xn4Qw4v6qPB9LcZPe (2026-10-31)
    รอผู้ใช้ปรับดีไซน์ ยังไม่วางแผนโค้ด; มาสคอตมีแค่ 192px ถ้าทำรูปจริงควรมีไฟล์ใหญ่กว่า
- [ ] แผนต่อไปที่ยังไม่ได้เขียน: แยก public/liff/app.mjs และ src/chat/bot.test.js เป็นไฟล์ย่อยตามฟีเจอร์ (ลด token ตอนอ่าน)
    และความเสถียร/ความปลอดภัย (ท้ายแผน plans/archive/2026-10-25-code-organization.md)
- [ ] P3 ที่เหลือใน work-memory/p3-audit.md: ข้อ 2, 8, 10, 12
- [ ] ปักไว้จากรีวิวท้ายสุด: restoreDeleted ไม่มี finally รอบ refresh ถ้า refresh โยน error แถบ กำลังกู้คืน... ค้าง; h1 มีกรอบเหลืองเมื่อใช้ keyboard (style.css)
- [ ] LIFF ต่อยอด: แบนเนอร์ยังบอกลองใหม่หลังแถบเลิกทำหมดเวลา, focus ตอนเลิกทำล้มเหลว, contrast ของ focus ring บนแถบเข้ม
    .nowrap spans อาจไม่จำเป็นแล้ว, เลื่อนกลับบนสุดตอนลองใหม่ในแท็บที่ไม่ใช่เดือน
- [ ] เทสต์ต่อยอด: ลบจากตัวแก้ไขตอบ 404/500 ตอนมีแถบ, เทสต์ 409 ตรวจว่ามี POST, เทสต์ network ล่ม
    setItem โยน error, คำใบ้ตอนตัวกรองไม่เหลือแถว
- [ ] รอผู้ใช้ตัดสิน (งบ): เก็บข้อความ "งบมีผลตั้งแต่เดือน… (ไม่กระทบเดือนก่อนหน้า)" ไว้หน้าหลักไหม (แผนถอดออก เหลือในแผ่นแก้งบเฟส 2)

## ตัดสินแล้ว ไม่ทำ
ย้ายไป `work-memory/LEARNED.md` หัวข้อ "ตัดสินแล้ว ไม่ทำ" (เปิดดูก่อนเสนองานใหม่ที่อาจซ้ำกับที่ตัดสินไปแล้ว)

## Done
- [x] i18n ไทย/อังกฤษ (2026-11-22, PR #10 merge เป็น 594e3f9): users.language (027), คำสั่ง ภาษา, ชุดแปลเดียว public/liff/i18n/messages, SPEC ข้อ 16
    npm test 3238/3238 lint และ CI ผ่าน; nlu-eval 54/54; แผน plans/archive/2026-11-21-i18n.md
- [x] SonarQube 61 issue + coverage (2026-11-21, PR #8 merge เป็น 592579c): issue เปิด 0, A/A/A, Quality Gate OK (coverage ทั้งโปรเจกต์ 92.7%)
    แผน plans/archive/2026-11-21-sonarqube-{fixes,leftovers,minors}.md
- [x] NLU intents + นิพจน์ยอด (2026-11-08, merge 63c0fbb): Claude ตอบ intent ในครั้งเดียว ยอดคำนวณในโค้ด (amount-expression.js ไม่ใช้ eval)
    แผน plans/archive/2026-11-08-nlu-intents.md
- [x] Nielsen UX (2026-11-04, merge feat/nielsen-ux): ปัดลบพร้อมเลิกทำ, ข้อความเฮีย, loading animation, คอมมาในช่องยอด; แผน plans/archive/2026-11-04-nielsen-ux.md
- [x] สรุปรายเดือน (2026-10-31, merge 58c6d97): push วันที่ 1 08:00 endpoint /internal/notifications/monthly; SQL 026; SPEC ข้อ 15
    แผน plans/archive/2026-10-30-monthly-summary.md

## Blocked
- คำตอบของบอทส่งออกไปที่ LINE API โดยตรง ไม่ผ่าน ngrok จึงต้องให้ผู้ใช้ยืนยันจากแอป LINE เอง

## Learned
ย้ายไป `work-memory/LEARNED.md` (หัวข้อ: LINE และ LIFF, Supabase และ Postgres, Express, Claude SDK, การออกแบบ, เทสต์, เครื่องมือและ workflow, ตัดสินแล้ว ไม่ทำ) เปิดอ่านเฉพาะหัวข้อที่เกี่ยวกับงาน
