import * as cheerio from 'cheerio'
import isfun from 'wsemi/src/isfun.mjs'
import isestr from 'wsemi/src/isestr.mjs'
import delay from 'wsemi/src/delay.mjs'
import getOptReader from 'wsemi/src/getOptReader.mjs'
import strOneline from 'wsemi/src/strOneline.mjs'
import fetchWithRetry from './fetchWithRetry.mjs'
import getOptFetch from './getOptFetch.mjs'
import toOneLine from './toOneLine.mjs'
import { maskUrlInText, maskErrByUrl } from './maskUrl.mjs'


//MoneyDJ台股新聞(MB06)列表頁, 頁碼接於index1之後
let BASE_URL = 'https://www.moneydj.com/kmdj/news/newsreallist.aspx?a=mb06&index1='


//本函數之預設抓取設定
let DFLT = {
    responseType: 'text',
    timeout: 30000,
    maxRetries: 10,
    baseDelayMs: 5000,
    maxDelayMs: 30000,
    retryStatus: [403],
    label: 'fetch-moneydj',
}


//預設抓取頁數
let DEFAULT_TOTAL_PAGES = 50


//頁間隨機延遲之下限與變動範圍毫秒
let PAGE_DELAY_MIN_MS = 1000
let PAGE_DELAY_RANGE_MS = 2000


//列表頁時間欄位格式, 例如'08/07 09:02'、'09:02'、'昨 09:02'
let REG_TIME = /^(\d{2}\/\d{2}\s+\d{2}:\d{2}|\d{2}:\d{2}|昨\s*\d{2}:\d{2})$/


/**
 * 抓取MoneyDJ台股新聞
 *
 * 逐頁抓取MoneyDJ台股新聞(MB06)列表, 頁間隨機延遲1至3秒以降低被封鎖風險;
 * 單頁抓取失敗(重試耗盡)時記錄並跳過該頁, 不中斷整體抓取, 缺了哪些頁可由opt.onPageFail得知; 全部頁面皆0筆時拋出錯誤
 *
 * @param {Object} [opt={}] 輸入設定物件，預設{}
 * @param {String} [opt.baseUrl='https://www.moneydj.com/kmdj/news/newsreallist.aspx?a=mb06&index1='] 輸入列表頁網址前綴字串，頁碼會直接串接於後，供測試或改指向鏡像時覆寫
 * @param {Integer} [opt.totalPages=50] 輸入要抓取的頁數正整數，預設50
 * @param {Integer} [opt.timeout=30000] 輸入單次請求逾時毫秒整數，預設30000
 * @param {Integer} [opt.maxRetries=10] 輸入每頁最大重試次數整數，含初始共執行maxRetries+1次，預設10
 * @param {Integer} [opt.baseDelayMs=5000] 輸入重試基礎延遲毫秒整數，預設5000
 * @param {Integer} [opt.maxDelayMs=30000] 輸入重試最大延遲毫秒整數，預設30000
 * @param {Integer} [opt.pageDelayMs] 輸入頁間延遲毫秒整數，須為0至2147483647(0代表不延遲)，未給或無效時採隨機1000至3000毫秒
 * @param {Function} [opt.onPageDone] 輸入每頁完成時之回呼函數，傳入(pageIndex,itemCount,totalPages)，回傳Promise者等待其完成才續抓；拋錯或回傳之Promise被拒時整個呼叫以該錯誤reject
 * @param {Function} [opt.onPageFail] 輸入單頁抓取失敗(重試耗盡)而被跳過時之回呼函數，傳入(pageIndex,err)，等待與拋錯之處置同onPageDone；未給時只跳過該頁
 * @param {Boolean} [opt.useShowLog=true] 輸入是否顯示過程訊息布林值，預設true
 * @returns {Promise} 回傳Promise，resolve回傳新聞物件陣列，各物件為{time,title,link}，抓取到0筆時reject回傳錯誤物件
 * @example
 *
 * import fetchMoneydj from './src/fetchMoneydj.mjs'
 *
 * let test = async () => {
 *
 *     let rs = await fetchMoneydj({ totalPages: 2 })
 *     console.log(rs.length, rs[0])
 *     // => 60 { time: '08/07 09:02', title: '...', link: 'https://www.moneydj.com/kmdj/news/...' }
 *
 * }
 * await test()
 *     .catch((err) => {
 *         console.log(err)
 *     })
 *
 */
async function fetchMoneydj(opt = {}) {

    //rd, 非一般物件、讀取拋錯、非預期之值皆視為未給而取預設
    let rd = getOptReader('w-dwdata-hub fetchMoneydj', opt)

    //baseUrl
    let baseUrl = rd('baseUrl', BASE_URL, isestr, 'a non-empty string', BASE_URL)

    //totalPages
    let totalPages = rd.int('totalPages', DEFAULT_TOTAL_PAGES, { use: 'count', min: 1 }, 'an integer from 1 to 4294967295')

    //onPageDone, onPageFail, 回呼拋錯或其回傳之Promise被拒者整個呼叫reject
    let onPageDone = rd('onPageDone', null, isfun, 'a function', 'null')
    let onPageFail = rd('onPageFail', null, isfun, 'a function', 'null')

    //optFetch
    let optFetch = getOptFetch(opt, DFLT, 'fetchMoneydj')
    let useShowLog = optFetch.useShowLog

    //pageDelayMs, 固定頁間延遲毫秒, 0代表不延遲, 未給或無效時採隨機延遲
    let pageDelayMs = rd.int('pageDelayMs', null, { use: 'timer' }, 'an integer from 0 to 2147483647')

    //domain, 由列表頁網址推得, 供補齊相對路徑連結; 無法解析者於此拋錯(錯誤物件帶完整網址), 移除憑證後才拋
    let domain = ''
    try {
        domain = new URL(baseUrl).origin
    }
    catch (err) {
        throw maskErrByUrl(err, baseUrl)
    }

    //fetchPage
    let fetchPage = async (pageIndex) => {

        //html, MoneyDJ已確認使用UTF-8編碼(多次實測結果正確), 無需Big5解碼
        let html = await fetchWithRetry(`${baseUrl}${pageIndex}`, { ...optFetch, label: `${DFLT.label} Page ${pageIndex}` })

        //$
        let $ = cheerio.load(html)

        //newsItems
        let newsItems = []
        $('tr').each((i, el) => {

            let $row = $(el)
            let timeText = $row.find('td').eq(0).text().trim()
            let $link = $row.find('td').eq(1).find('a')

            if (timeText && REG_TIME.test(timeText) && $link.length > 0) {
                let title = toOneLine($link.attr('title') || $link.text())
                let linkRel = $link.attr('href')
                if (linkRel) {
                    let link = linkRel.startsWith('http') ? linkRel : domain + linkRel
                    //time, 日期與時間之間固定一個空白
                    newsItems.push({ time: strOneline(timeText), title, link })
                }
            }

        })

        return newsItems
    }

    let allNewsItems = []
    for (let i = 1; i <= totalPages; i++) {

        //items, 單頁失敗記錄並跳過, 不中斷整體抓取
        let items = null
        try {
            items = await fetchPage(i)
        }
        catch (err) {
            if (useShowLog) {
                console.warn(`[Page ${i}] 抓取失敗，已跳過：${maskUrlInText(err.message)}`)
            }
            if (onPageFail !== null) {
                await onPageFail(i, err)
            }
            continue
        }
        for (let item of items) {
            allNewsItems.push(item)
        }

        if (onPageDone !== null) {
            await onPageDone(i, items.length, totalPages)
        }

        //頁間延遲, 未指定pageDelayMs時採隨機1至3秒以降低被封鎖風險
        if (i < totalPages) {
            await delay(pageDelayMs === null ? Math.floor(Math.random() * PAGE_DELAY_RANGE_MS) + PAGE_DELAY_MIN_MS : pageDelayMs)
        }

    }

    //check, 0筆代表版型改變或selector失效
    if (allNewsItems.length === 0) {
        throw new Error('抓取到 0 筆新聞，可能是頁面結構改變或 selector 失效，請確認 MoneyDJ 頁面是否正常。')
    }

    return allNewsItems
}


export default fetchMoneydj
