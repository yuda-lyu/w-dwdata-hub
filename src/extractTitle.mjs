import getHtmlTitleText from 'w-fetch-web/src/getHtmlTitleText.mjs'


/**
 * 由HTML抽出title標籤內容
 *
 * 委派w-fetch-web之getHtmlTitleText: 取註解、script、style、svg以外之第一個title標籤，標籤可帶屬性或空白、大小寫不分；
 * 實體還原為原字元，連續空白(含換行、全形空格與不換行空格)收成一個半形空白並去首尾空白
 *
 * @param {String} html 輸入HTML字串
 * @returns {String|null} 回傳標題字串，無title標籤或標題為空時回傳null
 * @example
 *
 * import extractTitle from './src/extractTitle.mjs'
 *
 * console.log(extractTitle('<!-- <title>舊</title> --><title data-rh="true"> A &amp; B </title>'))
 * // => A & B
 *
 */
function extractTitle(html) {
    return getHtmlTitleText(html) || null
}


export default extractTitle
