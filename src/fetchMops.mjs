import wpw from 'w-playwright'
import get from 'lodash-es/get.js'
import isbol from 'wsemi/src/isbol.mjs'
import isstr from 'wsemi/src/isstr.mjs'
import isestr from 'wsemi/src/isestr.mjs'
import pmRetry from 'wsemi/src/pmRetry.mjs'
import pmTimeout from 'wsemi/src/pmTimeout.mjs'
import getOptReader from 'wsemi/src/getOptReader.mjs'
import getErrorMessage from 'wsemi/src/getErrorMessage.mjs'
import { maskUrlInText, maskErrByUrl, maskTextByUrl } from './maskUrl.mjs'


//公開資訊觀測站重大訊息頁與其查詢API
let PAGE_URL = 'https://mops.twse.com.tw/mops/#/web/t146sb10'
let API_URL = 'https://mops.twse.com.tw/mops/api/t146sb10'


//預設值
let DEFAULT_MAX_RETRIES = 10
let DEFAULT_BASE_DELAY_MS = 5000
let DEFAULT_MAX_DELAY_MS = 30000
let LAUNCH_TIMEOUT_MS = 360000
let GOTO_TIMEOUT_MS = 60000
let DEFAULT_TIMEOUT_MS = 30000

//開啟分頁之時限, w-playwright與Playwright皆無預設
let NEW_PAGE_TIMEOUT_MS = 60000

//頁面載入後與各次查詢間之等待
let AFTER_GOTO_DELAY_MS = 2000
let BETWEEN_QUERY_DELAY_MS = 1000

//node端對頁內查詢與頁面等待之保護時限為其時限加此值: 頁面正常時由頁面側先到期, 頁面本身無回應時才由node端判為逾時
let PAGE_GUARD_MS = 10000

//關閉瀏覽器之時限
let CLOSE_TIMEOUT_MS = 30000

//計時器毫秒上限
let MAX_TIMER_MS = 2147483647

//計時毫秒鍵之有效範圍
let SPEC_TIMER = { use: 'timer', min: 1 }
let DESC_TIMER = 'an integer from 1 to 2147483647'

//啟動瀏覽器之重試次數上限, 與maxRetries取小者(maxRetries仍用於頁面導航與查詢):
//Chromium系瀏覽器每啟動一個新的根行程即可能替目前Windows使用者呼叫一次LogonUser(錯誤密碼+1, 10分鐘內10次即鎖帳號),
//w-playwright雖已加入守門參數, 但守門若因瀏覽器改版而失效, 一次呼叫內之啟動次數仍須遠低於門檻, 故不沿用最多11次之啟動
let MAX_LAUNCH_RETRIES = 2

//啟動失敗時可重試之w-playwright錯誤碼(Playwright啟動失敗或逾時),
//其餘(E_ARG、E_ENV、E_PW_VERSION、E_LOGON_GUARD、E_BROWSER_MISSING、E_INSTALL)為w-playwright之拒絕或缺檔, 重試不會成功故立即失敗
let RETRYABLE_LAUNCH_CODES = ['E_LAUNCH', 'E_LAUNCH_TIMEOUT']


//目標市場別, marketKind為API查詢參數
let KINDS = [
    { name: '上市', marketKind: 'sii' },
    { name: '上櫃', marketKind: 'otc' },
    { name: '興櫃', marketKind: 'rotc' },
    { name: '公開發行', marketKind: 'pub' },
]


//MARKET_KINDS, 匯出者為副本, 使用端改寫不影響本模組之查詢
let MARKET_KINDS = KINDS.map((v) => ({ ...v }))


//getDelayMs, 第n次重試前之等待毫秒(線性退避)
let getDelayMs = (n, cfg) => Math.min(cfg.baseDelayMs * n, cfg.maxDelayMs)


//waitOnPage, 於頁面等待指定毫秒, 頁面無回應時由node端判為逾時而拋錯
let waitOnPage = (page, ms) => pmTimeout(page.waitForTimeout(ms), ms + PAGE_GUARD_MS, { label: 'page.waitForTimeout' })


/**
 * 組出單一市場別之API查詢payload
 *
 * @param {String} marketKind 輸入市場別字串，可為'sii'、'otc'、'rotc'、'pub'
 * @returns {Object} 回傳API查詢payload物件
 */
function getPayload(marketKind) {
    return {
        scopeType: '2',
        companyId: '',
        dateType: '2',
        firstDate: '',
        lastDate: '',
        marketKind,
        announcementBasis: '0',
        dateRangeType: '1',
        announcementType: '1',
        sort: '1',
        encodeURIComponent: 1,
        step: 1,
        firstin: 1,
        off: 1,
    }
}


/**
 * 經w-playwright啟動本機Chrome並帶重試
 *
 * 一律經w-playwright(已加入避免Windows帳號被錯誤密碼鎖定之守門參數)啟動, 不直接使用playwright;
 * 僅E_LAUNCH、E_LAUNCH_TIMEOUT重試, 重試次數為maxRetries與MAX_LAUNCH_RETRIES取小者;
 * 失敗時reject回傳Error, 訊息含w-playwright之固定詞彙訊息, 並帶其code
 *
 * @param {Object} cfg 輸入已正規化之設定物件，內含maxRetries、baseDelayMs、maxDelayMs與useShowLog
 * @returns {Promise} 回傳Promise，resolve回傳playwright之browser物件
 */
async function launchBrowser(cfg) {

    let maxLaunchRetries = Math.min(cfg.maxRetries, MAX_LAUNCH_RETRIES)

    //w-playwright不附原錯誤於對外錯誤, 原錯誤只交funLog; 顯示過程訊息時印出供除錯
    let funLog = null
    if (cfg.useShowLog) {
        funLog = (label, info, detail) => {
            if (label === 'launch-error') {
                console.warn(`[browser.launch] ${info.code}: ${getErrorMessage(detail) || '瀏覽器啟動失敗'}`)
            }
        }
    }

    let attempts = 0
    try {
        return await pmRetry(() => {
            attempts++
            return wpw.launchChromium({
                headless: true,
                //設定環境變數CHROME_PATH則用該路徑啟動瀏覽器
                //未設定時為undefined, w-playwright視為未給executablePath, 改走channel為'chrome', 行為不變
                executablePath: process.env.CHROME_PATH || undefined,
                channel: 'chrome',
                args: ['--no-sandbox', '--disable-setuid-sandbox'],
                timeout: LAUNCH_TIMEOUT_MS,
                ...(funLog && { funLog }),
            })
        }, {
            maxAttempts: maxLaunchRetries + 1,
            delayMs: (n) => getDelayMs(n, cfg),
            shouldRetry: (r) => r.status === 'rejected' && RETRYABLE_LAUNCH_CODES.includes(r.reason.code),
            onRetry: (r, n, ms) => {
                if (cfg.useShowLog) {
                    console.warn(`[browser.launch][Retry ${n}/${maxLaunchRetries}] ${r.reason.message} — 等待 ${ms / 1000}s 後重試...`)
                }
            },
        })
    }
    catch (err) {
        let e = new Error(`瀏覽器啟動失敗（已重試 ${attempts - 1} 次）: ${err.message}`)
        if (isstr(err.code)) {
            e.code = err.code
        }
        throw e
    }

}


/**
 * 於MOPS頁面內執行之單次查詢
 *
 * 本函數會被序列化後於瀏覽器頁面內執行, 不得引用模組層之變數或函數;
 * 請求與讀取回應內容合計逾t.timeout毫秒即中止, 視為暫時性失敗
 *
 * @param {Object} t 輸入查詢物件，內含url、payload與timeout
 * @returns {Promise} 回傳Promise，resolve回傳{json,raw}或{error,retryable}
 */
async function queryInPage(t) {

    let ac = new AbortController()
    let idTimer = setTimeout(() => {
        ac.abort()
    }, t.timeout)

    try {

        let response = await fetch(t.url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(t.payload),
            signal: ac.signal,
        })
        if (response.status >= 500 || response.status === 403 || response.status === 429) {
            //取消未讀之本文以釋放連線; 不等待其完成, 失敗亦不取代HTTP錯誤
            if (response.body) {
                response.body.cancel().catch(() => {})
            }
            return { error: `HTTP ${response.status}`, retryable: true }
        }

        let text = await response.text()
        try {

            let json = JSON.parse(text)

            //驗證MOPS application-level狀態碼(HTTP 200不代表查詢成功)
            //實測契約: code=200「查詢成功」、code=406「查無相符資料」(正常空結果)、其餘(如500)為application-level錯誤
            let code = json && json.code
            if (code !== 200 && code !== 406) {
                //非成功且非「查無資料」→ application-level錯誤, 帶原始回應供除錯, 屬非暫時性故不重試
                return { error: `MOPS code ${code}: ${(json && json.message) || ''}`, json, raw: text.substring(0, 500), retryable: false }
            }

            return { json, raw: text.substring(0, 500) }
        }
        catch (e) {
            return { error: 'Parse Error', raw: text, retryable: false }
        }

    }
    catch (err) {
        return { error: ac.signal.aborted ? 'timeout' : err.toString(), retryable: true }
    }
    finally {
        clearTimeout(idTimer)
    }
}


/**
 * 於瀏覽器頁面內以fetch呼叫MOPS查詢API並自動重試
 *
 * 需於MOPS頁面context內發送請求(同源且帶站方cookie), 故採page.evaluate而非node端直接請求;
 * 重試條件為HTTP 5xx、403、429、逾時或網路錯誤, application-level錯誤(如MOPS code 500)屬非暫時性故不重試;
 * 頁面內以cfg.timeout為時限, 頁面本身無回應時由node端以較長之保護時限視為逾時
 *
 * @param {Object} page 輸入playwright之page物件
 * @param {Object} target 輸入目標物件，內含name、marketKind、url與payload
 * @param {Object} cfg 輸入已正規化之設定物件
 * @returns {Promise} 回傳Promise，resolve回傳{json,raw}或{error,retryable}
 */
async function fetchTargetWithRetry(page, target, cfg) {

    //guardMs, node端保護時限
    let guardMs = Math.min(cfg.timeout + PAGE_GUARD_MS, MAX_TIMER_MS)

    let query = async () => {
        try {
            let r = await pmTimeout(page.evaluate(queryInPage, { ...target, timeout: cfg.timeout }), guardMs)
            //頁面內之錯誤訊息可能附上所請求之網址, 於node端遮罩(遮罩程式不送進頁面)
            return r.error ? { ...r, error: cfg.maskText(r.error) } : r
        }
        catch (err) {
            if (get(err, 'code') === 'TIMEOUT') {
                return { error: 'timeout', retryable: true }
            }
            throw err
        }
    }

    //重試耗盡或不可重試時回傳最後之錯誤結果, 由呼叫方處理
    return pmRetry(query, {
        maxAttempts: cfg.maxRetries + 1,
        delayMs: (n) => getDelayMs(n, cfg),
        shouldRetry: (r) => r.status === 'fulfilled' && !!r.value.error && r.value.retryable !== false,
        onRetry: (r, n, ms) => {
            if (cfg.useShowLog) {
                console.warn(`[${target.name}][Retry ${n}/${cfg.maxRetries}] ${maskUrlInText(r.value.error)} — 等待 ${ms / 1000}s 後重試...`)
            }
        },
    })
}


/**
 * 抓取公開資訊觀測站(MOPS)今日重大訊息
 *
 * 經w-playwright啟動本機Chrome(channel為'chrome', 須已安裝Google Chrome, 可由環境變數CHROME_PATH指定執行檔)開啟MOPS重大訊息頁,
 * 再於頁面context內逐一查詢上市、上櫃、興櫃與公開發行之今日重大訊息;
 * 單一市場別失敗時記錄於該筆之error並續抓其餘市場別, 由hasError告知是否有失敗;
 * pageUrl或apiUrl帶帳密或查詢參數者, reject之錯誤物件與各筆之error不含其帳密與查詢參數值(data.raw與站方回傳之JSON內容照原樣);
 * 啟動瀏覽器一律加入w-playwright之守門參數(停用Chromium功能AutofillAiWalletPrivatePasses), 避免Windows上每啟動一次Chrome即替目前使用者記一次錯誤密碼而鎖定帳號
 *
 * @param {Object} [opt={}] 輸入設定物件，預設{}
 * @param {String} [opt.pageUrl='https://mops.twse.com.tw/mops/#/web/t146sb10'] 輸入MOPS重大訊息頁網址字串，供測試或改指向鏡像時覆寫
 * @param {String} [opt.apiUrl='https://mops.twse.com.tw/mops/api/t146sb10'] 輸入MOPS查詢API網址字串，供測試或改指向鏡像時覆寫
 * @param {Integer} [opt.maxRetries=10] 輸入最大重試次數整數，含初始共執行maxRetries+1次，預設10；啟動瀏覽器之重試次數另以2為上限(即最多啟動3次)，且僅啟動失敗或逾時才重試
 * @param {Integer} [opt.timeout=30000] 輸入單次查詢之逾時毫秒整數，須為1至2147483647，到期視為暫時性失敗而依maxRetries重試，預設30000；不影響瀏覽器啟動、開啟分頁與頁面導航之時限
 * @param {Integer} [opt.baseDelayMs=5000] 輸入重試之線性退避基礎毫秒整數，須為1至2147483647，用於啟動瀏覽器、頁面導航與查詢之重試，預設5000
 * @param {Integer} [opt.maxDelayMs=30000] 輸入重試之線性退避上限毫秒整數，須為1至2147483647，預設30000
 * @param {Boolean} [opt.useShowLog=true] 輸入是否顯示過程訊息布林值，預設true
 * @returns {Promise} 回傳Promise，resolve回傳結果物件{results,hasError}，results各筆為{market,marketKind,data,error,timestamp}，瀏覽器啟動失敗時reject回傳錯誤物件，其code為w-playwright之錯誤碼(如E_LAUNCH、E_LOGON_GUARD)，開啟分頁(60秒)或頁面等待逾時者其code為'TIMEOUT'
 * @example
 *
 * import fetchMops from './src/fetchMops.mjs'
 *
 * let test = async () => {
 *
 *     let r = await fetchMops()
 *     console.log(r.hasError, r.results.length, r.results[0].market)
 *     // => false 4 '上市'
 *
 * }
 * await test()
 *     .catch((err) => {
 *         console.log(err)
 *     })
 *
 */
async function fetchMops(opt = {}) {

    //rd, 非一般物件、讀取拋錯、非預期之值皆視為未給而取預設
    let rd = getOptReader('w-dwdata-hub fetchMops', opt)

    //pageUrl, apiUrl
    let pageUrl = rd('pageUrl', PAGE_URL, isestr, 'a non-empty string', PAGE_URL)
    let apiUrl = rd('apiUrl', API_URL, isestr, 'a non-empty string', API_URL)

    //maxRetries
    let maxRetries = rd.int('maxRetries', DEFAULT_MAX_RETRIES, { use: 'count' }, 'an integer from 0 to 4294967295')

    //timeout, 單次查詢之時限
    let timeout = rd.int('timeout', DEFAULT_TIMEOUT_MS, SPEC_TIMER, DESC_TIMER)

    //baseDelayMs, maxDelayMs, 啟動、導航與查詢之重試共用
    let baseDelayMs = rd.int('baseDelayMs', DEFAULT_BASE_DELAY_MS, SPEC_TIMER, DESC_TIMER)
    let maxDelayMs = rd.int('maxDelayMs', DEFAULT_MAX_DELAY_MS, SPEC_TIMER, DESC_TIMER)

    //useShowLog
    let useShowLog = rd('useShowLog', true, isbol, 'a boolean', 'true')

    //urlsSecret, 含帳密(@)或查詢參數(?)之網址: 頁面與瀏覽器之錯誤訊息會附上所請求之網址, 交給呼叫端前須遮罩;
    //兩網址皆不含者(含預設網址)訊息原樣
    let urlsSecret = [pageUrl, apiUrl].filter((u) => /[@?]/.test(u))
    let hasSecret = urlsSecret.length > 0

    //cfg
    let cfg = {
        maxRetries,
        timeout,
        baseDelayMs,
        maxDelayMs,
        useShowLog,
        maskText: (s) => (hasSecret ? maskTextByUrl(s, urlsSecret) : s),
    }

    //targets
    let targets = KINDS.map((v) => {
        return {
            name: v.name,
            marketKind: v.marketKind,
            url: apiUrl,
            payload: getPayload(v.marketKind),
        }
    })

    if (useShowLog) {
        console.log('啟動瀏覽器...')
    }

    //browser, 經w-playwright帶重試之瀏覽器啟動
    let browser = await launchBrowser(cfg)

    try {

        let page = await pmTimeout(browser.newPage(), NEW_PAGE_TIMEOUT_MS, { label: 'browser.newPage' })

        //帶重試之頁面導航
        if (useShowLog) {
            console.log('前往 MOPS 重大訊息頁面 (t146sb10)...')
        }
        await pmRetry(() => page.goto(pageUrl, { waitUntil: 'networkidle', timeout: GOTO_TIMEOUT_MS }), {
            maxAttempts: maxRetries + 1,
            delayMs: (n) => getDelayMs(n, cfg),
            shouldRetry: (r) => r.status === 'rejected',
            onRetry: (r, n, ms) => {
                if (useShowLog) {
                    console.warn(`[page.goto][Retry ${n}/${maxRetries}] ${maskUrlInText(r.reason.message)} — 等待 ${ms / 1000}s 後重試...`)
                }
            },
        })

        await waitOnPage(page, AFTER_GOTO_DELAY_MS)

        //results
        let results = []
        for (let [i, target] of targets.entries()) {

            if (useShowLog) {
                console.log(`正在抓取 [${target.name}] 資料...`)
            }

            let data = await fetchTargetWithRetry(page, target, cfg)

            results.push({
                market: target.name,
                marketKind: target.marketKind,
                data: data.json || data,
                ...(data.error && { error: data.error }),
                timestamp: new Date().toISOString(),
            })

            //查詢間隔, 最後一個市場別之後不再等待
            if (i < targets.length - 1) {
                await waitOnPage(page, BETWEEN_QUERY_DELAY_MS)
            }
        }

        if (useShowLog) {
            let summary = results.map((r) => {
                let resultData = get(r, 'data.result', get(r, 'data'))
                let count = Array.isArray(resultData) ? resultData.length : 0
                return `${r.market}: 取得 ${count} 筆資料`
            })
            console.log('抓取完成。摘要:', summary)
        }

        //hasError
        let hasError = results.some((r) => r.error)

        return { results, hasError }

    }
    catch (err) {
        //導航等失敗之訊息與呼叫紀錄附有所請求之網址
        throw hasSecret ? maskErrByUrl(err, urlsSecret) : err
    }
    finally {
        //關閉失敗或逾時不取代已取得之結果, 亦不取代原錯誤
        try {
            await pmTimeout(browser.close(), CLOSE_TIMEOUT_MS)
        }
        catch (err) {
            if (useShowLog) {
                console.warn(`[browser.close] 關閉瀏覽器失敗：${get(err, 'message')}`)
            }
        }
    }
}


export { MARKET_KINDS, getPayload, launchBrowser }
export default fetchMops
