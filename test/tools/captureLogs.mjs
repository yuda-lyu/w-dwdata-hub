/**
 * 執行函數並收集期間印出之過程訊息(console各方法與stderr)與未處理之拒絕
 *
 * mocha不把未處理之拒絕判為失敗, 故須自行收集; 結束前多等一輪事件迴圈, 使該事件有機會發出
 *
 * @param {Function} fn 輸入待執行之(非)同步函數
 * @returns {Promise} 回傳Promise，resolve回傳{value,error,lines,unhandled}物件，value為回傳值，error為所拋之錯誤或null，lines為依序印出之文字陣列，unhandled為未處理拒絕之原因陣列
 */
async function captureLogs(fn) {
    let names = ['log', 'warn', 'error', 'info']
    let olds = names.map((k) => console[k])
    let write = process.stderr.write
    let lines = []
    let unhandled = []
    let onUnhandled = (err) => {
        unhandled.push(err)
    }
    let listeners = process.listeners('unhandledRejection')
    process.removeAllListeners('unhandledRejection')
    process.on('unhandledRejection', onUnhandled)
    for (let k of names) {
        console[k] = (...a) => {
            lines.push(a.map((v) => (typeof v === 'string' ? v : JSON.stringify(v))).join(' '))
        }
    }
    process.stderr.write = (s) => {
        lines.push(String(s).trim())
        return true
    }
    let value
    let error = null
    try {
        value = await fn()
    }
    catch (err) {
        error = err
    }
    finally {
        await new Promise((resolve) => setImmediate(() => setImmediate(resolve)))
        names.forEach((k, i) => {
            console[k] = olds[i]
        })
        process.stderr.write = write
        process.removeListener('unhandledRejection', onUnhandled)
        for (let f of listeners) {
            process.on('unhandledRejection', f)
        }
    }
    return { value, error, lines, unhandled }
}


export default captureLogs
