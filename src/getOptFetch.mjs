import isbol from 'wsemi/src/isbol.mjs'
import isobj from 'wsemi/src/isobj.mjs'
import isestr from 'wsemi/src/isestr.mjs'
import isearr from 'wsemi/src/isearr.mjs'
import getOptReader from 'wsemi/src/getOptReader.mjs'


//各抓取函數共用之預設值
let DEFAULT_TIMEOUT_MS = 30000
let DEFAULT_MAX_RETRIES = 10
let DEFAULT_BASE_DELAY_MS = 5000
let DEFAULT_MAX_DELAY_MS = 30000


//整數鍵之有效範圍: 計時毫秒為1~2147483647(超出即溢位), 次數為0~4294967295
let SPEC_TIMER = { use: 'timer', min: 1 }
let SPEC_COUNT = { use: 'count' }
let DESC_TIMER = 'an integer from 1 to 2147483647'
let DESC_COUNT = 'an integer from 0 to 4294967295'


/**
 * 正規化抓取設定
 *
 * 各抓取函數之timeout、maxRetries、baseDelayMs、maxDelayMs與showLog皆可由呼叫端覆寫,
 * 未給或無效者取該函數之預設值, 再未給或無效者取全域預設值;
 * opt須為一般物件且只讀自有屬性; timeout、baseDelayMs、maxDelayMs須為1至2147483647之整數或其十進位字串, maxRetries須為0至4294967295;
 * responseType、encoding、headers、retryStatus與label屬各函數固有特性, 僅由dflt指定不開放覆寫
 *
 * @param {Object} [opt={}] 輸入呼叫端設定物件，預設{}
 * @param {Object} [dflt={}] 輸入各抓取函數之預設值物件，預設{}
 * @param {String} [fn='getOptFetch'] 輸入使用端所呼叫之函數名稱字串，供opt.debug為true時之警告指名，預設'getOptFetch'
 * @returns {Object} 回傳可直接傳入fetchWithRetry之設定物件，另含showLog供呼叫端判斷是否輸出過程訊息
 * @example
 *
 * import getOptFetch from './src/getOptFetch.mjs'
 *
 * console.log(getOptFetch({ maxRetries: 2 }, { timeout: 15000, label: 'abc' }))
 * // => { timeout: 15000, maxRetries: 2, baseDelayMs: 5000, maxDelayMs: 30000, useShowLog: true, label: 'abc' }
 *
 */
function getOptFetch(opt = {}, dflt = {}, fn = 'getOptFetch') {

    //rdOpt讀呼叫端設定, rdDflt讀各函數之預設值; 警告以使用端所呼叫之函數為名, 每函數每鍵各警告一次
    let rdOpt = getOptReader(`w-dwdata-hub ${fn}`, opt)
    let rdDflt = getOptReader(`w-dwdata-hub ${fn}`, dflt)

    //pickInt, 依opt、dflt、全域預設之順序取整數鍵
    let pickInt = (key, spec, desc, fallback) => {
        return rdOpt.int(key, rdDflt.int(key, fallback, spec, desc), spec, desc)
    }

    //useShowLog
    let useShowLog = rdOpt('useShowLog', rdDflt('useShowLog', true, isbol, 'a boolean', 'true'), isbol, 'a boolean', 'true')

    let r = {
        timeout: pickInt('timeout', SPEC_TIMER, DESC_TIMER, DEFAULT_TIMEOUT_MS),
        maxRetries: pickInt('maxRetries', SPEC_COUNT, DESC_COUNT, DEFAULT_MAX_RETRIES),
        baseDelayMs: pickInt('baseDelayMs', SPEC_TIMER, DESC_TIMER, DEFAULT_BASE_DELAY_MS),
        maxDelayMs: pickInt('maxDelayMs', SPEC_TIMER, DESC_TIMER, DEFAULT_MAX_DELAY_MS),
        useShowLog,
    }

    //各函數固有特性, 不開放呼叫端覆寫
    let own = [
        ['responseType', isestr],
        ['encoding', isestr],
        ['headers', isobj],
        ['retryStatus', isearr],
        ['label', isestr],
    ]
    for (let [key, check] of own) {
        let v = rdDflt(key, null, check, 'a valid value', 'none')
        if (v !== null) {
            r[key] = v
        }
    }

    return r
}


export default getOptFetch
