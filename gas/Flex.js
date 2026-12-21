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

function flexBubble_(title, bodyContents, footerButtons) {
  var bubble = {
    type: 'bubble',
    header: { type: 'box', layout: 'vertical', backgroundColor: FLEX_GREEN, contents: [
      flexText_(title, { color: '#FFFFFF', weight: 'bold', size: 'md' })
    ] },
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
  ]));
}

// 選單：按鈕等同在群組送出指令文字，讓人不用記指令
var MENU_ITEMS = [
  { label: '📝 記帳', text: '記帳' },
  { label: '📊 統計', text: '統計' },
  { label: '💰 結帳', text: '結帳' }
];

function flexMenu() {
  return flexMessage_('記帳狗勾選單', flexBubble_('記帳狗勾', [flexText_('要做什麼呢？')],
    MENU_ITEMS.map(function (m) { return flexButton_({ type: 'message', label: m.label, text: m.text }); })));
}

// 回傳新陣列，最後一則訊息附上快捷按鈕（不修改傳入的訊息）
function withQuickReply(messages) {
  var quick = { items: MENU_ITEMS.map(function (m) {
    return { type: 'action', action: { type: 'message', label: m.label, text: m.text } };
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
  return flexMessage_(title, flexBubble_(title, body));
}

function flexSettleList(unpaid) {
  var body = unpaid.map(function (u) {
    return flexText_(u.name + ' 未轉 ' + formatMoney(u.amount) + '（' + u.count + ' 筆）');
  });
  var buttons = unpaid.filter(function (u) { return u.count > 0; }).map(function (u) {
    return flexButton_({ type: 'postback', label: '結清 ' + u.name, data: 'action=settle&name=' + encodeURIComponent(u.name) });
  });
  return flexMessage_('結帳', flexBubble_('結帳', body, buttons));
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
  ]));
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
