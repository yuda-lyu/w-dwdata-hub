import buildTagRe from './buildTagRe.mjs'
import decodeEntities from './decodeEntities.mjs'
import toOneLine from './toOneLine.mjs'


/**
 * 由HTML抽出title標籤內容
 *
 * title標籤可帶屬性或空白，大小寫不分；內容經實體解碼並整理為單行(折行收為一個空白，去首尾空白)
 *
 * @param {String} html 輸入HTML字串
 * @returns {String|null} 回傳標題字串，無title標籤時回傳null
 * @example
 *
 * import extractTitle from './src/extractTitle.mjs'
 *
 * console.log(extractTitle('<title data-rh="true"> A &amp; B </title>'))
 * // => A & B
 *
 */
function extractTitle(html) {
    let m = html.match(buildTagRe('title', '([\\s\\S]*?)', 'i'))
    return m ? toOneLine(decodeEntities(m[1])) : null
}


export default extractTitle
