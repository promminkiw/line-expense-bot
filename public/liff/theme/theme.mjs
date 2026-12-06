// ธีมเก็บต่อเครื่องใน localStorage ไม่เก็บใน DB เพราะมีผลแค่หน้าเว็บ และต้องรู้ก่อนวาดหน้า ไม่ใช่หลังโหลด profile
// ตรรกะอ่านค่าต้องตรงกับ ../theme-boot.js ที่รันก่อน module นี้ (มีเทสต์ผูกไว้)
export const THEMES = ['system', 'light', 'dark'];
export const THEME_STORAGE_KEY = 'theme';
// แถบสถานะของเบราว์เซอร์: สว่างใช้สีแบรนด์เหมือนแถบหัว มืดใช้ --bg ของชุดมืด
export const THEME_COLORS = { light: '#1157c5', dark: '#0b1220' };
const DEFAULT_THEME = 'light';

export function readTheme(storage) {
  try {
    const value = storage?.getItem(THEME_STORAGE_KEY);
    return THEMES.includes(value) ? value : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

export function saveTheme(storage, theme) {
  try {
    storage?.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // บางเครื่องปิด storage ธีมยังเปลี่ยนได้ในหน้านี้ แค่ไม่จำข้ามการเปิดครั้งถัดไป
  }
}

export function resolveTheme(theme, prefersDark) {
  if (theme === 'system') return prefersDark ? 'dark' : 'light';
  return theme === 'dark' ? 'dark' : 'light';
}

export function applyTheme(doc, resolved) {
  doc.documentElement.dataset.theme = resolved;
  const meta = doc.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = THEME_COLORS[resolved];
}

export function startTheme({ doc, storage, media }) {
  let theme = readTheme(storage);
  const apply = () => applyTheme(doc, resolveTheme(theme, Boolean(media?.matches)));
  // ฟังตลอดแต่ apply เฉพาะตอนเลือก ตามเครื่อง เลือกสว่าง/มืดแล้วเครื่องสลับต้องไม่เปลี่ยน
  media?.addEventListener?.('change', () => {
    if (theme === 'system') apply();
  });
  apply();
  return {
    get: () => theme,
    set(next) {
      theme = THEMES.includes(next) ? next : DEFAULT_THEME;
      saveTheme(storage, theme);
      apply();
    },
  };
}
