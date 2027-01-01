import get from 'lodash-es/get.js'
import isbol from 'wsemi/src/isbol.mjs'
import isstr from 'wsemi/src/isstr.mjs'
import isestr from 'wsemi/src/isestr.mjs'
import iseint from 'wsemi/src/iseint.mjs'
import isfun from 'wsemi/src/isfun.mjs'
import isobj from 'wsemi/src/isobj.mjs'
import ispint from 'wsemi/src/ispint.mjs'
import getOptReader from 'wsemi/src/getOptReader.mjs'
import getDiagBriefErr from 'wsemi/src/getDiagBriefErr.mjs'
import { maskUrlInText, toErrUrl, maskErrByUrl } from './maskUrl.mjs'
import pmRetry from 'wsemi/src/pmRetry.mjs'


//預設User-Agent, 各資料來源網站多會擋無User-Agent之請求
let DEFAULT_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'


//預設值
let DEFAULT_TIMEOUT_MS = 30000
let DEFAULT_MAX_RETRIES = 10
let DEFAULT_BASE_DELAY_MS = 5000
let DEFAULT_MAX_DELAY_MS = 30000


//整數鍵之有效範圍: 計時毫秒為1~2147483647(超出即溢位), 次數為0~4294967295
let SPEC_TIMER = { use: 'timer', min: 1 }
let SPEC_COUNT = { use: 'count' }
let DESC_TIMER = 'an integer from 1 to 2147483647'
let DESC_COUNT = 'an integer from 0 to 4294967295'


//視為暫時性故障之網路層錯誤碼, node內建fetch(undici)會把底層錯誤掛於err.cause
let NETWORK_ERROR_CODES = ['ECONNRESET', 'ETIMEDOUT', 'ENOTFOUND', 'ECONNREFUSED', 'ECONNABORTED', 'EAI_AGAIN', 'EPIPE']


//isStatusCode, retryStatus之元素須為整數或十進位數字字串('0x193'、'4e2'、' 403'等寫法不收)
let isStatusCode = (v) => iseint(v) && (!isstr(v) || /^\d+$/.test(v))


//readSafe, 讀取錯誤值之屬性, 讀取即拋錯者(會拋錯之getter、已撤銷之Proxy)視為無
//  錯誤值可為使用端回呼(opt.decode)所拋之任意值, 重試之判定不可因讀取而拋錯
let readSafe = (v, k) => {
    try {
        return get(v, k, null)
    }
    catch (errRead) {
        return null
    }
}


/**
 * 判斷錯誤是否值得重試
 *
 * 有statusCode(即HTTP層錯誤)時, 5xx與429視為暫時性, 其餘由retryStatus指定;
 * 無statusCode(即網路層錯誤)時, 由錯誤碼、AbortError與undici暫時性錯誤判斷;
 * 錯誤碼以wsemi之getDiagBriefErr取得: 只收系統錯誤名與Node、undici代碼之自有資料屬性code, cause之代碼優先;
 * 任何輸入皆不拋錯
 *
 * @param {Error} err 輸入錯誤物件
 * @param {Array} retryStatus 輸入額外視為可重試之HTTP狀態碼陣列
 * @returns {Boolean} 回傳是否可重試布林值
 */
function isRetryableError(err, retryStatus) {

    //statusCode, 由fetchOnce於HTTP非2xx時掛入
    let statusCode = readSafe(err, 'statusCode')
    if (ispint(statusCode)) {
        return statusCode >= 500 || statusCode === 429 || retryStatus.includes(statusCode)
    }

    //code, undici把底層錯誤掛在err.cause, cause無可辨認之代碼者看本身之code
    let codeCause = getDiagBriefErr(readSafe(err, 'cause')).errCode
    let code = codeCause || getDiagBriefErr(err).errCode
    if (NETWORK_ERROR_CODES.includes(code)) {
        return true
    }

    //AbortController觸發之逾時
    let name = readSafe(err, 'name')
    if (name === 'AbortError' || name === 'TimeoutError') {
        return true
    }

    //undici之socket與逾時類暫時性錯誤, cause無代碼者看訊息
    let ms = String(codeCause || readSafe(err, 'message') || '')
    if (/UND_ERR_(SOCKET|HEADERS_TIMEOUT|BODY_TIMEOUT|CONNECT_TIMEOUT)/.test(ms)) {
        return true
    }

    return false
}


/**
 * 單次抓取, HTTP非2xx時拋出帶statusCode之錯誤
 *
 * @param {String} url 輸入待抓取網址字串
 * @param {Object} cfg 輸入已正規化之設定物件
 * @returns {Promise} 回傳Promise，resolve回傳解析後資料
 */
async function fetchOnce(url, cfg) {

    //ac, 以AbortController實作逾時, 避免socket卡住永不回應
    let ac = new AbortController()
    let idTimer = setTimeout(() => {
        ac.abort()
    }, cfg.timeout)

    try {

        //opt
        let opt = {
            method: cfg.method,
            headers: cfg.headers,
            signal: ac.signal,
        }
        if (cfg.body !== null) {
            opt.body = cfg.body
        }

        //fetch
        let res = await fetch(url, opt)

        //check, node內建fetch不會因HTTP非2xx而拋錯, 需自行檢核
        if (!res.ok) {

            //取消未讀之本文, 否則該連線須待回收才釋放; 不等待其完成, 失敗亦不取代HTTP錯誤
            if (res.body) {
                res.body.cancel().catch(() => {})
            }

            let err = new Error(`HTTP ${res.status} ${res.statusText}`.trim())
            err.statusCode = res.status
            err.url = toErrUrl(url)
            throw err
        }

        //arrayBuffer
        if (cfg.responseType === 'arrayBuffer') {
            return await res.arrayBuffer()
        }

        //text
        if (cfg.responseType === 'text') {
            if (cfg.decode !== null) {
                //編碼須由回應內容判定者(如XML), 由呼叫端給解碼函數
                return cfg.decode(await res.arrayBuffer(), res.headers.get('content-type') || '')
            }
            if (cfg.encoding !== '') {
                //指定編碼(如big5)時需自行解碼, res.text()一律以utf-8解碼
                let ab = await res.arrayBuffer()
                return new TextDecoder(cfg.encoding).decode(ab)
            }
            return await res.text()
        }

        //json, 先取text再自行parse, 令維護頁面(HTTP 200+HTML)能產生可讀訊息而非裸SyntaxError
        let text = await res.text()
        try {
            return JSON.parse(text)
        }
        catch (err) {
            //訊息不帶回應內容(固定詞彙)
            throw new Error('回傳非JSON格式(可能為維護頁面或網路中介)')
        }

    }
    finally {
        clearTimeout(idTimer)
    }
}


/**
 * 以node內建fetch抓取資料並自動重試
 *
 * 特點：
 * HTTP 5xx與429及網路層錯誤(含逾時)會自動重試，採線性退避baseDelayMs*attempt並以maxDelayMs為上限(以wsemi pmRetry執行)；
 * HTTP 4xx(429除外)預設不重試，可由opt.retryStatus指定額外可重試狀態碼(如403、404)；
 * responseType為'json'時先取原始文字再自行JSON.parse，令維護頁面能產生可讀錯誤訊息；
 * reject之錯誤物件不含url之帳密與查詢參數值(message、stack、cause皆同)，HTTP錯誤之url欄只含來源與路徑；
 * opt須為一般物件且只讀自有屬性，未給或無效之鍵取預設值
 *
 * @param {String} url 輸入待抓取網址字串
 * @param {Object} [opt={}] 輸入設定物件，預設{}
 * @param {String} [opt.method='GET'] 輸入HTTP方法字串，預設'GET'
 * @param {Object} [opt.headers={}] 輸入額外HTTP標頭物件，未指定User-Agent(標頭名稱不分大小寫)時自動補預設值，預設{}
 * @param {String} [opt.body=null] 輸入請求主體字串，預設null代表無主體
 * @param {String} [opt.responseType='json'] 輸入回應解析方式字串，可為'json'、'text'、'arrayBuffer'，預設'json'
 * @param {String} [opt.encoding=''] 輸入responseType為'text'時之解碼字串，例如'big5'，預設''代表utf-8
 * @param {Function} [opt.decode=null] 輸入responseType為'text'時之解碼函數(ab,contentType)，ab為回應本文之ArrayBuffer，contentType為標頭Content-Type字串(未給為'')，須回傳字串，給此者不採opt.encoding，預設null
 * @param {Integer} [opt.timeout=30000] 輸入單次請求逾時毫秒整數，須為1至2147483647，預設30000
 * @param {Integer} [opt.maxRetries=10] 輸入最大重試次數整數，須為0至4294967295，含初始共執行maxRetries+1次，預設10
 * @param {Integer} [opt.baseDelayMs=5000] 輸入線性退避之基礎毫秒整數，須為1至2147483647，預設5000
 * @param {Integer} [opt.maxDelayMs=30000] 輸入線性退避之上限毫秒整數，須為1至2147483647，預設30000
 * @param {Array} [opt.retryStatus=[]] 輸入額外視為可重試之HTTP狀態碼陣列，各元素須為十進位整數或其字串(如403、'403')，任一元素不合格即整個視為未給，例如[403]，預設[]
 * @param {String} [opt.label='fetchWithRetry'] 輸入重試訊息前綴字串，預設'fetchWithRetry'
 * @param {Boolean} [opt.useShowLog=true] 輸入是否顯示重試訊息布林值，預設true
 * @returns {Promise} 回傳Promise，resolve回傳解析後資料，responseType為'json'時回物件、'text'時回字串、'arrayBuffer'時回ArrayBuffer，重試耗盡或遇不可重試錯誤時reject回傳錯誤物件；url非有效字串時reject訊息'invalid url: must be a non-empty string'
 * @example
 *
 * import fetchWithRetry from './src/fetchWithRetry.mjs'
 *
 * let test = async () => {
 *
 *     let r = await fetchWithRetry('https://hacker-news.firebaseio.com/v0/item/1.json')
 *     console.log(r.type, r.by)
 *     // => 'story' 'pg'
 *
 * }
 * await test()
 *     .catch((err) => {
 *         console.log(err)
 *     })
 *
 */
async function fetchWithRetry(url, opt = {}) {

    //check
    if (!isestr(url)) {
        throw new Error('invalid url: must be a non-empty string')
    }

    //rd, 一般鍵: 非一般物件、讀取拋錯、非預期之值皆視為未給而取預設
    let rd = getOptReader('w-dwdata-hub fetchWithRetry', opt)

    //method
    let method = rd('method', 'GET', isestr, 'a non-empty string', 'GET')

    //headers, 於呼叫當下取副本; 標頭名稱不分大小寫, 使用端已給有效之User-Agent(不論大小寫)者不補預設, 給了而非有效字串者視為未給
    let headers = { ...rd('headers', {}, isobj, 'an object', '{}') }
    for (let k of Object.keys(headers)) {
        if (k.toLowerCase() === 'user-agent' && !isestr(headers[k])) {
            delete headers[k]
        }
    }
    if (!Object.keys(headers).some((k) => k.toLowerCase() === 'user-agent')) {
        headers = { 'User-Agent': DEFAULT_UA, ...headers }
    }

    //body
    let body = rd('body', null, isestr, 'a non-empty string', 'null')

    //responseType
    let responseType = rd.enum('responseType', 'json', ['json', 'text', 'arrayBuffer'], 'one of json, text or arrayBuffer')

    //encoding
    let encoding = rd('encoding', '', isestr, 'a non-empty string', 'utf-8')

    //decode
    let decode = rd('decode', null, isfun, 'a function', 'null')

    //timeout, maxRetries, baseDelayMs, maxDelayMs
    let timeout = rd.int('timeout', DEFAULT_TIMEOUT_MS, SPEC_TIMER, DESC_TIMER)
    let maxRetries = rd.int('maxRetries', DEFAULT_MAX_RETRIES, SPEC_COUNT, DESC_COUNT)
    let baseDelayMs = rd.int('baseDelayMs', DEFAULT_BASE_DELAY_MS, SPEC_TIMER, DESC_TIMER)
    let maxDelayMs = rd.int('maxDelayMs', DEFAULT_MAX_DELAY_MS, SPEC_TIMER, DESC_TIMER)

    //retryStatus, 於呼叫當下取副本並轉為數字; 任一元素不合格即整個視為未給
    let retryStatus = rd.arr('retryStatus', [], { check: isStatusCode, desc: 'a decimal integer', min: 1 }, 'a non-empty array', '[]').map(Number)

    //label
    let label = rd('label', 'fetchWithRetry', isestr, 'a non-empty string', 'fetchWithRetry')

    //useShowLog
    let useShowLog = rd('useShowLog', true, isbol, 'a boolean', 'true')

    //cfg
    let cfg = { method, headers, body, responseType, encoding, decode, timeout }

    //pmRetry, 僅可重試之錯誤才重試, 最後一次之錯誤移除網址帶入之憑證後reject(重試與否依原錯誤判定)
    return pmRetry(() => fetchOnce(url, cfg), {
        maxAttempts: maxRetries + 1,
        delayMs: (n) => Math.min(baseDelayMs * n, maxDelayMs), //線性退避
        shouldRetry: (r) => r.status === 'rejected' && isRetryableError(r.reason, retryStatus),
        onRetry: (r, n, ms) => {
            if (useShowLog) {
                console.warn(`[${label}][Retry ${n}/${maxRetries}] ${maskUrlInText(r.reason.message)} — 等待 ${ms / 1000}s 後重試...`)
            }
        },
    })
        .catch((err) => {
            throw maskErrByUrl(err, url)
        })
}


export { DEFAULT_UA, isRetryableError }
export default fetchWithRetry
