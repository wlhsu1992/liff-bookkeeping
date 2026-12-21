// ===== Flex 訊息建構（純邏輯） =====

var FLEX_GREEN = '#1F7A5C';

function flexText_(text, opts) {
  var o = { type: 'text', text: text, wrap: true, size: 'sm', color: '#333333' };
  for (var k in (opts || {})) o[k] = opts[k];
  return o;
}

function flexRow_(left, right, opts) {
  return {
    type: 'box', layout: 'horizontal', contents: [
      flexText_(left, { flex: 3 }),
      flexText_(right, Object.assign({ flex: 4, align: 'end' }, opts || {}))
    ]
  };
}

function flexSep_() {
  return { type: 'separator', margin: 'md' };
}

// 狗勾圖放在 GitHub Pages（Flex 圖片必須是 HTTPS 網址）
var IMG_BASE = 'https://wlhsu1992.github.io/liff-bookkeeping/img/';
var FLEX_CREAM = '#FFF3D1';
var FLEX_BROWN = '#5A4520';

function flexImg_(name, size) {
  return { type: 'image', url: IMG_BASE + name + '.png', size: size || '40px', aspectMode: 'fit', aspectRatio: '1:1', flex: 0 };
}

function flexBubble_(title, bodyContents, footerButtons, icon) {
  var titleText = flexText_(title, { color: FLEX_BROWN, weight: 'bold', size: 'md', gravity: 'center' });
  var bubble = {
    type: 'bubble',
    header: { type: 'box', layout: 'horizontal', spacing: 'md', alignItems: 'center', backgroundColor: FLEX_CREAM,
      contents: icon ? [flexImg_(icon), titleText] : [titleText] },
    body: { type: 'box', layout: 'vertical', spacing: 'sm', contents: bodyContents }
  };
  if (footerButtons && footerButtons.length) {
    bubble.footer = { type: 'box', layout: 'vertical', spacing: 'sm', contents: footerButtons };
  }
  return bubble;
}

function flexButton_(action, style) {
  return { type: 'button', style: style || 'primary', color: style === 'secondary' ? undefined : FLEX_GREEN, height: 'sm', action: action };
}

function flexMessage_(altText, bubble) {
  return { type: 'flex', altText: altText, contents: bubble };
}

function flexRecordLauncher(liffId) {
  return flexMessage_('記帳', flexBubble_('記帳', [flexText_('點下方按鈕開啟記帳表單')], [
    flexButton_({ type: 'uri', label: '開啟記帳表單', uri: 'https://liff.line.me/' + liffId })
  ], 'wave'));
}

// 選單：記帳直接開 LIFF 表單；統計、結帳用 postback（不帶 displayText，聊天室不會多出指令文字）
var MENU_ITEMS = [
  { label: '📝 記帳', icon: 'wave', hint: '開表單記一筆', liff: true },
  { label: '📊 統計', icon: 'think', hint: '本月花費與未轉金額', data: 'action=stats' },
  { label: '💰 結帳', icon: 'card', hint: '結清墊付的款項', data: 'action=settleList' }
];

function menuAction_(m, liffId) {
  return m.liff
    ? { type: 'uri', label: m.label, uri: 'https://liff.line.me/' + liffId }
    : { type: 'postback', label: m.label, data: m.data };
}

function flexMenuItem_(m, liffId) {
  return {
    type: 'box', layout: 'horizontal', spacing: 'md', alignItems: 'center', paddingAll: '8px',
    cornerRadius: '12px', borderWidth: '1px', borderColor: '#E8DDBF', backgroundColor: '#FFFFFF',
    action: menuAction_(m, liffId),
    contents: [
      flexImg_(m.icon, '48px'),
      { type: 'box', layout: 'vertical', contents: [
        flexText_(m.label, { weight: 'bold', size: 'md', color: FLEX_BROWN }),
        flexText_(m.hint, { size: 'xs', color: '#8A7A5C' })
      ] }
    ]
  };
}

function flexMenu(liffId) {
  var body = [flexText_('要做什麼呢？汪！')].concat(MENU_ITEMS.map(function (m) { return flexMenuItem_(m, liffId); }));
  return flexMessage_('記帳狗勾選單', flexBubble_('記帳狗勾', body, null, 'logo'));
}

// 回傳新陣列，最後一則訊息附上快捷按鈕（不修改傳入的訊息）
// 快捷按鈕：左邊放記帳狗勾圖示，所以文字去掉 emoji（只保留空白後的字）
function withQuickReply(messages, liffId) {
  var quick = { items: MENU_ITEMS.map(function (m) {
    var action = menuAction_(m, liffId);
    action.label = m.label.split(' ').pop();
    return { type: 'action', imageUrl: IMG_BASE + m.icon + '.png', action: action };
  }) };
  return messages.map(function (m, i) {
    if (i !== messages.length - 1) return m;
    var copy = {};
    for (var k in m) copy[k] = m[k];
    copy.quickReply = quick;
    return copy;
  });
}

function formatPct_(p) {
  return p.toFixed(1) + '%';
}

function flexStats(stats) {
  var body = [flexRow_('本月總花費', formatMoney(stats.total), { weight: 'bold' }), flexSep_()];
  stats.categories.forEach(function (c) {
    body.push(flexRow_(c.name, formatMoney(c.amount) + '　' + formatPct_(c.pct)));
  });
  body.push(flexSep_(), flexText_('未轉金額', { weight: 'bold' }));
  stats.unpaid.forEach(function (u) {
    body.push(flexRow_(u.name, formatMoney(u.amount) + '（' + u.count + ' 筆）'));
  });
  body.push(flexSep_(), flexRow_('錢包餘額', formatMoney(stats.balance), { weight: 'bold' }));
  var title = '📊 ' + stats.month + ' 統計';
  return flexMessage_(title, flexBubble_(title, body, null, 'think'));
}

function flexSettleList(unpaid) {
  var body = unpaid.map(function (u) {
    return flexText_(u.name + ' 未轉 ' + formatMoney(u.amount) + '（' + u.count + ' 筆）');
  });
  var buttons = unpaid.filter(function (u) { return u.count > 0; }).map(function (u) {
    return flexButton_({ type: 'postback', label: '結清 ' + u.name, data: 'action=settle&name=' + encodeURIComponent(u.name) });
  });
  return flexMessage_('結帳', flexBubble_('結帳', body, buttons, 'card'));
}

function flexSettleConfirm(name, items, total) {
  var body = items.slice(0, 10).map(function (r) {
    var date = r.recordedAt ? formatTaipei(r.recordedAt, 'yyyy/MM/dd') : '----/--/--';
    return flexText_(date + ' ' + r.item + ' ' + formatMoney(r.amount));
  });
  if (items.length > 10) body.push(flexText_('…等共 ' + items.length + ' 筆', { color: '#888888' }));
  body.push(flexSep_(), flexText_('確定將 ' + name + ' 的 ' + items.length + ' 筆、共 ' + formatMoney(total) + ' 標記為已轉帳？', { weight: 'bold' }));
  return flexMessage_('確認結清 ' + name, flexBubble_('確認結清 ' + name, body, [
    flexButton_({ type: 'postback', label: '確定',
      data: 'action=settleConfirm&name=' + encodeURIComponent(name) + '&count=' + items.length + '&total=' + total }),
    flexButton_({ type: 'postback', label: '取消', data: 'action=cancel' }, 'secondary')
  ], 'look'));
}

function parsePostback(data) {
  var out = {};
  String(data || '').split('&').forEach(function (pair) {
    if (!pair) return;
    var i = pair.indexOf('=');
    var k = decodeURIComponent(i < 0 ? pair : pair.slice(0, i));
    var v = i < 0 ? '' : decodeURIComponent(pair.slice(i + 1));
    out[k] = (k === 'count' || k === 'total') ? Number(v) : v;
  });
  return out;
}

if (typeof module !== 'undefined') {
  module.exports = { flexRecordLauncher: flexRecordLauncher, flexStats: flexStats, flexSettleList: flexSettleList,
    flexSettleConfirm: flexSettleConfirm, parsePostback: parsePostback, flexMenu: flexMenu, withQuickReply: withQuickReply };
}
