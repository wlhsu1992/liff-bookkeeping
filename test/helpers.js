const fs = require('fs');
const path = require('path');
const vm = require('vm');

// 以 GAS 的方式載入：所有檔案共用同一個全域 context
function load(...files) {
  const ctx = vm.createContext({ console });
  for (const f of files) {
    const code = fs.readFileSync(path.join(__dirname, '..', 'gas', f), 'utf8');
    vm.runInContext(code, ctx, { filename: f });
  }
  return ctx;
}

module.exports = { load };
