import assert from 'assert'
import { mock } from 'node:test'


/**
 * 於指定之主機時區與固定時刻下執行函數, 結束後還原
 *
 * 用於驗證依「現在」產生日期之行為不隨執行環境時區改變; 時鐘僅固定Date(含Date.now), 計時器與網路不受影響;
 * 執行中刪除process.env.TZ並不會回到系統時區, 故先記下系統時區再設回
 *
 * @param {String} tz 輸入IANA時區字串
 * @param {Number} offsetMin 輸入該時區於now之getTimezoneOffset分鐘數, 用以確認時區確實生效
 * @param {Number} now 輸入固定時刻之unix毫秒
 * @param {Function} fn 輸入待執行之函數
 * @returns {Promise} 回傳Promise，resolve回傳fn之結果
 * @example
 *
 * import withHostClock from './tools/withHostClock.mjs'
 *
 * let r = await withHostClock('Pacific/Honolulu', 600, Date.UTC(2026, 0, 1, 16, 30), async () => new Date().getHours())
 * // => 6
 *
 */
async function withHostClock(tz, offsetMin, now, fn) {
    let had = Object.prototype.hasOwnProperty.call(process.env, 'TZ')
    let prev = process.env.TZ
    let tzSys = Intl.DateTimeFormat().resolvedOptions().timeZone
    let mocked = false
    try {
        process.env.TZ = tz
        mock.timers.enable({ apis: ['Date'], now })
        mocked = true
        //時區與時鐘未生效則本案無鑑別力, 令其失敗
        assert.strict.deepEqual([Date.now(), new Date().getTimezoneOffset()], [now, offsetMin])
        return await fn()
    }
    finally {
        if (mocked) {
            mock.timers.reset()
        }
        process.env.TZ = had ? prev : tzSys
        if (!had) {
            delete process.env.TZ
        }
    }
}


export default withHostClock
