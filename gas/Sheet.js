// ===== 試算表讀寫（只碰 A–H 欄） =====

var FIRST_DATA_ROW = 2;
var DATETIME_FORMAT = 'yyyy-mm-dd hh:mm:ss'; // 與既有資料（2026-12-14 19:12:00）一致

function sheet_(config) {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(config.sheetName);
  if (!sh) throw new Error('找不到工作表：' + config.sheetName);
  return sh;
}

function sheetReadRows(config) {
  var sh = sheet_(config);
  var last = sh.getLastRow();
  if (last < FIRST_DATA_ROW) return [];
  var values = sh.getRange(FIRST_DATA_ROW, 1, last - FIRST_DATA_ROW + 1, 8).getValues();
  return values.map(function (v, i) { return rowFromValues(v, FIRST_DATA_ROW + i); });
}

function sheetWriteRecord(config, record, recordedAt) {
  var sh = sheet_(config);
  var last = Math.max(sh.getLastRow(), FIRST_DATA_ROW - 1);
  var bColumn = last >= FIRST_DATA_ROW
    ? sh.getRange(FIRST_DATA_ROW, 2, last - FIRST_DATA_ROW + 1, 1).getValues().map(function (r) { return r[0]; })
    : [];
  var row = findTargetRow(bColumn, FIRST_DATA_ROW);
  if (row > sh.getMaxRows()) {
    sh.insertRowsAfter(sh.getMaxRows(), row - sh.getMaxRows()); // 預建列用完時補列
  }
  sh.getRange(row, 1, 1, 8).setValues([recordToCells(record, recordedAt, config.dateMode)]);
  if (config.dateMode === 'date') sh.getRange(row, 7).setNumberFormat(DATETIME_FORMAT);
  var aCell = sh.getRange(row, 1);
  if (!aCell.getDataValidation()) {
    aCell.insertCheckboxes(); // 預建列以外才需要補 checkbox
  }
  return row;
}

function sheetMarkSettled(config, rowNumbers, at) {
  var sh = sheet_(config);
  var stamp = toCellDate(at, config.dateMode);
  rowNumbers.forEach(function (row) {
    sh.getRange(row, 1).setValue(true);
    sh.getRange(row, 8).setValue(stamp);
    if (config.dateMode === 'date') sh.getRange(row, 8).setNumberFormat(DATETIME_FORMAT);
  });
}

// 在 Apps Script 編輯器手動執行一次，依結果設定 DATE_MODE
function probeSheet() {
  var config = getConfig();
  var sh = sheet_(config);
  var g = sh.getRange('G2').getValue();
  var h = sh.getRange('H3').getValue();
  var isDate = function (v) { return Object.prototype.toString.call(v) === '[object Date]'; };
  console.log('試算表時區：' + SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone());
  console.log('G2：' + g + '（' + (isDate(g) ? 'Date' : typeof g) + '）');
  console.log('H3：' + h + '（' + (isDate(h) ? 'Date' : typeof h) + '）');
  console.log('建議 DATE_MODE = ' + (isDate(g) ? 'date' : 'text'));
}
