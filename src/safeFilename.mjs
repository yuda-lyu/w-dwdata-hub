import isstr from 'wsemi/src/isstr.mjs'
import sanitizeFileName from 'wsemi/src/sanitizeFileName.mjs'


//檔名長度上限: 碼位數與UTF-8位元組數(Linux上限為255位元組, 餘者供使用端另加副檔名; 位元組不超過240者UTF-16碼元亦不超過240, 在Windows之255以內)
let MAX_LENGTH = 200
let MAX_BYTES = 240


/**
 * 字串轉安全檔名
 *
 * 將Windows與POSIX皆不允許之字元(\/:*?"<>|)與控制字元替換為底線, 去尾端之點與空格, Windows保留裝置名前加底線;
 * 過長者截斷, 長度同時不超過200個碼位與240個UTF-8位元組(各平台相同), 保留副檔名, 不切開表情符號與組合字元, 截斷後再去一次尾端之點與空格;
 * 回傳值可直接作為單一檔名(委派wsemi之sanitizeFileName, 惟斜線與反斜線先換為底線而不取最末段)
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
    return sanitizeFileName(name.replace(/[\\/]/g, '_'), { maxLength: MAX_LENGTH, maxBytes: MAX_BYTES })
}


export default safeFilename
