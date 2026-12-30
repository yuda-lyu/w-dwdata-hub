import readTagAttrs from './readTagAttrs.mjs'


/**
 * 將開始標籤屬性值內之'>'改為實體'&gt;'
 *
 * 供以'>'為標籤結尾之正則式使用: 屬性值內之'>'(如圖片之替代文字)為合法寫法, 未先處理者標籤會提早結束而使屬性之後半成為內文;
 * 標籤以外之文字不變; 標籤至文末仍未結束者, 其後不再有標籤, 故自該處起保留原樣
 *
 * @param {String} html 輸入HTML字串
 * @returns {String} 回傳處理後之HTML字串
 * @example
 *
 * import escapeTagGt from './src/escapeTagGt.mjs'
 *
 * console.log(escapeTagGt('<img alt="a>b" src="c.png">1>0'))
 * // => '<img alt="a&gt;b" src="c.png">1>0'
 *
 */
function escapeTagGt(html) {
    let r = ''
    let pos = 0
    for (let m of html.matchAll(/<[a-z][^\s/>]*/gi)) {
        if (m.index < pos) {
            continue
        }
        let { end } = readTagAttrs(html, m.index + m[0].length)
        if (end === -1) {
            break
        }
        r += html.slice(pos, m.index) + html.slice(m.index, end - 1).replace(/>/g, '&gt;')
        pos = end - 1
    }
    return r + html.slice(pos)
}


export default escapeTagGt
