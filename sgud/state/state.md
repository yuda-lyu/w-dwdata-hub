# 狀態(現況)

本檔記當前已開發功能之最新狀態:各功能做到哪裡、對應之規則帳本條目與測試檔、已知缺口與待辦、最近一次驗證或發布之版本.規則帳本(`sgud/rule/rulebook.md`)為藍圖、本檔為現況,兩者比對即知尚未做到者.接續工作時先讀此檔;只記現況,不寫過程(過程寫入`sgud/exp/experience.md`).

- 最近一次驗證:2027-01-01(晚於 1.0.102),全套 592 passing／0 failing／2 pending,`eslint`(`src`、`test`)0 問題(真 Chrome 2 案預設不執行,`npm test` 不啟動任何瀏覽器;上次含真 Chrome 全過為 2026-11-13;`fetchMops` 另以受管之 chrome-headless-shell 對本機假伺服器實跑:2026-12-29 為正常、標頭或本文遲未送達、先失敗後成功,2026-12-30 為正常、連續 503 且延遲選項生效,2027-01-01 為網址帶帳密與查詢權杖之導航被拒、404、逾時、`apiUrl` 無法解析與頁面內 `fetch` 拒絕,交出者皆不含憑證且成功路徑逐值不變;開啟分頁與頁面等待之逾時只以替身驗證).行為改變見 README〈Breaking changes〉「晚於1.0.102」.
- 日期處理:`dayjs` 不宣告(由 `wsemi` 提供),只 `toDatetimeUTC8` 直接引用.規則見帳本〈四、日期與時間處理〉(R-DWH-DT-01～04).
- 瀏覽器啟動:經 `w-playwright`,本套件不再直接依賴 `playwright`／`playwright-core`.

## 功能與測試對照

| 功能(`src/`) | 做到哪裡 | 規則帳本 | 測試檔 |
|---|---|---|---|
| `fetchMops`(公開資訊觀測站重大訊息) | 完成;系統 Chrome 經 `w-playwright` 啟動;啟動重試上限 2 次;啟動失敗之 `Error` 帶 `code`;`pageUrl`、`apiUrl` 帶帳密或查詢參數時,交出之錯誤不含其值;查詢以 `opt.timeout` 為限;開啟分頁以 60 秒、頁面等待以該秒數加 10 秒為限;重試等待可由 `baseDelayMs`、`maxDelayMs` 調整;關閉失敗不影響結果 | R-DWH-PW-01～04、R-DWH-FT-04 | `test/unit-fetchMopsTimeout.test.mjs`(替身)、`test/fetchMops.test.mjs`(真 Chrome 2 案,`W_TEST_INSTALLED_CHROME=1` 才跑)、`test/unit-fetchMopsLaunch.test.mjs`(替身 14 案)、`test/unit-fetchMopsOptIn.test.mjs`(開關) |
| `fetchRSS`、`fetchHackerNews`、`fetchAiNewsAggregator` | 完成(一般新聞;`fetchRSS` 之 curl 模式經 `w-fetch-web`,依該套件之解碼規則、重試等待生效;`fetch` 模式依 BOM、標頭、XML 宣告之編碼解碼);`time` 為 UTC+8,未帶時區之常見寫法視作台北時間 | R-DWH-DT-03、R-DWH-IN-04、R-DWH-IN-06 | `test/<函數名>.test.mjs`、`test/decodeXml.test.mjs`、`test/unit-singleLineFields.test.mjs`、`test/api-errorSecrets.test.mjs` |
| `fetchCnyes`、`fetchMoneydj`、`fetchStatementdog` | 完成(台股新聞);`fetchMoneydj` 有 `onPageDone`、`onPageFail` | R-DWH-FT-02～03 | 同上;`test/unit-moneydjCallbacks.test.mjs`、`test/unit-responseGuards.test.mjs` |
| `fetchTwseStock`、`fetchTpexStock`、`fetchTwseMargin`、`fetchTpexMargin`、`fetchTwseT86`、`fetchTpex3insti`、`fetchTaifex`、`fetchTwDataHoliday` | 完成(台股資料);缺主要陣列、必要欄位或欄位佈局不符者拒絕 | R-DWH-FT-02、R-DWH-FT-06 | 同上;`test/unit-responseGuards.test.mjs`、`test/unit-largeData.test.mjs` |
| `fetchAisixiang`、`fetchGuancha` | 完成(中文評論網站,2026-12-29 對真站核對網址與分類;`fetchGuancha` 經 `w-fetch-web` 之 curl;`fetchArticle` 之 `created` 為台北日期);失敗一律回 `status: 'error'`,`fetchGuancha` 缺頁列於 `failedPages`;二擇一之識別同時給者拒收 | R-DWH-DT-02、R-DWH-IN-02、R-DWH-FT-01～03、R-DWH-FT-06 | 同上;`test/unit-errorContract.test.mjs`、`test/unit-inputGuards.test.mjs`、`test/unit-singleLineFields.test.mjs`、`test/unit-largeData.test.mjs` |
| 共用:`fetchWithRetry`、`getOptFetch`、`getStockCodes`、`yamlEscape`、`isYmd`、`toRocDate`、`toDatetimeUTC8`、`decodeEntities`、`htmlToMarkdown`、`stripHtml`、`extractDivContent`、`parseIntComma`、`safeFilename`、`maskUrl`、`hasElement`、`toOneLine`、`stripSiteName`、`decodeXml`、`readTagAttrs`、`escapeTagGt`、`assertNotBoth` | 完成,不對外匯出;`fetchWithRetry`、`fetchMoneydj` 與 `fetchMops` 交出之錯誤不含網址內之憑證(`maskUrl.mjs` 之 `maskErrByUrl`、`maskTextByUrl`、`toErrUrl`) | R-DWH-IN-01～06、R-DWH-FT-05 | 同名 `test/<名>.test.mjs`、`test/WDwdataHub.test.mjs`(匯出清單)、`test/unit-optReading.test.mjs`、`test/unit-inputGuards.test.mjs`、`test/unit-textHandling.test.mjs`、`test/unit-fetchWithRetryPolicy.test.mjs`、`test/unit-fetchWithRetryOptions.test.mjs`、`test/unit-progressLog.test.mjs`、`test/api-errorSecrets.test.mjs` |

## 已知缺口與待辦

- `docs/dist/` 為上一版建置,於發布時由發布列自動重產,非待辦.
- `fetchGuancha.KNOWN_TOPICS` 為手工整理(2026-12-29 逐一對真站各取第 1 頁,40 筆皆有資料);站方停用或更名後,該主題回 `status: 'error'`,須依首頁之導覽與專題標籤重新整理(做法見 `sgud/exp/experience.md`〈站方整站改網址〉).
- `fetchHackerNews`、`fetchAiNewsAggregator` 與 `fetchMoneydj` 之單頁,0 筆時不分辨沒有資料與結構改變(帳本 R-DWH-FT-02;缺真實樣本).
- curl 抓取層不重試 HTTP 4xx(429 除外),`fetchRSS` 之 `retryStatus` 於 `method: 'curl'` 不生效(README 已寫明).
- 錯誤物件之遮罩依 `wsemi` 之門檻:查詢參數值與密碼 4 字元以下者不遮;錯誤訊息中與查詢參數值相同之其他文字一併以 `***` 代之.結果物件之 `url`、`resolved`、`query` 照呼叫端所給回顯.
- `fetchMops` 交出之錯誤遮罩只涵蓋呼叫端所給之 `pageUrl`、`apiUrl`;`data.raw` 與站方回傳之 JSON 照原樣(站方內容,其中若回顯查詢參數值亦在內).
- `fetchArticle` 之 `title` 經 `w-fetch-web` `getHtmlTitleText`:含全形空格者收為半形空格、標題內未跳脫之 `<` 之後被截去、`CDATA` 包住者視為無標題(見 README〈Breaking changes〉;主控 2027-01-01 定採此規則,`<` 之截去由 `w-fetch-web` 更正).
- `fetchTwseStock`、`fetchTwseMargin`、`fetchTaifex` 之必要結構已於 2026-12-30 對真站核對:交易日(12-29)皆成功(全市場 `tables` 10 張),週日(12-27)`fetchTwseStock`、`fetchTwseMargin` 由站方之非 OK 狀態拒絕.
- 已知限制(詳帳本 R-DWH-DT-03):白名單外而未帶時區之罕見寫法仍依主機時區;`fetchAiNewsAggregator` 之外部時間格式未連外核實(若送無時區之 UTC 字串,`time` 少 8 小時);`fetchRSS` 之無時區 `pubDate` 由 `rss-parser` 依主機時區解讀;年份 0000～0099 之時間字串經 `toDatetimeUTC8` 對映為 19xx(原行為).
- 現有測試檔名未依 `unit-`／`api-`／`e2e-` 前綴分層(新增者 `unit-fetchMopsLaunch.test.mjs`、`unit-fetchMopsOptIn.test.mjs` 依前綴);既有檔不重新命名.
- 啟動重試上限(2 次)為本套件主責之決定,使用端若要求維持原 `maxRetries` 次數須另行裁示(見 R-DWH-PW-02).
- 真 Chrome／Edge 之守門驗證由 `w-playwright` 之 `api-realChromeGuard` 負責;本套件之真 Chrome 案例僅作端對端確認,未獨立驗證各瀏覽器版本;且預設不執行,`fetchMops` 頁面內查詢之端對端行為只在明示開啟時驗證.
