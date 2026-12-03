import assert from 'assert'
import { spawnSync } from 'child_process'
import { fileURLToPath } from 'url'
import path from 'path'


//子行程入口, 與本檔同資料夾
let FP_RUNNER = path.join(path.dirname(fileURLToPath(import.meta.url)), 'tzRunner.mjs')


/**
 * 以子行程於指定主機時區執行模組之預設匯出函數
 *
 * 子行程由環境變數TZ啟動, 時區自始即生效; 回傳前確認時區確實生效, 避免案例在無鑑別力下通過
 *
 * @param {String} tz 輸入IANA時區字串
 * @param {Array} offsets 輸入該時區於2026年1月1日與7月1日之getTimezoneOffset分鐘數[jan,jul], 兩者可分辨有無日光節約時間
 * @param {URL} urlModule 輸入待測模組之URL
 * @param {Array} inputs 輸入逐筆呼叫之引數陣列, 各元素為單一引數, {dateMs:毫秒}會轉為Date物件
 * @returns {Array} 回傳各筆之函數回傳值陣列
 * @example
 *
 * import runInTz from './tools/runInTz.mjs'
 *
 * let r = runInTz('America/Santiago', [180, 240], new URL('../src/toDatetimeUTC8.mjs', import.meta.url), ['2026-08-07'])
 * // => ['2026-08-07 00:00:00']
 *
 */
function runInTz(tz, offsets, urlModule, inputs) {
    let r = spawnSync(process.execPath, [FP_RUNNER, fileURLToPath(urlModule), JSON.stringify(inputs)], {
        env: { ...process.env, TZ: tz },
        encoding: 'utf8',
        windowsHide: true,
        timeout: 30000,
    })
    assert.strict.equal(r.status, 0, r.stderr)
    let o = JSON.parse(r.stdout)
    assert.strict.deepEqual(o.offsets, offsets, `時區${tz}未生效`)
    return o.results
}


export default runInTz
