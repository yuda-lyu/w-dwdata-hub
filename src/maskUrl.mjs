import maskDiagUrl from 'wsemi/src/maskDiagUrl.mjs'


/**
 * 進度紀錄用之網址遮罩
 *
 * 網址可能由呼叫端覆寫而含帳密或查詢參數, 故過程訊息只留通訊協定, 不印主機、路徑與查詢參數
 *
 * @param {String} url 輸入網址字串
 * @returns {String} 回傳遮罩後字串，http與https網址為'http://***'或'https://***'，其餘為'***'
 * @example
 *
 * import maskUrl from './src/maskUrl.mjs'
 *
 * console.log(maskUrl('https://www.example.com/a?b=1'), maskUrl('abc'))
 * // => https://*** ***
 *
 */
function maskUrl(url) {
    return maskDiagUrl(url, { schemes: ['http', 'https'] })
}


/**
 * 進度紀錄用之文字遮罩, 將文字內之http與https網址逐一以maskUrl取代
 *
 * 底層套件之錯誤訊息可能附上所請求之網址, 印出前須經此函數
 *
 * @param {String} text 輸入文字
 * @returns {String} 回傳遮罩後文字
 * @example
 *
 * import { maskUrlInText } from './src/maskUrl.mjs'
 *
 * console.log(maskUrlInText('timeout at "https://www.example.com/a?b=1", waiting'))
 * // => timeout at "https://***", waiting
 *
 */
function maskUrlInText(text) {
    return String(text).replace(/https?:\/\/[^\s"'<>]+/gi, (u) => maskUrl(u))
}


export { maskUrlInText }
export default maskUrl
