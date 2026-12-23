/**
 * 產生比對HTML標籤<name ...>內容</name>之正則表達式
 *
 * 標籤名後可有空白與屬性(如<title data-rh="true">)，不誤中名稱相近之標籤(如<titlebar>)；結尾標籤名後可有空白
 *
 * @param {String} name 輸入標籤名稱字串，須為程式常數
 * @param {String} inner 輸入標籤內容之正則樣式字串，須為程式常數
 * @param {String} [flags=''] 輸入正則旗標字串，預設''
 * @returns {RegExp} 回傳正則表達式
 * @example
 *
 * import buildTagRe from './src/buildTagRe.mjs'
 *
 * console.log('<h3 class="x">abc</h3>'.match(buildTagRe('h3', '([a-z]+)'))[1])
 * // => abc
 *
 */
function buildTagRe(name, inner, flags = '') {
    return new RegExp(`<${name}(?:\\s[^>]*)?>${inner}<\\/${name}\\s*>`, flags)
}


export default buildTagRe
