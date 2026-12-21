# 小家基金記帳 LINE bot

在 Eva 與維0 的 LINE 群組中傳指令，操作 Google 試算表「小家基金記帳小本本」的「記帳本」工作表：

| 指令 | 功能 |
|------|------|
| `記帳` | bot 回覆按鈕 → 開啟 LIFF 表單 → 確認畫面 → 寫入試算表，回報錢包餘額並在群組留下紀錄 |
| `統計` | 本月總花費、各分類金額與占比、每人未轉金額、錢包餘額 |
| `結帳` | 列出每人未轉金額 → 結清 → 再確認 → 把該人未結項目打勾並寫入轉帳時間 |

不用記指令：在群組 **@記帳狗勾** 會跳出選單卡片（記帳／統計／結帳三個按鈕）；bot 的每則回覆也會在輸入框上方附同樣三個快捷按鈕。

架構：Google Apps Script（webhook＋寫入端點，綁定在試算表上）＋ GitHub Pages（LIFF 表單）。設計文件見 `../docs/superpowers/specs/2026-12-20-liff-bookkeeping-design.md`。

```
gas/        貼到 Apps Script 的程式（每個 .js 對應一個同名 .gs 檔）
docs/       LIFF 頁面（GitHub Pages 發佈這個資料夾）
test/       單元測試（npm test）
```

---

## 設定步驟

### 1. 試算表先調整人名

bot 使用「Eva／維0」，試算表要一致：

1. 選取 C 欄 →「資料 → 資料驗證」→ 把選項 `安` 改成 `Eva`、`麟` 改成 `維0`。
2. 選取 C 欄 →「編輯 → 尋找與取代」：`安` → `Eva`、`麟` → `維0`（勾選「完全符合儲存格內容」，範圍選「特定範圍 C:C」）。
3. 統計區（J 欄之後）引用人名的標籤或公式，一併改成 `Eva`／`維0`。

### 2. 建立 Apps Script

1. 在試算表點「擴充功能 → Apps Script」。
2. **如果裡面已經有舊 bot 的程式**：先把每個檔案複製到別處備份；左側「觸發條件（鬧鐘圖示）」把舊的觸發條件全部刪除。
3. 刪除所有舊檔案，依序新增以下指令碼檔案，並把 `gas/` 裡同名檔案的內容整份貼上：
   `Logic`、`Flex`、`Handlers`、`Config`、`Line`、`Sheet`、`Main`
4. 「專案設定（齒輪）」→ 勾選「在編輯器中顯示『appsscript.json』資訊清單檔案」→ 回到編輯器，把 `appsscript.json` 內容換成 `gas/appsscript.json`。
5. 「專案設定」→ 時區確認為 `(GMT+08:00) 台北`。

### 3. Script Properties

「專案設定 → 指令碼屬性」新增：

| 屬性 | 值 |
|------|----|
| `CHANNEL_ACCESS_TOKEN` | 既有 Messaging API channel 的 Channel access token（long-lived） |
| `LOGIN_CHANNEL_ID` | 第 5 步建立的 LINE Login channel 的 Channel ID |
| `LIFF_ID` | 第 5 步建立的 LIFF ID |
| `SHEET_NAME` | `記帳本` |
| `ALLOWED_USERS` | 先填 `{}`，第 7 步再補 |
| `DATE_MODE` | 依下方 probeSheet 的結果填 `date` 或 `text` |

**確認日期欄型別：** 編輯器上方函式選單選 `probeSheet` → 執行（第一次會要求授權）→ 看執行記錄的「建議 DATE_MODE」，填入上表。若記錄顯示試算表時區不是 `Asia/Taipei`，到試算表「檔案 → 設定」改成「(GMT+08:00) 台北」。

### 4. 部署 Web App

1. 右上「部署 → 新增部署作業」→ 類型「網頁應用程式」。
2. 執行身分：**我**；誰可以存取：**任何人**。
3. 部署後複製「網頁應用程式網址」（`https://script.google.com/macros/s/…/exec`），以下稱 **GAS 網址**。
4. **之後改程式**：「部署 → 管理部署作業 → 編輯（鉛筆）→ 版本選『新版本』→ 部署」，網址不變。不要用「新增部署作業」，那會產生新網址。

### 5. LINE 後台設定

[LINE Developers Console](https://developers.line.biz/console/)：

**既有的 Messaging API channel（群組裡那個 bot）**
- Messaging API 分頁：
  - Webhook URL：填 **GAS 網址** → 開啟「Use webhook」。
  - **關閉「Webhook redelivery」**（一定要關，否則可能重複回覆或重複結帳）。
  - 按「Verify」會顯示 302 之類的錯誤：**這是正常的**，Apps Script 會回 redirect，但程式其實有執行。
  - 「Allow bot to join group chats」：啟用。
  - 「Auto-reply messages」、「Greeting messages」：停用。

**新增 LINE Login channel（必須和上面在同一個 Provider）**
1. 同一個 Provider →「Create a new channel → LINE Login」，App types 勾「Web app」。
2. 把 Channel ID 填到 Script Properties 的 `LOGIN_CHANNEL_ID`。
3. LIFF 分頁 →「Add」：
   - Size：`Tall`
   - Endpoint URL：第 6 步的 GitHub Pages 網址（可以先填，之後再改）
   - Scopes：勾 `openid`、`profile`、`chat_message.write`
4. 把 LIFF ID 填到 Script Properties 的 `LIFF_ID`。
5. channel 狀態從「Developing」改為「**Published**」。

### 6. GitHub Pages

1. 打開 `docs/index.html`，修改最上方的兩個常數：
   ```js
   const LIFF_ID = '你的 LIFF ID';
   const GAS_URL = '你的 GAS 網址';
   ```
2. 在 GitHub 建立 repo，推送這個資料夾。
3. repo 的「Settings → Pages」→ Source：「Deploy from a branch」→ Branch：`main`、資料夾 `/docs` → Save。
4. 幾分鐘後網址會是 `https://<帳號>.github.io/<repo>/`，填回 LIFF 的 Endpoint URL。

### 7. 取得 userId、設定白名單

1. 確認 bot 在群組裡。
2. 此時 `ALLOWED_USERS` 還是 `{}`：Eva 和維0 各在群組傳一次「記帳」，bot 會回覆「你的 userId：U…」。
3. 把兩個 userId 填進 `ALLOWED_USERS`：
   ```json
   {"Uxxxxxxxx(Eva)":"Eva","Uyyyyyyyy(維0)":"維0"}
   ```
   值（`Eva`、`維0`）就是試算表 C 欄的人名，以後要改名改這裡即可。
4. 設定好之後，bot 只回應這兩個人；其他人或一般聊天訊息都不回應。

---

## 使用說明與已知限制

- 請用**手機的 LINE App** 操作。舊版或桌面版 LINE 有時不帶 userId，bot 會沒有回應。
- 表單只能從 LINE 裡開啟（從群組的按鈕進入），才能自動在群組發記帳紀錄。
- 指令要完全相符：`記帳`、`統計`、`結帳`（前後空白沒關係；`@記帳狗勾 統計` 這種寫法也可以）。只 @ bot 不接指令時回覆選單。
- 錢包餘額 = 所有收入 − 所有支出（墊付的支出記帳當下就扣，未轉金額另外在「統計」顯示）。
- 統計中「未分類」只會出現在手動輸入、分類為「未選取」的支出。
- Apps Script 無法驗證 LINE 的 webhook 簽章；bot 以「回覆成功才寫入」及 idToken 驗證保護資料，偽造的請求無法寫入試算表。
- 若結帳時出現「⚠️ 寫入失敗，請重新結帳」，代表訊息已送出但打勾沒成功，再結帳一次即可。

## 開發

```powershell
npm test
```

純邏輯（`Logic.js`、`Flex.js`、`Handlers.js`）在 Node 中以 `vm` 模擬 GAS 全域環境測試；`Config.js`、`Line.js`、`Sheet.js`、`Main.js` 為 Apps Script 膠水，需部署後依下方清單驗收。

---

## 驗收清單（部署後逐項打勾）

- [ ] 群組傳「記帳」→ 出現卡片 → 開表單，「誰先付」預設為自己。
- [ ] 記一筆支出 → 確認畫面 → 送出 → 試算表第一個空白列 B–G 正確、A 未勾、H 空白、J 欄之後沒變；群組出現 `✅ 已記帳｜…｜錢包餘額 $…`，餘額與試算表錢包總額一致。
- [ ] 記一筆收入、不選分類 → F 欄為「未選取」。
- [ ] 記一筆項目為「7-11」的支出 → E 欄顯示「7-11」（不是日期）。
- [ ] 送出時把手機切到飛航模式再切回 → 依提示再按一次「確定送出」→ 試算表只多一筆。
- [ ] 傳「統計」→ 本月總花費、各分類、未轉金額與試算表統計區一致。
- [ ] 傳「結帳」→ 結清某人 → 確定 → 該人未結列 A 打勾、H 有時間；再傳「結帳」顯示「目前沒有未結清的項目」或只剩另一人。
- [ ] 兩支手機同時按同一張確認卡的「確定」→ 只寫入一次，另一支收到「目前沒有未結清的項目」或「資料已變動」。
- [ ] 一般聊天訊息 bot 不回應。
