// ===== LINE API（UrlFetchApp） =====

function lineCall_(config, path, payload) {
  return UrlFetchApp.fetch('https://api.line.me/v2/bot/message/' + path, {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + config.channelAccessToken },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });
}

// 回 true 代表 LINE 接受了 replyToken（即事件為真）
function lineReply(config, replyToken, messages) {
  var res = lineCall_(config, 'reply', { replyToken: replyToken, messages: messages });
  if (res.getResponseCode() !== 200) {
    console.warn('reply failed: ' + res.getResponseCode() + ' ' + res.getContentText());
    return false;
  }
  return true;
}

function linePush(config, to, messages) {
  var res = lineCall_(config, 'push', { to: to, messages: messages });
  if (res.getResponseCode() !== 200) console.error('push failed: ' + res.getResponseCode() + ' ' + res.getContentText());
}

// 驗證 LIFF idToken，成功回 userId（sub），失敗回 null
function lineVerifyIdToken(config, idToken) {
  var res = UrlFetchApp.fetch('https://api.line.me/oauth2/v2.1/verify', {
    method: 'post',
    payload: { id_token: idToken, client_id: config.loginChannelId },
    muteHttpExceptions: true
  });
  if (res.getResponseCode() !== 200) return null;
  var body = JSON.parse(res.getContentText());
  return body.sub || null;
}
