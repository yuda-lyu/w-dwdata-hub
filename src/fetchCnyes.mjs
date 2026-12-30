import get from 'lodash-es/get.js'
import isestr from 'wsemi/src/isestr.mjs'
import delay from 'wsemi/src/delay.mjs'
import getOptReader from 'wsemi/src/getOptReader.mjs'
import fetchWithRetry from './fetchWithRetry.mjs'
import getOptFetch from './getOptFetch.mjs'
import toDatetimeUTC8 from './toDatetimeUTC8.mjs'
import toOneLine from './toOneLine.mjs'


//鉅亨網(Anue)台股新聞列表API
let API_URL = 'https://api.cnyes.com/media/api/v1/newslist/category/tw_stock'


//鉅亨網新聞內容頁網址前綴
let NEWS_URL = 'https://news.cnyes.com/news/id'


//本函數之預設抓取設定
let DFLT = {
    timeout: 30000,
    maxRetries: 10,
    baseDelayMs: 5000,
    maxDelayMs: 30000,
    retryStatus: [403],
    label: 'fetch-cnyes',
}


//預設值
let DEFAULT_PAGE_DELAY_MS = 500
let DEFAULT_TARGET_TOTAL = 100
let DEFAULT_PAGE_LIMIT = 30
let DEFAULT_DAYS_BACK = 10


//正整數鍵之有效範圍
let SPEC_POSITIVE = { use: 'count', min: 1 }
let DESC_POSITIVE = 'an integer from 1 to 4294967295'


/**
 * 抓取鉅亨網台股新聞
 *
 * 逐頁抓取鉅亨網tw_stock分類新聞直至達到targetTotal或無更多資料, 頁間預設間隔500毫秒以降低限流風險;
 * 時間欄位一律轉為UTC+8之'YYYY-MM-DD HH:mm:ss'字串, 單筆publishAt缺漏或異常時該筆time退回空字串並記錄, 不影響其餘新聞
 *
 * @param {Object} [opt={}] 輸入設定物件，預設{}
 * @param {String} [opt.url='https://api.cnyes.com/media/api/v1/newslist/category/tw_stock'] 輸入新聞列表API網址字串，供測試或改指向鏡像時覆寫
 * @param {Integer} [opt.targetTotal=100] 輸入目標新聞則數正整數，預設100
 * @param {Integer} [opt.pageLimit=30] 輸入單頁請求則數正整數，預設30
 * @param {Integer} [opt.daysBack=10] 輸入回溯天數正整數，預設10
 * @param {Integer} [opt.pageDelayMs=500] 輸入頁間延遲毫秒整數，須為0至2147483647(0代表不延遲)，預設500
 * @param {Integer} [opt.timeout=30000] 輸入單次請求逾時毫秒整數，預設30000
 * @param {Integer} [opt.maxRetries=10] 輸入最大重試次數整數，含初始共執行maxRetries+1次，預設10
 * @param {Integer} [opt.baseDelayMs=5000] 輸入重試之線性退避基礎毫秒整數，預設5000
 * @param {Integer} [opt.maxDelayMs=30000] 輸入重試之線性退避上限毫秒整數，預設30000
 * @param {Boolean} [opt.useShowLog=true] 輸入是否顯示過程訊息布林值，預設true
 * @returns {Promise} 回傳Promise，resolve回傳新聞物件陣列，各物件為{time,title,link}，抓取失敗時reject回傳錯誤物件
 * @example
 *
 * import fetchCnyes from './src/fetchCnyes.mjs'
 *
 * let test = async () => {
 *
 *     let rs = await fetchCnyes({ targetTotal: 30 })
 *     console.log(rs.length, rs[0])
 *     // => 30 { time: '2026-08-07 09:02:03', title: '...', link: 'https://news.cnyes.com/news/id/1234567' }
 *
 * }
 * await test()
 *     .catch((err) => {
 *         console.log(err)
 *     })
 *
 */
async function fetchCnyes(opt = {}) {

    //rd, 非一般物件、讀取拋錯、非預期之值皆視為未給而取預設
    let rd = getOptReader('w-dwdata-hub fetchCnyes', opt)

    //url
    let url = rd('url', API_URL, isestr, 'a non-empty string', API_URL)

    //targetTotal, pageLimit, daysBack
    let targetTotal = rd.int('targetTotal', DEFAULT_TARGET_TOTAL, SPEC_POSITIVE, DESC_POSITIVE)
    let pageLimit = rd.int('pageLimit', DEFAULT_PAGE_LIMIT, SPEC_POSITIVE, DESC_POSITIVE)
    let daysBack = rd.int('daysBack', DEFAULT_DAYS_BACK, SPEC_POSITIVE, DESC_POSITIVE)

    //pageDelayMs, 0代表不延遲
    let pageDelayMs = rd.int('pageDelayMs', DEFAULT_PAGE_DELAY_MS, { use: 'timer' }, 'an integer from 0 to 2147483647')

    //optFetch
    let optFetch = getOptFetch(opt, DFLT, 'fetchCnyes')
    let useShowLog = optFetch.useShowLog

    //now, startAt
    let now = Math.floor(Date.now() / 1000)
    let startAt = now - 86400 * daysBack

    if (useShowLog) {
        console.log('Starting to fetch Anue (tw_stock) news...')
    }

    let allItems = []
    let page = 1
    while (allItems.length < targetTotal) {

        //qs
        let qs = new URLSearchParams({
            page: String(page),
            limit: String(pageLimit),
            isCategoryHeadline: '1',
            startAt: String(startAt),
            endAt: String(now),
        })

        //data
        let data = await fetchWithRetry(`${url}?${qs.toString()}`, optFetch)

        //items
        let items = get(data, 'items.data')
        if (!Array.isArray(items)) {
            throw new Error('鉅亨網回應缺少 items.data 陣列，可能 API 格式變更')
        }
        if (items.length === 0) {
            if (useShowLog) {
                console.log('No more items found.')
            }
            break
        }

        for (let item of items) {
            allItems.push(item)
        }
        if (useShowLog) {
            console.log(`Page ${page}: Fetched ${items.length} items. Total so far: ${allItems.length}`)
        }
        page++

        //已達目標筆數者不再等待
        if (allItems.length < targetTotal) {
            await delay(pageDelayMs)
        }

    }

    //finalItems
    let finalItems = allItems.slice(0, targetTotal)
    if (useShowLog) {
        console.log(`Total items collected: ${finalItems.length}`)
    }

    return finalItems.map((item) => {

        //time, 單筆publishAt缺漏或異常時退回空字串並記錄, 保留title與link避免拖垮其餘正常新聞
        let time = toDatetimeUTC8(get(item, 'publishAt', 0))
        if (time === '' && useShowLog) {
            console.warn(`[fetch-cnyes] 時間格式化失敗(newsId=${get(item, 'newsId', '')}, publishAt=${get(item, 'publishAt', '')}) — 該筆time退回空字串`)
        }

        return {
            time,
            title: toOneLine(String(get(item, 'title', '') || '')),
            link: `${NEWS_URL}/${get(item, 'newsId', '')}`,
        }
    })
}


export default fetchCnyes
