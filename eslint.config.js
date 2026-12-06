const js = require('@eslint/js');
const globals = require('globals');

module.exports = [
  { ignores: ['node_modules/**', 'work-memory/**', '.superpowers/**', 'docs/**', 'public/liff/vendor/**', 'coverage/**', '.scannerwork/**'] },
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: { sourceType: 'commonjs', globals: { ...globals.node } },
  },
  {
    // ไฟล์เทสต์ .js ใช้ import แบบ ESM (vitest จัดการให้)
    files: ['**/*.test.js'],
    languageOptions: { sourceType: 'module', globals: { ...globals.node } },
  },
  {
    // script บูตธีมรันแบบ script ธรรมดาในเบราว์เซอร์ ไม่ใช่ CommonJS ของ server
    files: ['public/**/*.js'],
    languageOptions: { sourceType: 'script', globals: { ...globals.browser } },
  },
  {
    files: ['public/**/*.mjs'],
    languageOptions: { sourceType: 'module', globals: { ...globals.browser, liff: 'readonly' } },
  },
  {
    files: ['**/*.test.mjs'],
    languageOptions: { sourceType: 'module', globals: { ...globals.browser, ...globals.node } },
  },
];
