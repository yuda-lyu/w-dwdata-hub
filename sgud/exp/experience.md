# 累積經驗

本檔為執行工作時特有之累積經驗,留給後續之嘗試、執行與判斷,由agent自行編列、擴充與維護.過長時抽出舊者為`experience_<年月日>.md`,並於本檔註明何時抽出.

## 改經 w-playwright 啟動瀏覽器(2026-11-13)

- **修前碼無法再執行,先紅後綠改以變異驗證**:`package.json` 本就未宣告 `playwright`(靠 `w-fetch-web` 舊版提升),升 `w-fetch-web` 後 `node_modules` 已無 `playwright`,修前之 `fetchMops.mjs` 連載入都失敗,且修前之真瀏覽器測試依紀律不得跑.故新測試的「紅」改在 `./tmp/<案名>/mut/` 之副本植入變異取得(不改 repo 內檔案):逐一做「不經 `wpw`」、「取消重試上限」、「拒絕類亦重試」、「不帶 `code`」、「不傳 `funLog`」、「不送 `executablePath`」、「`args` 少 `--no-sandbox`」,各變異皆有測試轉紅,無變異對照全綠.變異點字串須在原檔恰出現 1 次,否則腳本拋錯.變異副本放在 `./tmp/` 內即可解析 repo 根之 `node_modules`,不需目錄連結.
- **替身層仍會讀登入守門**:環境變數 `W_PLAYWRIGHT_LOGON_GUARD=1` 時,即使以 `setBrowserTypeForTest` 替身取代 BrowserType,`launchChromium` 在呼叫替身前仍讀一次目前使用者之錯誤密碼次數(`channel: 'chrome'` 屬非 headless shell),故替身測試每案約多 0.1 秒,且錯誤次數 ≥1 時這些測試會以 `E_LOGON_GUARD` 失敗——這是預期的拒絕,不是測試缺陷.
- **拒絕類錯誤碼的取得**:替身測試要驗「不重試」時,不必真造 `E_LOGON_GUARD`;設 `SELENIUM_REMOTE_URL` 即可使 `w-playwright` 在呼叫替身之前以 `E_ENV` 拒絕(替身呼叫 0 次),測後須還原環境變數.以 `console.warn` 攔截計算 `[Retry` 行數即可判斷有無重試,不必以計時推論.
- **`E_BROWSER_MISSING` 在本套件不可達**:`E_BROWSER_MISSING` 僅用於 Playwright 受管瀏覽器缺檔,本套件固定給 `channel: 'chrome'`(系統通道),缺 Chrome 時為 `E_LAUNCH`,仍會被重試(上限 2 次).
- **`findSystemChrome` 只判存在**:取代真啟動探測後,「有 Chrome 但無法啟動」之環境不再被自動跳過,真 Chrome 案例會失敗而非略過.
- **真 Chrome 案例的節奏**:`test/fetchMops.test.mjs` 之 2 案各約 7～9 秒;`mocha --parallel` 下與替身測試檔在不同行程,替身測試只讀錯誤次數、不啟動瀏覽器,不影響真啟動序列.

## 日期處理改用 wsemi 與主機時區(2026-12-03)

- **dayjs 之 `utcOffset(8)` 不是時區無關**:對本機模式之 dayjs 物件呼叫 `utcOffset(8)`,實作是「本機時間加(8 小時+本機偏移)分鐘」再以本機欄位輸出,跨本機之日光節約時間轉換即差 1 小時(Santiago 可差一天);純日期字串另受「當地 00:00 不存在」影響.在 Asia/Taipei 與 UTC 主機上完全看不出,既有「不受時區影響」測試(只比兩種寫法)亦照綠.查法:以子行程 `TZ=<時區>` 跑,對照純 UTC 運算之參考解(`new Date(ms + 8h).toISOString()`),列入有日光節約時間之時區(America/New_York、America/Santiago、America/Havana、Asia/Beirut、Australia/Lord_Howe).
- **刪除 `process.env.TZ` 不會回到系統時區**(Node 24,Windows):先記 `Intl.DateTimeFormat().resolvedOptions().timeZone`,還原時先設回再刪(`test/tools/withHostClock.mjs`).
- **注入「現在」**:`node:test` 之 `mock.timers.enable({ apis: ['Date'], now })` 在 mocha 內可用,同時固定 `new Date()` 與 `Date.now()`(`genClockTZ` 取 `Date.now()`),不影響計時器與網路.本機在 Asia/Taipei 時,「依主機時區取今日」之錯誤實作與正確者同值,測試須另把主機時區設為偏移不同者才有鑑別力.
- **不啟動真 Chrome 跑全套**:真 Chrome 2 案已改為 `W_TEST_INSTALLED_CHROME=1` 才執行,`npm test` 預設即不啟動.要證明「不啟動」或做修前證據時:以 `--import` 前置呼叫 `wpw.setBrowserTypeForTest` 只記錄啟動(`test/tools/preloadLaunchRecorder.mjs`),並把 `CHROME_PATH` 指到 node 執行檔作第二道保險;全套另可用前置包住 `child_process.spawn` 擋瀏覽器行程(只包 `spawn`／`spawnSync`:包 `execFile` 會遺失 `util.promisify` 之自訂回傳,curl 路徑之測試因而假紅).
- **判定字串有無時區:用「未帶時區寫法」之白名單,不要用「時區標示」之黑名單**:首版以正則偵測 `Z`／±時差／時區名,自跑 3 萬組合對拍全過,外審仍找出大量漏認(單碼分秒緊接時差、多組結尾註記、時差在日期前)——漏認即把時差丟掉(少換算 8～13 小時,比原行為更錯).原因是對拍組合只含自己想得到的寫法.V8 之舊式解析器以後出現之時差覆蓋前者,故無法靠「附加一個時差再解析」分辨有無時區.改為整串比對之白名單後,白名單外維持原行為,不會比原本更錯.寫法看起來像時差者未必是時差:日期後直接接 `-05:00`,原生解析讀成當地時刻 05:00.
- **對拍判準**:以解析器本身為基準(同一字串於兩個主機時區得不同時點=未帶時區),檢「新舊不同者必為未帶時區且新值=所寫欄位」,比逐寫法列期望值可靠;另列涵蓋缺口以發現常見而漏列之寫法(本輪由此補上數字日期加 AM/PM).
- **改時區換算後補驗上下限**:加偏移後可能超出 `Date` 可表示範圍,dayjs 之 `format` 回 'Invalid Date' 字串而非拋錯,須在加之後再查 `isValid()`;新舊對拍之輸入若只含一般值與 `NaN` 抓不到,要含 `new Date(8640000000000000)`.

## opt 收嚴、輸入拒絕與實體解碼(2026-12-11)

- **記錄等待毫秒之計時器替身要略過 undici**:Node 內建 `fetch`(undici)之內部計時器(如 keep-alive 3000ms)也走全域 `setTimeout`,攔 `setTimeout` 記錄被測程式之等待時會混入,斷言偶發失敗.`test/tools/spyTimers.mjs` 以呼叫堆疊含 `undici` 者原樣放行、不記錄.
- **`htmlDecode`(he)預設模式會改寫網址**:`?a=1&reg=2` 之 `&reg` 被解成 `®`.須只解分號結尾之參照、逐個以 `{ isAttributeValue: true }` 解(`src/decodeEntities.mjs`).
- **取修前紅**:把 HEAD 之 `src` 與 `package.json` 鏡像到 `./tmp/<案名>/pre-root/`、再複製現行 `test/` 進去跑.修前碼可能留下極長之計時器或無限重試,mocha 寫完報告仍不結束:以 `--reporter json` 寫檔後讀檔判讀,跑的時候加 `--exit`.
- **改嚴 `opt` 讀法時先查舊判定收什麼**:`ispint`／`isp0int` 收 `'0x10'` 與 `Infinity`(`maxRetries: Infinity` 即無限重試;超過 2147483647 之 `timeout` 被計時器溢位成 1 毫秒).
- **`iseint` 是「數值為整數」不是「字面為整數」**:`'12.0'`、`'1e3'`、`' 12'`、`'+12'` 皆為真.用於檢查遠端資料之固定格式(如民國年)時,另以 `/^\d+$/` 限定字面.
- **`opt.debug` 之警告每行程每(函數,鍵)只出一次**:驗警告內容之測試(`test/unit-optReading.test.mjs`)於每案前呼叫 `wsemi` 之 `getOptReader.resetWarned()` 重設,使結果不依賴執行順序(`--no-parallel` 或同一 worker 跑多檔時亦然).

## 錯誤契約、必要結構與查詢時限(2026-12-29)

- **站方以 HTTP 200 回空白頁表示「不存在」**:愛思想對不存在之作者與主題回 200 而內容 0 位元組,觀察者網對不存在或逾末頁之列表頁轉回首頁.只看狀態碼會把兩者都當成「成功 0 筆」;先取真實樣本(有資料、沒有資料、不存在各一)再定必要結構.
- **結構標記仍在不等於真的 0 筆**:連結寫法改變時,外層區塊照在而解析得 0 筆.故 0 筆之成立條件為「外層區塊在」且「其內沒有任何連結」,兩者缺一即為解析失敗.
- **0 位也可能是版型已改**:觀察者網作者索引於真站已解析得 0 位,原回成功 0 筆而長期無人察覺;清單類來源(站方必有資料者)0 筆一律視為失敗.
- **自寫重試改共用函數之對拍**:以替身依序給「前 n 次失敗」之計畫,比對啟動、導航、查詢三處之呼叫次數、等待毫秒、訊息列、最後之錯誤(同一物件)與結果,各以 `maxRetries` 0、1、2、3、8 乘失敗次數 0、1、2、3、7、99;採信 0 差異之前,先把等待公式改掉一處確認工具抓得到.
- **頁內函數之測試不必開瀏覽器**:替身 `page.evaluate(fn, arg)` 先把函數轉成字串,再以 `vm.runInThisContext` 於全域範圍重建執行,即可驗出「引用了模組層變數」之錯誤;`fetch` 指到本機伺服器,可驗時限、中止與讀取內容階段之逾時.
- **計時器替身之縮短規則不可誤中逾時**:原以「5000 之倍數」縮短重試等待,連預設逾時 30000 一併縮成 0 而立即逾時;測試之逾時改用非倍數值.
- **`rd.arr` 之元素檢查為全有或全無**:任一元素不合格即整個視為未給,不是只剔除該元素;要改變此語意須先改規則.
- **結果物件以完整形狀斷言**:只斷言 `status`、`count` 時,拿掉 `site`、`mode`、`resolved` 或 `fetched_at` 之變異全部存活;改為去除時刻後對整個物件 `deepEqual`(另驗時刻格式),有資料、0 筆、失敗各一份,一次補足.
- **替身之預設位址指到連不到之本機埠**:變異會使「替身攔下」之分支失效而改用正式網址;測試之輔助函數一律先給本機位址,任何情形皆不向外連線.
