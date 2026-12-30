import isstr from 'wsemi/src/isstr.mjs'
import sanitizeFileName from 'wsemi/src/sanitizeFileName.mjs'


//檔名長度上限: UTF-16碼元數(Windows以此計, 碼位數不多於碼元數故亦不超過)與UTF-8位元組數(Linux上限為255位元組, 餘者供使用端另加副檔名)
let MAX_UNITS = 200
let MAX_BYTES = 240


//segmenter, 以字位(使用者所見之一個字)為單位, 不切開代理字元對、組合字元與表情序列
let segmenter = new Intl.Segmenter('und', { granularity: 'grapheme' })


//getBytes, UTF-8位元組數
let getBytes = (str) => Buffer.byteLength(str, 'utf8')


//isFit, 是否未超過兩個上限
let isFit = (str, units = MAX_UNITS, bytes = MAX_BYTES) => str.length <= units && getBytes(str) <= bytes


/**
 * 由開頭逐字位取至上限為止
 *
 * @param {String} str 輸入字串
 * @param {Integer} units 輸入UTF-16碼元數上限整數
 * @param {Integer} bytes 輸入UTF-8位元組數上限整數
 * @returns {String} 回傳未超過上限之字串
 */
function takeHead(str, units, bytes) {
    let r = ''
    for (let { segment } of segmenter.segment(str)) {
        if (!isFit(r + segment, units, bytes)) {
            break
        }
        r += segment
    }
    return r
}


/**
 * 截斷檔名並保留副檔名
 *
 * @param {String} name 輸入檔名字串
 * @returns {String} 回傳截斷後字串，副檔名(最後一個點起之部分)本身已達上限者不保留
 */
function truncate(name) {
    let i = name.lastIndexOf('.')
    let ext = i > 0 ? name.slice(i) : ''
    let head = isFit(ext) ? takeHead(name.slice(0, name.length - ext.length), MAX_UNITS - ext.length, MAX_BYTES - getBytes(ext)) : ''
    return head === '' ? takeHead(name, MAX_UNITS, MAX_BYTES) : `${head}${ext}`
}


/**
 * 字串轉安全檔名
 *
 * 將Windows與POSIX皆不允許之字元(\/:*?"<>|)與控制字元替換為底線, 去尾端之點與空格, Windows保留裝置名前加底線;
 * 過長者截斷, 長度同時不超過200個碼位、200個UTF-16碼元與240個UTF-8位元組(各平台相同), 保留副檔名, 不切開表情符號與組合字元, 截斷後再去一次尾端之點與空格;
 * 回傳值可直接作為單一檔名(字元之處置同wsemi之sanitizeFileName, 惟斜線與反斜線換為底線而不取最末段)
 *
 * @param {String} name 輸入檔名字串
 * @returns {String} 回傳安全檔名字串，無可用名稱(空字串、'.'、'..'等)時回傳'unknown'
 * @example
 *
 * import safeFilename from './src/safeFilename.mjs'
 *
 * console.log(safeFilename('a/b:c*d?e'))
 * // => 'a_b_c_d_e'
 *
 * console.log(safeFilename('文'.repeat(300)).length)
 * // => 80
 *
 */
function safeFilename(name) {

    //check
    if (!isstr(name)) {
        name = String(name === null || name === undefined ? '' : name)
    }

    //先換斜線與反斜線: sanitizeFileName只取最末段
    let r = sanitizeFileName(name.replace(/[\\/]/g, '_'))

    //截斷後可能再出現尾端之點與空格或保留裝置名, 故再清洗; 清洗可能加上底線而又超過上限, 故重複至符合為止
    while (!isFit(r)) {
        r = sanitizeFileName(truncate(r))
    }

    return r
}


export default safeFilename
