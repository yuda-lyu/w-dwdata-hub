# 狀態(現況)

本檔記當前已開發功能之最新狀態:各功能做到哪裡、對應之規則帳本條目與測試檔、已知缺口與待辦、最近一次驗證或發布之版本.規則帳本(`sgud/rule/rulebook.md`)為藍圖、本檔為現況,兩者比對即知尚未做到者.接續工作時先讀此檔;只記現況,不寫過程(過程寫入`sgud/exp/experience.md`).

- 最近一次驗證:2026-12-11,全套 323 passing／0 failing／2 pending(真 Chrome 2 案預設不執行,`npm test` 不啟動任何瀏覽器;上次含真 Chrome 全過為 2026-11-13).`opt` 讀取收嚴、輸入拒絕、固定錯誤訊息、實體解碼與數值解析之改動未提交、未發布(行為改變見 README〈Breaking changes〉).
- 日期處理:`dist/` 已依 `toolg/gDistRollup.mjs` 重建;`wsemi` 取 `^1.9.112`;`dayjs` 不宣告(由 `wsemi` 提供),只 `toDatetimeUTC8` 直接引用.規則見帳本〈四、日期與時間處理〉(R-DWH-DT-01～04).
- 瀏覽器啟動:已改經 `w-playwright`(`^1.0.14`;本機安裝樹之 `playwright-core` 為 1.65.1),本套件不再直接依賴 `playwright`／`playwright-core`.

## 功能與測試對照

| 功能(`src/`) | 做到哪裡 | 規則帳本 | 測試檔 |
|---|---|---|---|
| `fetchMops`(公開資訊觀測站重大訊息) | 完成;系統 Chrome 經 `w-playwright` 啟動;啟動重試上限 2 次;啟動失敗之 `Error` 帶 `code` | R-DWH-PW-01～04 | `test/fetchMops.test.mjs`(真 Chrome 2 案,`W_TEST_INSTALLED_CHROME=1` 才跑)、`test/unit-fetchMopsLaunch.test.mjs`(替身 14 案)、`test/unit-fetchMopsOptIn.test.mjs`(開關) |
| `fetchRSS`、`fetchHackerNews`、`fetchAiNewsAggregator` | 完成(一般新聞;`fetchRSS` 之 curl 模式經 `w-fetch-web`);`time` 為 UTC+8,未帶時區之常見寫法視作台北時間 | R-DWH-DT-03 | `test/<函數名>.test.mjs` |
| `fetchCnyes`、`fetchMoneydj`、`fetchStatementdog` | 完成(台股新聞) | — | 同上 |
| `fetchTwseStock`、`fetchTpexStock`、`fetchTwseMargin`、`fetchTpexMargin`、`fetchTwseT86`、`fetchTpex3insti`、`fetchTaifex`、`fetchTwDataHoliday` | 完成(台股資料) | — | 同上 |
| `fetchAisixiang`、`fetchGuancha` | 完成(中文評論網站;`fetchGuancha` 經 `w-fetch-web` 之 curl;`fetchArticle` 之 `created` 為台北日期) | R-DWH-DT-02 | 同上 |
| 共用:`fetchWithRetry`、`getOptFetch`、`getStockCodes`、`yamlEscape`、`isYmd`、`toRocDate`、`toDatetimeUTC8`、`decodeEntities`、`htmlToMarkdown`、`stripHtml`、`extractDivContent`、`parseIntComma`、`safeFilename` | 完成,不對外匯出 | R-DWH-IN-01～05 | 同名 `test/<名>.test.mjs`、`test/WDwdataHub.test.mjs`(匯出清單)、`test/unit-optReading.test.mjs`、`test/unit-inputGuards.test.mjs`、`test/unit-textHandling.test.mjs`、`test/unit-fetchWithRetryPolicy.test.mjs` |

## 已知缺口與待辦

- `docs/dist/` 為上一版建置,於發布時由發布列自動重產,非待辦.
- 未做(帳本 R-DWH-IN-03):`useShowLog` 之進度紀錄仍印請求網址、日期與股票代號清單(代號只驗非空字串),未依跨套件規格之遮罩要求收斂;`fetchGuancha`、`fetchAisixiang` 回傳結果之 `message` 欄仍帶呼叫端之名稱／主題或遠端頁面標題.
- 未做(帳本 R-DWH-IN-01):`fetchMoneydj` 之 `onPageDone` 判定.
- README 範例以 `showLog: false` 傳入,而程式讀的鍵是 `useShowLog`(範例之設定無作用);尚未改正.
- 已知限制(詳帳本 R-DWH-DT-03):白名單外而未帶時區之罕見寫法仍依主機時區;`fetchAiNewsAggregator` 之外部時間格式未連外核實(若送無時區之 UTC 字串,`time` 少 8 小時);`fetchRSS` 之無時區 `pubDate` 由 `rss-parser` 依主機時區解讀;年份 0000～0099 之時間字串經 `toDatetimeUTC8` 對映為 19xx(原行為).
- 現有測試檔名未依 `unit-`／`api-`／`e2e-` 前綴分層(新增者 `unit-fetchMopsLaunch.test.mjs`、`unit-fetchMopsOptIn.test.mjs` 依前綴);既有檔不重新命名.
- 啟動重試上限(2 次)為本套件主責之決定,使用端若要求維持原 `maxRetries` 次數須另行裁示(見 R-DWH-PW-02).
- 真 Chrome／Edge 之守門驗證由 `w-playwright` 之 `api-realChromeGuard` 負責;本套件之真 Chrome 案例僅作端對端確認,未獨立驗證各瀏覽器版本;且預設不執行,`fetchMops` 頁面內查詢之端對端行為只在明示開啟時驗證.
