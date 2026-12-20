// ===== Web App 進入點 =====

function makeDeps() {
  var config = getConfig();
  return {
    config: config,
    now: function () { return new Date(); },
    readRows: function () { return sheetReadRows(config); },
    writeRecord: function (record, at) { return sheetWriteRecord(config, record, at); },
    markSettled: function (rows, at) { sheetMarkSettled(config, rows, at); },
    reply: function (token, messages) { return lineReply(config, token, messages); },
    push: function (to, messages) { linePush(config, to, messages); },
    verifyIdToken: function (idToken) { return lineVerifyIdToken(config, idToken); },
    cacheGet: function (key) { return CacheService.getScriptCache().get(key); },
    cachePut: function (key, value) { CacheService.getScriptCache().put(key, value, 600); }, // 10 分鐘內重送不重複寫入
    // 拿不到鎖時呼叫 onBusy（回覆「忙碌中」），而不是丟例外讓使用者等不到回應
    withLock: function (fn, onBusy) {
      var lock = LockService.getScriptLock();
      if (!lock.tryLock(10000)) {
        if (onBusy) return onBusy();
        throw new Error('lock timeout');
      }
      try {
        return fn();
      } finally {
        SpreadsheetApp.flush();
        lock.releaseLock();
      }
    }
  };
}

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  var body;
  try {
    body = JSON.parse(e.postData.contents);
  } catch (err) {
    return jsonOut_({ ok: false, error: 'bad request' });
  }
  if (body && Array.isArray(body.events)) {
    handleWebhook(body, makeDeps());
    return ContentService.createTextOutput('OK');
  }
  if (body && body.idToken) {
    try {
      return jsonOut_(handleSubmit(body, makeDeps()));
    } catch (err) {
      console.error('submit failed: ' + (err && err.stack || err));
      return jsonOut_({ ok: false, error: '寫入失敗，請稍後再試' });
    }
  }
  return jsonOut_({ ok: false, error: 'bad request' });
}

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.action === 'whoami') {
    try {
      return jsonOut_(handleWhoami(p.idToken, makeDeps()));
    } catch (err) {
      console.error('whoami failed: ' + (err && err.stack || err));
      return jsonOut_({ ok: false, error: '伺服器錯誤，請稍後再試' });
    }
  }
  return ContentService.createTextOutput('OK');
}
