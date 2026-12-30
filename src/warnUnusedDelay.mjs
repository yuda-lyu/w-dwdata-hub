/**
 * 提示重試延遲之設定不生效
 *
 * 經curl抓取者其重試延遲由w-fetch-web內建(3至15秒線性), 無對應選項可轉交;
 * 呼叫端給了opt.baseDelayMs或opt.maxDelayMs時, 於opt.debug為true時各提示一次, 其餘不受影響
 *
 * @param {Function} rd 輸入wsemi getOptReader所建立之讀取函數
 * @example
 *
 * import getOptReader from 'wsemi/src/getOptReader.mjs'
 * import warnUnusedDelay from './src/warnUnusedDelay.mjs'
 *
 * warnUnusedDelay(getOptReader('w-dwdata-hub fetchGuancha', { baseDelayMs: 100, debug: true }))
 * // => [w-dwdata-hub fetchGuancha] unused opt.baseDelayMs: must be omitted when fetching by curl (its retry delay is fixed), ignored
 *
 */
function warnUnusedDelay(rd) {
    for (let key of rd.debug ? ['baseDelayMs', 'maxDelayMs'] : []) {
        if (rd.status(key) === 'given') {
            rd.warn(key, 'omitted when fetching by curl (its retry delay is fixed)', undefined, 'unused')
        }
    }
}


export default warnUnusedDelay
