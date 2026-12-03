import isestr from 'wsemi/src/isestr.mjs'
import isday from 'wsemi/src/isday.mjs'


/**
 * 判斷是否為合法之YYYYMMDD日期字串
 *
 * 除檢核8碼數字格式外, 另檢核日曆合法性, 例如20260230雖為8碼數字但該日不存在;
 * 日曆合法性交由wsemi之isday判定(插入分隔字元後), 年份0000~9999皆依格里曆, 不受執行環境時區影響
 *
 * @param {String} dateStr 輸入日期字串
 * @returns {Boolean} 回傳是否為合法YYYYMMDD日期字串之布林值
 * @example
 *
 * import isYmd from './src/isYmd.mjs'
 *
 * console.log(isYmd('20260807'), isYmd('20260230'), isYmd('2026-08-07'), isYmd(20260807))
 * // => true false false false
 *
 */
function isYmd(dateStr) {

    //check
    if (!isestr(dateStr)) {
        return false
    }
    if (!/^\d{8}$/.test(dateStr)) {
        return false
    }

    //day, 轉為isday所需之'YYYY-MM-DD'寫法以檢核日曆合法性
    let day = `${dateStr.slice(0, 4)}-${dateStr.slice(4, 6)}-${dateStr.slice(6, 8)}`

    return isday(day)
}


export default isYmd
