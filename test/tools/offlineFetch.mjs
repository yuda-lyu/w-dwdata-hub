/**
 * 以替身包裝全域fetch, 測試期間不連外
 *
 * 本機(127.0.0.1、localhost)網址照常送出; 其他網址一律拒絕而不送出;
 * 兩者皆記錄網址, 供「某設定鍵不應被採用」之案觀察實際所用網址
 *
 * @param {Function} [respond=null] 輸入自訂回應函數(url)=>Response|null，回null則走上述規則
 * @returns {Object} 回傳{urls,restore}物件，urls為依序請求之網址陣列，restore為還原全域fetch之函數
 */
function offlineFetch(respond = null) {
    let urls = []
    let real = globalThis.fetch
    globalThis.fetch = (u, o) => {
        let s = String(u)
        urls.push(s)
        if (respond !== null) {
            let r = respond(s)
            if (r !== null) {
                return Promise.resolve(r)
            }
        }
        let h = new URL(s).hostname
        if (h !== '127.0.0.1' && h !== 'localhost') {
            return Promise.reject(new Error('offline guard: blocked'))
        }
        return real(u, o)
    }
    let restore = () => {
        globalThis.fetch = real
    }
    return { urls, restore }
}


export default offlineFetch
