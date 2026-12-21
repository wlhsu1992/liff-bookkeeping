const test = require('node:test');
const assert = require('node:assert');
const { load } = require('./helpers');

const L = load('Logic.js', 'Flex.js');
const plain = (x) => JSON.parse(JSON.stringify(x));

// 找出訊息內所有 action
function actions(msg) {
  const out = [];
  (function walk(n) {
    if (Array.isArray(n)) return n.forEach(walk);
    if (n && typeof n === 'object') {
      if (n.action) out.push(n.action);
      Object.values(n).forEach(walk);
    }
  })(plain(msg));
  return out;
}

test('flexRecordLauncher 開啟 LIFF', () => {
  const m = plain(L.flexRecordLauncher('123-abc'));
  assert.equal(m.type, 'flex');
  assert.equal(m.altText, '記帳');
  assert.deepEqual(actions(m), [{ type: 'uri', label: '開啟記帳表單', uri: 'https://liff.line.me/123-abc' }]);
});

const stats = {
  month: '2026-12', total: 1245, balance: 8079,
  categories: [{ name: '食', amount: 480, pct: 38.6 }, { name: '住', amount: 765, pct: 61.4 },
    { name: '行', amount: 0, pct: 0 }, { name: '樂', amount: 0, pct: 0 }, { name: '其他', amount: 0, pct: 0 }],
  unpaid: [{ name: 'Eva', amount: 0, count: 0 }, { name: '維0', amount: 1099, count: 2 }],
};

test('flexStats 內容', () => {
  const m = plain(L.flexStats(stats));
  assert.equal(m.altText, '📊 2026-12 統計');
  const s = JSON.stringify(m);
  for (const t of ['本月總花費', '$1,245', '38.6%', '61.4%', '0.0%', '未轉金額', '$1,099（2 筆）', '錢包餘額', '$8,079'])
    assert.ok(s.includes(t), t);
  assert.ok(!s.includes('未分類'));
  const s2 = JSON.stringify(L.flexStats({ ...stats, categories: [...stats.categories, { name: '未分類', amount: 100, pct: 5.4 }] }));
  assert.ok(s2.includes('未分類') && s2.includes('5.4%'));
});

test('flexSettleList 只有未轉 > 0 的人有按鈕', () => {
  const m = plain(L.flexSettleList(stats.unpaid));
  assert.equal(m.altText, '結帳');
  const s = JSON.stringify(m);
  assert.ok(s.includes('Eva 未轉 $0（0 筆）') && s.includes('維0 未轉 $1,099（2 筆）'));
  assert.deepEqual(actions(m), [{ type: 'postback', label: '結清 維0', data: 'action=settle&name=' + encodeURIComponent('維0') }]);
});

test('flexSettleConfirm 明細最多 10 筆', () => {
  const items = Array.from({ length: 12 }, (_, i) =>
    L.rowFromValues([false, '支出', 'Eva', 10, '項目' + i, '食', '2026-12-14 19:12:00', ''], i + 2));
  const m = plain(L.flexSettleConfirm('Eva', items, 120));
  assert.equal(m.altText, '確認結清 Eva');
  const s = JSON.stringify(m);
  assert.ok(s.includes('2026/12/14 項目0 $10'));
  assert.ok(s.includes('項目9') && !s.includes('項目10'));
  assert.ok(s.includes('…等共 12 筆'));
  assert.ok(s.includes('確定將 Eva 的 12 筆、共 $120 標記為已轉帳？'));
  assert.deepEqual(actions(m), [
    { type: 'postback', label: '確定', data: 'action=settleConfirm&name=Eva&count=12&total=120' },
    { type: 'postback', label: '取消', data: 'action=cancel' },
  ]);
  assert.ok(!JSON.stringify(L.flexSettleConfirm('Eva', items.slice(0, 3), 30)).includes('…等共'));
});

// 記帳直接開 LIFF；統計、結帳用 postback（不在聊天室顯示文字）
const MENU_ACTIONS = [['uri', 'https://liff.line.me/LIFF1'], ['postback', 'action=stats'], ['postback', 'action=settleList']];
const actionKey = (a) => [a.type, a.type === 'uri' ? a.uri : a.data];

test('flexMenu：記帳直接開表單，統計／結帳用 postback 且不顯示文字', () => {
  const m = plain(L.flexMenu('LIFF1'));
  assert.equal(m.type, 'flex');
  assert.deepEqual(actions(m).map(actionKey), MENU_ACTIONS);
  for (const a of actions(m)) assert.ok(!('displayText' in a) && !('text' in a));
});

// 找出訊息內所有圖片網址
function images(msg) {
  const out = [];
  (function walk(n) {
    if (Array.isArray(n)) return n.forEach(walk);
    if (n && typeof n === 'object') {
      if (n.type === 'image') out.push(n.url);
      Object.values(n).forEach(walk);
    }
  })(plain(msg));
  return out;
}
const IMG = (name) => 'https://wlhsu1992.github.io/liff-bookkeeping/img/' + name + '.png';

test('flexMenu：標題與三個選項都有狗勾圖示', () => {
  assert.deepEqual(images(L.flexMenu('LIFF1')), [IMG('logo'), IMG('wave'), IMG('think'), IMG('card')]);
});

test('各卡片標題都有狗勾圖示', () => {
  const items = [L.rowFromValues([false, '支出', 'Eva', 10, '早餐', '食', '2026-12-14 19:12:00', ''], 2)];
  assert.deepEqual(images(L.flexRecordLauncher('x')), [IMG('wave')]);
  assert.deepEqual(images(L.flexStats(stats)), [IMG('think'), IMG('wallet')]);
  assert.deepEqual(images(L.flexSettleList(stats.unpaid)), [IMG('card')]);
  assert.deepEqual(images(L.flexSettleConfirm('Eva', items, 10)), [IMG('look')]);
});

test('withQuickReply：只在最後一則加上快捷按鈕，不改原訊息', () => {
  const a = { type: 'text', text: 'a' }, b = { type: 'text', text: 'b' };
  const out = plain(L.withQuickReply([a, b], 'LIFF1'));
  assert.equal(out[0].quickReply, undefined);
  assert.ok(out[1].quickReply.items.every(i => i.type === 'action'));
  assert.deepEqual(out[1].quickReply.items.map(i => actionKey(i.action)), MENU_ACTIONS);
  for (const i of out[1].quickReply.items) assert.ok(!('displayText' in i.action) && !('text' in i.action));
  for (const i of out[1].quickReply.items) assert.ok([...i.action.label].length <= 20);
  assert.equal(b.quickReply, undefined);
});

test('withQuickReply：快捷按鈕用記帳狗勾圖示，文字不再帶 emoji', () => {
  const out = plain(L.withQuickReply([{ type: 'text', text: 'a' }], 'LIFF1'));
  const items = out[0].quickReply.items;
  assert.deepEqual(items.map(i => i.imageUrl), ['wave', 'think', 'card'].map(IMG));
  assert.deepEqual(items.map(i => i.action.label), ['記帳', '統計', '結帳']);
});

test('flexMenu：選單卡片的按鈕文字仍保留 emoji', () => {
  const s = JSON.stringify(L.flexMenu('LIFF1'));
  for (const t of ['📝 記帳', '📊 統計', '💰 結帳']) assert.ok(s.includes(t), t);
});

test('parsePostback', () => {
  assert.deepEqual(plain(L.parsePostback('action=settleConfirm&name=%E7%B6%AD0&count=2&total=1099')),
    { action: 'settleConfirm', name: '維0', count: 2, total: 1099 });
  assert.deepEqual(plain(L.parsePostback('action=cancel')), { action: 'cancel' });
});

// ===== 記帳狗勾配色（與 LIFF 表單一致）=====
const INK = '#3A2A14', BUTTER = '#F4D27E', LINE_C = '#E8DDBF';
function allCards() {
  const items = [L.rowFromValues([false, '支出', 'Eva', 10, '早餐', '食', '2026-12-14 19:12:00', ''], 2)];
  return [L.flexRecordLauncher('x'), L.flexStats(stats), L.flexSettleList(stats.unpaid), L.flexSettleConfirm('Eva', items, 10), L.flexMenu('x')];
}
function nodes(msg, pred) {
  const out = [];
  (function walk(n) {
    if (Array.isArray(n)) return n.forEach(walk);
    if (n && typeof n === 'object') { if (pred(n)) out.push(n); Object.values(n).forEach(walk); }
  })(plain(msg));
  return out;
}

test('配色：卡片不再使用舊的綠色與灰色', () => {
  for (const m of allCards()) {
    const s = JSON.stringify(m);
    for (const c of ['#1F7A5C', '#333333', '#888888']) assert.ok(!s.includes(c), c + ' in ' + m.altText);
  }
});

test('配色：文字預設是墨咖啡色', () => {
  for (const m of allCards()) for (const n of nodes(m, n => n.type === 'text')) assert.ok(n.color, m.altText + ':' + n.text);
  assert.equal(nodes(L.flexRecordLauncher('x'), n => n.type === 'text' && n.text === '點下方按鈕開啟記帳表單')[0].color, INK);
});

test('按鈕：主按鈕是狗勾黃底＋墨色描邊，取消是白底淡框', () => {
  const items = [L.rowFromValues([false, '支出', 'Eva', 10, '早餐', '食', '2026-12-14 19:12:00', ''], 2)];
  const btn = (m, label) => nodes(m, n => n.type === 'box' && n.action && n.action.label === label)[0];
  const ok = btn(L.flexSettleConfirm('Eva', items, 10), '確定');
  assert.equal(ok.backgroundColor, BUTTER); assert.equal(ok.borderColor, INK);
  const cancel = btn(L.flexSettleConfirm('Eva', items, 10), '取消');
  assert.equal(cancel.backgroundColor, '#FFFFFF'); assert.equal(cancel.borderColor, LINE_C);
  const open = btn(L.flexRecordLauncher('x'), '開啟記帳表單');
  assert.equal(open.backgroundColor, BUTTER);
  assert.ok(JSON.stringify(open).includes('"text":"開啟記帳表單"'));
  for (const m of allCards()) assert.equal(nodes(m, n => n.type === 'button').length, 0, m.altText);
});

test('統計：錢包餘額放在奶油色錢包卡', () => {
  const box = nodes(L.flexStats(stats), n => n.type === 'box' && n.backgroundColor === '#FFF3D1' && n.borderColor === INK)[0];
  assert.ok(box, 'wallet box');
  const s = JSON.stringify(box);
  assert.ok(s.includes('錢包餘額') && s.includes('$8,079') && s.includes(IMG('wallet')));
});
