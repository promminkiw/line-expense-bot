-- รันใน Supabase SQL Editor ต่อจาก 027 ก่อน push โค้ดการ์ดงบรายวัน รันซ้ำได้

-- null คือไม่ได้ตั้งงบรายวันเอง ระบบจะคำนวณจากงบหมวดแทน
alter table public.users add column if not exists daily_budget numeric(12, 2);
alter table public.users drop constraint if exists users_daily_budget_check;
alter table public.users add constraint users_daily_budget_check check (daily_budget is null or daily_budget > 0);
