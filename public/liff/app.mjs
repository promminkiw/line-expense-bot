import { createApi, ApiError, REQUEST_TIMEOUT_MS, NGROK_SKIP_WARNING_HEADERS } from './api.mjs';
import {
  formatBaht,
  formatRowAmount,
  formatDayLabel,
  currentDate,
  describeDeleteTarget,
  currentMonth,
  describeViewedMonth,
  groupByDate,
  formatDayNet,
  summaryTotals,
  chartRows,
  chartSegments,
  hasChartData,
  describeExportFailure,
  groupCategoryOptions,
  categoryOptionLabel,
  describeEditFailure,
  createLatestGuard,
  profileView,
  profilePictureUrl,
  formatMonthLabel,
  recurringRows,
  describeRecurringFailure,
  shouldCloseRecurringEditor,
  filterTransactions,
  trendBars,
  describeExpenseComparison,
  isFilterActive,
  describeFilterResult,
  loginRequiredMessage,
  describeRestoreFailure,
  parseAmountText,
} from './format.mjs';
import { createFriendsPanel } from './friends/friends-panel.mjs';
import { createSettingsPanel, createLanguagePicker } from './settings/settings-panel.mjs';
import { createCategoriesPanel } from './categories/categories-panel.mjs';
import { createWalletsPanel } from './wallets/wallets-panel.mjs';
import { walletOptions, sortWallets, hasSeveralWallets } from './wallets/wallets-format.mjs';
import { createBillsPanel } from './bills/bills-panel.mjs';
import { createBillForm } from './bills/bill-form.mjs';
import { createGoalsPanel } from './goals/goals-panel.mjs';
import { createBannerSetter } from './ui/banner.mjs';
import { createUndoBar } from './ui/undo-bar.mjs';
import { DEFAULT_TAB, TABS, createTabController } from './ui/tabs.mjs';
import { categoryStyle, createCategoryBadge } from './categories/categories.mjs';
import { isBillsPageLink, parseBillLink, parseEditLink, parseFriendLink, parseListLink, parseTabLink } from './deep-link.mjs';
import { createMonthRollover } from './month-rollover.mjs';
import { createSwipeTracker } from './ui/swipe.mjs';
import { createSkeletonRows, createSkeletonBlocks, createLoadingIndicator } from './ui/skeleton.mjs';
import { animateNumber, replayClass, playBars } from './ui/motion.mjs';
import { installRipple } from './ui/ripple.mjs';
import { createEmptyState } from './ui/empty-state.mjs';
import { revealError } from './ui/reveal.mjs';
import { createBudgetsPanel } from './budgets/budgets-panel.mjs';
import { createBudgetsAllPanel } from './budgets/budgets-all-panel.mjs';
import { createBudgetSheet } from './budgets/budget-sheet.mjs';
import { renderDailyCard } from './budgets/daily-card.mjs';
import { createDailySheet } from './budgets/daily-sheet.mjs';
import { isTodayStale, plainAmount } from './budgets/daily-format.mjs';
import { createBudgetBulkPanel } from './budgets/budget-bulk-panel.mjs';
import { applyTranslations } from './i18n/dom.mjs';
import { DEFAULT_LANGUAGE, SUPPORTED_LANGUAGES, languageFromTag, t } from './i18n/translate.mjs';
import { getLang, setLang } from './i18n/current.mjs';
import { displayCategoryName, displayWalletName } from './i18n/names.mjs';
import { THEMES, startTheme } from './theme/theme.mjs';

const LANGUAGE_KEY = 'lang';

// storage ใช้ไม่ได้ก็แค่รอภาษาจาก server เหมือนเปิดครั้งแรก
function readCachedLanguage() {
  try {
    const value = localStorage.getItem(LANGUAGE_KEY);
    return SUPPORTED_LANGUAGES.includes(value) ? value : null;
  } catch {
    return null;
  }
}

function rememberLanguage(language) {
  try {
    localStorage.setItem(LANGUAGE_KEY, language);
  } catch {
    // ปิด storage ไว้ รอบหน้าจะแวบภาษาไทยก่อนได้คำตอบจาก server
  }
}

// apply ตั้งแต่ตอนโหลด module ก่อนรอ LIFF และเครือข่าย ผู้ใช้อังกฤษจะได้ไม่เห็นภาษาไทยแวบ
// เก็บใน current.mjs เพื่อให้ format.mjs และ ui/* อ่านภาษาเดียวกันตอน render
setLang(applyTranslations(document, readCachedLanguage() ?? DEFAULT_LANGUAGE));

// แถวภาษาในแท็บ ฉัน บอกภาษาปัจจุบันเป็นข้อความรอง (ชื่อภาษามาจากชุดแปลเดียวกับตัวเลือก)
function renderLanguageRow() {
  document.getElementById('language-open-sub').textContent = t(getLang(), `common.language.${getLang()}`);
}
renderLanguageRow();

// เข้าถึง localStorage เองก็โยน error ได้ในบางเครื่อง ธีมจึงรับ storage ที่เป็น null ได้
function themeStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

const theme = startTheme({
  doc: document,
  storage: themeStorage(),
  media: typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: dark)') : null,
});

function renderTheme() {
  document.getElementById('theme-open-sub').textContent = t(getLang(), `web.settings.theme.${theme.get()}`);
  for (const name of THEMES) document.getElementById(`theme-${name}`).checked = name === theme.get();
}
renderTheme();

for (const name of THEMES) {
  document.getElementById(`theme-${name}`).addEventListener('change', () => {
    theme.set(name);
    renderTheme();
  });
}

function setLanguage(language) {
  rememberLanguage(language);
  if (language === getLang()) return;
  setLang(applyTranslations(document, language));
  relocalize();
}

// โหลดข้อมูลรอบแรกเสร็จแล้วหรือยัง และมีข้อความจาก JS ถูกเขียนไปแล้วหรือยัง ใช้ตัดสินว่าต้องโหลดใหม่หลังเปลี่ยนภาษาไหม
let initialLoadDone = false;
let loadAllStarted = false;
let reloadAfterBoot = false;
let languageReloadPending = false;

// applyTranslations เปลี่ยนแค่ข้อความใน HTML ส่วนที่ JS เขียนไว้แล้วต้องเขียนใหม่เอง
function relocalize() {
  renderLanguageRow();
  renderTheme();
  // applyTranslations ทับหัวข้อหน้าด้วยหัวข้อแท็บรายการ จึงต้องตั้งหัวข้อของหน้าที่เปิดอยู่กลับ
  tabController.relabel();
  if (activeSubPage) showSubPageLabels(activeSubPage);
  if (document.getElementById('app').classList.contains('bills-page')) {
    document.getElementById('page-title').textContent = t(getLang(), 'web.title.bills');
  }
  els.summaryEmpty.replaceChildren(createEmptyState(document, 'summary'));
  els.recurringEmpty.replaceChildren(createEmptyState(document, 'recurring'));
  // เปิดหน้าภาษาค้างไว้ระหว่างรอคำตอบ server ตัวเลือกต้องตามภาษาใหม่
  if (activeSubPage?.panelId === 'panel-language') languagePicker.render();
  // หน้าหารบิลไม่ผ่าน loadAll การ์ดบิลและรายชื่อเพื่อนจึงต้องวาดใหม่เอง
  billsPanel.relabel();
  billForm.relabel();
  friendsPanel.relabel();
  if (loadError) showStickyLoadError();
  // รายการ กราฟ และยอดที่วาดไปแล้วเป็นภาษาเดิม โหลดใหม่ครั้งเดียวดีกว่าตามแก้ทีละส่วน
  if (initialLoadDone) void reloadForLanguage();
  else if (loadAllStarted) reloadAfterBoot = true;
}

// loadAll เติมตัวเลือกหมวดใหม่ทั้งหมด ถ้าแผ่นแก้ไขหรือหน้าย่อยเปิดอยู่ ค่าที่เลือกไว้จะหายแล้วบันทึกผิดหมวด
// จึงรอจนปิด dialog หรือออกจากหน้าย่อยก่อน (กติกาเดียวกับ monthRollover)
async function reloadForLanguage() {
  if (document.querySelector('dialog[open]') || activeSubPage) {
    languageReloadPending = true;
    return;
  }
  languageReloadPending = false;
  // แท็บออมไม่ผ่าน loadAll การ์ดเป้าจึงต้องวาดใหม่เองจากข้อมูลที่โหลดไว้
  goalsPanel.relabel();
  try {
    await loadAll();
    applyPendingListFilter();
  } catch (err) {
    showLoadError(err);
  }
}

function flushLanguageReload() {
  if (languageReloadPending) void reloadForLanguage();
}

// SDK edge/2 มี getAppLanguage (ภาษาแอป LINE) รุ่นเก่ามีแค่ getLanguage (ภาษาเบราว์เซอร์)
function lineAppLanguage() {
  if (typeof liff.getAppLanguage === 'function') return liff.getAppLanguage();
  if (typeof liff.getLanguage === 'function') return liff.getLanguage();
  return undefined;
}

// เก็บผลอ่านรอบนี้ไว้ให้แผงแจ้งเตือนใช้ต่อ จะได้มีการอ่าน settings ครั้งเดียวต่อการเปิดหน้า
let bootSettingsRead = null;
const takeBootSettingsRead = () => {
  const read = bootSettingsRead;
  bootSettingsRead = null;
  return read;
};

// null = ผู้ใช้ยังไม่เคยเลือก จึงบันทึกภาษาแอป LINE ครั้งเดียวให้บอทใช้ค่าเดียวกัน
async function syncLanguage() {
  bootSettingsRead = api.getSettings();
  // แผงแจ้งเตือนอาจไม่เคยมาหยิบ (ไม่ได้เปิดแท็บ) จึงกัน unhandled rejection ไว้ก่อน
  bootSettingsRead.catch(() => {});
  const settings = await bootSettingsRead;
  if (SUPPORTED_LANGUAGES.includes(settings?.language)) {
    setLanguage(settings.language);
    return;
  }
  const detected = languageFromTag(lineAppLanguage());
  setLanguage(detected);
  await api.updateSettings({ language: detected });
}

// ต้องตรงกับจำนวน --chart-N ใน tokens.css
const CHART_COLOR_COUNT = 6;

const els = {
  month: document.getElementById('month'),
  pageTitle: document.getElementById('page-title'),
  monthContext: document.getElementById('month-context'),
  monthContextText: document.getElementById('month-context-text'),
  monthContextToday: document.getElementById('month-context-today'),
  swipeHint: document.getElementById('swipe-hint'),
  swipeHintDismiss: document.getElementById('swipe-hint-dismiss'),
  totals: document.getElementById('totals'),
  todayCard: document.getElementById('today-card'),
  dailySheet: document.getElementById('daily-sheet'),
  dailyForm: document.getElementById('daily-form'),
  dailyTitle: document.getElementById('daily-title'),
  dailyAmount: document.getElementById('daily-amount'),
  dailyHint: document.getElementById('daily-hint'),
  dailyError: document.getElementById('daily-error'),
  dailySave: document.getElementById('daily-save'),
  dailyAuto: document.getElementById('daily-auto'),
  dailyCancel: document.getElementById('daily-cancel'),
  todaySpent: document.getElementById('today-spent'),
  todayHead: document.getElementById('today-head'),
  todayRight: document.getElementById('today-right'),
  todayRightLabel: document.getElementById('today-right-label'),
  todayRightValue: document.getElementById('today-right-value'),
  todayBar: document.querySelector('#today-card .today-bar'),
  todaySegs: document.getElementById('today-segs'),
  todayLimit: document.getElementById('today-limit'),
  todayFoot: document.getElementById('today-foot'),
  todayFootText: document.getElementById('today-foot-text'),
  todayNote: document.getElementById('today-note'),
  todayItems: document.getElementById('today-items'),
  todayEmpty: document.getElementById('today-empty'),
  todayMore: document.getElementById('today-more'),
  todayAction: document.getElementById('today-action'),
  monthLine: document.getElementById('month-line'),
  monthIncome: document.getElementById('month-income'),
  monthExpense: document.getElementById('month-expense'),
  statIncome: document.getElementById('stat-income'),
  statExpense: document.getElementById('stat-expense'),
  statBalance: document.getElementById('stat-balance'),
  summaryEmpty: document.getElementById('summary-empty'),
  panelSummary: document.getElementById('panel-summary'),
  panelBudgets: document.getElementById('panel-budgets'),
  truncated: document.getElementById('truncated'),
  exportButton: document.getElementById('export-button'),
  exportStatus: document.getElementById('export-status'),
  chart: document.getElementById('chart'),
  chartRows: document.getElementById('chart-rows'),
  chartStack: document.getElementById('chart-stack'),
  chartEmpty: document.getElementById('chart-empty'),
  tabs: document.querySelectorAll('#chart .tabs button'),
  status: document.getElementById('status'),
  banner: document.getElementById('banner'),
  bannerRetry: document.getElementById('banner-retry'),
  list: document.getElementById('list'),
  filters: document.getElementById('filters'),
  search: document.getElementById('search'),
  filterType: document.getElementById('filter-type'),
  filterCategory: document.getElementById('filter-category'),
  filterWallet: document.getElementById('filter-wallet'),
  filterStatus: document.getElementById('filter-status'),
  editor: document.getElementById('editor'),
  form: document.getElementById('edit-form'),
  amount: document.getElementById('edit-amount'),
  category: document.getElementById('edit-category'),
  editWalletRow: document.getElementById('edit-wallet-row'),
  editWallet: document.getElementById('edit-wallet'),
  date: document.getElementById('edit-date'),
  note: document.getElementById('edit-note'),
  error: document.getElementById('edit-error'),
  busy: document.getElementById('edit-busy'),
  deleteButton: document.getElementById('delete-button'),
  saveButton: document.querySelector('#edit-form button[type="submit"]'),
  cancelButton: document.getElementById('cancel-button'),
  confirm: document.getElementById('confirm-delete'),
  confirmTitle: document.getElementById('confirm-title'),
  confirmCategory: document.getElementById('confirm-category'),
  confirmAmount: document.getElementById('confirm-amount'),
  confirmDate: document.getElementById('confirm-date'),
  confirmNote: document.getElementById('confirm-note'),
  confirmCancel: document.getElementById('confirm-cancel'),
  confirmOk: document.getElementById('confirm-ok'),
  budgets: document.getElementById('budgets'),
  budgetHero: document.getElementById('budget-hero'),
  budgetHeroPercent: document.getElementById('budget-hero-percent'),
  budgetHeroRest: document.getElementById('budget-hero-rest'),
  budgetMany: document.getElementById('budget-many'),
  budgetManySearch: document.getElementById('budget-many-search'),
  budgetManyChips: document.getElementById('budget-many-chips'),
  budgetRisk: document.getElementById('budget-risk'),
  budgetRiskTitle: document.getElementById('budget-risk-title'),
  budgetRiskPlot: document.getElementById('budget-risk-plot'),
  budgetRiskBars: document.getElementById('budget-risk-bars'),
  budgetRiskNames: document.getElementById('budget-risk-names'),
  budgetRiskPager: document.getElementById('budget-risk-pager'),
  budgetRiskPage: document.getElementById('budget-risk-page'),
  budgetRiskPrev: document.getElementById('budget-risk-prev'),
  budgetRiskNext: document.getElementById('budget-risk-next'),
  budgetRiskDots: document.getElementById('budget-risk-dots'),
  budgetCalm: document.getElementById('budget-calm'),
  budgetCalmHead: document.getElementById('budget-calm-head'),
  budgetCalmTitle: document.getElementById('budget-calm-title'),
  budgetCalmNote: document.getElementById('budget-calm-note'),
  budgetCalmList: document.getElementById('budget-calm-list'),
  budgetAllOpen: document.getElementById('budget-all-open'),
  budgetAllTabs: document.getElementById('budget-all-tabs'),
  budgetAllSearch: document.getElementById('budget-all-search'),
  budgetAllClear: document.getElementById('budget-all-clear'),
  budgetAllSort: document.getElementById('budget-all-sort'),
  budgetAllCount: document.getElementById('budget-all-count'),
  budgetAllList: document.getElementById('budget-all-list'),
  budgetAllEmpty: document.getElementById('budget-all-empty'),
  budgetAllEmptyTitle: document.getElementById('budget-all-empty-title'),
  budgetAllEmptyClear: document.getElementById('budget-all-empty-clear'),
  budgetAllTabEmpty: document.getElementById('budget-all-tab-empty'),
  budgetAllBulkOpen: document.getElementById('budget-all-bulk-open'),
  budgetAllStatus: document.getElementById('budget-all-status'),
  budgetBulkList: document.getElementById('budget-bulk-list'),
  budgetBulkMonth: document.getElementById('budget-bulk-month'),
  budgetBulkCount: document.getElementById('budget-bulk-count'),
  budgetBulkDelta: document.getElementById('budget-bulk-delta'),
  budgetBulkTotal: document.getElementById('budget-bulk-total'),
  budgetBulkCancel: document.getElementById('budget-bulk-cancel'),
  budgetBulkSave: document.getElementById('budget-bulk-save'),
  budgetBulkResult: document.getElementById('budget-bulk-result'),
  budgetBulkResultTitle: document.getElementById('budget-bulk-result-title'),
  budgetBulkResultSub: document.getElementById('budget-bulk-result-sub'),
  budgetBulkResultList: document.getElementById('budget-bulk-result-list'),
  budgetBulkResultRetry: document.getElementById('budget-bulk-result-retry'),
  budgetBulkResultClose: document.getElementById('budget-bulk-result-close'),
  budgetUnset: document.getElementById('budget-unset'),
  budgetUnsetText: document.getElementById('budget-unset-text'),
  budgetUnsetOpen: document.getElementById('budget-unset-open'),
  budgetEmpty: document.getElementById('budget-empty'),
  budgetEmptyHint: document.getElementById('budget-empty-hint'),
  budgetEmptyList: document.getElementById('budget-empty-list'),
  budgetsLoading: document.getElementById('budgets-loading'),
  budgetsSkeleton: document.getElementById('budgets-skeleton'),
  summarySkeleton: document.getElementById('summary-skeleton'),
  listHeadSkeleton: document.getElementById('list-head-skeleton'),
  budgetsError: document.getElementById('budgets-error'),
  budgetsErrorText: document.getElementById('budgets-error-text'),
  budgetsRetry: document.getElementById('budgets-retry'),
  trendBars: document.getElementById('trend-bars'),
  trendEmpty: document.getElementById('trend-empty'),
  trendComparison: document.getElementById('trend-comparison'),
  trendLegend: document.getElementById('trend-legend'),
  trendLoading: document.getElementById('trend-loading'),
  trendSkeleton: document.getElementById('trend-skeleton'),
  trendError: document.getElementById('trend-error'),
  trendErrorText: document.getElementById('trend-error-text'),
  trendRetry: document.getElementById('trend-retry'),
  budgetEditor: document.getElementById('budget-editor'),
  budgetForm: document.getElementById('budget-form'),
  budgetSheetBadge: document.getElementById('budget-sheet-badge'),
  budgetTitle: document.getElementById('budget-title'),
  budgetSheetSub: document.getElementById('budget-sheet-sub'),
  budgetPreviewBefore: document.getElementById('budget-preview-before'),
  budgetPreviewAfter: document.getElementById('budget-preview-after'),
  budgetAmount: document.getElementById('budget-amount'),
  budgetMinus: document.getElementById('budget-minus'),
  budgetPlus: document.getElementById('budget-plus'),
  budgetChips: document.getElementById('budget-chips'),
  budgetScope: document.getElementById('budget-scope'),
  budgetBusy: document.getElementById('budget-busy'),
  budgetError: document.getElementById('budget-error'),
  budgetErrorTitle: document.getElementById('budget-error-title'),
  budgetErrorText: document.getElementById('budget-error-text'),
  budgetRemove: document.getElementById('budget-remove'),
  budgetSubmit: document.getElementById('budget-submit'),
  budgetCancel: document.getElementById('budget-cancel'),
  budgetRemoveConfirm: document.getElementById('budget-remove-confirm'),
  budgetConfirmTitle: document.getElementById('budget-confirm-title'),
  budgetConfirmBody: document.getElementById('budget-confirm-body'),
  budgetConfirmCancel: document.getElementById('budget-confirm-cancel'),
  budgetConfirmOk: document.getElementById('budget-confirm-ok'),
  recurring: document.getElementById('recurring'),
  recurringRows: document.getElementById('recurring-rows'),
  recurringLoading: document.getElementById('recurring-loading'),
  recurringSkeleton: document.getElementById('recurring-skeleton'),
  recurringEmpty: document.getElementById('recurring-empty'),
  recurringError: document.getElementById('recurring-error'),
  recurringErrorText: document.getElementById('recurring-error-text'),
  recurringRetry: document.getElementById('recurring-retry'),
  recurringAdd: document.getElementById('recurring-add'),
  recurringOpen: document.getElementById('recurring-open'),
  meCategoriesOpen: document.getElementById('me-categories-open'),
  walletsOpen: document.getElementById('wallets-open'),
  notifyOpen: document.getElementById('notify-open'),
  friendsOpen: document.getElementById('friends-open'),
  tipsOpen: document.getElementById('tips-open'),
  recurringEditor: document.getElementById('recurring-editor'),
  recurringForm: document.getElementById('recurring-form'),
  recurringEditorTitle: document.getElementById('recurring-editor-title'),
  recurringCategory: document.getElementById('recurring-category'),
  recurringAmount: document.getElementById('recurring-amount'),
  recurringDay: document.getElementById('recurring-day'),
  recurringNote: document.getElementById('recurring-note'),
  recurringActive: document.getElementById('recurring-active'),
  recurringBusy: document.getElementById('recurring-busy'),
  recurringEditorError: document.getElementById('recurring-editor-error'),
  recurringDelete: document.getElementById('recurring-delete'),
  recurringCancel: document.getElementById('recurring-cancel'),
  recurringConfirm: document.getElementById('recurring-confirm-delete'),
  recurringConfirmCategory: document.getElementById('recurring-confirm-category'),
  recurringConfirmText: document.getElementById('recurring-confirm-text'),
  recurringConfirmCancel: document.getElementById('recurring-confirm-cancel'),
  recurringConfirmOk: document.getElementById('recurring-confirm-ok'),
  recurringSave: document.querySelector('#recurring-form button[type="submit"]'),
  profileCard: document.getElementById('profile-card'),
  profileAvatar: document.getElementById('profile-avatar'),
  profileName: document.getElementById('profile-name'),
  profileSince: document.getElementById('profile-since'),
  profileBalance: document.getElementById('profile-balance'),
  profileIncome: document.getElementById('profile-income'),
  profileExpense: document.getElementById('profile-expense'),
  profileCount: document.getElementById('profile-count'),
  profileLoading: document.getElementById('profile-loading'),
  profileSkeleton: document.getElementById('profile-skeleton'),
  profileError: document.getElementById('profile-error'),
  profileErrorText: document.getElementById('profile-error-text'),
  profileRetry: document.getElementById('profile-retry'),
  profileClose: document.getElementById('profile-close'),
  profileStaleNotice: document.getElementById('profile-stale'),
  categoriesOpen: document.getElementById('categories-open'),
  pageBack: document.getElementById('page-back'),
  bottomNav: document.getElementById('bottom-nav'),
  undoBar: document.getElementById('undo-bar'),
  undoBarText: document.getElementById('undo-bar-text'),
  undoBarStatus: document.getElementById('undo-bar-status'),
  undoBarButton: document.getElementById('undo-bar-button'),
};

let api;
let categories = [];
// กระเป๋าพร้อมยอด จากส่วนกระเป๋าในแท็บโปรไฟล์ ใช้กับตัวเลือกและตัวกรองกระเป๋า
let wallets = [];
let editing = null;
let busy = false;
let chartType = 'expense';
let lastSummary = [];
// ใช้เปิดแผ่นงบต่อวันและเช็กว่าข้ามเที่ยงคืนแล้วหรือยัง
let lastToday = null;
let lastTransactions = [];
let todayExpanded = false;
let lastTruncated = false;
const SWIPE_HINT_KEY = 'swipe-hint-seen';
// ตำแหน่งเลื่อนต่อแท็บ ล้างเมื่อโหลดเดือนใหม่หรือลองใหม่ เพราะเนื้อหาเปลี่ยนแล้ว
const tabScroll = new Map();

// ถ้า storage ใช้ไม่ได้ ก็แค่เห็นคำใบ้ซ้ำ
function readSwipeHintSeen() {
  try {
    return localStorage.getItem(SWIPE_HINT_KEY) === '1';
  } catch {
    return false;
  }
}

let swipeHintSeen = readSwipeHintSeen();

function dismissSwipeHint() {
  swipeHintSeen = true;
  els.swipeHint.hidden = true;
  try {
    localStorage.setItem(SWIPE_HINT_KEY, '1');
  } catch {
    // ปิด storage ไว้ ซ่อนเฉพาะรอบนี้
  }
}
let exporting = false;
let editingRecurring = null;
let recurringBusy = false;
// โหลดที่ถูกทิ้งอาจพก focus มา เก็บไว้ให้โหลดล่าสุดที่ render จริงใช้
let pendingRecurringFocus = null;
const budgetsGuard = createLatestGuard();
const recurringGuard = createLatestGuard();
const budgetsLoading = createLoadingIndicator({ doc: document, textEl: els.budgetsLoading, skeletonEl: els.budgetsSkeleton, variants: ['budget-hero', 'budget-chart', 'budget-list'] });
// ถูก assign ใหม่ตอนประกาศหน้าดูทั้งหมด เพราะต้องรอ enterSubPage
let openBudgetsAll = () => {};
// งบล่าสุดที่โหลดมา ใช้เป็นต้นฉบับของหน้าแก้หลายหมวด
let latestBudgets = [];
const budgetsPanel = createBudgetsPanel({
  doc: document,
  els: {
    section: els.budgets, hero: els.budgetHero, heroPercent: els.budgetHeroPercent, heroRest: els.budgetHeroRest,
    many: els.budgetMany, manySearch: els.budgetManySearch, manyChips: els.budgetManyChips,
    risk: els.budgetRisk, riskTitle: els.budgetRiskTitle, riskPlot: els.budgetRiskPlot, riskBars: els.budgetRiskBars,
    riskNames: els.budgetRiskNames, riskPager: els.budgetRiskPager, riskPageLabel: els.budgetRiskPage,
    riskPrev: els.budgetRiskPrev, riskNext: els.budgetRiskNext, riskDots: els.budgetRiskDots,
    calm: els.budgetCalm, calmHead: els.budgetCalmHead, calmTitle: els.budgetCalmTitle, calmNote: els.budgetCalmNote,
    calmList: els.budgetCalmList, calmAll: els.budgetAllOpen,
    unset: els.budgetUnset, unsetText: els.budgetUnsetText, unsetOpen: els.budgetUnsetOpen,
    empty: els.budgetEmpty, emptyHint: els.budgetEmptyHint, emptyList: els.budgetEmptyList,
  },
  onEdit: (row) => openBudgetEditor(row),
  onOpenAll: (options) => openBudgetsAll(options),
});
const budgetsAllPanel = createBudgetsAllPanel({
  doc: document,
  els: {
    tabs: els.budgetAllTabs, search: els.budgetAllSearch, clear: els.budgetAllClear, sort: els.budgetAllSort,
    count: els.budgetAllCount, list: els.budgetAllList, empty: els.budgetAllEmpty, emptyTitle: els.budgetAllEmptyTitle,
    emptyClear: els.budgetAllEmptyClear, tabEmpty: els.budgetAllTabEmpty,
    bulk: els.budgetAllBulkOpen, status: els.budgetAllStatus,
  },
  badgeFor,
  onEdit: (row) => openBudgetEditor(row),
  getMonthLabel: () => formatMonthLabel(els.month.value),
  onBulk: (options) => openBudgetsBulk(options),
});
const recurringLoading = createLoadingIndicator({ doc: document, textEl: els.recurringLoading, skeletonEl: els.recurringSkeleton, count: 3, variant: 'recurring' });
const trendGuard = createLatestGuard();
const trendLoading = createLoadingIndicator({ doc: document, textEl: els.trendLoading, skeletonEl: els.trendSkeleton, variants: ['trend'] });
const profileGuard = createLatestGuard();
const profileLoading = createLoadingIndicator({ doc: document, textEl: els.profileLoading, skeletonEl: els.profileSkeleton, variants: ['profile-head', 'balance', 'stats'] });
let profileRendered = false;
let profileLoginRequired = false;
// ยอดอาจเก่ากว่าข้อมูลจริง (แก้/ลบรายการแล้ว หรือโหลดซ้ำพัง) ต้องโหลดใหม่เมื่อเข้าแท็บ
let profileStale = false;
let profileInFlight = false;

// LIFF ID มาจาก /api/config ตอน boot ใช้สร้างลิงก์ชวนเพื่อน
let liffId = null;
const friendsPanel = createFriendsPanel({
  doc: document,
  els: {
    section: document.getElementById('friends'),
    title: document.getElementById('friends-title'),
    loadingText: document.getElementById('friends-loading'),
    skeleton: document.getElementById('friends-skeleton'),
    addSubmit: document.getElementById('friend-add-submit'),
    error: document.getElementById('friends-error'),
    errorText: document.getElementById('friends-error-text'),
    retry: document.getElementById('friends-retry'),
    body: document.getElementById('friends-body'),
    code: document.getElementById('friend-code'),
    share: document.getElementById('friend-share'),
    qrToggle: document.getElementById('friend-qr-toggle'),
    qr: document.getElementById('friend-qr'),
    renew: document.getElementById('friend-code-renew'),
    status: document.getElementById('friend-status'),
    form: document.getElementById('friend-add-form'),
    input: document.getElementById('friend-code-input'),
    addError: document.getElementById('friend-add-error'),
    rows: document.getElementById('friend-rows'),
    empty: document.getElementById('friends-empty'),
    dialog: document.getElementById('friend-dialog'),
    dialogTitle: document.getElementById('friend-dialog-title'),
    dialogText: document.getElementById('friend-dialog-text'),
    dialogError: document.getElementById('friend-dialog-error'),
    dialogBusy: document.getElementById('friend-dialog-busy'),
    dialogOk: document.getElementById('friend-dialog-ok'),
    dialogCancel: document.getElementById('friend-dialog-cancel'),
  },
  getApi: () => api,
  liff,
  getLiffId: () => liffId,
  clipboard: navigator.clipboard,
});
const settingsPanel = createSettingsPanel({
  els: {
    section: document.getElementById('notify'),
    loadingText: document.getElementById('notify-loading'),
    error: document.getElementById('notify-error'),
    errorText: document.getElementById('notify-error-text'),
    retry: document.getElementById('notify-retry'),
    body: document.getElementById('notify-body'),
    status: document.getElementById('notify-status'),
    switches: {
      weeklySummary: document.getElementById('notify-weekly-summary'),
      dailyReminder: document.getElementById('notify-daily-reminder'),
    },
  },
  getApi: () => api,
  takeBootRead: takeBootSettingsRead,
});
const languagePicker = createLanguagePicker({
  els: {
    radios: { th: document.getElementById('language-th'), en: document.getElementById('language-en') },
    status: document.getElementById('language-status'),
  },
  getApi: () => api,
  getLang,
  remember: rememberLanguage,
  // โหลดหน้าใหม่เพื่อให้ทุกแท็บ render ในภาษาใหม่ ใช้ location ของ global เพื่อให้เทสต์ stub ได้
  reload: () => {
    // แทน entry หน้าย่อยด้วย entry ที่ไม่มี state และพากลับแท็บ ฉัน ไม่งั้นโหลดใหม่แล้วตกไปแท็บรายการ
    try {
      window.history.replaceState(null, '', `${window.location.pathname}?tab=profile`);
    } catch {
      // history ใช้ไม่ได้ก็แค่โหลดหน้าเดิมใหม่
    }
    location.reload();
  },
});
const categoriesPanel = createCategoriesPanel({
  doc: document,
  els: {
    page: document.getElementById('panel-categories'),
    segExpense: document.getElementById('category-seg-expense'),
    segIncome: document.getElementById('category-seg-income'),
    status: document.getElementById('category-status'),
    tiles: document.getElementById('category-tiles'),
    hiddenToggle: document.getElementById('category-hidden-toggle'),
    hiddenText: document.getElementById('category-hidden-text'),
    hiddenTiles: document.getElementById('category-hidden-tiles'),
    sheet: document.getElementById('category-sheet'),
    sheetForm: document.getElementById('category-sheet-form'),
    sheetTitle: document.getElementById('category-sheet-title'),
    sheetClose: document.getElementById('category-sheet-close'),
    sheetPreview: document.getElementById('category-sheet-preview'),
    sheetName: document.getElementById('category-sheet-name'),
    sheetIcons: document.getElementById('category-sheet-icons'),
    sheetHiddenRow: document.getElementById('category-sheet-hidden-row'),
    sheetHidden: document.getElementById('category-sheet-hidden'),
    sheetError: document.getElementById('category-sheet-error'),
    sheetBusy: document.getElementById('category-sheet-busy'),
    sheetSave: document.getElementById('category-sheet-save'),
    sheetCancel: document.getElementById('category-sheet-cancel'),
    sheetDeleteRow: document.getElementById('category-sheet-delete-row'),
    sheetDelete: document.getElementById('category-sheet-delete'),
    sheetConfirm: document.getElementById('category-sheet-confirm'),
    sheetConfirmText: document.getElementById('category-sheet-confirm-text'),
    sheetConfirmOk: document.getElementById('category-sheet-confirm-ok'),
    sheetConfirmCancel: document.getElementById('category-sheet-confirm-cancel'),
  },
  getApi: () => api,
  getCategories: () => categories,
  onChanged: (next, { refresh }) => {
    setCategories(next);
    if (refresh === 'budgets') void loadBudgets();
    else if (refresh) refreshAfterCategoryChange();
  },
});
const walletsPanel = createWalletsPanel({
  doc: document,
  els: {
    section: document.getElementById('wallets'),
    loadingText: document.getElementById('wallets-loading'),
    error: document.getElementById('wallets-error'),
    errorText: document.getElementById('wallets-error-text'),
    retry: document.getElementById('wallets-retry'),
    rows: document.getElementById('wallet-rows'),
    status: document.getElementById('wallet-status'),
    addForm: document.getElementById('wallet-add-form'),
    addInput: document.getElementById('wallet-add-input'),
    addSubmit: document.getElementById('wallet-add-submit'),
    addError: document.getElementById('wallet-add-error'),
    dialog: document.getElementById('wallet-dialog'),
    dialogForm: document.getElementById('wallet-dialog-form'),
    dialogName: document.getElementById('wallet-dialog-name'),
    dialogError: document.getElementById('wallet-dialog-error'),
    dialogSave: document.getElementById('wallet-dialog-save'),
    dialogCancel: document.getElementById('wallet-dialog-cancel'),
  },
  getApi: () => api,
  onChanged: (next) => setWallets(next),
});
const billsPanel = createBillsPanel({
  doc: document,
  els: {
    status: document.getElementById('bills-status'),
    loadingText: document.getElementById('bills-loading'),
    skeleton: document.getElementById('bills-skeleton'),
    error: document.getElementById('bills-error'),
    errorText: document.getElementById('bills-error-text'),
    retry: document.getElementById('bills-retry'),
    body: document.getElementById('bills-body'),
    incoming: document.getElementById('bills-incoming'),
    incomingEmpty: document.getElementById('bills-incoming-empty'),
    owned: document.getElementById('bills-owned'),
    ownedEmpty: document.getElementById('bills-owned-empty'),
    showIncoming: document.getElementById('bills-show-incoming'),
    showOwned: document.getElementById('bills-show-owned'),
    awaiting: document.getElementById('bills-awaiting'),
    incomingSection: document.getElementById('bills-incoming-section'),
    ownedSection: document.getElementById('bills-owned-section'),
    incomingDone: document.getElementById('bills-incoming-done'),
    incomingDoneCount: document.getElementById('bills-incoming-done-count'),
    incomingDoneList: document.getElementById('bills-incoming-done-list'),
    incomingLimit: document.getElementById('bills-incoming-limit'),
    ownedDone: document.getElementById('bills-owned-done'),
    ownedDoneCount: document.getElementById('bills-owned-done-count'),
    ownedDoneList: document.getElementById('bills-owned-done-list'),
    ownedLimit: document.getElementById('bills-owned-limit'),
    dialog: document.getElementById('bill-dialog'),
    dialogTitle: document.getElementById('bill-dialog-title'),
    dialogText: document.getElementById('bill-dialog-text'),
    dialogBusy: document.getElementById('bill-dialog-busy'),
    dialogError: document.getElementById('bill-dialog-error'),
    dialogOk: document.getElementById('bill-dialog-ok'),
    dialogCancel: document.getElementById('bill-dialog-cancel'),
  },
  getApi: () => api,
  liff,
  getLiffId: () => liffId,
  clipboard: navigator.clipboard,
});
const billForm = createBillForm({
  doc: document,
  els: {
    dialog: document.getElementById('bill-form-dialog'),
    form: document.getElementById('bill-form'),
    heading: document.getElementById('bill-form-heading'),
    title: document.getElementById('bill-form-title'),
    total: document.getElementById('bill-form-total'),
    receiptButton: document.getElementById('bill-form-receipt-button'),
    receiptInput: document.getElementById('bill-form-receipt'),
    receiptStatus: document.getElementById('bill-form-receipt-status'),
    date: document.getElementById('bill-form-date'),
    category: document.getElementById('bill-form-category'),
    members: document.getElementById('bill-form-members'),
    noFriends: document.getElementById('bill-form-no-friends'),
    friendsLoading: document.getElementById('bill-form-friends-loading'),
    friendsError: document.getElementById('bill-form-friends-error'),
    friendsErrorText: document.getElementById('bill-form-friends-error-text'),
    friendsRetry: document.getElementById('bill-form-friends-retry'),
    categoriesError: document.getElementById('bill-form-categories-error'),
    categoriesErrorText: document.getElementById('bill-form-categories-error-text'),
    categoriesRetry: document.getElementById('bill-form-categories-retry'),
    goProfile: document.getElementById('bill-form-go-profile'),
    splitControls: document.getElementById('bill-form-split-controls'),
    ownerShare: document.getElementById('bill-form-owner-share'),
    even: document.getElementById('bill-form-even'),
    error: document.getElementById('bill-form-error'),
    submit: document.getElementById('bill-form-submit'),
    cancel: document.getElementById('bill-form-cancel'),
  },
  getApi: () => api,
  getCategories: () => categories,
  ensureCategories,
  onUncertain: () => billsPanel.reload(),
  onOpenFriends: () => document.getElementById('friends').scrollIntoView?.({ block: 'start' }),
  onCreated: async (result) => {
    billsPanel.showStatus(
      result.notNotified.length > 0
        ? t(getLang(), 'web.bills.createdNotNotified', { count: result.notNotified.length })
        : t(getLang(), 'web.bills.created')
    );
    await billsPanel.reload({ afterAction: true });
  },
});
document.getElementById('bill-new').addEventListener('click', () => {
  if (api) void billForm.open();
});
els.summarySkeleton.replaceChildren(createSkeletonBlocks(document, ['chart']));
els.listHeadSkeleton.replaceChildren(createSkeletonBlocks(document, ['totals', 'filters']));
els.summaryEmpty.append(createEmptyState(document, 'summary'));
els.recurringEmpty.append(createEmptyState(document, 'recurring'));
// ไม่ใช้ data-i18n เพราะ applyTranslations ตอนภาษาจาก server มาถึงจะเขียน "กำลังโหลด" ทับสถานะจริง
els.status.textContent = t(getLang(), 'web.common.loading');

// เก็บค่าเดิมและตัวยกเลิกของแต่ละช่อง เพื่อนับต่อจากค่าเดิมและไม่ให้แอนิเมชันซ้อนกัน
const shownAmounts = new Map();
function showAmount(el, value, format = formatBaht) {
  const previous = shownAmounts.get(el);
  if (previous) previous.cancel();
  const from = previous ? previous.value : 0;
  // ใช้ความยาวของยอดสุดท้ายย่อตัวอักษร ไม่งั้นขนาดเปลี่ยนไปมาระหว่าง count-up
  el.style.setProperty('--amount-chars', format(value).length);
  const cancel = animateNumber({
    win: window,
    from,
    to: value,
    onFrame: (current) => {
      el.textContent = format(Math.round(current * 100) / 100);
    },
  });
  shownAmounts.set(el, { value, cancel });
}

function setStatus(text, { loading = false } = {}) {
  els.status.textContent = text;
  els.status.hidden = !text;
  // ข้อความโหลดยังอยู่ให้ screen reader แต่ทางสายตาใช้ skeleton แทน
  els.status.classList.toggle('sr-only', loading);
}

const setBannerText = createBannerSetter(els.banner);

function setBanner(text, { retryable = false } = {}) {
  setBannerText(text);
  els.bannerRetry.hidden = !text || !retryable;
}

// error โหลดข้อมูลค้างไว้ข้ามการสลับแท็บ เพราะแท็บอื่นไม่มีที่แสดงข้อความของตัวเอง
let loadError = null;

function showLoadError(err) {
  const loginRequired = err instanceof ApiError && err.status === 401;
  // เก็บสาเหตุไม่เก็บข้อความ banner จึงเปลี่ยนภาษาตามได้เมื่อภาษาจาก server มาทีหลัง
  loadError = {
    loginRequired,
    // เข้าสู่ระบบใหม่ไม่ได้แก้ด้วยการลองโหลดซ้ำ
    retryable: !loginRequired,
  };
  // ล้างเฉพาะ skeleton ที่ค้าง ไม่ล้างรายการจริงและแถบกรองตอน reload ล้มเหลว
  if (els.list.querySelector('.skeleton')) {
    clearList();
    els.filters.hidden = true;
  }
  els.listHeadSkeleton.hidden = true;
  els.summarySkeleton.hidden = true;
  // ล้างสถานะโหลดค้างในแท็บรายการ ข้อความ error ไปอยู่ที่ banner ที่เห็นทุกแท็บ
  setStatus('');
  setBanner(loadErrorText(loadError), { retryable: loadError.retryable });
}

function loadErrorText(error) {
  return error.loginRequired ? loginRequiredMessage() : t(getLang(), 'web.error.loadFailed');
}

function showStickyLoadError() {
  setBanner(loadError ? loadErrorText(loadError) : '', { retryable: loadError ? loadError.retryable : false });
}

function fillGroupedSelect(select, groups, placeholderOption = null) {
  const selected = select.value;
  select.replaceChildren();
  if (placeholderOption) select.append(placeholderOption);
  for (const type of ['expense', 'income']) {
    const group = document.createElement('optgroup');
    group.label = t(getLang(), `type.${type}`);
    for (const category of groups[type]) {
      const option = document.createElement('option');
      option.value = category.id;
      option.textContent = categoryOptionLabel(category);
      group.append(option);
    }
    select.append(group);
  }
  return selected;
}

function fillCategoryOptions() {
  const visible = groupCategoryOptions(categories);
  fillGroupedSelect(els.category, visible);
  fillGroupedSelect(els.recurringCategory, visible);
  // ตัวกรองต้องเลือกหมวดที่ซ่อนแล้วได้ เพราะรายการเก่ายังอยู่ในหมวดนั้น
  const all = groupCategoryOptions(categories, { includeHidden: true });
  const selected = fillGroupedSelect(els.filterCategory, all, new Option(t(getLang(), 'web.list.allCategories'), ''));
  // คืนค่าที่เลือกไว้เฉพาะเมื่อยังมีตัวเลือกนั้น ไม่งั้น select จะว่าง
  els.filterCategory.value = selected;
  if (els.filterCategory.value !== selected) els.filterCategory.value = '';
}

function setCategories(next) {
  categories = next;
  fillCategoryOptions();
  categoriesPanel.render();
  // ยังโหลดหมวดไม่ได้ หน้าหมวดจะว่างเปล่า จึงยังไม่ให้เข้า
  els.categoriesOpen.disabled = categories.length === 0;
  els.meCategoriesOpen.disabled = categories.length === 0;
}

// ผู้ใช้กระเป๋าเดียวไม่เห็นตัวกรองและป้ายกระเป๋า หน้าจอจึงเหมือนก่อนมีกระเป๋า
function setWallets(next) {
  const labelsBefore = hasSeveralWallets(wallets);
  const namesBefore = new Map(wallets.map((wallet) => [wallet.id, wallet.name]));
  const selected = els.filterWallet.value;
  wallets = next;
  els.filterWallet.replaceChildren(
    new Option(t(getLang(), 'web.list.allWallets'), ''),
    ...sortWallets(wallets).map((wallet) => new Option(displayWalletName(getLang(), wallet.name), wallet.id))
  );
  // คืนค่าที่เลือกไว้เฉพาะเมื่อยังมีตัวเลือกนั้น ไม่งั้น select จะว่าง
  els.filterWallet.value = selected;
  if (els.filterWallet.value !== selected) els.filterWallet.value = '';
  els.filterWallet.hidden = !hasSeveralWallets(wallets);
  if (els.filterWallet.hidden) els.filterWallet.value = '';
  els.filterWallet.closest('.filter-chip').hidden = els.filterWallet.hidden;
  if (pendingLinkedWallet) {
    const wallet = pendingLinkedWallet;
    pendingLinkedWallet = null;
    if (els.banner.textContent === walletLinkUnfiltered()) setBanner('');
    selectLinkedWallet(wallet);
  }
  // เปลี่ยนชื่อต้องโหลดรายการใหม่ เพราะ walletName ในแถวมาจาก server
  if (wallets.some((wallet) => namesBefore.has(wallet.id) && namesBefore.get(wallet.id) !== wallet.name)) {
    void loadMonth();
    return;
  }
  // วาดแถวใหม่เฉพาะเมื่อป้ายหรือตัวกรองเปลี่ยน ไม่งั้นแถวที่ถือ focus อยู่ถูกถอดทิ้ง
  const changed = labelsBefore !== hasSeveralWallets(wallets) || selected !== els.filterWallet.value;
  if (changed && lastTransactions.length > 0) renderList();
}

// รายการเก่าอาจอยู่ในหมวดที่ซ่อนแล้ว ต้องใส่หมวดนั้นกลับเข้าตัวเลือก ไม่งั้น select ว่างแล้วบันทึกไม่ได้
function showCategoryOptions(select, keepId) {
  fillGroupedSelect(select, groupCategoryOptions(categories, { keepId }));
  select.value = keepId ?? '';
}

// เลือกกระเป๋าได้เมื่อมีมากกว่าหนึ่งตัวเลือก และรู้กระเป๋าเดิมของรายการ ไม่งั้นบันทึกแล้วย้ายกระเป๋าโดยไม่ตั้งใจ
function showWalletOptions(item) {
  const options = walletOptions(wallets, item.walletId);
  els.editWallet.replaceChildren(...options.map((wallet) => new Option(displayWalletName(getLang(), wallet.name), wallet.id)));
  els.editWallet.value = item.walletId ?? '';
  els.editWalletRow.hidden = options.length < 2 || els.editWallet.value !== item.walletId;
}

const SWIPE_REVEAL_WIDTH = 88;
// เมาส์ยิง click ตามหลังการลากเสร็จ จึงเมินคลิกที่มาติดกับการปัด (นิ้วบนมือถือไม่ยิง click หลังลาก)
const CLICK_AFTER_DRAG_MS = 300;

let openSwipeRow = null;
// แถวที่จะรับ focus หลังโหลดรายการใหม่ (ปุ่มของแถวเดิมถูกถอดไปตอน reload)
let pendingListFocus = null;
let lastDragEndAt = 0;
let swipeDeleting = false;

function setRowOpen(row, open) {
  if (open) {
    if (!swipeHintSeen) dismissSwipeHint();
    if (openSwipeRow && openSwipeRow !== row) setRowOpen(openSwipeRow, false);
    openSwipeRow = row;
  } else if (openSwipeRow === row) {
    openSwipeRow = null;
  }
  row.classList.remove('dragging');
  row.classList.toggle('swiped', open);
  row.style.setProperty('--swipe', `${open ? SWIPE_REVEAL_WIDTH : 0}px`);
}

function attachSwipe(row) {
  const swipe = createSwipeTracker({ revealWidth: SWIPE_REVEAL_WIDTH });
  let tracking = false;
  let captured = false;
  row.addEventListener('pointerdown', (event) => {
    if (event.button > 0 || event.isPrimary === false) return;
    tracking = true;
    captured = false;
    swipe.start(event.clientX, event.clientY, row === openSwipeRow ? SWIPE_REVEAL_WIDTH : 0);
  });
  row.addEventListener('pointermove', (event) => {
    if (!tracking) return;
    const state = swipe.move(event.clientX, event.clientY);
    if (!state.dragging) return;
    if (!captured) {
      captured = true;
      // ให้เมาส์ที่ลากออกนอกแถวยังส่ง pointerup กลับมา
      try {
        row.setPointerCapture(event.pointerId);
      } catch {
        // เบราว์เซอร์ที่ไม่รองรับ (หรือ jsdom) ข้ามได้
      }
    }
    row.classList.add('dragging');
    row.style.setProperty('--swipe', `${state.offset}px`);
  });
  const finish = () => {
    if (!tracking) return;
    tracking = false;
    const result = swipe.end();
    if (result.dragged) lastDragEndAt = Date.now();
    setRowOpen(row, result.open);
  };
  row.addEventListener('pointerup', finish);
  row.addEventListener('pointercancel', finish);
}

const UNDO_DURATION_MS = 5000;
const undoBar = createUndoBar({ el: els.undoBar, textEl: els.undoBarText, liveEl: els.undoBarStatus, button: els.undoBarButton, durationMs: UNDO_DURATION_MS });

async function refreshAfterTransactionChange(focusId) {
  pendingListFocus = { id: focusId };
  await loadMonth();
  pendingListFocus = null;
  profileStale = true;
  void loadProfile();
  void walletsPanel.load();
}

// ปุ่มลบที่เผยจากการปัดลบทันที (ปัด + กดปุ่ม คือสองขั้นที่ผู้ใช้เลือกแทน modal ยืนยัน)
async function deleteBySwipe(item, button) {
  if (swipeDeleting) return;
  swipeDeleting = true;
  button.disabled = true;
  const tab = tabController.current;
  const focusId = neighbourRowId(item.id);
  let failure = null;
  let snapshot = null;
  try {
    const result = await api.deleteTransaction(item.id);
    snapshot = result?.restore ?? null;
  } catch (err) {
    failure = describeEditFailure(err instanceof ApiError ? err.status : undefined, 'delete');
  } finally {
    swipeDeleting = false;
  }
  if (!failure || failure.closeAndReload) {
    undoBar.hide();
    await refreshAfterTransactionChange(focusId);
  } else {
    button.disabled = false;
  }
  // ผู้ใช้ย้ายไปแท็บอื่นระหว่างรอแล้ว ข้อความนี้เป็นเรื่องของแท็บรายการ จึงไม่ขึ้นในแท็บใหม่
  if (failure && tabController.current === tab) setBanner(failure.message);
  if (snapshot) offerUndoDelete(snapshot);
}

function offerUndoDelete(snapshot) {
  undoBar.show(t(getLang(), 'web.undo.deleted'), () => restoreDeleted(snapshot));
}

async function restoreDeleted(snapshot) {
  showStickyLoadError();
  const done = undoBar.showBusy(t(getLang(), 'web.undo.restoring'));
  try {
    await api.restoreTransaction(snapshot);
  } catch (err) {
    const status = err instanceof ApiError ? err.status : undefined;
    // 409 คือแถวกลับมาแล้วจากการกดครั้งก่อนที่ไม่ได้รับคำตอบ
    if (status !== 409) {
      done();
      const failure = describeRestoreFailure(status);
      setBanner(failure.message);
      if (failure.retryable && !undoBar.visible) offerUndoDelete(snapshot);
      return;
    }
  }
  await refreshAfterTransactionChange(snapshot.id);
  done();
}

// แถวที่อยู่ติดกันที่ยังเห็นอยู่ ใช้รับ focus หลังลบ (ถัดไปก่อน ไม่มีก็แถวก่อนหน้า)
function neighbourRowId(id) {
  const rows = [...els.list.querySelectorAll('.row')];
  const index = rows.findIndex((row) => row.dataset.id === id);
  const neighbour = index === -1 ? null : rows[index + 1] || rows[index - 1];
  return neighbour ? neighbour.dataset.id : null;
}

function applyPendingListFocus() {
  if (!pendingListFocus) return;
  const { id } = pendingListFocus;
  pendingListFocus = null;
  const row = id ? [...els.list.querySelectorAll('.row')].find((candidate) => candidate.dataset.id === id) : null;
  // ไม่มีแถวให้โฟกัสแล้ว (เดือนว่างหรือลบแถวสุดท้าย) ให้อยู่ที่ตัวเลือกเดือน
  (row ? row.querySelector('.row-button') : els.month).focus();
}

// ไอคอนที่ผู้ใช้เลือกอยู่ที่หมวด ส่วนแถวรายการ กราฟ และงบรู้แค่ชื่อกับประเภท จึงหาจากหมวดที่โหลดไว้
function badgeFor(name, type) {
  const category = categories.find((item) => item.type === type && item.name === name);
  return createCategoryBadge(document, name, { icon: category ? category.icon : null, type });
}

// ใช้ textContent ทุกจุดเพราะโน้ตมาจากข้อความที่ผู้ใช้พิมพ์
// คำใบ้ปัดลบถูกย้ายเข้าไปอยู่ในรายการ ต้องย้ายออกก่อนล้าง ไม่งั้นหลุดจากหน้าไปกับแถวเก่า
function clearList(...nodes) {
  els.list.before(els.swipeHint);
  els.list.replaceChildren(...nodes);
}

function renderRow(item) {
  const row = document.createElement('li');
  row.dataset.id = item.id;
  row.className = `row ${item.type} ${categoryStyle(item.categoryName).className}`;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'row-button';
  const text = document.createElement('span');
  text.className = 'row-text';
  const title = document.createElement('span');
  title.className = 'row-title';
  const categoryName = displayCategoryName(getLang(), item.type, item.categoryName);
  title.textContent = categoryName;
  text.append(title);
  const sub = document.createElement('span');
  sub.className = 'row-sub';
  if (hasSeveralWallets(wallets) && item.walletName) {
    const wallet = document.createElement('span');
    wallet.className = 'row-wallet';
    wallet.textContent = displayWalletName(getLang(), item.walletName);
    sub.append(wallet);
  }
  if (item.note) {
    const note = document.createElement('span');
    note.className = 'row-note';
    note.textContent = item.note;
    sub.append(note);
  }
  if (sub.childElementCount > 0) text.append(sub);
  const amount = document.createElement('span');
  amount.className = 'amount';
  amount.textContent = formatRowAmount(item);
  button.append(badgeFor(item.categoryName, item.type), text, amount);
  button.addEventListener('click', () => {
    if (Date.now() - lastDragEndAt < CLICK_AFTER_DRAG_MS) return;
    // แถวที่เผยปุ่มลบอยู่ แตะเนื้อหาให้ปิดก่อน ไม่เปิดตัวแก้ไข
    if (row === openSwipeRow) {
      setRowOpen(row, false);
      return;
    }
    void openEditor(item);
  });
  const deleteButton = document.createElement('button');
  deleteButton.type = 'button';
  deleteButton.className = 'row-delete';
  deleteButton.setAttribute('aria-label', t(getLang(), 'web.list.deleteRow', { category: categoryName }));
  deleteButton.textContent = t(getLang(), 'web.common.delete');
  deleteButton.addEventListener('click', () => deleteBySwipe(item, deleteButton));
  row.append(deleteButton, button);
  attachSwipe(row);
  return row;
}

// animate = true เฉพาะตอนโหลดเดือนใหม่ ส่วน render ซ้ำหลังแก้ไขต้องอัปเดตเงียบๆ ไม่ให้แท่งกระพริบ
function renderChart({ animate = false } = {}) {
  for (const tab of els.tabs) {
    tab.setAttribute('aria-pressed', String(tab.dataset.type === chartType));
  }
  els.chartRows.replaceChildren();
  els.chartStack.replaceChildren();
  if (!hasChartData(lastSummary)) {
    els.chart.hidden = true;
    els.summaryEmpty.hidden = false;
    return;
  }
  els.summaryEmpty.hidden = true;
  const rows = chartRows(lastSummary, chartType);
  els.chart.hidden = false;
  if (rows.length === 0) {
    els.chartEmpty.textContent = t(getLang(), chartType === 'expense' ? 'web.summary.noExpense' : 'web.summary.noIncome');
    els.chartEmpty.hidden = false;
    return;
  }
  els.chartEmpty.hidden = true;
  const segments = chartSegments(rows, CHART_COLOR_COUNT);
  for (const segment of segments) {
    const part = document.createElement('span');
    part.style.width = `${segment.width}%`;
    part.style.background = `var(--chart-${segment.color})`;
    els.chartStack.append(part);
  }
  for (const [index, row] of rows.entries()) {
    const item = document.createElement('li');
    item.className = `chart-row ${chartType}`;
    item.style.setProperty('--dot', `var(--chart-${segments[index].color})`);
    const label = document.createElement('span');
    label.className = 'chart-label chart-label-wrap';
    const labelText = document.createElement('span');
    labelText.textContent = displayCategoryName(getLang(), chartType, row.category);
    label.append(badgeFor(row.category, chartType), labelText);
    const value = document.createElement('span');
    value.className = 'chart-value';
    value.textContent = `${formatBaht(row.total)} · ${row.shareText}`;
    const track = document.createElement('div');
    track.className = 'chart-track';
    const fill = document.createElement('div');
    fill.className = 'chart-fill';
    fill.style.width = `${row.width}%`;
    fill.dataset.width = String(row.width);
    track.append(fill);
    item.append(label, value, track);
    els.chartRows.append(item);
  }
  if (animate && !els.panelSummary.hidden) {
    playBars(window, els.chartRows);
    replayClass(els.chartStack, 'sweep');
  }
}

// กล่องครึ่งการ์ดที่จอ 390px ใส่ตัวอักษรขนาด 15px ได้ราว 12 ตัว ยาวกว่านี้ต้องเรียงแนวตั้ง
const SIDE_BY_SIDE_MAX_CHARS = 12;

function drawTodayCard({ today, summary, transactions }) {
  const shown = renderDailyCard({
    doc: document,
    els: {
      card: els.todayCard, head: els.todayHead, right: els.todayRight, rightLabel: els.todayRightLabel,
      rightValue: els.todayRightValue, bar: els.todayBar, segs: els.todaySegs, limit: els.todayLimit,
      foot: els.todayFoot, footText: els.todayFootText, note: els.todayNote, items: els.todayItems,
      empty: els.todayEmpty, more: els.todayMore, action: els.todayAction, monthLine: els.monthLine,
      monthIncome: els.monthIncome, monthExpense: els.monthExpense,
    },
    today,
    summary,
    transactions,
    lang: getLang(),
    badgeFor,
    expanded: todayExpanded,
  });
  // หน่วย "บาท" เป็นตัวเล็กข้างยอดใหญ่ จึงวาดเฉพาะตัวเลข
  if (shown) showAmount(els.todaySpent, today.spent, (value) => plainAmount(value, getLang()));
  return shown;
}

// วาดการ์ดซ้ำจากข้อมูลล่าสุดโดยไม่โหลดใหม่ (ใช้ตอนกดขยายรายการ)
function rerenderToday() {
  if (lastToday) drawTodayCard({ today: lastToday, summary: lastSummary, transactions: lastTransactions });
}

function render({ transactions, summary, truncated, today = null }, { animate = false } = {}) {
  if (loadError) {
    loadError = null;
    setBanner('');
  }
  els.listHeadSkeleton.hidden = true;
  els.summarySkeleton.hidden = true;
  const sum = summaryTotals(summary);
  showAmount(els.statIncome, sum.income);
  showAmount(els.statExpense, sum.expense);
  const longestSub = Math.max(formatBaht(sum.income).length, formatBaht(sum.expense).length);
  els.totals.querySelector('.stat-sub').classList.toggle('long', longestSub > SIDE_BY_SIDE_MAX_CHARS);
  const balance = Math.round((sum.income - sum.expense) * 100) / 100;
  showAmount(els.statBalance, balance);
  els.statBalance.classList.toggle('negative', balance < 0);
  // การ์ดวันนี้แทนที่การ์ดยอดรวมเดือนเมื่อมี today (เดือนปัจจุบันเท่านั้น)
  // ขยายรายการที่กดไว้ต้องรีเซ็ตทุกครั้งที่ข้อมูลใหม่มา
  todayExpanded = false;
  const showToday = drawTodayCard({ today, summary, transactions });
  els.totals.hidden = showToday;
  els.truncated.hidden = !truncated;
  lastSummary = summary;
  lastToday = today ?? null;
  renderChart({ animate });
  clearList();
  // เข้าฉากแถวเฉพาะตอนโหลดเดือนใหม่ render หลังแก้ไขต้องไม่เล่นซ้ำ
  if (animate) replayClass(els.list, 'enter');
  else els.list.classList.remove('enter');
  lastTransactions = transactions;
  lastTruncated = truncated;
  renderList();
}

function currentFilter() {
  return {
    query: els.search.value,
    categoryId: els.filterCategory.value,
    type: els.filterType.value,
    walletId: els.filterWallet.value,
  };
}

// ไม่มีปุ่มล้างตัวกรอง หน้าว่างจึงต้องบอกว่ากรองอะไรอยู่และเลิกกรองอย่างไร
function describeFilterReset() {
  const selects = [els.filterType, els.filterCategory, els.filterWallet].filter((select) => select.value !== '');
  if (selects.length === 0) return t(getLang(), 'web.list.resetSearch');
  const chosen = selects.map((select) => select.selectedOptions[0].textContent);
  const search = els.search.value.trim();
  const filters = [...(search ? [`“${search}”`] : []), ...chosen].join(' · ');
  if (selects.length > 1 || search) return t(getLang(), 'web.list.resetMany', { filters });
  return t(getLang(), 'web.list.resetOne', { filters, chip: chosen[0], all: selects[0].options[0].textContent });
}

// ไม่แตะ class enter: การกรองต้องไม่เล่นแอนิเมชันเข้าฉากแถวซ้ำ
function renderList() {
  // ระหว่างโหลดหรือโหลดพลาด ห้ามล้าง skeleton ด้วยสถานะว่างปลอม
  if (els.filters.hidden && els.list.querySelector('.skeleton')) return;
  const filter = currentFilter();
  const active = isFilterActive(filter);
  const shown = filterTransactions(lastTransactions, filter);
  clearList();
  openSwipeRow = null;
  els.swipeHint.hidden = true;
  // ซ่อนตัวกรองเมื่อเดือนว่างและไม่ได้กรองอยู่ ไม่งั้นผู้ใช้ติดค้างโดยเลิกกรองไม่ได้
  els.filters.hidden = lastTransactions.length === 0 && !active;
  for (const select of [els.filterType, els.filterCategory, els.filterWallet]) {
    select.closest('.filter-chip').classList.toggle('active', select.value !== '');
  }
  const filterText = active ? describeFilterResult(shown, lastTransactions.length, lastTruncated) : '';
  // เขียนเฉพาะเมื่อข้อความเปลี่ยน ไม่ให้ screen reader อ่านซ้ำทุกตัวอักษร
  if (els.filterStatus.textContent !== filterText) els.filterStatus.textContent = filterText;
  if (lastTransactions.length === 0) {
    // ให้ screen reader ได้ยินว่าเดือนว่าง ส่วนทางสายตาใช้ empty state แทน
    setStatus(t(getLang(), 'web.empty.list.title'), { loading: true });
    els.list.append(createEmptyState(document, 'list', 'li'));
    applyPendingListFocus();
    return;
  }
  if (shown.length === 0) {
    // ตัวกรองบอก "พบ 0 จาก N" ใน filter-status อยู่แล้ว จึงไม่ประกาศซ้ำ
    setStatus('');
    const empty = createEmptyState(document, 'search', 'li');
    empty.querySelector('.empty-hint').textContent = describeFilterReset();
    els.list.append(empty);
    applyPendingListFocus();
    return;
  }
  setStatus('');
  els.swipeHint.hidden = swipeHintSeen;
  let rowIndex = 0;
  const today = currentDate(new Date());
  for (const [groupIndex, group] of groupByDate(shown).entries()) {
    const heading = document.createElement('li');
    heading.className = 'day';
    const date = document.createElement('span');
    date.className = 'day-date';
    date.textContent = formatDayLabel(group.date, today);
    const net = document.createElement('span');
    net.className = 'day-net';
    net.textContent = t(getLang(), 'web.list.dayTotal', { net: formatDayNet(group.items) });
    heading.append(date, net);
    els.list.append(heading);
    for (const item of group.items) {
      const rowEl = renderRow(item);
      if (item === group.items[group.items.length - 1]) rowEl.classList.add('day-end');
      rowEl.style.setProperty('--i', String(Math.min(rowIndex, 10)));
      rowIndex += 1;
      els.list.append(rowEl);
    }
    if (groupIndex === 0) {
      const hint = document.createElement('li');
      hint.className = 'list-hint';
      hint.append(els.swipeHint);
      els.list.append(hint);
    }
  }
  applyPendingListFocus();
}

function renderBudgets(budgets, focusCategoryId = null) {
  budgetsLoading.set(false);
  els.budgetsError.hidden = true;
  latestBudgets = budgets;
  budgetsPanel.render(budgets, { focusCategoryId });
  budgetsAllPanel.setBudgets(budgets, { focusCategoryId });
}

function showBudgetsError(err) {
  budgetsLoading.set(false);
  els.budgets.hidden = true;
  els.budgetEmpty.hidden = true;
  const loginRequired = err instanceof ApiError && err.status === 401;
  els.budgetsErrorText.textContent = loginRequired ? loginRequiredMessage() : t(getLang(), 'web.budget.loadFailed');
  // เข้าสู่ระบบใหม่ไม่ได้แก้ด้วยการลองโหลดซ้ำ
  els.budgetsRetry.hidden = loginRequired;
  els.budgetsError.hidden = false;
}

// แท่งวาดที่ความสูงสุดท้ายไว้เลย แล้วเล่นแอนิเมชันเฉพาะตอน animate และแท็บสรุปมองเห็นอยู่
function renderTrend(months, currentMonthKey, { animate = false } = {}) {
  trendLoading.set(false);
  els.trendError.hidden = true;
  els.trendBars.replaceChildren();
  for (const bar of trendBars(months)) {
    const item = document.createElement('li');
    item.className = `trend-col${bar.month === currentMonthKey ? ' current' : ''}`;
    const pair = document.createElement('div');
    pair.className = 'trend-pair';
    pair.setAttribute('aria-hidden', 'true');
    for (const [kind, height] of [['income', bar.incomeHeight], ['expense', bar.expenseHeight]]) {
      const column = document.createElement('span');
      column.className = `trend-bar ${kind}`;
      column.style.height = `${height}%`;
      column.dataset.width = String(height);
      column.dataset.property = 'height';
      pair.append(column);
    }
    const label = document.createElement('span');
    label.className = 'trend-label';
    label.setAttribute('aria-hidden', 'true');
    label.textContent = bar.label;
    const description = document.createElement('span');
    description.className = 'sr-only';
    description.textContent = bar.description;
    item.append(pair, label, description);
    els.trendBars.append(item);
  }
  // ทั้ง 6 เดือนเป็นศูนย์ ไม่มีอะไรให้วาด บอกผู้ใช้แทนการโชว์แกนว่าง
  const hasData = months.some((month) => month.income > 0 || month.expense > 0);
  els.trendEmpty.hidden = hasData;
  els.trendBars.hidden = !hasData;
  els.trendLegend.hidden = !hasData;
  const comparison = hasData ? describeExpenseComparison(months) : { text: '', level: '' };
  els.trendComparison.textContent = comparison.text;
  els.trendComparison.className = `trend-comparison ${comparison.level}`;
  els.trendComparison.hidden = !comparison.text;
  if (animate && hasData && !els.panelSummary.hidden) playBars(window, els.trendBars);
}

function showTrendError(err) {
  trendLoading.set(false);
  els.trendEmpty.hidden = true;
  els.trendBars.hidden = true;
  els.trendLegend.hidden = true;
  els.trendComparison.hidden = true;
  const loginRequired = err instanceof ApiError && err.status === 401;
  els.trendErrorText.textContent = loginRequired ? loginRequiredMessage() : t(getLang(), 'web.trend.loadFailed');
  els.trendRetry.hidden = loginRequired;
  els.trendError.hidden = false;
}

// กราฟแนวโน้มโหลดแยกจากรายการ ถ้าพังส่วนอื่นยังใช้ได้ และไม่ throw
async function loadTrend({ animate = false } = {}) {
  const month = els.month.value;
  const requestId = trendGuard.start();
  const isCurrent = () => month === els.month.value && trendGuard.isCurrent(requestId);
  try {
    const { months } = await api.getTrend(month);
    if (isCurrent()) renderTrend(months, month, { animate });
  } catch (err) {
    if (isCurrent()) showTrendError(err);
  }
}

// รูปมีใน ID token เมื่อ LIFF app ขอ scope profile ไม่มีหรือโหลดไม่ได้ก็ใช้อักษรแรกของชื่อ
function renderAvatar(initial) {
  els.profileAvatar.textContent = initial;
  let decoded = null;
  try {
    decoded = typeof liff.getDecodedIDToken === 'function' ? liff.getDecodedIDToken() : null;
  } catch {
    decoded = null;
  }
  const url = profilePictureUrl(decoded);
  if (!url) return;
  const img = document.createElement('img');
  img.className = 'profile-avatar-img';
  img.alt = '';
  img.referrerPolicy = 'no-referrer';
  img.addEventListener('error', () => img.remove());
  img.src = url;
  els.profileAvatar.append(img);
}

function renderProfile(profile) {
  const view = profileView(profile);
  profileRendered = true;
  profileLoginRequired = false;
  profileStale = false;
  els.profileStaleNotice.hidden = true;
  profileLoading.set(false);
  els.profileError.hidden = true;
  renderAvatar(view.initial);
  els.profileName.textContent = view.name;
  els.profileSince.textContent = view.sinceText;
  showAmount(els.profileBalance, view.balance);
  els.profileBalance.classList.toggle('negative', view.negative);
  els.profileIncome.textContent = view.incomeText;
  els.profileExpense.textContent = view.expenseText;
  els.profileCount.textContent = view.countText;
  els.profileCard.hidden = false;
}

function showProfileError(err) {
  // โหลดซ้ำที่พังไม่ควรทับการ์ดที่แสดงอยู่แล้ว
  if (profileRendered) {
    profileStale = true;
    els.profileStaleNotice.hidden = false;
    return;
  }
  profileLoading.set(false);
  const loginRequired = err instanceof ApiError && err.status === 401;
  profileLoginRequired = loginRequired;
  els.profileErrorText.textContent = loginRequired ? loginRequiredMessage() : t(getLang(), 'web.profile.loadFailed');
  els.profileRetry.hidden = loginRequired;
  els.profileError.hidden = false;
}

// ยอดสะสมไม่ผูกกับเดือน โหลดแยกและไม่ throw
async function loadProfile() {
  const requestId = profileGuard.start();
  profileInFlight = true;
  try {
    const profile = await api.getProfile();
    if (profileGuard.isCurrent(requestId)) renderProfile(profile);
  } catch (err) {
    if (profileGuard.isCurrent(requestId)) showProfileError(err);
  } finally {
    if (profileGuard.isCurrent(requestId)) profileInFlight = false;
  }
}

// เข้าแท็บโปรไฟล์แล้วยอดเก่าหรือยังไม่เคยโหลดสำเร็จ ให้โหลดใหม่
function refreshProfileOnEntry() {
  // ต้องเข้าสู่ระบบใหม่ ขอซ้ำทุกครั้งที่เข้าแท็บก็ได้ 401 เหมือนเดิม
  if (!api || profileInFlight || profileLoginRequired || (profileRendered && !profileStale)) return;
  if (!profileRendered) {
    els.profileError.hidden = true;
    profileLoading.set(true);
  }
  void loadProfile();
}

// งบโหลดแยกจากรายการ ถ้างบพังรายการยังแสดงได้ และไม่ throw เหมือน loadMonth
async function loadBudgets({ focusCategoryId = null } = {}) {
  const month = els.month.value;
  const requestId = budgetsGuard.start();
  // เดือนเดียวกันที่ถูกโหลดซ้อนกัน ผลที่ช้ากว่าและเก่ากว่าต้องไม่มาทับ
  const isCurrent = () => month === els.month.value && budgetsGuard.isCurrent(requestId);
  try {
    const { budgets } = await api.listBudgets(month);
    if (isCurrent()) renderBudgets(budgets, focusCategoryId);
  } catch (err) {
    if (isCurrent()) showBudgetsError(err);
  }
}

// แท็บที่ไม่มีช่องเดือนไม่ต้องมีป้าย ส่วนหน้าย่อยผูกกับเดือนที่เลือกไว้ ปุ่มจึงห้ามเปลี่ยนเดือนใต้หน้านั้น
function updateMonthContext() {
  const month = els.month.value;
  const show = !els.month.hidden && Boolean(month) && month !== currentMonth(new Date());
  els.monthContext.hidden = !show;
  if (show) els.monthContextText.textContent = describeViewedMonth(month);
}

// ไม่ throw เพื่อให้ทุกจุดเรียกใช้แล้วข้อผิดพลาดขึ้นที่ banner เสมอ
// reload หลังแก้/ลบไม่ล้างรายการ เพื่อไม่ให้หน้าเด้งกลับไปบนสุด
async function loadMonth({ reset = false, focusCategoryId = null } = {}) {
  const month = els.month.value;
  updateMonthContext();
  if (reset) {
    tabScroll.clear();
    window.scrollTo(0, 0);
    loadError = null;
    setBanner('');
    clearList(createSkeletonRows(document, 6, 'row'));
    els.listHeadSkeleton.hidden = false;
    els.totals.hidden = true;
    els.todayCard.hidden = true;
    els.monthLine.hidden = true;
    els.truncated.hidden = true;
    els.filters.hidden = true;
    els.swipeHint.hidden = true;
    lastTransactions = [];
    lastTruncated = false;
    // การ์ดสูงตามจำนวนหมวด จึงให้ skeleton สูงเท่าการ์ดที่เห็นล่าสุด วัดได้ 0 (แท็บซ่อนอยู่) ก็คงค่าเดิมไว้
    const chartHeight = els.chart.hidden ? 0 : els.chart.getBoundingClientRect().height;
    if (chartHeight > 0) els.summarySkeleton.querySelector('.skeleton').style.height = `${Math.round(chartHeight)}px`;
    els.chart.hidden = true;
    els.summaryEmpty.hidden = true;
    els.summarySkeleton.hidden = false;
    // เปิดส่วนงบพร้อมข้อความโหลดไว้ก่อน รายการด้านล่างจะได้ไม่กระโดดตอนงบมาช้า
    els.budgets.hidden = true;
    els.budgetEmpty.hidden = true;
    els.budgetsError.hidden = true;
    budgetsLoading.set(true);
    els.trendEmpty.hidden = true;
    els.trendBars.hidden = true;
    els.trendLegend.hidden = true;
    els.trendComparison.hidden = true;
    els.trendError.hidden = true;
    trendLoading.set(true);
    els.exportStatus.textContent = '';
    setStatus(t(getLang(), 'web.common.loading'), { loading: true });
  }
  // โหลดงบพร้อมกันเพราะยอดใช้ในงบเปลี่ยนตามรายการที่แก้/ลบด้วย
  const budgetsLoaded = loadBudgets({ focusCategoryId });
  const trendLoaded = loadTrend({ animate: reset });
  try {
    const data = await api.listTransactions(month);
    // ทิ้งผลของเดือนเก่าเมื่อผู้ใช้เปลี่ยนเดือนไปแล้ว
    if (month === els.month.value) render(data, { animate: reset });
  } catch (err) {
    if (month === els.month.value) showLoadError(err);
  }
  await budgetsLoaded;
  await trendLoaded;
}

async function ensureCategories() {
  if (categories.length === 0) {
    try {
      setCategories((await api.listCategories()).categories);
    } catch {
      // ปล่อยให้ categories ว่าง แล้วผู้เรียกแสดงข้อความผิดพลาด
    }
  }
  return categories.length > 0;
}

// โหลดไม่สำเร็จตอนเปิดหน้า ลองอีกครั้งตอนเปิดตัวแก้ไข ไม่งั้นช่องกระเป๋าหายไปเงียบๆ
async function ensureWallets() {
  if (!walletsPanel.isLoaded()) await walletsPanel.load();
  return walletsPanel.isLoaded();
}

// จุดที่เปิด editor มา ใช้เลือกที่คืน focus หลังบันทึกหรือลบ ('today' = แถวในการ์ดวันนี้)
let editorOrigin = 'list';

async function openEditor(item, origin = 'list') {
  editing = item;
  editorOrigin = origin;
  els.amount.value = String(item.amount);
  els.date.value = item.occurredOn;
  els.note.value = item.note || '';
  showWalletOptions(item);
  els.error.hidden = true;
  els.saveButton.disabled = categories.length === 0;
  els.editor.showModal();
  const walletsWereLoaded = walletsPanel.isLoaded();
  const [loaded, walletsLoaded] = await Promise.all([ensureCategories(), ensureWallets()]);
  // ผู้ใช้อาจปิดหรือเปิดแถวอื่นระหว่างรอ จึงห้ามแตะ editor ของ open ที่เก่าแล้ว
  if (editing !== item || !els.editor.open) return;
  if (!loaded) {
    els.error.textContent = t(getLang(), 'web.editor.categoriesFailed');
    els.error.hidden = false;
    revealError(els.error);
    return;
  }
  showCategoryOptions(els.category, item.categoryId);
  els.saveButton.disabled = busy;
  if (!walletsLoaded) {
    // ยังบันทึกช่องอื่นได้ เพราะไม่ส่ง walletId server จึงไม่แตะกระเป๋าเดิม
    els.error.textContent = t(getLang(), 'web.editor.walletsFailed');
    els.error.hidden = false;
    revealError(els.error);
  } else if (!walletsWereLoaded) {
    showWalletOptions(item);
  }
}

function setBusy(isBusy, kind) {
  busy = isBusy;
  els.saveButton.disabled = isBusy || categories.length === 0;
  els.deleteButton.disabled = isBusy;
  els.cancelButton.disabled = isBusy;
  els.confirmCancel.disabled = isBusy;
  els.confirmOk.disabled = isBusy;
  const lang = getLang();
  els.confirmOk.textContent = t(lang, isBusy && kind === 'delete' ? 'web.common.deleting' : 'web.common.delete');
  els.busy.textContent = isBusy ? t(lang, kind === 'delete' ? 'web.common.deleting' : 'web.common.saving') : '';
  els.busy.hidden = !isBusy;
  // เริ่มงานใหม่ล้างข้อความผิดพลาดเก่า ส่วนตอนจบให้ผู้เรียกตั้งข้อความผิดพลาดเอง
  if (isBusy) {
    els.error.textContent = '';
    els.error.hidden = true;
  }
}

// คืน focus หลังโหลดเดือนใหม่ ถ้าเปิดจากการ์ดวันนี้ให้กลับไปที่การ์ด ไม่งั้นหน้าจะเลื่อนหนีไปที่รายการด้านล่าง
async function reloadAndRestoreFocus(focusId, kind) {
  const fromToday = editorOrigin === 'today';
  pendingListFocus = fromToday ? null : { id: focusId };
  await loadMonth();
  pendingListFocus = null;
  if (!fromToday) return;
  const row = kind === 'delete' ? null : [...els.todayItems.querySelectorAll('.today-item')].find((candidate) => candidate.dataset.id === focusId);
  (row || els.todayHead).focus();
}

async function runEdit(action, kind) {
  if (busy) return;
  // แก้แล้วกลับไปที่แถวเดิม ลบแล้วไปแถวข้างเคียง
  const focusId = kind === 'delete' ? neighbourRowId(editing.id) : editing.id;
  setBusy(true, kind);
  let failure = null;
  try {
    await action();
  } catch (err) {
    failure = describeEditFailure(err instanceof ApiError ? err.status : undefined, kind);
  } finally {
    setBusy(false);
  }
  els.confirm.close();
  if (!failure) {
    if (kind === 'delete') undoBar.hide();
    els.editor.close();
    await reloadAndRestoreFocus(focusId, kind);
    profileStale = true;
    void loadProfile();
    void walletsPanel.load();
    return;
  }
  if (failure.closeAndReload) {
    if (kind === 'delete') undoBar.hide();
    els.editor.close();
    await reloadAndRestoreFocus(focusId, kind);
    profileStale = true;
    void loadProfile();
    void walletsPanel.load();
    setBanner(failure.message);
    return;
  }
  els.error.textContent = failure.message;
  els.error.hidden = false;
  revealError(els.error);
}

els.form.addEventListener('submit', (event) => {
  event.preventDefault();
  const body = {
    amount: parseAmountText(els.amount.value),
    categoryId: els.category.value,
    occurredOn: els.date.value,
    note: els.note.value,
  };
  // ส่ง walletId เฉพาะเมื่อผู้ใช้เห็นช่องกระเป๋า ไม่ส่ง = server ไม่แตะกระเป๋าเดิม
  if (!els.editWalletRow.hidden) body.walletId = els.editWallet.value;
  void runEdit(() => api.updateTransaction(editing.id, body), 'save');
});

// ใช้ dialog ของเราเองแทน confirm ของเบราว์เซอร์ เพื่อแสดงรายละเอียดรายการที่จะลบ
els.deleteButton.addEventListener('click', () => {
  const target = describeDeleteTarget(editing);
  els.confirmTitle.textContent = target.title;
  els.confirmCategory.textContent = target.category;
  els.confirmAmount.textContent = target.amount;
  els.confirmDate.textContent = target.date;
  els.confirmNote.textContent = target.note;
  els.confirmNote.hidden = !target.note;
  els.confirm.showModal();
});

els.confirmCancel.addEventListener('click', () => els.confirm.close());
els.confirmOk.addEventListener('click', () => runEdit(() => api.deleteTransaction(editing.id), 'delete'));
els.confirm.addEventListener('cancel', (event) => {
  if (busy) event.preventDefault();
});

els.cancelButton.addEventListener('click', () => els.editor.close());
// กัน Esc ปิด dialog ระหว่างรอ request ไม่งั้นผลลัพธ์จะไม่มีที่แสดง
els.editor.addEventListener('cancel', (event) => {
  if (busy) event.preventDefault();
});
els.month.addEventListener('change', () => loadMonth({ reset: true }));
els.swipeHintDismiss.addEventListener('click', () => {
  // ปุ่มนี้กำลังจะซ่อน focus ต้องมีที่ไปต่อ ไม่ใช้ช่องเดือนเพราะ iOS อาจเปิดตัวเลือกเดือนเอง
  els.pageTitle.focus();
  dismissSwipeHint();
});
els.monthContextToday.addEventListener('click', () => {
  els.month.value = currentMonth(new Date());
  // ปุ่มนี้กำลังจะซ่อน focus ต้องมีที่ไปต่อ ไม่ใช้ช่องเดือนเพราะ iOS อาจเปิดตัวเลือกเดือนเอง
  els.pageTitle.focus();
  void loadMonth({ reset: true });
});

// ถอด enter ก่อนกรอง ไม่งั้นแถวที่สร้างใหม่จะเล่นแอนิเมชันเข้าฉากตาม CSS แล้วกระพริบตอนพิมพ์
function refilter() {
  els.list.classList.remove('enter');
  renderList();
}
for (const control of [els.search, els.filterType, els.filterCategory, els.filterWallet]) {
  control.addEventListener('input', refilter);
}

for (const tab of els.tabs) {
  tab.addEventListener('click', () => {
    chartType = tab.dataset.type;
    renderChart();
  });
}

els.exportButton.addEventListener('click', async () => {
  if (exporting || !api) return;
  const month = els.month.value;
  if (!month) {
    els.exportStatus.textContent = t(getLang(), 'web.export.pickMonth');
    return;
  }
  exporting = true;
  els.exportButton.disabled = true;
  els.exportStatus.textContent = t(getLang(), 'web.export.preparing');
  // เปลี่ยนเดือนระหว่างรอแล้ว loadMonth ล้างสถานะไปแล้ว อย่าเขียนสถานะของเดือนเก่าทับ
  const setExportStatus = (text) => {
    if (month === els.month.value) els.exportStatus.textContent = text;
  };
  try {
    const { path } = await api.createExport(month);
    // browser ในแอป LINE ดาวน์โหลดไฟล์ไม่ได้ จึงเปิดลิงก์ใน browser ภายนอก
    liff.openWindow({ url: new URL(path, window.location.origin).href, external: true });
    setExportStatus(t(getLang(), 'web.export.opened'));
  } catch (err) {
    setExportStatus(describeExportFailure(err instanceof ApiError ? err.status : undefined));
  } finally {
    exporting = false;
    els.exportButton.disabled = false;
  }
});

async function saveBudget({ row, amount, month }) {
  try {
    await api.setBudget(row.categoryId, { month, amount });
  } catch (err) {
    return { ok: false, status: err instanceof ApiError ? err.status : undefined };
  }
  return { ok: true };
}

// บันทึกงบต่อวันผ่าน settings; null = กลับไปใช้ค่าอัตโนมัติ
async function saveDailyBudget(dailyBudget) {
  try {
    await api.updateSettings({ dailyBudget });
  } catch (err) {
    return { ok: false, status: err instanceof ApiError ? err.status : undefined };
  }
  return { ok: true };
}

const dailySheet = createDailySheet({
  els: {
    dialog: els.dailySheet, form: els.dailyForm, title: els.dailyTitle, amount: els.dailyAmount, hint: els.dailyHint,
    error: els.dailyError, save: els.dailySave, auto: els.dailyAuto, cancel: els.dailyCancel,
  },
  onSave: saveDailyBudget,
  onSaved: () => loadMonth(),
});
// ส่วนหัวกับปุ่มตั้งงบเป็นปุ่มคนละตัวในการ์ดเดียวกัน (ห้ามปุ่มซ้อนปุ่ม) จึงฟังแยก
for (const trigger of [els.todayHead, els.todayAction]) {
  trigger.addEventListener('click', () => {
    if (lastToday) dailySheet.open(lastToday);
  });
}
els.todayItems.addEventListener('click', (event) => {
  const button = event.target.closest('.today-item');
  if (!button) return;
  const item = lastTransactions.find((transaction) => transaction.id === button.dataset.id);
  if (item) void openEditor(item, 'today');
});
els.todayMore.addEventListener('click', () => {
  // ตัวแรกที่ซ่อนอาจถูกตัวกรองซ่อนในรายการด้านล่างด้วย จึงหาตัวแรกที่แถวยังอยู่จริง
  const hiddenIds = JSON.parse(els.todayMore.dataset.hiddenIds || '[]');
  const rows = [...els.list.querySelectorAll('.row')];
  const row = hiddenIds.map((id) => rows.find((candidate) => candidate.dataset.id === id)).find(Boolean);
  if (row) {
    // เลื่อนไปแถวแรกที่การ์ดซ่อนไว้ เพื่อให้ผู้ใช้ไล่ต่อจากตรงนั้นได้ทันที
    row.scrollIntoView?.({ block: 'center' });
    row.querySelector('.row-button').focus();
    return;
  }
  // ตัวกรองซ่อนแถววันนี้ในรายการด้านล่าง ไม่มีที่ให้เลื่อนไป จึงขยายในการ์ดแทน
  const shownBefore = els.todayItems.querySelectorAll('.today-item').length;
  todayExpanded = true;
  rerenderToday();
  // ปุ่ม "ดูอีก" ถูกซ่อนไปแล้ว ถ้าไม่ย้าย focus จะตกไปที่ body
  (els.todayItems.querySelectorAll('.today-item')[shownBefore] || els.todayHead).focus();
});

const budgetSheet = createBudgetSheet({
  doc: document,
  els: {
    dialog: els.budgetEditor, form: els.budgetForm, badge: els.budgetSheetBadge, title: els.budgetTitle, sub: els.budgetSheetSub,
    previewBefore: els.budgetPreviewBefore, previewAfter: els.budgetPreviewAfter, amount: els.budgetAmount,
    minus: els.budgetMinus, plus: els.budgetPlus, chips: els.budgetChips, scope: els.budgetScope, busy: els.budgetBusy,
    error: els.budgetError, errorTitle: els.budgetErrorTitle, errorText: els.budgetErrorText, remove: els.budgetRemove,
    submit: els.budgetSubmit, close: els.budgetCancel, confirm: els.budgetRemoveConfirm, confirmTitle: els.budgetConfirmTitle,
    confirmBody: els.budgetConfirmBody, confirmCancel: els.budgetConfirmCancel, confirmOk: els.budgetConfirmOk,
  },
  badgeFor,
  getMonth: () => els.month.value,
  onSubmit: saveBudget,
  // งบเปลี่ยนสูตรงบอัตโนมัติของวันนี้ จึงต้องโหลดการ์ดวันนี้ใหม่ด้วย
  onSaved: ({ row }) => loadMonth({ focusCategoryId: row.categoryId }),
});

function openBudgetEditor(row) {
  if (!els.month.value) return;
  budgetSheet.open(row);
}
els.budgetsRetry.addEventListener('click', () => {
  els.budgetsError.hidden = true;
  budgetsLoading.set(true);
  void loadBudgets();
});
els.trendRetry.addEventListener('click', () => {
  els.trendError.hidden = true;
  trendLoading.set(true);
  void loadTrend({ animate: true });
});
els.profileRetry.addEventListener('click', () => {
  els.profileError.hidden = true;
  profileLoading.set(true);
  void loadProfile();
});
// closeWindow ใช้ได้เฉพาะในแอป LINE
els.profileClose.addEventListener('click', () => {
  if (liff.isInClient()) liff.closeWindow();
});

function renderRecurring(rules, focusRuleId = null) {
  els.recurringRows.replaceChildren();
  recurringLoading.set(false);
  els.recurringError.hidden = true;
  els.recurringAdd.disabled = false;
  els.recurringOpen.disabled = false;
  els.recurring.hidden = false;
  els.recurringEmpty.hidden = rules.length > 0;
  for (const row of recurringRows(rules, categories)) {
    const item = document.createElement('li');
    item.className = `recurring-row ${row.type}${row.active ? '' : ' paused'}`;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'recurring-button';
    // ตัวแถวแสดงแค่บางส่วน screen reader จึงได้ข้อความเต็มรวมเงื่อนไขวันที่ 29-31 จาก aria-label
    button.setAttribute('aria-label', `${row.title} ${row.text}`);
    const cal = document.createElement('span');
    cal.className = 'recurring-cal';
    cal.setAttribute('aria-hidden', 'true');
    const calLabel = document.createElement('small');
    calLabel.textContent = t(getLang(), 'web.recurring.dayLabel');
    const calDay = document.createElement('b');
    calDay.textContent = String(row.dayOfMonth);
    cal.append(calLabel, calDay);
    const name = document.createElement('span');
    name.className = 'recurring-name';
    name.textContent = row.name;
    const amount = document.createElement('span');
    amount.className = 'recurring-amount';
    amount.textContent = row.amountText;
    const sub = document.createElement('span');
    sub.className = 'recurring-sub';
    sub.textContent = row.subtitle;
    if (!row.active) {
      const paused = document.createElement('span');
      paused.className = 'recurring-paused';
      paused.textContent = t(getLang(), 'web.recurring.paused');
      sub.append(paused);
    }
    button.append(cal, name, amount, sub);
    button.addEventListener('click', () => openRecurringEditor(row));
    item.append(button);
    els.recurringRows.append(item);
    if (focusRuleId === row.id) button.focus();
  }
}

function showRecurringError(err) {
  els.recurringRows.replaceChildren();
  recurringLoading.set(false);
  els.recurringEmpty.hidden = true;
  els.recurringAdd.disabled = false;
  els.recurringOpen.disabled = false;
  els.recurring.hidden = false;
  const loginRequired = err instanceof ApiError && err.status === 401;
  els.recurringErrorText.textContent = loginRequired ? loginRequiredMessage() : t(getLang(), 'web.recurring.loadFailed');
  els.recurringRetry.hidden = loginRequired;
  els.recurringError.hidden = false;
}

// รายการประจำไม่ผูกกับเดือน โหลดแยกจากรายการและงบ และไม่ throw
async function loadRecurring({ focusRuleId = null, focusAdd = false } = {}) {
  const requestId = recurringGuard.start();
  if (focusRuleId || focusAdd) pendingRecurringFocus = { focusRuleId, focusAdd };
  try {
    const { rules } = await api.listRecurring();
    // โหลดซ้อนกัน ผลที่ช้ากว่าและเก่ากว่าต้องไม่มาทับ
    if (!recurringGuard.isCurrent(requestId)) return;
    const focus = pendingRecurringFocus ?? { focusRuleId: null, focusAdd: false };
    pendingRecurringFocus = null;
    renderRecurring(rules, focus.focusRuleId);
    if (focus.focusAdd) els.recurringAdd.focus();
  } catch (err) {
    if (recurringGuard.isCurrent(requestId)) {
      // error render ไม่มีแถวให้ focus ต้องล้าง ไม่ให้ค้างไปโหลดถัดไป
      pendingRecurringFocus = null;
      showRecurringError(err);
    }
  }
}

function openRecurringEditor(row = null) {
  editingRecurring = row;
  els.recurringEditorTitle.textContent = t(getLang(), row ? 'web.recurring.editTitle' : 'web.recurring.addTitle');
  showCategoryOptions(els.recurringCategory, row ? row.categoryId : null);
  if (!row && els.recurringCategory.options.length > 0) els.recurringCategory.selectedIndex = 0;
  els.recurringAmount.value = row ? String(row.amount) : '';
  els.recurringDay.value = row ? String(row.dayOfMonth) : '';
  els.recurringNote.value = row ? row.note : '';
  els.recurringActive.checked = row ? row.active : true;
  els.recurringDelete.hidden = !row;
  els.recurringBusy.hidden = true;
  els.recurringEditorError.hidden = true;
  els.recurringEditor.showModal();
}

function setRecurringBusy(isBusy, kind) {
  recurringBusy = isBusy;
  els.recurringSave.disabled = isBusy;
  els.recurringDelete.disabled = isBusy;
  els.recurringCancel.disabled = isBusy;
  els.recurringConfirmCancel.disabled = isBusy;
  els.recurringConfirmOk.disabled = isBusy;
  els.recurringConfirmOk.textContent = t(getLang(), isBusy && kind === 'delete' ? 'web.common.deleting' : 'web.common.delete');
  els.recurringBusy.hidden = !isBusy;
  els.recurringEditorError.hidden = true;
}

async function runRecurringAction(action, kind, focusRuleId = null) {
  if (recurringBusy) return;
  setRecurringBusy(true, kind);
  let failure = null;
  let failureStatus;
  try {
    await action();
  } catch (err) {
    failureStatus = err instanceof ApiError ? err.status : undefined;
    failure = describeRecurringFailure(failureStatus, kind);
  } finally {
    setRecurringBusy(false);
  }
  // ปิด dialog ยืนยันก่อน เพื่อให้ error แสดงในฟอร์มที่อยู่ข้างหลังได้
  els.recurringConfirm.close();
  // กฎถูกลบไปแล้ว: ปิดฟอร์ม โหลดใหม่ แล้วแจ้งที่สถานะหน้า เหมือนตัวแก้รายการ
  if (failure && shouldCloseRecurringEditor(failureStatus)) {
    els.recurringEditor.close();
    await loadRecurring();
    setBanner(failure);
    return;
  }
  if (failure) {
    els.recurringEditorError.textContent = failure;
    els.recurringEditorError.hidden = false;
    revealError(els.recurringEditorError);
    return;
  }
  els.recurringEditor.close();
  await loadRecurring({ focusRuleId, focusAdd: !focusRuleId });
}

els.recurringAdd.addEventListener('click', () => openRecurringEditor(null));
els.recurringForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const body = {
    categoryId: els.recurringCategory.value,
    amount: parseAmountText(els.recurringAmount.value),
    dayOfMonth: Number(els.recurringDay.value),
    note: els.recurringNote.value,
    active: els.recurringActive.checked,
  };
  const target = editingRecurring;
  void runRecurringAction(() => (target ? api.updateRecurring(target.id, body) : api.createRecurring(body)), 'save', target ? target.id : null);
});
// ถามยืนยันก่อนลบ เพื่อกันกดพลาด
els.recurringDelete.addEventListener('click', () => {
  els.recurringConfirmCategory.textContent = editingRecurring.title;
  els.recurringConfirmText.textContent = editingRecurring.text;
  els.recurringConfirm.showModal();
});
els.recurringConfirmCancel.addEventListener('click', () => els.recurringConfirm.close());
els.recurringConfirmOk.addEventListener('click', () => {
  const target = editingRecurring;
  void runRecurringAction(() => api.deleteRecurring(target.id), 'delete');
});
els.recurringConfirm.addEventListener('cancel', (event) => {
  if (recurringBusy) event.preventDefault();
});
els.recurringCancel.addEventListener('click', () => els.recurringEditor.close());
els.recurringEditor.addEventListener('cancel', (event) => {
  if (recurringBusy) event.preventDefault();
});
els.recurringEditor.addEventListener('close', () => {
  if (recurringBusy) els.recurringEditor.showModal();
});
installRipple(document);

els.bannerRetry.addEventListener('click', async () => {
  if (!api) {
    window.location.reload();
    return;
  }
  if (initialLoadDone) {
    void loadMonth({ reset: true });
    // กระเป๋าที่โหลดไม่ได้ทำให้ตัวกรองและลิงก์กระเป๋าหายไป จึงลองโหลดใหม่ด้วย
    if (!walletsPanel.isLoaded()) void walletsPanel.load();
    return;
  }
  // boot ล้มก่อนโหลดหมวดและรายการประจำเสร็จ โหลดแค่เดือนจะทิ้งแท็บอื่นว่าง จึงเริ่มโหลดทุกอย่างใหม่
  loadError = null;
  setBanner('');
  try {
    await loadAll();
    applyPendingListFilter();
  } catch (err) {
    showLoadError(err);
  }
});
els.recurringRetry.addEventListener('click', () => {
  els.recurringError.hidden = true;
  recurringLoading.set(true);
  void loadRecurring();
});

const goalsPanel = createGoalsPanel({
  doc: document,
  els: {
    title: document.getElementById('goals-title'),
    status: document.getElementById('goals-status'),
    loadingText: document.getElementById('goals-loading'),
    skeleton: document.getElementById('goals-skeleton'),
    error: document.getElementById('goals-error'),
    errorText: document.getElementById('goals-error-text'),
    retry: document.getElementById('goals-retry'),
    body: document.getElementById('goals-body'),
    hero: document.getElementById('goals-hero'),
    heroCount: document.getElementById('goals-hero-count'),
    heroSaved: document.getElementById('goals-hero-saved'),
    heroFill: document.getElementById('goals-hero-fill'),
    heroPercent: document.getElementById('goals-hero-percent'),
    heroRest: document.getElementById('goals-hero-rest'),
    rows: document.getElementById('goal-rows'),
    empty: document.getElementById('goals-empty'),
    closed: document.getElementById('goals-closed'),
    closedCount: document.getElementById('goals-closed-count'),
    closedRows: document.getElementById('goal-closed-rows'),
    add: document.getElementById('goal-add'),
    editor: document.getElementById('goal-editor'),
    editorForm: document.getElementById('goal-editor-form'),
    editorTitle: document.getElementById('goal-editor-title'),
    editorClose: document.getElementById('goal-editor-close'),
    editorName: document.getElementById('goal-editor-name'),
    editorTarget: document.getElementById('goal-editor-target'),
    editorDate: document.getElementById('goal-editor-date'),
    editorClosedRow: document.getElementById('goal-editor-closed-row'),
    editorClosed: document.getElementById('goal-editor-closed'),
    editorBusy: document.getElementById('goal-editor-busy'),
    editorError: document.getElementById('goal-editor-error'),
    editorSave: document.getElementById('goal-editor-save'),
    detail: document.getElementById('goal-detail'),
    detailTitle: document.getElementById('goal-detail-title'),
    detailClose: document.getElementById('goal-detail-close'),
    detailProgress: document.getElementById('goal-detail-progress'),
    detailEdit: document.getElementById('goal-detail-edit'),
    detailClosedNote: document.getElementById('goal-detail-closed-note'),
    detailForm: document.getElementById('goal-detail-form'),
    detailAmount: document.getElementById('goal-detail-amount'),
    detailDate: document.getElementById('goal-detail-date'),
    detailSave: document.getElementById('goal-detail-save'),
    detailBusy: document.getElementById('goal-detail-busy'),
    detailStatus: document.getElementById('goal-detail-status'),
    detailError: document.getElementById('goal-detail-error'),
    history: document.getElementById('goal-history'),
    historyLoading: document.getElementById('goal-history-loading'),
    historyError: document.getElementById('goal-history-error'),
    historyEmpty: document.getElementById('goal-history-empty'),
    historyLimit: document.getElementById('goal-history-limit'),
  },
  getApi: () => api,
});

const tabController = createTabController({
  doc: document,
  nav: document.getElementById('bottom-nav'),
  titleEl: document.getElementById('page-title'),
  monthEl: els.month,
  panelFor: (id) => document.getElementById(`panel-${id}`),
  onBeforeChange: (id) => tabScroll.set(id, window.scrollY),
  onChange: (id) => {
    // ข้อความชั่วคราวหายเมื่อสลับแท็บ แต่ error โหลดข้อมูลต้องยังเห็นอยู่
    showStickyLoadError();
    updateMonthContext();
    window.scrollTo(0, tabScroll.get(id) ?? 0);
    if (id === 'list') replayClass(els.list, 'enter');
    if (id === 'summary') {
      playBars(window, els.chartRows);
      playBars(window, els.trendBars);
      replayClass(els.chartStack, 'sweep');
    }
    // ผู้ใช้อาจออมผ่านแชตระหว่างที่หน้าเว็บเปิดอยู่ จึงโหลดใหม่ทุกครั้งที่เข้าแท็บ
    if (id === 'goals') goalsPanel.refresh();
    if (id === 'profile') {
      refreshProfileOnEntry();
      // เพื่อนอาจเพิ่มเราจากอีกเครื่องระหว่างนั้น จึงโหลดรายชื่อใหม่ทุกครั้งที่เข้าแท็บ
      friendsPanel.refresh();
      // ยอดแยกกระเป๋าเปลี่ยนตามรายการที่บันทึกในแชต จึงโหลดใหม่ทุกครั้งที่เข้าแท็บ
      void walletsPanel.load();
      settingsPanel.ensureLoaded();
    }
  },
});
tabController.select(DEFAULT_TAB);

// ลิงก์จากการ์ดในแชต: โหลดเดือนของรายการแล้วเปิดตัวแก้ไข ถ้าโหลดพังให้ banner เดิมบอกเอง
function openLinkedTransaction(link) {
  if (loadError) return;
  const item = lastTransactions.find((transaction) => transaction.id === link.id);
  if (item) {
    void openEditor(item);
  } else {
    setBanner(t(getLang(), 'web.list.linkedMissing'));
  }
}

// หารบิลเป็นฟังก์ชันเสริม เปิดเป็นหน้าแยกที่ไม่มีแท็บของเว็บหลัก และย้ายส่วนเพื่อนมาไว้ในหน้าเดียวกัน
function enterBillsPage() {
  document.getElementById('app').classList.add('bills-page');
  document.getElementById('bottom-nav').hidden = true;
  for (const panel of document.querySelectorAll('.panel')) panel.hidden = panel.id !== 'panel-bills';
  document.getElementById('page-title').textContent = t(getLang(), 'web.title.bills');
  els.month.hidden = true;
  document.getElementById('panel-bills').append(document.getElementById('friends'));
  document.getElementById('bills-home').hidden = false;
  // ส่วนเพื่อนย้ายมาอยู่ในหน้าบิลแล้ว ลิงก์ไปหน้าบิลจึงไม่มีประโยชน์
  document.getElementById('friends-bills-link').hidden = true;
}

// ชื่อหมวดฝังอยู่ในรายการ งบ และรายการประจำ จึงโหลดใหม่ให้ตรงกับชื่อล่าสุด (loader ไม่ throw จึงไม่กระทบผลการแก้หมวด)
function refreshAfterCategoryChange() {
  void loadMonth();
  void loadRecurring();
}

// หน้าย่อย (หมวดของฉัน รายการประจำ) ไม่อยู่ในแถบเมนูล่าง จึงซ่อนเมนูและมีปุ่มย้อนกลับพากลับแท็บเจ้าของหน้า
let activeSubPage = null;
// หน้าย่อยเพิ่ม history 1 รายการ ปุ่มย้อนกลับของเครื่องจะพากลับแท็บเจ้าของหน้าแทนการออกจาก LIFF
let subPageEntryPushed = false;

function pushSubPageEntry() {
  try {
    window.history.pushState({ subPage: true }, '');
    subPageEntryPushed = true;
  } catch {
    subPageEntryPushed = false;
  }
}

function enterSubPage(page) {
  if (!activeSubPage) tabScroll.set(tabController.current, window.scrollY);
  if (!activeSubPage) pushSubPageEntry();
  undoBar.hide();
  activeSubPage = page;
  document.getElementById('app').classList.add('sub-page');
  els.bottomNav.hidden = true;
  for (const panel of document.querySelectorAll('.panel')) panel.hidden = panel.id !== page.panelId;
  showSubPageLabels(page);
  els.month.hidden = true;
  updateMonthContext();
  els.pageBack.hidden = false;
  showStickyLoadError();
  window.scrollTo(0, 0);
  page.render?.();
  els.pageBack.focus();
}

// หน้าย่อยเก็บ key ไม่ใช่ข้อความ หัวข้อจึงตามภาษาตอนเปิดหน้า
function showSubPageLabels(page) {
  document.getElementById('page-title').textContent = t(getLang(), page.titleKey);
  els.pageBack.setAttribute('aria-label', t(getLang(), page.backLabelKey));
}

function leaveSubPage() {
  const page = activeSubPage;
  if (!page) return false;
  if (page.parent) {
    // หน้าลูกกลับไปหน้าแม่ ยังอยู่ในชุดหน้าย่อยเดิมจึงไม่แตะ history
    enterSubPage(page.parent);
    page.returnFocus.focus();
    return false;
  }
  activeSubPage = null;
  subPageEntryPushed = false;
  document.getElementById('app').classList.remove('sub-page');
  els.bottomNav.hidden = false;
  els.pageBack.hidden = true;
  document.getElementById(page.panelId).hidden = true;
  // controller ยังจำว่าอยู่แท็บเจ้าของหน้า จึงต้อง force ให้แสดง panel และหัวข้อกลับมา
  tabController.select(page.ownerTab, { force: true });
  flushLanguageReload();
  page.returnFocus.focus();
  // กลับจากหน้าย่อยหลังเที่ยงคืนต้องเช็กทั้งข้ามเดือนและข้ามวัน ไม่งั้นการ์ดค้างเป็นของเมื่อวาน
  checkDayRollover();
  return true;
}

// เทสต์โหลดโมดูลซ้ำบน document เดียวกัน รอบเก่าที่ช่องเดือนหลุดจาก DOM แล้วต้องไม่ทำอะไร
// รอปิดแผ่นแก้ไขและหน้าย่อยก่อน ไม่งั้นงบหรือรายการที่กำลังแก้อาจบันทึกผิดเดือน
function canReloadNow() {
  return Boolean(api) && els.month.isConnected && !activeSubPage
    && !document.getElementById('app').classList.contains('bills-page') && !document.querySelector('dialog[open]');
}

// ข้ามเที่ยงคืนในเดือนเดิม การ์ดวันนี้ค้างเป็นของเมื่อวาน จึงโหลดใหม่ (ข้ามเดือนให้ monthRollover จัดการ)
function checkDayRollover() {
  if (monthRollover.check()) return;
  if (canReloadNow() && isTodayStale(lastToday, new Date())) void loadMonth();
}

const monthRollover = createMonthRollover({
  canSwitch: canReloadNow,
  onRollover: (month) => {
    els.month.value = month;
    void loadMonth({ reset: true });
  },
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') checkDayRollover();
});
// event close ของ dialog ไม่ bubble จึงต้องฟังแบบ capture
document.addEventListener('close', () => {
  checkDayRollover();
  flushLanguageReload();
}, true);

const CATEGORIES_PAGE = {
  panelId: 'panel-categories',
  titleKey: 'web.title.categories',
  backLabelKey: 'web.back.budgets',
  ownerTab: 'budgets',
  returnFocus: els.categoriesOpen,
  render: () => categoriesPanel.render(),
};

const BUDGETS_ALL_PAGE = {
  panelId: 'panel-budget-all',
  titleKey: 'web.title.budgetsAll',
  backLabelKey: 'web.back.budgetsHome',
  ownerTab: 'budgets',
  returnFocus: els.budgetAllOpen,
};

openBudgetsAll = ({ tab = 'risk', focusSearch = false } = {}) => {
  budgetsAllPanel.show({ tab });
  enterSubPage(BUDGETS_ALL_PAGE);
  if (focusSearch) els.budgetAllSearch.focus();
};

const budgetBulkPanel = createBudgetBulkPanel({
  doc: document,
  els: {
    month: els.budgetBulkMonth, list: els.budgetBulkList, count: els.budgetBulkCount, delta: els.budgetBulkDelta, total: els.budgetBulkTotal,
    cancel: els.budgetBulkCancel, save: els.budgetBulkSave, result: els.budgetBulkResult, resultTitle: els.budgetBulkResultTitle,
    resultSub: els.budgetBulkResultSub, resultList: els.budgetBulkResultList, resultRetry: els.budgetBulkResultRetry,
    resultClose: els.budgetBulkResultClose,
  },
  setBudget: (categoryId, body) => api.setBudget(categoryId, body),
  onSaved: () => loadMonth(),
  onDone: ({ savedCount }) => {
    backFromSubPage();
    budgetsAllPanel.setSuccess(t(getLang(), `web.budget.bulkSaved.${savedCount === 1 ? 'one' : 'other'}`, { count: savedCount }));
  },
});

const BUDGET_BULK_PAGE = {
  panelId: 'panel-budget-bulk',
  titleKey: 'web.title.budgetBulk',
  backLabelKey: 'web.back.budgetsAll',
  ownerTab: 'budgets',
  returnFocus: els.budgetAllBulkOpen,
  parent: BUDGETS_ALL_PAGE,
};

function openBudgetsBulk({ first = 'risk' } = {}) {
  budgetBulkPanel.show({ budgets: latestBudgets, month: els.month.value, first });
  enterSubPage(BUDGET_BULK_PAGE);
}

els.budgetBulkCancel.addEventListener('click', () => backFromSubPage());

function enterCategoriesPage(page) {
  // ข้อความผลบันทึกรอบก่อนไม่ควรค้างมาตอนเข้าหน้าใหม่
  document.getElementById('category-status').textContent = '';
  enterSubPage(page);
}

// หน้าย่อยที่เปิดจากเมนูในแท็บ ฉัน กลับมาแท็บเดียวกัน
function mePage(panelId, titleKey, returnFocus) {
  return { panelId, titleKey, backLabelKey: 'web.back.me', ownerTab: 'profile', returnFocus };
}

const ME_CATEGORIES_PAGE = { ...CATEGORIES_PAGE, backLabelKey: 'web.back.me', ownerTab: 'profile', returnFocus: els.meCategoriesOpen };

els.categoriesOpen.addEventListener('click', () => enterCategoriesPage(CATEGORIES_PAGE));
els.meCategoriesOpen.addEventListener('click', () => enterCategoriesPage(ME_CATEGORIES_PAGE));
// ปุ่มย้อนกลับในหน้าต้องใช้ history ที่เพิ่มไว้ให้หมดด้วย ไม่งั้นต้องกดย้อนกลับของเครื่องสองครั้งถึงจะออก
function backFromSubPage() {
  const entryPushed = subPageEntryPushed;
  // ใช้ history entry ให้หมดเฉพาะตอนออกจากชุดหน้าย่อยจริง
  if (leaveSubPage() && entryPushed) window.history.back();
}

els.pageBack.addEventListener('click', backFromSubPage);
window.addEventListener('popstate', (event) => {
  // เทสต์โหลดโมดูลซ้ำบน window เดียวกัน ตัวฟังของรอบเก่าที่หน้าหลุดจาก DOM แล้วต้องไม่ทำอะไร
  if (!els.pageBack.isConnected || !activeSubPage || event.state?.subPage) return;
  if (activeSubPage.parent) {
    // entry ถูกใช้ไปแล้ว จึงเปิดหน้าแม่ใหม่พร้อมเพิ่ม entry ให้การกดย้อนครั้งถัดไปออกจากชุดหน้าย่อย
    const { parent } = activeSubPage;
    // ไม่ล้าง activeSubPage เพื่อไม่ให้ enterSubPage ทับตำแหน่งเลื่อนของแท็บด้วยของหน้าลูก
    pushSubPageEntry();
    enterSubPage(parent);
    return;
  }
  leaveSubPage();
});

const RECURRING_PAGE = mePage('panel-recurring', 'web.title.recurring', els.recurringOpen);

els.recurringOpen.addEventListener('click', () => enterSubPage(RECURRING_PAGE));

// เปิดแท็บ ฉัน ก่อน liff พร้อม หรือ loadAll ล้ม ส่วนเหล่านี้ยังไม่เคยโหลด จึงโหลดตอนเข้าหน้าถ้ายังไม่มีข้อมูล
const WALLETS_PAGE = {
  ...mePage('panel-wallets', 'web.title.wallets', els.walletsOpen),
  render: () => {
    if (!walletsPanel.isLoaded()) void walletsPanel.load();
  },
};
const NOTIFY_PAGE = { ...mePage('panel-notify', 'web.title.notify', els.notifyOpen), render: () => settingsPanel.ensureLoaded() };

els.walletsOpen.addEventListener('click', () => enterSubPage(WALLETS_PAGE));
els.notifyOpen.addEventListener('click', () => enterSubPage(NOTIFY_PAGE));

const languageOpen = document.getElementById('language-open');
const LANGUAGE_PAGE = {
  ...mePage('panel-language', 'web.settings.language.title', languageOpen),
  render: () => languagePicker.render(),
};
languageOpen.addEventListener('click', () => enterSubPage(LANGUAGE_PAGE));

const themeOpen = document.getElementById('theme-open');
const THEME_PAGE = { ...mePage('panel-theme', 'web.settings.theme.title', themeOpen), render: renderTheme };
themeOpen.addEventListener('click', () => enterSubPage(THEME_PAGE));

const FRIENDS_PAGE = { ...mePage('panel-friends', 'web.title.friends', els.friendsOpen), render: () => friendsPanel.ensureLoaded() };

els.friendsOpen.addEventListener('click', () => enterSubPage(FRIENDS_PAGE));

const TIPS_PAGE = mePage('panel-tips', 'web.title.tips', els.tipsOpen);

els.tipsOpen.addEventListener('click', () => enterSubPage(TIPS_PAGE));

// โหลดทุกอย่างที่หน้าต้องใช้ตอนเปิด ถ้าล้มกลางทาง ปุ่มลองใหม่ของ banner เรียกซ้ำจากต้น
async function loadAll() {
  loadAllStarted = true;
  setCategories((await api.listCategories()).categories);
  // เปิดส่วนรายการประจำพร้อมข้อความโหลดไว้ก่อน จะได้ไม่เด้งเข้ามาทีหลัง
  els.recurringEmpty.hidden = true;
  els.recurringError.hidden = true;
  recurringLoading.set(true);
  els.recurring.hidden = false;
  els.profileError.hidden = true;
  profileLoading.set(true);
  await Promise.all([loadMonth({ reset: true }), loadRecurring(), loadProfile(), walletsPanel.load()]);
  initialLoadDone = true;
}

// ลิงก์จากการ์ดตอบยอดที่ยังไม่ได้เลือกตัวกรอง เก็บไว้ให้ปุ่มลองใหม่ใช้ต่อเมื่อโหลดรอบแรกไม่สำเร็จ
let pendingListFilter = null;
let pendingLinkedWallet = null;
const walletLinkUnfiltered = () => t(getLang(), 'web.list.walletLinkUnfiltered');

function applyPendingListFilter() {
  if (!pendingListFilter) return;
  const listFilter = pendingListFilter;
  pendingListFilter = null;
  applyLinkedCategory(listFilter);
  // ตัวเลือกกระเป๋ามีหลัง walletsPanel.load() ใน loadAll เสร็จเท่านั้น จึงเลือกหลัง loadAll เหมือนหมวด
  applyLinkedWallet(listFilter);
}

// SQL จับคู่หมวดตามชื่อตรงๆ แต่ช่องค้นหาค้นทั้งชื่อหมวดและโน้ต จึงเลือกหมวดจริงแทนการใส่ชื่อในช่องค้นหา
function applyLinkedCategory({ category, query, type }) {
  if (!category) return;
  const matches = categories.filter((item) => item.name === category && (!type || item.type === type));
  if (matches.length === 1) {
    els.filterCategory.value = matches[0].id;
  } else if (!query) {
    els.search.value = category;
  }
  refilter();
}

// ช่องค้นหาไม่ค้นชื่อกระเป๋า จึงเลือกได้แค่ในตัวกรองกระเป๋า ซึ่งมีเฉพาะผู้ใช้หลายกระเป๋า ชื่อที่ไม่มีแล้วข้ามไป
function applyLinkedWallet({ wallet }) {
  if (!wallet) return;
  if (!walletsPanel.isLoaded()) {
    // เลือกให้ทีหลังเมื่อโหลดกระเป๋าสำเร็จ (ปุ่มลองใหม่ ตัวแก้ไข หรือส่วนกระเป๋าในโปรไฟล์)
    pendingLinkedWallet = wallet;
    // ข้อความโหลดข้อมูลไม่สำเร็จพร้อมปุ่มลองใหม่สำคัญกว่า ห้ามเขียนทับ
    if (loadError) return;
    // จำนวนรายการจึงอาจไม่ตรงกับการ์ด ต้องบอกผู้ใช้
    setBanner(walletLinkUnfiltered());
    return;
  }
  selectLinkedWallet(wallet);
}

function selectLinkedWallet(wallet) {
  if (els.filterWallet.hidden) return;
  const match = wallets.find((item) => item.name === wallet);
  if (!match) {
    // การ์ดเก่าอาจอ้างชื่อก่อนเปลี่ยนชื่อ จำนวนรายการที่เห็นจึงไม่ตรงกับการ์ด
    if (!loadError) setBanner(t(getLang(), 'web.list.walletLinkMissing', { wallet: displayWalletName(getLang(), wallet) }));
    return;
  }
  els.filterWallet.value = match.id;
  refilter();
}

// แถวเมนูที่ต้องมี api ก่อนใช้ได้ ระหว่างรอต้องบอกเหตุผลที่กดไม่ได้
const API_MENU_ROWS = [els.walletsOpen, els.notifyOpen, els.friendsOpen];
const menuRowHint = (button) => button.querySelector('.menu-row-sub');

for (const button of API_MENU_ROWS) {
  button.dataset.readyHint = menuRowHint(button).textContent;
  menuRowHint(button).textContent = t(getLang(), 'web.menu.preparing');
}

function enableApiMenuRows() {
  // แถวภาษาแสดงชื่อภาษาปัจจุบันเป็นข้อความรองอยู่แล้ว จึงเปิดปุ่มอย่างเดียว ไม่เปลี่ยนข้อความ
  document.getElementById('language-open').disabled = false;
  for (const button of API_MENU_ROWS) {
    button.disabled = false;
    menuRowHint(button).textContent = button.dataset.readyHint;
  }
}

function markApiMenuRowsUnavailable() {
  for (const button of API_MENU_ROWS) {
    if (button.disabled) menuRowHint(button).textContent = t(getLang(), 'web.menu.reopen');
  }
}

async function boot() {
  // ตัดสินก่อนรอ LIFF เพื่อไม่ให้เห็นเว็บหลักแวบขึ้นมาก่อนหน้าหารบิล
  const billsPage = isBillsPageLink(window.location.search);
  if (billsPage) enterBillsPage();
  // เลือกแท็บก่อนมี api จะได้ไม่เห็นแท็บรายการแวบขึ้นมา และไม่โหลดโปรไฟล์ซ้ำกับ loadAll
  else if (parseFriendLink(window.location.search)) {
    tabController.select('profile');
    // ฟอร์มค้นหาและข้อความ error ของลิงก์ชวนอยู่ในส่วนเพื่อน จึงเปิดหน้านี้เลย
    enterSubPage(FRIENDS_PAGE);
  }
  try {
    const config = await (
      await fetch('/api/config', {
        headers: NGROK_SKIP_WARNING_HEADERS,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      })
    ).json();
    await liff.init({ liffId: config.liffId });
    liffId = config.liffId;
    els.profileClose.hidden = !liff.isInClient();
    if (!liff.isLoggedIn()) {
      liff.login();
      return;
    }
    api = createApi({ fetchImpl: (...args) => fetch(...args), getIdToken: () => liff.getIDToken() });
    // ไม่รอผล หน้าหลักจะได้ไม่ช้าลงอีกหนึ่ง request ระหว่างนี้ใช้ภาษาที่ cache ไว้ โหลดไม่สำเร็จก็คงภาษาเดิม
    syncLanguage().catch(() => {});
    els.exportButton.disabled = false;
    document.getElementById('bill-new').disabled = false;
    // ส่วนเหล่านี้โหลดตอนเข้าแท็บหรือหน้าย่อย ต้องมี api ก่อน ไม่งั้นเปิดมาเป็นหน้าว่าง
    enableApiMenuRows();
    // อ่านลิงก์หลัง login สำเร็จ ไม่งั้นการเด้งไป login จะทำพารามิเตอร์หาย
    const link = parseEditLink(window.location.search);
    const friendCode = parseFriendLink(window.location.search);
    const billId = parseBillLink(window.location.search);
    const tabId = parseTabLink(window.location.search, TABS.map((tab) => tab.id));
    const listLink = parseListLink(window.location.search);
    // ล้างทุกพารามิเตอร์ รวมลิงก์ที่รหัสผิด ไม่ให้เปิดหน้าใหม่แล้วเจอลิงก์เดิมซ้ำ
    if (window.location.search) window.history.replaceState(null, '', window.location.pathname);
    if (billsPage) {
      if (billId) void billsPanel.focusBill(billId);
      billsPanel.ensureLoaded();
      friendsPanel.ensureLoaded();
      return;
    }
    // ลิงก์แก้ไขรายการและลิงก์ชวนเพื่อนมาก่อน ลิงก์จากการ์ดตอบยอดใช้เฉพาะตอนไม่มีสองอย่างนั้น
    // ลิงก์เปิดแท็บอื่นที่มีแค่เดือน (การ์ดสรุปรายเดือน) ใช้เดือนอย่างเดียว ไม่ใช่ตัวกรองแท็บรายการ
    const monthOnlyTabLink = Boolean(!link && !friendCode && tabId && tabId !== 'list' && listLink
      && !listLink.query && !listLink.category && !listLink.wallet && !listLink.type);
    const listFilter = !link && !friendCode && !monthOnlyTabLink ? listLink : null;
    const linkedMonth = (listFilter || (monthOnlyTabLink ? listLink : null))?.month;
    els.month.value = link && link.date ? link.date.slice(0, 7) : linkedMonth || currentMonth(new Date());
    // เริ่มก่อน loadAll เพื่อให้ลิงก์ชวนไม่หายเมื่อโหลดข้อมูลหลักไม่สำเร็จ (openAdd ไม่ throw)
    if (friendCode) {
      tabController.select('profile');
      // กันกรณีอ่านลิงก์ตอนต้นพลาด ไม่งั้นกล่องยืนยันเด้งทับเมนู
      if (!activeSubPage) enterSubPage(FRIENDS_PAGE);
      void friendsPanel.openAdd(friendCode);
    }
    if (listFilter) {
      // ตั้งตัวกรองก่อน loadAll เพื่อให้ render ครั้งแรกกรองให้เลย
      els.search.value = listFilter.query;
      els.filterType.value = listFilter.type;
      // ผู้ใช้เปิดหน้าย่อยไปแล้วระหว่างรอ liff จึงไม่สลับแท็บทับหน้านั้น
      if (!activeSubPage) tabController.select('list');
    } else if (tabId && !link && !friendCode && !activeSubPage) tabController.select(tabId);
    pendingListFilter = listFilter;
    await loadAll();
    // ภาษาจาก server มาถึงระหว่างโหลดรอบแรก ส่วนที่วาดไปแล้วเป็นภาษาเดิม จึงโหลดซ้ำหนึ่งรอบ
    if (reloadAfterBoot) {
      reloadAfterBoot = false;
      await reloadForLanguage();
    }
    applyPendingListFilter();
    // เปิดแท็บโปรไฟล์ก่อน boot เสร็จ ตอนนั้นยังไม่มี api จึงต้องโหลดเพื่อนและสวิตช์ตอนนี้
    if (tabController.current === 'profile') {
      friendsPanel.ensureLoaded();
      settingsPanel.ensureLoaded();
    }
    // ลิงก์ชวนเปิด dialog ของตัวเองแล้ว ไม่เปิดตัวแก้ไขรายการซ้อน
    if (link && !friendCode) openLinkedTransaction(link);
  } catch (err) {
    markApiMenuRowsUnavailable();
    showLoadError(err);
  }
}

void boot();
