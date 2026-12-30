import get from 'lodash-es/get.js'
import isstr from 'wsemi/src/isstr.mjs'
import isestr from 'wsemi/src/isestr.mjs'
import getOptReader from 'wsemi/src/getOptReader.mjs'
import fetchWithRetry from './fetchWithRetry.mjs'
import getOptFetch from './getOptFetch.mjs'
import isYmd from './isYmd.mjs'
import toRocDate from './toRocDate.mjs'
import maskUrl from './maskUrl.mjs'


//證交所網站根網址
let BASE_URL = 'https://www.twse.com.tw'


//本函數之預設抓取設定
let DFLT = {
    timeout: 10000,
    maxRetries: 10,
    baseDelayMs: 5000,
    maxDelayMs: 30000,
    label: 'fetch-twse-stock',
}


/**
 * 抓取證交所(TWSE)上市股價
 *
 * 指定stockCode時走STOCK_DAY取個股日成交資訊(該API回傳整月資料, 本函數過濾為指定日單筆);
 * 未指定或指定為'all'時走MI_INDEX取全市場收盤資料
 *
 * @param {String} dateStr 輸入日期YYYYMMDD字串
 * @param {String} [stockCode] 輸入股票代號字串，須為1至10個英數字，例如'2330'，省略(undefined、null)或給'all'(不分大小寫)表示全市場；其餘值reject訊息'invalid stockCode: must be a stock code of 1 to 10 letters or digits, or all'
 * @param {Object} [opt={}] 輸入設定物件，預設{}
 * @param {String} [opt.baseUrl='https://www.twse.com.tw'] 輸入證交所根網址字串，供測試或改指向鏡像時覆寫
 * @param {Integer} [opt.timeout=10000] 輸入單次請求逾時毫秒整數，預設10000
 * @param {Integer} [opt.maxRetries=10] 輸入最大重試次數整數，含初始共執行maxRetries+1次，預設10
 * @param {Integer} [opt.baseDelayMs=5000] 輸入重試之線性退避基礎毫秒整數，預設5000
 * @param {Integer} [opt.maxDelayMs=30000] 輸入重試之線性退避上限毫秒整數，預設30000
 * @param {Boolean} [opt.useShowLog=true] 輸入是否顯示過程訊息布林值，預設true
 * @returns {Promise} 回傳Promise，resolve回傳證交所API原始資料物件，單一股票者內含fields與data等欄位，全市場者內含tables陣列，日期無效、API回傳非OK、缺少data或tables陣列、或指定日無交易資料時reject回傳錯誤物件
 * @example
 *
 * import fetchTwseStock from './src/fetchTwseStock.mjs'
 *
 * let test = async () => {
 *
 *     let r = await fetchTwseStock('20260807', '2330')
 *     console.log(r.stat, r.data.length)
 *     // => 'OK' 1
 *
 * }
 * await test()
 *     .catch((err) => {
 *         console.log(err)
 *     })
 *
 */
async function fetchTwseStock(dateStr, stockCode, opt = {}) {

    //check, 函數入口驗日期, 令程式化呼叫不繞過CLI之檢核
    if (!isYmd(dateStr)) {
        throw new Error('invalid dateStr: must be a date string YYYYMMDD')
    }

    //isSingleStock, 股票代號決定抓取範圍並併入網址, 給了而無效即拋錯
    let isAll = stockCode === undefined || stockCode === null || (isestr(stockCode) && stockCode.toLowerCase() === 'all')
    if (!isAll && !(isstr(stockCode) && /^[0-9A-Za-z]{1,10}$/.test(stockCode))) {
        throw new Error('invalid stockCode: must be a stock code of 1 to 10 letters or digits, or all')
    }
    let isSingleStock = !isAll
    let stockNo = isSingleStock ? stockCode : 'ALLBUT0999'

    //baseUrl
    let rd = getOptReader('w-dwdata-hub fetchTwseStock', opt)
    let baseUrl = rd('baseUrl', BASE_URL, isestr, 'a non-empty string', BASE_URL).replace(/\/+$/, '')

    //optFetch
    let optFetch = getOptFetch(opt, DFLT, 'fetchTwseStock')
    let useShowLog = optFetch.useShowLog

    //url
    let url = ''
    if (isSingleStock) {
        url = `${baseUrl}/exchangeReport/STOCK_DAY?response=json&date=${dateStr}&stockNo=${stockNo}`
    }
    else {
        url = `${baseUrl}/exchangeReport/MI_INDEX?response=json&date=${dateStr}&type=ALLBUT0999`
    }

    if (useShowLog) {
        console.log(`Fetching TWSE data: ${dateStr}`)
        console.log(`Target: ${isSingleStock ? '1 stock(s)' : 'All Market'}`)
        console.log(`URL: ${maskUrl(url)}`)
    }

    //data
    let data = await fetchWithRetry(url, optFetch)

    //check
    if (get(data, 'stat') !== 'OK') {
        throw new Error(`TWSE API returned: ${get(data, 'stat')}`)
    }

    //check, stat為OK而缺主要資料陣列者(如格式變更)不視為成功: 單一股票為data, 全市場為tables
    if (isSingleStock && !Array.isArray(data.data)) {
        throw new Error('TWSE 個股資料缺少 data 陣列，可能 API 格式變更')
    }
    if (!isSingleStock && !Array.isArray(data.tables)) {
        throw new Error('TWSE 全市場資料缺少 tables 陣列，可能 API 格式變更')
    }

    //STOCK_DAY回傳整月資料, 呼叫者既已指定單一日期則過濾為該日單筆
    //保留原欄位結構(fields/data/title等), 僅替換data為篩選後陣列
    if (isSingleStock) {
        if (!data.data.every((row) => Array.isArray(row))) {
            throw new Error('TWSE 個股資料含非陣列之列，可能 API 格式變更')
        }
        let rocDate = toRocDate(dateStr)
        let filtered = data.data.filter((row) => row[0] === rocDate)
        data.data = filtered
        if (filtered.length === 0) {
            //整月有資料但指定日無 → 當日停盤、假日或未開市
            throw new Error('TWSE 個股於該日無交易資料（可能為假日或停盤）')
        }
    }

    return data
}


export default fetchTwseStock
