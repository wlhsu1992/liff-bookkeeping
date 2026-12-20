const test = require('node:test');
const assert = require('node:assert');
const { load } = require('./helpers');

const L = load('Logic.js');

test('parseCellDate 文字日期以台北時區解讀', () => {
  assert.equal(L.parseCellDate('2026-12-14 19:12:00').toISOString(), '2026-12-14T11:12:00.000Z');
  assert.equal(L.parseCellDate('2026/12/03 08:00:00').toISOString(), '2026-12-03T00:00:00.000Z');
  assert.equal(L.parseCellDate('2026-12-03').toISOString(), '2026-12-02T16:00:00.000Z');
  assert.equal(L.parseCellDate(''), null);
  assert.equal(L.parseCellDate(null), null);
  assert.equal(L.parseCellDate('abc'), null);
});

test('parseCellDate Date 原樣回傳', () => {
  const d = new Date('2026-12-14T11:12:00Z');
  assert.equal(L.parseCellDate(d), d);
});

test('monthKey 跨月以台北時間為準', () => {
  assert.equal(L.monthKey(new Date('2026-12-31T15:30:00Z')), '2026-12'); // 台北 23:30
  assert.equal(L.monthKey(new Date('2026-12-31T16:10:00Z')), '2027-01'); // 台北 00:10
});

test('formatTaipei 兩種格式', () => {
  const d = new Date('2026-12-31T16:10:05Z');
  assert.equal(L.formatTaipei(d, 'yyyy-MM-dd HH:mm:ss'), '2027-01-01 00:10:05');
  assert.equal(L.formatTaipei(d, 'yyyy/MM/dd'), '2027/01/01');
});

test('composeRecordedAt 日期取表單、時間取現在', () => {
  const d = L.composeRecordedAt('2026-12-18', new Date('2026-12-20T04:05:06Z')); // 台北 12:05:06
  assert.equal(L.formatTaipei(d, 'yyyy-MM-dd HH:mm:ss'), '2026-12-18 12:05:06');
});

test('toCellDate text 與 date 模式', () => {
  const d = new Date('2026-12-20T04:05:06Z');
  assert.equal(L.toCellDate(d, 'text'), '2026-12-20 12:05:06');
  assert.equal(L.toCellDate(d, 'date'), d);
});

test('rowFromValues 髒資料不丟例外', () => {
  const r = L.rowFromValues([false, '支出', '未選取', '', ' 午餐 ', '未選取', '', ''], 9);
  assert.deepEqual([r.row, r.amount, r.item, r.recordedAt, r.paid], [9, null, '午餐', null, false]);
  const r2 = L.rowFromValues([true, '支出', 'Eva', 395, '六里屯', '食', '2026-12-14 19:12:00', ''], 3);
  assert.equal(r2.paid, true);
  assert.equal(r2.amount, 395);
  assert.equal(r2.recordedAt.toISOString(), '2026-12-14T11:12:00.000Z');
  assert.equal(L.rowFromValues([false, '支出', 'Eva', 'abc', 'x', '食', '', ''], 4).amount, null);
});
