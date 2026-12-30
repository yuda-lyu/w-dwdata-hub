//標題與站名間之分隔符
let RE_SEP = /[_\-|｜\s]/


/**
 * 去除標題結尾之站名
 *
 * 站名之前須有分隔符('_'、'-'、'|'、'｜'或空白)才去除, 分隔符一併去除;
 * 無分隔符者(如'关于爱思想')站名屬標題本文, 標題只有站名者亦同, 皆維持原文
 *
 * @param {String} title 輸入標題字串，須已去除首尾空白
 * @param {Array} names 輸入站名字串陣列，例如簡體與繁體兩種寫法
 * @returns {String} 回傳去除站名後之標題字串
 * @example
 *
 * import stripSiteName from './src/stripSiteName.mjs'
 *
 * console.log(stripSiteName('葛兆光：禅宗与中国文化_爱思想', ['爱思想', '愛思想']))
 * // => '葛兆光：禅宗与中国文化'
 *
 * console.log(stripSiteName('关于爱思想', ['爱思想', '愛思想']))
 * // => '关于爱思想'
 *
 */
function stripSiteName(title, names) {

    //name
    let name = names.find((v) => title.endsWith(v))
    if (name === undefined) {
        return title
    }

    //end, 由站名往前略過分隔符
    let head = title.slice(0, title.length - name.length)
    let end = head.length
    while (end > 0 && RE_SEP.test(head[end - 1])) {
        end--
    }

    //無分隔符, 或分隔符之前沒有其他文字者維持原文
    if (end === head.length || end === 0) {
        return title
    }

    return head.slice(0, end)
}


export default stripSiteName
