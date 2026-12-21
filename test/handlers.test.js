const test = require('node:test');
const assert = require('node:assert');
const { load } = require('./helpers');

const L = load('Logic.js', 'Flex.js', 'Handlers.js');

const USERS = { U_EVA: 'Eva', U_WEI: '維0' };

function makeRows(extra = []) {
  return [
    [false, '收入', '錢包', 324, '錢包結餘', '未選取', '2026-12-14 19:12:00', ''],
    [true, '支出', 'Eva', 395, '六里屯', '食', '2026-12-14 19:12:00', '2026-12-19 23:21:19'],
    ...extra,
  ].map((v, i) => L.rowFromValues(v, i + 2));
}

function fakeDeps({ allowedUsers = USERS, rows = makeRows(), replyOk = true, markThrows = false, verify = 'U_EVA' } = {}) {
  const calls = { reply: [], push: [], mark: [], write: [], quick: [] };
  const deps = {
    config: { liffId: 'LIFF1', allowedUsers, dateMode: 'date' },
    now: () => new Date('2026-12-20T04:05:06Z'),
    readRows: () => rows,
    writeRecord: (record, at) => { calls.write.push({ record, at }); rows = rows.concat([L.rowFromValues(
      [false, record.type, record.payer, record.amount, record.item, record.category, at, ''], 99)]); return 99; },
    markSettled: (rowNumbers, at) => { if (markThrows) throw new Error('locked'); calls.mark.push({ rowNumbers, at }); },
    // 快捷按鈕另外記在 calls.quick，messages 只留訊息本體，方便比對內容
    reply: (token, messages) => {
      const msgs = JSON.parse(JSON.stringify(messages));
      calls.quick.push(msgs.map(m => m.quickReply || null));
      msgs.forEach(m => delete m.quickReply);
      calls.reply.push({ token, messages: msgs });
      return replyOk;
    },
    push: (to, messages) => { calls.push.push({ to, messages: JSON.parse(JSON.stringify(messages)) }); },
    verifyIdToken: () => verify,
    withLock: (fn) => fn(),
  };
  return { deps, calls };
}

const textEvent = (text, userId = 'U_EVA') => ({
  type: 'message', replyToken: 'RT', source: { type: 'group', groupId: 'G1', userId },
  message: { type: 'text', text },
});
const postbackEvent = (data, userId = 'U_EVA') => ({
  type: 'postback', replyToken: 'RT', source: { type: 'group', groupId: 'G1', userId }, postback: { data },
});
const replyText = (c) => JSON.stringify(c.reply.map(r => r.messages));
// @ 了 bot（isSelf）或其他人；text 內 mention 的位置以 index/length 標示
const mentionEvent = (text, mentionees, userId = 'U_EVA') => ({
  ...textEvent(text, userId), message: { type: 'text', text, mention: { mentionees } },
});
const atBot = (text) => mentionEvent(text, [{ index: 0, length: 6, type: 'user', isSelf: true }]);
// 記帳直接開 LIFF（deps.config.liffId = LIFF1）；統計、結帳用 postback
const QUICK_ACTIONS = ['uri:https://liff.line.me/LIFF1', 'postback:action=stats', 'postback:action=settleList'];
const actionKey = (a) => a.type + ':' + (a.type === 'uri' ? a.uri : a.data);
const quickActions = (q) => q && q.items.map(i => actionKey(i.action));

test('@bot：回覆選單卡片，記帳直接開表單、統計／結帳用 postback', () => {
  const { deps, calls } = fakeDeps();
  L.handleEvent(atBot('@記帳狗勾 '), deps);
  assert.equal(calls.reply.length, 1);
  const s = replyText(calls);
  assert.ok(s.includes('"type":"uri","label":"📝 記帳","uri":"https://liff.line.me/LIFF1"'));
  assert.ok(s.includes('"data":"action=stats"') && s.includes('"data":"action=settleList"'));
});

test('postback 統計：直接回統計卡片', () => {
  const { deps, calls } = fakeDeps();
  L.handleEvent(postbackEvent('action=stats'), deps);
  assert.equal(calls.reply.length, 1);
  assert.ok(replyText(calls).includes('📊 2026-12 統計'));
});

test('postback 結帳：有未轉時回結帳清單、沒有時回文字', () => {
  let f = fakeDeps({ rows: unpaidRows() });
  L.handleEvent(postbackEvent('action=settleList'), f.deps);
  assert.ok(replyText(f.calls).includes('結清 維0'));
  f = fakeDeps();
  L.handleEvent(postbackEvent('action=settleList'), f.deps);
  assert.deepEqual(f.calls.reply[0].messages, [{ type: 'text', text: '目前沒有未結清的項目' }]);
});

test('postback 統計／結帳：非白名單不回應', () => {
  const { deps, calls } = fakeDeps();
  L.handleEvent(postbackEvent('action=stats', 'U_STRANGER'), deps);
  L.handleEvent(postbackEvent('action=settleList', 'U_STRANGER'), deps);
  assert.equal(calls.reply.length, 0);
});

test('@bot 後面接指令：直接執行該指令', () => {
  const { deps, calls } = fakeDeps();
  L.handleEvent(atBot('@記帳狗勾 統計'), deps);
  assert.ok(replyText(calls).includes('📊 2026-12 統計'));
});

test('@ 其他人、非白名單 @bot：不回應', () => {
  const { deps, calls } = fakeDeps();
  L.handleEvent(mentionEvent('@Eva 吃飯了', [{ index: 0, length: 4, type: 'user', userId: 'U_EVA' }]), deps);
  L.handleEvent({ ...atBot('@記帳狗勾'), source: { type: 'group', groupId: 'G1', userId: 'U_STRANGER' } }, deps);
  assert.equal(calls.reply.length, 0);
});

test('白名單為空時 @bot 也回覆 userId', () => {
  const { deps, calls } = fakeDeps({ allowedUsers: {} });
  L.handleEvent({ ...atBot('@記帳狗勾'), source: { type: 'group', groupId: 'G1', userId: 'U123' } }, deps);
  assert.deepEqual(calls.reply[0].messages, [{ type: 'text', text: '你的 userId：U123' }]);
});

test('白名單內的回覆：最後一則訊息附快捷按鈕', () => {
  const { deps, calls } = fakeDeps({ rows: unpaidRows() });
  L.handleEvent(textEvent('記帳'), deps);
  L.handleEvent(textEvent('統計'), deps);
  L.handleEvent(textEvent('結帳'), deps);
  L.handleEvent(postbackEvent('action=cancel'), deps);
  L.handleEvent(postbackEvent('action=settleConfirm&name=%E7%B6%AD0&count=1&total=100'), deps); // 兩則訊息
  assert.equal(calls.quick.length, 5);
  for (const q of calls.quick) {
    assert.deepEqual(q.slice(0, -1).filter(Boolean), [], '只有最後一則附');
    assert.deepEqual(quickActions(q[q.length - 1]), QUICK_ACTIONS);
  }
});

test('白名單為空時回覆 userId 不附快捷按鈕', () => {
  const { deps, calls } = fakeDeps({ allowedUsers: {} });
  L.handleEvent(textEvent('記帳', 'U123'), deps);
  assert.deepEqual(calls.quick, [[null]]);
});

test('記帳：白名單內回覆 LIFF 卡片', () => {
  const { deps, calls } = fakeDeps();
  L.handleEvent(textEvent(' 記帳 '), deps);
  assert.equal(calls.reply.length, 1);
  assert.ok(replyText(calls).includes('https://liff.line.me/LIFF1'));
});

test('非白名單、缺 userId、一般聊天：不回應', () => {
  const { deps, calls } = fakeDeps();
  L.handleEvent(textEvent('記帳', 'U_STRANGER'), deps);
  L.handleEvent({ ...textEvent('記帳'), source: { type: 'group', groupId: 'G1' } }, deps);
  L.handleEvent(textEvent('今天吃什麼'), deps);
  L.handleEvent(postbackEvent('action=cancel', 'U_STRANGER'), deps);
  assert.equal(calls.reply.length, 0);
});

test('白名單為空時回覆 userId', () => {
  const { deps, calls } = fakeDeps({ allowedUsers: {} });
  L.handleEvent(textEvent('統計', 'U123'), deps);
  L.handleEvent(textEvent('哈囉', 'U123'), deps);
  assert.equal(calls.reply.length, 1);
  assert.deepEqual(calls.reply[0].messages, [{ type: 'text', text: '你的 userId：U123' }]);
});

test('統計：回覆統計卡片', () => {
  const { deps, calls } = fakeDeps();
  L.handleEvent(textEvent('統計'), deps);
  assert.ok(replyText(calls).includes('📊 2026-12 統計'));
});

test('結帳：全員 0 回覆文字', () => {
  const { deps, calls } = fakeDeps();
  L.handleEvent(textEvent('結帳'), deps);
  assert.deepEqual(calls.reply[0].messages, [{ type: 'text', text: '目前沒有未結清的項目' }]);
});

const unpaidRows = () => makeRows([
  [false, '支出', '維0', 100, '早餐', '食', '2026-12-18 08:00:00', ''],
  [false, '支出', '維0', 200, '車票', '行', '2026-12-19 08:00:00', ''],
]);

test('結帳：有未轉時列出、按結清回覆確認卡片', () => {
  const { deps, calls } = fakeDeps({ rows: unpaidRows() });
  L.handleEvent(textEvent('結帳'), deps);
  assert.ok(replyText(calls).includes('結清 維0'));
  L.handleEvent(postbackEvent('action=settle&name=' + encodeURIComponent('維0')), deps);
  assert.ok(JSON.stringify(calls.reply[1].messages).includes('action=settleConfirm&name=%E7%B6%AD0&count=2&total=300'));
  L.handleEvent(postbackEvent('action=settle&name=Nobody'), deps);
  assert.equal(calls.reply.length, 2);
});

test('結帳確認：一致且回覆成功才寫入', () => {
  const { deps, calls } = fakeDeps({ rows: unpaidRows() });
  L.handleEvent(postbackEvent('action=settleConfirm&name=%E7%B6%AD0&count=2&total=300'), deps);
  assert.deepEqual(calls.reply[0].messages, [{ type: 'text', text: '✅ 已結清 維0 的 2 筆，共 $300' }]);
  assert.deepEqual(calls.mark.map(m => m.rowNumbers), [[4, 5]]);
});

test('結帳確認：回覆失敗（偽造）不寫入、不 push', () => {
  const { deps, calls } = fakeDeps({ rows: unpaidRows(), replyOk: false });
  L.handleEvent(postbackEvent('action=settleConfirm&name=%E7%B6%AD0&count=2&total=300'), deps);
  assert.equal(calls.mark.length, 0);
  assert.equal(calls.push.length, 0);
});

test('結帳確認：資料已變動', () => {
  const { deps, calls } = fakeDeps({ rows: unpaidRows() });
  L.handleEvent(postbackEvent('action=settleConfirm&name=%E7%B6%AD0&count=1&total=100'), deps);
  assert.ok(replyText(calls).includes('資料已變動，請重新確認'));
  assert.ok(replyText(calls).includes('count=2&total=300'));
  assert.equal(calls.mark.length, 0);
});

test('結帳確認：已被結清時回覆無未結清項目', () => {
  const { deps, calls } = fakeDeps();
  L.handleEvent(postbackEvent('action=settleConfirm&name=%E7%B6%AD0&count=2&total=300'), deps);
  assert.deepEqual(calls.reply[0].messages, [{ type: 'text', text: '目前沒有未結清的項目' }]);
  assert.equal(calls.mark.length, 0);
});

test('結帳確認：寫入失敗時 push 警告到群組', () => {
  const { deps, calls } = fakeDeps({ rows: unpaidRows(), markThrows: true });
  L.handleEvent(postbackEvent('action=settleConfirm&name=%E7%B6%AD0&count=2&total=300'), deps);
  assert.deepEqual(calls.push, [{ to: 'G1', messages: [{ type: 'text', text: '⚠️ 寫入失敗，請重新結帳' }] }]);
});

test('取消', () => {
  const { deps, calls } = fakeDeps();
  L.handleEvent(postbackEvent('action=cancel'), deps);
  assert.deepEqual(calls.reply[0].messages, [{ type: 'text', text: '已取消' }]);
});

test('handleWebhook：單一事件例外不影響其他事件', () => {
  const { deps, calls } = fakeDeps();
  const origError = console.error; console.error = () => {};
  try {
    L.handleWebhook({ events: [null, textEvent('記帳')] }, deps);
  } finally { console.error = origError; }
  assert.equal(calls.reply.length, 1);
});

const form = { idToken: 'tok', type: '支出', payer: 'Eva', amount: '120', item: '午餐', category: '食', date: '2026-12-18' };

test('handleSubmit：驗證失敗、非白名單、欄位錯誤', () => {
  let f = fakeDeps({ verify: null });
  assert.deepEqual({ ...L.handleSubmit(form, f.deps) }, { ok: false, error: '登入驗證失敗，請重新開啟表單' });
  assert.equal(f.calls.write.length, 0);
  f = fakeDeps({ verify: 'U_X' });
  assert.equal(L.handleSubmit(form, f.deps).error, '無權限（userId：U_X）');
  f = fakeDeps();
  assert.equal(L.handleSubmit({ ...form, amount: '0' }, f.deps).error, '金額須為正整數');
  assert.equal(f.calls.write.length, 0);
});

test('handleSubmit：成功寫入並回傳餘額與確認文字', () => {
  const { deps, calls } = fakeDeps();
  const res = L.handleSubmit(form, deps);
  assert.equal(calls.write.length, 1);
  assert.equal(L.formatTaipei(calls.write[0].at, 'yyyy-MM-dd HH:mm:ss'), '2026-12-18 12:05:06');
  assert.equal(res.ok, true);
  assert.equal(res.balance, 324 - 395 - 120);
  assert.equal(res.confirmText, '✅ 已記帳｜支出・食｜午餐 $120（Eva 先付）2026/12/18｜錢包餘額 -$191');
});

test('handleWhoami', () => {
  let f = fakeDeps({ verify: 'U_WEI' });
  assert.deepEqual(JSON.parse(JSON.stringify(L.handleWhoami('tok', f.deps))), { ok: true, name: '維0', payerOptions: ['錢包', 'Eva', '維0'] });
  f = fakeDeps({ verify: 'U_X' });
  assert.equal(L.handleWhoami('tok', f.deps).error, '無權限（userId：U_X）');
  f = fakeDeps({ verify: null });
  assert.equal(L.handleWhoami('tok', f.deps).ok, false);
});

test('handleSubmit：同一個 requestId 重送只寫入一次並回傳相同結果', () => {
  const { deps, calls } = fakeDeps();
  const cache = {};
  deps.cacheGet = (k) => cache[k] || null;
  deps.cachePut = (k, v) => { cache[k] = v; };
  const first = L.handleSubmit({ ...form, requestId: 'req-1' }, deps);
  const second = L.handleSubmit({ ...form, requestId: 'req-1' }, deps);
  assert.equal(calls.write.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(second)), JSON.parse(JSON.stringify(first)));
  L.handleSubmit({ ...form, requestId: 'req-2' }, deps);
  assert.equal(calls.write.length, 2);
});

test('鎖忙碌：結帳確認回覆忙碌、不寫入', () => {
  const { deps, calls } = fakeDeps({ rows: unpaidRows() });
  deps.withLock = (fn, onBusy) => onBusy();
  L.handleEvent(postbackEvent('action=settleConfirm&name=%E7%B6%AD0&count=2&total=300'), deps);
  assert.deepEqual(calls.reply[0].messages, [{ type: 'text', text: '系統忙碌中，請稍後再按一次「確定」' }]);
  assert.equal(calls.mark.length, 0);
});

test('鎖忙碌：記帳回傳忙碌錯誤、不寫入', () => {
  const { deps, calls } = fakeDeps();
  deps.withLock = (fn, onBusy) => onBusy();
  assert.deepEqual({ ...L.handleSubmit(form, deps) }, { ok: false, error: '系統忙碌中，請稍後再送一次' });
  assert.equal(calls.write.length, 0);
});
