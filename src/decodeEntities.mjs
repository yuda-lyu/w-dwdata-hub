import isstr from 'wsemi/src/isstr.mjs'
import htmlDecode from 'wsemi/src/htmlDecode.mjs'


//以分號結尾之字元參照(具名、十進位、十六進位); 未以分號結尾者不視為參照, 故網址查詢參數之&reg=2、&copy=3保留原樣
let RE_REF = /&(?:#\d+|#[xX][\da-fA-F]+|[a-zA-Z][a-zA-Z\d]*);/g


/**
 * 解碼HTML實體
 *
 * 支援完整之具名實體(如&amp;、&eacute;)、十進位數值實體(如&#39;)與十六進位數值實體(如&#x27;),
 * 只解一趟(如&amp;#60;得&#60;), 超出Unicode範圍等無效碼點之數值實體得U+FFFD,
 * 無對照之具名實體與未以分號結尾之字串保留原字串不動
 *
 * @param {String} str 輸入含HTML實體之字串
 * @returns {String} 回傳解碼後字串，輸入非字串時回傳''
 * @example
 *
 * import decodeEntities from './src/decodeEntities.mjs'
 *
 * console.log(decodeEntities('a&amp;b&#65;&#x42;&unknown;&amp;lt;'))
 * // => 'a&bAB&unknown;&lt;'
 *
 */
function decodeEntities(str) {

    //check
    if (!isstr(str)) {
        return ''
    }

    //逐個參照解碼(單趟, 解出之字元不再被解讀); isAttributeValue使he不解讀未以分號結尾之舊式參照
    //&nbsp;解為一般空白(而非U+00A0), 供正文之空白整理; 其餘依HTML實體全集
    return str.replace(RE_REF, (m) => (m === '&nbsp;' ? ' ' : htmlDecode(m, { isAttributeValue: true })))
}


export default decodeEntities
