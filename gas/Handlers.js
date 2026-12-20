// ===== 事件處理（純邏輯，依賴以 deps 注入） =====

var COMMANDS = ['記帳', '統計', '結帳'];

function textMsg_(text) {
  return { type: 'text', text: text };
}

function userNames_(config) {
  var users = config.allowedUsers || {};
  return Object.keys(users).map(function (k) { return users[k]; });
}

function handleWebhook(body, deps) {
  (body.events || []).forEach(function (event) {
    try {
      handleEvent(event, deps);
    } catch (err) {
      console.error('handleEvent failed: ' + (err && err.stack || err));
    }
  });
}

function handleEvent(event, deps) {
  var config = deps.config;
  var userId = event.source && event.source.userId;
  var isText = event.type === 'message' && event.message && event.message.type === 'text';
  var command = isText ? String(event.message.text).trim() : null;
  var users = config.allowedUsers || {};

  if (Object.keys(users).length === 0) {
    if (COMMANDS.indexOf(command) >= 0 && userId) deps.reply(event.replyToken, [textMsg_('你的 userId：' + userId)]);
    return;
  }
  if (!userId || !users[userId]) return;

  if (isText) return handleCommand_(command, event, deps);
  if (event.type === 'postback') return handlePostback_(parsePostback(event.postback && event.postback.data), event, deps);
}

function handleCommand_(command, event, deps) {
  var names = userNames_(deps.config);
  if (command === '記帳') {
    deps.reply(event.replyToken, [flexRecordLauncher(deps.config.liffId)]);
  } else if (command === '統計') {
    deps.reply(event.replyToken, [flexStats(computeStats(deps.readRows(), deps.now(), names))]);
  } else if (command === '結帳') {
    var unpaid = computeStats(deps.readRows(), deps.now(), names).unpaid;
    var any = unpaid.some(function (u) { return u.count > 0; });
    deps.reply(event.replyToken, [any ? flexSettleList(unpaid) : textMsg_('目前沒有未結清的項目')]);
  }
}

function sumAmount_(items) {
  return items.reduce(function (s, r) { return s + r.amount; }, 0);
}

function handlePostback_(pb, event, deps) {
  var names = userNames_(deps.config);
  if (pb.action === 'cancel') {
    deps.reply(event.replyToken, [textMsg_('已取消')]);
    return;
  }
  if (names.indexOf(pb.name) < 0) return;

  if (pb.action === 'settle') {
    var items = unpaidItems(deps.readRows(), pb.name);
    deps.reply(event.replyToken, [items.length ? flexSettleConfirm(pb.name, items, sumAmount_(items)) : textMsg_('目前沒有未結清的項目')]);
  } else if (pb.action === 'settleConfirm') {
    deps.withLock(function () { settleConfirm_(pb, event, deps); }, function () {
      deps.reply(event.replyToken, [textMsg_('系統忙碌中，請稍後再按一次「確定」')]);
    });
  }
}

function settleConfirm_(pb, event, deps) {
  var items = unpaidItems(deps.readRows(), pb.name);
  var sum = sumAmount_(items);
  if (items.length === 0) {
    deps.reply(event.replyToken, [textMsg_('目前沒有未結清的項目')]);
    return;
  }
  if (items.length !== pb.count || sum !== pb.total) {
    deps.reply(event.replyToken, [textMsg_('資料已變動，請重新確認'), flexSettleConfirm(pb.name, items, sum)]);
    return;
  }
  var ok = deps.reply(event.replyToken, [textMsg_('✅ 已結清 ' + pb.name + ' 的 ' + pb.count + ' 筆，共 ' + formatMoney(pb.total))]);
  if (!ok) return; // 偽造或過期的事件：不寫入、不重試
  try {
    deps.markSettled(items.map(function (r) { return r.row; }), deps.now());
  } catch (err) {
    console.error('markSettled failed: ' + (err && err.stack || err));
    var to = (event.source.groupId || event.source.roomId || event.source.userId);
    deps.push(to, [textMsg_('⚠️ 寫入失敗，請重新結帳')]);
  }
}

// 驗證 idToken 並對照白名單；回傳 { userId, name } 或 { error }
function authenticate_(idToken, deps) {
  var userId = idToken ? deps.verifyIdToken(idToken) : null;
  if (!userId) return { error: '登入驗證失敗，請重新開啟表單' };
  var name = (deps.config.allowedUsers || {})[userId];
  if (!name) return { error: '無權限（userId：' + userId + '）' };
  return { userId: userId, name: name };
}

function handleSubmit(body, deps) {
  var auth = authenticate_(body && body.idToken, deps);
  if (auth.error) return { ok: false, error: auth.error };
  var v = validateRecordInput(body, [WALLET].concat(userNames_(deps.config)));
  if (!v.ok) return { ok: false, error: v.error };
  var record = v.record;
  var cacheKey = body.requestId && deps.cacheGet ? 'submit:' + body.requestId : null;
  return deps.withLock(function () {
    if (cacheKey) {
      var cached = deps.cacheGet(cacheKey);
      if (cached) return JSON.parse(cached); // 重送：不重複寫入
    }
    deps.writeRecord(record, composeRecordedAt(record.date, deps.now()));
    var balance = walletBalance(deps.readRows());
    var result = { ok: true, balance: balance, confirmText: formatRecordText(record, balance) };
    if (cacheKey) deps.cachePut(cacheKey, JSON.stringify(result));
    return result;
  }, function () {
    return { ok: false, error: '系統忙碌中，請稍後再送一次' };
  });
}

function handleWhoami(idToken, deps) {
  var auth = authenticate_(idToken, deps);
  if (auth.error) return { ok: false, error: auth.error };
  return { ok: true, name: auth.name, payerOptions: [WALLET].concat(userNames_(deps.config)) };
}

if (typeof module !== 'undefined') {
  module.exports = { handleWebhook: handleWebhook, handleEvent: handleEvent, handleSubmit: handleSubmit, handleWhoami: handleWhoami };
}
