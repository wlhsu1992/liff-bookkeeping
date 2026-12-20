const test = require('node:test');
const assert = require('node:assert');
const { load } = require('./helpers');

const L = load('Logic.js');
const opts = ['錢包', 'Eva', '維0'];
const base = { type: '支出', payer: 'Eva', amount: '120', item: '午餐', category: '食', date: '2026-12-20' };

test('合法輸入產生 record', () => {
  const r = L.validateRecordInput(base, opts);
  assert.equal(r.ok, true);
  assert.deepEqual({ ...r.record }, { type: '支出', payer: 'Eva', amount: 120, item: '午餐', category: '食', date: '2026-12-20' });
});

test('金額規則', () => {
  for (const bad of ['1,200', '12.5', '0', '-5', '', 'abc', undefined])
    assert.equal(L.validateRecordInput({ ...base, amount: bad }, opts).error, '金額須為正整數', String(bad));
  assert.equal(L.validateRecordInput({ ...base, amount: ' 120 ' }, opts).record.amount, 120);
});

test('項目長度以 code point 計', () => {
  assert.ok(L.validateRecordInput({ ...base, item: '🍜'.repeat(10) }, opts).ok);
  assert.equal(L.validateRecordInput({ ...base, item: '🍜'.repeat(11) }, opts).error, '項目須為 1–10 字');
  assert.equal(L.validateRecordInput({ ...base, item: '   ' }, opts).error, '項目須為 1–10 字');
  assert.equal(L.validateRecordInput({ ...base, item: ' 午餐 ' }, opts).record.item, '午餐');
});

test('支出必選分類、收入可不選', () => {
  assert.equal(L.validateRecordInput({ ...base, category: '' }, opts).error, '請選擇分類');
  assert.equal(L.validateRecordInput({ ...base, category: '未選取' }, opts).error, '請選擇分類');
  assert.equal(L.validateRecordInput({ ...base, type: '收入', category: '' }, opts).record.category, '未選取');
  assert.equal(L.validateRecordInput({ ...base, type: '收入', category: '樂' }, opts).record.category, '樂');
  assert.equal(L.validateRecordInput({ ...base, type: '收入', category: '亂填' }, opts).error, '請選擇分類');
});

test('類型、誰先付、日期', () => {
  assert.equal(L.validateRecordInput({ ...base, type: '轉帳' }, opts).error, '項目類型無效');
  assert.equal(L.validateRecordInput({ ...base, payer: '安' }, opts).error, '誰先付無效');
  assert.equal(L.validateRecordInput({ ...base, date: '2026/12/20' }, opts).error, '日期格式錯誤');
  assert.equal(L.validateRecordInput({ ...base, date: '2026-02-31' }, opts).error, '日期格式錯誤');
});

test('findTargetRow 找第一個空白、含中間空列', () => {
  assert.equal(L.findTargetRow(['收入', '支出', '', '收入', ''], 2), 4);
  assert.equal(L.findTargetRow(['收入', ' ', '支出'], 2), 3);
  assert.equal(L.findTargetRow(['收入', '支出'], 2), 4);
  assert.equal(L.findTargetRow([], 2), 2);
});

test('formatMoney', () => {
  assert.equal(L.formatMoney(1245), '$1,245');
  assert.equal(L.formatMoney(0), '$0');
  assert.equal(L.formatMoney(-50), '-$50');
  assert.equal(L.formatMoney(1234567), '$1,234,567');
});

test('formatRecordText', () => {
  const r = L.validateRecordInput(base, opts).record;
  assert.equal(L.formatRecordText(r, 7959), '✅ 已記帳｜支出・食｜午餐 $120（Eva 先付）2026/12/20｜錢包餘額 $7,959');
  const inc = L.validateRecordInput({ ...base, type: '收入', payer: '維0', amount: '6000', item: '維0存入', category: '' }, opts).record;
  assert.equal(L.formatRecordText(inc, 8079), '✅ 已記帳｜收入｜維0存入 $6,000（維0 先付）2026/12/20｜錢包餘額 $8,079');
});

test('recordToCells：A–H 整列，項目強制為文字、A 重設、H 清空', () => {
  const r = L.validateRecordInput({ ...base, item: '7-11' }, opts).record;
  const at = new Date('2026-12-20T04:05:06Z');
  const cells = L.recordToCells(r, at, 'text');
  assert.deepEqual(cells, [false, '支出', 'Eva', 120, "'7-11", '食', '2026-12-20 12:05:06', '']);
  assert.equal(L.recordToCells(r, at, 'date')[6], at);
});

test('金額上限 9 位數', () => {
  assert.equal(L.validateRecordInput({ ...base, amount: '999999999' }, opts).record.amount, 999999999);
  assert.equal(L.validateRecordInput({ ...base, amount: '1000000000' }, opts).error, '金額不可超過 999,999,999');
});
