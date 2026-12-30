//XML宣告須在文件開頭, 只讀此長度之位元組以找encoding
let DECL_BYTES = 1024


//getEncoding, 由標籤取TextDecoder之編碼名稱, 無法辨認者回null
let getEncoding = (label) => {
    try {
        return new TextDecoder(label).encoding
    }
    catch (err) {
        return null
    }
}


//getBomEncoding, 由開頭之BOM判定編碼, 無BOM者回null
let getBomEncoding = (u8) => {
    if (u8[0] === 0xef && u8[1] === 0xbb && u8[2] === 0xbf) {
        return 'utf-8'
    }
    if (u8[0] === 0xff && u8[1] === 0xfe) {
        return 'utf-16le'
    }
    if (u8[0] === 0xfe && u8[1] === 0xff) {
        return 'utf-16be'
    }
    return null
}


//getHeaderLabel, 由Content-Type標頭取charset, 未給或為空者回''
let getHeaderLabel = (contentType) => {
    let m = /;\s*charset\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s;]*))/i.exec(contentType)
    return m ? (m[1] || m[2] || m[3] || '').trim() : ''
}


//getDeclLabel, 由XML宣告取encoding, 未給或為空者回''
let getDeclLabel = (u8) => {
    let head = new TextDecoder('latin1').decode(u8.subarray(0, DECL_BYTES))
    let m = /^\s*<\?xml\s[^>]*?\bencoding\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(head)
    return m ? (m[1] || m[2] || '').trim() : ''
}


/**
 * 解碼XML之位元組
 *
 * 編碼依序取自: BOM、HTTP標頭Content-Type之charset、XML宣告之encoding, 皆無者為UTF-8;
 * 標籤無法辨認者以UTF-8解碼, 並呼叫onUnknown告知; 不符編碼之位元組依TextDecoder解為U+FFFD, 不拋錯;
 * 標示為UTF-16而內容以單位元組之'<'開頭者(標示有誤)不採用該標示
 *
 * @param {ArrayBuffer} ab 輸入XML位元組
 * @param {String} [contentType=''] 輸入HTTP標頭Content-Type字串，預設''
 * @param {Function} [onUnknown=()=>{}] 輸入標籤無法辨認時之回呼函數，預設為空函數
 * @returns {String} 回傳XML字串，不含BOM
 * @example
 *
 * import decodeXml from './src/decodeXml.mjs'
 *
 * let ab = new Uint8Array([0x3c, 0x61, 0x3e, 0xd6, 0xd0, 0x3c, 0x2f, 0x61, 0x3e]).buffer
 * console.log(decodeXml(ab, 'text/xml; charset=gbk'))
 * // => '<a>中</a>'
 *
 */
function decodeXml(ab, contentType = '', onUnknown = () => {}) {

    let u8 = new Uint8Array(ab)
    let decode = (encoding) => new TextDecoder(encoding).decode(u8)

    //BOM
    let bom = getBomEncoding(u8)
    if (bom !== null) {
        return decode(bom)
    }

    //isSingleByte, UTF-16之'<'佔兩個位元組且其一為0
    let isSingleByte = u8[0] === 0x3c && u8[1] !== 0

    for (let label of [getHeaderLabel(contentType), getDeclLabel(u8)]) {
        if (label === '') {
            continue
        }
        let encoding = getEncoding(label)
        if (encoding === null) {
            onUnknown()
            break
        }
        if (encoding.startsWith('utf-16') && isSingleByte) {
            continue
        }
        return decode(encoding)
    }

    return decode('utf-8')
}


export default decodeXml
