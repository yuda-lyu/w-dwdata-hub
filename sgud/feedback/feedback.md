# 回饋

本檔記任務中發現之自有套件、全域技能、全域設定之調整與抽提提案;只增不改,處置結果另記一列並寫明承接哪一列.回饋是紀錄與提案,實際修改走各自之通報管道.過長時依`role-writer-for-sgud`§3整理.

| # | 日期 | 類別 | 對象 | 內容 | 依據 |
|---|---|---|---|---|---|
| 1 | 2026-11-13 | 自有套件 | w-playwright | 建議導出「啟動錯誤是否可重試」之判定(或於 README 明列哪些 `code` 屬暫時性),使用端之重試迴圈不必各自硬編 `E_LAUNCH`／`E_LAUNCH_TIMEOUT` 清單;`w-playwright` 新增錯誤碼時,硬編清單會悄悄失準(拒絕類被重試,或暫時性錯誤不被重試) | `src/fetchMops.mjs` 之 `RETRYABLE_LAUNCH_CODES`;`w-playwright` README〈API〉錯誤碼表 |
| 2 | 2026-11-13 | 全域技能 | role-coder-for-test(或 role-coder-for-validate) | 修前碼無法執行(相依已被移除,或依紀律不得啟動真瀏覽器)時,「改動之測試先紅後綠」缺少標準作法.本輪以 `./tmp/` 內之副本逐一植入變異、以 mocha json reporter 解析紅綠、不改 repo 內檔案取得證據,可復用於多個套件;建議增列此作法與範本腳本 | `sgud/exp/experience.md` 2026-11-13 條目(變異共 7 種,各轉紅,無變異對照全綠) |
| 3 | 2026-12-03 | 自有套件 | wsemi | 建議提供「指定時點(unix 毫秒或 Date)依 IANA 時區格式化」之函數(例如 `genClockTZ` 各方法可收指定時點;現只能取「現在」),使用端做「絕對時點→台北時間字串」時不必直接引用 `dayjs` 自行換算;`dayjs` 之 `utcOffset(n)` 寫法在有日光節約時間之主機會差 1 小時,各套件自寫容易踩到 | `src/toDatetimeUTC8.mjs`;本輪對拍:舊寫法於 America/Santiago 等時區結果錯誤,見 `sgud/exp/experience.md` 2026-12-03 |
| 4 | 2026-12-03 | 全域技能 | role-coder-for-test | 時區相依行為之測試建議增列作法:跨主機時區以子行程 `TZ` 執行且回傳前確認時區確實生效(1 月與 7 月偏移);執行中刪除 `process.env.TZ` 不會回到系統時區,須先記系統時區再設回;本機時區恰與目標時區相同時,須另設偏移不同之主機時區,「依主機時區」之錯誤實作才會轉紅 | `test/tools/runInTz.mjs`、`test/tools/withHostClock.mjs`;`sgud/exp/experience.md` 2026-12-03 |
| 5 | 2026-12-03 | 全域技能 | role-coder-for-validate(或 role-researcher-for-calculation) | 字串格式分類(如判定日期字串有無時區)建議明載:偵測「例外形式」之黑名單易漏、漏認即產生錯值;改以整串比對之白名單決定新行為、白名單外維持原行為,可由構造保證不比原本更錯;驗證用「新舊不同者必滿足某獨立判準(此例:以解析器於兩時區之結果判定未帶時區)」之對拍 | 本輪外審對黑名單版找出多類漏認;`sgud/exp/experience.md` 2026-12-03 |
| 6 | 2026-12-03 | 全域技能 | role-handler-for-command-windows | 建議註明:Git Bash 啟動原生 Windows 程式時,以 `TZ=…` 前置之環境變數不會傳入(實測 `TZ=Etc/GMT+12 node …` 之 `process.env.TZ` 為未定義、偏移仍為系統時區);驗時區行為須於 node 內設定(`process.env.TZ` 或 spawn 之 `env`)並斷言偏移 | 本輪冒煙腳本首跑印出偏移仍為 -480,另以 `node -p` 複驗 |
| 7 | 2026-12-11 | 自有套件 | wsemi | `htmlDecode` 預設(文字內容)模式會解碼不帶分號之舊式具名參照,字串內含網址時查詢參數被改寫(`?a=1&reg=2` 得 `?a=1®=2`,此為 HTML 規格行為);建議於 JSDoc／README 明示:輸入可能含網址者用 `isAttributeValue`,或只對「以分號結尾之參照」逐一呼叫,亦可提供對應選項 | `src/decodeEntities.mjs`;`test/unit-textHandling.test.mjs` |
| 8 | 2026-12-11 | 全域技能 | role-coder-for-test | 以替換 `globalThis.setTimeout` 觀察逾時／延遲值之測試,須排除 Node 內建 `fetch`(undici)之內部計時器(其亦經全域 `setTimeout`;以呼叫堆疊含 `undici` 判),否則紀錄混入無關數值 | `test/tools/spyTimers.mjs`;`sgud/exp/experience.md` 2026-12-11 |
| 9 | 2026-12-11 | 全域技能 | dispatch-opencode | `resolveProviders` 展開後呼叫遞補層之寫法建議寫出完整形式 `dispatchAiFallback(prompt, { providers, validate, onEvent })`;現文「直接餵 `dispatchAiFallback`」易誤解為第二參數即 providers 陣列(回 `params`:`providers must be a non-empty array`,不派工) | 本輪外審派工首次呼叫之回傳 |
| 10 | 2026-12-29 | 自有套件 | w-fetch-web | `fetchWebByCurl` 之重試訊息(`opt.useShowLog` 為 `true` 時)印出完整請求網址,含路徑與查詢參數;建議依〈診斷輸出與遮罩〉以 `maskDiagHttpUrl` 或 `maskDiagUrl` 遮罩後才印.本套件自身之過程訊息已遮罩,經 curl 抓取時仍會由該層印出 | 實跑輸出 `[fetchWebByCurl] HTTP 503 <完整網址>，等 3000ms 後重試 (1/1)`(本機假伺服器) |
| 11 | 2026-12-29 | 全域技能 | role-coder-for-test | 以固定倍數(如 30000)判斷「哪些計時器屬重試等待」而縮短之替身,會把同值之逾時預設一併縮短,使逾時立即觸發而誤判;建議增列:替身以呼叫來源或明確之值區分等待與逾時,測試並把逾時設為不同於等待倍數之值 | `test/unit-fetchMopsTimeout.test.mjs`(`timeout: 29001`) |
| 12 | 2026-12-30 | 自有套件 | w-fetch-web | `fetchWebByCurl` 之輸出固定以 UTF-8 解碼,非 UTF-8 之訂閱源與網頁得亂碼,呼叫端無從取得原始位元組;且重試之延遲固定,無對應選項.建議增加回傳 `Buffer`(或指定、自動判定編碼)之選項,以及重試延遲之基礎值與上限之選項 | `src/fetchRSS.mjs`(`method: 'curl'`)、`src/fetchGuancha.mjs`;README〈Options for fetchRSS〉已寫明限制 |
| 13 | 2026-12-30 | 自有套件 | wsemi | `sanitizeFileName` 建議增加「UTF-8 位元組上限」與「不切開字位」之截斷選項:多數檔案系統以 255 位元組或 255 個 UTF-16 碼元為限,只以碼位截斷時,中文與表情符號之長檔名仍會寫檔失敗 | `src/safeFilename.mjs`;`test/safeFilename.test.mjs` |
| 14 | 2027-01-01 | 自有套件 | w-fetch-web | 承接 #10:已修(1.0.109).重試訊息之網址不含帳密與查詢參數 | `w-fetch-web` `src/withRetry.mjs` 之 `onRetry` 經 `logText` 輸出;`test/api-errorSecrets.test.mjs` 含 curl 層之過程訊息 |
| 15 | 2027-01-01 | 自有套件 | w-fetch-web | 承接 #12:已修(1.0.109).`fetchWebByCurl` 依 BOM、標頭、XML 宣告、`<meta>` 判定編碼,並收 `baseDelayMs`、`maxDelayMs`;本套件之 `fetchRSS` curl 模式與 `fetchGuancha` 已傳入 | `src/fetchRSS.mjs`、`src/fetchGuancha.mjs`;`test/fetchRSS.test.mjs`〈method為curl之重試與編碼〉 |
| 16 | 2027-01-01 | 自有套件 | wsemi | 承接 #13:部分已有(1.9.135 之 `sanitizeFileName` 有 `maxBytes`,截斷不切開字位),惟無 UTF-16 碼元之上限;本套件之檔名另限 200 個 UTF-16 碼元,故仍自行實作.建議增加碼元上限之選項(與 `maxLength`、`maxBytes` 並列),本套件即可改用 | 同一批 8207 個輸入新舊對拍:差異 280 筆,全部是 `maxLength: 200, maxBytes: 240` 之結果超過 200 個 UTF-16 碼元,其餘相同 |
| 17 | 2027-01-01 | 處置 | 逐列核實(2026-12-31 以前未有處置之各列) | 已處理或已有:#2、#3、#6、#9、#10、#11、#12、#13;採納,排入相關套件或工具之後續版本:#7;採納,寫入全域技能:#4、#8;不採納:#1、#5 | 主控逐列核實 |
| 18 | 2027-01-01 | 處置 | wsemi | 承接 #16:不需加選項.每個 UTF-16 碼元至少占 1 位元組,`maxBytes: 240` 已保證碼元不超過 240(小於單一檔名上限 255),`safeFilename` 改用 `sanitizeFileName` 之 `maxLength: 200`、`maxBytes: 240`,自寫截斷已刪 | `src/safeFilename.mjs`;改前改後 8207 個輸入差異 280 筆,全部是新結果超過 200 個 UTF-16 碼元者(最長 213) |
| 19 | 2027-01-01 | 自有套件 | w-fetch-web | `getHtmlTitleText` 以 `[^<]*` 取標題,標題內之 `<` 之後被截去;HTML 之 `title` 內容到 `</title>` 為止皆為文字(`<title>a < b</title>` 應得 `a < b`).建議讀到結束標籤為止 | 已安裝 1.0.109:輸入 `<title>a < b</title>` 得 `a`、`<title>a <b>b</b></title>` 得 `a` |
| 20 | 2027-01-01 | 處置 | w-fetch-web | 承接 #19:採納.`getHtmlTitleText` 改為讀到結束標籤,排入該套件之後續版本,本套件隨升級生效 | 主控核實:HTML 之 `title` 內容為文字 |
