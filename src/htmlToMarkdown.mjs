import isbol from 'wsemi/src/isbol.mjs'
import isstr from 'wsemi/src/isstr.mjs'
import getOptReader from 'wsemi/src/getOptReader.mjs'
import decodeEntities from './decodeEntities.mjs'
import escapeTagGt from './escapeTagGt.mjs'
import readTagAttrs from './readTagAttrs.mjs'


//粗體標籤內只有空白、換行與容器標籤者, 視為沒有內容之粗體
let RE_EMPTY_BOLD = /<(strong|b)(?:\s[^>]*)?>((?:\s|&nbsp;|<br\s*\/?>|<\/?(?:span|font|u|em|i|p|div)(?:\s[^>]*)?>)*)<\/\1>/gi


//沒有內容之清單項目
let RE_EMPTY_ITEM = /<li(?:\s[^>]*)?>(?:\s|&nbsp;|<br\s*\/?>|<\/?(?:span|font|u|em|i|p|div|strong|b)(?:\s[^>]*)?>)*<\/li>\s*/gi


//pickAttr, 取名稱以name結尾之最後一個有值屬性(延遲載入之圖片以data-src給網址), 無者回''
let pickAttr = (attrs, name) => {
    let r = attrs.filter((v) => v.name.endsWith(name) && v.value !== '')
    return r.length > 0 ? r[r.length - 1].value : ''
}


/**
 * 逐一以函數之回傳值取代指定名稱之標籤
 *
 * 標籤至文末仍未結束者, 其後不再有標籤, 故自該處起保留原樣
 *
 * @param {String} html 輸入HTML字串
 * @param {RegExp} re 輸入比對標籤開頭與名稱之正則式，須帶g與i旗標
 * @param {Function} fn 輸入取代函數(attrs,end)，attrs為屬性陣列，end為開始標籤之次一位置，回傳{text,end}代表以text取代至end為止，回傳null代表保留原樣
 * @returns {String} 回傳取代後字串
 */
function replaceTags(html, re, fn) {
    let r = ''
    let pos = 0
    for (let m of html.matchAll(re)) {
        if (m.index < pos) {
            continue
        }
        let { attrs, end } = readTagAttrs(html, m.index + m[0].length)
        if (end === -1) {
            break
        }
        let t = fn(attrs, end)
        if (t !== null) {
            r += html.slice(pos, m.index) + t.text
            pos = t.end
        }
    }
    return r + html.slice(pos)
}


//getLastTag, 取最後一個'<'起之字串, 供判定結尾是否為某標籤
let getLastTag = (html) => html.slice(html.lastIndexOf('<'))


/**
 * 去除字串結尾之空白與區塊結尾標籤
 *
 * @param {String} html 輸入HTML字串
 * @returns {String} 回傳去除後字串
 */
function trimBlockEnd(html) {
    let r = html.trimEnd()
    let m = null
    while ((m = /^<(?:\/(?:p|div)|br\s*\/?)>$/i.exec(getLastTag(r))) !== null) {
        r = r.slice(0, r.length - m[0].length).trimEnd()
    }
    return r
}


/**
 * 表格之各列轉為一行, 儲存格之間以一個空白分隔
 *
 * @param {String} html 輸入HTML字串
 * @returns {String} 回傳轉換後字串
 */
function convertTable(html) {
    let cells = html.split(/<\/t[dh]>\s*/i)
    return cells
        .map((v, i) => {
            if (i === cells.length - 1) {
                return v
            }
            //其後另有儲存格者以空白接續, 列末者不加
            return /^<t[dhr][\s>]/i.test(cells[i + 1]) ? `${trimBlockEnd(v)} ` : v.trimEnd()
        })
        .join('')
        .replace(/<t[dhr](?:\s[^>]*)?>\s*/gi, '')
        .replace(/<\/tr>\s*/gi, '\n')
}


/**
 * 連結轉為Markdown連結
 *
 * 連結包住整個區塊者, 區塊之邊界移至連結之外; 連結文字內不留空行(空行會中斷Markdown連結)
 *
 * @param {String} html 輸入HTML字串
 * @returns {String} 回傳轉換後字串
 */
function convertLinks(html) {
    return replaceTags(html, /<a(?=\s)/gi, (attrs, end) => {
        let url = pickAttr(attrs, 'href')
        let close = /<\/a>/gi
        close.lastIndex = end
        let m = url === '' ? null : close.exec(html)
        if (m === null) {
            return null
        }
        let text = html.slice(end, m.index)
        let t = text
            .replace(/<\/(?:p|div|li|blockquote)>/gi, '\n')
            .replace(/<[^>]+>/g, '')
            .trim()
            .replace(/\n\s*\n/g, '\n')
        let head = /^\s*<\/p>/i.test(text) ? '</p>' : ''
        let tail = /^<\/(?:p|div|li|blockquote)>$/i.exec(getLastTag(text.trimEnd()))
        return {
            text: t ? `${head}[${t}](${url})${tail ? tail[0] : ''}` : '',
            end: m.index + m[0].length,
        }
    })
}


/**
 * 清單項目之標記轉為行首之'- '
 *
 * @param {String} str 輸入字串，各項目以'<li>'起首
 * @returns {String} 回傳轉換後字串，結尾可能多一個換行
 */
function convertItems(str) {
    return str
        .split(/<li>\s*/)
        .map((v, i) => {
            let body = v.replace(/ $/, '')
            let mark = i > 0 && body.trim() !== '' ? '- ' : ''
            let brk = body !== '' && !body.endsWith('\n') ? '\n' : ''
            return `${mark}${body}${brk}`
        })
        .join('')
}


/**
 * HTML轉Markdown
 *
 * 採正則式逐項轉換, 不引入DOM解析器, 適用於已切出之正文區塊;
 * 先移除script、style與註解, 再轉換表格、標題、粗體、斜體、換行、連結、清單與段落, 最後清除殘留標籤並收斂空行;
 * 段落與標題之後空一行, div、li、tr、blockquote之結尾與br換行; 清單項目以'- '起首(有序者亦同, 巢狀者不縮排), 同一列之儲存格以空白分隔;
 * href與src接受雙引號、單引號與不加引號之寫法
 *
 * @param {String} html 輸入HTML字串
 * @param {Object} [opt={}] 輸入設定物件，預設{}
 * @param {Boolean} [opt.image=false] 輸入是否將img標籤轉為Markdown圖片語法布林值，預設false代表直接移除
 * @returns {String} 回傳Markdown字串，輸入非字串時回傳''
 * @example
 *
 * import htmlToMarkdown from './src/htmlToMarkdown.mjs'
 *
 * console.log(htmlToMarkdown('<p>a<b>b</b></p><p>c</p>'))
 * // => 'a**b**\n\nc'
 *
 * console.log(htmlToMarkdown('<ul><li>a</li><li>b</li></ul>'))
 * // => '- a\n- b'
 *
 * console.log(htmlToMarkdown('<p><img src="a.png" /></p>', { image: true }))
 * // => '![](a.png)'
 *
 */
function htmlToMarkdown(html, opt = {}) {

    //check
    if (!isstr(html)) {
        return ''
    }

    //image
    let image = getOptReader('w-dwdata-hub htmlToMarkdown', opt)('image', false, isbol, 'a boolean', 'false')

    let s = html

    //移除script、style與註解
    s = s.replace(/<script[\s\S]*?<\/script>/gi, '')
    s = s.replace(/<style[\s\S]*?<\/style>/gi, '')
    s = s.replace(/<!--[\s\S]*?-->/g, '')

    //下方各正則式以'>'為標籤結尾
    s = escapeTagGt(s)

    //img
    if (image) {
        s = replaceTags(s, /<img/gi, (attrs, end) => {
            let url = pickAttr(attrs, 'src')
            return url === '' ? null : { text: `![](${url})`, end }
        })
    }

    //table
    s = convertTable(s)

    //沒有內容之清單項目與粗體不留標記, 粗體內之換行與段落邊界保留
    s = s.replace(RE_EMPTY_ITEM, '\n')
    s = s.replace(RE_EMPTY_BOLD, (m, name, inner) => (inner.match(/<(?:br\s*\/?|\/?(?:p|div)(?:\s[^>]*)?)>/gi) || []).join(''))

    //h1-h6轉粗體段落, 前後之空行以</p>表示(見下方p)
    s = s.replace(/<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/gi, (m, text) => {
        return text.replace(/<[^>]+>|&nbsp;|\s/g, '') === '' ? '</p>' : `</p>**${text}**</p>`
    })

    //strong與b
    //標籤名後須緊接'>'或空白, 否則<br>會被b規則吃掉而變成'**'(在br規則之前)
    s = s.replace(/<\/?(?:strong|b)(?:\s[^>]*)?>/gi, '**')

    //em與i
    //同上, 標籤名後須緊接'>'或空白, 否則<img>會被i規則吃掉而變成'*'
    s = s.replace(/<\/?(?:em|i)(?:\s[^>]*)?>/gi, '*')

    //br
    s = s.replace(/<br\s*\/?>/gi, '\n')

    //a
    s = convertLinks(s)

    //p與其他區塊之結尾
    s = s.replace(/<\/p>/gi, '\n\n')
    s = s.replace(/<\/(?:div|blockquote)>|<\/li>\s*/gi, '\n')

    //其餘殘留標籤, 清單項目之標記須於解碼實體之前轉換(內文之&lt;li&gt;不是標記)
    s = s.replace(/<li(?:\s[^>]*)?>/gi, '<li>').replace(/<(?!li>)[^>]+>/g, '')
    s = convertItems(s.replace(/[ \t\u00A0]+/g, ' '))

    //實體
    s = decodeEntities(s)

    //行內空白標準化
    s = s.split('\n').map((l) => l.replace(/[ \t\u00A0]+/g, ' ').trimEnd()).join('\n')

    //多重空行收斂, 同一行內相鄰之粗體標記互相抵銷
    s = s.replace(/\n{3,}/g, '\n\n').replace(/\*\*[ \t]*\*\*/g, '')

    return s.trim()
}


export default htmlToMarkdown
