/** @OnlyCurrentDoc */
// ===== 設定：Script Properties =====

function getConfig() {
  var p = PropertiesService.getScriptProperties().getProperties();
  var allowed = {};
  try {
    allowed = JSON.parse(p.ALLOWED_USERS || '{}') || {};
  } catch (e) {
    console.error('ALLOWED_USERS 不是合法 JSON：' + p.ALLOWED_USERS);
  }
  return {
    channelAccessToken: p.CHANNEL_ACCESS_TOKEN || '',
    loginChannelId: p.LOGIN_CHANNEL_ID || '',
    liffId: p.LIFF_ID || '',
    sheetName: p.SHEET_NAME || '記帳本',
    allowedUsers: allowed,
    dateMode: p.DATE_MODE === 'text' ? 'text' : 'date'
  };
}
