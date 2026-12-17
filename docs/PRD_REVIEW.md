# WealthNote PRD 審查與架構補充建議

針對 `docs/PRD.md`（v0.1 草案）進行工程可行性、資料模型、效能與待決事項審查。

## 1. 架構與免費額度驗證

- **GitHub Pages + Hash Router**：完全純靜態輸出，搭配 `base: './'` 或對應 Repo 名稱，重新整理不會發生 404。
- **Firestore Spark 免費額度（20,000 writes / 50,000 reads / 1 GiB / day）**：
  - 首頁僅查詢當月 `transactions`、所有未封存 `accounts`、最近 `snapshots`（例如近 30/180/365 筆）與使用者持有的 `marketPrices/{symbol}`，搭配 Firestore 持久化離線快取（`persistentLocalCache`）與 TanStack Query `staleTime`，單次開啟約消耗 10–30 次讀取，可符合每日 300 次讀取估算。
  - **重要細節**：`marketPrices` 建議**僅讀取使用者目前有持股的標的**，或由 GitHub Actions 額外維護一份彙總文件 `marketPrices/_bundle`（包含台股熱門 ETF 與所有追蹤標的的收盤價 map），如此使用者一次讀取只需 **1 read** 即可取得所有最新報價，能將免費額度使用效率提升數十倍。
- **Bundle Size（N8：JS 首包 gzip < 250 KB）**：
  - `echarts` 完整引入體積較大（gzip 後可達 300+ KB），必須使用 **ECharts 按需引入（`echarts/core` + `LineChart` / `PieChart` / `BarChart` + `CanvasRenderer`）** 與路由級 `React.lazy` 程式碼分割，確保首頁 JS 首包控制於 250 KB gzip 以內。

## 2. 資料模型與安全規則審查建議

1. **交易金額與小數處理**：
   - PRD 規定「所有金額以整數最小單位儲存（TWD 為元、USD 為分）」。需注意台股 ETF 股價與零股交割實務有小數點（如股價 `185.50`、零股股數 `100.5` 或手續費無條件捨去後為整數元），建議：
     - `transactions.amount` 維持整數最小單位（TWD 元 / USD 分）。
     - `trades.price` 與 `trades.quantity` 可允許正數數值（`number > 0`），而 `fee`、`tax` 與結算金額使用整數最小單位（或明確定義幣別精度 `minorUnitFactor`）。
2. **交易的帳戶變更與負餘額調整**：
   - 安全規則中 `d.type == 'adjust'` 允許 `amount` 為負數（或正數，代表調整差額），其餘 `expense`、`income`、`transfer` 要求 `d.amount > 0`。
   - 轉帳（`transfer`）應在安全規則中驗證 `d.toAccountId is string && d.toAccountId != d.accountId`。
3. **每日淨值快照（`snapshots/{yyyymmdd}`）**：
   - 跨午夜或刪除歷史交易後，應能重新計算並覆寫當日快照，確保淨值曲線與當前交易一致。
4. **使用者一鍵刪除帳號與全部資料（N6）**：
   - 因為沒有 Cloud Functions，刪除帳號須由前端依序批次刪除 `users/{uid}` 下所有已知白名單子集合文件、刪除 `users/{uid}` 主文件，最後呼叫 `user.delete()`（若 auth token 過舊則引導重新驗證再刪除）。

## 3. 待決事項建議方案

| 待決事項 | 建議決策 | 理由 |
| --- | --- | --- |
| 「不要做夢」「不要把細項填入」語意確認 | 維持 PRD 現有解讀，並於首次問卷回饋者測試驗證 | 與 N3（不誇大報酬）及 N7（必填 2 欄）完全一致 |
| 家庭共用帳本 | v1.0 明確排除，v2.0 再評估 | 共用帳本會大幅複雜化 Firestore Rules 與離線衝突解決 |
| 美股、基金、匯率免費資料源 | 台股用 TWSE / TPEx OpenAPI；匯率可用臺灣銀行牌告匯率開放資料或免費 ECB/ExchangeRate API 並寫入 `fxRates` | 皆由 GitHub Actions 抓取並標示 `rateDate` 與 `source`（符合 N4） |
| 是否升級 Blaze 方案 | v1.0 先維持 Spark 免費方案，於用量達 70%（14k writes / 35k reads）時觸發告警再評估 | 符合零成本啟動原則 |
| 網域選擇 | 先用 `<username>.github.io/wealthnote` 部署，預留自訂網域設定 | Vite 透過 `VITE_BASE_PATH` 環境變數即可無痛切換 |
