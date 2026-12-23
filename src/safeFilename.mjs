import isstr from 'wsemi/src/isstr.mjs'
import sanitizeFileName from 'wsemi/src/sanitizeFileName.mjs'


/**
 * 字串轉安全檔名
 *
 * 將Windows與POSIX皆不允許之字元(\/:*?"<>|)與控制字元替換為底線, 去尾端之點與空格, Windows保留裝置名前加底線, 並截斷至200字元(不拆開表情符號)以避開檔名長度上限;
 * 回傳值可直接作為單一檔名(同wsemi之sanitizeFileName, 惟斜線與反斜線換為底線而不取最末段)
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
 */
function safeFilename(name) {

    //check
    if (!isstr(name)) {
        name = String(name === null || name === undefined ? '' : name)
    }

    //先換斜線與反斜線: sanitizeFileName只取最末段
    return sanitizeFileName(name.replace(/[\\/]/g, '_'), { maxLength: 200 })
}


export default safeFilename
