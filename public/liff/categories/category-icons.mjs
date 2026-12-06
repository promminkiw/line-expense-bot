import { t } from '../i18n/translate.mjs';

// ลำดับคือลำดับในตารางเลือกไอคอน ต้องตรงกับ CATEGORY_ICONS ใน src/parser/categories.js (มีเทสต์ผูกไว้)
const ICON_KEYS = [
  'food',
  'coffee',
  'noodle',
  'drink',
  'alcohol',
  'snack',
  'delivery',
  'grocery',
  'shopping',
  'clothes',
  'beauty',
  'haircut',
  'pet',
  'gift',
  'bill',
  'home',
  'repair',
  'laundry',
  'electric',
  'water',
  'internet',
  'phone',
  'subscription',
  'insurance',
  'tax',
  'loan',
  'card',
  'transport',
  'car',
  'motorbike',
  'bus',
  'train',
  'fuel',
  'parking',
  'travel',
  'health',
  'medicine',
  'dental',
  'fitness',
  'family',
  'baby',
  'fun',
  'movie',
  'game',
  'music',
  'book',
  'education',
  'lottery',
  'donation',
  'temple',
  'receipt',
  'other',
  'salary',
  'side',
  'savings',
  'invest',
  'interest',
  'bonus',
  'sale',
  'refund',
];

export function categoryIconLabel(lang, key) {
  return t(lang, `web.categories.icon.${key}`);
}

// label ไทยคงไว้ให้ที่เดิมที่อ่าน CATEGORY_ICONS ส่วนหน้าเว็บอ่านตามภาษาด้วย categoryIconLabel
export const CATEGORY_ICONS = ICON_KEYS.map((key) => ({ key, label: categoryIconLabel('th', key) }));

export const CATEGORY_ICON_KEYS = CATEGORY_ICONS.map((icon) => icon.key);
