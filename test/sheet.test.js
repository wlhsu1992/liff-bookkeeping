const test = require('node:test');
const assert = require('node:assert');
const { load } = require('./helpers');

// 極簡的假 Sheet：只記錄呼叫
function fakeSheet({ bValues, maxRows }) {
  const log = { inserted: [], formats: [], writes: [] };
  const sheet = {
    getLastRow: () => maxRows,
    getMaxRows: () => maxRows,
    insertRowsAfter: (after, n) => { log.inserted.push([after, n]); maxRows += n; },
    getRange: (row, col, nRows = 1, nCols = 1) => {
      if (row > maxRows) throw new Error('範圍超出工作表');
      return {
        getValues: () => bValues.map((v) => [v]),
        setValues: (v) => log.writes.push({ row, col, v }),
        setValue: (v) => log.writes.push({ row, col, v }),
        setNumberFormat: (f) => log.formats.push({ row, col, nRows, nCols, f }),
        getDataValidation: () => ({}),
        insertCheckboxes: () => {},
      };
    },
  };
  return { sheet, log };
}

function ctxWith(sheet) {
  const ctx = load('Logic.js', 'Sheet.js');
  ctx.SpreadsheetApp = { getActiveSpreadsheet: () => ({ getSheetByName: () => sheet }) };
  return ctx;
}

const record = { type: '支出', payer: 'Eva', amount: 120, item: '午餐', category: '食', date: '2026-12-20' };
const at = new Date('2026-12-20T04:05:06Z');

test('預建列用完時先插入新列再寫入', () => {
  const { sheet, log } = fakeSheet({ bValues: ['收入', '支出', '支出'], maxRows: 4 });
  const row = ctxWith(sheet).sheetWriteRecord({ sheetName: '記帳本', dateMode: 'date' }, record, at);
  assert.equal(row, 5);
  assert.deepEqual(log.inserted, [[4, 1]]);
  assert.equal(log.writes[0].row, 5);
});

test('date 模式寫入後 G 欄設定為 yyyy-mm-dd hh:mm:ss', () => {
  const { sheet, log } = fakeSheet({ bValues: ['收入', ''], maxRows: 3 });
  ctxWith(sheet).sheetWriteRecord({ sheetName: '記帳本', dateMode: 'date' }, record, at);
  assert.deepEqual(log.formats.map((f) => [f.row, f.col, f.f]), [[3, 7, 'yyyy-mm-dd hh:mm:ss']]);
});

test('text 模式不改格式', () => {
  const { sheet, log } = fakeSheet({ bValues: ['收入', ''], maxRows: 3 });
  ctxWith(sheet).sheetWriteRecord({ sheetName: '記帳本', dateMode: 'text' }, record, at);
  assert.deepEqual(log.formats, []);
});

test('結清時 date 模式 H 欄設定日期格式', () => {
  const { sheet, log } = fakeSheet({ bValues: [], maxRows: 10 });
  ctxWith(sheet).sheetMarkSettled({ sheetName: '記帳本', dateMode: 'date' }, [3, 5], at);
  assert.deepEqual(log.formats.map((f) => [f.row, f.col, f.f]), [[3, 8, 'yyyy-mm-dd hh:mm:ss'], [5, 8, 'yyyy-mm-dd hh:mm:ss']]);
});
