# 規則帳本

本檔為套件設計與開發階段之規則帳本(藍圖),為要求程式碼須長成什麼樣,或由規格產出之測試(項目/說明/流程)有哪些,包含軸、單一擁有者、已知限制、破壞性變更紀錄,以及對應是哪些測試檔案或指令等,由agent自行編列、擴充與維護.當前已做到哪些記於`sgud/state/state.md`.過長時依類型拆為`rulebook_<類型>.md`,本檔只留索引.

## 一、瀏覽器啟動(Chromium系一律經 w-playwright)

背景:Windows 上 Chromium 系瀏覽器(真 Chrome 153 起、完整 Chromium、Edge)每啟動一個新的根行程,即以錯誤密碼替目前使用者呼叫一次 `LogonUser`(錯誤密碼次數 +1),10 分鐘內 10 次即鎖住帳號.`w-playwright` 於每次啟動合併出恰一串 `--disable-features`(含守門功能 `AutofillAiWalletPrivatePasses`)並統一 Playwright 版本;使用端一律經它啟動,不直接依賴 `playwright`／`playwright-core`.

### R-DWH-PW-01 啟動一律經 w-playwright,且單一啟動點

- 規則:本套件 `src`、`test`、`toolg` 不得以靜態匯入、動態 `import()` 或 `require` 引用 `playwright`／`playwright-core`;瀏覽器只經 `import wpw from 'w-playwright'` 之 `wpw.launchChromium`／`wpw.launchChromiumPersistent` 啟動(不深層匯入 `w-playwright/src/*`).`src` 內啟動點收斂為單一內部函數 `launchBrowser`(`src/fetchMops.mjs`).
- 盤點指令(命中數須為 0;`dist/`、`docs/dist/` 為發布時自動產製之副本,不列入):
  - `rg -n --glob '*.{mjs,js}' --glob '!**/node_modules/**' --glob '!**/dist/**' "(from\s+|import\(\s*|require\(\s*)['\"\`]playwright(-core)?['\"\`/]" src test toolg`
  - `rg -n "\"playwright(-core)?\"\s*:" package.json`
  - 防空集合:同一正則對 `w-playwright` 套件之 `src/_pw.mjs` 必命中 2 處.
- 啟動點全集(`rg -n "wpw\.(launchChromium|launchChromiumPersistent)\(" src`):

  | 站點 | 說明 | 判準 |
  |---|---|---|
  | `src/fetchMops.mjs` `launchBrowser` | `wpw.launchChromium({ headless:true, executablePath: CHROME_PATH, channel:'chrome', args:['--no-sandbox','--disable-setuid-sandbox'], timeout })` | 已套 |
  | `test/tools/hasChrome.mjs` | 以 `wpw.findSystemChrome({ executablePath: CHROME_PATH })` 判斷 Chrome 是否存在,不啟動瀏覽器 | 已套(不啟動) |

- 接線測試(R-PW-WIRING,`test/unit-fetchMopsLaunch.test.mjs`,以 `wpw.setBrowserTypeForTest` 替身,不啟動瀏覽器):斷言替身確被呼叫(次數 >0)、`args` 最後一個元素為恰一串之 `--disable-features=` 且含 `AutofillAiWalletPrivatePasses`、`ignoreDefaultArgs` 為去掉 Playwright 預設之那一串、`headless`／`channel`／`executablePath`(`CHROME_PATH`)／`timeout`／原 `args` 原樣送出.至少一案不用替身:`test/fetchMops.test.mjs` 之 2 個真 Chrome 案例(僅 `W_TEST_INSTALLED_CHROME=1` 時執行,見 R-DWH-PW-04;`npm test` 預設不含此項).
- 變異驗證:把 `launchBrowser` 改為不經 `wpw`、或改變送出之選項,上列接線測試須轉紅(做法見經驗檔).

### R-DWH-PW-02 啟動重試與錯誤契約

- 規則:
  1. 啟動重試次數 = `min(opt.maxRetries, 2)`(最多啟動 3 次;原為 `maxRetries`,預設最多 11 次).`opt.maxRetries` 對頁面導航與查詢之重試不變.理由:Chromium 系每次啟動根行程皆可能觸發一次錯誤密碼計數,守門若因瀏覽器改版而失效,一次呼叫內之啟動次數須遠低於門檻(10).
  2. 只重試 `w-playwright` 之 `E_LAUNCH`、`E_LAUNCH_TIMEOUT`;其餘(`E_ARG`、`E_ENV`、`E_PW_VERSION`、`E_LOGON_GUARD`、`E_BROWSER_MISSING`、`E_INSTALL`,或無 `code` 者)重試不會成功,立即 reject.
  3. reject 之 `Error` 訊息為 `瀏覽器啟動失敗（已重試 N 次）: <w-playwright固定詞彙訊息>`,並帶 `code`(`w-playwright` 之錯誤碼);Playwright 原錯誤只經 `funLog` 交出,`opt.useShowLog` 為 `true` 時以 `console.warn` 印出.
- 測試:`test/unit-fetchMopsLaunch.test.mjs`〈啟動重試〉8 案;各規則皆經變異驗證(取消上限、拒絕類亦重試、不帶 code、不傳 `funLog` 各轉紅).
- 狀態:已套.

### R-DWH-PW-03 依賴宣告與建置

- 規則:`package.json` 之 `dependencies` 宣告 `w-playwright`(`^1.0.1`),不宣告 `playwright`／`playwright-core`(本套件原即未宣告,靠依賴樹提升);`w-fetch-web` 取 `^1.0.44` 以上(其啟動亦經 `w-playwright`).`toolg/gDistRollup.mjs` 之 `external`、`globals` 以 `'w-playwright'` 取代 `'playwright'`,依發布與建置腳本之標準寫法(`'./src'`、`'./dist'`,選項寫於本檔).
- 盤點:`rg -n "playwright" package.json toolg/gDistRollup.mjs`;`npm ls w-playwright playwright-core` 應見單一份 `w-playwright@1.x`、`playwright-core@1.64.1`(精確版,由 `w-playwright` 帶入).
- 驗證:以副本於 `./tmp/` 執行 `toolg/gDistRollup.mjs`,產出之 UMD 含 `require("w-playwright")`、不含 `playwright` 之直接 `require`/`chromium.launch`,且 `require` 該 UMD 可載入、`fetchMops` 為函數.
- 狀態:已套.

### R-DWH-PW-04 啟動真瀏覽器之測試紀律

- 規則:
  1. 會啟動真 Chrome 之測試只有 `test/fetchMops.test.mjs` 之 2 個案例(`fetchMops` 每呼叫啟動一次,故無法同檔共用;皆 `maxRetries: 0`),且僅於環境變數 `W_TEST_INSTALLED_CHROME` 恰為 `1`(明示開啟)並有 Chrome 時執行,其餘情形略過(pending);`npm test`、發布流程與連動跟跑不得啟動任何瀏覽器.判斷「有無 Chrome」一律用 `hasChrome()`(`findSystemChrome`,不啟動瀏覽器),不以真啟動探測.開關由 `test/unit-fetchMopsOptIn.test.mjs` 驗證(子行程以 `test/tools/preloadLaunchRecorder.mjs` 記錄啟動次數:未設、`0`、`true` 皆 0 次,`1` 為 2 次).
  2. 其餘測試(含新增)不得啟動真 Chrome／Edge／完整 Chromium;以 `setBrowserTypeForTest` 替身驗證選項與重試.
  3. 在 Windows 跑上列 2 案前後,讀目前使用者之錯誤密碼次數(`w-playwright/test/tools/readBadPassword.mjs`),須為 0 且前後無增量;可設環境變數 `W_PLAYWRIGHT_LOGON_GUARD=1`,由 `w-playwright` 於每次啟動前檢查(≥1 即 `E_LOGON_GUARD` 拒絕).此環境變數開啟時,替身測試之每次 `launchChromium` 也會讀一次次數(約 0.1 秒,唯讀).
  4. 不得移除或覆寫 `W_PLAYWRIGHT_LOGON_GUARD`;`PWDEBUG`、`SELENIUM_REMOTE_URL` 不得設定(`w-playwright` 以 `E_ENV` 拒絕).

## 二、測試檔對照(改動範圍 → 測試檔)

| 改動範圍 | 測試檔 |
|---|---|
| `src/fetchMops.mjs` 之啟動(`launchBrowser`)、重試、錯誤契約 | `test/unit-fetchMopsLaunch.test.mjs`、`test/fetchMops.test.mjs`(真 Chrome 2 案) |
| `test/tools/hasChrome.mjs` | `test/unit-fetchMopsLaunch.test.mjs`〈hasChrome〉 |
| `src/fetchMops.mjs` 之 payload、查詢、時限、重試與關閉 | `test/unit-fetchMopsTimeout.test.mjs`(替身,不啟動瀏覽器)、`test/fetchMops.test.mjs`(真頁面之 2 案須明示開啟) |
| 真 Chrome 案例之開關(`test/fetchMops.test.mjs`) | `test/unit-fetchMopsOptIn.test.mjs` |
| `src/fetchTwDataHoliday.mjs` | `test/fetchTwDataHoliday.test.mjs` |
| `src/WDwdataHub.mjs`(匯出清單) | `test/WDwdataHub.test.mjs` |
| 其他 `src/fetch*.mjs` 與共用函數 | 同名 `test/<名>.test.mjs` |
| 依賴、`toolg/` | 副本建 dist 驗證(R-DWH-PW-03) |
| 日期與時間處理(`isYmd`、`toDatetimeUTC8`、`fetchArticle` 之 `created`) | `test/isYmd.test.mjs`、`test/toDatetimeUTC8.test.mjs`、`test/fetchAisixiang.test.mjs`、`test/fetchGuancha.test.mjs`(輔助 `test/tools/runInTz.mjs`、`tzRunner.mjs`、`withHostClock.mjs`) |
| `opt` 讀取(`getOptFetch`、各 `fetch*` 之 `getOptReader`、`htmlToMarkdown`) | `test/unit-optReading.test.mjs`(輔助 `test/tools/offlineFetch.mjs`、`spyTimers.mjs`) |
| 輸入拒絕與錯誤訊息(`getStockCodes`、`stockCode`、`aid`／`id`／`slug`、民國日期、固定訊息) | `test/unit-inputGuards.test.mjs` |
| `decodeEntities`、`parseIntComma`、`parseNum`、`yamlEscape` | `test/unit-textHandling.test.mjs`、`test/decodeEntities.test.mjs` |
| `buildTagRe`、`extractTitle`、`fetchAisixiang` 與 `fetchGuancha` 之標籤比對 | `test/unit-tagAttrs.test.mjs` |
| `safeFilename` | `test/safeFilename.test.mjs` |
| `htmlToMarkdown`、`stripHtml`、`readTagAttrs`、`escapeTagGt` | `test/htmlToMarkdown.test.mjs`、`test/stripHtml.test.mjs`、`test/readTagAttrs.test.mjs`、`test/escapeTagGt.test.mjs` |
| 訂閱源之編碼(`decodeXml`、`fetchWithRetry` 之 `decode`) | `test/decodeXml.test.mjs`、`test/fetchRSS.test.mjs`〈訂閱源之編碼〉與〈method為curl之重試與編碼〉、`test/fetchWithRetry.test.mjs` |
| 交出之錯誤物件(`maskErrByUrl`、`toErrUrl`、`fetchWithRetry`、`fetchRSS`、`fetchMoneydj`) | `test/api-errorSecrets.test.mjs`、`test/maskUrl.test.mjs` |
| 輸出欄位單行化與標題去站名(`toOneLine`、`stripSiteName`、`extractTitle`) | `test/unit-singleLineFields.test.mjs`、`test/toOneLine.test.mjs`、`test/stripSiteName.test.mjs` |
| 翻頁合併與代號比對之工作量 | `test/unit-largeData.test.mjs` |
| 非 2xx 回應之連線釋放 | `test/fetchWithRetry.test.mjs`、`test/unit-fetchMopsTimeout.test.mjs` |
| `fetchWithRetry` 重試政策(`wsemi` `pmRetry`) | `test/unit-fetchWithRetryPolicy.test.mjs`、`test/fetchWithRetry.test.mjs` |
| `fetchWithRetry` 之 `headers`、`retryStatus`、`responseType` | `test/unit-fetchWithRetryOptions.test.mjs` |
| `fetchAisixiang`、`fetchGuancha` 之失敗表達、必要結構、翻頁、`message` 與實體解碼 | `test/unit-errorContract.test.mjs` |
| `fetchMoneydj` 之 `onPageDone`、`onPageFail` | `test/unit-moneydjCallbacks.test.mjs` |
| 台股資料與鉅亨網之回應結構不符 | `test/unit-responseGuards.test.mjs` |
| 過程訊息(`useShowLog`、遮罩、檔數)與 `maskUrl` | `test/unit-progressLog.test.mjs`、`test/maskUrl.test.mjs` |
| `hasElement` | `test/hasElement.test.mjs` |

全套:`npm test`(`mocha --parallel "test/*.test.mjs" --timeout 180000`),預設不啟動任何瀏覽器(2 個真 Chrome 案例 pending);設 `W_TEST_INSTALLED_CHROME=1` 時啟動真 Chrome 2 次.

## 三、破壞性變更紀錄

- 改經 `w-playwright` 啟動:`fetchMops` 啟動重試上限改為 2 次(原 `maxRetries`)、拒絕類錯誤不重試、啟動失敗之 `Error` 帶 `code` 且訊息改為 `w-playwright` 之固定詞彙(不再含 Playwright 原錯誤訊息)、`PWDEBUG`／`SELENIUM_REMOTE_URL` 環境下拒絕啟動(`E_ENV`).
- 日期處理改用 `wsemi`(第 846 項):①`fetchAisixiang.fetchArticle`、`fetchGuancha.fetchArticle` 之 frontmatter `created` 由 UTC 日期改為台北日期;②7 個以 'YYYYMMDD' 驗日期之取數函數,年份 0000～0099 之合法日期由拒收改為接受(之後向來源查詢);③`toDatetimeUTC8`(影響 `fetchRSS`、`fetchHackerNews`、`fetchAiNewsAggregator`、`fetchCnyes` 之時間欄位)於有日光節約時間之主機改為正確之 UTC+8(原差 1 小時或日期錯一天;Asia/Taipei 與 UTC 主機之輸出不變).
- 未帶時區之常見寫法之日期與時間字串視作台北牆鐘時間(原依主機時區解讀;Asia/Taipei 主機之輸出,除台灣日光節約時間期間〔如 1979 年〕之字串外不變);帶時區標示者仍換算.
- `fetchTwDataHoliday` 之 `checkDate` 為日曆不存在之日期(如 '20260230')時略過單日比對(原回 `isHoliday:false`).
- 本套件測試:真 Chrome 案例改為 `W_TEST_INSTALLED_CHROME=1` 才執行.
- 設定讀取收嚴、給了而無效之資料識別值改拒收、錯誤訊息不帶值、實體解碼與數值解析之改變:逐項見 README〈Breaking changes〉.
- 晚於 1.0.99:失敗之表達、`failedPages`、必要結構、`fetchMops` 查詢時限、`fetchMoneydj` 回呼、訊息字面與過程訊息之改變,逐項見 README〈Breaking changes〉.
- 晚於 1.0.101:二擇一之識別同時給者拒收、缺主要陣列或必要欄位者視為失敗、訂閱源依標示之編碼解碼、輸出欄位單行化、去站名之條件、markdown 之區塊換行、`safeFilename` 之三個上限、`fetchMops` 之重試延遲與分頁時限,逐項見 README〈Breaking changes〉.
- 晚於 1.0.102:交出之錯誤不帶網址內之憑證(含 `fetchMops`)、無法解析之 `rssUrl` 於入口拒絕、curl 模式採用重試延遲選項並依字元集解碼、`fetchArticle` 之標題改以 `w-fetch-web` 擷取、`safeFilename` 上限改為兩個,逐項見 README〈Breaking changes〉.

## 四、日期與時間處理

背景:日期處理優先用 `wsemi` 之日期函數,不在本套件自寫曆法運算;「今日」與時刻換算之結果不得隨執行環境之時區改變.`dayjs` 由 `wsemi` 提供,`package.json` 不宣告.

### R-DWH-DT-01 日曆合法性交 wsemi

- 規則:'YYYYMMDD' 之合法性一律經單一函數 `isYmd`(只做 8 碼格式檢核與插入分隔字元,日曆合法性交 `wsemi` 之 `isday`);`src` 不得以 `new Date(…)` 建構日期再回推比對.年份 0000～9999 皆依格里曆(含 0000～0099).
- 盤點:`rg -n "new Date\([^)]" src` 應為 0 命中;`rg -n "isYmd\(" src` 之呼叫端為 8 個取數函數(`fetchTaifex`、`fetchTpex3insti`、`fetchTpexMargin`、`fetchTpexStock`、`fetchTwDataHoliday`、`fetchTwseMargin`、`fetchTwseStock`、`fetchTwseT86`)加定義;不得另以正則只檢核 8 碼格式.
- 測試:`test/isYmd.test.mjs`(含年份 0000～0099、閏年與月末邊界、主機時區 Pacific/Apia 整日被跳過之 2011-12-30);`test/fetchTwDataHoliday.test.mjs`〈checkDate為日曆不存在之8碼日期〉.
- 狀態:已套.

### R-DWH-DT-02 「今日」日期一律為台北日期

- 規則:表示「日期」(非時刻)之「今日」以 `wsemi` 之 `genClockTZ('Asia/Taipei').date8()` 取得,不得以 `new Date().toISOString().slice(0,10)`(UTC 日期,台北 0～8 時差一日)或依主機本機時區之寫法(`nowDay2str()`、`toLocaleDateString()`)取得.完整時刻戳(`fetched_at`、`timestamp`)為帶 `Z` 之 ISO 字串(絕對時點),維持 `new Date().toISOString()`.
- 站點全集:`src/fetchAisixiang.mjs` 之 `fetchArticle`(frontmatter `created`)、`src/fetchGuancha.mjs` 之 `fetchArticle`(frontmatter `created`),皆已套.
- 盤點:`rg -n "toISOString\(\)\.slice" src` 應為 0 命中;`rg -n "genClockTZ\(" src` 應見上列 2 站點.
- 測試:`test/fetchAisixiang.test.mjs`、`test/fetchGuancha.test.mjs` 之「created為抓取當下之台北日期」各 4 個注入時刻(跨月、跨年、閏日、未跨日),以 `test/tools/withHostClock.mjs` 固定 `Date` 並把主機時區設為 `Pacific/Honolulu`.
- 狀態:已套.

### R-DWH-DT-03 toDatetimeUTC8 之時區換算

- 規則:
  0. 口徑:輸出一律為 UTC+8,且不隨執行環境之時區改變.
  1. 絕對時點(unix 秒、`Date`、帶時區之字串):轉 dayjs UTC 模式後加 8 小時;不得用 `utcOffset(8)`(該寫法經本機時間加減,跨主機之日光節約時間轉換時差 1 小時,可致日期錯誤).
  2. 未帶時區之日期與時間字串:視作台北牆鐘時間,照所寫之年月日時分秒輸出(無時間部分者 00:00:00),全程不經本機時間.判定用「未帶時區寫法之整串白名單」(`REG_WALL_NUM`:dayjs 自行解析之數字寫法,於 UTC 模式解析;`REG_WALL_TXT`:`.` 分隔日期、數字日期加 AM/PM、英文月名寫法,指定為 UTC 交原生解析);不得改用「偵測時區標示」之黑名單(時區寫法無法窮舉,漏認即把時差丟掉、認過頭即依主機時區).
  3. 判定前去除結尾之括號註記(可多組);去除後才可解析之字串(原字串無法解析)仍回 ''.
  3b. 白名單外之寫法維持原行為:無時刻部分者輸出原生解析之本機欄位,有時刻部分者換算為 UTC+8.
  4. 無法解析(判定前之原字串即無法解析者),或超出 `Date` 可表示範圍者回傳 ''.
- 盤點:`rg -n "\.utcOffset\(" src` 應為 0 命中;`rg -n "from 'dayjs" src` 只有 `src/toDatetimeUTC8.mjs`(時區換算與格式化,`wsemi` 無對應).
- 測試:`test/toDatetimeUTC8.test.mjs`;跨主機時區之案例以 `test/tools/runInTz.mjs` 起子行程(`TZ` 環境變數,回傳前確認時區確實生效).改白名單時做格式組合對拍,判準:新舊版不同之處必須是「解析器於兩主機時區得不同時點(即未帶時區)」且新值等於所寫欄位;另列出未帶時區而未照所寫輸出之寫法(做法見經驗檔).
- 已知限制:⓪白名單外而未帶時區之寫法(巢狀或未閉括號註記、`Fri (GMT), …`、日期後直接接 `-0500`、只寫到小時之英文月名寫法、asctime 寫法、6 位數年份等)交原生解析,結果可能依主機時區而異(原行為);帶時區標示而無時刻部分者(如 '2026-08-07Z')亦依解析所得之本機欄位輸出(原行為).①`fetchAiNewsAggregator` 之 `published_at` 由外部專案產生,格式未連外核實;若其送未帶時區之 UTC 字串,輸出少 8 小時.②`fetchRSS` 優先取 `rss-parser` 之 `isoDate`,未帶時區之 `pubDate` 在 `rss-parser` 內以主機時區解讀(RSS／Atom 規格要求帶時區).③年份 0000～0099 之字串經 dayjs 解析對映為 19xx(`wsemi` 之修正模組為其內部檔,不對外匯出);不存在之日期(如 '2026-02-30')依 dayjs 進位(原行為).

### R-DWH-DT-04 民國年與依賴

- 規則:西元與民國年之換算(`toRocDate`、`fetchTwDataHoliday` 之 `rocToWestern`)為本套件領域轉換,`wsemi` 無對應,維持;`package.json` 之 `dependencies` 不宣告 `dayjs`(由 `wsemi` 提供;建置時併入 UMD).
- 盤點:`rg -n "\"dayjs\"" package.json` 應為 0 命中.
- 狀態:已套.

## 五、參數讀取、輸入拒絕與錯誤訊息

### R-DWH-IN-01 opt 一律經 getOptReader

- 規則:公開函數與 `getOptFetch`、`fetchWithRetry`、`htmlToMarkdown` 之 `opt` 鍵一律以 `wsemi` 之 `getOptReader` 讀(只認一般物件之自身屬性;給了而無效視為未給);整數鍵以 `rd.int` 帶明確範圍:計時毫秒 `{ use: 'timer', min: 1 }`(頁間延遲允許 0 者 `{ use: 'timer' }`)、次數 `{ use: 'count' }`、上限類 `{ use: 'count', min: 1 }`.不得以 `isp0int`／`ispint` 自讀整數鍵(收十六進位與 `Infinity`).
- 盤點:`git grep -n "get(opt," -- src`;命中只許下表(資料引數另以格式檢查,或刻意不套).

  | 站點 | 判準 |
  |---|---|
  | `fetchAisixiang`／`fetchGuancha` 之 `name`、`slug`、`keyword`、`id`、`aid`、`url` | 刻意不套(資料引數,非設定鍵;`slug`、`id`、`aid` 另驗格式,見 R-DWH-IN-02) |

- 回呼鍵(`fetchMoneydj` 之 `onPageDone`、`onPageFail`):以 `rd(鍵, null, isfun, …)` 讀,呼叫時一律 `await`;同步拋錯、被拒之 Promise 與 thenable 處置相同(整個呼叫 reject),不得產生未處理之拒絕.盤點 `rg -n "await onPage(Done|Fail)\(" src` 應見 2 處.
- `opt.debug` 之提示一律指名使用端所呼叫之函數:`getOptFetch(opt, DFLT, '<函數名>')` 之第三引數為必給(`fetchAisixiang` 等一檔多函數者用檔名).盤點 `git grep -n "getOptFetch(opt, DFLT" -- src` 應見 15 處,各帶函數名;`fetchGuancha`、`fetchMops` 不經 `getOptFetch`,自行以 `getOptReader` 讀.
- 所用之抓取層沒有對應選項而不生效之鍵(以 curl 抓取者之 `retryStatus`)於 README 寫明.`baseDelayMs`、`maxDelayMs` 於 `fetch` 與 curl 兩種抓取層皆須傳到:`fetchRSS` 之 `getXmlByCurl` 傳 `getOptFetch` 之值,`fetchGuancha` 之 `getCfg` 只在給了有效值時傳(否則由 `w-fetch-web` 取其預設).盤點 `git grep -n -e "baseDelayMs: cfg.baseDelayMs" -e "'baseDelayMs', 'maxDelayMs'" -- src/fetchRSS.mjs src/fetchGuancha.mjs` 應見 2 處.測試 `fetchRSS.test.mjs`〈method為curl之重試與編碼〉、`fetchGuancha.test.mjs`(503 之重試等待).
- 狀態:已套.

### R-DWH-IN-02 資料識別值與寫入目標:給了而無效即拒收

- 規則:`stockCodes`(五個函數)一律經 `getStockCodes`(未給／空陣列＝全市場;否則須為非空字串之陣列);`fetchTwseStock` 之 `stockCode`、`fetchAisixiang` 之 `aid`／`id`／`slug`、`fetchGuancha` 之 `slug` 接入網址前驗格式;不符即拋固定訊息且不發出請求.遠端回傳之民國日期格式異常(年份非全數字之正整數,或月日非 4 碼數字;`' 12'`、`'12.0'`、`'1e3'` 亦屬異常)即拋錯,不產生 `NaN` 或錯誤年份之日期.
- 盤點:`git grep -n "getStockCodes(" -- src`(5 個呼叫端+定義);`git grep -n "invalid stockCode:\|invalid opt\.\(aid\|id\|slug\)" -- src`(`fetchTwseStock` 1、`fetchAisixiang` 4、`fetchGuancha` 2;`fetchAisixiang` 之 `aid` 另含「未給 `url` 時必填」一則).
- 二擇一之識別選項同時給者亦拒收(不知該以何者為準),一律經 `assertNotBoth`,置於格式檢查與任何請求之前.盤點 `git grep -n "^    assertNotBoth(" -- src` 應見 5 處:`fetchAisixiang` 之 `name`／`slug`、`keyword`／`id`、`aid`／`url`,`fetchGuancha` 之 `name`／`slug` 2 處.其餘公開函數無此類成對選項.
- 狀態:已套.

### R-DWH-IN-03 錯誤訊息不帶輸入值

- 規則:輸入無效之訊息用 `invalid <名稱>: must be <種類>`,不帶傳入值;查無資料等訊息不帶代號與日期;非 JSON 回應不帶回應內容.遠端回傳之狀態文字、欄名可帶(非本套件可判定之輸入值).
- 盤點:`git grep -n 'throw new Error(`' -- src`;每一命中之 `${…}` 只能是遠端回傳值、常數或計數,不得為呼叫端引數.
- 必填參數缺漏亦用同一形式;盤點 `rg -n "throw new Error\('需要" src` 應為 0 命中.
- 過程訊息(`useShowLog`):網址一律經 `maskUrl`(`wsemi` `maskDiagUrl`,得 `https://***`),含外來錯誤訊息者經 `maskUrlInText`;指定個股只印檔數.日期為本套件已驗格式之值,可印.盤點:`rg -n "(console\.(log|warn|error)|stderr\.write)\(.*\$\{(url|rssUrl|targetUrl|pageUrl|apiUrl)\}" src` 應為 0 命中;`rg -n "targetCodes\.join" src` 應為 0 命中;`maskUrl`／`maskUrlInText` 之呼叫 17 處.`fetchMops` 啟動瀏覽器之訊息為 `w-playwright` 之固定詞彙,刻意不套.
- 結果物件之 `message` 為固定詞彙,不帶名稱、主題、筆數或遠端標題;呼叫端所查之值只在 `query`、`resolved`、`url`.
- 轉呼叫底層抓取函數者須把 `useShowLog` 傳下去:`fetchWebByCurl` 之 2 個站點(`fetchRSS` 之 curl 模式、`fetchGuancha`)與 `fetchWithRetry` 之全部站點(經 `getOptFetch`),皆已套.
- 測試:`test/unit-progressLog.test.mjs`、`test/unit-errorContract.test.mjs`.
- 狀態:已套.

### R-DWH-IN-06 交出之錯誤物件不含網址內之憑證

- 規則:公開函數 reject 或放入結果之錯誤,其 `message`、`stack`、`cause` 及其他屬性不得含呼叫端網址之密碼、`帳號:密碼` 組與查詢參數值(依 `wsemi` 之遮罩門檻,4 字元起);本套件自加之 `url` 欄只含來源與路徑(`toErrUrl`,即 `wsemi` `maskDiagHttpUrl` 之 `keepPath`).
- 做法:`fetchWithRetry` 於重試用盡後以 `maskErrByUrl` 交出(是否重試之分類先以原錯誤為之);`fetchMoneydj` 之 `new URL(baseUrl)` 失敗亦同;`fetchMops` 於 `pageUrl`、`apiUrl` 含帳密(`@`)或查詢參數(`?`)時,`reject` 以 `maskErrByUrl`、頁面內查詢回傳之錯誤文字於 Node 端以 `maskTextByUrl` 遮罩(遮罩程式不送進頁面),兩者皆不含者原樣;curl 模式之訊息由 `w-fetch-web` 遮罩,本套件只遮 `url` 欄(`getXmlByCurl`).`fetchMops` 之 `data.raw` 與站方回傳之 JSON 為站方內容,刻意不套.`maskErrByUrl` 遇無應遮罩者回原物件且完全不改寫(無法檢查是否含憑證者,如自有存取器屬性,視同有應遮罩者而回副本):使用端回呼(如 `decode`)所拋之值可能自帶 `url` 欄,只有值等於本套件所加者(`toErrUrl(url)`)才於遮罩副本中還原.結果物件之 `url`、`resolved`、`query` 為呼叫端所給值之回顯,刻意不套.`fetchGuancha` 之 `fetchHtml` 之 `err.url` 只在內部傳遞(各公開函數接住後只取 `message`、`reason`、`httpCode`),刻意不套.
- 盤點:`git grep -n "\.url = " -- src` 應見 4 處(`maskErrByUrl`、`fetchWithRetry`、`fetchRSS` 之 curl 模式三處之值皆出自 `toErrUrl`,`fetchGuancha` 之 `fetchHtml` 一處內部用);`git grep -n "maskErrByUrl(" -- src` 應見呼叫 3 處(`fetchWithRetry`、`fetchMoneydj`、`fetchMops`),另 `src/maskUrl.mjs` 之定義與 `@example` 各 1 處;`git grep -n "maskTextByUrl(" -- src` 應見呼叫 1 處(`fetchMops`),另定義與 `@example` 各 1 處.
- 測試:`test/api-errorSecrets.test.mjs`(公開函數 × 成功、404、拒絕連線、斷線、逾時、網址無法解析 × 帳密、查詢權杖,掃錯誤之全部自身屬性、`cause`、`stack`;新增會打網路之公開函數時須加入該表,`fetchMops` 需瀏覽器故不在表內)、`test/unit-fetchMopsTimeout.test.mjs`(`fetchMops` 之遮罩,以替身)、`test/maskUrl.test.mjs`.
- 狀態:已套.

### R-DWH-IN-04 文字處理單一實作

- 規則:HTML 實體解碼只經 `decodeEntities`(逐個解碼分號結尾之參照,網址之 `&reg=…` 不得被改寫;`<title>` 例外,由 `extractTitle` 交 `w-fetch-web` `getHtmlTitleText` 依 HTML 規則解碼並整理空白);markdown frontmatter 之字串值一律經 `yamlEscape`;比對 HTML 標籤一律經 `buildTagRe`(標籤名後可有空白與屬性,不誤中名稱相近之標籤),標題抽取只有 `extractTitle` 一份;產生檔名只經 `safeFilename`(wsemi `sanitizeFileName`).自 HTML 取出之作者名、主題名、標題與署名皆須解碼且只解一趟;先去標籤、再解碼、再切分(如「作者：標題」),解碼後不再去標籤.
- 輸出之標題、作者、主題名、分類、來源與日期為單行,HTML、XML 與 JSON 來源皆同:文字欄位最後一律經 `toOneLine`(折行收為一個空白,行內空白照留),盤點 `git grep -n "toOneLine(" -- src`(扣除該檔本身)應見 `fetchAisixiang` 6、`fetchGuancha` 4、`fetchRSS` 3、`fetchStatementdog` 2、`fetchAiNewsAggregator` 2、`fetchCnyes`、`fetchHackerNews`、`fetchMoneydj` 各 1;`fetchArticle` 之 `title` 不經 `toOneLine`,由 `getHtmlTitleText` 收連續空白(含全形空格)為一個半形空白;`fetchMops` 之 `data` 與股票、假日資料為站方資料之原值,刻意不套;由正則取出之「日期 時間」以 `wsemi` `strOneline` 固定一個空白(`fetchGuancha` 之 `extractPubTime`、`fetchMoneydj` 之 `time`).標題去站名只經 `stripSiteName`(須有分隔符,去除後為空者維持原文).
- 標籤屬性一律經 `readTagAttrs`(雙引號、單引號、不加引號;引號內之 `>` 不是標籤結尾);`htmlToMarkdown` 與 `stripHtml` 於移除 script、style 與註解之後先經 `escapeTagGt`,其後之正則式才得以 `>` 為標籤結尾.標籤至文末仍未結束者,自該處起不再找標籤(不逐一重掃).站方清單頁之連結解析(`fetchAisixiang`、`fetchGuancha` 之 `href="…"` 正則)刻意不套:以站方現行寫法之網址樣式比對,寫法改變時由必要結構檢查(R-DWH-FT-02)報錯.
- `htmlToMarkdown` 與 `stripHtml` 之換行規則相同:`</div>`、`</li>`、`</tr>`、`</blockquote>`、標題與段落之結尾及 `<br>` 換行,連續三個以上之換行收為兩個;同一列之儲存格以一個空白分隔;相鄰粗體標記之抵銷只在同一行內,不跨段落.區塊之「開頭」與未列之區塊標籤(如 `section`、`dt`)刻意不換行.
- `safeFilename` 之結果同時不超過 200 個碼位與 240 個 UTF-8 位元組,截斷(以字位、保留副檔名)交 `wsemi` `sanitizeFileName` 之 `maxLength`、`maxBytes`,本套件不另寫截斷.每個 UTF-16 碼元至少占 1 位元組,故碼元數亦不超過 240(小於單一檔名上限 255),不需第三個上限.
- 以 `fetch` 取得之 XML 只經 `decodeXml` 解碼(BOM、標頭、宣告、UTF-8),以 `fetch` 取得之 HTML 與 JSON 固定 UTF-8,期交所 CSV 固定 Big5;經 `w-fetch-web` 之 curl 取得者(`fetchRSS` 之 curl 模式、`fetchGuancha`)依該套件之解碼規則,本套件不另解碼.
- 盤點:`git grep -n "htmlDecode" -- src` 只有 `src/decodeEntities.mjs`;`git grep -n "yamlEscape(" -- src` 應見 `fetchAisixiang` 之 `title`、`source` 與 `fetchGuancha` 之 `title`、`source`、`author`、`published` 各列;Grep `<(title|h[1-6]|dt)>` 於 `src/` 只有註解.
- 狀態:已套.

### R-DWH-IN-05 重試政策

- `fetchRSS` 之 `method: 'auto'` 只為「系統無 curl」與「該站擋 curl」而退回內建 fetch;curl 以 `reason: 'internal-address'` 擋下者(公開網址轉址至內網)原樣拋出,不得退回——內建 fetch 自行跟隨轉址,退回即繞過該項檢查.測試 `fetchRSS.test.mjs`(以本機代理回轉址).

- 規則:`fetchWithRetry` 之重試經 `wsemi` 之 `pmRetry`:共 `maxRetries+1` 次、線性退避 `min(baseDelayMs×n, maxDelayMs)`、只重試 5xx／429／`retryStatus`／網路層錯誤、以最後之錯誤 reject;修改此處前後以 `test/unit-fetchWithRetryPolicy.test.mjs` 對照.
- `fetchMops` 之啟動、導航、查詢三處重試同樣經 `pmRetry`,不自寫迴圈:等待 `min(baseDelayMs×n, maxDelayMs)` 毫秒(預設 5000、30000,取自 `opt`);導航以最後之原錯誤 reject,查詢用盡後交回最後之錯誤結果.盤點 `rg -n "pmRetry\(" src` 應見 4 處(`fetchMops` 3、`fetchWithRetry` 1).
- `headers`、`retryStatus` 於呼叫當下取副本;標頭名稱不分大小寫,使用端已給有效之 `User-Agent` 者不補預設且照其寫法送出;`retryStatus` 各元素須為十進位整數或其字串,任一元素不合格即整個視為未給(`rd.arr` 之語意,不只剔除該元素).
- 非 2xx 回應於拋錯前取消未讀之本文(不等待,失敗不取代原錯誤),否則連線留待回收,連續重試時開啟中之連線隨次數增加.站點:`fetchWithRetry` 之 `fetchOnce`、`fetchMops` 之 `queryInPage`,皆已套;盤點 `git grep -n "\.cancel()" -- src` 應見 2 處.
- 狀態:已套.

## 六、抓取結果與失敗之表達

### R-DWH-FT-01 失敗之表達

- 規則:`fetchAisixiang`、`fetchGuancha` 之公開抓取函數(含 `fetchAuthorsList`、`fetchTopicsList`)於抓取或解析失敗一律回 `{ status: 'error', site, mode, …, error }`,不 reject;參數不合法者 reject.其餘函數於抓取或解析失敗一律 reject(`fetchTaifex` 之單支失敗記於 `errors`,`fetchMops` 之單一市場別失敗記於該筆之 `error`).不得有第三種表達.
- 測試:`test/unit-errorContract.test.mjs`〈各公開函數於抓取失敗時一律回 status 為 error〉、〈參數不合法者照舊 reject〉.
- 狀態:已套.

### R-DWH-FT-02 必要結構與 0 筆之分辨

- 規則:解析得 0 筆時,頁面或回應缺少必要結構者為失敗;必要結構仍在且清單內確無項目者才是成功 0 筆.「必要結構」須以真實樣本為據;取不到「沒有資料」之真實樣本者不猜,維持現況並列於下表.
- 站點全集:

  | 函數 | 必要結構(0 筆時才檢) | 判準 |
  |---|---|---|
  | `fetchAisixiang` 作者頁 | class 含 `thinktank-author-` 之元素(只有標題者不算);且文章清單內無 `/data/` 連結 | 已套 |
  | `fetchAisixiang` 關鍵字與標題搜尋 | `div.search_list`;且其內無連結 | 已套 |
  | `fetchAisixiang` 主題頁 | `div.tips` 或 `div.list_page`;且頁內無 `/data/` 連結 | 已套 |
  | `fetchAisixiang` 作者清單、主題清單,`fetchGuancha` 作者索引 | 至少 1 筆(站方必有) | 已套 |
  | `fetchGuancha` 列表頁 | `ul.list-wrap`、`ul.column-list` 或 `ul.auther-column-list`(作者頁,站方之拼法);且其內無連結 | 已套 |
  | `fetchCnyes` | `items.data` 為陣列(空陣列為沒有更多資料) | 已套 |
  | `fetchTwseStock`、`fetchTwseMargin`、`fetchTwseT86`、`fetchTpexStock`、`fetchTpexMargin`、`fetchTpex3insti` | 目標表或主要陣列存在(`fetchTwseStock`:單一股票為 `data`,全市場為 `tables`)、欄位相符、各列為陣列;以固定 index 解析者(`fetchTwseMargin`、`fetchTpexMargin`)逐欄核對關鍵欄位之名稱與位置,備援選表亦同 | 已套(`fetchTpexStock` 回傳原始列與欄名、不依欄名解讀,備援只核對欄數,刻意不套) |
  | `fetchTaifex` | 三支 CSV 各自之全部所需欄位(`FUTURES_FIELDS` 與到期月份、`INSTITUTIONAL_FIELDS` 與身份別、`PC_RATIO_FIELDS`),缺任一者該支失敗 | 已套 |
  | `fetchHackerNews`、`fetchAiNewsAggregator`、`fetchMoneydj` 之單頁 | — | 刻意不套(取不到「沒有資料」之真實樣本;`fetchMoneydj` 全部頁面皆 0 筆時 reject) |

- 遠端欄位一律以 `get` 取並先驗型別,不得因回應為 `null` 或缺欄而拋裸 `TypeError`.
- 測試:`test/unit-errorContract.test.mjs`、`test/unit-responseGuards.test.mjs`.

### R-DWH-FT-03 翻頁與缺頁

- 規則:`fetchGuancha` 第 2 頁以後只有 HTTP 404、轉回首頁、結構在而 0 筆、無新項目才視為到底;其他失敗記入結果之 `failedPages` 並續抓,連續 2 頁失敗即停;沒有缺頁時不帶此鍵.`fetchAisixiang` 以首頁所載之總頁數翻頁,任一頁失敗即整體為 error.`fetchMoneydj` 單頁失敗以 `opt.onPageFail(page, err)` 告知並跳過.
- 頁間等待只在還要抓下一頁時發生(達目標筆數、達頁數上限、最後一個市場別之後不等待).盤點 `rg -n "await delay\(|waitForTimeout\(" src`,逐一核對其外之條件.
- 狀態:已套.

### R-DWH-FT-04 等待外部者皆有時限

- 規則:每一處等待外部回應者須有時限.`fetchMops` 之頁內請求以 `opt.timeout` 為限(頁內 `AbortController`,涵蓋讀取回應內容),node 端另以 `timeout` 加 10 秒為保護時限;啟動以 `w-playwright` 之 `timeout`、導航以 `page.goto` 之 `timeout` 為限;開啟分頁以 60 秒、頁面等待以該秒數加 10 秒為限(`pmTimeout`),逾時者照常關閉瀏覽器後 reject.關閉瀏覽器以 30 秒為限,其失敗不取代結果或原錯誤.頁內執行之函數會被序列化,不得引用模組層之變數,參數一律經 `evaluate` 之引數傳入.
- 盤點:`git grep -n "browser\.\|page\." -- src/fetchMops.mjs` 之每一個 `await` 皆有上述時限之一.
- 測試:`test/unit-fetchMopsTimeout.test.mjs`.
- 狀態:已套.

### R-DWH-FT-05 模組層之表不直接交出

- 規則:匯出或回傳模組層之表、物件者交副本(`KNOWN_TOPICS`、`MARKET_KINDS`、`TPEX_FIELD_MAP`、`fetchGuancha` 之 `lookupTopic`),模組內一律讀私有之原表.不凍結(使用端可就地排序).
- 盤點:`rg -n "^export \{" src` 逐一核對所匯出之物件;`rg -n "^let (KNOWN_TOPICS|MARKET_KINDS|TPEX_FIELD_MAP) = " src` 之 3 處皆由私有表複製.
- 狀態:已套.

### R-DWH-FT-06 工作量隨資料量成比例

- 規則:翻頁結果逐筆 `push` 進同一陣列,不以 `concat` 逐頁重建(每頁複製先前全部結果),亦不以展開運算子一次傳入整頁(元素過多時超出引數上限);以代號清單過濾資料列時先轉 `Set` 再查詢,比對方式為全等.
- 盤點:`git grep -n "\.concat(\|push(\.\.\." -- src` 應為 0 命中;`git grep -n "new Set(targetCodes)" -- src` 應見 5 處(`fetchTwseMargin`、`fetchTwseT86`、`fetchTpexStock`、`fetchTpexMargin`、`fetchTpex3insti`).
- 測試:`test/unit-largeData.test.mjs`(以複製與走訪之次數斷言,不以耗時).
- 狀態:已套.
