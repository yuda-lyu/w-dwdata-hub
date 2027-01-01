import get from 'lodash-es/get.js'
import maskDiagUrl from 'wsemi/src/maskDiagUrl.mjs'
import maskDiagHttpUrl from 'wsemi/src/maskDiagHttpUrl.mjs'
import maskDiagErr from 'wsemi/src/maskDiagErr.mjs'
import maskDiagText from 'wsemi/src/maskDiagText.mjs'
import getDiagSecrets from 'wsemi/src/getDiagSecrets.mjs'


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


/**
 * 錯誤物件url欄用之網址: 只留來源(協定、主機、埠)與路徑, 去除帳密、查詢參數與#片段
 *
 * 與maskUrl(過程訊息只留通訊協定)分工: 錯誤物件須讓呼叫端辨認是哪個網址
 *
 * @param {String} url 輸入網址字串
 * @returns {String} 回傳只含來源與路徑之網址字串，無法解析者為'(invalid-url)'
 * @example
 *
 * import { toErrUrl } from './src/maskUrl.mjs'
 *
 * console.log(toErrUrl('http://u:p@127.0.0.1:8080/feed?token=abc#x'))
 * // => 'http://127.0.0.1:8080/feed'
 *
 */
function toErrUrl(url) {
    return maskDiagHttpUrl(url, { keepPath: true })
}


//getSecretsByUrl, 秘密取自本次請求之網址(單一字串或陣列): 帳密、全部查詢參數值(名稱無從判斷者亦同)與?起之尾段, 主機與路徑不遮
let getSecretsByUrl = (url) => getDiagSecrets({ urls: [].concat(url) }, { queryValues: 'all', keepHttpHost: true })


/**
 * 移除文字內由請求網址帶入之憑證
 *
 * 供網址不由node端發出者(如瀏覽器頁面內之請求)之錯誤訊息; 網址帳密形式之文字一併遮罩
 *
 * @param {String} text 輸入文字
 * @param {String|Array} url 輸入請求之網址字串或其陣列
 * @returns {String} 回傳不含該網址憑證之文字
 * @example
 *
 * import { maskTextByUrl } from './src/maskUrl.mjs'
 *
 * console.log(maskTextByUrl('bad token Zx81qLm7vR', 'http://127.0.0.1/api?k=Zx81qLm7vR'))
 * // => 'bad token ***'
 *
 */
function maskTextByUrl(text, url) {
    return maskDiagText(text, getSecretsByUrl(url).reject)
}


/**
 * 移除錯誤物件內由本次請求網址帶入之憑證
 *
 * 秘密取自該網址: 帳密、全部查詢參數值(名稱無從判斷者亦同)與?起之尾段, 主機與路徑不遮;
 * 有應遮罩者回副本(message、stack、cause等一併處理), 無者回原物件且完全不改寫(使用端回呼所拋之值可能自帶url欄);
 * 無法檢查是否含憑證者(自有存取器屬性等)視同有應遮罩者;
 * 副本中由本套件所加之url欄(值為toErrUrl)維持原值, 不因查詢參數值與路徑同字而被遮
 *
 * @param {*} err 輸入錯誤物件
 * @param {String|Array} url 輸入本次請求之網址字串或其陣列
 * @returns {*} 回傳不含該網址憑證之錯誤物件
 * @example
 *
 * import { maskErrByUrl } from './src/maskUrl.mjs'
 *
 * let err = new TypeError('Failed to parse URL from http://u:pw1234@[bad')
 * console.log(maskErrByUrl(err, 'http://u:pw1234@[bad').message)
 * // => 'Failed to parse URL from ***'
 *
 */
function maskErrByUrl(err, url) {
    let e = maskDiagErr(err, getSecretsByUrl(url))
    if (e === err) {
        return e
    }
    let urlErr = toErrUrl(url)
    try {
        if (get(err, 'url') === urlErr) {
            e.url = urlErr
        }
    }
    catch (errRead) {
        //url欄讀取即拋錯者(已撤銷之Proxy、會拋錯之getter)非本套件所加, 維持遮罩結果
    }
    return e
}


export { maskUrlInText, toErrUrl, maskErrByUrl, maskTextByUrl }
export default maskUrl
