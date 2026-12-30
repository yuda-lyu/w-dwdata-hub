/**
 * 檢查擇一給定之兩個識別未同時給
 *
 * 兩者同時給時無從判斷呼叫端要查哪一個, 故於任何請求之前拋錯, 不擇一採用; 訊息為固定詞彙, 不含傳入值
 *
 * @param {String} name1 輸入第一個鍵名字串
 * @param {String} value1 輸入第一個鍵之值字串，未給者為''
 * @param {String} name2 輸入第二個鍵名字串
 * @param {String} value2 輸入第二個鍵之值字串，未給者為''
 * @example
 *
 * import assertNotBoth from './src/assertNotBoth.mjs'
 *
 * try {
 *     assertNotBoth('name', '安生', 'slug', 'AnSheng')
 * }
 * catch (err) {
 *     console.log(err.message)
 * }
 * // => invalid opt.name: must not be given together with opt.slug
 *
 */
function assertNotBoth(name1, value1, name2, value2) {
    if (value1 !== '' && value2 !== '') {
        throw new Error(`invalid opt.${name1}: must not be given together with opt.${name2}`)
    }
}


export default assertNotBoth
