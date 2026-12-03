import ot from 'dayjs'
import utc from 'dayjs/plugin/utc.js'
import isestr from 'wsemi/src/isestr.mjs'


//utc外掛, 以UTC模式解析與輸出: UTC模式之欄位取值與加減不經執行環境時區(含日光節約時間)
ot.extend(utc)


//台灣時區偏移小時數, 台灣自1980年起無日光節約時間, 故固定為UTC+8
let TZ_OFFSET_HOUR = 8


//輸出格式
let FORMAT = 'YYYY-MM-DD HH:mm:ss'


//無時間部分之日期字串(如'2024'、'20260807'、'2026-08-07'), 即不含'T'與':'者
let REG_DATE_ONLY = /^[^T:]*$/


//未帶時區之寫法(整串比對)。命中者視作台北牆鐘時間, 其餘寫法交原生解析; 以白名單判定, 因時區標示之寫法無法窮舉, 漏認即算錯
//①數字寫法之日期與時間(如'2024'、'20260807'、'2026-08-07'、'2026/08/07 09:00'、'2026-08-07T09:00:00.123'), 皆為dayjs自行解析之形式
let REG_WALL_NUM = /^\d{4}(?:[-/]?\d{1,2}(?:[-/]?\d{1,2}(?:[T\s]*\d{1,2}(?::\d{1,2}|\d{2}){0,2}(?:[.:]\d+)?)?)?)?$/i
//②'.'分隔之日期、數字日期加AM/PM, 與英文月名寫法(如'2026.08.07'、'2026-08-07 9:02 PM'、'Fri, 07 Aug 2026 09:00:00'、'August 7, 2026'), 可接時刻
let REG_WALL_TXT = /^(?:\d{4}[./-]\d{1,2}[./-]\d{1,2}|(?:(?:sun|mon|tue|wed|thu|fri|sat)[a-z]*\.?,?\s+)?(?:\d{1,2}[\s-]+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?[\s-]+\d{4}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2},?\s+\d{4}))(?:,?\s+\d{1,2}:\d{1,2}(?::\d{1,2}(?:\.\d+)?)?(?:\s*[ap]\.?m\.?)?)?$/i


//parseWall, 取得未帶時區字串所寫之年月日時分秒(以UTC模式承載, 不經執行環境時區), 無法解析時回傳null
function parseWall(value, text) {

    //去除註記後可解析不代表原字串可解析(如ISO寫法附括號註記), 原字串無法解析者維持回''
    if (text !== value.trim() && !ot(value.trim()).isValid()) {
        return null
    }

    if (REG_WALL_NUM.test(text)) {
        return ot.utc(text)
    }

    //交原生解析, 指定為UTC使欄位即所寫
    return ot.utc(`${text} UTC`)
}


/**
 * 時間轉UTC+8之日期時間字串
 *
 * 可接受ISO時間字串、RFC822時間字串、純日期字串、unix秒數(Number, 非毫秒)或Date物件,
 * 一律輸出台灣時間'YYYY-MM-DD HH:mm:ss', 且不受執行環境時區影響。
 *
 * 依輸入是否帶時區分兩類處理：
 * 帶時區之時間字串('Z'、±時差、GMT、UTC等)、unix秒數與Date代表絕對時點, 換算為UTC+8之當地時刻;
 * 未帶時區之日期或時間字串視作台北(UTC+8)之牆鐘時間, 輸出所寫之年月日時分秒(無時間部分者為當日00:00:00),
 * 適用之寫法為: 數字寫法(如'2026-08-07'、'2026-08-07 09:00:00'、'20260807T090000'、'2026.08.07'、'2026-08-07 9:02 PM')、
 * 英文月名寫法(如'Fri, 07 Aug 2026 09:00:00'、'August 7, 2026 9:02 PM'), 結尾之括號註記不計。
 *
 * 已知限制: 上述寫法以外而未帶時區者交原生解析, 結果可能依執行環境時區而異;
 * 來源若以未帶時區之字串表示UTC時刻, 輸出會比正確之台北時間少8小時。
 *
 * @param {String|Number|Date} value 輸入ISO或RFC822時間字串、純日期字串、unix秒數或Date物件
 * @returns {String} 回傳UTC+8之日期時間字串，格式為'YYYY-MM-DD HH:mm:ss'，輸入為空或無法解析時回傳''
 * @example
 *
 * import toDatetimeUTC8 from './src/toDatetimeUTC8.mjs'
 *
 * console.log(toDatetimeUTC8('2026-08-07T01:02:03Z'))
 * // => '2026-08-07 09:02:03'
 *
 * console.log(toDatetimeUTC8(1786000000))
 * // => '2026-08-06 15:06:40'
 *
 * console.log(toDatetimeUTC8('2024'), toDatetimeUTC8('20260807'))
 * // => '2024-01-01 00:00:00' '2026-08-07 00:00:00'
 *
 * console.log(toDatetimeUTC8('2026-08-07 09:00:00'), toDatetimeUTC8('Fri, 07 Aug 2026 09:00:00'))
 * // => '2026-08-07 09:00:00' '2026-08-07 09:00:00'
 *
 * console.log(toDatetimeUTC8('abc'), toDatetimeUTC8(''), toDatetimeUTC8(null))
 * // => '' '' ''
 *
 */
function toDatetimeUTC8(value) {

    let dt = null

    //isWall, 為true時dt即所寫之台北牆鐘時間, 直接輸出不做時區換算
    let isWall = false

    //Number型別一律視為unix秒數, dayjs之ot(number)為毫秒故須改用ot.unix
    //型別分派不可用wsemi之isnum, 其對數值字串亦回true, 會使'2024'、'20260807'等日期字串
    //被誤當unix秒數而解成1970年
    if (typeof value === 'number') {
        if (value === 0) {
            return ''
        }
        dt = ot.unix(value)
    }
    else if (value instanceof Date) {
        dt = ot(value)
    }
    else if (isestr(value)) {
        //text, 去除結尾之括號註記(解析時本即忽略, 如'(台北標準時間)')與前後空白
        let text = value.replace(/(?:\s*\([^()]*\))+\s*$/, '').trim()
        if (REG_WALL_NUM.test(text) || REG_WALL_TXT.test(text)) {
            isWall = true
            dt = parseWall(value, text)
        }
        else {
            //其餘寫法交原生解析: 有時刻部分者為絕對時點; 無時刻部分者輸出解析所得之本機欄位
            isWall = REG_DATE_ONLY.test(value)
            dt = ot(value)
        }
    }
    else {
        return ''
    }

    //check
    if (dt === null || !dt.isValid()) {
        return ''
    }

    if (isWall) {
        return dt.format(FORMAT)
    }

    //絕對時點: 轉UTC模式後加固定偏移; 不用utcOffset(8), 其經本機時間加減, 跨本機之日光節約時間轉換時差1小時(可致日期錯誤)
    let dtTw = dt.utc().add(TZ_OFFSET_HOUR, 'hour')

    //check, 加偏移後可能超出Date可表示範圍
    if (!dtTw.isValid()) {
        return ''
    }

    return dtTw.format(FORMAT)
}


export default toDatetimeUTC8
