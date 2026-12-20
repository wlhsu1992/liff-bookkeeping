const test = require('node:test');
const assert = require('node:assert');
const { load } = require('./helpers');

test('所有 GAS 檔案可在同一個全域載入，且載入時不呼叫 GAS API', () => {
  const ctx = load('Logic.js', 'Flex.js', 'Handlers.js', 'Config.js', 'Line.js', 'Sheet.js', 'Main.js');
  for (const fn of ['doPost', 'doGet', 'getConfig', 'makeDeps', 'probeSheet',
    'lineReply', 'linePush', 'lineVerifyIdToken', 'sheetReadRows', 'sheetWriteRecord', 'sheetMarkSettled'])
    assert.equal(typeof ctx[fn], 'function', fn);
});

test('getConfig 讀 Script Properties 並套用預設值', () => {
  const ctx = load('Logic.js', 'Flex.js', 'Handlers.js', 'Config.js');
  const props = { CHANNEL_ACCESS_TOKEN: 't', LOGIN_CHANNEL_ID: '123', LIFF_ID: 'L', ALLOWED_USERS: '{"U1":"Eva"}' };
  ctx.PropertiesService = { getScriptProperties: () => ({ getProperties: () => props }) };
  const c = JSON.parse(JSON.stringify(ctx.getConfig()));
  assert.deepEqual(c, { channelAccessToken: 't', loginChannelId: '123', liffId: 'L', sheetName: '記帳本',
    allowedUsers: { U1: 'Eva' }, dateMode: 'date' });
});

test('doPost 依 body 分流，未知 body 回 bad request', () => {
  const ctx = load('Logic.js', 'Flex.js', 'Handlers.js', 'Config.js', 'Line.js', 'Sheet.js', 'Main.js');
  const outputs = [];
  ctx.ContentService = {
    MimeType: { JSON: 'json' },
    createTextOutput: (s) => { const o = { s, setMimeType: (m) => { o.m = m; return o; } }; outputs.push(o); return o; },
  };
  ctx.makeDeps = () => ({ marker: true });
  let webhookCalled = 0, submitBody = null;
  ctx.handleWebhook = () => { webhookCalled++; };
  ctx.handleSubmit = (b) => { submitBody = b; return { ok: true, balance: 1, confirmText: 'x' }; };
  ctx.doPost({ postData: { contents: '{"events":[]}' } });
  assert.equal(webhookCalled, 1);
  assert.equal(outputs[0].s, 'OK');
  const r = ctx.doPost({ postData: { contents: '{"idToken":"t","amount":"1"}' } });
  assert.equal(submitBody.idToken, 't');
  assert.deepEqual(JSON.parse(r.s), { ok: true, balance: 1, confirmText: 'x' });
  assert.equal(r.m, 'json');
  assert.deepEqual(JSON.parse(ctx.doPost({ postData: { contents: 'not json' } }).s), { ok: false, error: 'bad request' });
});
