/**
 * 以替身包裝全域setTimeout, 記錄各次之延遲毫秒
 *
 * 逾時(AbortController)與重試、翻頁之等待皆經此函數, 故可斷言實際採用之毫秒值而不實際等待;
 * shorten回傳true之延遲改為0毫秒, 其餘照原值;
 * node內建fetch(undici)自身之計時器(如連線保持3000毫秒)不屬被測物, 不記錄亦不縮短
 *
 * @param {Function} [shorten=()=>false] 輸入判定該延遲是否縮為0之函數(ms)=>Boolean
 * @returns {Object} 回傳{ms,restore}物件，ms為依序記錄之延遲陣列，restore為還原全域setTimeout之函數
 */
function spyTimers(shorten = () => false) {
    let ms = []
    let real = globalThis.setTimeout
    globalThis.setTimeout = (fn, t, ...args) => {
        if (String(new Error().stack).includes('undici')) {
            return real(fn, t, ...args)
        }
        ms.push(t)
        return real(fn, shorten(t) ? 0 : t, ...args)
    }
    let restore = () => {
        globalThis.setTimeout = real
    }
    return { ms, restore }
}


export default spyTimers
