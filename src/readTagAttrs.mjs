//單一屬性: 名稱, 其後可接等號與值(雙引號、單引號或不加引號)
let RE_ATTR = /[\s/]*(=?[^\s/>=]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]*)))?/y


/**
 * 讀取開始標籤之屬性
 *
 * 逐一讀至標籤結尾之'>', 屬性值內之'>'與形如屬性之文字(如網址查詢參數)不誤認; 屬性值不解碼實體
 *
 * @param {String} html 輸入HTML字串
 * @param {Integer} pos 輸入標籤名稱之後之位置整數
 * @returns {Object} 回傳物件{attrs,end}，attrs為依序之{name,value}陣列，name為小寫，未給值者value為''；end為標籤結尾'>'之次一位置，無'>'者為-1
 * @example
 *
 * import readTagAttrs from './src/readTagAttrs.mjs'
 *
 * console.log(readTagAttrs(`<a href='x?a=1' target=_blank>t</a>`, 2))
 * // => { attrs: [ { name: 'href', value: 'x?a=1' }, { name: 'target', value: '_blank' } ], end: 30 }
 *
 */
function readTagAttrs(html, pos) {
    let attrs = []
    let end = pos
    while (end < html.length) {
        RE_ATTR.lastIndex = end
        let m = RE_ATTR.exec(html)
        end = RE_ATTR.lastIndex
        if (m[1] !== '') {
            attrs.push({ name: m[1].toLowerCase(), value: m[2] || m[3] || m[4] || '' })
        }
        if (html[end] === '>') {
            return { attrs, end: end + 1 }
        }
    }
    return { attrs, end: -1 }
}


export default readTagAttrs
