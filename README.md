# w-dwdata-hub
A download data hub.

![language](https://img.shields.io/badge/language-JavaScript-orange.svg) 
[![npm version](http://img.shields.io/npm/v/w-dwdata-hub.svg?style=flat)](https://npmjs.org/package/w-dwdata-hub) 
[![license](https://img.shields.io/npm/l/w-dwdata-hub.svg?style=flat)](https://npmjs.org/package/w-dwdata-hub) 
[![npm download](https://img.shields.io/npm/dt/w-dwdata-hub.svg)](https://npmjs.org/package/w-dwdata-hub) 
[![npm download](https://img.shields.io/npm/dm/w-dwdata-hub.svg)](https://npmjs.org/package/w-dwdata-hub) 
[![jsdelivr download](https://img.shields.io/jsdelivr/npm/hm/w-dwdata-hub.svg)](https://www.jsdelivr.com/package/npm/w-dwdata-hub)

## 定位
自公開來源抓取新聞、評論文章與台股資料之下載工具集

## 何時用 / 不適用
- 適用:抓取 RSS 或 Atom 訂閱源、Hacker News 與 AI 新聞彙整,取得欄位一致之新聞清單.
- 適用:抓取台股新聞(鉅亨網、MoneyDJ、財報狗)與公開資訊觀測站之當日重大訊息.
- 適用:抓取指定日之上市櫃行情、融資融券、三大法人、台指期與休市日期.
- 適用:抓取愛思想與觀察者網之文章清單,並把單篇文章轉成 Markdown.
- 不適用:只回傳資料、不存檔;要逐日落檔與續抓證交所籌碼、期交所期貨日報,請用 `w-dwdata-twexch`.
- 不適用:股價之長期日線與除權息還原請用 `w-dwdata-twstock`;任意網址之文章內文抓取請用 `w-fetch-web`.
- 不適用:觀察者網之關鍵字與標題搜尋(一律回傳 `unsupported-by-curl`),請改用作者或主題查詢.

## API 一覽
<!-- wpt:api:start files=WDwdataHub.mjs -->

| 名稱 | 參數 | 說明 |
| --- | --- | --- |
| WDwdataHub.fetchRSS | rssUrl, [opt], [opt.method], [opt.withContent], [opt.timeout], [opt.maxRetries], [opt.baseDelayMs], [opt.maxDelayMs], [opt.useShowLog] | 抓取RSS訂閱源 |
| WDwdataHub.fetchHackerNews | [limit], [opt], [opt.apiBase], [opt.timeout], [opt.maxRetries], [opt.baseDelayMs], [opt.maxDelayMs], [opt.useShowLog] | 抓取Hacker News最新文章 |
| WDwdataHub.fetchAiNewsAggregator | [opt], [opt.url], [opt.timeout], [opt.maxRetries], [opt.baseDelayMs], [opt.maxDelayMs], [opt.useShowLog] | 抓取AI News Aggregator新聞 |
| WDwdataHub.fetchCnyes | [opt], [opt.url], [opt.targetTotal], [opt.pageLimit], [opt.daysBack], [opt.pageDelayMs], [opt.timeout], [opt.maxRetries], [opt.baseDelayMs], [opt.maxDelayMs], [opt.useShowLog] | 抓取鉅亨網台股新聞 |
| WDwdataHub.fetchMoneydj | [opt], [opt.baseUrl], [opt.totalPages], [opt.timeout], [opt.maxRetries], [opt.baseDelayMs], [opt.maxDelayMs], [opt.pageDelayMs], [opt.onPageDone], [opt.onPageFail], [opt.useShowLog] | 抓取MoneyDJ台股新聞 |
| WDwdataHub.fetchStatementdog | [opt], [opt.url], [opt.timeout], [opt.maxRetries], [opt.baseDelayMs], [opt.maxDelayMs], [opt.useShowLog] | 抓取財報狗最新新聞 |
| WDwdataHub.fetchMops | [opt], [opt.pageUrl], [opt.apiUrl], [opt.maxRetries], [opt.timeout], [opt.baseDelayMs], [opt.maxDelayMs], [opt.useShowLog] | 抓取公開資訊觀測站(MOPS)今日重大訊息 |
| WDwdataHub.fetchTwseStock | dateStr, [stockCode], [opt], [opt.baseUrl], [opt.timeout], [opt.maxRetries], [opt.baseDelayMs], [opt.maxDelayMs], [opt.useShowLog] | 抓取證交所(TWSE)上市股價 |
| WDwdataHub.fetchTpexStock | dateStr, [stockCodes], [opt], [opt.baseUrl], [opt.timeout], [opt.maxRetries], [opt.baseDelayMs], [opt.maxDelayMs], [opt.useShowLog] | 抓取櫃買中心(TPEX)上櫃股價 |
| WDwdataHub.fetchTwseMargin | dateStr, [stockCodes], [opt], [opt.baseUrl], [opt.timeout], [opt.maxRetries], [opt.baseDelayMs], [opt.maxDelayMs], [opt.useShowLog] | 抓取證交所(TWSE)上市融資融券 |
| WDwdataHub.fetchTpexMargin | dateStr, [stockCodes], [opt], [opt.baseUrl], [opt.timeout], [opt.maxRetries], [opt.baseDelayMs], [opt.maxDelayMs], [opt.useShowLog] | 抓取櫃買中心(TPEX)上櫃融資融券 |
| WDwdataHub.fetchTwseT86 | dateStr, [stockCodes], [opt], [opt.baseUrl], [opt.timeout], [opt.maxRetries], [opt.baseDelayMs], [opt.maxDelayMs], [opt.useShowLog] | 抓取證交所(TWSE)上市三大法人買賣超 |
| WDwdataHub.fetchTpex3insti | dateStr, [stockCodes], [opt], [opt.baseUrl], [opt.timeout], [opt.maxRetries], [opt.baseDelayMs], [opt.maxDelayMs], [opt.useShowLog] | 抓取櫃買中心(TPEX)上櫃三大法人買賣超 |
| WDwdataHub.fetchTaifex | dateStr, [opt], [opt.baseUrl], [opt.timeout], [opt.maxRetries], [opt.baseDelayMs], [opt.maxDelayMs], [opt.interRequestDelayMs], [opt.useShowLog] | 抓取期交所(TAIFEX)台指期相關資料 |
| WDwdataHub.fetchTwDataHoliday | [checkDate], [opt], [opt.url], [opt.timeout], [opt.maxRetries], [opt.baseDelayMs], [opt.maxDelayMs], [opt.useShowLog] | 抓取台灣證券市場休市日期 |

<!-- wpt:api:end -->

## Installation

### Using npm(ES6 module):
```alias
npm i w-dwdata-hub
```

Note:
- All fetch functions use node's built-in `fetch`; the required node version follows the dependency wsemi (`^20.16.0 || >=22.3.0`).
- `fetchMops` launches the system Google Chrome (`channel: 'chrome'`) through [w-playwright](https://www.npmjs.com/package/w-playwright), so **Google Chrome must be installed** on the machine (or set env `CHROME_PATH` to the browser executable). Installing this package brings in `w-playwright` and its pinned `playwright-core`; do not install `playwright` or `playwright-core` separately, and do not run `npx playwright install` (it can download a different version than the one `w-playwright` uses). `fetchMops` uses no Playwright-managed browser, so nothing is downloaded; if you also launch a managed browser yourself, get it with `await wpw.ensureChromium()` of `w-playwright`, and for offline machines point env `PLAYWRIGHT_BROWSERS_PATH` to a pre-copied browser folder **before** loading the package (see the `w-playwright` README).
- Launch guard: on Windows, a new Chromium-family browser root process (real Chrome 153+, Edge, full Chromium) may call `LogonUser` with a wrong password for the current user at every launch (security event 4625, bad-password count +1; the default local policy locks the account after 10 within 10 minutes). `w-playwright` therefore always adds one `--disable-features` argument that contains Playwright's default list plus `AutofillAiWalletPrivatePasses` (which stops it); there is no option to turn this off. The environments `PWDEBUG` (inspector mode) and `SELENIUM_REMOTE_URL` would bypass the guard and are rejected (`E_ENV`). Optionally set env `W_PLAYWRIGHT_LOGON_GUARD=1` to refuse a launch when the current user's bad-password count is not 0 (`E_LOGON_GUARD`, off by default; see the `w-playwright` README).
- `fetchGuancha` delegates fetching to `w-fetch-web`, which needs `curl` in system PATH.
- `fetchRSS` with `opt.method` `'curl'` or `'auto'` also needs `curl` in system PATH.

#### Functions:

General news, each returns an array of `{url, time, title, description, from}`:
| function | description |
| --- | --- |
| `fetchRSS(rssUrl, opt)` | fetch an RSS or Atom feed |
| `fetchHackerNews(limit, opt)` | fetch the latest Hacker News stories |
| `fetchAiNewsAggregator(opt)` | fetch the latest 24h AI news digest |

Taiwan stock market news:
| function | description |
| --- | --- |
| `fetchCnyes(opt)` | fetch Anue(cnyes) tw_stock news, returns `{time, title, link}` |
| `fetchMoneydj(opt)` | fetch MoneyDJ tw stock news(MB06), returns `{time, title, link}` |
| `fetchStatementdog(opt)` | fetch StatementDog latest news, returns `{time, title, link}` |
| `fetchMops(opt)` | fetch MOPS material announcements of the day, by the system Chrome launched through w-playwright |

Taiwan stock market data:
| function | description |
| --- | --- |
| `fetchTwseStock(dateStr, stockCode, opt)` | fetch TWSE listed stock daily quotes |
| `fetchTpexStock(dateStr, stockCodes, opt)` | fetch TPEX OTC stock daily quotes |
| `fetchTwseMargin(dateStr, stockCodes, opt)` | fetch TWSE margin trading balance |
| `fetchTpexMargin(dateStr, stockCodes, opt)` | fetch TPEX margin trading balance |
| `fetchTwseT86(dateStr, stockCodes, opt)` | fetch TWSE institutional investors net buy/sell |
| `fetchTpex3insti(dateStr, stockCodes, opt)` | fetch TPEX institutional investors net buy/sell |
| `fetchTaifex(dateStr, opt)` | fetch TAIFEX TX quotes, institutional open interest and Put/Call ratio |
| `fetchTwDataHoliday(checkDate, opt)` | fetch TWSE market holiday schedule |

Chinese commentary sites, each is an object holding several functions:
| function | description |
| --- | --- |
| `fetchAisixiang.fetchAuthorsList(opt)` | fetch the columnist list of aisixiang.com |
| `fetchAisixiang.fetchTopicsList(opt)` | fetch the curated topic list of aisixiang.com |
| `fetchAisixiang.fetchAuthorArticles(opt)` | list articles by author `name` or `slug` (exactly one) |
| `fetchAisixiang.fetchKeywordArticles(keyword, opt)` | list articles by keyword tag |
| `fetchAisixiang.fetchTitleArticles(keyword, opt)` | list articles by title search |
| `fetchAisixiang.fetchTopicArticles(opt)` | list articles by topic `keyword` or `id` (exactly one) |
| `fetchAisixiang.fetchArticle(opt)` | fetch one article by `aid` or `url` (exactly one), into markdown |
| `fetchGuancha.fetchAuthorsList(opt)` | fetch the A-Z author index of guancha.cn |
| `fetchGuancha.fetchAuthorArticles(opt)` | list articles by author `name` or `slug` (exactly one) |
| `fetchGuancha.fetchTopicArticles(opt)` | list articles by topic `name` or `slug` (exactly one) |
| `fetchGuancha.fetchArticle(opt)` | fetch one article by `url`, into markdown |

#### Example:
> **Link:** [[dev source code](https://github.com/yuda-lyu/w-dwdata-hub/blob/master/g.mjs)]
```alias
import wi from 'w-dwdata-hub'

let test = async () => {

    //綜合新聞: RSS訂閱源, 回傳統一格式{url,time,title,description,from}
    let r1 = await wi.fetchRSS('https://www.ptt.cc/atom/Gossiping.xml', { useShowLog: false })
    console.log('rss:', r1.length, r1[0].time, r1[0].title)
    // => rss: 19 2026-08-07 09:30:19 [問卦] 公視是怎麼走到今天這一步的？

    //綜合新聞: 擋node fetch之站台(403)改走curl抓取, 並以withContent附feed內嵌全文(去標籤純文字)
    let r1b = await wi.fetchRSS('https://alphaarchitect.com/feed', { method: 'curl', withContent: true, useShowLog: false })
    console.log('rss(curl):', r1b.length, r1b[0].content.length, r1b[0].description.length)
    // => rss(curl): 5 6339 545

    //綜合新聞: Hacker News最新文章, 可指定取回篇數
    let r2 = await wi.fetchHackerNews(5, { useShowLog: false })
    console.log('hackerNews:', r2.length, r2[0].from, r2[0].title)
    // => hackerNews: 5 Hacker News Romania blasts rock to divert water from drought-hit Danube to nuclear reactor

    //綜合新聞: AI News Aggregator近24小時彙整
    let r3 = await wi.fetchAiNewsAggregator({ useShowLog: false })
    console.log('aiNews:', r3.length, r3[0].from)
    // => aiNews: 914 夕小瑶科技说

    //台股新聞: 鉅亨網, 逐頁抓至targetTotal則
    let r4 = await wi.fetchCnyes({ targetTotal: 30, useShowLog: false })
    console.log('cnyes:', r4.length, r4[0].time, r4[0].link)
    // => cnyes: 30 2026-08-07 09:20:46 https://news.cnyes.com/news/id/6563766

    //台股資料: 證交所上市個股日成交資訊, 指定日期會由整月資料過濾為當日單筆
    let r5 = await wi.fetchTwseStock('20260806', '2330', { useShowLog: false })
    console.log('twseStock:', r5.stat, r5.data.length, r5.data[0][6])
    // => twseStock: OK 1 2,365.00

    //台股資料: 櫃買中心上櫃融資融券, 未指定個股則回全市場
    let r6 = await wi.fetchTpexMargin('20260806', ['6488'], { useShowLog: false })
    console.log('tpexMargin:', r6.source, r6.count, r6.data[0].marginChange)
    // => tpexMargin: tpex_margin 1 -694

    //台股資料: 期交所台指期、三大法人未平倉與Put/Call Ratio, 單支失敗僅記於errors
    let r7 = await wi.fetchTaifex('20260806', { useShowLog: false })
    console.log('taifex:', r7.futures.tx.close, r7.pcRatio.ratio, r7.errors)
    // => taifex: 44280 109.14 []

    //台股資料: 證交所休市日期, 給定日期則另回傳該日是否休市
    let r8 = await wi.fetchTwDataHoliday('20260101', { useShowLog: false })
    console.log('holiday:', r8.dataYear, r8.totalHolidays, r8.isHoliday, r8.holidayName)
    // => holiday: 2026 22 true 中華民國開國紀念日

    //中文評論網站: 愛思想, 依作者中文名查專欄文章清單
    let r9 = await wi.fetchAisixiang.fetchAuthorArticles({ name: '葛兆光', useShowLog: false })
    console.log('aisixiang:', r9.status, r9.resolved.slug, r9.count)
    // => aisixiang: success gezhaoguang 170

    //中文評論網站: 愛思想, 抓單篇文章轉為含frontmatter之Markdown
    let r10 = await wi.fetchAisixiang.fetchArticle({ aid: '146669', useShowLog: false })
    console.log('aisixiang:', r10.status, r10.title, r10.chars)
    // => aisixiang: success 葛兆光：禅宗与中国文化 16986

    //中文評論網站: 觀察者網, 依主題中文名查文章清單, 自動選用可翻頁之欄目slug
    let r11 = await wi.fetchGuancha.fetchTopicArticles({ name: '财经', maxPages: 1, useShowLog: false })
    console.log('guancha:', r11.status, r11.resolved.slug, r11.count)
    // => guancha: success CaiJing 20

    //查無資料時回status為success且count為0, 抓取失敗才回status為error, 兩者可明確區分
    let r12 = await wi.fetchGuancha.fetchAuthorArticles({ name: '不存在的作者XYZ', useShowLog: false })
    console.log('guancha:', r12.status, r12.count, r12.message)
    // => guancha: success 0 此名稱不在觀察者網作者索引中，尚無此作者文章。提醒：本函數不轉繁簡，呼叫端負責用站方登錄字形（簡體）。

}
await test()
    .catch((err) => {
        console.log(err)
    })
```

#### Common options:
各抓取函數皆接受`opt`設定物件，以下為共用項目：

| key | type | default | description |
| --- | --- | --- | --- |
| `timeout` | Integer | 依函數而異 | 單次請求逾時毫秒 |
| `maxRetries` | Integer | 依函數而異 | 最大重試次數，含初始共執行`maxRetries+1`次 |
| `baseDelayMs` | Integer | 依函數而異 | 重試之線性退避基礎毫秒 |
| `maxDelayMs` | Integer | 依函數而異 | 重試之線性退避上限毫秒 |
| `useShowLog` | Boolean | `true` | 是否顯示過程與重試訊息，為`false`時底層之curl抓取亦不印 |
| `debug` | Boolean | `false` | `true`時，值無效而改用預設之鍵與不生效之鍵，另以`opt.funLog`（未給則`console.warn`）提示；訊息指名所呼叫之函數，每行程每函數每鍵一次，不含傳入之值 |
| `baseUrl`／`url`／`apiBase` | String | 官方網址 | 來源網址，供測試或改指向鏡像時覆寫 |

重試條件為HTTP 5xx與429及網路層錯誤（含逾時）；HTTP 4xx（429除外）預設不重試，僅部份函數另納入403或404（例如鉅亨網、財報狗、MoneyDJ納入403，RSS納入404）。

`fetchGuancha`與`fetchRSS`之curl模式經`w-fetch-web`以curl抓取，重試之線性退避同樣依`baseDelayMs`、`maxDelayMs`（未給者為`3000`、`15000`）；HTTP 4xx（429除外）於curl抓取不重試，故`fetchRSS`之404重試只在fetch模式。

過程與重試訊息內之網址只印通訊協定（如`https://***`），指定個股者只印檔數，不印代號。

#### Options for fetchRSS:
`fetchRSS`另有專屬選項：

| key | type | default | description |
| --- | --- | --- | --- |
| `method` | String | `'fetch'` | 抓取方式，可為`'fetch'`（node內建fetch）、`'curl'`（系統curl，可通過以TLS指紋擋非瀏覽器用戶端之站台）、`'auto'`（curl優先，失敗退回fetch；公開網址轉址至內網而被擋下者不退回） |
| `withContent` | Boolean | `false` | `true`時各項目附加`content`欄，依`content:encoded`→`content`→`summary`→`description`優先序取feed內嵌全文，並去除HTML標籤與實體、保留段落換行 |

curl模式不重試404（HTTP 4xx除429外皆不重試）；極短之feed（小於100字元）會被curl模式判為`empty-response`；公開網址轉址至內網或保留位址者不取回，以`reason`為`internal-address`之錯誤reject（給定之網址本身在內網者不設限）。

編碼依序取自：BOM、HTTP標頭`Content-Type`之`charset`、XML宣告之`encoding`；皆未標示者為UTF-8。標頭與宣告不一致時以標頭為準。可用之標籤同`TextDecoder`（如`gbk`、`gb18030`、`big5`、`shift_jis`、`euc-kr`、`utf-16le`），兩種抓取方式皆適用。標籤無法辨認者之處置：`fetch`模式以UTF-8處理，`opt.debug`為`true`時提示；curl模式（含`'auto'`而curl成功時）由`w-fetch-web`判定，改看下一個來源（另可依`<meta>`宣告），不另提示。

#### Options for fetchMops:
| key | type | default | description |
| --- | --- | --- | --- |
| `timeout` | Integer | `30000` | 單次市場別查詢之時限毫秒，涵蓋送出請求至讀完回應；到期即中止該請求，視為暫時性失敗而依`maxRetries`重試，用盡後該市場別之`error`為`'timeout'`、`hasError`為`true`，其餘市場別照抓。不影響瀏覽器啟動、開啟分頁與頁面導航之時限 |
| `baseDelayMs` | Integer | `5000` | 重試之線性退避基礎毫秒，用於瀏覽器啟動、頁面導航與查詢三處 |
| `maxDelayMs` | Integer | `30000` | 重試之線性退避上限毫秒，用於同上三處 |

頁面本身無回應而無法自行中止時，另以`timeout`加10秒為限，處置相同。開啟分頁以60秒為限，頁面載入後（2秒）與各次查詢間（1秒）之等待以該秒數加10秒為限，逾時者關閉瀏覽器並以`code`為`'TIMEOUT'`之錯誤`reject`，不重試。關閉瀏覽器失敗或逾30秒者，不影響已取得之結果或原錯誤，僅於`useShowLog`為`true`時以`console.warn`印出。

#### Options for fetchMoneydj:
| key | type | default | description |
| --- | --- | --- | --- |
| `totalPages` | Integer | `50` | 抓取頁數 |
| `onPageDone` | Function | — | 每頁完成時呼叫`onPageDone(page, itemCount, totalPages)` |
| `onPageFail` | Function | — | 單頁抓取失敗（重試用盡）而被跳過時呼叫`onPageFail(page, err)`，該頁不另呼叫`onPageDone`；未給時只跳過該頁 |

兩回呼之處置相同：回傳Promise（或thenable）者等待其完成才續抓；同步拋錯或回傳之Promise被拒者，整個呼叫以該錯誤`reject`，不再續抓。要在缺頁時中止整個抓取，於`onPageFail`內拋出`err`即可。

#### Identifiers:
下列各組選項為二擇一必填；兩者皆給有效字串時，於送出請求前`reject`：

| 函數 | 二擇一 | 同時給之訊息 |
| --- | --- | --- |
| `fetchAisixiang.fetchAuthorArticles`、`fetchGuancha.fetchAuthorArticles`、`fetchGuancha.fetchTopicArticles` | `name`、`slug` | `invalid opt.name: must not be given together with opt.slug` |
| `fetchAisixiang.fetchTopicArticles` | `keyword`、`id` | `invalid opt.keyword: must not be given together with opt.id` |
| `fetchAisixiang.fetchArticle` | `aid`、`url` | `invalid opt.aid: must not be given together with opt.url` |

#### Text fields:
- 標題、作者、分類、來源與日期等欄位為單行：來源頁面內之折行（含前後縮排）收為一個空白，日期與時間之間固定一個空白。
- `fetchAisixiang.fetchArticle`與`fetchGuancha.fetchArticle`之`title`：結尾之站名須與標題間有分隔符（`_`、`-`、`|`、`｜`或空白）才去除；標題恰為站名者維持原文（`fetchGuancha`視為文章不存在，回`article-not-found`）。
- 上列兩函數之`title`取自頁面之`<title>`（以`w-fetch-web`擷取）：略過註解、`script`、`style`與`svg`內之同名標籤；內容解HTML實體一趟，連續空白（含全形空格）收為一個半形空白。
- `markdown`：段落與標題之後空一行，`div`、`li`、`tr`、`blockquote`之結尾與`br`換行，連續空行收為一行；清單項目以`- `起首（有序者亦同，巢狀者不縮排）；表格每列一行，儲存格以空白分隔。連結與圖片網址之屬性值可為雙引號、單引號或不加引號；屬性值內可有`>`（如圖片之替代文字）。`fetchRSS`之`content`換行規則相同，但不產生任何標記、段落之間不空行。
- `fetchAisixiang.safeFilename`、`fetchGuancha.safeFilename`：回傳值同時不超過200個碼位與240個UTF-8位元組（中文約80字），各平台相同；截斷時保留副檔名，不切開表情符號與組合字元，截斷後再去尾端之點與空格。

#### Failed pages of fetchGuancha:
`fetchGuancha.fetchAuthorArticles`與`fetchGuancha.fetchTopicArticles`翻頁時：
- 第1頁失敗者，整體為`{status:'error',...}`。
- 第2頁以後，只有確認沒有更多頁（HTTP 404、站方轉回首頁、清單區塊仍在而0筆，或該頁無新項目）才視為到底。其他失敗（重試用盡、頁面缺少清單區塊）不視為到底：該頁頁碼記入結果之`failedPages`並續抓下一頁，`status`仍為`'success'`。
- 沒有缺頁時結果不帶`failedPages`；帶有者表示`items`不完整，例如`{status:'success',count:90,failedPages:[3],items:[...]}`。
- 連續2頁失敗即停止翻頁，其後各頁未抓取，亦不列入`failedPages`。

#### Time fields:
`fetchRSS`、`fetchHackerNews`、`fetchAiNewsAggregator`、`fetchCnyes`之`time`欄一律為UTC+8之`'YYYY-MM-DD HH:mm:ss'`字串，不隨執行環境之時區改變：
- 帶時區之時間（`Z`、±時差、GMT、UTC等）與unix秒數代表絕對時點，換算為UTC+8。
- 未帶時區之日期或時間字串視作台北牆鐘時間，照所寫之年月日時分秒輸出（無時間部分者為當日`00:00:00`）。適用寫法：數字寫法（如`2026-08-07`、`2026-08-07 09:00:00`、`20260807T090000`、`2026.08.07`、`2026-08-07 9:02 PM`）與英文月名寫法（如`Fri, 07 Aug 2026 09:00:00`、`August 7, 2026 9:02 PM`），結尾之括號註記不計。
- 已知限制：上述寫法以外而未帶時區者（如巢狀括號註記、只寫到小時之英文寫法）交原生解析，結果可能依執行環境時區而異。`fetchAiNewsAggregator`之`published_at`由外部專案產生，其實際格式未連外核實；若該來源送出未帶時區之UTC時間字串，`time`會比正確之台北時間少8小時。`fetchRSS`優先使用`rss-parser`之`isoDate`，未帶時區之`pubDate`在`rss-parser`內即以執行環境時區解讀，上述口徑不及於此。

`fetchAisixiang.fetchArticle`與`fetchGuancha.fetchArticle`之markdown frontmatter `created`為抓取當下之台北日期。

#### Browser launch of fetchMops:
`fetchMops`經`w-playwright`啟動系統Chrome（須已安裝Google Chrome，或以環境變數`CHROME_PATH`指定執行檔），啟動時一律加入守門參數（原因見上方Note）。啟動規則（改經`w-playwright`啟動之版本起）：
- 啟動失敗或逾時（`w-playwright`錯誤碼`E_LAUNCH`、`E_LAUNCH_TIMEOUT`）才重試，重試次數為`opt.maxRetries`與`2`取小者（最多啟動3次；原為`maxRetries`，預設最多啟動11次）。原因：Chromium系瀏覽器每啟動一個根行程即可能替目前Windows使用者記一次錯誤密碼，守門若因瀏覽器改版而失效，一次呼叫內之啟動次數須遠低於鎖定門檻。`opt.maxRetries`對頁面導航與查詢之重試不變。
- `w-playwright`之拒絕類錯誤（`E_ENV`、`E_PW_VERSION`、`E_LOGON_GUARD`、`E_BROWSER_MISSING`、`E_ARG`、`E_INSTALL`）重試不會成功，立即`reject`、不重試。
- 啟動失敗時`reject`之`Error`訊息格式為`瀏覽器啟動失敗（已重試 N 次）: <w-playwright固定詞彙訊息>`，並帶`code`屬性（`w-playwright`之錯誤碼，如`E_LAUNCH`、`E_LOGON_GUARD`）；`Playwright`之原錯誤訊息不附於`Error`，`opt.useShowLog`為`true`（預設）時以`console.warn`印出。

#### Error contract:
- 參數不合法（如日期非`YYYYMMDD`、必填參數缺漏）一律`throw`，不會靜默回傳空結果。例外：`fetchTwDataHoliday`之`checkDate`為選填，非合法`YYYYMMDD`（含日曆不存在之日期，如`20260230`）時略過單日比對，結果不含`checkDate`、`isHoliday`與`holidayName`。
- 抓取或解析失敗一律`reject`；`fetchAisixiang`與`fetchGuancha`之各抓取函數則一律改回傳`{status:'error',site,mode,...,error}`結果物件，成功時回傳陣列之`fetchAuthorsList`與`fetchTopicsList`亦同（失敗時為物件而非陣列，以`Array.isArray`或`status`分辨）。參數不合法者仍為`reject`。
- `fetchAisixiang`與`fetchGuancha`於頁面缺少必要結構（網站改版、站方回空白頁）時`reason`為`'structure-mismatch'`；愛思想對不存在之作者`slug`與主題`id`回空白頁，故亦屬此類。`fetchAisixiang`於HTTP錯誤時另帶`statusCode`。
- 結果之`message`為固定詞彙，不含呼叫端所給之名稱、主題或遠端標題；所查之名稱見`query`。
- `reject`之錯誤物件與結果物件之`error`不含呼叫端網址內之密碼與查詢參數值（長度4以上者；`message`、`stack`、`cause`皆同），HTTP錯誤之`url`屬性只含來源與路徑（不含帳密、查詢與`#`片段）。`fetchMops`之`pageUrl`、`apiUrl`亦同（`data.raw`與站方回傳之JSON內容照原樣）。回顯呼叫端輸入之結果欄位（`url`、`resolved`、`query`）照原樣。錯誤文字中恰與查詢參數值相同之字串亦以`***`代之。
- 「查詢成功但結果為0筆」與「抓取失敗」明確區分：前者回`{status:'success',count:0,message}`，後者回`{status:'error'}`或`reject`。
- API結構與預期不符時一律fail-loud拋錯（如櫃買中心融資融券之欄位佈局檢核、櫃買中心三大法人之24欄結構檢核），不以固定index靜默解析出錯置資料。回應為`null`、非物件或缺少必要欄位者亦以固定訊息`reject`（`fetchTwseStock`單一股票須有`data`陣列、全市場須有`tables`陣列；`fetchTwseMargin`逐欄核對名稱與位置）；`fetchTaifex`則記於該項之`errors`，三項資料各缺任一所需欄位即為失敗，不以`null`充當成功之值。例外：`fetchHackerNews`、`fetchAiNewsAggregator`與`fetchMoneydj`之單頁，解析得0筆時不分辨是沒有資料或結構改變（`fetchMoneydj`全部頁面皆0筆時`reject`）。

#### Tests:
```alias
npm test
```
測試不連線外部網站，改以`test/tools/serverForTest.mjs`啟動本機HTTP伺服器提供各官方API格式之固定回應。

`npm test`預設不啟動任何瀏覽器：`test/fetchMops.test.mjs`中啟動安裝版Chrome之2個案例預設略過（pending）。要跑時設環境變數`W_TEST_INSTALLED_CHROME=1`（僅`1`有效），且本機須有Chrome（以`w-playwright`之`findSystemChrome`判斷，可由`CHROME_PATH`指定執行檔），每案經`w-playwright`啟動真Chrome一次（共2次）。在Windows上開啟前，建議先確認目前使用者之錯誤密碼次數為0（可設`W_PLAYWRIGHT_LOGON_GUARD=1`由`w-playwright`於啟動前檢查）。

`fetchMops`之啟動選項與重試規則另以`w-playwright`之`setBrowserTypeForTest`替身驗證（`test/unit-fetchMopsLaunch.test.mjs`），上述開關由`test/unit-fetchMopsOptIn.test.mjs`驗證，兩者皆不啟動瀏覽器。

## 用法

下例以本機假伺服器代替訂閱源與證交所,離線可執行且不啟動瀏覽器;實際使用時給真實之訂閱源網址、不給 `baseUrl`(需連網).

```alias
import http from 'http'
import WDwdataHub from 'w-dwdata-hub/src/WDwdataHub.mjs'

let { fetchRSS, fetchTwseT86 } = WDwdataHub

//本機假伺服器: 一個RSS訂閱源, 與證交所三大法人買賣超(T86)之合成回應
let rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>demo feed</title><link>http://127.0.0.1/</link><description>demo</description>
<item><title>demo title</title><link>http://127.0.0.1/a</link><description>demo text</description><pubDate>Fri, 07 Aug 2026 01:00:00 GMT</pubDate></item>
</channel></rss>`
let t86 = {
    stat: 'OK',
    fields: ['證券代號', '證券名稱', '三大法人買賣超股數'],
    data: [['2330', '台積電 ', '500,000'], ['2317', '鴻海 ', '-200,000']],
}
let server = http.createServer((req, res) => {
    res.end(req.url.startsWith('/feed') ? rss : JSON.stringify(t86))
})
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
let base = `http://127.0.0.1:${server.address().port}`

//RSS或Atom訂閱源, time為UTC+8
let items = await fetchRSS(`${base}/feed`, { useShowLog: false })
console.log(items.length, items[0].time, items[0].title, items[0].from)
// => 1 2026-08-07 09:00:00 demo title demo feed

//上市三大法人買賣超, 指定個股
let r = await fetchTwseT86('20260807', ['2330'], { baseUrl: base, useShowLog: false })
console.log(r.source, r.data.length, r.data[0]['證券名稱'], r.data[0]['三大法人買賣超股數'])
// => twse 1 台積電 500,000

server.close()
```

## Breaking changes

晚於1.0.102之行為改變:

#### 錯誤物件
- `reject`之錯誤物件與結果物件之`error`:不含呼叫端網址內之密碼與查詢參數值。HTTP錯誤之`url`屬性由完整網址改為來源與路徑;訊息內任何網址之帳密段以`***`代之。以`err.url`之完整網址比對者,改由呼叫端自行保留所給之網址。
- `fetchMops`:`pageUrl`、`apiUrl`帶帳密或查詢參數時,導航失敗之`reject`與各筆之`error`(含`data.error`)不含其帳密與查詢參數值;`data.raw`與站方回傳之JSON內容照原樣。兩網址皆不帶者(含預設)訊息不變。

#### 輸入拒絕
- `fetchRSS`:無法解析之網址(如`http://`、`http://a b`、埠號逾65535)於送出請求前以`invalid rssUrl: must be a valid http or https url`拒絕,原於抓取時才失敗。可抓取之網址不受影響。

#### 選項與時限
- `fetchGuancha`與`fetchRSS`(`method`為`'curl'`、`'auto'`):採用`opt.baseDelayMs`、`opt.maxDelayMs`;原給了不生效,`opt.debug`之`unused opt.<鍵>`提示移除。

#### 文字與編碼
- `fetchRSS`(`method`為`'curl'`、`'auto'`):非UTF-8之訂閱源(GBK、Big5等)得正確文字;原一律以UTF-8解碼而得亂碼。使用端原自行還原編碼者須移除。
- `fetchAisixiang.fetchArticle`、`fetchGuancha.fetchArticle`之`title`:改以`w-fetch-web`擷取。註解、`script`、`style`、`svg`內之假標題不再取到;與原結果不同之其他情形:含全形空格或連續空白者收為一個半形空白(原只收含換行者),無分號之舊式具名實體(如`&reg`)亦解碼,標題內有未跳脫之`<`者只取其前段,`CDATA`包住者視為無標題,`title`未閉合者照取(原視為無標題)。以標題作為比對、去重或檔名之鍵者,須以新值重建。
- `fetchAisixiang`、`fetchGuancha`之`safeFilename`:不再另限200個UTF-16碼元(仍限200個碼位與240個UTF-8位元組),超長且含表情符號等之檔名較原結果長。以檔名判斷是否已下載者,此類檔名須重新比對。

晚於1.0.101之行為改變:

#### 輸入拒絕
- `fetchAisixiang`、`fetchGuancha`二擇一之識別選項(`name`與`slug`、`keyword`與`id`、`aid`與`url`)同時給時,改為`reject`(`invalid opt.<名稱>: must not be given together with opt.<名稱>`),不發出請求;原以`slug`、`id`、`aid`為準而忽略另一者。使用端只給其中一個。

#### 回應檢查
- `fetchTwseStock`:`stat`為`OK`而缺`data`陣列(單一股票)或`tables`陣列(全市場)時,改為`reject`;原把該回應當成成功交回。
- `fetchTaifex`:行情、三大法人與Put/Call Ratio缺任一所需欄位時,記為該項失敗(列於`errors`,該項為`null`);原以`null`充當該欄之值而回傳成功。讀取個別欄位前先判斷該項是否為`null`。
- `fetchTwseMargin`:逐欄核對名稱與位置,不符即`reject`;標題不符時之備援改取欄位佈局相符之表,原只要求欄名含「融資」與「融券」,可能讀到欄序不同之表。

#### 選項與時限
- `fetchMops`:採用`opt.baseDelayMs`、`opt.maxDelayMs`(預設`5000`、`30000`,與原固定值相同);原給了不生效。開啟分頁以60秒為限、頁面等待以該秒數加10秒為限,逾時即關閉瀏覽器並`reject`;原無時限。
- `opt.debug`之提示:共用選項(`timeout`、`maxRetries`、`baseDelayMs`、`maxDelayMs`、`useShowLog`)之前綴改為所呼叫之函數(如`[w-dwdata-hub fetchCnyes]`),原一律為`[w-dwdata-hub getOptFetch]`且全部函數合計每鍵一次。以字面篩選提示者須改。

#### 文字與編碼
- `fetchRSS`(`method`為`'fetch'`):依BOM、標頭與XML宣告解碼,非UTF-8之訂閱源(GBK、Big5、Shift_JIS、UTF-16等)得正確文字;原一律以UTF-8解碼而得亂碼。使用端原自行還原編碼者須移除。
- 標題、作者、來源與日期欄位為單行,折行收為一個空白(`fetchGuancha.fetchArticle`之`published`、`fetchMoneydj`之`time`等);原可能含換行。`fetchCnyes`之`title`一律為字串,站方未給者為`''`(原可能為`null`)。以原字串作為比對或去重之鍵者,須以新值重建。
- `fetchAisixiang.fetchArticle`、`fetchGuancha.fetchArticle`之`title`:站名前沒有分隔符者不再去除(如`关于爱思想`原得`关于`);標題恰為站名者維持原文(原得空字串)。
- `fetchAisixiang.fetchArticle`、`fetchGuancha.fetchArticle`之`markdown`:`div`、`li`、`tr`、`blockquote`之結尾換行(原相連成一段),清單項目以`- `起首,儲存格以空白分隔;相鄰之標題或整段粗體各自成段(原併為一段,`<h2>甲</h2><h2>乙</h2>`得`**甲乙**`);單引號與不加引號之連結網址不再遺失。以全文比對是否更新者,首次會視為有變。
- `fetchRSS`之`content`:`tr`、`blockquote`之結尾換行,同列儲存格以空白分隔;註解連同其內之標籤與文字一併移除(原留下註解內之文字)。
- `markdown`與`fetchRSS`之`content`:標籤之屬性值內有`>`者(如`<img alt="a>b" src="a.png">`),屬性之後半不再成為內文。
- `fetchAisixiang`、`fetchGuancha`之`safeFilename`:上限改為同時不超過200個碼位、200個UTF-16碼元與240個UTF-8位元組,原只限200個碼位(中文200字為600位元組,在Linux無法建檔)。超過約80個中文字之標題,檔名會變短;以檔名判斷是否已下載者,先以新規則更名或改用文章編號。

晚於1.0.100之行為改變:
- `fetchGuancha`改用觀察者網現行之網址:作者頁為`/author/<slug>`,`fetchAuthorArticles`結果之`resolved.url`隨之為`<baseUrl>/author/<slug>`(原為`<baseUrl>/<slug>`)。以`opt.baseUrl`指向自備之鏡像或測試伺服器者,須提供`/`內之`/author/<slug>`連結與`/author/<slug>/<頁碼>`。
- `fetchGuancha`之`slug`:另收間隔號`·`與字間之單一空格(如`'GongYe·KeJi'`、`'Omena K'`),一律給未編碼之寫法;拒絕訊息改為`invalid opt.slug: must be a string of letters, digits, _, - or ·, words may be separated by one space`。結果內之`url`為編碼後之網址,`slug`為未編碼之寫法。
- `fetchGuancha.KNOWN_TOPICS`依站方現行欄目與專題更新為40筆:
  - 移除站方已停用之`财经-大頻道`、`军事-大頻道`、`美国一梦`,以此名稱查詢者回`error: 'topic-not-in-table'`。
  - 名稱不變而`slug`改變:`科技`(`GongYe·KeJi`)、`产经`(`ChanJing`)、`一周军事观察`(`YiZhouJunShiGuanCha`)、`非洲之窗`(`FeiZhouZhiChuang`)、`观察者头条`(`GuanChaZheTouTiao`)。
  - 新增`国际`、`观健康`、`全球南方之声`、`世界科先声`、`龙象之间`、`书评`、`中国经济`、`观网财经-科创`、`产经 科创`、`航空航天`、`中美关系`、`应对特朗普冲击波`、`北美观察`、`欧洲乱局`。
- `fetchGuancha`之`maxPages`:上限與預設由50改為150。站方現行每頁20篇,預設最多約3,000篇;文章多之欄目逐頁間隔`pageDelayMs`,全抓須數分鐘,只要近期文章者自行給較小之值。
- `fetchAisixiang.fetchAuthorArticles`:文章之`category`取自頁面實際之分類標題(如`译作`、`小说`、`书信`、`未分类文章`),原只認得8種,其餘分類之文章會被記為前一個分類。以`category`篩選者檢查所列之值。

晚於1.0.99之行為改變:

#### 失敗之表達
- `fetchAisixiang`之各抓取函數、`fetchGuancha`之`fetchAuthorsList`與以`name`查詢之`fetchAuthorArticles`:抓取失敗原為`reject`,改為回傳`{status:'error',...}`。使用端原以`catch`判斷失敗者,改看`status`;`fetchAuthorsList`與`fetchTopicsList`成功時仍為陣列,先以`Array.isArray`確認再走訪。
- `fetchAisixiang.fetchArticle`:頁面缺少標題或正文時原為`reject`(`解析失敗：…`),改為回傳`status: 'error'`,訊息在`error`。
- `fetchAisixiang`、`fetchGuancha`:頁面缺少必要結構(含站方對不存在之`slug`、`id`所回之空白頁)時,原回傳成功而`count`為0,改為`status: 'error'`、`reason: 'structure-mismatch'`;作者清單或主題清單解析得0筆者亦同(原為空陣列,或當作查無此名稱)。頁面結構仍在而確實沒有文章者照舊為成功0筆。
- `fetchGuancha`之`fetchAuthorArticles`與`fetchTopicArticles`:第2頁以後抓取失敗,原視為到底而不告知,改為記入`failedPages`並續抓下一頁。須完整清單者檢查結果有無`failedPages`。
- `fetchCnyes`:回應缺少`items.data`陣列時,原視為沒有更多資料(可能得空陣列),改為`reject`;空陣列照舊視為沒有更多資料。
- `fetchTaifex`:行情缺到期月份欄、Put/Call Ratio缺買賣權欄位時,記為該項失敗(原分別為`TypeError`之訊息、各值皆為`null`之成功結果)。
- `fetchTwseMargin`、`fetchTpexStock`、`fetchTpexMargin`、`fetchTpex3insti`、`fetchTwseT86`、`fetchTwseStock`:回應為`null`或資料列非陣列等情形,錯誤改為固定訊息(原為`TypeError`)。

#### 選項與回呼
- `fetchMops`:新增`opt.timeout`(預設`30000`),單次查詢逾時即依`maxRetries`重試(原無時限)。回應常逾30秒者自行調高。關閉瀏覽器失敗不再使整個呼叫`reject`。
- `fetchMoneydj`之`onPageDone`:回傳之Promise或thenable須完成才續抓下一頁(原不等待),被拒者整個呼叫`reject`(原成為未處理之拒絕);只在`opt`自身屬性為函數時採用。不希望影響抓取者,在回呼內自行接住錯誤且不回傳Promise。
- `fetchMoneydj`新增`opt.onPageFail`,未給者行為不變。
- `fetchRSS`(`method`為`'curl'`、`'auto'`)與`fetchGuancha`:`useShowLog: false`時,curl之重試訊息不再印出。
- `fetchCnyes`達`targetTotal`後、`fetchAisixiang`達`maxPages`後、`fetchMops`查完最後一個市場別後,不再多等待一次。

#### 訊息字面
- 必填參數缺漏:`fetchAisixiang`、`fetchGuancha`、`fetchRSS`之訊息改為`invalid <名稱>: must be …`(如`invalid keyword: must be a non-empty string`、`invalid opt.name: must be a non-empty string when opt.slug is not given`、`invalid rssUrl: must be a valid http or https url`),原為中文訊息。以訊息字面判斷者須改。
- `fetchAisixiang`、`fetchGuancha`結果之`message`改為固定詞彙,不再含所查之名稱、主題、筆數或遠端標題;要顯示名稱者取`query`。
- `useShowLog`為`true`時之過程訊息:網址只印`https://***`,個股代號改印檔數。

#### 文字與匯出
- `fetchAisixiang`之作者名、主題名與清單標題,`fetchGuancha.fetchArticle`之`author`:解碼HTML實體(原保留如`&amp;`之原字串),只解一趟。以名稱比對者改用解碼後之字串。
- `fetchGuancha`之清單標題:解碼後之角括號文字(如`&lt;…&gt;`)保留,原當成標籤去除。
- `fetchGuancha`之`KNOWN_TOPICS`與`lookupTopic`之回傳值為副本,改寫後不再影響其後之查詢。

晚於1.0.96之行為改變:
- `fetchRSS`之`method`為`'curl'`或`'auto'`時,公開網址轉址至內網或保留位址者改為`reject`(`reason`為`internal-address`;原照常取回),`'auto'`不因此退回fetch。確需該位址者直接以其為`rssUrl`。

1.0.96之行為改變:
- `fetchGuancha`之`fetchArticle`:頁面有正文而找不到標題時,回傳`status: 'error'`、`error: 'title-not-found'`(原回傳成功而`title`為空字串)。
- `fetchAisixiang`與`fetchGuancha`之`safeFilename`:去尾端之點與空格、控制字元換為底線、Windows保留裝置名前加底線(`'CON'`得`'_CON'`);無可用名稱(空字串、`null`、`'..'`等)得`'unknown'`(原得空字串或原樣)。

1.0.95以前已發布版本之行為改變:

#### 設定讀取(全部公開函數之`opt`)
- `opt`之設定鍵只在`opt`為一般物件(plain object)時採用,且只讀自身屬性;陣列、類別實例與由原型繼承之鍵視為未給(原會讀取)。指定抓取對象之資料引數(`fetchAisixiang`、`fetchGuancha`之`name`、`slug`、`keyword`、`id`、`aid`、`url`),讀法未改。
- 新增`opt.debug`(布林,預設`false`):為`true`時,值無效而改用預設之鍵另以`opt.funLog`(未給則`console.warn`)提示;每行程每函數每鍵一次,訊息不含傳入之值。
- 值無效者視為未給、取預設值,不拋錯。整數鍵收整數或其十進位字串(如`12`、`'12'`、`'1e3'`),不再收`'0x10'`、`Infinity`:
  - `timeout`、`baseDelayMs`、`maxDelayMs`:1至2147483647(原超出者被Node計時器溢位成1毫秒)。
  - `pageDelayMs`、`interRequestDelayMs`:0至2147483647。
  - `maxRetries`:0至4294967295(原`Infinity`會無限重試)。
  - `maxPages`、`totalPages`、`targetTotal`、`pageLimit`、`daysBack`與`fetchHackerNews`之`limit`:1至4294967295。

#### 輸入拒絕(改為`reject`固定訊息,且不發出任何請求)
- `fetchTpexStock`、`fetchTwseMargin`、`fetchTpexMargin`、`fetchTwseT86`、`fetchTpex3insti`之`stockCodes`:未給(`undefined`、`null`、空陣列)仍抓全市場;給了而非「非空字串之陣列」者拋`invalid stockCodes: must be an array of non-empty strings`(原:非陣列如字串`'2330'`靜默抓全市場,`fetchTwseMargin`與`fetchTpexMargin`並濾掉空字串)。
- `fetchTwseStock`之`stockCode`:未給或`'all'`仍抓全市場;其他須為1至10個英數字之字串,否則拋`invalid stockCode: must be a stock code of 1 to 10 letters or digits, or all`(原:非字串如數字`2330`靜默抓全市場)。
- `fetchAisixiang`之`aid`、`id`給了非空字串時須為純數字,`slug`只收字母、數字、`_`、`-`、`.`(不得含`..`、不得為`.`);`fetchGuancha`之`slug`只收英數、`_`、`-`。不符者拋`invalid opt.aid: …`、`invalid opt.id: …`或`invalid opt.slug: …`(原:接入網址路徑後照常請求)。
- `fetchTwDataHoliday`:來源回傳之民國日期格式異常時整次`reject`(`API 回傳之民國日期格式異常`),不再產出含`NaN`之日期。

#### 錯誤訊息字面(不再帶傳入值與回應內容)
- 日期不合法:一律為`invalid dateStr: must be a date string YYYYMMDD`(原中英文數種訊息且附傳入值)。
- 指定個股查無資料:訊息不再含代號與日期,例如`指定個股在該日之上櫃資料中查無資料（可能為上市股、代碼有誤、或當日無交易）`、`TWSE 個股於該日無交易資料（可能為假日或停盤）`。
- 回應非JSON:`回傳非JSON格式(可能為維護頁面或網路中介)`,不再附回應前100字。
- `fetchGuancha`之slug不存在訊息不再含slug。

#### 文字與數值解析
- HTML實體解碼(`fetchRSS`之`content`欄,`fetchAisixiang`、`fetchGuancha`之標題、作者名與正文):改用完整具名實體表(`&eacute;`、`&frac12;`等原保留原字串者現會解碼);`&ldquo;`、`&rdquo;`解為彎引號`“”`(原直引號`"`);只解一趟(`&amp;#65;`得`&#65;`,原得`A`);超界、代理區與`&#0;`之數值實體得`U+FFFD`(原超界者拋`RangeError`);`&#128;`至`&#159;`依HTML規則對映(如`&#150;`得`–`);`&nbsp;`仍解為一般空格。
- `fetchTwseMargin`、`fetchTpexMargin`之數值欄:只收十進位整數寫法(含千分位),`'1.5'`、`'12abc'`得`0`(原得`1`、`12`),`'1e3'`得`1000`(原得`1`)。
- `fetchTaifex`之數值欄:`'0x10'`、`'Infinity'`、全空白得`null`(原得`16`、`Infinity`、`0`)。
- `fetchAisixiang`、`fetchGuancha`之markdown frontmatter:`title`、`author`、`source`內之`\`、`"`加跳脫,換行併為空格。

## Documentation
To view documentation or get support, visit [docs](https://yuda-lyu.github.io/w-dwdata-hub/global.html).
