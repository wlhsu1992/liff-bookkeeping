// ===== 純邏輯（可在 Node 測試；GAS 中為全域函式） =====

var TZ_OFFSET_MS = 8 * 3600 * 1000; // Asia/Taipei，UTC+8，無日光節約
var CATEGORIES = ['食', '住', '行', '樂', '其他'];
var UNSELECTED = '未選取';
var WALLET = '錢包';
var MAX_AMOUNT = 999999999;

function isDate_(v) {
  return Object.prototype.toString.call(v) === '[object Date]' && !isNaN(v.getTime());
}

function pad2_(n) {
  return (n < 10 ? '0' : '') + n;
}

function taipeiParts(d) {
  var t = new Date(d.getTime() + TZ_OFFSET_MS);
  return {
    y: t.getUTCFullYear(), M: t.getUTCMonth() + 1, d: t.getUTCDate(),
    h: t.getUTCHours(), m: t.getUTCMinutes(), s: t.getUTCSeconds()
  };
}

function taipeiDate_(y, M, d, h, m, s) {
  return new Date(Date.UTC(y, M - 1, d, h || 0, m || 0, s || 0) - TZ_OFFSET_MS);
}

function parseCellDate(v) {
  if (isDate_(v)) return v;
  if (typeof v !== 'string') return null;
  var m = v.trim().match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
  if (!m) return null;
  var y = +m[1], M = +m[2], d = +m[3];
  var out = taipeiDate_(y, M, d, +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
  var p = taipeiParts(out);
  if (p.y !== y || p.M !== M || p.d !== d) return null; // 例如 2026-02-31
  return out;
}

function monthKey(d) {
  var p = taipeiParts(d);
  return p.y + '-' + pad2_(p.M);
}

function formatTaipei(d, pattern) {
  var p = taipeiParts(d);
  var date = p.y + '-' + pad2_(p.M) + '-' + pad2_(p.d);
  if (pattern === 'yyyy/MM/dd') return date.replace(/-/g, '/');
  return date + ' ' + pad2_(p.h) + ':' + pad2_(p.m) + ':' + pad2_(p.s);
}

function composeRecordedAt(dateStr, now) {
  var day = parseCellDate(dateStr);
  var dp = taipeiParts(day), np = taipeiParts(now);
  return taipeiDate_(dp.y, dp.M, dp.d, np.h, np.m, np.s);
}

function toCellDate(d, mode) {
  return mode === 'text' ? formatTaipei(d, 'yyyy-MM-dd HH:mm:ss') : d;
}

function str_(v) {
  return v === null || v === undefined ? '' : String(v).trim();
}

function rowFromValues(values, rowNumber) {
  var amount = typeof values[3] === 'number' ? values[3] : Number(str_(values[3]).replace(/[$,]/g, '') || NaN);
  return {
    row: rowNumber,
    paid: values[0] === true,
    type: str_(values[1]),
    payer: str_(values[2]),
    amount: isFinite(amount) && amount > 0 ? amount : null,
    item: str_(values[4]),
    category: str_(values[5]),
    recordedAt: parseCellDate(values[6]),
    settledAt: parseCellDate(values[7])
  };
}

// ===== 記帳驗證 =====

function validateRecordInput(input, payerOptions) {
  var fail = function (msg) { return { ok: false, error: msg }; };
  input = input || {};
  var type = str_(input.type);
  if (type !== '收入' && type !== '支出') return fail('項目類型無效');
  var payer = str_(input.payer);
  if (payerOptions.indexOf(payer) < 0) return fail('誰先付無效');
  var amountStr = str_(input.amount);
  if (!/^\d+$/.test(amountStr) || Number(amountStr) < 1) return fail('金額須為正整數');
  if (Number(amountStr) > MAX_AMOUNT) return fail('金額不可超過 999,999,999');
  var item = str_(input.item);
  var len = Array.from(item).length;
  if (len < 1 || len > 10) return fail('項目須為 1–10 字');
  var category = str_(input.category);
  if (type === '收入' && (category === '' || category === UNSELECTED)) {
    category = UNSELECTED;
  } else if (CATEGORIES.indexOf(category) < 0) {
    return fail('請選擇分類');
  }
  var date = str_(input.date);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !parseCellDate(date)) return fail('日期格式錯誤');
  return { ok: true, record: { type: type, payer: payer, amount: Number(amountStr), item: item, category: category, date: date } };
}

// 寫入試算表的一整列 A–H：A 重設為未勾、項目加 ' 前綴避免被轉成日期／數字／公式、H 清空
function recordToCells(record, recordedAt, dateMode) {
  return [false, record.type, record.payer, record.amount, "'" + record.item, record.category,
    toCellDate(recordedAt, dateMode), ''];
}

function findTargetRow(bColumn, firstRow) {
  for (var i = 0; i < bColumn.length; i++) {
    if (str_(bColumn[i]) === '') return firstRow + i;
  }
  return firstRow + bColumn.length;
}

function formatMoney(n) {
  var s = String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return (n < 0 ? '-$' : '$') + s;
}

function formatRecordText(record, balance) {
  var kind = record.type + (record.category && record.category !== UNSELECTED ? '・' + record.category : '');
  return '✅ 已記帳｜' + kind + '｜' + record.item + ' ' + formatMoney(record.amount) +
    '（' + record.payer + ' 先付）' + record.date.replace(/-/g, '/') + '｜錢包餘額 ' + formatMoney(balance);
}

// ===== 統計 =====

function validRows_(rows) {
  return rows.filter(function (r) { return (r.type === '收入' || r.type === '支出') && r.amount !== null; });
}

function walletBalance(rows) {
  return validRows_(rows).reduce(function (sum, r) { return sum + (r.type === '收入' ? r.amount : -r.amount); }, 0);
}

function unpaidItems(rows, name) {
  return validRows_(rows)
    .filter(function (r) { return r.type === '支出' && r.payer === name && !r.paid; })
    .sort(function (a, b) { return a.row - b.row; });
}

function computeStats(rows, now, names) {
  var month = monthKey(now);
  var expenses = validRows_(rows).filter(function (r) {
    return r.type === '支出' && r.recordedAt && monthKey(r.recordedAt) === month;
  });
  var total = expenses.reduce(function (s, r) { return s + r.amount; }, 0);
  var pct = function (a) { return total === 0 ? 0 : Math.round(a / total * 1000) / 10; };
  var sumWhere = function (pred) { return expenses.filter(pred).reduce(function (s, r) { return s + r.amount; }, 0); };
  var categories = CATEGORIES.map(function (c) {
    var a = sumWhere(function (r) { return r.category === c; });
    return { name: c, amount: a, pct: pct(a) };
  });
  var uncategorized = sumWhere(function (r) { return CATEGORIES.indexOf(r.category) < 0; });
  if (uncategorized > 0) categories.push({ name: '未分類', amount: uncategorized, pct: pct(uncategorized) });
  var unpaid = names.map(function (n) {
    var items = unpaidItems(rows, n);
    return { name: n, amount: items.reduce(function (s, r) { return s + r.amount; }, 0), count: items.length };
  });
  return { month: month, total: total, categories: categories, unpaid: unpaid, balance: walletBalance(rows) };
}

if (typeof module !== 'undefined') {
  module.exports = { parseCellDate: parseCellDate, monthKey: monthKey, formatTaipei: formatTaipei,
    composeRecordedAt: composeRecordedAt, toCellDate: toCellDate, rowFromValues: rowFromValues, taipeiParts: taipeiParts,
    validateRecordInput: validateRecordInput, findTargetRow: findTargetRow, formatMoney: formatMoney,
    formatRecordText: formatRecordText, recordToCells: recordToCells, walletBalance: walletBalance, unpaidItems: unpaidItems, computeStats: computeStats };
}
