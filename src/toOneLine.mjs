/**
 * 將字串整理為單行
 *
 * 供HTML與XML來源之標題、名稱與日期時間等單行欄位使用: 原始碼內之折行不屬內容,
 * 故含換行之連續空白(含縮排)收為一個半形空白, 並去除首尾空白; 不含換行之空白保留原樣
 *
 * @param {String} str 輸入字串
 * @returns {String} 回傳單行字串
 * @example
 *
 * import toOneLine from './src/toOneLine.mjs'
 *
 * console.log(toOneLine('\n  甲\n    乙  丙\n'))
 * // => '甲 乙  丙'
 *
 */
function toOneLine(str) {
    return str.replace(/\s+/g, (m) => (/[\n\r\u2028\u2029]/.test(m) ? ' ' : m)).trim()
}


export default toOneLine
