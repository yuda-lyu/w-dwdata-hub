import * as cheerio from 'cheerio'


/**
 * 判斷HTML內是否有符合CSS選擇器之元素
 *
 * 供解析得0筆時區分「頁面結構在而確實沒有資料」與「頁面缺少必要結構(如網站改版、回傳空白頁)」
 *
 * @param {String} html 輸入HTML字串
 * @param {String} selector 輸入CSS選擇器字串
 * @returns {Boolean} 回傳是否存在布林值
 * @example
 *
 * import hasElement from './src/hasElement.mjs'
 *
 * console.log(hasElement('<ul class="a b"></ul>', 'ul.a'), hasElement('<p class="a"></p>', 'ul.a'))
 * // => true false
 *
 */
function hasElement(html, selector) {
    return cheerio.load(html)(selector).length > 0
}


export default hasElement
