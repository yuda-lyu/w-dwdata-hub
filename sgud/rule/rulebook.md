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
| `src/fetchMops.mjs` 之 payload、查詢與重試(頁面內) | `test/fetchMops.test.mjs`(頁面內查詢之 2 案須明示開啟) |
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
| `fetchWithRetry` 重試政策(`wsemi` `pmRetry`) | `test/unit-fetchWithRetryPolicy.test.mjs`、`test/fetchWithRetry.test.mjs` |

全套:`npm test`(`mocha --parallel "test/*.test.mjs" --timeout 180000`),預設不啟動任何瀏覽器(2 個真 Chrome 案例 pending);設 `W_TEST_INSTALLED_CHROME=1` 時啟動真 Chrome 2 次.

## 三、破壞性變更紀錄

- 改經 `w-playwright` 啟動:`fetchMops` 啟動重試上限改為 2 次(原 `maxRetries`)、拒絕類錯誤不重試、啟動失敗之 `Error` 帶 `code` 且訊息改為 `w-playwright` 之固定詞彙(不再含 Playwright 原錯誤訊息)、`PWDEBUG`／`SELENIUM_REMOTE_URL` 環境下拒絕啟動(`E_ENV`).
- 日期處理改用 `wsemi`(第 846 項):①`fetchAisixiang.fetchArticle`、`fetchGuancha.fetchArticle` 之 frontmatter `created` 由 UTC 日期改為台北日期;②7 個以 'YYYYMMDD' 驗日期之取數函數,年份 0000～0099 之合法日期由拒收改為接受(之後向來源查詢);③`toDatetimeUTC8`(影響 `fetchRSS`、`fetchHackerNews`、`fetchAiNewsAggregator`、`fetchCnyes` 之時間欄位)於有日光節約時間之主機改為正確之 UTC+8(原差 1 小時或日期錯一天;Asia/Taipei 與 UTC 主機之輸出不變).
- 未帶時區之常見寫法之日期與時間字串視作台北牆鐘時間(原依主機時區解讀;Asia/Taipei 主機之輸出,除台灣日光節約時間期間〔如 1979 年〕之字串外不變);帶時區標示者仍換算.
- `fetchTwDataHoliday` 之 `checkDate` 為日曆不存在之日期(如 '20260230')時略過單日比對(原回 `isHoliday:false`).
- 本套件測試:真 Chrome 案例改為 `W_TEST_INSTALLED_CHROME=1` 才執行.
- 設定讀取收嚴、給了而無效之資料識別值改拒收、錯誤訊息不帶值、實體解碼與數值解析之改變(未發布):逐項見 README〈Breaking changes〉.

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
  | `fetchMoneydj` 之 `onPageDone` | 未套(回呼之判定不在本輪範圍) |

- 狀態:已套.

### R-DWH-IN-02 資料識別值與寫入目標:給了而無效即拒收

- 規則:`stockCodes`(五個函數)一律經 `getStockCodes`(未給／空陣列＝全市場;否則須為非空字串之陣列);`fetchTwseStock` 之 `stockCode`、`fetchAisixiang` 之 `aid`／`id`／`slug`、`fetchGuancha` 之 `slug` 接入網址前驗格式;不符即拋固定訊息且不發出請求.遠端回傳之民國日期格式異常(年份非全數字之正整數,或月日非 4 碼數字;`' 12'`、`'12.0'`、`'1e3'` 亦屬異常)即拋錯,不產生 `NaN` 或錯誤年份之日期.
- 盤點:`git grep -n "getStockCodes(" -- src`(5 個呼叫端+定義);`git grep -n "invalid stockCode:\|invalid opt\.\(aid\|id\|slug\)" -- src`(`fetchTwseStock` 1、`fetchAisixiang` 3、`fetchGuancha` 2).
- 狀態:已套.

### R-DWH-IN-03 錯誤訊息不帶輸入值

- 規則:輸入無效之訊息用 `invalid <名稱>: must be <種類>`,不帶傳入值;查無資料等訊息不帶代號與日期;非 JSON 回應不帶回應內容.遠端回傳之狀態文字、欄名可帶(非本套件可判定之輸入值).
- 盤點:`git grep -n 'throw new Error(`' -- src`;每一命中之 `${…}` 只能是遠端回傳值、常數或計數,不得為呼叫端引數.
- 狀態:錯誤訊息已套.未套:`useShowLog` 之進度紀錄仍印請求網址與日期(含呼叫端覆寫之網址),未依跨套件規格之遮罩要求收斂.

### R-DWH-IN-04 文字處理單一實作

- 規則:HTML 實體解碼只經 `decodeEntities`(逐個解碼分號結尾之參照,網址之 `&reg=…` 不得被改寫);markdown frontmatter 之字串值一律經 `yamlEscape`;比對 HTML 標籤一律經 `buildTagRe`(標籤名後可有空白與屬性,不誤中名稱相近之標籤),標題抽取只有 `extractTitle` 一份;產生檔名只經 `safeFilename`(wsemi `sanitizeFileName`).
- 盤點:`git grep -n "htmlDecode" -- src` 只有 `src/decodeEntities.mjs`;`git grep -n "yamlEscape(" -- src` 應見 `fetchAisixiang` 之 `title`、`source` 與 `fetchGuancha` 之 `title`、`source`、`author`、`published` 各列;Grep `<(title|h[1-6]|dt)>` 於 `src/` 只有註解.
- 狀態:已套.

### R-DWH-IN-05 重試政策

- `fetchRSS` 之 `method: 'auto'` 只為「系統無 curl」與「該站擋 curl」而退回內建 fetch;curl 以 `reason: 'internal-address'` 擋下者(公開網址轉址至內網)原樣拋出,不得退回——內建 fetch 自行跟隨轉址,退回即繞過該項檢查.測試 `fetchRSS.test.mjs`(以本機代理回轉址).

- 規則:`fetchWithRetry` 之重試經 `wsemi` 之 `pmRetry`:共 `maxRetries+1` 次、線性退避 `min(baseDelayMs×n, maxDelayMs)`、只重試 5xx／429／`retryStatus`／網路層錯誤、以最後之錯誤 reject;修改此處前後以 `test/unit-fetchWithRetryPolicy.test.mjs` 對照.
- 狀態:已套.
