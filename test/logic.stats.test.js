const test = require('node:test');
const assert = require('node:assert');
const { load } = require('./helpers');

const L = load('Logic.js');
const plain = (x) => JSON.parse(JSON.stringify(x));

// 試算表 2026-12-20 的實際資料（人名已改為 Eva／維0）
const rows = [
  [false, '收入', '錢包', 324, '錢包結餘', '未選取', '2026-12-14 19:12:00', ''],
  [true, '支出', 'Eva', 395, '六里屯', '食', '2026-12-14 19:12:00', '2026-12-19 23:21:19'],
  [true, '支出', 'Eva', 85, '鮮茶道', '食', '2026-12-14 19:12:00', '2026-12-19 23:21:20'],
  [true, '支出', 'Eva', 765, '11月電費', '住', '2026-12-14 19:12:00', '2026-12-19 23:19:52'],
  [false, '收入', 'Eva', 3000, 'eva存入', '未選取', '2026-12-14 19:12:00', ''],
  [false, '收入', '維0', 6000, '維0存入', '未選取', '2026-12-14 19:12:00', ''],
  [false, '', '未選取', '', '', '未選取', '', ''],
].map((v, i) => L.rowFromValues(v, i + 2));
const now = new Date('2026-12-20T04:00:00Z');
const names = ['Eva', '維0'];

test('與試算表現值一致', () => {
  const s = plain(L.computeStats(rows, now, names));
  assert.equal(s.month, '2026-12');
  assert.equal(s.balance, 8079);
  assert.equal(s.total, 1245);
  assert.deepEqual(s.categories, [
    { name: '食', amount: 480, pct: 38.6 }, { name: '住', amount: 765, pct: 61.4 },
    { name: '行', amount: 0, pct: 0 }, { name: '樂', amount: 0, pct: 0 }, { name: '其他', amount: 0, pct: 0 },
  ]);
  assert.deepEqual(s.unpaid, [{ name: 'Eva', amount: 0, count: 0 }, { name: '維0', amount: 0, count: 0 }]);
  assert.equal(L.walletBalance(rows), 8079);
});

test('未轉、未分類、跨月、髒資料', () => {
  const extra = [
    [false, '支出', 'Eva', 500, '晚餐', '食', '2026-12-20 19:00:00', ''],
    [false, '支出', '維0', 100, '手動', '未選取', '2026-12-31 23:30:00', ''],
    [false, '支出', '維0', 999, '下個月', '行', '2027-01-01 00:10:00', ''],
    [false, '支出', 'Eva', 'abc', '壞金額', '食', '2026-12-20 10:00:00', ''],
    [false, '支出', '錢包', 50, '錢包付', '樂', '', ''],
  ].map((v, i) => L.rowFromValues(v, 20 + i));
  const all = rows.concat(extra);
  const s = plain(L.computeStats(all, now, names));
  assert.equal(s.total, 1245 + 500 + 100); // 無日期的支出不計入本月
  assert.deepEqual(s.categories.at(-1), { name: '未分類', amount: 100, pct: 5.4 });
  assert.equal(s.categories.length, 6);
  assert.deepEqual(s.unpaid, [{ name: 'Eva', amount: 500, count: 1 }, { name: '維0', amount: 1099, count: 2 }]);
  assert.equal(s.balance, 8079 - 500 - 100 - 999 - 50);
  assert.deepEqual(L.unpaidItems(all, '維0').map(r => r.row), [21, 22]);
  assert.deepEqual(L.unpaidItems(all, '錢包').map(r => r.row), [24]);
});

test('本月無支出時占比為 0', () => {
  const s = plain(L.computeStats(rows, new Date('2027-03-01T04:00:00Z'), names));
  assert.equal(s.total, 0);
  assert.ok(s.categories.every(c => c.pct === 0 && c.amount === 0));
});
