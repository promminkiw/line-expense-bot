// รันแบบ script ธรรมดาใน <head> ก่อน CSS วาด ผู้ใช้โหมดมืดจะได้ไม่เห็นหน้าสว่างวาบระหว่างรอ module
// ต้องให้ผลตรงกับ readTheme/resolveTheme ใน theme/theme.mjs (มีเทสต์ผูกไว้)
(function (win, doc) {
  var theme = 'light';
  try {
    var saved = win.localStorage.getItem('theme');
    if (saved === 'dark') theme = 'dark';
    if (saved === 'system' && win.matchMedia && win.matchMedia('(prefers-color-scheme: dark)').matches) theme = 'dark';
  } catch {
    theme = 'light';
  }
  doc.documentElement.dataset.theme = theme;
})(window, document);
